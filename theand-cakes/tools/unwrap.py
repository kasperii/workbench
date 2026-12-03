"""Unwrap a front photo of a round cake into textures for a spinning 3D proxy.

usage: python3 unwrap.py photo.jpg outdir/ [clean.png]

With clean.png (the same cake re-shot or separated on a smooth background:
side view left, top view right), side and top detail come from it and the
large-scale light, colour and shadow come from photo.jpg.

The photo is treated as an orthographic view from ~30 degrees above. Ellipse
parameters (pixels) are fitted by eye for the source photo and live in P.
Outputs:
  side.png     RGBA band, 360 deg wide: the visible front sector, lighting
               flattened and tiled around with cross-faded seams. Alpha cuts
               the piped borders out against whatever is behind them.
  top.png      the top surface, un-squashed to a circle, cherries painted out
  plate.png    the plate rim as a polar strip (u = angle, v = radius)
  cherries.png sprite atlas of the cherries cut from the photo
  meta.json    placement for the geometry and sprites
"""
import json, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

P = dict(cx=515, R=290, b=148, ytop=452, ybot=750,       # cake rim / base ellipses
         pcx=514, pR=414, pb=238, py=797)                  # plate rim ellipse
H_LO, H_HI = -0.16, 1.42          # side band, in units of cake height (0 base, 1 rim)
SECTOR = (-30.5, 49.4)            # degrees, rosette to rosette (3 swags)
TILES = 5
FADE = 5.0                        # degrees of cross-fade at each seam

# clean sheet: side view ellipses, top view ellipse (outer edge of the border)
C = dict(cx=462, R=393, b=175, ytop=300, ybot=700, tcx=1208, tcy=320, tR=296, tb=232)
C_SECTOR = (-23.5, 49.3)

src, out = sys.argv[1], sys.argv[2]
clean_src = sys.argv[3] if len(sys.argv) > 3 else None
os.makedirs(out, exist_ok=True)
img = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
Hh, Ww, _ = img.shape


def sample(arr, xs, ys):
    """bilinear sample arr (h,w,c) at float pixel coords"""
    ch = [ndi.map_coordinates(arr[..., c], [ys, xs], order=1, mode='nearest') for c in range(arr.shape[2])]
    return np.stack(ch, -1)


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


r_, g_, b_ = img[..., 0], img[..., 1], img[..., 2]
L = lum(img)
pink = (L > 0.3) & ((r_ - g_) - (g_ - b_) > 0.02) & (b_ > 0.45 * r_) & (r_ - g_ < 0.36)
cream = (L > 0.55) & (r_ - b_ > 0.06) & ((r_ - g_) - (g_ - b_) < 0.0)
cherry = (r_ - g_ > 0.36) & (r_ > 0.42) & (b_ < 0.45 * r_)
plate = (np.abs(r_ - b_) < 0.1) & (b_ > r_ - 0.03) & (r_ > 0.33)
wood = (r_ - b_ > 0.18) & ~pink

# ---------------------------------------------------------------- side band
W_TILE, H_BAND = 512, 512
FF = FADE / (SECTOR[1] - SECTOR[0])       # fade, as a fraction of one period
ts = np.linspace(-FF, 1 + FF, int(W_TILE * (1 + 2 * FF)))
hs = np.linspace(H_HI, H_LO, H_BAND)
TS, HS = np.meshgrid(ts, hs)
rows = np.arange(len(hs))[:, None]
rim_row = np.argmin(np.abs(hs - 1.0))
base_row = np.argmin(np.abs(hs - 0.02))


def band_coords(p, sector):
    th = np.radians(sector[0] + TS * (sector[1] - sector[0]))
    return (p['cx'] + p['R'] * np.sin(th),
            p['ybot'] + p['b'] * np.cos(th) - HS * (p['ybot'] - p['ytop']))


