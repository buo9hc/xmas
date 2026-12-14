#!/usr/bin/env python3
"""Make a photo-sticker head for the Christmas card.

Cuts one person's head out of a photo, removes the neck (the cut follows the jawline, so the
chin can rest on the cartoon body's collar), adds a white sticker outline, matches the colours
to the card, and prints the values to paste into config.js.

Examples:
    python tools/make_sticker.py me.jpg assets/heads/person-1.webp
    python tools/make_sticker.py us.jpg assets/heads/person-2.webp --face 1
    python tools/make_sticker.py us.jpg assets/heads/person-1.webp --face 0 --hair-to-chin
    python tools/make_sticker.py us.jpg assets/heads/person-1.webp --face 0 --crop 500,100,1120,1200
    python tools/make_sticker.py --measure my-own-sticker.png      # sticker made in another app

Requirements: see tools/requirements.txt. The first run downloads two models
(rembg "isnet-general-use", 179 MB, and insightface "buffalo_l", 289 MB). Tested with Python 3.13.
"""
import argparse
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageOps

MAX_WORK_SIDE = 2600        # larger photos are scaled down first; faces stay plenty sharp
JAW_LEVEL = 0.20            # jaw points lower than (chin - 20% of face height) shape the neck cut
CHIN_MARGIN = 0.012         # keep this much (x face height) below the jawline
HAIR_BELOW_CHIN = 0.03      # with --hair-to-chin, hair beside the cheeks is kept down to just below the chin
HAIR_COLOUR_TOL = 70        # with --hair-to-chin, max RGB distance from the sampled hair colour
SIDE_MARGIN = 0.5           # keep up to half a face width left/right of the face (hair, ears)
OUTLINE = 0.055             # white outline thickness, x face width


def parse_args():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("photo", help="input photo (JPG/PNG), or with --measure an existing sticker")
    p.add_argument("out", nargs="?", help="output sticker, .webp or .png (e.g. assets/heads/person-1.webp)")
    p.add_argument("--measure", action="store_true", help="only print faceWidth and chinX for an existing transparent sticker")
    p.add_argument("--face", type=int, help="which face to use when the photo has several, counted from the left starting at 0")
    p.add_argument("--hair-to-chin", action="store_true", help="keep long hair beside the cheeks down to the chin (default: cut level with the jaw)")
    p.add_argument("--crop", help="optional x0,y0,x1,y1 box (photo pixels) to keep; use it when a neighbour leaks into the sticker")
    p.add_argument("--height", type=int, default=700, help="output height in pixels (default 700)")
    p.add_argument("--no-grade", action="store_true", help="keep the photo's original colours")
    p.add_argument("--model", default="isnet-general-use", help="rembg background-removal model (default isnet-general-use)")
    return p.parse_args()


def load_photo(path):
    im = ImageOps.exif_transpose(Image.open(path)).convert("RGB")
    scale = min(1.0, MAX_WORK_SIDE / max(im.size))
    if scale < 1:
        im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    return im, scale


def find_faces(im):
    import cv2
    from insightface.app import FaceAnalysis
    app = FaceAnalysis(name="buffalo_l", allowed_modules=["detection", "landmark_2d_106"],
                       providers=["CPUExecutionProvider"])
    app.prepare(ctx_id=-1, det_size=(640, 640))
    faces = app.get(cv2.cvtColor(np.array(im), cv2.COLOR_RGB2BGR))
    return sorted(faces, key=lambda f: f.bbox[0])


def remove_background(im, model):
    from rembg import new_session, remove
    return np.array(remove(im, session=new_session(model)).getchannel("A"))


