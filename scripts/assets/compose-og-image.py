#!/usr/bin/env python3
"""
Deterministic 1200x630 Open Graph cover compositor for XuanYu official site.

Fuses a studio-lit darkroom bronze armillary sculpture (generated cleanly with zero baked text)
onto the right half of a pure #070808 Apple Darkroom canvas, paired on the left with XuanYu's
VI-A black-gold corona app icon and crisp native vector typography.

Usage:
  python scripts/assets/compose-og-image.py --sculpture <armillary.jpg> [--out site/public/og-image.png]
"""

from __future__ import annotations

import argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont


def pick_font(paths: list[str], size: int) -> ImageFont.FreeTypeFont:
    for p in paths:
        fp = Path(p)
        if fp.exists():
            return ImageFont.truetype(str(fp), size=size)
    return ImageFont.load_default()


def compose_og(sculpture_path: Path, icon_path: Path, out_path: Path) -> None:
    W, H = 1200, 630
    bg = np.zeros((H, W, 3), dtype=np.float32)
    bg[..., 0] = 7.0
    bg[..., 1] = 8.0
    bg[..., 2] = 8.0

    # Load and fit the studio darkroom bronze armillary sculpture onto the right 60% of the canvas
    raw = Image.open(sculpture_path).convert("RGB")
    target_h = 560
    scale = target_h / raw.height
    nw = int(round(raw.width * scale))
    sc = raw.resize((nw, target_h), Image.Resampling.LANCZOS)
    sc_arr = np.asarray(sc, dtype=np.float32)

    # Smooth radial/horizontal vignette so the darkroom sculpture melts invisibly into #070808
    sh, sw, _ = sc_arr.shape
    yy, xx = np.mgrid[0:sh, 0:sw].astype(np.float32)
    u = xx / max(1, sw - 1)
    v = yy / max(1, sh - 1)
    left_fade = np.clip((u - 0.04) / 0.24, 0.0, 1.0)
    right_fade = np.clip((0.98 - u) / 0.14, 0.0, 1.0)
    top_fade = np.clip((v - 0.02) / 0.12, 0.0, 1.0)
    bot_fade = np.clip((0.98 - v) / 0.12, 0.0, 1.0)
    mask = (left_fade * right_fade * top_fade * bot_fade)
    mask = mask * mask * (3.0 - 2.0 * mask)

    # Clamp sculpture black floor softly toward #070808
    sc_matched = np.maximum(sc_arr, np.array([7.0, 8.0, 8.0], dtype=np.float32))
    ox = min(W - sw - 28, int(W * 0.52))
    oy = (H - sh) // 2
    x0 = max(0, ox)
    y0 = max(0, oy)
    x1 = min(W, ox + sw)
    y1 = min(H, oy + sh)
    sx0 = x0 - ox
    sy0 = y0 - oy
    sx1 = sx0 + (x1 - x0)
    sy1 = sy0 + (y1 - y0)

    m = mask[sy0:sy1, sx0:sx1, None]
    bg[y0:y1, x0:x1] = bg[y0:y1, x0:x1] * (1.0 - m) + sc_matched[sy0:sy1, sx0:sx1] * m

    canvas = Image.fromarray(np.clip(np.round(bg), 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")
    draw = ImageDraw.Draw(canvas)

    # Hairline outer archival frame matching brand identity
    draw.rectangle((26, 26, W - 27, H - 27), outline=(198, 173, 122, 84), width=1)

    # Top-left VI-A app icon + English eyebrow
    icon_x, icon_y, icon_sz = 82, 74, 54
    if icon_path.exists():
        icon = Image.open(icon_path).convert("RGBA").resize((icon_sz, icon_sz), Image.Resampling.LANCZOS)
        # Apply rounded-squircle alpha mask
        mask_im = Image.new("L", (icon_sz, icon_sz), 0)
        ImageDraw.Draw(mask_im).rounded_rectangle((0, 0, icon_sz - 1, icon_sz - 1), radius=12, fill=255)
        icon_clipped = Image.new("RGBA", (icon_sz, icon_sz), (0, 0, 0, 0))
        icon_clipped.paste(icon, (0, 0), mask_im)
        canvas.alpha_composite(icon_clipped, (icon_x, icon_y))
        draw.rounded_rectangle(
            (icon_x, icon_y, icon_x + icon_sz - 1, icon_y + icon_sz - 1),
            radius=12,
            outline=(198, 173, 122, 130),
            width=1,
        )

    serif_cjk = [
        r"C:\Windows\Fonts\STZHONGS.TTF",
        r"C:\Windows\Fonts\simsun.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
    ]
    sans_cjk = [
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\Deng.ttf",
        r"C:\Windows\Fonts\simhei.ttf",
    ]
    serif_latin = [
        r"C:\Windows\Fonts\georgia.ttf",
        r"C:\Windows\Fonts\times.ttf",
    ]
    mono_latin = [
        r"C:\Windows\Fonts\consola.ttf",
        r"C:\Windows\Fonts\segoeui.ttf",
    ]

    f_eyebrow = pick_font(mono_latin, 14)
    f_title = pick_font(serif_cjk, 92)
    f_brand_en = pick_font(serif_latin, 24)
    f_motto = pick_font(serif_cjk, 36)
    f_sub_zh = pick_font(sans_cjk, 20)
    f_sub_en = pick_font(serif_latin, 17)
    f_foot = pick_font(sans_cjk, 15)
    f_domain = pick_font(mono_latin, 16)

    # Eyebrow next to icon
    draw.text((icon_x + icon_sz + 18, icon_y + 18), "X U A N Y U   ·   O B S E R V E   T H E   S K Y", fill=(186, 170, 136, 210), font=f_eyebrow)

    # Primary brand display title
    draw.text((80, 178), "玄语", fill=(245, 245, 247, 255), font=f_title)
    draw.text((296, 224), "XUANYU", fill=(198, 173, 122, 225), font=f_brand_en)

    # Hairline accent divider + jade dot
    draw.line([(82, 304), (344, 304)], fill=(198, 173, 122, 175), width=1)
    draw.ellipse((352, 300, 360, 308), fill=(52, 168, 142, 235))

    # Tagline & subheads
    draw.text((82, 336), "以星为镜，知时而行。", fill=(232, 232, 236, 245), font=f_motto)
    draw.text((82, 398), "本地优先的星图、术数与典籍工作台", fill=(168, 168, 174, 235), font=f_sub_zh)
    draw.text((82, 434), "A quiet local-first workbench for astrology & classical divination.", fill=(138, 138, 145, 215), font=f_sub_en)

    # Bottom hairline footer
    draw.line([(82, 530), (W - 82, 530)], fill=(198, 173, 122, 105), width=1)
    draw.text((82, 550), "29 门技法  ·  66 项推演  ·  186 部原典  ·  本地离线私算", fill=(184, 174, 152, 220), font=f_foot)
    domain = "xuanyu.app"
    db = draw.textbbox((0, 0), domain, font=f_domain)
    dw = db[2] - db[0]
    draw.text((W - 82 - dw, 550), domain, fill=(184, 174, 152, 220), font=f_domain)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out_path, format="PNG", optimize=True)
    kb = out_path.stat().st_size / 1024.0
    print(f"[og-image] composed -> {out_path} ({W}x{H}, {kb:.1f} KB)")


def main() -> None:
    parser = argparse.ArgumentParser(description="Compose 1200x630 XuanYu OG cover image.")
    parser.add_argument("--sculpture", type=str, required=True)
    parser.add_argument("--icon", type=str, default="site/public/apple-touch-icon.png")
    parser.add_argument("--out", type=str, default="site/public/og-image.png")
    args = parser.parse_args()
    compose_og(Path(args.sculpture), Path(args.icon), Path(args.out))


if __name__ == "__main__":
    main()
