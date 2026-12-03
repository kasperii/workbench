"""Turn a front photo of a round cake into relightable textures for cake.js.

usage: python3 unwrap.py photo.jpg photo_enh clean.png clean_enh outdir/

  photo.jpg   front view, ~30 degrees from above (ellipses fitted in P)
  photo_enh   prefix written by enhance.py for the photo's cake region
              (4x Real-ESRGAN upscale + Depth Anything relief)
  clean.png   sheet with the same cake on a smooth background; only its
              top view is used (ellipse in C)
  clean_enh   enhance.py prefix for the clean sheet's top-view region

The photo's own light is taken out ("delit") so that cake.js can light the
cake with a fixed light while it turns: baked light would spin with it.
Per surface it writes colour (.jpg), alpha (_a.png), height (_h.png, 0.5 =
surface) and a tangent-space normal map (_n.jpg). The side texture is one
period of the decoration; cake.js repeats it TILES times around.
"""
import json, sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

P = dict(cx=515, R=290, b=148, ytop=452, ybot=750)       # photo: rim / base ellipses
C = dict(tcx=1208, tcy=320, tR=296, tb=232)              # clean sheet: top-view ellipse
H_LO, H_HI = -0.16, 1.42          # side band, in cake heights (0 base, 1 rim)
SECTOR = (-30.5, 49.4)            # degrees, rosette to rosette (3 swags)
TILES = 5
FADE = 5.0                        # degrees of cross-fade at the seam
W_TILE, H_BAND, T_TOP = 1536, 1024, 1536
DISP_SIDE, DISP_TOP = 0.07, 0.07  # world units for height 0..1

photo, enh, clean_p, cenh, out = sys.argv[1:6]
os.makedirs(out, exist_ok=True)


def load(p):
    return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def sample(arr, xs, ys, order=1):
    if arr.ndim == 2:
        return ndi.map_coordinates(arr, [ys, xs], order=order, mode='nearest')
    return np.stack([ndi.map_coordinates(arr[..., c], [ys, xs], order=order, mode='nearest')
                     for c in range(arr.shape[2])], -1)


def masked_blur(a, m, sigma, mode='nearest'):
    m = m.astype(np.float32)
    sig = (sigma, sigma) + (0,) * (a.ndim - 2)
    w = ndi.gaussian_filter(m, sigma, mode=mode)
    num = ndi.gaussian_filter(a * (m if a.ndim == 2 else m[..., None]), sig, mode=mode)
    return num / np.maximum(w if a.ndim == 2 else w[..., None], 1e-4)


img = load(photo)
E = json.load(open(enh + '.json'))
x4, dep = load(enh + '_x4.png'), np.load(enh + '_depth.npy')
CE = json.load(open(cenh + '.json'))
cx4, cdep = load(cenh + '_x4.png'), np.load(cenh + '_depth.npy')
clean = load(clean_p)


def at_x4(arr4, e, xs, ys):
    s = e['scale']
    return sample(arr4, (xs - e['x0'] + 0.5) * s - 0.5, (ys - e['y0'] + 0.5) * s - 0.5)


def at_depth(d, e, xs, ys):
    return sample(d, xs - e['x0'], ys - e['y0'])


r_, g_, b_ = img[..., 0], img[..., 1], img[..., 2]
L = lum(img)
pink = (L > 0.3) & ((r_ - g_) - (g_ - b_) > 0.02) & (b_ > 0.45 * r_) & (r_ - g_ < 0.36)
cherry = (r_ - g_ > 0.36) & (r_ > 0.42) & (b_ < 0.45 * r_)
plate = (np.abs(r_ - b_) < 0.1) & (b_ > r_ - 0.03) & (r_ > 0.33)

ALBEDO_L = 0.64                   # mean albedo; cake.js's light does the rest
# the hues of cream and pink in good light: the photo's lit top and brightest pinks
rows_i = np.arange(img.shape[0])[:, None]
lit_cream = (L > 0.6) & ((r_ - g_) - (g_ - b_) < 0) & (rows_i > 340) & (rows_i < 470)
CREAM_RGB = img[lit_cream].mean(0)
PINK_RGB = img[pink & (L > np.percentile(L[pink], 80))].mean(0)


