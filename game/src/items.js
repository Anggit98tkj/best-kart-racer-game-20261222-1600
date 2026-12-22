// items.js — the comeback economy: glowing item crates on the racing line,
// what they hand out (weighted by race position), and the things racers
// drop, fire and hide behind. Items read before they hit: every projectile
// is big, bright and announced by a warning marker.

import { ITEM_ROWS, pointAtProgress } from './track.js';
import { hitKart } from './kart.js';

export const ITEM_INFO = {
  flame: { label: 'FLAME BOOST', icon: 'flame', colour: '#ff7b00' },
  triple: { label: 'TRIPLE FLAME', icon: 'triple', colour: '#ff3d00' },
  bubble: { label: 'BUBBLE SHIELD', icon: 'bubble', colour: '#4cc9f0' },
  jelly: { label: 'HOMING JELLY', icon: 'jelly', colour: '#f72585' },
  star: { label: 'STARFISH MINE', icon: 'star', colour: '#ffd166' },
};

export function buildItemCrates() {
  const crates = [];
  for (const frac of ITEM_ROWS) {
    for (const lateral of [-58, 0, 58]) {
      const p = pointAtProgress(frac, lateral);
      crates.push({ x: p.x, y: p.y, active: true, respawn: 0, bob: frac * 40 + lateral });
    }
  }
  return crates;
}

// Trailing racers draw stronger items: that is how comebacks happen.
export function rollItem(place, fieldSize, rnd) {
  const back = (place - 1) / Math.max(1, fieldSize - 1);
  const table = [
    ['flame', 34 - back * 10],
    ['bubble', 20 - back * 6],
    ['star', 18 - back * 8],
    ['jelly', 10 + back * 22],
    ['triple', 4 + back * 26],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let pick = rnd() * total;
  for (const [name, w] of table) { pick -= w; if (pick <= 0) return name; }
  return 'flame';
}

export function updateCrates(crates, karts, dt, rnd, events) {
  for (const crate of crates) {
    if (!crate.active) {
      crate.respawn -= dt;
      if (crate.respawn <= 0) crate.active = true;
      continue;
    }
    for (const kart of karts) {
      if (kart.finished || kart.item || kart.itemCooldown > 0) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 42) {
        crate.active = false;
        crate.respawn = 5;
        kart.item = rollItem(kart.place, karts.length, rnd);
        kart.itemCooldown = 0.4;
        events.push({ type: 'pickup', kart, item: kart.item });
        break;
      }
    }
  }
}

// Using an item: boosts and shields apply at once, mines drop behind,
// the jellyfish hunts the kart directly ahead of you.
export function useItem(kart, world, events) {
  if (!kart.item || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'flame') { kart.boost = Math.max(kart.boost, 1.5); kart.boostKind = 'flame'; }
  if (item === 'triple') { kart.boost = Math.max(kart.boost, 3.4); kart.boostKind = 'triple'; }
  if (item === 'bubble') { kart.shield = 9; }
  if (item === 'star') {
    world.mines.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      owner: kart, arm: 0.8, spin: 0,
    });
  }
  if (item === 'jelly') {
    const ahead = world.karts
      .filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    world.jellies.push({
      x: kart.x + Math.cos(kart.angle) * 50,
      y: kart.y + Math.sin(kart.angle) * 50,
      vx: Math.cos(kart.angle) * 520, vy: Math.sin(kart.angle) * 520,
      target: ahead || null, owner: kart, life: 7, wobble: 0,
    });
    if (ahead && ahead.isPlayer) events.push({ type: 'jellywarning', kart: ahead });
  }
  events.push({ type: 'useitem', kart, item });
}

export function updateProjectiles(world, dt, events) {
  for (const mine of world.mines) {
    mine.spin += dt * 2;
    if (mine.arm > 0) { mine.arm -= dt; continue; }
    for (const kart of world.karts) {
      if (kart.finished) continue;
      if (Math.hypot(kart.x - mine.x, kart.y - mine.y) < 40) {
        mine.dead = true;
        hitKart(kart, events, 'starfish mine');
        events.push({ type: 'mineblast', x: mine.x, y: mine.y });
        break;
      }
    }
  }
  world.mines = world.mines.filter((m) => !m.dead);

  for (const jelly of world.jellies) {
    jelly.life -= dt;
    jelly.wobble += dt * 9;
    const t = jelly.target;
    if (t && !t.finished) {
      const want = Math.atan2(t.y - jelly.y, t.x - jelly.x);
      const have = Math.atan2(jelly.vy, jelly.vx);
      let d = want - have;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      const turn = Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
      const speed = Math.min(760, Math.hypot(jelly.vx, jelly.vy) + 420 * dt);
      jelly.vx = Math.cos(have + turn) * speed;
      jelly.vy = Math.sin(have + turn) * speed;
      if (Math.hypot(t.x - jelly.x, t.y - jelly.y) < 42) {
        jelly.dead = true;
        hitKart(t, events, 'jellyfish');
        events.push({ type: 'jellyhit', x: jelly.x, y: jelly.y });
      }
    }
    jelly.x += jelly.vx * dt;
    jelly.y += jelly.vy * dt;
    if (jelly.life <= 0) jelly.dead = true;
  }
  world.jellies = world.jellies.filter((j) => !j.dead);
}