def keep_mask(im, alpha, face, others, crop, hair_to_chin):
    """Region that belongs to the chosen head: around the face, above the jaw, minus the neck."""
    size = im.size
    W, H = size
    x0, y0, x1, y1 = face.bbox
    fw, fh = x1 - x0, y1 - y0
    contour = face.landmark_2d_106[:33]               # face outline points
    chin = contour[np.argmax(contour[:, 1])]
    yy, xx = np.mgrid[0:H, 0:W]

    jaw_level = chin[1] - JAW_LEVEL * fh
    keep = (xx >= x0 - SIDE_MARGIN * fw) & (xx <= x1 + SIDE_MARGIN * fw) & (yy <= chin[1] + HAIR_BELOW_CHIN * fh)
    if crop:
        cx0, cy0, cx1, cy1 = crop
        keep &= (xx >= cx0) & (xx <= cx1) & (yy >= cy0) & (yy <= cy1)

    # Neck: everything under the lower jawline.
    jaw = sorted((float(x), float(y) + CHIN_MARGIN * fh) for x, y in contour if y >= chin[1] - JAW_LEVEL * fh)
    neck = Image.new("L", (W, H), 0)
    ImageDraw.Draw(neck).polygon(jaw + [(jaw[-1][0], H), (jaw[0][0], H)], fill=255)
    keep &= np.array(neck) == 0

    # Beside the jaw: by default cut level with the jaw (this drops collars and shoulders).
    # With --hair-to-chin, keep only hair-coloured pixels there, down to the chin.
    jaw_x0, jaw_x1 = jaw[0][0], jaw[-1][0]
    sides = (yy > jaw_level) & ((xx < jaw_x0) | (xx > jaw_x1))
    if hair_to_chin:
        rgb = np.array(im).astype(float)
        cl, cr = contour[:, 0].min(), contour[:, 0].max()
        band = (yy > y0 + 0.45 * fh) & (yy < jaw_level) & (alpha >= 128) & (
            ((xx > cl - 0.35 * fw) & (xx < cl - 0.08 * fw)) | ((xx > cr + 0.08 * fw) & (xx < cr + 0.35 * fw)))
        if band.sum() > 50:
            hair = np.median(rgb[band], axis=0)
            hairlike = np.linalg.norm(rgb - hair, axis=2) < HAIR_COLOUR_TOL
            hairlike = np.array(Image.fromarray((hairlike * 255).astype("uint8"))
                                .filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))) > 0
            keep &= ~sides | hairlike
        else:
            keep &= ~sides
    else:
        keep &= ~sides

    # Other people: drop pixels nearer (in face widths) to another face, and the area under their chins.
    c = np.array([(x0 + x1) / 2, (y0 + y1) / 2])
    d_self = np.hypot(xx - c[0], yy - c[1]) / fw
    for o in others:
        ox0, oy0, ox1, oy1 = o.bbox
        ow = ox1 - ox0
        oc = np.array([(ox0 + ox1) / 2, (oy0 + oy1) / 2])
        # (only from the face top down, so hats and headbands that reach towards a neighbour stay)
        keep &= ~((yy >= y0) & (np.hypot(xx - oc[0], yy - oc[1]) / ow < d_self))
        ochin = o.landmark_2d_106[:33, 1].max()
        under = (yy > ochin) & (np.abs(xx - oc[0]) < 0.8 * ow)
        inside_face = (xx >= x0 - 0.1 * fw) & (xx <= x1 + 0.1 * fw) & (yy >= y0) & (yy <= chin[1])
        keep &= ~(under & ~inside_face)
    return keep, chin, fw


def largest_component_at(mask, seed):
    """Keep only the connected region that contains the seed point (drops stray fragments)."""
    H, W = mask.shape
    sx, sy = int(seed[0]), int(seed[1])
    if not mask[sy, sx]:
        return mask
    out = np.zeros_like(mask)
    q = deque([(sy, sx)])
    out[sy, sx] = True
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < H and 0 <= nx < W and mask[ny, nx] and not out[ny, nx]:
                out[ny, nx] = True
                q.append((ny, nx))
    return out


def grade(im):
    """Match the card: +25% saturation, slightly cooler, slightly brighter."""
    a = im.getchannel("A")
    rgb = ImageEnhance.Color(im.convert("RGB")).enhance(1.25)
    y, cb, cr = [np.array(ch).astype(float) for ch in rgb.convert("YCbCr").split()]
    rgb = Image.merge("YCbCr", [Image.fromarray(np.clip(ch, 0, 255).astype("uint8")) for ch in (y, cb + 3, cr - 1.8)]).convert("RGB")
    h, s, v = [np.array(ch).astype(float) for ch in rgb.convert("HSV").split()]
    v = 255 * (v / 255) ** 0.95
    rgb = Image.merge("HSV", [Image.fromarray(np.clip(ch, 0, 255).astype("uint8")) for ch in (h, s, v)]).convert("RGB")
    out = rgb.convert("RGBA")
    out.putalpha(a)
    return out