def balance(col, pinkm, alpha, region=None):
    """shift each material's typical hue to its well-lit hue, softly blended"""
    m = alpha > 0.5
    if region is not None:
        m = m & region
    w = ndi.gaussian_filter(pinkm.astype(np.float32), 4)[..., None]
    out = col.copy()
    for sel, ref, wt in [(pinkm & m, PINK_RGB, w), (~pinkm & m, CREAM_RGB, 1 - w)]:
        mean = np.median(col[sel], 0)
        k = (ref / lum(ref)) / (mean / lum(mean))       # hue only, keep brightness
        out = out * (1 + wt * (k - 1))
    return np.clip(out, 0, 1)



def colour(x4s, bic):
    """Real-ESRGAN is crisp but waxy: put the photo's own fine grain back"""
    return np.clip(x4s + 0.6 * (bic - ndi.gaussian_filter(bic, (3, 3, 0))), 0, 1)


def delight(col, alpha, sigma, target, keep=0.2):
    """divide out the large-scale light (one smooth field for all materials, so
    pink and cream keep their relative tones), keeping a little for depth"""
    Lc = lum(col)
    m = alpha > 0.5
    S = masked_blur(Lc, m, sigma)
    gain = (target / np.maximum(S, 1e-3)) * (S / np.median(S[m])) ** keep
    gain = np.clip(gain, 0.6, 1.7)
    return np.clip(col * gain[..., None], 0, 1)


def relief(D, alpha, decor, sigma, clip=98):
    """depth minus its smooth trend = how far things stand proud, as 0..1.
    Only the piping gets relief (plain buttercream is smooth; there the depth
    is mostly noise), and it fades out towards cut-out edges, where the depth
    falls off a cliff to whatever is behind."""
    m = alpha > 0.5
    rel = ndi.gaussian_filter(D, 1.5) - masked_blur(D, m, sigma)
    rel /= np.percentile(np.abs(rel[m & decor]), clip) + 1e-6
    rel = np.clip(rel, -0.4, 1)
    inside = ndi.gaussian_filter(ndi.binary_erosion(m, iterations=10).astype(np.float32), 5)
    w = ndi.gaussian_filter(decor.astype(np.float32), 3) * inside
    return 0.5 + 0.5 * rel * w


