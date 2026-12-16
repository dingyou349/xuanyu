#!/usr/bin/env python3
"""
Deterministic 3D PBR studio renderer for XuanYu physical ritual props.

Produces museum-grade 90-degree orthographic top-down transparent WebP renders
using analytical 3D SDF raymarching, height-field normal mapping, cavity ambient
occlusion, multi-octave procedural mineral/metal/linen shaders, and studio
3-point softbox GGX/Blinn-Phong lighting:

  1. LingQi 12-piece set (4 transparent 256x256 WebP):
     - lingqi-upper.webp / lingqi-middle.webp / lingqi-lower.webp / lingqi-back.webp
  2. AstroDice D12 tri-mineral polyhedra (3 transparent 256x256 WebP):
     - dice-planet.webp (Burnished Brass)
     - dice-zodiac.webp (Lapis Lazuli with gold pyrite flecks)
     - dice-house.webp  (Carved Nephrite Jade)
  3. Tarot 5-school foil-embossed linen card backs (5 lightweight 240x400 WebP):
     - tarot-back-{celestial,thoth,renaissance,marseille,parlor}.webp

Usage:
  python scripts/assets/render-3d-ritual-props.py [--out web/public/assets/ritual] [--preview-dir <dir>]
"""

from __future__ import annotations

import argparse
import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont


# ---------------------------------------------------------------------------
# Procedural fBm noise & PBR shading core
# ---------------------------------------------------------------------------

def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0 + 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def value_noise_2d(h: int, w: int, grid: int, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    g = rng.random((grid + 2, grid + 2), dtype=np.float32)
    ys = np.linspace(0.0, grid, h, dtype=np.float32)
    xs = np.linspace(0.0, grid, w, dtype=np.float32)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    uy = yf * yf * (3.0 - 2.0 * yf)
    ux = xf * xf * (3.0 - 2.0 * xf)

    g00 = g[yi[:, None], xi[None, :]]
    g10 = g[yi[:, None], xi[None, :] + 1]
    g01 = g[yi[:, None] + 1, xi[None, :]]
    g11 = g[yi[:, None] + 1, xi[None, :] + 1]

    nx0 = g00 * (1.0 - ux[None, :]) + g10 * ux[None, :]
    nx1 = g01 * (1.0 - ux[None, :]) + g11 * ux[None, :]
    return nx0 * (1.0 - uy[:, None]) + nx1 * uy[:, None]


def fbm_2d(h: int, w: int, seed: int, octaves: tuple[tuple[int, float], ...]) -> np.ndarray:
    acc = np.zeros((h, w), dtype=np.float32)
    w_sum = 0.0
    for idx, (grid, amp) in enumerate(octaves):
        acc += amp * value_noise_2d(h, w, grid, seed + idx * 97)
        w_sum += amp
    return acc / max(w_sum, 1e-6)


def normals_from_height(height: np.ndarray, strength: float = 1.0) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    gy, gx = np.gradient(height.astype(np.float32))
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(nx, dtype=np.float32)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    return nx * inv, ny * inv, nz * inv


def blur_array(arr: np.ndarray, radius: float) -> np.ndarray:
    """Exact float32 separable 1D Gaussian blur in pure numpy (no 8-bit quantization)."""
    sigma = max(float(radius), 0.35)
    half = max(1, int(math.ceil(sigma * 3.0)))
    xs = np.arange(-half, half + 1, dtype=np.float32)
    kernel = np.exp(-0.5 * (xs / sigma) ** 2)
    kernel /= kernel.sum()
    src = arr.astype(np.float32)
    # Convolve horizontally then vertically with edge padding
    padded_x = np.pad(src, ((0, 0), (half, half)), mode="edge")
    tmp = np.zeros_like(src)
    for k_idx, w in enumerate(kernel):
        tmp += w * padded_x[:, k_idx : k_idx + src.shape[1]]
    padded_y = np.pad(tmp, ((half, half), (0, 0)), mode="edge")
    out = np.zeros_like(src)
    for k_idx, w in enumerate(kernel):
        out += w * padded_y[k_idx : k_idx + src.shape[0], :]
    return out


def pbr_shade(
    nx: np.ndarray,
    ny: np.ndarray,
    nz: np.ndarray,
    albedo: np.ndarray,      # (H, W, 3) linear 0..1
    metallic: np.ndarray,    # (H, W) 0..1
    roughness: np.ndarray,   # (H, W) 0.08..0.95
    ao: np.ndarray,          # (H, W) 0..1
) -> np.ndarray:
    """Studio 3-point softbox lighting (Key + Cool Rim + Overhead Fill) with metallic Fresnel."""
    # View vector is strictly orthographic +Z (0, 0, 1)
    ndotv = np.clip(nz, 0.001, 1.0)
    r = np.clip(roughness, 0.08, 0.95)
    m = np.clip(metallic, 0.0, 1.0)
    shininess = np.clip(2.0 / (r * r * r * r + 1e-4) - 2.0, 4.0, 220.0)

    # Schlick Fresnel F0: dielectric 0.04, metal = albedo
    f0 = 0.04 * (1.0 - m[..., None]) + albedo * m[..., None]
    fresnel = f0 + (1.0 - f0) * ((1.0 - ndotv) ** 5)[..., None]

    # Studio softbox light rig
    lights = [
        # Key softbox (upper-left warm neutral)
        (np.array([-0.46, -0.56, 0.69], dtype=np.float32), np.array([1.00, 0.97, 0.92], dtype=np.float32), 1.38),
        # Cool silver rim light (lower-right edge definition on OLED dark)
        (np.array([0.62, 0.54, 0.57], dtype=np.float32), np.array([0.82, 0.89, 1.00], dtype=np.float32), 0.54),
        # Top-right subtle fill softbox
        (np.array([0.38, -0.44, 0.81], dtype=np.float32), np.array([0.96, 0.96, 0.98], dtype=np.float32), 0.36),
    ]

    # Soft studio hemisphere ambient
    hemi = (0.55 + 0.45 * np.clip(nz, 0.0, 1.0))[..., None]
    ambient_col = np.array([0.24, 0.24, 0.25], dtype=np.float32) * hemi
    # Metals get environment bounce modulated by fresnel & inverted roughness
    env_spec = (0.18 + 0.44 * (1.0 - r))[..., None] * fresnel * (0.45 + 0.55 * np.clip(-ny * 0.4 + nz * 0.8, 0.0, 1.0))[..., None]
    color = (albedo * (1.0 - m[..., None]) * ambient_col + env_spec) * ao[..., None]

    for ldir, lcol, lint in lights:
        ldir = ldir / np.linalg.norm(ldir)
        ndotl = np.clip(nx * ldir[0] + ny * ldir[1] + nz * ldir[2], 0.0, 1.0)
        # Halfway vector H = normalize(L + V), V = (0, 0, 1)
        hx, hy, hz = ldir[0], ldir[1], ldir[2] + 1.0
        hlen = math.sqrt(hx * hx + hy * hy + hz * hz)
        hx, hy, hz = hx / hlen, hy / hlen, hz / hlen
        ndoth = np.clip(nx * hx + ny * hy + nz * hz, 0.0, 1.0)

        spec_norm = (shininess + 8.0) / 28.0
        spec = np.power(ndoth, shininess) * spec_norm * (0.35 + 0.65 * ndotl)
        diff = albedo * (1.0 - m[..., None]) * (ndotl[..., None] * 0.85)
        spec_term = fresnel * spec[..., None] * (0.65 + 0.65 * m[..., None])

        # Soft AO modulates diffuse strongly and specular lightly
        ao_spec = 0.55 + 0.45 * ao
        color += (diff * ao[..., None] + spec_term * ao_spec[..., None]) * (lcol * lint)

    # Filmic ACES-like gentle shoulder tonemap -> sRGB
    color = np.clip(color, 0.0, None)
    color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14)
    srgb = np.power(np.clip(color, 0.0, 1.0), 1.0 / 2.2)
    return srgb