def band_alpha(fg, keep_low):
    """crown: fg blobs above the rim that touch it; base border: keep_low below the base"""
    soft = ndi.gaussian_filter(fg.astype(np.float32), 2.0) > 0.45
    lab_a, _ = ndi.label(soft & (rows <= rim_row + 4))
    near = lab_a[rim_row - 2:rim_row + 4]
    crown = np.isin(lab_a, np.unique(near[near > 0]))
    crown = ndi.binary_erosion(crown, iterations=3) | (rows >= rim_row - 6)  # trim glow fringe
    crown &= np.isin(lab_a, np.unique(near[near > 0]))
    # clip spikes: no column may rise far above its neighbourhood's outline
    topr = np.where(crown.any(0), crown.argmax(0), rim_row).astype(float)
    ref = ndi.median_filter(topr, 41, mode='wrap')
    crown &= rows >= (ref - 6)[None, :]
    low = ndi.gaussian_filter(keep_low.astype(np.float32), 2.0) > 0.45
    a = np.where(rows < rim_row, crown, np.where(rows > base_row, low, True))
    a = ndi.binary_fill_holes(a | (rows >= rim_row) & (rows <= base_row))
    a = ndi.binary_opening(a, iterations=2)
    return (ndi.gaussian_filter(a.astype(np.float32), 1.0) > 0.5).astype(np.float32)


def blur_masked(a, m, sigma):
    w = ndi.gaussian_filter(m.astype(np.float32), sigma)
    return ndi.gaussian_filter(a * m[..., None], (sigma, sigma, 0)) / np.maximum(w, 1e-4)[..., None]


def smooth_fg(im):
    """the clean sheet's background is a soft blur: real things have texture"""
    g = ndi.gaussian_gradient_magnitude(lum(im), 1.0)
    return ndi.gaussian_filter(g, 3) > 0.008


xs, ys = band_coords(P, SECTOR)
o_band = sample(img, xs, ys)
bpink = sample(pink[..., None].astype(np.float32), xs, ys)[..., 0] > 0.5
bplate = sample(plate[..., None].astype(np.float32), xs, ys)[..., 0] > 0.5
o_alpha = band_alpha(bpink, bpink & ~bplate)

if clean_src:
    clean = np.asarray(Image.open(clean_src).convert('RGB')).astype(np.float32) / 255
    cfg = smooth_fg(clean)
    cx_, cy_ = band_coords(C, C_SECTOR)
    band = sample(clean, cx_, cy_)
    bfg = sample(cfg[..., None].astype(np.float32), cx_, cy_)[..., 0] > 0.5
    alpha = band_alpha(bfg, bfg)
    # light transfer: the original's blurred colour over the clean one's
    both = (alpha > 0.5) & (o_alpha > 0.5)
    ratio = blur_masked(o_band, both, 22) / np.maximum(blur_masked(band, both, 22), 1e-3)
    band = np.clip(band * np.clip(ratio, 0.35, 1.6), 0, 1)
else:
    band, alpha = o_band, o_alpha

# flatten the left-to-right light fall-off so tiles match
body = (HS > 0.2) & (HS < 0.9)
col = np.array([np.median(lum(band)[body[:, i], i]) for i in range(band.shape[1])])
col = ndi.gaussian_filter1d(col, 25)
band = np.clip(band * (np.percentile(col, 90) / col)[None, :, None], 0, 1)
band = np.concatenate([band, alpha[..., None]], -1)

# tile with cross-faded seams
f = band.shape[1] - W_TILE            # extra columns (both fades)
fw = f // 2
tile = band[:, fw:fw + W_TILE].copy()
ramp = np.linspace(0, 1, f)[None, :, None]
# blend: end of sector (past th1) over start of tile, start (before th0) under end
head = band[:, :f]                    # th0-FADE .. th0+FADE
tail = band[:, W_TILE:W_TILE + f]     # th1-FADE .. th1+FADE
seam = tail * (1 - ramp) + head * ramp
side = np.concatenate([tile[:, fw:W_TILE - fw]] + [seam], 1)  # one period, seam at the end

side = np.tile(side, (1, TILES, 1))
Image.fromarray((side * 255).astype(np.uint8), 'RGBA').save(f'{out}/side.png')

# ---------------------------------------------------------------- cherries
# bodies are the fat red blobs; stems are grown out from them through the red mask
dist = ndi.distance_transform_edt(ndi.binary_fill_holes(cherry))
bodies, n = ndi.label(dist > 13)
lab = bodies.copy()
grow = ndi.binary_fill_holes(ndi.binary_closing(cherry, iterations=1))
for _ in range(400):
    d = ndi.grey_dilation(lab, size=3)
    new = (lab == 0) & grow & (d > 0)
    if not new.any():
        break
    lab[new] = d[new]
