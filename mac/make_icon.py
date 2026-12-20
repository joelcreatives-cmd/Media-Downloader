"""Draw the Media Downloader and Converter app icon (1024x1024 PNG, macOS icon grid).

Same mark as the web page header: a pink -> orange rounded square with a white
download arrow. Run:  uv run --with pillow python mac/make_icon.py
"""
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

S = 4                     # supersample, then shrink for smooth edges
N = 1024 * S
HERE = os.path.dirname(os.path.abspath(__file__))


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def main():
    # macOS grid: 824px body centred on a 1024 canvas, ~185px corners.
    box = (100 * S, 100 * S, 924 * S, 924 * S)
    radius = 185 * S

    mask = Image.new("L", (N, N), 0)
    ImageDraw.Draw(mask).rounded_rectangle(box, radius, fill=255)

    # Diagonal gradient #ff4d6d -> #ff8a4c, with a little depth at the bottom.
    small = 256
    grad = Image.new("RGB", (small, small))
    px = grad.load()
    top, bottom = (255, 77, 109), (255, 138, 76)
    for y in range(small):
        for x in range(small):
            t = (x + y) / (2 * (small - 1))
            r, g, b = lerp(top, bottom, t)
            shade = 1 - 0.10 * (y / (small - 1))
            px[x, y] = (round(r * shade), round(g * shade), round(b * shade))
    grad = grad.resize((N, N), Image.BICUBIC)

    icon = Image.new("RGBA", (N, N), (0, 0, 0, 0))

    # Soft drop shadow under the body.
    shadow = Image.new("L", (N, N), 0)
    ImageDraw.Draw(shadow).rounded_rectangle(
        (box[0], box[1] + 14 * S, box[2], box[3] + 14 * S), radius, fill=95)
    shadow = shadow.filter(ImageFilter.GaussianBlur(22 * S))
    icon.paste((0, 0, 0, 255), (0, 0), shadow)

    icon.paste(grad, (0, 0), mask)

    # Gentle highlight across the top half.
    hl = Image.new("L", (N, N), 0)
    hd = ImageDraw.Draw(hl)
    for i in range(0, 412 * S, S):
        a = round(34 * (1 - i / (412 * S)))
        hd.line([(0, box[1] + i), (N, box[1] + i)], fill=a)
    icon.paste((255, 255, 255, 255), (0, 0), ImageChops.multiply(hl, mask))

    # White download arrow + tray (the page's mark, scaled up).
    d = ImageDraw.Draw(icon)
    w = 70 * S
    white = (255, 255, 255, 255)
    cx = 512 * S

    def stroke(points):
        d.line(points, fill=white, width=w, joint="curve")
        r = w // 2
        for x, y in (points[0], points[-1]):
            d.ellipse((x - r, y - r, x + r, y + r), fill=white)

    stroke([(cx, 268 * S), (cx, 590 * S)])                       # stem
    stroke([(cx - 150 * S, 440 * S), (cx, 590 * S), (cx + 150 * S, 440 * S)])  # head
    stroke([(cx - 215 * S, 730 * S), (cx + 215 * S, 730 * S)])   # tray

    icon = icon.resize((1024, 1024), Image.LANCZOS)
    out = os.path.join(HERE, "AppIcon.png")
    icon.save(out)
    print(out)


if __name__ == "__main__":
    main()