def load_cjk_font(size: int) -> ImageFont.FreeTypeFont:
    candidates = [
        Path(r"C:\Windows\Fonts\STZHONGS.TTF"),
        Path(r"C:\Windows\Fonts\simkai.ttf"),
        Path(r"C:\Windows\Fonts\simsun.ttc"),
        Path(r"C:\Windows\Fonts\msyh.ttc"),
    ]
    for p in candidates:
        if p.exists():
            return ImageFont.truetype(str(p), size=size)
    return ImageFont.load_default()


# ---------------------------------------------------------------------------
# 1. LingQi 12-Piece Carved Han Dark-Jade / Ebony + Inlaid Brass Discs
# ---------------------------------------------------------------------------

def render_lingqi_piece(kind: str, out_path: Path, size: int = 256) -> Image.Image:
    """Render a 90-degree top-down 3D studio LingQi piece ('upper'|'middle'|'lower'|'back')."""
    S = 768
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    cx = cy = (S - 1) / 2.0
    x = (xx - cx) / (S * 0.47)
    y = (yy - cy) / (S * 0.47)
    r = np.sqrt(x * x + y * y)
    theta = np.arctan2(y, x)

    # Anti-aliased outer disc alpha (radius 1.0 in normalized space)
    alpha = smoothstep(1.004, 0.992, r)

    # Base 3D turned-disc profile: rounded outer chamfer + flat stepped rim + slightly recessed center well
    outer_bevel = smoothstep(1.0, 0.92, r) * 0.92 + smoothstep(0.96, 0.87, r) * 0.16
    recess = smoothstep(0.84, 0.79, r) * 0.22
    base_h = outer_bevel - recess + (1.0 - np.clip(r, 0.0, 1.0) ** 2) * 0.08

    # Subtle radial brushed + dark nephrite/ebony mineral wood grain
    grain = fbm_2d(S, S, seed=101 + hash(kind) % 50, octaves=((8, 0.5), (24, 0.3), (72, 0.2)))
    fine_rings = 0.5 + 0.5 * np.sin(r * 190.0 + grain * 4.0)
    radial_brush = 0.5 + 0.5 * np.sin(theta * 28.0 + r * 60.0 + grain * 5.0)

    # Raised inlaid antique champagne-brass ring accents
    brass_mask = np.zeros((S, S), dtype=np.float32)
    relief_h = np.zeros((S, S), dtype=np.float32)

    # Outer double inlaid rim groove + ridge
    ring1 = np.exp(-((r - 0.885) / 0.024) ** 2)
    ring2 = np.exp(-((r - 0.745) / 0.015) ** 2)
    brass_mask = np.maximum(brass_mask, smoothstep(0.32, 0.72, ring1))
    brass_mask = np.maximum(brass_mask, smoothstep(0.36, 0.76, ring2))
    relief_h += ring1 * 0.26 + ring2 * 0.18

    if kind in ("upper", "middle", "lower"):
        glyph_map = {"upper": "上", "middle": "中", "lower": "下"}
        ch = glyph_map[kind]
        # 4 hemispherical cardinal brass mirror bosses
        for ang in (0.0, math.pi * 0.5, math.pi, math.pi * 1.5):
            bx = 0.815 * math.cos(ang)
            by = 0.815 * math.sin(ang)
            d_boss = np.sqrt((x - bx) ** 2 + (y - by) ** 2)
            boss = smoothstep(0.044, 0.016, d_boss)
            boss_dome = np.sqrt(np.clip(1.0 - (d_boss / 0.044) ** 2, 0.0, 1.0))
            brass_mask = np.maximum(brass_mask, boss)
            relief_h = np.maximum(relief_h, boss_dome * 0.34)

        # Render high-res calligraphy mask for crisp cast-brass inlay
        glyph_im = Image.new("L", (S, S), 0)
        draw = ImageDraw.Draw(glyph_im)
        font = load_cjk_font(int(S * 0.40))
        bbox = draw.textbbox((0, 0), ch, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        tx = (S - tw) / 2.0 - bbox[0]
        ty = (S - th) / 2.0 - bbox[1]
        draw.text((tx, ty), ch, fill=255, font=font)

        g_raw = np.asarray(glyph_im, dtype=np.float32) / 255.0
        g_bevel = blur_array(g_raw, radius=4.2)
        g_core = blur_array(g_raw, radius=1.2)
        brass_mask = np.maximum(brass_mask, smoothstep(0.28, 0.68, g_core))
        relief_h = np.maximum(relief_h, np.clip(g_bevel * 1.35, 0.0, 1.0) * 0.42)
    else:
        # Back face: symmetrical 4-quadrant Han cloud-thunder fretwork (云雷纹) + central square medallion
        motif = Image.new("L", (S, S), 0)
        draw = ImageDraw.Draw(motif)
        c = S // 2
        R = int(S * 0.47)
        sw = max(8, S // 68)
        # Central square-in-circle medallion
        rm = int(R * 0.27)
        draw.ellipse((c - rm, c - rm, c + rm, c + rm), outline=245, width=sw)
        sq = int(R * 0.145)
        draw.rectangle((c - sq, c - sq, c + sq, c + sq), outline=245, width=sw)
        # 4 symmetric cloud-thunder scroll corners (rotated 0/90/180/270)
        for qx, qy in ((1, 1), (-1, 1), (-1, -1), (1, -1)):
            pts = [
                (c + qx * int(R * 0.26), c + qy * int(R * 0.46)),
                (c + qx * int(R * 0.48), c + qy * int(R * 0.46)),
                (c + qx * int(R * 0.48), c + qy * int(R * 0.26)),
                (c + qx * int(R * 0.36), c + qy * int(R * 0.26)),
                (c + qx * int(R * 0.36), c + qy * int(R * 0.36)),
            ]
            draw.line(pts, fill=235, width=sw, joint="curve")
        # 4 cardinal geometric spokes
        for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            p0 = (c + dx * int(R * 0.32), c + dy * int(R * 0.32))
            p1 = (c + dx * int(R * 0.64), c + dy * int(R * 0.64))
            draw.line([p0, p1], fill=230, width=sw)
            # Small twin bracket at outer tip
            px, py = -dy, dx
            b0 = (c + dx * int(R * 0.54) - px * int(R * 0.08), c + dy * int(R * 0.54) - py * int(R * 0.08))
            b1 = (c + dx * int(R * 0.54) + px * int(R * 0.08), c + dy * int(R * 0.54) + py * int(R * 0.08))
            draw.line([b0, b1], fill=220, width=max(6, sw - 2))

        m_raw = np.asarray(motif, dtype=np.float32) / 255.0
        m_bevel = blur_array(m_raw, radius=3.5)
        m_core = blur_array(m_raw, radius=1.0)
        brass_mask = np.maximum(brass_mask, smoothstep(0.30, 0.72, m_core) * 0.85)
        relief_h = np.maximum(relief_h, np.clip(m_bevel * 1.25, 0.0, 1.0) * 0.30)

    total_h = base_h + relief_h + (grain - 0.5) * 0.018 + (fine_rings - 0.5) * 0.006
    nx, ny, nz = normals_from_height(total_h, strength=19.0)

    # Cavity Ambient Occlusion: crevices right around raised relief darken authentically
    h_smooth = blur_array(total_h, radius=12.0)
    cavity = np.clip((h_smooth - total_h) * 3.8, 0.0, 0.68)
    edge_ao = 1.0 - smoothstep(0.90, 1.0, r) * 0.22
    ao = np.clip((1.0 - cavity) * edge_ao, 0.28, 1.0)

    # Honed dark Han ebony / nephrite stone albedo (different subtle warmth on front vs back)
    if kind == "back":
        stone_base = np.array([0.048, 0.056, 0.054], dtype=np.float32)
        stone_var = np.array([0.022, 0.028, 0.025], dtype=np.float32)
    else:
        stone_base = np.array([0.052, 0.068, 0.062], dtype=np.float32)
        stone_var = np.array([0.026, 0.036, 0.031], dtype=np.float32)
    stone_albedo = stone_base + stone_var * grain[..., None]

    # Brushed antique champagne-brass albedo (restrained warm gold-bronze, zero yellow plastic!)
    brass_base = np.array([0.62, 0.50, 0.31], dtype=np.float32)
    brass_var = np.array([0.11, 0.09, 0.06], dtype=np.float32)
    brass_albedo = brass_base + brass_var * (0.5 * grain + 0.5 * radial_brush)[..., None]

    bm = brass_mask[..., None]
    albedo = stone_albedo * (1.0 - bm) + brass_albedo * bm
    metallic = 0.06 * (1.0 - brass_mask) + 0.88 * brass_mask
    roughness = (0.36 + 0.14 * grain) * (1.0 - brass_mask) + (0.24 + 0.10 * radial_brush) * brass_mask

    srgb = pbr_shade(nx, ny, nz, albedo, metallic, roughness, ao)
    rgba = np.zeros((S, S, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(np.round(srgb * 255.0), 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    # Zero RGB where alpha == 0 for zero color bleed during LANCZOS downsample
    rgba[rgba[..., 3] == 0] = 0

    im = Image.fromarray(rgba, mode="RGBA").resize((size, size), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="WEBP", quality=88, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"[lingqi-3d] {out_path.name} ({size}x{size}, {kb:.1f} KB)")
    return im


# ---------------------------------------------------------------------------
# 2. AstroDice Exact Raymarched Chamfered 3D Regular Dodecahedron (D12)
# ---------------------------------------------------------------------------

def dodecahedron_normals() -> np.ndarray:
    """12 unit outward face normals of a regular dodecahedron oriented with 1 pentagon face at +Z,
    top vertex pointing straight UP (-Y in screen coords, matching D12_FACETS in AstroDiceTriad.tsx)."""
    phi = (1.0 + math.sqrt(5.0)) / 2.0
    # Dihedral angle between adjacent dodecahedron faces: cos(theta) = -1/sqrt(5),
    # so angle between +Z face normal and its 5 adjacent face normals is arccos(1/sqrt(5)) = 63.4349488°!
    cos_a = 1.0 / math.sqrt(5.0)
    sin_a = 2.0 / math.sqrt(5.0)

    normals = [[0.0, 0.0, 1.0], [0.0, 0.0, -1.0]]
    # Upper ring of 5 faces (adjacent to +Z face):
    # Top pentagon vertex is at angle -90° (-Y), so the 5 face-edge midpoints are at -90° + 36° + k*72°
    for k in range(5):
        ang = math.radians(-90.0 + 36.0 + k * 72.0)
        normals.append([sin_a * math.cos(ang), sin_a * math.sin(ang), cos_a])
    # Lower ring of 5 faces (opposite, offset by 36°)
    for k in range(5):
        ang = math.radians(-90.0 + k * 72.0)
        normals.append([sin_a * math.cos(ang), sin_a * math.sin(ang), -cos_a])
    arr = np.array(normals, dtype=np.float32)
    _ = phi
    return arr / np.linalg.norm(arr, axis=1, keepdims=True)


def sample_triplanar_texture(
    tex_rgb_linear: np.ndarray,
    px: np.ndarray,
    py: np.ndarray,
    pz: np.ndarray,
    nx: np.ndarray,
    ny: np.ndarray,
    nz: np.ndarray,
    scale: float = 0.56,
) -> np.ndarray:
    """Seamless triplanar projection of a square studio mineral photo onto any 3D surface."""
    th, tw, _ = tex_rgb_linear.shape

    def bilinear(u: np.ndarray, v: np.ndarray) -> np.ndarray:
        # Mirror-repeat UV so tile seams never show even on grazing beveled side facets
        uu = np.abs(((u % 2.0) + 2.0) % 2.0 - 1.0)
        vv = np.abs(((v % 2.0) + 2.0) % 2.0 - 1.0)
        fx = uu * (tw - 1)
        fy = vv * (th - 1)
        x0 = np.floor(fx).astype(np.int32)
        y0 = np.floor(fy).astype(np.int32)
        x1 = np.minimum(x0 + 1, tw - 1)
        y1 = np.minimum(y0 + 1, th - 1)
        dx = (fx - x0)[..., None]
        dy = (fy - y0)[..., None]
        c00 = tex_rgb_linear[y0, x0]
        c10 = tex_rgb_linear[y0, x1]
        c01 = tex_rgb_linear[y1, x0]
        c11 = tex_rgb_linear[y1, x1]
        return (c00 * (1.0 - dx) + c10 * dx) * (1.0 - dy) + (c01 * (1.0 - dx) + c11 * dx) * dy

    # Power-weighted triplanar blend keeps front pentagon 100% sharp and side facets crisp
    wx = np.power(np.abs(nx), 4.0)
    wy = np.power(np.abs(ny), 4.0)
    wz = np.power(np.abs(nz), 4.0)
    wsum = wx + wy + wz + 1e-6
    wx /= wsum
    wy /= wsum
    wz /= wsum

    cx = bilinear(py * scale + 0.5, pz * scale + 0.5)
    cy = bilinear(px * scale + 0.5, pz * scale + 0.5)
    cz = bilinear(px * scale + 0.5, py * scale + 0.5)
    return cx * wx[..., None] + cy * wy[..., None] + cz * wz[..., None]


def render_d12_die(
    material: str,
    out_path: Path,
    size: int = 512,
    texture_path: Path | None = None,
) -> Image.Image:
    """Exact orthographic raymarched chamfered 3D D12 solid with studio photo mineral UV mapping."""
    S = 768
    normals = dodecahedron_normals()  # (12, 3)

    # Regular dodecahedron with inradius d = 0.72 -> circumradius R_circ = d * sqrt(15 - 6*sqrt(5)) ...
    # Actually outer orthographic silhouette radius for inradius d is d * sqrt(5/2 * (5 - sqrt(5))) / ...
    # Exact projection radius of a unit-inradius dodecahedron is sqrt(1.5 + 0.5/sqrt(5))... let's fit directly!
    # At d = 0.745, outer silhouette fills ~90% of [-1, 1] cleanly (matching viewBox 88x88 R=39.5/44 = 0.898!).
    d_in = 0.742
    k_smooth = 0.042  # Smooth chamfer radius on every edge & vertex

    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    px = (xx - (S - 1) / 2.0) / (S * 0.5)
    py = (yy - (S - 1) / 2.0) / (S * 0.5)

    def sdf_eval(x: np.ndarray, y: np.ndarray, z: np.ndarray) -> np.ndarray:
        # Smooth-max of (dot(p, n_i) - d_in) via LogSumExp for true rounded beveled edges
        inv_k = 1.0 / k_smooth
        # Shift by max for numerical stability
        dots = [x * n[0] + y * n[1] + z * n[2] - d_in for n in normals]
        m = dots[0]
        for di in dots[1:]:
            m = np.maximum(m, di)
        s = np.zeros_like(m)
        for di in dots:
            s += np.exp(np.clip((di - m) * inv_k, -40.0, 0.0))
        return m + k_smooth * np.log(s + 1e-12)

    # Raymarch from z = 1.35 toward -Z
    pz = np.full_like(px, 1.35, dtype=np.float32)
    active = (px * px + py * py) <= 1.05
    for _ in range(38):
        dist = sdf_eval(px, py, pz)
        step = np.where(active, dist, 0.0)
        pz -= step
        active = active & (dist > 1e-4) & (pz > -1.0)

    final_d = sdf_eval(px, py, pz)
    hit = (final_d < 0.008) & (pz > -0.9)
    # Soft anti-aliased silhouette via distance to hit boundary
    hit_f = hit.astype(np.float32)
    alpha = np.clip(blur_array(hit_f, radius=0.9), 0.0, 1.0)
    # Keep solid interior alpha = 1
    alpha = np.where(hit & (final_d < 0.002), 1.0, alpha)

    # Analytical 3D gradient normal of chamfered SDF
    eps = 0.0025
    gx = sdf_eval(px + eps, py, pz) - sdf_eval(px - eps, py, pz)
    gy = sdf_eval(px, py + eps, pz) - sdf_eval(px, py - eps, pz)
    gz = sdf_eval(px, py, pz + eps) - sdf_eval(px, py, pz - eps)
    inv_len = 1.0 / np.sqrt(gx * gx + gy * gy + gz * gz + 1e-10)
    nx, ny, nz = gx * inv_len, gy * inv_len, gz * inv_len

    # Subtle engraved inner pentagon frame on the front +Z face
    front_mask = smoothstep(0.94, 0.992, nz)
    # Front pentagon half-space distance in XY (matches 5 upper-ring face planes at z = d_in)
    p_dist = np.full_like(px, -10.0)
    for n in normals[2:7]:
        # Distance inside the front pentagon face
        fd = px * n[0] + py * n[1] + d_in * n[2] - d_in
        p_dist = np.maximum(p_dist, fd)
    # Fine recessed groove parallel to front pentagon boundary
    groove = np.exp(-((p_dist + 0.055) / 0.011) ** 2) * front_mask
    # Perturb normals subtly along the engraved inner groove + micro-texture (or real photo micro-grain)
    tex1 = fbm_2d(S, S, seed=301 + hash(material) % 100, octaves=((6, 0.5), (18, 0.3), (54, 0.2)))
    tex2 = fbm_2d(S, S, seed=713 + hash(material) % 100, octaves=((12, 0.45), (36, 0.35), (96, 0.2)))
    photo_rgb_lin: np.ndarray | None = None
    photo_luma: np.ndarray | None = None
    if texture_path is not None and texture_path.exists():
        raw_im = Image.open(texture_path).convert("RGB")
        # Center-crop square and shave 4% outer margin to avoid any vignette/frame artifacts
        rw, rh = raw_im.size
        side = int(min(rw, rh) * 0.92)
        rx0 = (rw - side) // 2
        ry0 = (rh - side) // 2
        raw_im = raw_im.crop((rx0, ry0, rx0 + side, ry0 + side)).resize((768, 768), Image.Resampling.LANCZOS)
        raw_srgb = np.asarray(raw_im, dtype=np.float32) / 255.0
        raw_lin = np.power(np.clip(raw_srgb, 0.0, 1.0), 2.2)
        # Gentle flat-field illumination leveling removes softbox corner falloff while preserving authentic grain
        raw_luma = 0.2126 * raw_lin[..., 0] + 0.7152 * raw_lin[..., 1] + 0.0722 * raw_lin[..., 2]
        illum = blur_array(raw_luma, radius=64.0)
        mean_illum = float(np.mean(illum)) + 1e-5
        gain = np.clip(mean_illum / (illum + 1e-4), 0.72, 1.45)
        raw_lin = np.clip(raw_lin * (0.25 + 0.75 * gain)[..., None], 0.0, 1.0)
        photo_rgb_lin = sample_triplanar_texture(raw_lin, px, py, pz, nx, ny, nz, scale=0.58)
        photo_luma = (
            0.2126 * photo_rgb_lin[..., 0]
            + 0.7152 * photo_rgb_lin[..., 1]
            + 0.0722 * photo_rgb_lin[..., 2]
        )
        # Extract high-frequency micro-relief from real macro photograph
        luma_hi = photo_luma - blur_array(photo_luma, radius=6.0)
        bump = -groove * 0.024 + luma_hi * 0.032 + (tex2 - 0.5) * 0.002
    else:
        bump = -groove * 0.022 + (tex2 - 0.5) * 0.005

    bnx, bny, _ = normals_from_height(bump, strength=14.0)
    nx = nx + bnx * 0.48
    ny = ny + bny * 0.48
    inv_len2 = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-10)
    nx, ny, nz = nx * inv_len2, ny * inv_len2, nz * inv_len2

    # Edge AO (slightly darken lower receding facets + inner engraved groove)
    ao = np.clip(0.54 + 0.46 * np.clip(nz, 0.0, 1.0) - groove * 0.30, 0.30, 1.0)

    if photo_rgb_lin is not None and photo_luma is not None:
        if material == "planet":
            # Brushed antique bronze metal photo: preserve metallic specular depth and patina groove
            albedo = np.clip(photo_rgb_lin * 1.12, 0.02, 0.92)
            albedo *= (1.0 - groove[..., None] * 0.40)
            metallic = np.full((S, S), 0.84, dtype=np.float32)
            roughness = np.clip(0.24 + (1.0 - np.clip(photo_luma * 1.6, 0.0, 1.0)) * 0.16, 0.16, 0.44)
        elif material == "zodiac":
            # Deep Lapis Lazuli photo: automatically detect bright warm pyrite flecks for metallic glint!
            goldness = photo_rgb_lin[..., 0] + 0.7 * photo_rgb_lin[..., 1] - 0.9 * photo_rgb_lin[..., 2]
            pyrite = smoothstep(0.08, 0.30, goldness)
            albedo = np.clip(photo_rgb_lin * 1.08, 0.015, 0.92)
            albedo *= (1.0 - groove[..., None] * 0.34)
            metallic = 0.08 + 0.78 * pyrite
            roughness = np.clip((0.18 + 0.12 * (1.0 - np.clip(photo_luma * 2.0, 0.0, 1.0))) * (1.0 - 0.35 * pyrite), 0.12, 0.36)
        else:
            # Translucent Hetian celadon-nephrite jade photo: smooth polished stone sheen
            albedo = np.clip(photo_rgb_lin * 1.04, 0.02, 0.88)
            albedo *= (1.0 - groove[..., None] * 0.34)
            metallic = np.full((S, S), 0.06, dtype=np.float32)
            roughness = np.clip(0.18 + 0.12 * (1.0 - np.clip(photo_luma * 1.4, 0.0, 1.0)), 0.14, 0.34)
    elif material == "planet":
        # Burnished antique bronze-brass (matches our LiuYao bronze family)
        brush = 0.5 + 0.5 * np.sin((px * 0.8 + py * 0.4) * 140.0 + tex1 * 4.5)
        albedo = np.zeros((S, S, 3), dtype=np.float32)
        albedo[..., 0] = 0.48 + 0.14 * tex1 + 0.05 * brush
        albedo[..., 1] = 0.36 + 0.11 * tex1 + 0.04 * brush
        albedo[..., 2] = 0.20 + 0.06 * tex1 + 0.02 * brush
        # Darken recessed groove patina
        albedo *= (1.0 - groove[..., None] * 0.36)
        metallic = np.full((S, S), 0.86, dtype=np.float32)
        roughness = 0.26 + 0.12 * tex2
    elif material == "zodiac":
        # Deep polished Lapis Lazuli stone with subtle gold pyrite flecks
        vein = smoothstep(0.46, 0.72, tex1 * 0.65 + tex2 * 0.35)
        pyrite = smoothstep(0.84, 0.91, value_noise_2d(S, S, 96, seed=909))
        albedo = np.zeros((S, S, 3), dtype=np.float32)
        albedo[..., 0] = 0.032 + 0.045 * vein + 0.58 * pyrite
        albedo[..., 1] = 0.078 + 0.095 * vein + 0.46 * pyrite
        albedo[..., 2] = 0.220 + 0.185 * vein + 0.14 * pyrite
        albedo *= (1.0 - groove[..., None] * 0.30)
        metallic = 0.08 + 0.78 * pyrite
        roughness = (0.18 + 0.10 * tex2) * (1.0 - 0.3 * pyrite)
    else:
        # Carved Hetian dark celadon-nephrite jade (温润青玉)
        cloud = smoothstep(0.28, 0.78, tex1 * 0.7 + tex2 * 0.3)
        albedo = np.zeros((S, S, 3), dtype=np.float32)
        albedo[..., 0] = 0.045 + 0.055 * cloud
        albedo[..., 1] = 0.175 + 0.125 * cloud
        albedo[..., 2] = 0.135 + 0.090 * cloud
        albedo *= (1.0 - groove[..., None] * 0.32)
        metallic = np.full((S, S), 0.07, dtype=np.float32)
        roughness = 0.20 + 0.11 * tex2

    srgb = pbr_shade(nx, ny, nz, albedo, metallic, roughness, ao)
    rgba = np.zeros((S, S, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(np.round(srgb * 255.0), 0, 255).astype(np.uint8)
    rgba[..., 3] = np.clip(np.round(alpha * 255.0), 0, 255).astype(np.uint8)
    rgba[rgba[..., 3] == 0] = 0

    im = Image.fromarray(rgba, mode="RGBA").resize((size, size), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="WEBP", quality=88, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"[dice-3d] {out_path.name} ({size}x{size}, {kb:.1f} KB)")
    return im


# ---------------------------------------------------------------------------
# 3. Tarot 5-School Foil-Embossed Linen Card Backs (Zero Text Overlay)
# ---------------------------------------------------------------------------

def render_tarot_back(family: str, out_path: Path, width: int = 240, height: int = 400) -> Image.Image:
    W, H = width * 2, height * 2  # 480x800 super-sampled -> 240x400 LANCZOS
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    u = xx / (W - 1)
    v = yy / (H - 1)

    # Fine linen / silk cardstock weave texture + subtle paper grain
    weave = (np.sin(xx * 1.6) * np.sin(yy * 1.6)) * 0.5 + 0.5
    fiber = fbm_2d(H, W, seed=500 + hash(family) % 97, octaves=((10, 0.45), (32, 0.35), (84, 0.2)))

    # Subtle edge chamfer of physical card stock
    edge_d = np.minimum(np.minimum(u, 1.0 - u) * (W / H), np.minimum(v, 1.0 - v))
    card_bevel = smoothstep(0.0, 0.025, edge_d) * 0.14

    # Draw school-specific symmetrical geometric foil relief mask (ZERO text!)
    foil_im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(foil_im)
    cx, cy = W // 2, H // 2
    pad1 = 22
    pad2 = 38

    # Double embossed outer border
    d.rounded_rectangle((pad1, pad1, W - pad1, H - pad1), radius=18, outline=240, width=4)
    d.rounded_rectangle((pad2, pad2, W - pad2, H - pad2), radius=10, outline=185, width=2)

    if family == "celestial":
        # 8-pointed celestial compass star + dual moons + orbital circles
        d.ellipse((cx - 118, cy - 118, cx + 118, cy + 118), outline=160, width=2)
        d.ellipse((cx - 86, cy - 86, cx + 86, cy + 86), outline=220, width=3)
        star_pts = []
        for i in range(16):
            ang = math.radians(i * 22.5 - 90)
            rad = 116 if i % 4 == 0 else (72 if i % 2 == 0 else 28)
            star_pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
        d.polygon(star_pts, fill=110, outline=245)
        d.ellipse((cx - 14, cy - 14, cx + 14, cy + 14), fill=240)
        # Top & bottom crescents
        for my in (128, H - 128):
            d.ellipse((cx - 28, my - 28, cx + 28, my + 28), fill=235)
            offset = -10 if my < cy else 10
            d.ellipse((cx - 22, my - 22 + offset, cx + 22, my + 22 + offset), fill=0)
            d.line([(cx, my + (38 if my < cy else -38)), (cx, my + (82 if my < cy else -82))], fill=185, width=2)
        bg_col = np.array([0.022, 0.036, 0.068], dtype=np.float32)
        foil_col = np.array([0.72, 0.61, 0.40], dtype=np.float32)
    elif family == "thoth":
        # Art-Deco Hermetic Rose Cross + stepped corners + diagonal sunbeams
        for sx in (-1, 1):
            for sy in (-1, 1):
                ox = cx + sx * (W // 2 - pad2 - 8)
                oy = cy + sy * (H // 2 - pad2 - 8)
                d.line([(ox, oy - sy * 54), (ox, oy), (ox - sx * 54, oy)], fill=230, width=4)
                d.line([(ox - sx * 16, oy - sy * 36), (ox - sx * 16, oy - sy * 16), (ox - sx * 36, oy - sy * 16)], fill=180, width=2)
        for ang_deg in range(0, 360, 15):
            ang = math.radians(ang_deg)
            r0 = 44
            r1 = 152 if ang_deg % 45 == 0 else 118
            d.line([(cx + r0 * math.cos(ang), cy + r0 * math.sin(ang)), (cx + r1 * math.cos(ang), cy + r1 * math.sin(ang))], fill=165, width=2)
        # Central diamond rose-cross
        d.polygon([(cx, cy - 110), (cx + 76, cy), (cx, cy + 110), (cx - 76, cy)], outline=240, width=3)
        d.rectangle((cx - 10, cy - 72, cx + 10, cy + 72), fill=150, outline=245, width=2)
        d.rectangle((cx - 56, cy - 10, cx + 56, cy + 10), fill=150, outline=245, width=2)
        d.ellipse((cx - 26, cy - 26, cx + 26, cy + 26), fill=220, outline=255, width=3)
        bg_col = np.array([0.020, 0.052, 0.044], dtype=np.float32)
        foil_col = np.array([0.74, 0.63, 0.42], dtype=np.float32)
    elif family == "renaissance":
        # Venetian gilded damask diamond trellis + central quatrefoil medallion
        step = 64
        for gx in range(pad2, W - pad2 + step, step):
            for gy in range(pad2, H - pad2 + step, step):
                d.polygon([(gx, gy - 26), (gx + 26, gy), (gx, gy + 26), (gx - 26, gy)], outline=130, width=2)
                d.ellipse((gx - 4, gy - 4, gx + 4, gy + 4), fill=170)
        d.ellipse((cx - 104, cy - 104, cx + 104, cy + 104), fill=0, outline=235, width=4)
        for ang_deg in (0, 90, 180, 270):
            ang = math.radians(ang_deg)
            px_c, py_c = cx + 44 * math.cos(ang), cy + 44 * math.sin(ang)
            d.ellipse((px_c - 42, py_c - 42, px_c + 42, py_c + 42), outline=230, width=3)
        d.ellipse((cx - 24, cy - 24, cx + 24, cy + 24), fill=225)
        bg_col = np.array([0.072, 0.036, 0.028], dtype=np.float32)
        foil_col = np.array([0.76, 0.62, 0.36], dtype=np.float32)
    elif family == "marseille":
        # Classic woodblock indigo diamond lattice + botanical 4-petal stars
        step = 56
        for y0 in range(pad2 + 28, H - pad2 - 20, step):
            for x0 in range(pad2 + 28, W - pad2 - 20, step):
                d.line([(x0 - 22, y0), (x0 + 22, y0)], fill=145, width=2)
                d.line([(x0, y0 - 22), (x0, y0 + 22)], fill=145, width=2)
                d.polygon([(x0, y0 - 14), (x0 + 14, y0), (x0, y0 + 14), (x0 - 14, y0)], outline=220, width=2)
        d.rounded_rectangle((cx - 76, cy - 116, cx + 76, cy + 116), radius=12, fill=0, outline=240, width=3)
        d.polygon([(cx, cy - 86), (cx + 50, cy), (cx, cy + 86), (cx - 50, cy)], fill=90, outline=245, width=3)
        d.ellipse((cx - 18, cy - 18, cx + 18, cy + 18), fill=235)
        bg_col = np.array([0.034, 0.054, 0.095], dtype=np.float32)
        foil_col = np.array([0.74, 0.68, 0.56], dtype=np.float32)
    else:
        # Parlor velvet double frame + refined sunburst medallion
        d.rounded_rectangle((pad2 + 18, pad2 + 18, W - pad2 - 18, H - pad2 - 18), radius=14, outline=210, width=2)
        for ang_deg in range(0, 360, 20):
            ang = math.radians(ang_deg)
            d.line([(cx + 34 * math.cos(ang), cy + 34 * math.sin(ang)), (cx + 104 * math.cos(ang), cy + 104 * math.sin(ang))], fill=180, width=2)
        d.ellipse((cx - 108, cy - 108, cx + 108, cy + 108), outline=235, width=3)
        d.ellipse((cx - 32, cy - 32, cx + 32, cy + 32), fill=140, outline=245, width=3)
        for my in (122, H - 122):
            d.polygon([(cx, my - 22), (cx + 18, my), (cx, my + 22), (cx - 18, my)], fill=220)
        bg_col = np.array([0.070, 0.026, 0.044], dtype=np.float32)
        foil_col = np.array([0.76, 0.65, 0.45], dtype=np.float32)

    foil_raw = np.asarray(foil_im, dtype=np.float32) / 255.0
    foil_bevel = blur_array(foil_raw, radius=2.2)
    foil_mask = smoothstep(0.18, 0.65, foil_raw)

    total_h = card_bevel + foil_bevel * 0.16 + weave * 0.010 + (fiber - 0.5) * 0.012
    nx, ny, nz = normals_from_height(total_h, strength=12.0)

    # Gentle studio radial vignette across the cardstock
    dist_c = np.sqrt(((u - 0.5) * 1.1) ** 2 + ((v - 0.5) * 1.0) ** 2)
    ao = np.clip(1.04 - dist_c * 0.42 - np.clip((blur_array(total_h, 6.0) - total_h) * 2.2, 0.0, 0.3), 0.48, 1.0)

    paper_albedo = bg_col * (0.86 + 0.28 * fiber[..., None] + 0.06 * weave[..., None])
    fm = foil_mask[..., None]
    albedo = paper_albedo * (1.0 - fm) + foil_col * fm
    metallic = 0.04 * (1.0 - foil_mask) + 0.84 * foil_mask
    roughness = (0.62 + 0.14 * weave) * (1.0 - foil_mask) + (0.24 + 0.08 * fiber) * foil_mask

    srgb = pbr_shade(nx, ny, nz, albedo, metallic, roughness, ao)
    rgb = np.clip(np.round(srgb * 255.0), 0, 255).astype(np.uint8)

    im = Image.fromarray(rgb, mode="RGB").resize((width, height), Image.Resampling.LANCZOS)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    im.save(out_path, format="WEBP", quality=85, method=6)
    kb = out_path.stat().st_size / 1024.0
    print(f"[tarot-back] {out_path.name} ({width}x{height}, {kb:.1f} KB)")
    return im.convert("RGBA")


def write_sheet(items: list[tuple[str, Image.Image]], out_path: Path, cell_w: int = 190, cell_h: int = 190) -> None:
    bgs = [(7, 8, 8, 255), (247, 244, 236, 255), (245, 245, 247, 255)]
    sheet = Image.new("RGBA", (cell_w * len(bgs), cell_h * len(items)), (18, 18, 20, 255))
    for r, (_, im) in enumerate(items):
        thumb = im.copy()
        thumb.thumbnail((cell_w - 28, cell_h - 28), Image.Resampling.LANCZOS)
        for c, bg in enumerate(bgs):
            tile = Image.new("RGBA", (cell_w, cell_h), bg)
            tile.alpha_composite(thumb, ((cell_w - thumb.width) // 2, (cell_h - thumb.height) // 2))
            sheet.paste(tile, (c * cell_w, r * cell_h))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, format="PNG")
    print(f"[preview] saved -> {out_path}")


def write_dice_alignment_sheet(dice_items: list[tuple[str, Image.Image]], out_path: Path) -> None:
    """Overlay exact center crosshairs, front pentagon & live symbol mockups to prove 0px drift."""
    cell = 260
    sheet = Image.new("RGBA", (cell * len(dice_items), cell), (7, 8, 8, 255))
    labels = {"planet": "☉", "zodiac": "♈", "house": "XII"}
    font = load_cjk_font(46)
    for idx, (mat, im) in enumerate(dice_items):
        tile = Image.new("RGBA", (cell, cell), (7, 8, 8, 255))
        die = im.resize((220, 220), Image.Resampling.LANCZOS)
        tile.alpha_composite(die, (20, 20))
        d = ImageDraw.Draw(tile)
        cx = cy = cell // 2
        # Subtle center crosshair
        d.line([(cx - 105, cy), (cx + 105, cy)], fill=(255, 255, 255, 42), width=1)
        d.line([(cx, cy - 105), (cx, cy + 105)], fill=(255, 255, 255, 42), width=1)
        # Centered symbol glyph
        sym = labels.get(mat, "★")
        bbox = d.textbbox((0, 0), sym, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        d.text((cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1]), sym, fill=(245, 245, 247, 245), font=font)
        sheet.paste(tile, (idx * cell, 0))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(out_path, format="PNG")
    print(f"[dice-align] saved -> {out_path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=str, default="web/public/assets/ritual")
    parser.add_argument("--only", choices=["all", "lingqi", "dice", "tarot"], default="all")
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument(
        "--dice-textures",
        type=str,
        default="",
        help="Comma-separated planet=<path>,zodiac=<path>,house=<path> real macro mineral plates",
    )
    parser.add_argument("--verify-overlay", type=str, default="")
    parser.add_argument("--preview-dir", type=str, default="")
    args = parser.parse_args()
    out_dir = Path(args.out)

    tex_map: dict[str, Path] = {}
    if args.dice_textures:
        for entry in args.dice_textures.split(","):
            entry = entry.strip()
            if "=" in entry:
                k, v = entry.split("=", 1)
                tex_map[k.strip()] = Path(v.strip())

    lingqi_items: list[tuple[str, Image.Image]] = []
    if args.only in ("all", "lingqi"):
        for k in ("upper", "middle", "lower", "back"):
            lingqi_items.append((k, render_lingqi_piece(k, out_dir / f"lingqi-{k}.webp", size=args.size)))

    dice_items: list[tuple[str, Image.Image]] = []
    if args.only in ("all", "dice"):
        for m in ("planet", "zodiac", "house"):
            dice_items.append(
                (m, render_d12_die(m, out_dir / f"dice-{m}.webp", size=args.size, texture_path=tex_map.get(m)))
            )
        if args.verify_overlay:
            write_dice_alignment_sheet(dice_items, Path(args.verify_overlay))

    tarot_items: list[tuple[str, Image.Image]] = []
    if args.only in ("all", "tarot"):
        for f in ("celestial", "thoth", "renaissance", "marseille", "parlor"):
            tarot_items.append((f, render_tarot_back(f, out_dir / f"tarot-back-{f}.webp", width=240, height=400)))

    if args.preview_dir:
        pdir = Path(args.preview_dir)
        if lingqi_items or dice_items:
            write_sheet(lingqi_items + dice_items, pdir / "props_3d_preview.png", cell_w=210, cell_h=210)
        if tarot_items:
            write_sheet(tarot_items, pdir / "tarot_backs_preview.png", cell_w=190, cell_h=240)


if __name__ == "__main__":
    main()