sprites, placed = [], []
for k in range(1, n + 1):
    fy, fx = np.where(bodies == k)
    bx = int(round(fx.mean()))
    by = fy.max() + 12                     # body bottom ... plus the rosette under it
    gy, gx = np.mgrid[0:Hh, 0:Ww]
    ros = (((gx - bx) / 44.0) ** 2 + ((gy - (fy.max() + 2)) / 24.0) ** 2 < 1) & pink
    body = ndi.binary_dilation(bodies == k, iterations=15) & (lab == k)   # no stem: it is 3D now
    m = ndi.binary_fill_holes(ndi.binary_closing(body | ros, iterations=2))
    m = ndi.binary_opening(m, iterations=1)
    cl, cn = ndi.label(m)                  # drop stray stem pieces
    if cn > 1:
        m = cl == (1 + np.argmax(ndi.sum(m, cl, range(1, cn + 1))))
    yy, xx = np.where(m)
    by = yy.max() - 4
    x0, x1, y0, y1 = xx.min() - 3, xx.max() + 4, yy.min() - 3, yy.max() + 4
    rgb = img[y0:y1, x0:x1]
    a = ndi.gaussian_filter(m[y0:y1, x0:x1].astype(np.float32), 0.7)
    sprites.append(np.concatenate([rgb, a[..., None]], -1))
    placed.append(dict(u=(bx - P['cx']) / P['R'], v=(by + 8 - P['ytop']) / P['b'],
                       w=(x1 - x0) / P['R'], h=(y1 - y0) / P['R'],
                       ax=(bx - x0) / (x1 - x0), ay=(y1 - by) / (y1 - y0),
                       top=(by - fy.min() + 13) / P['R'], tx=(int(np.median(fx[fy < fy.min() + 6])) - bx) / P['R']))
hmax = max(s.shape[0] for s in sprites)
atlas = np.zeros((hmax, sum(s.shape[1] for s in sprites), 4), np.float32)
x = 0
for sp, p in zip(sprites, placed):
    atlas[hmax - sp.shape[0]:, x:x + sp.shape[1]] = sp
    p['uv'] = [x / atlas.shape[1], 0, (x + sp.shape[1]) / atlas.shape[1], sp.shape[0] / hmax]
    x += sp.shape[1]
Image.fromarray((atlas * 255).astype(np.uint8), 'RGBA').save(f'{out}/cherries.png')

# ---------------------------------------------------------------- top
# keep only the bare cream surface; fill everything else (cherries, rosettes,
# the border ring) from it with a push-pull fill. Rosettes ride on the sprites,
# the border is the side band rising above the rim.
def pushpull(rgb, known):
    if min(known.shape) <= 2 or known.all():
        return rgb
    w = known.astype(np.float32)
    h2, w2 = (rgb.shape[0] + 1) // 2, (rgb.shape[1] + 1) // 2
    pad = lambda a: np.pad(a, [(0, h2 * 2 - a.shape[0]), (0, w2 * 2 - a.shape[1])] + [(0, 0)] * (a.ndim - 2))
    cw = pad(w).reshape(h2, 2, w2, 2).sum((1, 3))
    cs = (pad(rgb * w[..., None])).reshape(h2, 2, w2, 2, 3).sum((1, 3))
    small = np.where(cw[..., None] > 0, cs / np.maximum(cw, 1e-6)[..., None], 0)
    small = pushpull(small, cw > 0)
    up = np.repeat(np.repeat(small, 2, 0), 2, 1)[:rgb.shape[0], :rgb.shape[1]]
    up = ndi.gaussian_filter(up, (1.5, 1.5, 0))
    return np.where(known[..., None], rgb, up)

