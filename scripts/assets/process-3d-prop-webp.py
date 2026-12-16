#!/usr/bin/env python3
"""
Generalized studio-render -> transparent WebP matting pipeline for XuanYu physical ritual props.

Modes:
  --mode coin      : Outer border flood-fill + center square-hole flood-fill + trimap color decontamination + square crop (LiuYao bronze coins).
  --mode disc      : Outer border flood-fill + largest connected component + trimap color decontamination + centered square crop (LingQi pieces, AstroDice D12 bodies).
  --mode tablet    : Outer border flood-fill + largest connected component + trimap color decontamination + aspect-preserving centered fit (Hakata bone tablets).
  --mode card      : Clean aspect-fitted card crop with white-margin trim -> lightweight WebP (Tarot card backs).
  --mode editorial : Clean center aspect-crop (no background flood-fill) -> lightweight WebP (Lidian seasonal plates, DianJi category textures).

Usage:
  python scripts/assets/process-3d-prop-webp.py --mode disc --size 256 raw.png=web/public/assets/ritual/lingqi-upper.webp [--preview sheet.png]
  python scripts/assets/process-3d-prop-webp.py --mode card --width 240 --height 400 raw.png=web/public/assets/ritual/tarot-back-celestial.webp
"""

from __future__ import annotations

import argparse
from collections import deque
from pathlib import Path
from PIL import Image


def is_white_bg(r: int, g: int, b: int, min_luma: int = 234, max_chroma: int = 20) -> bool:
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
            if not mask[ni] and is_white_bg(*rgb[ni], min_luma, max_chroma):
                mask[ni] = 1
                q.append((x - 1, y))
        if x + 1 < w:
            ni = y * w + (x + 1)
            if not mask[ni] and is_white_bg(*rgb[ni], min_luma, max_chroma):
                mask[ni] = 1
                q.append((x + 1, y))
        if y > 0:
            ni = (y - 1) * w + x
            if not mask[ni] and is_white_bg(*rgb[ni], min_luma, max_chroma):
                mask[ni] = 1
                q.append((x, y - 1))
        if y + 1 < h:
            ni = (y + 1) * w + x
            if not mask[ni] and is_white_bg(*rgb[ni], min_luma, max_chroma):
                mask[ni] = 1
                q.append((x, y + 1))
    return mask


def keep_largest_component(fg: bytearray, w: int, h: int) -> bytearray:
    visited = bytearray(w * h)
    best: list[int] = []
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
            if x > 0 and fg[cur - 1] and not visited[cur - 1]:
                visited[cur - 1] = 1
                q.append(cur - 1)
            if x + 1 < w and fg[cur + 1] and not visited[cur + 1]:
                visited[cur + 1] = 1
                q.append(cur + 1)
            if y > 0 and fg[cur - w] and not visited[cur - w]:
                visited[cur - w] = 1
                q.append(cur - w)
            if y + 1 < h and fg[cur + w] and not visited[cur + w]:
                visited[cur + w] = 1
                q.append(cur + w)
        if len(comp) > len(best):
            best = comp
    out = bytearray(w * h)
    for idx in best:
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


