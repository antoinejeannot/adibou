"""Run from the native project root. Only --edit sends selected references to Gemini."""

import argparse, base64, hashlib, io, json, os, struct, subprocess, urllib.request
from pathlib import Path

import cv2
import astc_encoder as astc
import numpy as np
from PIL import Image, ImageDraw

root = Path(
    os.getenv(
        "CARBOU_DATA", "../adibou-web/gamedata/adibou2/sciences/APPLI_05/CONDUITE"
    )
)
cache = Path(".r1")
out = Path("public/remaster")
model = cache / "FSRCNN_x4.pb"
sha = "5c68d18db561aed8ead4ffedf1b897ea615baaf60ebf6c35f8e641f8fa4a21bf"
files = {
    p.relative_to(root).as_posix().upper(): p
    for p in root.rglob("*")
    if p.suffix.lower() == ".bmp"
    and p.parent.name.upper() in ("MAP", "TEXTURES", "TEXLIGHT", "TEXNORM")
}
selected = """CIEL256C MONTAGN MONTA1 HERB32A HERB32B HERB32C HERB64A ROUTE64 ROUTETUN
ROUTTERR ROUTSTOP MURET32A MURET32B MUR1FERM MUR2FERM TERRE32A PANENVI PANFERM
PANCHAT PANGARA PANLAB PANESP PANCIRC PANQOT ARB64A ARB64B FOREA128 MAIS128D
COKBLEU1 COKVOLAN COKCAM COKPORT COKAIDE""".split()
refs = {
    p.stem.upper(): p
    for k, p in files.items()
    if p.stem.upper() in selected and not k.startswith("TEXLIGHT/")
}


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def edit(p):
    dest = cache / "edits" / digest(p)
    if dest.exists():
        return
    src = Image.open(p).convert("RGB")
    buf = io.BytesIO()
    src.save(buf, "PNG")
    kind = (
        "seamless repeatable flat tile, no horizon, no perspective, preserve borders"
        if p.stem.startswith(
            ("CIEL", "HERB", "ROUT", "MURET", "MUR1", "MUR2", "TERRE", "MONT")
        )
        else "sprite; preserve solid background, silhouette and all negative space"
    )
    prompt = (
        "Restore this exact French children's driving game "
        + kind
        + ". Repaint in high resolution in the same bright 1990s cartoon style. Preserve palette, proportions, "
        "composition, positions, characters and outlines exactly. Clean pixel stair steps, refine detail. "
        "No new objects, text, letters, labels, watermarks, borders, cropping, realistic effects or layout changes."
    )
    body = {
        "contents": [
            {
                "parts": [
                    {"text": prompt},
                    {
                        "inlineData": {
                            "mimeType": "image/png",
                            "data": base64.b64encode(buf.getvalue()).decode(),
                        }
                    },
                ]
            }
        ],
        "generationConfig": {
            "responseModalities": ["IMAGE"],
            "imageConfig": {
                "aspectRatio": "4:3" if src.size == (640, 480) else "1:1",
                "imageSize": "1K",
            },
        },
    }
    request = urllib.request.Request(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3-pro-image:generateContent",
        json.dumps(body).encode(),
        {
            "Content-Type": "application/json",
            "x-goog-api-key": os.environ["GEMINI_API_KEY"],
        },
    )
    dest.mkdir(parents=True, exist_ok=False)
    try:
        with urllib.request.urlopen(request, timeout=160) as result:
            parts = json.load(result)["candidates"][0]["content"]["parts"]
        image = next(part["inlineData"] for part in parts if "inlineData" in part)
        (dest / "image").write_bytes(base64.b64decode(image["data"]))
    except Exception as e:
        print(p.name, type(e).__name__, getattr(e, "code", ""), flush=True)