T = 1024
u, v = np.meshgrid(np.linspace(-1, 1, T), np.linspace(-1, 1, T))
r = np.hypot(u, v)
xs, ys = P['cx'] + P['R'] * u, P['ytop'] + P['b'] * v
top = sample(img, xs, ys)
creamy = sample(cream[..., None].astype(np.float32), xs, ys)[..., 0] > 0.5
creamy &= ~(sample(ndi.binary_dilation(pink | cherry, iterations=6)[..., None].astype(np.float32), xs, ys)[..., 0] > 0.1)
creamy &= r < 0.8
creamy = ndi.binary_erosion(creamy, iterations=3)
top = pushpull(top, creamy)
top_a = np.clip((1.02 - r) / 0.02, 0, 1)
if clean_src:
    # detail from the clean top view, light from the original's top
    ctop = sample(clean, C['tcx'] + C['tR'] * u, C['tcy'] + C['tb'] * v)
    cfg_t = sample(cfg[..., None].astype(np.float32), C['tcx'] + C['tR'] * u, C['tcy'] + C['tb'] * v)[..., 0] > 0.5
    cfg_t = ndi.binary_fill_holes(ndi.binary_closing(cfg_t & (r < 1.02), iterations=3))
    cfg_t = ndi.binary_opening(cfg_t, iterations=3)
    inner = r < 0.6
    gain = np.median(top[inner], 0) / np.median(ctop[inner], 0)
    shade = ndi.gaussian_filter(lum(top), 40)
    shade = shade / np.median(shade[inner])
    top = np.clip(ctop * gain * shade[..., None], 0, 1)
    top_a = ndi.gaussian_filter(cfg_t.astype(np.float32), 1.0)
Image.fromarray((np.concatenate([top, top_a[..., None]], -1) * 255).astype(np.uint8), 'RGBA').save(f'{out}/top.png')

# ---------------------------------------------------------------- plate (polar strip)
PS = (-60, 60)
PT = 3
pw, ph = 768, 256
pth = np.radians(np.linspace(PS[0] - FADE, PS[1] + FADE, int(pw * (120 + 2 * FADE) / 120)))
prr = np.linspace(0.7, 1.06, ph)
TH, RR = np.meshgrid(pth, prr)
xs = P['pcx'] + P['pR'] * RR * np.sin(TH)
ys = P['py'] + P['pb'] * RR * np.cos(TH)
pl = sample(img, xs, ys)
pa = sample((plate & ~wood)[..., None].astype(np.float32), xs, ys)[..., 0]
# rim cut-out: per column, opaque up to the first run of wood going outward
pa_cut = np.ones_like(pa)
for i in range(pa.shape[1]):
    c = pa[:, i]
    outer = np.where((c < 0.5) & (prr > 0.9))[0]
    if len(outer):
        pa_cut[outer[0]:, i] = 0
pa_cut = ndi.median_filter(pa_cut, 5)
# pink border at the inner edge: replace with plate colour sampled further out
plate_col = np.median(pl[(RR > 0.85) & (RR < 0.92)], 0)
inner = sample(pink[..., None].astype(np.float32), xs, ys)[..., 0] > 0.5
inner = ndi.binary_dilation(inner, iterations=3) & (RR < 0.9)
pl[inner] = plate_col
pl = np.concatenate([pl, pa_cut[..., None]], -1)
f = pl.shape[1] - pw
fw = f // 2
ramp = np.linspace(0, 1, f)[None, :, None]
seam = pl[:, pw:pw + f] * (1 - ramp) + pl[:, :f] * ramp
per = np.roll(np.concatenate([pl[:, f:pw], seam], 1), fw, 1)
per = np.tile(per, (1, PT, 1))
Image.fromarray((per * 255).astype(np.uint8), 'RGBA').save(f'{out}/plate.png')

H_world = (P['ybot'] - P['ytop']) / (P['R'] * np.sqrt(1 - (P['b'] / P['R']) ** 2))
meta = dict(H=H_world, hLo=H_LO, hHi=H_HI, plateR=P['pR'] / P['R'],
            plateR0=0.7 * P['pR'] / P['R'], plateR1=1.06 * P['pR'] / P['R'],
            elev=float(np.degrees(np.arcsin(P['b'] / P['R']))), cherries=placed)
json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
print(json.dumps({k: v for k, v in meta.items() if k != 'cherries'}), len(placed), 'cherries')
