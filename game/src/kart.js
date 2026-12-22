// kart.js — kart bodies and driving feel: arcade physics with a velocity
// vector, grip that lets the tail slide when drifting, mini-turbo charge,
// off-track drag, spins that happen exactly once, and boost flames.

import { TRACK_WIDTH, nearestSample, distanceToShortcut, SHORTCUT, OIL_SLICKS, CORAL_ROCKS } from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#ffcf3f', trim: '#e33e5a', skin: '#8a5a3b', suit: '#1466c3', hair: '#20242e' },
  { name: 'MIRA', body: '#ff5d8f', trim: '#ffffff', skin: '#f2c29b', suit: '#7b2ff7', hair: '#5a2d0c' },
  { name: 'KOBO', body: '#22c3aa', trim: '#083b4c', skin: '#6b4226', suit: '#ff8c42', hair: '#101010' },
  { name: 'SABLE', body: '#4f7cff', trim: '#ffd166', skin: '#f7d7b5', suit: '#0e7c61', hair: '#e8e8e8' },
  { name: 'PIP', body: '#9be15d', trim: '#1d5c2e', skin: '#c68642', suit: '#d7263d', hair: '#2d1a12' },
  { name: 'ORCA', body: '#2b2d42', trim: '#8ecae6', skin: '#f2c29b', suit: '#edf2f4', hair: '#000000' },
  { name: 'TANGO', body: '#ff7b00', trim: '#5f0f40', skin: '#8a5a3b', suit: '#118ab2', hair: '#3a0ca3' },
  { name: 'LUNA', body: '#c77dff', trim: '#10002b', skin: '#ffe5d9', suit: '#ff5d8f', hair: '#240046' },
];

export function makeKart(slot, isPlayer) {
  const r = RACERS[slot];
  return {
    slot, isPlayer, name: r.name, colours: r,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, steerVis: 0,
    sample: 0, progress: 0, lap: 1, lapStart: 0, lapTimes: [],
    finished: false, finishTime: 0, place: slot + 1,
    drift: 0, driftDir: 0, driftCharge: 0, boost: 0, boostKind: '',
    spin: 0, shield: 0, item: null, itemCooldown: 0,
    offTrack: false, onShortcut: false, speed: 0, wheelSpin: 0,
    aiSkill: 0.9 + slot * 0.012, aiLane: 0, aiWobble: slot * 1.7,
    bumpCooldown: 0, oilCooldown: 0,
  };
}

export function placeKartOnGrid(kart, spot) {
  kart.x = spot.x; kart.y = spot.y; kart.angle = spot.angle;
  kart.vx = 0; kart.vy = 0; kart.sample = spot.index;
  kart.progress = -((spot.gridPos ?? kart.slot) * 0.0018 + 0.002);
  kart.lap = 1; kart.lapTimes = []; kart.finished = false;
  kart.drift = 0; kart.boost = 0; kart.spin = 0; kart.shield = 0; kart.item = null;
}

const TOP_SPEED = 560;
const BOOST_SPEED = 790;