def review():
    sheet = Image.new("RGB", (1024, 150 * ((len(refs) + 3) // 4)))
    for i, (name, p) in enumerate(sorted(refs.items())):
        x, y = i % 4 * 256, i // 4 * 150
        ImageDraw.Draw(sheet).text((x, y), name)
        for j, f in enumerate((p, cache / "edits" / digest(p) / "image")):
            if f.exists():
                sheet.paste(
                    Image.open(f).convert("RGB").resize((126, 126)),
                    (x + 128 * j, y + 16),
                )
    sheet.save(cache / "review.png")


def upscale(image, alpha=None):
    # Opt in per reviewed source hash. Never publish unreviewed output.
    src = getattr(image, "filename", None)
    if src:
        candidate = cache / "edits" / digest(Path(src))
        if (candidate / "approved").exists():
            result = (
                Image.open(candidate / "image")
                .convert("RGB")
                .resize((image.width * 4, image.height * 4), Image.Resampling.LANCZOS)
            )
            if alpha is not None:
                result.putalpha(
                    Image.fromarray(alpha).resize(result.size, Image.Resampling.BICUBIC)
                )
            return result
    rgb = np.asarray(image.convert("RGB")).copy()
    if alpha is not None:
        # Fill keyed texels with the nearest visible RGB before the network sees them.
        mask = alpha == 0
        if mask.any() and not mask.all():
            _, labels = cv2.distanceTransformWithLabels(
                mask.astype("uint8"), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL
            )
            rgb[mask] = rgb[~mask][labels[mask] - 1]
    padded = cv2.copyMakeBorder(rgb, 6, 6, 6, 6, cv2.BORDER_REPLICATE)
    large = net.upsample(cv2.cvtColor(padded, cv2.COLOR_RGB2BGR))[24:-24, 24:-24]
    result = Image.fromarray(cv2.cvtColor(large, cv2.COLOR_BGR2RGB))
    if alpha is not None:
        result.putalpha(
            Image.fromarray(alpha).resize(result.size, Image.Resampling.BICUBIC)
        )
    return result


def save(image, path, texture=True):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path.with_suffix(".webp"), lossless=True, exact=True, method=2)
    if not texture:
        return
    image = image.convert("RGBA")
    w, h = image.size
    # KTX 1, ASTC 6x6. Three.js selects the sRGB internal format from texture.colorSpace.
    with path.with_suffix(".ktx").open("wb") as f:
        f.write(b"\xabKTX 11\xbb\r\n\x1a\n")
        f.write(
            struct.pack(
                "<13I",
                0x04030201,
                0,
                1,
                0,
                0x93B4,
                0x1908,
                w,
                h,
                0,
                0,
                1,
                max(w, h).bit_length(),
                0,
            )
        )
        while True:
            data = encoder.compress(
                astc.ASTCImage(astc.ASTCType.U8, w, h, 1, image.tobytes()),
                astc.ASTCSwizzle(),
            )
            f.write(struct.pack("<I", len(data)))
            f.write(data)
            if w == h == 1:
                break
            w, h = max(1, w // 2), max(1, h // 2)
            image = image.resize((w, h), Image.Resampling.BOX)


def build():
    global net, encoder
    if not model.exists():
        cache.mkdir(exist_ok=True)
        urllib.request.urlretrieve(
            "https://raw.githubusercontent.com/Saafke/FSRCNN_Tensorflow/master/models/FSRCNN_x4.pb",
            model,
        )
    if digest(model) != sha:
        raise ValueError("FSRCNN x4 checksum mismatch")
    net = cv2.dnn_superres.DnnSuperResImpl_create()
    net.readModel(str(model))
    net.setModel("fsrcnn", 4)
    encoder = astc.ASTCContext(astc.ASTCConfig(astc.ASTCProfile.LDR_SRGB, 6, 6, 1, 10))
    for key, p in files.items():
        target = (out / key).with_suffix("")
        img = Image.open(p)
        if key == "MAP/FONDON.BMP":
            # The dialog's RLE stream ends before its last row. Use the game decoder.
            raw = subprocess.check_output(
                [
                    "node",
                    "--import",
                    "tsx",
                    "--input-type=module",
                    "-e",
                    """import {decodeBmp} from './src/formats/bmp.ts'; import fs from 'node:fs';
                process.stdout.write(decodeBmp(Uint8Array.from(fs.readFileSync(process.argv[1])).buffer,true).data);""",
                    str(p),
                ]
            )
            img = Image.frombytes("RGBA", img.size, raw)
            save(upscale(img, np.asarray(img)[:, :, 3]), target, False)
        elif key.startswith("MAP/"):
            alpha = (
                np.where(np.asarray(img) == 0, 0, 255).astype("uint8")
                if img.mode == "P"
                else None
            )
            save(upscale(img, alpha), target, False)
        else:
            save(upscale(img), target)
            alpha = np.where(np.asarray(img.convert("RGB")).any(axis=2), 255, 0).astype(
                "uint8"
            )
            save(upscale(img, alpha), target.with_name(target.name + "-key"))
    for name in ("CIEL", "LCIEL", "MONTAGN"):
        src = root / "VMD" / (name + ".VMD")
        w, h = struct.unpack_from("<HH", src.read_bytes(), 12)
        raw = subprocess.check_output(
            [
                "ffmpeg",
                "-v",
                "error",
                "-i",
                str(src),
                "-an",
                "-f",
                "rawvideo",
                "-pix_fmt",
                "rgb24",
                "-",
            ]
        )
        stride = w * h * 3
        if len(raw) not in (23 * stride, 24 * stride):
            raise ValueError(name)
        for i in range(24):
            j = i - int(i >= 12 and len(raw) == 23 * stride)
            save(
                upscale(
                    Image.frombytes("RGB", (w, h), raw[j * stride : (j + 1) * stride])
                ),
                out / "SKY" / f"{name}-{i}",
            )
    print(len(files), "bitmaps, 72 sky animation slots")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--edit", action="store_true")
    args = parser.parse_args()
    if args.edit:
        from concurrent.futures import ThreadPoolExecutor

        unique = {digest(p): p for p in refs.values()}
        assert len(unique) <= 150
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(edit, unique.values()))
        review()
    else:
        build()
