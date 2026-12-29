"""Render MAP/PLANINTER.BMP (event zones) with labels and the MODULES.INI start points -> PNG."""
import sys, struct, collections, random
from PIL import Image, ImageDraw
base = sys.argv[1]; out = sys.argv[2]
d = open(base + '/MAP/PLANINTER.BMP', 'rb').read()
S = 2
img = Image.new('RGB', (512 * S, 512 * S), (20, 40, 20)); px = img.load()
random.seed(5); col = {v: (random.randint(90, 255), random.randint(60, 255), random.randint(60, 255)) for v in range(256)}
col[0] = (20, 40, 20); col[1] = (110, 110, 110)
pts = collections.defaultdict(list)
for y in range(512):
    row = d[1078 + (511 - y) * 512: 1078 + (512 - y) * 512]
    for x, v in enumerate(row):
        for dy in range(S):
            for dx in range(S): px[x * S + dx, y * S + dy] = col[v]
        if v > 1: pts[v].append((x, y))
dr = ImageDraw.Draw(img)
for v, l in pts.items():
    cx = sum(p[0] for p in l) / len(l); cy = sum(p[1] for p in l) / len(l)
    dr.text((cx * S + 3, cy * S - 5), str(v), fill=(255, 255, 255))
mods = {}
cur = None
for line in open(base + '/DATA/MODULES.INI', encoding='latin1'):
    line = line.strip()
    if line.startswith('['): cur = line[1:-1]
    elif line.lower().startswith('inposition'):
        x, y, z = map(float, line.split('=')[1].split(',')); mods[cur] = (x, z)
for n, (x, z) in mods.items():
    X, Y = (x + 256) * S, (256 - z) * S
    dr.ellipse((X - 5, Y - 5, X + 5, Y + 5), outline=(255, 255, 0), width=2); dr.text((X + 7, Y + 2), n, fill=(255, 255, 0))
img.save(out)
