#!/usr/bin/env python3
"""Regenerate the Nixie app icons from the real digit-0 tube sprite.

Outputs (default --out build/):
  icon.png        512x512 app/window icon — dark rounded tile, amber glow,
                  the app's own photographic digit0 nixie-tube sprite composited
                  additively (a glowing zero), seated in a collar + socket hint,
                  floor glow beneath.
  icon256.png     256x256 LANCZOS downscale of the 512 master.
  tray.png        32x32 tray icon — simplified: tile, glow, tube capsule
                  outline, glowing zero glyph (wins the small-size A/B; the
                  photographic master turns to mud below ~48px).
  ico/16..256.png ico entries for png2ico.js: 16/24/32 from the tray design
                  (legible), 48/64/128/256 from the master (detail pays off).

Then wrap the ico:  node scripts/png2ico.js   (build/ico/*.png -> build/icon.ico)

Design constants continue the v0.1.0 icon language (dark #0e0c0a tile,
amber #ffa83c glow) but the drawn "12" is replaced by the actual tube sprite.

Mount geometry (canvas y, at TUBE_SCALE 1.02 / top 34.7): the sprite's glass
envelope stays ~168px wide to sprite row ~348, then tapers to a tip at row
~396 (measured). The collar top sits at row ~346 so the wide glass enters it,
and the dark socket body below hides the taper entirely — the tube reads as
plugged in. The mount is drawn source-over ON TOP of the sprite (an additive
sprite would let the glass taper show through the socket), then a warm
additive bleed re-lights the glass-metal joint so the tube's glow appears to
spill onto the metal.

Requires Pillow + numpy (present on the dev box).
Usage:
  python scripts/make-icons.py                 # writes build/
  python scripts/make-icons.py --preview shots # + size-strip previews
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SPRITE = os.path.join(ROOT, "src", "assets", "tubes", "digit0.png")
GEORGIA_BOLD = r"C:\Windows\Fonts\georgiab.ttf"

LANCZOS = Image.Resampling.LANCZOS
NEAREST = Image.Resampling.NEAREST

# ---- design constants (512-space) ----
BG = (14, 12, 10)             # tile fill
BORDER = (255, 255, 255, 40)  # tile border
TILE = (8, 8, 504, 504)       # rounded-rect box
TILE_R = 108
GLOW_RGB = (255, 168, 60)     # amber halo behind the tube
GLOW_PEAK = 122               # 0-255 additive alpha at the halo centre
GLOW_RADIUS = 218
TUBE_SCALE = 1.02             # sprite scale (native 205x415)
TUBE_TOP = 52                 # canvas y of the sprite's content top (row 17)
# mount (canvas y derived from sprite rows at TUBE_SCALE/top above):
COLLAR = (186, 16, 346)       # width, height, sprite row of the top edge
SOCKET = (178, 54)            # width, height; top = collar top + ch - 4
BLEED = (90, 14, 50)          # rx, ry, peak — warm spill at the glass-metal joint
FLOOR = (256, 464, 150, 20)   # cx, cy, rx, ry of the floor glow
FLOOR_PEAK = 44

# sprite content geometry (measured): bbox x12-193 y17-399, digit centre (103,211)
SPR_W, SPR_H = 205, 415
CONTENT_TOP = 17
DIGIT_CX, DIGIT_CY = 103, 211

ICO_SMALL = [16, 24, 32]          # from the tray design
ICO_LARGE = [48, 64, 128, 256]    # from the photographic master


def rounded_mask(size, box, radius, ss=4):
    """Anti-aliased L-mode mask: 255 inside the rounded rect, 0 outside."""
    m = Image.new("L", (size * ss, size * ss), 0)
    d = ImageDraw.Draw(m)
    d.rounded_rectangle([c * ss for c in box], radius=radius * ss, fill=255)
    return m.resize((size, size), LANCZOS)


def add_radial(arr, cx, cy, radius, rgb, peak, rx=None, ry=None):
    """Additive soft radial glow into a float RGB array (in place)."""
    h, w = arr.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    dx = (xx - cx) / (rx or radius)
    dy = (yy - cy) / (ry or radius)
    d = np.sqrt(dx * dx + dy * dy)
    a = np.clip(1.0 - d, 0.0, 1.0) ** 2 * (peak / 255.0)
    for i in range(3):
        arr[..., i] = np.clip(arr[..., i] + rgb[i] * a, 0, 255)


def add_sprite(arr, sprite_path, scale, left, top):
    """Additively paste the (black-background) tube sprite at left/top."""
    sw, sh = round(SPR_W * scale), round(SPR_H * scale)
    spr = Image.open(sprite_path).convert("RGB").resize((sw, sh), LANCZOS)
    a = np.asarray(spr).astype(np.float32)
    H, W = arr.shape[:2]
    left, top = int(left), int(top)
    x0, y0 = max(0, left), max(0, top)
    x1, y1 = min(W, left + sw), min(H, top + sh)
    sx0, sy0 = x0 - left, y0 - top
    arr[y0:y1, x0:x1] = np.clip(
        arr[y0:y1, x0:x1] + a[sy0:sy0 + (y1 - y0), sx0:sx0 + (x1 - x0)], 0, 255
    )


def draw_icon(out_dir, sprite=SPRITE):
    """Render the 512 master, save icon.png + icon256.png + ico/; return master."""
    size = 512
    scale = TUBE_SCALE
    # sprite placement: content top at TUBE_TOP, digit x centred on 256
    top = TUBE_TOP - CONTENT_TOP * scale
    left = 256 - DIGIT_CX * scale

    # 1. tile fill on a transparent canvas
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    mask = rounded_mask(size, TILE, TILE_R)
    img = Image.composite(Image.new("RGBA", (size, size), BG + (255,)), img, mask)

    # 2. glows, additively, in float RGB
    arr = np.asarray(img.convert("RGB")).astype(np.float32)
    digit_y = top + DIGIT_CY * scale
    add_radial(arr, 256, digit_y, GLOW_RADIUS, GLOW_RGB, GLOW_PEAK)
    fcx, fcy, frx, fry = FLOOR
    add_radial(arr, fcx, fcy, 1, (255, 176, 64), FLOOR_PEAK, rx=frx, ry=fry)

    # 3. sprite additive on tile + glows…
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    fa = np.asarray(img.convert("RGB")).astype(np.float32)
    add_sprite(fa, sprite, scale, left, top)
    img = Image.fromarray(np.clip(fa, 0, 255).astype(np.uint8)).convert("RGBA")

    # 4. mount source-over ON TOP: the opaque socket hides the glass taper
    #    (sprite rows ~352-399) so the tube reads as plugged in, not floating.
    d = ImageDraw.Draw(img)
    cxm = 256.0
    collar_top = top + COLLAR[2] * scale
    cw, ch = COLLAR[0], COLLAR[1]
    sw2, sh2 = SOCKET[0], SOCKET[1]
    socket_top = collar_top + ch - 4
    d.rounded_rectangle([cxm - sw2 / 2, socket_top, cxm + sw2 / 2, socket_top + sh2],
                        radius=7, fill=(34, 28, 24, 255))
    d.rounded_rectangle([cxm - cw / 2, collar_top, cxm + cw / 2, collar_top + ch],
                        radius=5, fill=(104, 98, 92, 255))
    d.line([cxm - cw / 2 + 5, collar_top + 3, cxm + cw / 2 - 5, collar_top + 3],
           fill=(150, 140, 130, 255), width=2)

    # 5. warm bleed at the glass-metal joint (additive) — the glowing tube
    #    re-lights the collar top and the glass right above it.
    fa = np.asarray(img.convert("RGB")).astype(np.float32)
    brx, bry, bpeak = BLEED
    add_radial(fa, 256, collar_top + 2, 1, (255, 176, 80), bpeak, rx=brx, ry=bry)
    img = Image.fromarray(np.clip(fa, 0, 255).astype(np.uint8)).convert("RGBA")

    # 6. clip to the tile, then border on top
    img.putalpha(mask)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(TILE, radius=TILE_R, outline=BORDER, width=4)

    img.save(os.path.join(out_dir, "icon.png"))
    img.resize((256, 256), LANCZOS).save(os.path.join(out_dir, "icon256.png"))
    return img


def draw_tray_canvas(ss=4, font_path=GEORGIA_BOLD):
    """Tray design at ss*32 px (supersampled canvas, RGBA)."""
    n = 32 * ss
    img = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    mask = rounded_mask(n, [1, 1, 31, 31], 7, ss=1)
    img = Image.composite(Image.new("RGBA", (n, n), (20, 16, 12, 255)), img, mask)

    arr = np.asarray(img.convert("RGB")).astype(np.float32)
    add_radial(arr, 16 * ss, 14.5 * ss, 12 * ss, (255, 176, 64), 185)
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).convert("RGBA")
    d = ImageDraw.Draw(img)
    # tube capsule outline
    d.rounded_rectangle([10 * ss, 3.5 * ss, 22 * ss, 28.5 * ss],
                        radius=6 * ss, outline=(255, 255, 255, 85), width=ss)
    # glowing zero: blurred amber copy + crisp core
    font = ImageFont.truetype(font_path, round(14.5 * ss))
    glow = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    ImageDraw.Draw(glow).text((16 * ss, 16 * ss), "0", font=font, anchor="mm",
                              fill=(255, 190, 90, 235))
    glow = glow.filter(ImageFilter.GaussianBlur(1.2 * ss))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)
    d.text((16 * ss, 16 * ss), "0", font=font, anchor="mm",
           fill=(255, 244, 218, 255), stroke_width=round(0.6 * ss),
           stroke_fill=(255, 200, 110, 200))
    img.putalpha(mask)
    return img


def write_outputs(out_dir, master, tray_canvas):
    """Save icon/tray/ico files from master + tray canvas."""
    ico_dir = os.path.join(out_dir, "ico")
    os.makedirs(ico_dir, exist_ok=True)
    tray32 = tray_canvas.resize((32, 32), LANCZOS)
    tray32.save(os.path.join(out_dir, "tray.png"))
    for sz in ICO_SMALL:
        tray_canvas.resize((sz, sz), LANCZOS).save(os.path.join(ico_dir, f"{sz}.png"))
    for sz in ICO_LARGE:
        master.resize((sz, sz), LANCZOS).save(os.path.join(ico_dir, f"{sz}.png"))
    return tray32


def _strip(cells, bg=(32, 32, 36, 255), pad=24, gap=20):
    w = sum(im.width for im in cells) + gap * (len(cells) - 1) + pad * 2
    h = max(im.height for im in cells) + pad * 2
    strip = Image.new("RGBA", (w, h), bg)
    x = pad
    for im in cells:
        strip.alpha_composite(im, (x, pad + (h - pad * 2 - im.height) // 2))
        x += im.width + gap
    return strip


def previews(master, tray, out_dir):
    """Size strips for small-size legibility checks (vision loop)."""
    os.makedirs(out_dir, exist_ok=True)
    sizes = [16, 24, 32, 48, 64, 128]
    for tag, src in (("icon", master), ("tray-dedicated", tray)):
        cells = [src.resize((sz, sz), LANCZOS).resize((sz * 4, sz * 4), NEAREST)
                 for sz in sizes]
        _strip(cells).save(os.path.join(out_dir, f"previews-{tag}-strip.png"))
    # tray A/B: dedicated 32px design vs master downscale, at 16/24/32/48 (6x)
    ab = []
    for sz in (16, 24, 32, 48):
        for im in (tray, master):
            ab.append(im.resize((sz, sz), LANCZOS).resize((sz * 6, sz * 6), NEAREST))
    _strip(ab, gap=28).save(os.path.join(out_dir, "previews-tray-ab.png"))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "build"))
    ap.add_argument("--preview", default=None, help="dir for size-strip previews")
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)

    master = draw_icon(args.out)
    master.save(os.path.join(args.out, "icon.png"))
    master.resize((256, 256), LANCZOS).save(os.path.join(args.out, "icon256.png"))
    tray_canvas = draw_tray_canvas()
    tray = write_outputs(args.out, master, tray_canvas)
    print("wrote", os.path.join(args.out, "icon.png"), master.size)
    print("wrote", os.path.join(args.out, "icon256.png"))
    print("wrote", os.path.join(args.out, "ico", "16,24,32=tray 48..256=master"))
    print("wrote", os.path.join(args.out, "tray.png"), tray.size)
    if args.preview:
        previews(master, tray, args.preview)
        print("previews ->", args.preview)


if __name__ == "__main__":
    main()