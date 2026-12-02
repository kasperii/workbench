// Phone orientation → a smoothed camera pointing in the true-north ENU frame.
//
// The camera is kept as a quaternion of the proper rotation whose rows are
// [screen-right, screen-up, backward]; the renderer looks along −backward.
import {
  deviceMatrix, cameraFromDevice, cameraFromAzAlt, rotZ, mul, apply, azAlt, angDiff, clamp,
  quatFromMatrix, matrixFromQuat, slerp, quatAngle, DEG,
} from './mathx.js';

const toQuat = ([right, up, fwd]) => quatFromMatrix([right, up, fwd.map((v) => -v)]);
const fromQuat = (q) => { const [r, u, b] = matrixFromQuat(q); return [r, u, b.map((v) => -v)]; };

export function screenAngle() {
  const a = screen.orientation?.angle ?? window.orientation ?? 0;
  return ((a % 360) + 360) % 360;
}

export class Orientation {
  constructor() {
    this.mode = 'drag'; // 'drag' | 'sensor'
    this.az = 180; this.alt = 35; // drag-mode view
    this.declination = 0; // degrees east
    this.yawOffset = Number(localStorage.getItem('sky.yawOffset')) || 0; // manual alignment
    this.iosOffset = null; // alpha → compass correction on iOS
    this.target = toQuat(cameraFromAzAlt(this.az, this.alt));
    this.q = this.target;
    this.lastEvent = 0;
    this.absolute = false;
    this.accuracy = null; // iOS webkitCompassAccuracy, degrees
    this.onSensorEvent = this.onSensorEvent.bind(this);
    this.listening = null;
  }

  // Must be called from a user gesture (iOS permission prompt).
  async startSensors() {
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) throw new Error('This browser has no motion sensors.');
    if (typeof DOE.requestPermission === 'function') {
      const res = await DOE.requestPermission();
      if (res !== 'granted') throw new Error('Motion access was declined.');
    }
    this.stopSensors();
    // Android Chrome gives true-ish compass alpha on the "absolute" event; iOS gives
    // webkitCompassHeading on the plain one.
    this.listening = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';
    window.addEventListener(this.listening, this.onSensorEvent);
    this.mode = 'sensor';
    this.lastEvent = 0;
    this.iosOffset = null;
    // Report whether events actually arrive.
    return new Promise((resolve, reject) => {
      const t0 = performance.now();
      const check = () => {
        if (this.lastEvent) resolve();
        else if (performance.now() - t0 > 2000) { this.stopSensors(); reject(new Error('No motion data from this device.')); }
        else setTimeout(check, 100);
      };
      check();
    });
  }

  stopSensors() {
    if (this.listening) window.removeEventListener(this.listening, this.onSensorEvent);
    this.listening = null;
    if (this.mode === 'sensor') {
      // Continue in drag mode from wherever the phone was pointing.
      const [, , fwd] = fromQuat(this.q);
      [this.az, this.alt] = azAlt(fwd);
      this.alt = clamp(this.alt, -89, 89);
      this.mode = 'drag';
      this.target = toQuat(cameraFromAzAlt(this.az, this.alt));
    }
  }

  onSensorEvent(e) {
    if (e.alpha == null || e.beta == null || e.gamma == null) return;
    this.lastEvent = performance.now();
    let alpha = e.alpha;
    if (typeof e.webkitCompassHeading === 'number' && e.webkitCompassHeading >= 0) {
      alpha = this.iosAlpha(e);
      this.absolute = true;
    } else {
      this.absolute = e.absolute === true || e.type === 'deviceorientationabsolute';
    }
    if (typeof e.webkitCompassAccuracy === 'number') this.accuracy = e.webkitCompassAccuracy;
    // Magnetic → true north, then the user's manual alignment.
    const R = mul(rotZ(-(this.declination + this.yawOffset)), deviceMatrix(alpha, e.beta, e.gamma));
    this.target = toQuat(cameraFromDevice(R, screenAngle()));
  }

  // iOS reports alpha against an arbitrary reference and the compass heading separately.
  // Learn the offset between them, slowly, from whichever device axis is most horizontal:
  // the top edge when the phone lies flat, the back camera when it is held upright.
  iosAlpha(e) {
    const R = deviceMatrix(e.alpha, e.beta, e.gamma);
    const top = apply(R, [0, 1, 0]), back = apply(R, [0, 0, -1]);
    const topH = Math.hypot(top[0], top[1]), backH = Math.hypot(back[0], back[1]);
    const axis = topH >= backH ? top : back;
    const azRef = Math.atan2(axis[0], axis[1]) / DEG; // azimuth in the arbitrary frame
    // Rotating the frame by +x turns azimuths by −x: find x so that azRef − x = compass.
    const want = angDiff(azRef, e.webkitCompassHeading);
    if (this.iosOffset == null) this.iosOffset = want;
    else if (Math.max(topH, backH) > 0.6) this.iosOffset += 0.02 * angDiff(want, this.iosOffset);
    return e.alpha + this.iosOffset;
  }

  // Drag-mode panning, and yaw alignment in sensor mode. dx, dy in degrees of sky.
  pan(dxDeg, dyDeg) {
    if (this.mode === 'drag') {
      this.az = (this.az - dxDeg + 360) % 360;
      this.alt = clamp(this.alt + dyDeg, -89, 89);
      this.target = toQuat(cameraFromAzAlt(this.az, this.alt));
      this.q = this.target;
    } else {
      this.yawOffset = angDiff(this.yawOffset - dxDeg, 0);
      localStorage.setItem('sky.yawOffset', String(this.yawOffset));
    }
  }

  resetAlignment() {
    this.yawOffset = 0;
    localStorage.removeItem('sky.yawOffset');
  }

  lookAt(az, alt) {
    this.az = az; this.alt = clamp(alt, -89, 89);
    if (this.mode === 'drag') { this.target = toQuat(cameraFromAzAlt(this.az, this.alt)); this.q = this.target; }
  }

  // Advance smoothing one frame; returns camera rows [right, up, forward] in ENU.
  // Heavier smoothing when the phone is nearly still, lighter when it moves fast.
  step() {
    const ang = quatAngle(this.q, this.target) / DEG;
    const k = this.mode === 'drag' ? 1 : clamp(0.15 + ang / 8, 0.15, 0.85);
    this.q = slerp(this.q, this.target, k);
    this.moving = ang;
    return fromQuat(this.q);
  }
}
