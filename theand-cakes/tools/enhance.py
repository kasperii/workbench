"""Upscale and depth-estimate the cake region of a photo, for unwrap.py.

usage: python3 enhance.py photo.jpg x0 y0 x1 y1 esrgan.onnx depth.onnx out_prefix

  esrgan.onnx  Real-ESRGAN General x4v3 (Qualcomm AI Hub ONNX export, 128px tiles)
  depth.onnx   Depth Anything V2 (onnx-community export)

Writes <out_prefix>_x4.png (the crop, 4x) and <out_prefix>_depth.npy (relative
inverse depth over the same crop, at crop resolution) plus a .json with the crop.
Needs onnxruntime, numpy, pillow, scipy.
"""
import json, sys
import numpy as np
import onnxruntime as ort
from PIL import Image

src, x0, y0, x1, y1, esr_path, depth_path, out = sys.argv[1], *map(int, sys.argv[2:6]), *sys.argv[6:9]
img = Image.open(src).convert('RGB').crop((x0, y0, x1, y1))
a = np.asarray(img).astype(np.float32) / 255
h, w, _ = a.shape

# ---- Real-ESRGAN, overlapping 128px tiles with feathered blending
sess = ort.InferenceSession(esr_path)
T, O, S = 128, 24, 4
step = T - O
pad = np.pad(a, ((0, (-(h - T)) % step + O), (0, (-(w - T)) % step + O), (0, 0)), mode='reflect')
H, W = pad.shape[:2]
acc = np.zeros((H * S, W * S, 3), np.float32)
wsum = np.zeros((H * S, W * S, 1), np.float32)
ramp = np.minimum(np.arange(T * S) + 1, np.arange(T * S)[::-1] + 1).astype(np.float32)
feather = np.minimum(np.minimum.outer(ramp, ramp), O * S / 2)[..., None]
ys, xs = range(0, H - T + 1, step), range(0, W - T + 1, step)
for i, ty in enumerate(ys):
    batch = np.stack([pad[ty:ty + T, tx:tx + T].transpose(2, 0, 1) for tx in xs])
    for j, tx in enumerate(xs):
        up = sess.run(None, {'image': batch[j:j + 1]})[0][0].transpose(1, 2, 0)
        acc[ty * S:(ty + T) * S, tx * S:(tx + T) * S] += up * feather
        wsum[ty * S:(ty + T) * S, tx * S:(tx + T) * S] += feather
    print(f'esrgan row {i + 1}/{len(ys)}', flush=True)
up = np.clip(acc / np.maximum(wsum, 1e-6), 0, 1)[:h * S, :w * S]
Image.fromarray((up * 255 + 0.5).astype(np.uint8)).save(f'{out}_x4.png')

# ---- Depth Anything V2 (relative inverse depth: bigger = nearer)
sess = ort.InferenceSession(depth_path)
N = 14 * 50
inp = np.asarray(img.resize((N, N), Image.BICUBIC)).astype(np.float32) / 255
inp = (inp - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
d = sess.run(None, {'pixel_values': inp.transpose(2, 0, 1)[None].astype(np.float32)})[0][0]
d = np.asarray(Image.fromarray(d.astype(np.float32)).resize((w, h), Image.BICUBIC))
np.save(f'{out}_depth.npy', d)
json.dump(dict(x0=x0, y0=y0, x1=x1, y1=y1, scale=S), open(f'{out}.json', 'w'))
print('depth range', float(d.min()), float(d.max()))
