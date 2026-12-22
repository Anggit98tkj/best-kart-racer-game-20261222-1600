// ai.js — rival drivers. Each one aims at a point ahead on the centre line,
// brakes for curvature it can see coming, drifts the hairpins, hunts item
// crates and boost pads, dodges mines it can see, and rubber-bands gently
// so the pack stays a race instead of a parade.

import { sampleAt, SAMPLE_COUNT, TRACK_WIDTH, OIL_SLICKS } from './track.js';

export function makeDriverBrain(slot) {
  return {
    slot,
    lane: (slot % 3 - 1) * 44,
    aggression: 0.45 + (slot % 4) * 0.14,
    itemTimer: 2 + slot,
    driftUntil: 0,
    mistakeTimer: 6 + slot * 2.3,
    mistake: 0,
  };
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function driveRival(kart, brain, world, dt, time) {
  const input = { steer: 0, throttle: 1, brake: 0, drift: false };
  if (kart.finished) { input.throttle = 0.4; }

  // Look ahead further the faster we go; aim offset by a personal lane that
  // drifts slowly so rivals do not queue on one identical line.
  const look = Math.round(14 + kart.speed * 0.055);
  brain.lane += Math.sin(time * 0.23 + kart.aiWobble) * dt * 14;
  brain.lane = Math.max(-TRACK_WIDTH / 2 + 34, Math.min(TRACK_WIDTH / 2 - 34, brain.lane));
  let targetIndex = kart.sample + look;
  let target = sampleAt(targetIndex);

  // Opportunism: swing toward a nearby live crate or boost pad ahead.
  let bestSwing = null;
  for (const crate of world.crates) {
    if (!crate.active) continue;
    const dx = crate.x - kart.x, dy = crate.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 340 && Math.abs(angleDiff(Math.atan2(dy, dx), kart.angle)) < 0.7 && !kart.item) bestSwing = crate;
  }
  for (const pad of world.pads) {
    const dx = pad.x - kart.x, dy = pad.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 300 && Math.abs(angleDiff(Math.atan2(dy, dx), kart.angle)) < 0.55) bestSwing = pad;
  }
  let tx, ty;
  if (bestSwing) { tx = bestSwing.x; ty = bestSwing.y; }
  else {
    const nx = -Math.sin(target.angle), ny = Math.cos(target.angle);
    tx = target.x + nx * brain.lane;
    ty = target.y + ny * brain.lane;
  }

  // Dodge a mine or an oil slick sitting on our line.
  for (const mine of [...world.mines, ...OIL_SLICKS]) {
    const dx = mine.x - kart.x, dy = mine.y - kart.y;
    const d = Math.hypot(dx, dy);
    if (d < 190 && Math.abs(angleDiff(Math.atan2(dy, dx), kart.angle)) < 0.5) {
      tx += -dy / d * 130; ty += dx / d * 130;
    }
  }

  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = angleDiff(want, kart.angle);
  input.steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Brake for the tightest curve in the next stretch, scaled by nerve.
  let worstCurve = 0;
  for (let k = 8; k < 46; k += 6) {
    worstCurve = Math.max(worstCurve, Math.abs(sampleAt(kart.sample + k).curve));
  }
  const cornerSpeed = 620 - worstCurve * 330 * (1.15 - brain.aggression * 0.4);
  if (kart.speed > cornerSpeed && Math.abs(diff) > 0.12) {
    input.throttle = 0;
    input.brake = kart.speed > cornerSpeed + 130 ? 1 : 0.35;
  }

  // Drift the real hairpins, release on the exit for the mini-turbo.
  if (worstCurve > 0.85 && kart.speed > 330 && Math.abs(diff) > 0.3) {
    input.drift = true;
    brain.driftUntil = time + 0.9;
  } else if (time < brain.driftUntil && Math.abs(diff) > 0.18) {
    input.drift = true;
  }

  // Occasional human-ish error: a wide moment, then recovery.
  brain.mistakeTimer -= dt;
  if (brain.mistakeTimer <= 0) {
    brain.mistakeTimer = 9 + Math.random() * 14;
    brain.mistake = Math.random() < 0.5 ? 0.55 : 0;
  }
  if (brain.mistake > 0) {
    brain.mistake -= dt;
    input.steer = Math.max(-1, Math.min(1, input.steer + 0.55));
    input.throttle = 0.55;
  }

  // Gentle rubber banding around the player keeps comebacks alive both ways.
  const player = world.karts[0];
  const gap = kart.progress - player.progress;
  kart.aiSkill = 0.93 + brain.aggression * 0.05 - Math.max(-0.05, Math.min(0.07, gap * 0.55));

  // Spend items with intent: boosts on straights, shields when hunted,
  // mines when someone is close behind, jellies when someone is ahead.
  brain.itemTimer -= dt;
  if (kart.item && brain.itemTimer <= 0) {
    const behind = world.karts.some((k) => k !== kart && kart.progress - k.progress > 0 && kart.progress - k.progress < 0.012);
    const ahead = world.karts.some((k) => k !== kart && k.progress - kart.progress > 0 && k.progress - kart.progress < 0.05);
    let fire = false;
    if (kart.item === 'flame' || kart.item === 'triple') fire = worstCurve < 0.45;
    if (kart.item === 'bubble') fire = world.jellies.some((j) => j.target === kart) || Math.random() < 0.3;
    if (kart.item === 'star') fire = behind || Math.random() < 0.25;
    if (kart.item === 'jelly') fire = ahead;
    if (fire) { world.useItemFor(kart); brain.itemTimer = 2.5 + Math.random() * 3; }
    else brain.itemTimer = 0.6;
  }
  return input;
}

export { SAMPLE_COUNT };
