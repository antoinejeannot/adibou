"""Compare matched sRGB captures. Coordinates are in the game's 640 x 480 space."""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

root = Path("screenshots/R1b")
sheet = Image.new("RGB", (1280, 3084), "#101929")
draw = ImageDraw.Draw(sheet)
regions = {
    "glass": (40, 85, 600, 232),
    "near": (166, 232, 474, 292),
    "dash": (0, 340, 640, 480),
}
rows = ["Spot Region S%_O S%_R Y%_O Y%_R deltaY% RMS_O RMS_R deltaRMS%"]
failures = []
for i, spot in enumerate(["Envi", "Road", "Tunnel", "Storm", "Ville", "Cockpit"]):
    pair = Image.open(root / f"{spot}.png").convert("RGB")
    y = i * 514
    draw.text((12, y + 7), spot + "   /   ORIGINAL", font_size=16)
    draw.text((652, y + 7), "REMASTER R1b", fill="#ffde73", font_size=16)
    sheet.paste(pair.resize((1280, 480)), (0, y + 34))
    for region, box in regions.items():
        x0, y0, x1, y1 = [round(c * pair.height / 480) for c in box]
        stats = []
        for x in (0, pair.width // 2):
            rgb = np.asarray(pair.crop((x + x0, y0, x + x1, y1))) / 255
            sat = np.ptp(rgb, axis=2) / np.maximum(rgb.max(axis=2), 1e-9)
            linear = np.where(
                rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4
            )
            lum = linear @ [0.2126, 0.7152, 0.0722]
            stats.append((sat.mean(), lum.mean(), lum.std()))
        (a, b), (c, d), (e, f) = np.transpose(stats)
        rows.append(
            f"{spot} {region} {100 * a:.2f} {100 * b:.2f} {100 * c:.2f} {100 * d:.2f} {100 * (d / c - 1):+.2f} {e:.3f} {f:.3f} {100 * (f / e - 1):+.2f}"
        )
        if b < a or abs(d / c - 1) > 0.05 or f < e:
            failures.append(f"{spot} {region}")
sheet.save(root / "comparison.jpg", quality=96)
(root / "colour.txt").write_text("\n".join(rows) + "\n")
print("\n".join(rows))
if failures:
    raise SystemExit("Outside tolerance: " + ", ".join(failures))