def normals(h, col, px_u, px_v, disp, detail=0.6, wrap=True):
    """tangent-space normal map: shape from the height, grain from the colour"""
    mode = 'wrap' if wrap else 'nearest'
    grain = lum(col) - ndi.gaussian_filter(lum(col), 2, mode=mode)
    H = ndi.gaussian_filter(h, 2.5, mode=mode) * disp * 0.55 + grain * detail * 0.0012   # soft, like buttercream
    dx = ndi.sobel(H, 1, mode=mode) / 8 / px_u
    dy = ndi.sobel(H, 0, mode=mode) / 8 / px_v
    n = np.stack([-dx, dy, np.ones_like(H)], -1)       # rows run down = -v
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def save(name, a, kind):
    a = (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    if kind == 'jpg':
        Image.fromarray(a).save(f'{out}/{name}.jpg', quality=90)
    else:
        Image.fromarray(a).save(f'{out}/{name}.png', optimize=True)


# ---------------------------------------------------------------- side band
FF = FADE / (SECTOR[1] - SECTOR[0])
ts = np.linspace(-FF, 1 + FF, int(W_TILE * (1 + 2 * FF)))
hs = np.linspace(H_HI, H_LO, H_BAND)
TS, HS = np.meshgrid(ts, hs)
rows = np.arange(len(hs))[:, None]
rim_row = np.argmin(np.abs(hs - 1.0))
base_row = np.argmin(np.abs(hs - 0.02))
th = np.radians(SECTOR[0] + TS * (SECTOR[1] - SECTOR[0]))
xs = P['cx'] + P['R'] * np.sin(th)
ys = P['ybot'] + P['b'] * np.cos(th) - HS * (P['ybot'] - P['ytop'])

col = colour(at_x4(x4, E, xs, ys), sample(img, xs, ys, order=3))
bpink = sample(pink.astype(np.float32), xs, ys) > 0.5
bplate = sample(plate.astype(np.float32), xs, ys) > 0.5

soft = ndi.gaussian_filter(bpink.astype(np.float32), 3.0) > 0.45
lab_a, _ = ndi.label(soft & (rows <= rim_row + 6))
near = lab_a[rim_row - 3:rim_row + 6]
crown = np.isin(lab_a, np.unique(near[near > 0]))
topr = np.where(crown.any(0), crown.argmax(0), rim_row).astype(float)
crown &= rows >= (ndi.median_filter(topr, 61, mode='wrap') - 10)[None, :]
crown &= hs[:, None] < 1.34                      # nothing floats above the border
low = ndi.gaussian_filter((bpink & ~bplate).astype(np.float32), 3.0) > 0.45
alpha = np.where(rows < rim_row, crown, np.where(rows > base_row, low, True))
alpha = ndi.binary_fill_holes(alpha | (rows >= rim_row) & (rows <= base_row))
alpha = ndi.binary_opening(alpha, iterations=3)
alpha = ndi.gaussian_filter(alpha.astype(np.float32), 1.5)

col = balance(delight(col, alpha, sigma=60, target=ALBEDO_L), bpink, alpha,
              region=(HS > 0.15) & (HS < 0.95))       # judge hue on the body, not the crown
hgt = relief(at_depth(dep, E, xs, ys), alpha, bpink, sigma=70)


def period(a):
    """one seamless period: the strip's overhang cross-fades into its start"""
    f = a.shape[1] - W_TILE
    ramp = np.linspace(0, 1, f).reshape((1, f) + (1,) * (a.ndim - 2))
    seam = a[:, W_TILE:W_TILE + f] * (1 - ramp) + a[:, :f] * ramp
    return np.concatenate([a[:, f:W_TILE], seam], 1)


col, alpha, hgt = period(col), period(alpha), period(hgt)
alpha = ndi.gaussian_filter((alpha > 0.5).astype(np.float32), 1.0)   # no half-faded ghosts at the seam
side_w = 2 * np.pi / TILES
nrm = normals(hgt, col, side_w / W_TILE, (H_HI - H_LO) * 1.19 / H_BAND, DISP_SIDE)
# displacement gets a smoothed height (sharp steps fold the mesh); detail lives in the normals
save('side', col, 'jpg'); save('side_a', alpha, 'png'); save('side_n', nrm, 'jpg')
save('side_h', ndi.gaussian_filter(hgt, 5, mode='wrap'), 'png')

# ---------------------------------------------------------------- top (clean sheet)
u, v = np.meshgrid(np.linspace(-1, 1, T_TOP), np.linspace(-1, 1, T_TOP))
r = np.hypot(u, v)
xs, ys = C['tcx'] + C['tR'] * u, C['tcy'] + C['tb'] * v
tcol = at_x4(cx4, CE, xs, ys)
g = ndi.gaussian_filter(ndi.gaussian_gradient_magnitude(lum(clean), 1.0), 3) > 0.008
ring = sample(g.astype(np.float32), xs, ys) > 0.5
ta = ndi.binary_fill_holes(ndi.binary_closing(ring & (r < 1.02), iterations=4))
ta = ndi.gaussian_filter(ndi.binary_opening(ta, iterations=4).astype(np.float32), 1.5)
tr, tg, tb = tcol[..., 0], tcol[..., 1], tcol[..., 2]
tpink = ((tr - tg) - (tg - tb) > 0.02) & (r > 0.55)
tcol = balance(delight(tcol, ta, sigma=80, target=ALBEDO_L, keep=0.25), tpink, ta)
th_ = relief(at_depth(cdep, CE, xs, ys), ta, tpink, sigma=90)
tn = normals(th_, tcol, 2 / T_TOP, 2 / T_TOP, DISP_TOP, detail=0.2, wrap=False)
save('top', tcol, 'jpg'); save('top_a', ta, 'png'); save('top_n', tn, 'jpg')
save('top_h', ndi.gaussian_filter(th_, 5), 'png')

# ---------------------------------------------------------------- cherries (sharp, from the 4x)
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
gy, gx = np.mgrid[0:img.shape[0], 0:img.shape[1]]
sprites, placed = [], []
S = E['scale']
for k in range(1, n + 1):
    fy, fx = np.where(bodies == k)
    bx = int(round(fx.mean()))
    ros = (((gx - bx) / 44.0) ** 2 + ((gy - (fy.max() + 2)) / 24.0) ** 2 < 1) & pink
    body = ndi.binary_dilation(bodies == k, iterations=15) & (lab == k)   # stems are 3D
    m = ndi.binary_fill_holes(ndi.binary_closing(body | ros, iterations=2))
    m = ndi.binary_opening(m, iterations=1)
    cl, cn = ndi.label(m)
    if cn > 1:
        m = cl == (1 + np.argmax(ndi.sum(m, cl, range(1, cn + 1))))
    yy, xx = np.where(m)
    by = yy.max() - 4
    x0, x1, y0, y1 = xx.min() - 3, xx.max() + 4, yy.min() - 3, yy.max() + 4
    rgb = x4[(y0 - E['y0']) * S:(y1 - E['y0']) * S, (x0 - E['x0']) * S:(x1 - E['x0']) * S]
    a = np.asarray(Image.fromarray(m[y0:y1, x0:x1].astype(np.float32)).resize(
        (rgb.shape[1], rgb.shape[0]), Image.BILINEAR))
    a = np.clip((ndi.gaussian_filter(a, 1.5) - 0.5) * 3 + 0.5, 0, 1)
    sprites.append(np.concatenate([rgb, a[..., None]], -1))
    placed.append(dict(u=(bx - P['cx']) / P['R'], v=(by + 8 - P['ytop']) / P['b'],
                       w=(x1 - x0) / P['R'], h=(y1 - y0) / P['R'],
                       ax=(bx - x0) / (x1 - x0), ay=(y1 - by) / (y1 - y0),
                       top=(by - fy.min() + 13) / P['R'],
                       tx=(int(np.median(fx[fy < fy.min() + 6])) - bx) / P['R']))
hmax = max(s.shape[0] for s in sprites)
atlas = np.zeros((hmax, sum(s.shape[1] for s in sprites), 4), np.float32)
x = 0
for sp, p in zip(sprites, placed):
    atlas[hmax - sp.shape[0]:, x:x + sp.shape[1]] = sp
    p['uv'] = [x / atlas.shape[1], 0, (x + sp.shape[1]) / atlas.shape[1], sp.shape[0] / hmax]
    x += sp.shape[1]
Image.fromarray((atlas * 255).astype(np.uint8), 'RGBA').save(f'{out}/cherries.png', optimize=True)

# ---------------------------------------------------------------- meta
plate_rgb = np.median(img[plate & (gy > 900)], 0)
meta = dict(H=(P['ybot'] - P['ytop']) / (P['R'] * np.sqrt(1 - (P['b'] / P['R']) ** 2)),
            hLo=H_LO, hHi=H_HI, tiles=TILES, dispSide=DISP_SIDE, dispTop=DISP_TOP,
            plateR=414 / P['R'], plateColor='#%02x%02x%02x' % tuple((plate_rgb * 255).astype(int)),
            elev=float(np.degrees(np.arcsin(P['b'] / P['R']))), cherries=placed)
json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1)
print({k: v for k, v in meta.items() if k != 'cherries'}, len(placed), 'cherries')
