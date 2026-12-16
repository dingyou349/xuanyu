#!/usr/bin/env python3
"""
Flood-fill alpha matting & transparent WebP pipeline for 90° top-down 3D studio coin renders.

Implements the studio-render -> transparent WebP workflow:
1. Edge flood-fill BFS from image borders to remove pure-white outer background.
2. Center flood-fill BFS from the geometric coin center to hollow out the inner square hole.
3. Largest connected component retention (removes stray border dust).
4. Trimap (2px rim) sub-pixel alpha solve & color decontamination so dark OLED (#070808)
   and light Snow (#F5F5F7) canvases render with zero white halo.
5. Exact circular bounding-box centering, balanced 2% margin crop, LANCZOS resize to 384x384,
   and transparent WebP encoding (~15-35 KB).

Usage:
  python scripts/assets/process-3d-coin-webp.py <input_image> <output.webp> [--size 384] [--preview preview.png]
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from PIL import Image


def is_white_bg(r: int, g: int, b: int, min_luma: int = 236, max_chroma: int = 18) -> bool:
    hi = max(r, g, b)
    lo = min(r, g, b)
    return lo >= min_luma and (hi - lo) <= max_chroma


def flood_fill(
    rgb: list[tuple[int, int, int]],
    w: int,
    h: int,
    seeds: list[tuple[int, int]],
    min_luma: int,
    max_chroma: int,
) -> bytearray:
    mask = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for sx, sy in seeds:
        if 0 <= sx < w and 0 <= sy < h:
            idx = sy * w + sx
            if not mask[idx]:
                r, g, b = rgb[idx]
                if is_white_bg(r, g, b, min_luma, max_chroma):
                    mask[idx] = 1
                    q.append((sx, sy))
    while q:
        x, y = q.popleft()
        if x > 0:
            ni = y * w + (x - 1)
            if not mask[ni]:
                r, g, b = rgb[ni]
                if is_white_bg(r, g, b, min_luma, max_chroma):
                    mask[ni] = 1
                    q.append((x - 1, y))
        if x + 1 < w:
            ni = y * w + (x + 1)
            if not mask[ni]:
                r, g, b = rgb[ni]
                if is_white_bg(r, g, b, min_luma, max_chroma):
                    mask[ni] = 1
                    q.append((x + 1, y))
        if y > 0:
            ni = (y - 1) * w + x
            if not mask[ni]:
                r, g, b = rgb[ni]
                if is_white_bg(r, g, b, min_luma, max_chroma):
                    mask[ni] = 1
                    q.append((x, y - 1))
        if y + 1 < h:
            ni = (y + 1) * w + x
            if not mask[ni]:
                r, g, b = rgb[ni]
                if is_white_bg(r, g, b, min_luma, max_chroma):
                    mask[ni] = 1
                    q.append((x, y + 1))
    return mask


def keep_largest_component(fg: bytearray, w: int, h: int) -> bytearray:
    visited = bytearray(w * h)
    best_pixels: list[int] = []
    for i in range(w * h):
        if not fg[i] or visited[i]:
            continue
        comp: list[int] = []
        q: deque[int] = deque([i])
        visited[i] = 1
        while q:
            cur = q.popleft()
            comp.append(cur)
            x = cur % w
            y = cur // w
            if x > 0:
                ni = cur - 1
                if fg[ni] and not visited[ni]:
                    visited[ni] = 1
                    q.append(ni)
            if x + 1 < w:
                ni = cur + 1
                if fg[ni] and not visited[ni]:
                    visited[ni] = 1
                    q.append(ni)
            if y > 0:
                ni = cur - w
                if fg[ni] and not visited[ni]:
                    visited[ni] = 1
                    q.append(ni)
            if y + 1 < h:
                ni = cur + w
                if fg[ni] and not visited[ni]:
                    visited[ni] = 1
                    q.append(ni)
        if len(comp) > len(best_pixels):
            best_pixels = comp
    out = bytearray(w * h)
    for idx in best_pixels:
        out[idx] = 1
    return out


def compute_distance_from_bg(fg: bytearray, w: int, h: int, max_dist: int = 4) -> bytearray:
    dist = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()
    for y in range(h):
        row = y * w
        for x in range(w):
            if not fg[row + x]:
                dist[row + x] = 0
                # Check if adjacent to fg to seed BFS cleanly
                if (
                    (x > 0 and fg[row + x - 1])
                    or (x + 1 < w and fg[row + x + 1])
                    or (y > 0 and fg[row - w + x])
                    or (y + 1 < h and fg[row + w + x])
                ):
                    q.append((x, y))
            else:
                dist[row + x] = 255

    while q:
        x, y = q.popleft()
        d = dist[y * w + x]
        if d >= max_dist:
            continue
        nd = d + 1
        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                ni = ny * w + nx
                if dist[ni] > nd:
                    dist[ni] = nd
                    q.append((nx, ny))
    return dist


def process_coin(
    input_path: Path,
    output_path: Path,
    size: int = 384,
    quality: int = 88,
    min_luma: int = 236,
    max_chroma: int = 18,
    hollow_center: bool = True,
) -> Image.Image:
    im = Image.open(input_path).convert("RGB")
    w, h = im.size
    rgb = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())

    # 1. Outer border flood-fill
    outer_seeds: list[tuple[int, int]] = []
    for x in range(w):
        outer_seeds.append((x, 0))
        outer_seeds.append((x, h - 1))
    for y in range(h):
        outer_seeds.append((0, y))
        outer_seeds.append((w - 1, y))
    outer_bg = flood_fill(rgb, w, h, outer_seeds, min_luma=min_luma, max_chroma=max_chroma)

    # Bounding box of initial foreground to locate geometric center
    min_x, min_y, max_x, max_y = w, h, 0, 0
    for y in range(h):
        row = y * w
        for x in range(w):
            if not outer_bg[row + x]:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y

    if max_x <= min_x or max_y <= min_y:
        raise RuntimeError(f"Failed to detect foreground coin in {input_path}")

    cx = (min_x + max_x) // 2
    cy = (min_y + max_y) // 2

    # 2. Inner square-hole flood-fill around coin center
    inner_bg = bytearray(w * h)
    if hollow_center:
        center_seeds: list[tuple[int, int]] = []
        radius_search = max(8, min(max_x - min_x, max_y - min_y) // 12)
        for dy in range(-radius_search, radius_search + 1, 2):
            for dx in range(-radius_search, radius_search + 1, 2):
                center_seeds.append((cx + dx, cy + dy))
        inner_bg = flood_fill(rgb, w, h, center_seeds, min_luma=min_luma - 6, max_chroma=max_chroma + 4)

    # 3. Combine & keep largest connected foreground component
    fg = bytearray(w * h)
    for i in range(w * h):
        fg[i] = 0 if (outer_bg[i] or inner_bg[i]) else 1
    fg = keep_largest_component(fg, w, h)

    # 4. Rim distance + analytical color-decontaminated alpha matting on 2px edge
    dist = compute_distance_from_bg(fg, w, h, max_dist=4)
    rgba = [(0, 0, 0, 0)] * (w * h)

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if not fg[idx]:
                rgba[idx] = (0, 0, 0, 0)
                continue
            r, g, b = rgb[idx]
            d = dist[idx]
            if d >= 3:
                rgba[idx] = (r, g, b, 255)
                continue

            # Sample nearby solid interior foreground pixels (dist >= 3) to estimate true bronze F
            sr = sg = sb = cnt = 0
            for ny in range(max(0, y - 3), min(h, y + 4)):
                nrow = ny * w
                for nx in range(max(0, x - 3), min(w, x + 4)):
                    ni = nrow + nx
                    if fg[ni] and dist[ni] >= 3:
                        nr, ng, nb = rgb[ni]
                        sr += nr
                        sg += ng
                        sb += nb
                        cnt += 1

            if cnt == 0:
                rgba[idx] = (r, g, b, 255 if d >= 2 else 160)
                continue

            fr = sr / cnt
            fg_c = sg / cnt
            fb = sb / cnt

            # Solve C = a * F + (1 - a) * 255  =>  (255 - C) = a * (255 - F)
            dr_c, dg_c, db_c = 255.0 - r, 255.0 - g, 255.0 - b
            dr_f, dg_f, db_f = 255.0 - fr, 255.0 - fg_c, 255.0 - fb
            denom = dr_f * dr_f + dg_f * dg_f + db_f * db_f
            if denom < 16.0:
                alpha = 1.0
            else:
                alpha = (dr_c * dr_f + dg_c * dg_f + db_c * db_f) / denom
                alpha = max(0.0, min(1.0, alpha))

            # Slight tightening on outermost pixel to guarantee zero white fringe on OLED dark
            if d == 1:
                alpha = max(0.0, min(1.0, (alpha - 0.08) / 0.92))

            a_byte = int(round(alpha * 255))
            if a_byte <= 12:
                rgba[idx] = (0, 0, 0, 0)
            elif a_byte >= 245:
                rgba[idx] = (r, g, b, 255)
            else:
                # Decontaminate toward true interior bronze color F
                rgba[idx] = (
                    int(max(0, min(255, round(fr)))),
                    int(max(0, min(255, round(fg_c)))),
                    int(max(0, min(255, round(fb)))),
                    a_byte,
                )

    out_full = Image.new("RGBA", (w, h))
    out_full.putdata(rgba)

    # 5. Recompute exact alpha bounding box & center-crop square with 2% breathing margin
    alpha_band = out_full.getchannel("A")
    bbox = alpha_band.point(lambda a: 255 if a >= 32 else 0).getbbox()
    if bbox is None:
        raise RuntimeError(f"Empty alpha after matting for {input_path}")
    bx0, by0, bx1, by1 = bbox
    bcx = (bx0 + bx1) / 2.0
    bcy = (by0 + by1) / 2.0
    diameter = max(bx1 - bx0, by1 - by0)
    side = int(round(diameter * 1.04))
    half = side / 2.0

    # Pad onto transparent canvas before crop so edge coordinates never clip
    pad = max(0, int(half + 4))
    padded = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    padded.paste(out_full, (pad, pad))

    crop_box = (
        int(round(bcx + pad - half)),
        int(round(bcy + pad - half)),
        int(round(bcx + pad - half)) + side,
        int(round(bcy + pad - half)) + side,
    )
    cropped = padded.crop(crop_box)
    final_img = cropped.resize((size, size), Image.Resampling.LANCZOS)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(output_path, format="WEBP", quality=quality, method=6)
    kb = output_path.stat().st_size / 1024.0
    print(
        f"[coin-webp] {input_path.name} -> {output_path} "
        f"({size}x{size}, bbox={bx1-bx0}x{by1-by0}, center=({bcx:.1f},{bcy:.1f}), {kb:.1f} KB)"
    )
    return final_img


def write_preview(coins: list[tuple[str, Image.Image]], preview_path: Path) -> None:
    backgrounds = [
        ("Ink #070808", (7, 8, 8, 255)),
        ("Paper #F7F3EA", (247, 243, 234, 255)),
        ("Snow #F5F5F7", (245, 245, 247, 255)),
    ]
    cell = 220
    cols = len(backgrounds)
    rows = len(coins)
    sheet = Image.new("RGBA", (cell * cols, cell * rows), (18, 18, 20, 255))
    for r_idx, (_, coin) in enumerate(coins):
        thumb = coin.resize((168, 168), Image.Resampling.LANCZOS)
        for c_idx, (_, bg_rgba) in enumerate(backgrounds):
            tile = Image.new("RGBA", (cell, cell), bg_rgba)
            tile.alpha_composite(thumb, ((cell - 168) // 2, (cell - 168) // 2))
            sheet.paste(tile, (c_idx * cell, r_idx * cell))
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(preview_path, format="PNG")
    print(f"[coin-webp] preview sheet saved -> {preview_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Matte studio 3D coin renders into transparent WebP.")
    parser.add_argument("inputs", nargs="+", help="Pairs of input:output (e.g. raw.jpg:coin-front.webp)")
    parser.add_argument("--size", type=int, default=384, help="Square WebP output dimension (default: 384)")
    parser.add_argument("--quality", type=int, default=88, help="WebP quality (default: 88)")
    parser.add_argument("--preview", type=str, default="", help="Optional multi-theme composite preview PNG path")
    args = parser.parse_args()

    processed: list[tuple[str, Image.Image]] = []
    for pair in args.inputs:
        if "=" not in pair:
            raise SystemExit(f"Expected <input>=<output>, got: {pair}")
        src_s, dst_s = pair.split("=", 1)
        img = process_coin(Path(src_s), Path(dst_s), size=args.size, quality=args.quality)
        processed.append((Path(dst_s).name, img))

    if args.preview:
        write_preview(processed, Path(args.preview))


if __name__ == "__main__":
    main()
