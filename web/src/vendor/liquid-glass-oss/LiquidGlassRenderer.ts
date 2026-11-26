import { fragmentShader, vertexShader } from "./shaders";
import type { LiquidGlassSettings } from "./types";

type Uniforms = Record<string, WebGLUniformLocation | null>;

const isVideoUrl = (url: string) => /\.(mp4|webm|mov)(?:$|[?#])/i.test(url);

export interface RendererCallbacks {
  onContextLost?: () => void;
  onError?: () => void;
}

export class LiquidGlassRenderer {
  private gl: WebGLRenderingContext;
  private uniforms: Uniforms = {};
  private texture: WebGLTexture | null = null;
  private program: WebGLProgram | null = null;
  private vertex: WebGLShader | null = null;
  private fragment: WebGLShader | null = null;
  private quad: WebGLBuffer | null = null;
  private image: HTMLImageElement;
  private video: HTMLVideoElement | null = null;
  private ready = false;
  private settings: LiquidGlassSettings;
  private center = { x: 0, y: 0 };
  private size = { width: 54, height: 34 };
  private stretch = 0;
  private morph = 1;
private materialMorph = 1;
private pressed = false;
private button = 0;
private sampleBackground = false;
  private track = { start: 0, end: 0, y: 0, value: 0, radius: 2.5 };
  private trackColors = {
    base: [0.31, 0.32, 0.34] as [number, number, number],
    fill: [0.035, 0.50, 1.0] as [number, number, number]
  };
  private disposed = false;
  private lost = false;
  private failed = false;
  private positionFrame = 0;
  private running = false;
  private ownedVideo = false;
  private handleLoss = (event: Event) => {
    event.preventDefault();
    if (this.disposed || this.lost) return;
    this.lost = true;
    this.ready = false;
    this.stop();
    this.callbacks.onContextLost?.();
  };
  private fail = () => {
    if (this.disposed || this.failed || this.lost) return;
    this.failed = true;
    this.ready = false;
    this.stop();
    this.callbacks.onError?.();
  };
  private handleImageLoad = () => {
    if (this.disposed || this.lost || !this.texture) return;
    try {
      const { gl } = this;
      const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      if (!this.image.naturalWidth || !this.image.naturalHeight || this.image.naturalWidth > limit || this.image.naturalHeight > limit) throw new Error("Invalid glass source size");
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.image);
      if (gl.getError() !== gl.NO_ERROR) throw new Error("Liquid Glass image upload failed");
      this.ready = true;
      this.draw();
    } catch { this.fail(); }
  };
  private handleVideoReady = () => {
    if (this.disposed || this.lost || !this.video) return;
    this.ready = true;
    if (this.running && this.ownedVideo) void this.video.play().catch(() => this.fail());
    this.draw();
  };

  constructor(private canvas: HTMLCanvasElement, imageUrl: string, settings: LiquidGlassSettings, private callbacks: RendererCallbacks = {}) {
    const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false });
    if (!gl) throw new Error("Liquid Glass requires WebGL.");
    this.gl = gl;
    this.settings = settings;
    this.image = new Image();
    this.size = { width: settings.lensWidth, height: settings.lensHeight };
    try {
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) throw new Error("Unable to create WebGL shader.");
      if (type === gl.VERTEX_SHADER) this.vertex = shader;
      else this.fragment = shader;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const stage = type === gl.VERTEX_SHADER ? "vertex" : "fragment";
        const details = gl.getShaderInfoLog(shader)?.trim();
        throw new Error(
          details || `Liquid Glass ${stage} shader compilation failed (context lost: ${gl.isContextLost()}).`
        );
      }
      return shader;
    };
    const program = gl.createProgram();
    if (!program) throw new Error("Unable to create WebGL program.");
    this.program = program;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertexShader));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragmentShader));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "Shader link failed.");
    gl.useProgram(program);
    const quad = gl.createBuffer();
    if (!quad) throw new Error("Unable to create WebGL buffer.");
    this.quad = quad;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    [
      "u_bg","u_res","u_center","u_size","u_bgScale","u_bgOffset","u_blurAmount","u_radius",
      "u_zRadius","u_refract","u_chroma","u_edgeHL","u_specular","u_fresnel","u_brightness",
      "u_saturation","u_shadowAlpha","u_shadowSpread","u_darkTint","u_bevelMode","u_button","u_pressed"
      ,"u_trackStart","u_trackEnd","u_trackY","u_valueX","u_distortion","u_tintStrength","u_opacity",
      "u_sampleBackground","u_materialMorph","u_tint"
      ,"u_tintColor","u_trackBaseColor","u_trackFillColor","u_trackRadius"
    ].forEach((name) => { this.uniforms[name] = gl.getUniformLocation(program, name); });
    const texture = gl.createTexture();
    if (!texture) throw new Error("Unable to create WebGL texture.");
    this.texture = texture;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.uniforms.u_bg, 0);
    canvas.addEventListener("webglcontextlost", this.handleLoss);
    this.loadSource(imageUrl);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  private loadSource(url: string) {
    const source = new URL(url, this.canvas.ownerDocument.baseURI);
    const page = new URL(this.canvas.ownerDocument.baseURI);
    if (source.protocol !== page.protocol || source.host !== page.host) throw new Error("Liquid Glass source must be same-origin.");
    if (this.positionFrame) window.cancelAnimationFrame(this.positionFrame);
    this.positionFrame = 0;
    this.image.removeEventListener("load", this.handleImageLoad);
    this.image.removeEventListener("error", this.fail);
    this.video?.removeEventListener("loadeddata", this.handleVideoReady);
    this.video?.removeEventListener("error", this.fail);
    if (this.video && this.ownedVideo) this.video.pause();
    this.video = null;
    this.ownedVideo = false;
    this.ready = false;
    if (isVideoUrl(url)) {
      const video = this.canvas.ownerDocument.createElement("video");
      this.ownedVideo = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "auto";
      this.video = video;
      if (this.running) this.positionFrame = window.requestAnimationFrame(this.videoFrame);
      video.addEventListener("error", this.fail, { once: true });
      video.addEventListener("loadeddata", this.handleVideoReady, { once: true });
      video.src = source.href;
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0) {
        this.handleVideoReady();
      } else {
        video.load();
      }
      return;
    }
    this.image = new Image();
    this.image.addEventListener("load", this.handleImageLoad, { once: true });
    this.image.addEventListener("error", this.fail, { once: true });
    this.image.src = source.href;
    if (this.image.complete && this.image.naturalWidth > 0) this.handleImageLoad();
  }

  private videoFrame = () => {
    if (!this.running || this.disposed || this.lost || !this.video) return;
    this.draw();
    this.positionFrame = window.requestAnimationFrame(this.videoFrame);
  };

  start() {
    if (this.running || this.disposed || this.lost) return;
    this.running = true;
    if (this.video) {
      if (this.ownedVideo) void this.video.play().catch(() => this.fail());
      this.positionFrame = window.requestAnimationFrame(this.videoFrame);
    }
  }

  stop() {
    this.running = false;
    window.cancelAnimationFrame(this.positionFrame);
    this.positionFrame = 0;
    if (this.video && this.ownedVideo) this.video.pause();
  }

  setImage(url: string) {
    if (this.disposed || this.lost || this.failed) return;
    if (this.video?.currentSrc === url || this.video?.src === url || this.image.currentSrc === url || this.image.src === url) return;
    this.ready = false;
    this.gl.clearColor(0, 0, 0, 0);
    this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    this.loadSource(url);
  }
  setSettings(settings: LiquidGlassSettings) { this.settings = settings; this.size = { width: settings.lensWidth, height: settings.lensHeight }; this.draw(); }
  setGeometry(
    x: number,
    y: number,
    stretch: number,
    pressed: boolean,
    morph = 1,
    materialMorph = 1,
    button = 0
  ) {
    this.center = { x, y };
    this.stretch = stretch;
    this.pressed = pressed;
    this.button = button;
    this.morph = Math.max(0, Math.min(1, morph));
    this.materialMorph = Math.max(0, Math.min(1, materialMorph));
    this.draw();
  }
  setTrack(start: number, end: number, y: number, value: number, radius = 2.5) {
    this.track = { start, end, y, value, radius };
    this.draw();
  }
  setTrackColors(base: [number, number, number], fill: [number, number, number]) {
    this.trackColors = { base, fill };
    this.draw();
  }
  setBackgroundSampling(enabled: boolean) {
    this.sampleBackground = enabled;
    this.draw();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop();
    this.ready = false;
    this.image.removeEventListener("load", this.handleImageLoad);
    this.image.removeEventListener("error", this.fail);
    this.video?.removeEventListener("loadeddata", this.handleVideoReady);
    this.video?.removeEventListener("error", this.fail);
    this.canvas.removeEventListener("webglcontextlost", this.handleLoss);
    // A lost or failing driver must not prevent the remaining resources from retiring.
    const cleanup = [
      () => { if (this.texture) this.gl.deleteTexture(this.texture); },
      () => { if (this.quad) this.gl.deleteBuffer(this.quad); },
      () => { if (this.program) this.gl.deleteProgram(this.program); },
      () => { if (this.vertex) this.gl.deleteShader(this.vertex); },
      () => { if (this.fragment) this.gl.deleteShader(this.fragment); },
      () => { if (!this.lost && !this.gl.isContextLost()) this.gl.getExtension("WEBGL_lose_context")?.loseContext(); },
    ];
    for (const retire of cleanup) {
      try { retire(); } catch { /* keep retiring the remaining resources */ }
    }
    this.texture = null;
    this.quad = null;
    this.program = null;
    this.vertex = null;
    this.fragment = null;
  }
  resize(width: number, height: number) {
    if (this.disposed || this.lost || this.failed) return;
    try {
      const safeWidth = Number.isFinite(width) ? Math.max(1, width) : 1;
      const safeHeight = Number.isFinite(height) ? Math.max(1, height) : 1;
      const limit = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number;
      if (!Number.isFinite(limit) || limit < 1) throw new Error("Invalid WebGL texture limit");
      const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1), limit / safeWidth, limit / safeHeight, Math.sqrt(2_000_000 / (safeWidth * safeHeight)));
      this.canvas.width = Math.max(1, Math.floor(safeWidth * scale));
      this.canvas.height = Math.max(1, Math.floor(safeHeight * scale));
      this.canvas.style.width = `${safeWidth}px`;
      this.canvas.style.height = `${safeHeight}px`;
      this.draw();
    } catch { this.fail(); }
  }
  draw() {
    if (!this.ready || this.disposed || this.lost || this.failed || !this.texture || !this.program || this.gl.isContextLost()) return;
    try {
    const { gl, canvas, settings: s } = this;
    const source = this.video ?? this.image;
    const sourceWidth = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const sourceHeight = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
    const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
    if (!sourceWidth || !sourceHeight || sourceWidth > limit || sourceHeight > limit) throw new Error("Invalid glass source size");
    if (this.video) {
      if (this.video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.video);
      if (gl.getError() !== gl.NO_ERROR) throw new Error("Liquid Glass video upload failed");
    }
    const dpr = canvas.width / Math.max(1, canvas.clientWidth);
    const rect = canvas.getBoundingClientRect();
    const backgroundElement = canvas.ownerDocument.querySelector<HTMLElement>("[data-liquid-glass-background]");
    const measuredBackgroundRect = backgroundElement?.getBoundingClientRect();
    const backgroundRect = measuredBackgroundRect && measuredBackgroundRect.width > 0 && measuredBackgroundRect.height > 0
      ? measuredBackgroundRect
      : {
          left: 0,
          top: 0,
          right: window.innerWidth,
          bottom: window.innerHeight,
          width: window.innerWidth,
          height: window.innerHeight
        };
    const viewportWidth = Math.max(1, backgroundRect.width);
    const viewportHeight = Math.max(1, backgroundRect.height);
    const imageRatio = sourceWidth / sourceHeight;
    const viewRatio = viewportWidth / viewportHeight;
    const bg = imageRatio > viewRatio
      ? { sx: viewRatio / imageRatio, sy: 1, ox: (1 - viewRatio / imageRatio) / 2, oy: 0 }
      : { sx: 1, sy: imageRatio / viewRatio, ox: 0, oy: (1 - imageRatio / viewRatio) / 2 };
    const localScaleX = rect.width / viewportWidth;
    const localScaleY = rect.height / viewportHeight;
    const localOffsetX = (rect.left - backgroundRect.left) / viewportWidth;
    const localOffsetY = (backgroundRect.bottom - rect.bottom) / viewportHeight;
    const restingWidth = this.button > .5 ? 36 : 34;
    const restingHeight = this.button > .5 ? 24 : 22;
    const baseWidth = restingWidth + (this.size.width - restingWidth) * this.morph;
    const baseHeight = restingHeight + (this.size.height - restingHeight) * this.morph;
    const width = baseWidth * (1 + this.stretch);
    const height = baseHeight * (1 - this.stretch * .48);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.uniforms.u_res, canvas.width, canvas.height);
    gl.uniform2f(this.uniforms.u_center, this.center.x*dpr, this.center.y*dpr);
    gl.uniform2f(this.uniforms.u_size, width*dpr, height*dpr);
    gl.uniform2f(this.uniforms.u_bgScale, localScaleX * bg.sx, localScaleY * bg.sy);
    gl.uniform2f(
      this.uniforms.u_bgOffset,
      localOffsetX * bg.sx + bg.ox,
      localOffsetY * bg.sy + bg.oy
    );
    gl.uniform1f(this.uniforms.u_blurAmount, s.blur);
    gl.uniform1f(this.uniforms.u_radius, Math.min(s.radius,height*.5)*dpr);
    gl.uniform1f(this.uniforms.u_zRadius, s.depth*dpr);
    gl.uniform1f(this.uniforms.u_refract, s.refraction);
    gl.uniform1f(this.uniforms.u_chroma, s.chromaticAberration);
    gl.uniform1f(this.uniforms.u_edgeHL, s.edgeHighlight);
    gl.uniform1f(this.uniforms.u_specular, s.specular);
    gl.uniform1f(this.uniforms.u_fresnel, s.fresnel);
    gl.uniform1f(this.uniforms.u_brightness, s.brightness);
    gl.uniform1f(this.uniforms.u_saturation, s.saturation);
    gl.uniform1f(this.uniforms.u_shadowAlpha, s.shadow);
    gl.uniform1f(this.uniforms.u_shadowSpread, (12+s.shadow*18)*dpr);
    gl.uniform1f(this.uniforms.u_darkTint, s.darkTint);
    gl.uniform1f(this.uniforms.u_distortion, s.distortion);
    gl.uniform1f(this.uniforms.u_tintStrength, s.tintStrength);
    gl.uniform1f(this.uniforms.u_tint, s.tint);
    gl.uniform3fv(this.uniforms.u_tintColor, s.tintColor);
    gl.uniform1f(this.uniforms.u_opacity, s.opacity);
    gl.uniform1f(this.uniforms.u_sampleBackground, this.sampleBackground ? 1 : 0);
    gl.uniform1f(this.uniforms.u_materialMorph, this.materialMorph);
    gl.uniform3f(this.uniforms.u_trackBaseColor, this.trackColors.base[0], this.trackColors.base[1], this.trackColors.base[2]);
    gl.uniform3f(this.uniforms.u_trackFillColor, this.trackColors.fill[0], this.trackColors.fill[1], this.trackColors.fill[2]);
    gl.uniform1f(this.uniforms.u_bevelMode, s.bevel);
    gl.uniform1f(this.uniforms.u_button, this.button);
    gl.uniform1f(this.uniforms.u_pressed, this.pressed ? 1 : 0);
    gl.uniform1f(this.uniforms.u_trackStart, this.track.start*dpr);
    gl.uniform1f(this.uniforms.u_trackEnd, this.track.end*dpr);
    gl.uniform1f(this.uniforms.u_trackY, this.track.y*dpr);
    gl.uniform1f(this.uniforms.u_valueX, this.track.value*dpr);
    gl.uniform1f(this.uniforms.u_trackRadius, this.track.radius*dpr);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (gl.getError() !== gl.NO_ERROR) throw new Error("Liquid Glass draw failed");
    } catch { this.fail(); }
  }
}
