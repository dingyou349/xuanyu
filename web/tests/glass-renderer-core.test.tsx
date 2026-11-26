import { afterEach, describe, expect, it, vi } from "vitest";
import { LiquidGlassRenderer } from "../src/vendor/liquid-glass-oss/LiquidGlassRenderer";
import { defaultLiquidGlassSettings } from "../src/vendor/liquid-glass-oss/types";

function fakeGl(failFragment = false) {
  let shaderCount = 0;
  const shaders: object[] = [];
  const program = {};
  const buffer = {};
  const texture = {};
  const loseContext = vi.fn();
  const gl = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4,
    ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, TEXTURE_2D: 8, TEXTURE0: 9,
    TEXTURE_MIN_FILTER: 10, TEXTURE_MAG_FILTER: 11, LINEAR: 12, TEXTURE_WRAP_S: 13,
    TEXTURE_WRAP_T: 14, CLAMP_TO_EDGE: 15, UNPACK_FLIP_Y_WEBGL: 16, RGBA: 17,
    UNSIGNED_BYTE: 18, COLOR_BUFFER_BIT: 19, TRIANGLE_STRIP: 20, MAX_TEXTURE_SIZE: 21, NO_ERROR: 0,
    createProgram: vi.fn(() => program),
    createShader: vi.fn(() => { const shader = { n: ++shaderCount }; shaders.push(shader); return shader; }),
    getShaderParameter: vi.fn((shader: { n: number }) => !failFragment || shader.n !== 2),
    getShaderInfoLog: vi.fn(() => "fragment failed"),
    getProgramParameter: vi.fn(() => true), getProgramInfoLog: vi.fn(() => ""),
    createBuffer: vi.fn(() => buffer), createTexture: vi.fn(() => texture),
    deleteShader: vi.fn(), deleteProgram: vi.fn(), deleteBuffer: vi.fn(), deleteTexture: vi.fn(),
    isContextLost: vi.fn(() => false), getParameter: vi.fn(() => 1024), getError: vi.fn(() => 0),
    getExtension: vi.fn(() => ({ loseContext })),
    getAttribLocation: vi.fn(() => 0), getUniformLocation: vi.fn((_program: unknown, name: string) => name),
    shaderSource: vi.fn(), compileShader: vi.fn(), attachShader: vi.fn(), linkProgram: vi.fn(),
    useProgram: vi.fn(), bindBuffer: vi.fn(), bufferData: vi.fn(), enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(), activeTexture: vi.fn(), bindTexture: vi.fn(), texParameteri: vi.fn(),
    uniform1i: vi.fn(), pixelStorei: vi.fn(), texImage2D: vi.fn(), clearColor: vi.fn(), clear: vi.fn(),
    viewport: vi.fn(), uniform2f: vi.fn((_location: unknown, _x: number, _y: number) => {}), uniform1f: vi.fn(), uniform3f: vi.fn(),
    uniform3fv: vi.fn(), drawArrays: vi.fn(),
  };
  const canvas = document.createElement("canvas");
  vi.spyOn(canvas, "getContext").mockReturnValue(gl as unknown as WebGLRenderingContext);
  return { gl, canvas, shaders, program, buffer, texture, loseContext };
}

afterEach(() => vi.restoreAllMocks());