export function driveKart(kart, input, dt, raceTime, events) {
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  const fwdSpeed = kart.vx * fx + kart.vy * fy;
  const latX = kart.vx - fx * fwdSpeed, latY = kart.vy - fy * fwdSpeed;

  // Where are we relative to the tarmac?
  const near = nearestSample(kart.x, kart.y, kart.sample);
  kart.sample = near.index;
  kart.offTrack = near.dist > TRACK_WIDTH / 2 - 6;
  kart.onShortcut = kart.offTrack && distanceToShortcut(kart.x, kart.y) < SHORTCUT.width / 2;
  const surface = kart.onShortcut ? 0.82 : kart.offTrack ? 0.46 : 1;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11 * (kart.spinDir || 1);
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
  } else {
    const drifting = input.drift && Math.abs(fwdSpeed) > 210 && input.steer !== 0;
    if (drifting && kart.drift === 0) { kart.drift = 1; kart.driftDir = input.steer; kart.driftCharge = 0; }
    if (!input.drift && kart.drift > 0) {
      // Releasing a held drift fires the mini-turbo it charged.
      if (kart.driftCharge > 0.55) { kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.45); kart.boostKind = 'drift'; events.push({ type: 'miniturbo', kart }); }
      kart.drift = 0; kart.driftCharge = 0;
    }
    if (kart.drift > 0) {
      if (input.steer !== 0) kart.driftDir = input.steer;
      kart.driftCharge = Math.min(1.4, kart.driftCharge + dt);
    }
    const steerRate = kart.drift > 0 ? 3.15 : 2.35;
    const speedFactor = Math.min(1, Math.abs(fwdSpeed) / 190) * (fwdSpeed < 0 ? -1 : 1);
    kart.angle += input.steer * steerRate * speedFactor * dt * (kart.drift > 0 ? 1 : (1 - Math.min(0.35, Math.abs(fwdSpeed) / 2400)));
    kart.steerVis += ((input.steer * 0.5) - kart.steerVis) * Math.min(1, dt * 10);

    const boosting = kart.boost > 0;
    if (boosting) kart.boost -= dt;
    const top = (boosting ? BOOST_SPEED : TOP_SPEED) * surface * (kart.isPlayer ? 1 : kart.aiSkill);
    if (input.throttle > 0) {
      const accel = (boosting ? 620 : 430) * surface;
      if (fwdSpeed < top) { kart.vx += fx * accel * dt; kart.vy += fy * accel * dt; }
    }
    if (input.brake > 0) {
      if (fwdSpeed > 30) { kart.vx -= fx * 620 * dt; kart.vy -= fy * 620 * dt; }
      else if (fwdSpeed > -170) { kart.vx -= fx * 300 * dt; kart.vy -= fy * 300 * dt; }
    }
    // Grip: kill lateral velocity fast on tarmac, slowly while drifting,
    // so a drift is a held slide you steer out of, not a spin. Recompute
    // the forward/lateral split after steering and throttle have acted.
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    const nFwd = kart.vx * nfx + kart.vy * nfy;
    const nLatX = kart.vx - nfx * nFwd, nLatY = kart.vy - nfy * nFwd;
    const grip = kart.drift > 0 ? 2.1 : 9.5;
    const keep = Math.exp(-grip * dt);
    kart.vx = nfx * nFwd + nLatX * keep;
    kart.vy = nfy * nFwd + nLatY * keep;
    // Rolling drag, stronger off track and in the shallows.
    const drag = kart.offTrack && !kart.onShortcut ? 1.15 : 0.22;
    const dk = Math.exp(-drag * dt);
    kart.vx *= dk; kart.vy *= dk;
    if (input.throttle === 0 && input.brake === 0) { kart.vx *= Math.exp(-0.7 * dt); kart.vy *= Math.exp(-0.7 * dt); }
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.speed = Math.hypot(kart.vx, kart.vy);
  kart.wheelSpin += kart.speed * dt * 0.06;
  if (kart.shield > 0) kart.shield -= dt;
  if (kart.itemCooldown > 0) kart.itemCooldown -= dt;
  if (kart.bumpCooldown > 0) kart.bumpCooldown -= dt;
  if (kart.oilCooldown > 0) kart.oilCooldown -= dt;

  // Coral rocks: a solid thump, bounce away, lose most speed.
  for (const rock of CORAL_ROCKS) {
    const dx = kart.x - rock.x, dy = kart.y - rock.y;
    const d = Math.hypot(dx, dy);
    if (d < rock.r + 20 && d > 0.01) {
      kart.x = rock.x + dx / d * (rock.r + 20);
      kart.y = rock.y + dy / d * (rock.r + 20);
      kart.vx = dx / d * 160; kart.vy = dy / d * 160;
      if (kart.bumpCooldown <= 0) { events.push({ type: 'rock', kart }); kart.bumpCooldown = 0.6; }
    }
  }
  // Oil slicks spin you exactly once, unless a bubble shield eats it.
  if (kart.oilCooldown <= 0 && kart.spin <= 0 && kart.speed > 150) {
    for (const oil of OIL_SLICKS) {
      if (Math.hypot(kart.x - oil.x, kart.y - oil.y) < oil.r) {
        hitKart(kart, events, 'oil');
        kart.oilCooldown = 2.2;
        break;
      }
    }
  }
  return near;
}

// A hit spins the kart once; a shield pops instead and saves you.
export function hitKart(kart, events, cause) {
  if (kart.shield > 0) {
    kart.shield = 0;
    events.push({ type: 'shieldpop', kart, cause });
    return false;
  }
  if (kart.spin > 0) return false;
  kart.spin = 0.95;
  kart.spinDir = kart.slot % 2 ? 1 : -1;
  kart.drift = 0; kart.driftCharge = 0; kart.boost = 0;
  events.push({ type: 'spin', kart, cause });
  return true;
}

// Kart-to-kart contact: soft push apart, faster kart keeps its line.
export function collideKarts(a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 44 && d > 0.01) {
    const push = (44 - d) / 2;
    const nx = dx / d, ny = dy / d;
    a.x -= nx * push; a.y -= ny * push;
    b.x += nx * push; b.y += ny * push;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel > 0) {
      a.vx -= nx * rel * 0.55; a.vy -= ny * rel * 0.55;
      b.vx += nx * rel * 0.55; b.vy += ny * rel * 0.55;
      if (a.bumpCooldown <= 0 && rel > 90) { events.push({ type: 'bump', kart: a }); a.bumpCooldown = 0.5; }
    }
  }
}