def process_matte_prop(
    input_path: Path,
    output_path: Path,
    *,
    size: int = 256,
    quality: int = 86,
    min_luma: int = 234,
    max_chroma: int = 20,
    hollow_center: bool = False,
    margin_ratio: float = 1.04,
) -> Image.Image:
    im = Image.open(input_path).convert("RGB")
    w, h = im.size
    rgb = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())

    outer_seeds: list[tuple[int, int]] = []
    for x in range(w):
        outer_seeds.append((x, 0))
        outer_seeds.append((x, h - 1))
    for y in range(h):
        outer_seeds.append((0, y))
        outer_seeds.append((w - 1, y))
    outer_bg = flood_fill(rgb, w, h, outer_seeds, min_luma=min_luma, max_chroma=max_chroma)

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
        raise RuntimeError(f"Failed to detect foreground prop in {input_path}")

    inner_bg = bytearray(w * h)
    if hollow_center:
        cx = (min_x + max_x) // 2
        cy = (min_y + max_y) // 2
        radius_search = max(8, min(max_x - min_x, max_y - min_y) // 12)
        center_seeds = [
            (cx + dx, cy + dy)
            for dy in range(-radius_search, radius_search + 1, 2)
            for dx in range(-radius_search, radius_search + 1, 2)
        ]
        inner_bg = flood_fill(rgb, w, h, center_seeds, min_luma=min_luma - 6, max_chroma=max_chroma + 4)

    fg = bytearray(w * h)
    for i in range(w * h):
        fg[i] = 0 if (outer_bg[i] or inner_bg[i]) else 1
    fg = keep_largest_component(fg, w, h)

    dist = compute_distance_from_bg(fg, w, h, max_dist=4)
    rgba = [(0, 0, 0, 0)] * (w * h)

    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if not fg[idx]:
                continue
            r, g, b = rgb[idx]
            d = dist[idx]
            if d >= 3:
                rgba[idx] = (r, g, b, 255)
                continue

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

            fr, fg_c, fb = sr / cnt, sg / cnt, sb / cnt
            dr_c, dg_c, db_c = 255.0 - r, 255.0 - g, 255.0 - b
            dr_f, dg_f, db_f = 255.0 - fr, 255.0 - fg_c, 255.0 - fb
            denom = dr_f * dr_f + dg_f * dg_f + db_f * db_f
            alpha = 1.0 if denom < 16.0 else max(0.0, min(1.0, (dr_c * dr_f + dg_c * dg_f + db_c * db_f) / denom))
            if d == 1:
                alpha = max(0.0, min(1.0, (alpha - 0.10) / 0.90))
            a_byte = int(round(alpha * 255))
            if a_byte <= 14:
                rgba[idx] = (0, 0, 0, 0)
            elif a_byte >= 245:
                rgba[idx] = (r, g, b, 255)
            else:
                rgba[idx] = (
                    int(max(0, min(255, round(fr)))),
                    int(max(0, min(255, round(fg_c)))),
                    int(max(0, min(255, round(fb)))),
                    a_byte,
                )

    out_full = Image.new("RGBA", (w, h))
    out_full.putdata(rgba)

    bbox = out_full.getchannel("A").point(lambda a: 255 if a >= 32 else 0).getbbox()
    if bbox is None:
        raise RuntimeError(f"Empty alpha after matting for {input_path}")
    bx0, by0, bx1, by1 = bbox
    bcx = (bx0 + bx1) / 2.0
    bcy = (by0 + by1) / 2.0
    diameter = max(bx1 - bx0, by1 - by0)
    side = int(round(diameter * margin_ratio))
    half = side / 2.0

    pad = max(0, int(half + 4))
    padded = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    padded.paste(out_full, (pad, pad))

    crop_box = (
        int(round(bcx + pad - half)),
        int(round(bcy + pad - half)),
        int(round(bcx + pad - half)) + side,
        int(round(bcy + pad - half)) + side,
    )
    final_img = padded.crop(crop_box).resize((size, size), Image.Resampling.LANCZOS)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(output_path, format="WEBP", quality=quality, method=6)
    kb = output_path.stat().st_size / 1024.0
    print(f"[prop-webp] {input_path.name} -> {output_path} ({size}x{size}, bbox={bx1-bx0}x{by1-by0}, {kb:.1f} KB)")
    return final_img


def process_matte_tablet(
    input_path: Path,
    output_path: Path,
    *,
    width: int = 384,
    height: int = 512,
    quality: int = 86,
    min_luma: int = 234,
    max_chroma: int = 20,
    margin_ratio: float = 1.08,
) -> Image.Image:
    im = Image.open(input_path).convert("RGB")
    w, h = im.size
    rgb = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())

    outer_seeds = (
        [(x, 0) for x in range(w)]
        + [(x, h - 1) for x in range(w)]
        + [(0, y) for y in range(h)]
        + [(w - 1, y) for y in range(h)]
    )
    outer_bg = flood_fill(rgb, w, h, outer_seeds, min_luma=min_luma, max_chroma=max_chroma)
    fg = bytearray(0 if outer_bg[i] else 1 for i in range(w * h))
    fg = keep_largest_component(fg, w, h)

    dist = compute_distance_from_bg(fg, w, h, max_dist=4)
    rgba = [(0, 0, 0, 0)] * (w * h)
    for y in range(h):
        row = y * w
        for x in range(w):
            idx = row + x
            if not fg[idx]:
                continue
            r, g, b = rgb[idx]
            d = dist[idx]
            if d >= 3:
                rgba[idx] = (r, g, b, 255)
                continue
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
            fr, fg_c, fb = sr / cnt, sg / cnt, sb / cnt
            dr_c, dg_c, db_c = 255.0 - r, 255.0 - g, 255.0 - b
            dr_f, dg_f, db_f = 255.0 - fr, 255.0 - fg_c, 255.0 - fb
            denom = dr_f * dr_f + dg_f * dg_f + db_f * db_f
            alpha = 1.0 if denom < 16.0 else max(0.0, min(1.0, (dr_c * dr_f + dg_c * dg_f + db_c * db_f) / denom))
            if d == 1:
                alpha = max(0.0, min(1.0, (alpha - 0.10) / 0.90))
            a_byte = int(round(alpha * 255))
            if a_byte <= 14:
                rgba[idx] = (0, 0, 0, 0)
            elif a_byte >= 245:
                rgba[idx] = (r, g, b, 255)
            else:
                rgba[idx] = (
                    int(max(0, min(255, round(fr)))),
                    int(max(0, min(255, round(fg_c)))),
                    int(max(0, min(255, round(fb)))),
                    a_byte,
                )

    out_full = Image.new("RGBA", (w, h))
    out_full.putdata(rgba)
    bbox = out_full.getchannel("A").point(lambda a: 255 if a >= 32 else 0).getbbox()
    if bbox is None:
        raise RuntimeError(f"Empty alpha after tablet matting for {input_path}")
    cropped = out_full.crop(bbox)
    cw, ch = cropped.size
    max_w = max(1, int(round(width / margin_ratio)))
    max_h = max(1, int(round(height / margin_ratio)))
    scale = min(max_w / cw, max_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    canvas.alpha_composite(resized, ((width - nw) // 2, (height - nh) // 2))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(output_path, format="WEBP", quality=quality, method=6)
    kb = output_path.stat().st_size / 1024.0
    print(f"[tablet-webp] {input_path.name} -> {output_path} ({width}x{height}, bbox={cw}x{ch}, {kb:.1f} KB)")
    return canvas


def process_editorial_art(
    input_path: Path,
    output_path: Path,
    *,
    width: int = 960,
    height: int = 320,
    quality: int = 82,
) -> Image.Image:
    im = Image.open(input_path).convert("RGB")
    cw, ch = im.size
    target_ratio = width / height
    cur_ratio = cw / ch
    if cur_ratio > target_ratio:
        new_w = int(round(ch * target_ratio))
        x0 = (cw - new_w) // 2
        im = im.crop((x0, 0, x0 + new_w, ch))
    else:
        new_h = int(round(cw / target_ratio))
        y0 = (ch - new_h) // 2
        im = im.crop((0, y0, cw, y0 + new_h))
    final_img = im.resize((width, height), Image.Resampling.LANCZOS)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(output_path, format="WEBP", quality=quality, method=6)
    kb = output_path.stat().st_size / 1024.0
    print(f"[editorial-webp] {input_path.name} -> {output_path} ({width}x{height}, {kb:.1f} KB)")
    return final_img.convert("RGBA")


def process_card_art(
    input_path: Path,
    output_path: Path,
    *,
    width: int = 240,
    height: int = 400,
    quality: int = 84,
) -> Image.Image:
    im = Image.open(input_path).convert("RGB")
    w, h = im.size
    rgb = list(im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata())

    # Trim any stray white studio border around the card art if present
    outer_seeds = [(x, 0) for x in range(w)] + [(x, h - 1) for x in range(w)] + [(0, y) for y in range(h)] + [(w - 1, y) for y in range(h)]
    outer_bg = flood_fill(rgb, w, h, outer_seeds, min_luma=236, max_chroma=18)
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
    if max_x > min_x + 40 and max_y > min_y + 40:
        # Shave 2px inside border to eliminate any white anti-alias seam
        im = im.crop((min(w - 2, min_x + 2), min(h - 2, min_y + 2), max(2, max_x - 1), max(2, max_y - 1)))

    # Center-crop to exact target aspect ratio (width / height)
    cw, ch = im.size
    target_ratio = width / height
    cur_ratio = cw / ch
    if cur_ratio > target_ratio:
        new_w = int(round(ch * target_ratio))
        x0 = (cw - new_w) // 2
        im = im.crop((x0, 0, x0 + new_w, ch))
    else:
        new_h = int(round(cw / target_ratio))
        y0 = (ch - new_h) // 2
        im = im.crop((0, y0, cw, y0 + new_h))

    final_img = im.resize((width, height), Image.Resampling.LANCZOS)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    final_img.save(output_path, format="WEBP", quality=quality, method=6)
    kb = output_path.stat().st_size / 1024.0
    print(f"[card-webp] {input_path.name} -> {output_path} ({width}x{height}, {kb:.1f} KB)")
    return final_img.convert("RGBA")


def write_preview(items: list[tuple[str, Image.Image]], preview_path: Path) -> None:
    backgrounds = [
        (7, 8, 8, 255),
        (247, 244, 236, 255),
        (245, 245, 247, 255),
    ]
    cell_w = 210
    cell_h = 210
    sheet = Image.new("RGBA", (cell_w * len(backgrounds), cell_h * len(items)), (18, 18, 20, 255))
    for r_idx, (_, img) in enumerate(items):
        thumb = img.copy()
        thumb.thumbnail((168, 168), Image.Resampling.LANCZOS)
        for c_idx, bg_rgba in enumerate(backgrounds):
            tile = Image.new("RGBA", (cell_w, cell_h), bg_rgba)
            tile.alpha_composite(thumb, ((cell_w - thumb.width) // 2, (cell_h - thumb.height) // 2))
            sheet.paste(tile, (c_idx * cell_w, r_idx * cell_h))
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.convert("RGB").save(preview_path, format="PNG")
    print(f"[prop-webp] preview saved -> {preview_path}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Studio 3D prop matte & WebP exporter.")
    parser.add_argument("--mode", choices=["coin", "disc", "tablet", "card", "editorial"], required=True)
    parser.add_argument("--size", type=int, default=256)
    parser.add_argument("--width", type=int, default=240)
    parser.add_argument("--height", type=int, default=400)
    parser.add_argument("--quality", type=int, default=86)
    parser.add_argument("--min-luma", type=int, default=234)
    parser.add_argument("--max-chroma", type=int, default=20)
    parser.add_argument("--preview", type=str, default="")
    parser.add_argument("inputs", nargs="+", help="Pairs of input=output")
    args = parser.parse_args()

    processed: list[tuple[str, Image.Image]] = []
    for pair in args.inputs:
        if "=" not in pair:
            raise SystemExit(f"Expected <input>=<output>, got: {pair}")
        src_s, dst_s = pair.split("=", 1)
        src, dst = Path(src_s), Path(dst_s)
        if args.mode == "card":
            img = process_card_art(src, dst, width=args.width, height=args.height, quality=args.quality)
        elif args.mode == "editorial":
            img = process_editorial_art(src, dst, width=args.width, height=args.height, quality=args.quality)
        elif args.mode == "tablet":
            img = process_matte_tablet(
                src,
                dst,
                width=args.width,
                height=args.height,
                quality=args.quality,
                min_luma=args.min_luma,
                max_chroma=args.max_chroma,
            )
        else:
            img = process_matte_prop(
                src,
                dst,
                size=args.size,
                quality=args.quality,
                min_luma=args.min_luma,
                max_chroma=args.max_chroma,
                hollow_center=(args.mode == "coin"),
            )
        processed.append((dst.name, img))

    if args.preview:
        write_preview(processed, Path(args.preview))


if __name__ == "__main__":
    main()
