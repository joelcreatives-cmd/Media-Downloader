"""Draw the Media Downloader and Converter app icon: AppIcon.png and AppIcon.icns.

An arrow dropping into a tray, black outline on a white tile (1024 px, macOS
icon grid). The previous pink/orange icon is kept in mac/old-icon/.
Run on a Mac:  uv run --with pillow python mac/make_icon.py [output folder]
"""
import os
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw

S = 4                     # supersample, then shrink for smooth edges
N = 1024 * S
HERE = os.path.dirname(os.path.abspath(__file__))
INK = (0x16, 0x15, 0x1B, 255)
EDGE = (0xE4, 0xE3, 0xEA, 255)
WHITE = (255, 255, 255, 255)
LINE = 40


def draw():
    # Clear pixels are white underneath, so the tile's edge doesn't darken.
    icon = Image.new("RGBA", (N, N), (255, 255, 255, 0))
    d = ImageDraw.Draw(icon)

    # White tile, 824 px with 185 px corners, and a 4 px hairline edge.
    d.rounded_rectangle((100 * S, 100 * S, 924 * S - 1, 924 * S - 1), 185 * S,
                        fill=WHITE, outline=EDGE, width=4 * S)

    r = LINE / 2

    def stroke(*points):
        for (x0, y0), (x1, y1) in zip(points, points[1:]):
            d.line((x0 * S, y0 * S, x1 * S, y1 * S), fill=INK, width=LINE * S)
        for x, y in points:   # round ends and joins
            d.ellipse(((x - r) * S, (y - r) * S, (x + r) * S, (y + r) * S), fill=INK)

    stroke((512, 272), (512, 602))                  # arrow stem
    stroke((394, 484), (512, 602), (630, 484))      # arrow head

    # Tray: sides, base, and two 52 px rounded corners.
    stroke((272, 600), (272, 690))
    stroke((752, 600), (752, 690))
    stroke((324, 742), (700, 742))
    o = 52 + r
    for cx, start in ((324, 90), (700, 0)):
        d.arc(((cx - o) * S, (690 - o) * S, (cx + o) * S, (690 + o) * S),
              start, start + 90, fill=INK, width=LINE * S)

    return icon.resize((1024, 1024), Image.LANCZOS)


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else HERE
    icon = draw()
    icon.save(os.path.join(out, "AppIcon.png"))

    # No plain 16 or 32 px pictures on purpose: with them, macOS puts the icon on
    # a grey plate. It shrinks the 64 px one (32x32@2x) cleanly instead.
    with tempfile.TemporaryDirectory() as tmp:
        iconset = os.path.join(tmp, "AppIcon.iconset")
        os.mkdir(iconset)
        for s in (32, 128, 256, 512):
            if s > 32:
                icon.resize((s, s), Image.LANCZOS).save(f"{iconset}/icon_{s}x{s}.png")
            icon.resize((s * 2, s * 2), Image.LANCZOS).save(f"{iconset}/icon_{s}x{s}@2x.png")
        subprocess.run(["iconutil", "-c", "icns", iconset, "-o",
                        os.path.join(out, "AppIcon.icns")], check=True)
    print("Wrote AppIcon.png and AppIcon.icns to", out)


if __name__ == "__main__":
    main()