def make_sticker(im, alpha, outline_px):
    """Hard-edged cut-out with a rounded white outline."""
    matte = Image.fromarray(np.where(alpha >= 128, 255, 0).astype("uint8"))
    erode = max(1, round(outline_px / 6))
    matte = matte.filter(ImageFilter.MinFilter(2 * erode + 1)).filter(ImageFilter.GaussianBlur(0.8))
    cut = im.convert("RGBA")
    cut.putalpha(matte)
    x0, y0, x1, y1 = cut.getbbox()
    pad = outline_px + 8
    box = (x0 - pad, y0 - pad, x1 + pad, y1 + pad)
    cut = cut.crop(box)
    ring = cut.getchannel("A").point(lambda v: 255 if v > 100 else 0)
    for _ in range(max(1, outline_px // 3)):
        ring = ring.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(1.5)).point(lambda v: 255 if v > 60 else 0)
    ring = ring.filter(ImageFilter.GaussianBlur(1.0))
    sticker = Image.new("RGBA", cut.size, (250, 248, 243, 0))
    sticker.putalpha(ring)
    sticker.alpha_composite(cut)
    bb = sticker.getbbox()
    return sticker.crop(bb), (box[0] + bb[0], box[1] + bb[1])   # sticker and its top-left in photo pixels


def measure(path):
    """Print the config.js values for a sticker that was made some other way."""
    st = Image.open(path).convert("RGBA")
    flat = Image.new("RGBA", st.size, (128, 128, 128, 255))
    flat.alpha_composite(st)
    pad = Image.new("RGB", (st.width * 2, st.height * 2), (128, 128, 128))   # margin helps the detector
    pad.paste(flat.convert("RGB"), (st.width // 2, st.height // 2))
    faces = find_faces(pad)
    if not faces:
        sys.exit("No face found in the sticker.")
    f = max(faces, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]))
    contour = f.landmark_2d_106[:33]
    chin = contour[np.argmax(contour[:, 1])]
    print(f"{path} ({st.width} x {st.height}):")
    print(f"      faceWidth: {(f.bbox[2] - f.bbox[0]) / st.width:.3f},")
    print(f"      chinX: {(chin[0] - st.width // 2) / st.width:.3f},")


def main():
    args = parse_args()
    if args.measure:
        return measure(args.photo)
    if not args.out:
        sys.exit("Give an output file, e.g. assets/heads/person-1.webp")
    im, scale = load_photo(args.photo)
    faces = find_faces(im)
    if not faces:
        sys.exit("No face found. Use a photo where the face is clearly visible and facing the camera.")
    if args.face is None and len(faces) > 1:
        print(f"Found {len(faces)} faces. Run again with --face N (counted from the left):")
        for i, f in enumerate(faces):
            print(f"  --face {i}: face at x={int(f.bbox[0])}..{int(f.bbox[2])}, y={int(f.bbox[1])}..{int(f.bbox[3])}")
        sys.exit(1)
    idx = args.face or 0
    if not 0 <= idx < len(faces):
        sys.exit(f"--face {idx} is out of range: the photo has {len(faces)} face(s), numbered 0 to {len(faces) - 1}.")
    face = faces[idx]
    others = [f for i, f in enumerate(faces) if i != idx]
    # --crop is given in original photo pixels; the photo may have been scaled down above.
    crop = tuple(int(v) * scale for v in args.crop.split(",")) if args.crop else None

    print("Removing the background...")
    alpha = remove_background(im, args.model)
    keep, chin, fw = keep_mask(im, alpha, face, others, crop, args.hair_to_chin)
    centre = ((face.bbox[0] + face.bbox[2]) / 2, (face.bbox[1] + face.bbox[3]) / 2)
    alpha = np.where(largest_component_at((alpha >= 128) & keep, centre), alpha, 0)

    outline_px = max(6, round(OUTLINE * fw))
    sticker, origin = make_sticker(im, alpha, outline_px)
    if not args.no_grade:
        sticker = grade(sticker)

    # Face width and chin position as fractions of the sticker width, for config.js.
    face_width = fw / sticker.width
    chin_x = (chin[0] - origin[0]) / sticker.width
    sticker = sticker.resize((round(sticker.width * args.height / sticker.height), args.height), Image.LANCZOS)

    if args.out.lower().endswith(".webp"):
        sticker.save(args.out, quality=90, method=6)
    else:
        sticker.save(args.out, optimize=True)

    print(f"Saved {args.out} ({sticker.width} x {sticker.height}).")
    print("Paste these lines into this person's entry in config.js:")
    print(f'      head: "{args.out}",')
    print(f"      faceWidth: {face_width:.3f},")
    print(f"      chinX: {chin_x:.3f},")


if __name__ == "__main__":
    main()