describe("glass renderer resource lifecycle", () => {
  it("deletes every allocated shader and program when fragment compilation fails", () => {
    const { gl, canvas, shaders, program } = fakeGl(true);
    expect(() => new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings)).toThrow();
    expect(gl.deleteShader.mock.calls.map(([shader]) => shader)).toEqual(shaders);
    expect(gl.deleteProgram).toHaveBeenCalledWith(program);
    expect(gl.deleteBuffer).not.toHaveBeenCalled();
  });

  it("releases a successful renderer once and never starts a permanent frame loop for a static image", () => {
    const { gl, canvas, shaders, program, buffer, texture, loseContext } = fakeGl();
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings);
    expect(raf).not.toHaveBeenCalled();
    renderer.dispose();
    renderer.dispose();
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1);
    expect(gl.deleteTexture).toHaveBeenCalledWith(texture);
    expect(gl.deleteBuffer).toHaveBeenCalledWith(buffer);
    expect(gl.deleteProgram).toHaveBeenCalledWith(program);
    expect(gl.deleteShader.mock.calls.map(([shader]) => shader)).toEqual(shaders);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it("signals context loss, prevents its default and stops drawing", () => {
    const { gl, canvas } = fakeGl();
    const onContextLost = vi.fn();
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings, { onContextLost });
    const event = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onContextLost).toHaveBeenCalledTimes(1);
    renderer.draw();
    expect(gl.drawArrays).not.toHaveBeenCalled();
    renderer.dispose();
  });

  it("caps backing pixels by device scale, texture size and area", () => {
    const { canvas } = fakeGl();
    vi.stubGlobal("devicePixelRatio", 5);
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings);
    renderer.resize(5000, 1000);
    expect(canvas.width).toBeLessThanOrEqual(1024);
    expect(canvas.height).toBeLessThanOrEqual(1024);
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(2_000_000);
    renderer.resize(200, 100);
    expect(canvas.width).toBe(400);
    expect(canvas.height).toBe(200);
    renderer.dispose();
    vi.unstubAllGlobals();
  });

  it("signals a texture upload error and ignores a late image load after disposal", () => {
    const images: Array<EventTarget & { src: string; complete: boolean; naturalWidth: number; naturalHeight: number }> = [];
    class TestImage extends EventTarget {
      src = "";
      complete = false;
      naturalWidth = 960;
      naturalHeight = 540;
      constructor() { super(); images.push(this); }
    }
    vi.stubGlobal("Image", TestImage);
    const { gl, canvas } = fakeGl();
    gl.getError.mockReturnValue(1280);
    const onError = vi.fn();
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings, { onError });
    const image = images.at(-1)!;
    image.dispatchEvent(new Event("load"));
    expect(onError).toHaveBeenCalledTimes(1);
    renderer.dispose();
    image.dispatchEvent(new Event("load"));
    expect(onError).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("rejects a remote source and releases resources allocated before validation", () => {
    const { gl, canvas, loseContext } = fakeGl();
    expect(() => new LiquidGlassRenderer(canvas, "https://other.example/background.svg", defaultLiquidGlassSettings)).toThrow(/same-origin/);
    expect(gl.deleteTexture).toHaveBeenCalledTimes(1);
    expect(gl.deleteProgram).toHaveBeenCalledTimes(1);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it("samples a centered cover image at the element's viewport coordinates", () => {
    const images: Array<EventTarget & { src: string; complete: boolean; naturalWidth: number; naturalHeight: number }> = [];
    class TestImage extends EventTarget {
      src = "";
      complete = false;
      naturalWidth = 960;
      naturalHeight = 540;
      constructor() { super(); images.push(this); }
    }
    vi.stubGlobal("Image", TestImage);
    vi.stubGlobal("innerWidth", 1000);
    vi.stubGlobal("innerHeight", 500);
    const { gl, canvas } = fakeGl();
    let top = 50;
    vi.spyOn(canvas, "getBoundingClientRect").mockImplementation(() => ({ left: 100, right: 300, top, bottom: top + 100, width: 200, height: 100, x: 100, y: top, toJSON: () => ({}) }));
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings);
    renderer.resize(200, 100);
    images.at(-1)!.dispatchEvent(new Event("load"));
    let scale = gl.uniform2f.mock.calls.filter(([name]) => name === "u_bgScale").at(-1)!;
    let offset = gl.uniform2f.mock.calls.filter(([name]) => name === "u_bgOffset").at(-1)!;
    expect(scale[1]).toBeCloseTo(0.2);
    expect(scale[2]).toBeCloseTo(8 / 45);
    expect(offset[1]).toBeCloseTo(0.1);
    expect(offset[2]).toBeCloseTo(61 / 90);
    top = 150;
    renderer.draw();
    offset = gl.uniform2f.mock.calls.filter(([name]) => name === "u_bgOffset").at(-1)!;
    expect(offset[2]).toBeCloseTo(0.5);
    renderer.dispose();
    vi.unstubAllGlobals();
  });

  it("clears the old image while a replacement theme source is loading", () => {
    const images: Array<EventTarget & { src: string; complete: boolean; naturalWidth: number; naturalHeight: number }> = [];
    class TestImage extends EventTarget {
      src = "";
      complete = false;
      naturalWidth = 960;
      naturalHeight = 540;
      constructor() { super(); images.push(this); }
    }
    vi.stubGlobal("Image", TestImage);
    const { gl, canvas } = fakeGl();
    const renderer = new LiquidGlassRenderer(canvas, "/ink.svg", defaultLiquidGlassSettings);
    images.at(-1)!.dispatchEvent(new Event("load"));
    const clearsBefore = gl.clear.mock.calls.length;
    renderer.setImage("/snow.svg");
    expect(gl.clear.mock.calls.length).toBeGreaterThan(clearsBefore);
    renderer.dispose();
    vi.unstubAllGlobals();
  });

  it("continues releasing GPU resources when one deletion fails", () => {
    const { gl, canvas, shaders, program, buffer, loseContext } = fakeGl();
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings);
    gl.deleteTexture.mockImplementation(() => { throw new Error("GPU deletion failed"); });
    expect(() => renderer.dispose()).not.toThrow();
    expect(gl.deleteBuffer).toHaveBeenCalledWith(buffer);
    expect(gl.deleteProgram).toHaveBeenCalledWith(program);
    expect(gl.deleteShader.mock.calls.map(([shader]) => shader)).toEqual(shaders);
    expect(loseContext).toHaveBeenCalledTimes(1);
  });

  it("starts and stops video frames when a running static renderer changes to video", () => {
    const { canvas } = fakeGl();
    const raf = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(77);
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const renderer = new LiquidGlassRenderer(canvas, "/glass.svg", defaultLiquidGlassSettings);
    renderer.start();
    expect(raf).not.toHaveBeenCalled();
    renderer.setImage("/glass.mp4");
    expect(raf).toHaveBeenCalledTimes(1);
    renderer.setImage("/glass.svg");
    expect(cancel).toHaveBeenCalledWith(77);
    renderer.dispose();
  });
});
