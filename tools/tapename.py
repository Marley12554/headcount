# HEADCOUNT as a worn tape plays it back, for the loading screen (src/img/tape-name.webp): python3 tools/tapename.py <mask.png> <out.webp>
# mask: the word in Anton (SIL Open Font License), white on black. Everything here happens the way a tape does it, along the lines:
# each line starts a hair off, brightness is soft sideways with an edge ringing after it, colour is far softer and lags behind,
# and there are a few dropouts. The glow is the tube's.
import sys, numpy as np
from PIL import Image, ImageFilter
m = Image.open(sys.argv[1]).convert('L'); bb = m.getbbox(); P = 72
box = (bb[0] - P, bb[1] - P, bb[2] + P, bb[3] + P); m = m.crop(box)
rng = np.random.default_rng(7); a = np.asarray(m, float) / 255; H, W = a.shape; L = 6 # (px a tape line)
x = np.arange(W)
def shift(row, d): return np.interp(x - d, x, row, 0, 0)
def soft(im, r):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2); k /= k.sum()
    return np.stack([np.convolve(q, k, 'same') for q in im])
walk, off = 0, []
for i in range(H // L + 1): walk = walk * .82 + rng.normal(0, 1.0); off.append(walk + rng.normal(0, .8))
b = np.stack([shift(a[y], off[y // L]) for y in range(H)])
lum = soft(b, 2); clean = lum; ring = np.stack([shift(r, 9) for r in soft(b, 3)]) - np.stack([shift(r, 16) for r in soft(b, 4)])
grain = np.stack([np.interp(x, np.arange(0, W + 26, 26), rng.normal(0, 1, W // 26 + 2)[:len(np.arange(0, W + 26, 26))]) for _ in range(H // L + 1)])[np.arange(H) // L]
wear = 1 - .055 * np.abs(grain) - .05 * (np.arange(H) / H)[:, None]
lum = np.clip(lum * wear + .10 * ring, 0, 1.05)
for _ in range(9): # dropouts: a short scratch along one line
    y = rng.integers(P // L, (H - P) // L) * L; x0 = rng.integers(P, W - P - 160); n = rng.integers(40, 170); lum[y:y + 3, x0:x0 + n] *= np.linspace(.35, 1, n)
C = np.stack([shift(r, 7) for r in soft(b, 11)]) # the colour, late and smeared
R = np.stack([shift(r, -5) for r in soft(b, 4)]); B = np.stack([shift(r, 7) for r in soft(b, 6)])
base = np.array([232, 224, 204]) / 255
rgb = lum[..., None] * base
rgb[..., 0] += .44 * np.clip(R - clean, 0, 1); rgb[..., 1] += .08 * np.clip(R - clean, 0, 1)
rgb[..., 2] += .50 * np.clip(B - clean, 0, 1) + .10 * np.clip(C - clean, 0, 1); rgb[..., 1] += .20 * np.clip(B - clean, 0, 1)
rgb[..., 0] += .05 * (np.stack([shift(r, 34) for r in C]) * (1 - lum)) # the faint ghost behind it
ds = lambda im, r: np.asarray(Image.fromarray(np.uint8(np.clip(im, 0, 1) * 255)).filter(ImageFilter.GaussianBlur(r)), float) / 255
glow = ds(lum, 20); rgb += glow[..., None] * np.array([.16, .15, .15]) * (1 - np.clip(lum, 0, 1))[..., None]
rgb = np.clip(rgb, 0, 1); al = rgb.max(2); col = rgb / np.maximum(al, 1e-4)[..., None]
dark = ds(b, 24) * .5; out = al + dark * (1 - al); col = col * (al / np.maximum(out, 1e-4))[..., None] # (a little dark round it, to read over the lit window)
e = np.minimum(1, np.minimum(np.minimum(np.arange(W), W - 1 - np.arange(W))[None] / 24, np.minimum(np.arange(H), H - 1 - np.arange(H))[:, None] / 24)); out *= e
im = Image.fromarray(np.uint8(np.dstack([col, out]) * 255 + .5), 'RGBA'); k = 1360 / W; im = im.resize((1360, round(H * k)), Image.LANCZOS)
im.save(sys.argv[2], quality=58, alpha_quality=60, method=6); print(im.size, 'pad', round(P / W, 4), round(P / H, 4), 'word', (W - 2 * P, H - 2 * P))
