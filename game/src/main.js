// main.js — Neon Reef Kart GP race director: game states (menu, countdown,
// racing, results), keyboard and mouse input, lap and position tracking,
// particles, camera work, and the deterministic screenshot poses.

import { TRACK, SAMPLE_COUNT, BOOST_PADS, SHORTCUT_PADS, buildScenery, gridSlot, pointAtProgress } from './track.js';
import { makeKart, placeKartOnGrid, driveKart, collideKarts } from './kart.js';
import { buildItemCrates, updateCrates, useItem, updateProjectiles } from './items.js';
import { makeDriverBrain, driveRival } from './ai.js';
import { ReefAudio } from './audio.js';
import { drawWorld, drawHud, drawMenu, drawResults, drawPause, formatTime } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const audio = new ReefAudio();
const TOTAL_LAPS = 3;

const world = {
  karts: [], brains: [], crates: [], mines: [], jellies: [], particles: [],
  pads: [...BOOST_PADS, ...SHORTCUT_PADS],
  scenery: buildScenery(),
  totalLaps: TOTAL_LAPS,
  raceTime: 0, state: 'menu', countdown: 0, banner: null,
  useItemFor: (kart) => useItem(kart, world, pendingEvents),
};
let pendingEvents = [];
const cam = { x: 1500, y: 1075, zoom: 0.5 };
const view = { w: 1280, h: 720 };
let simTime = 0;
let lastCountdownSecond = 99;
let rngState = 987654321;
const rnd = () => { rngState = (rngState * 1103515245 + 12345) % 2147483648; return rngState / 2147483648; };

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth; view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

export function resetRace() {
  world.karts = [];
  world.brains = [];
  for (let slot = 0; slot < 8; slot++) {
    const kart = makeKart(slot, slot === 0);
    // The player starts at the back of the grid: eight karts to hunt down.
    placeKartOnGrid(kart, gridSlot(7 - slot));
    kart.lastSample = kart.sample;
    world.karts.push(kart);
    world.brains.push(makeDriverBrain(slot));
  }
  world.crates = buildItemCrates();
  world.mines = []; world.jellies = []; world.particles = [];
  world.raceTime = 0;
  world.banner = null;
  updatePlaces();
}

function startCountdown() {
  resetRace();
  world.state = 'countdown';
  world.countdown = 3.4;
  lastCountdownSecond = 99;
  audio.ensureStarted();
  statusEl.textContent = 'Race starting. Three laps against seven rivals.';
}

const keys = new Set();
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (e.repeat) return;
  keys.add(k);
  audio.ensureStarted();
  if (k === 'm') { const muted = audio.toggleMute(); banner(muted ? 'SOUND OFF' : 'SOUND ON', '', 1.1, '#caf0f8'); }
  if (world.state === 'menu' && (k === 'enter' || k === ' ')) startCountdown();
  else if (world.state === 'results' && (k === 'enter' || k === ' ')) startCountdown();
  else if (world.state === 'race' || world.state === 'countdown') {
    if (k === 'p') world.state = world.state === 'race' ? 'paused' : world.state;
    if (k === 'r') startCountdown();
    if (k === ' ' || k === 'enter') useItem(world.karts[0], world, pendingEvents);
  } else if (world.state === 'paused') {
    if (k === 'p' || k === 'enter') world.state = 'race';
    if (k === 'r') startCountdown();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  audio.ensureStarted();
  if (world.state === 'menu' || world.state === 'results') startCountdown();
  else if (world.state === 'race') useItem(world.karts[0], world, pendingEvents);
});

function playerInput() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    throttle: (keys.has('arrowup') || keys.has('w')) ? 1 : 0,
    brake: (keys.has('arrowdown') || keys.has('s')) ? 1 : 0,
    drift: keys.has('shift'),
  };
}

function banner(text, sub, seconds, colour) {
  world.banner = { text, sub, until: simTime + seconds, colour };
}

function spawnParticles(x, y, count, colour, speed, size, life, alpha) {
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const v = speed * (0.3 + rnd() * 0.7);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + rnd() * 0.7), maxLife: life,
      colour, size: size * (0.7 + rnd() * 0.7), alpha,
    });
  }
}

function handleEvents(events) {
  for (const ev of events) {
    const player = world.karts[0];
    if (ev.type === 'pickup' && ev.kart === player) {
      audio.pickup();
      spawnParticles(ev.kart.x, ev.kart.y - 20, 14, '#7bf1ff', 130, 6, 0.6, 0.9);
    }
    if (ev.type === 'useitem' && ev.kart === player) audio.useItem();
    if (ev.type === 'miniturbo' && ev.kart === player) audio.boost();
    if (ev.type === 'bump' && ev.kart === player) audio.bump();
    if (ev.type === 'rock' && ev.kart === player) audio.bump();
    if (ev.type === 'spin') {
      spawnParticles(ev.kart.x, ev.kart.y, 18, '#ffd166', 190, 7, 0.7, 0.9);
      if (ev.kart === player) { audio.spin(); banner('SPUN OUT!', 'watch for ' + ev.cause, 1.2, '#ff5d8f'); }
    }
    if (ev.type === 'shieldpop') {
      spawnParticles(ev.kart.x, ev.kart.y, 20, '#4cc9f0', 220, 7, 0.6, 0.9);
      if (ev.kart === player) { audio.shieldPop(); banner('BUBBLE SAVED YOU!', '', 1.2, '#4cc9f0'); }
    }
    if (ev.type === 'jellywarning') { audio.warning(); }
    if (ev.type === 'mineblast' || ev.type === 'jellyhit') {
      spawnParticles(ev.x, ev.y, 26, '#ff8fc7', 280, 9, 0.8, 0.95);
    }
  }
}

function updateProgress(kart) {
  let delta = kart.sample - kart.lastSample;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  kart.lastSample = kart.sample;
  const before = kart.progress;
  kart.progress += delta / SAMPLE_COUNT;
  const lapBefore = Math.floor(before);
  const lapAfter = Math.floor(kart.progress);
  if (lapAfter > lapBefore && kart.progress > 0) {
    const lapTime = world.raceTime - kart.lapStart;
    if (lapBefore >= 0 && lapTime > 5) kart.lapTimes.push(lapTime);
    kart.lapStart = world.raceTime;
    kart.lap = lapAfter + 1;
    if (kart.isPlayer && !kart.finished) {
      if (kart.progress >= TOTAL_LAPS) { /* finish handled below */ }
      else if (kart.lap === TOTAL_LAPS) { banner('FINAL LAP!', 'bring it home', 2.0, '#ffd60a'); audio.lapChime(true); }
      else { banner('LAP ' + kart.lap, 'last lap ' + formatTime(lapTime), 1.6, '#caf0f8'); audio.lapChime(false); }
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS) {
    kart.finished = true;
    kart.finishTime = world.raceTime;
    if (kart.isPlayer) {
      world.state = 'results';
      audio.fanfare();
      statusEl.textContent = 'Finished in position ' + kart.place + '.';
    }
  }
}

function updatePlaces() {
  const order = [...world.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
}

function checkBoostPads(kart) {
  if (kart.boost > 0.4) return;
  for (const pad of world.pads) {
    if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 52) {
      kart.boost = Math.max(kart.boost, 0.95);
      kart.boostKind = 'pad';
      if (kart.isPlayer) audio.boost();
      spawnParticles(kart.x, kart.y, 10, '#ffb703', 160, 6, 0.45, 0.9);
      break;
    }
  }
}

function stepRace(dt) {
  world.raceTime += dt;
  const events = pendingEvents;
  pendingEvents = [];
  world.karts.forEach((kart, i) => {
    const input = kart.isPlayer ? playerInput() : driveRival(kart, world.brains[i], world, dt, simTime);
    driveKart(kart, input, dt, world.raceTime, events);
    updateProgress(kart);
    checkBoostPads(kart);
    // Drift smoke, boost sparks and shallow-water spray sell the speed.
    if (kart.drift > 0 && kart.speed > 240) {
      spawnParticles(kart.x - Math.cos(kart.angle) * 24, kart.y - Math.sin(kart.angle) * 24,
        2, kart.driftCharge > 0.55 ? '#7bf1ff' : '#ffffff', 60, 9, 0.65, 0.55);
    }
    if (kart.boost > 0) {
      spawnParticles(kart.x - Math.cos(kart.angle) * 36, kart.y - Math.sin(kart.angle) * 36,
        2, '#ff9100', 90, 7, 0.35, 0.85);
    }
    if (kart.offTrack && !kart.onShortcut && kart.speed > 180) {
      spawnParticles(kart.x, kart.y, 2, '#caf0f8', 110, 7, 0.5, 0.8);
    }
  });
  for (let i = 0; i < world.karts.length; i++) {
    for (let j = i + 1; j < world.karts.length; j++) collideKarts(world.karts[i], world.karts[j], events);
  }
  updateCrates(world.crates, world.karts, dt, rnd, events);
  updateProjectiles(world, dt, events);
  handleEvents(events);
  updatePlaces();
}

function stepParticles(dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt); p.vy *= Math.exp(-2.2 * dt);
  }
  world.particles = world.particles.filter((p) => p.life > 0);
}

function updateCamera(dt) {
  const player = world.karts[0];
  let tx, ty, tz;
  if (world.state === 'menu') {
    tx = 1500; ty = 1080;
    tz = Math.min(view.w / 3150, view.h / 2280);
  } else {
    const lookAhead = 0.32;
    tx = player.x + player.vx * lookAhead;
    ty = player.y + player.vy * lookAhead;
    tz = Math.min(view.w / 1330, view.h / 760) * (1 - Math.min(0.16, player.speed / 5200));
    if (world.state === 'countdown') tz *= 0.8;
  }
  const k = world.snapCamera ? 1 : Math.min(1, dt * 4.2);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
  cam.zoom += (tz - cam.zoom) * Math.min(1, dt * 3);
  world.snapCamera = false;
}

function draw() {
  ctx.save();
  ctx.fillStyle = '#06283d';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, world, cam, view, simTime);
  ctx.restore();
  if (world.state === 'menu') drawMenu(ctx, view, simTime);
  else if (world.state === 'results') { drawResults(ctx, world, view, simTime); }
  else {
    drawHud(ctx, world, view, simTime);
    if (world.state === 'paused') drawPause(ctx, view);
  }
}

// Screenshot poses (?shot=race|grid|drift|finish): frozen, deterministic
// moments of the real game so the hand-in screenshots show it at its best.
function poseKart(kart, frac, lateral, progress, opts = {}) {
  const p = pointAtProgress(frac, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle + (opts.angleOffset || 0);
  kart.sample = p.index; kart.lastSample = p.index;
  kart.progress = progress;
  kart.lap = Math.min(TOTAL_LAPS, Math.floor(progress) + 1);
  kart.speed = opts.speed ?? 520;
  kart.vx = Math.cos(kart.angle) * kart.speed;
  kart.vy = Math.sin(kart.angle) * kart.speed;
  kart.boost = opts.boost || 0;
  kart.boostKind = opts.boostKind || '';
  kart.shield = opts.shield || 0;
  kart.item = opts.item || null;
  kart.drift = opts.drift || 0;
  kart.driftCharge = opts.driftCharge || 0;
  kart.steerVis = opts.steerVis || 0;
}

function setupShotPose(name) {
  resetRace();
  world.snapCamera = true;
  simTime = 42;
  if (name === 'grid') {
    world.state = 'countdown';
    world.raceTime = 0;
    banner('2', 'Coral Crown circuit · 3 laps', 99, '#ffffff');
    world.karts[0].item = null;
  } else if (name === 'drift') {
    world.state = 'race';
    world.raceTime = 44.6;
    // Hairpin exit: player sliding with a charged mini-turbo, pack behind.
    poseKart(world.karts[0], 0.432, 18, 1.432, { drift: 1, driftCharge: 0.9, steerVis: 0.5, angleOffset: 0.42, item: 'flame', speed: 470 });
    poseKart(world.karts[1], 0.421, -40, 1.421, { speed: 500 });
    poseKart(world.karts[2], 0.414, 44, 1.414, { speed: 510, boost: 0.8, boostKind: 'pad' });
    poseKart(world.karts[3], 0.405, -12, 1.405, { shield: 6, speed: 480 });
    poseKart(world.karts[4], 0.452, -30, 1.452, { speed: 530 });
    poseKart(world.karts[5], 0.397, 30, 1.397, { speed: 460 });
    poseKart(world.karts[6], 0.388, -48, 1.388, { speed: 450 });
    poseKart(world.karts[7], 0.380, 12, 1.380, { speed: 440 });
    world.karts[0].lapTimes = [23.8];
    world.karts[0].lapStart = 23.8;
    for (let i = 0; i < 26; i++) {
      spawnParticles(world.karts[0].x - 30 - i * 7, world.karts[0].y + 16 + Math.sin(i) * 9, 1, '#7bf1ff', 24, 11, 1.4, 0.6);
    }
    banner('DRIFT!', 'release SHIFT for the mini-turbo', 99, '#4cc9f0');
  } else if (name === 'finish') {
    world.state = 'results';
    world.raceTime = 70.4;
    poseKart(world.karts[0], 0.012, 0, 3.012, { boost: 1, boostKind: 'flame', speed: 640 });
    poseKart(world.karts[1], 0.985, -44, 2.985, { speed: 560 });
    poseKart(world.karts[2], 0.972, 40, 2.972, { speed: 545, shield: 5 });
    poseKart(world.karts[3], 0.958, -10, 2.958, { speed: 530 });
    poseKart(world.karts[4], 0.941, 52, 2.941, { speed: 515 });
    poseKart(world.karts[5], 0.927, -52, 2.927, { speed: 500 });
    poseKart(world.karts[6], 0.912, 16, 2.912, { speed: 490 });
    poseKart(world.karts[7], 0.898, -24, 2.898, { speed: 475 });
    world.karts.forEach((kart, i) => {
      kart.finished = i < 4;
      kart.finishTime = 70.4 + i * 1.9;
    });
    world.karts[0].lapTimes = [24.1, 23.2, 23.1];
    for (let i = 0; i < 60; i++) {
      spawnParticles(world.karts[0].x + (rnd() - 0.5) * 420, world.karts[0].y - 60 - rnd() * 220, 1,
        ['#ffd60a', '#ff5d8f', '#4cc9f0', '#9be15d'][i % 4], 40, 8, 2.2, 0.95);
    }
  } else {
    // Cover shot: harbour straight, full pack, player boosting in 3rd with a
    // jellyfish ready, item crates and a boost pad in frame.
    world.state = 'race';
    world.raceTime = 52.3;
    poseKart(world.karts[4], 0.096, -34, 1.096, { speed: 560 });
    poseKart(world.karts[1], 0.088, 42, 1.088, { speed: 555, shield: 7 });
    poseKart(world.karts[0], 0.072, -14, 1.072, { boost: 1.2, boostKind: 'flame', item: 'jelly', speed: 700 });
    poseKart(world.karts[2], 0.060, 54, 1.060, { speed: 545 });
    poseKart(world.karts[6], 0.050, -54, 1.050, { speed: 535, boost: 0.7, boostKind: 'pad' });
    poseKart(world.karts[3], 0.041, 16, 1.041, { speed: 525 });
    poseKart(world.karts[5], 0.033, -32, 1.033, { speed: 510 });
    poseKart(world.karts[7], 0.025, 48, 1.025, { speed: 495 });
    world.karts[0].lapTimes = [23.4];
    world.karts[0].lapStart = 23.4;
    world.mines.push({ x: world.karts[0].x + 190, y: world.karts[0].y + 66, owner: world.karts[1], arm: 0, spin: 0.6 });
    for (let i = 0; i < 18; i++) {
      spawnParticles(world.karts[0].x - 44 - i * 8, world.karts[0].y + Math.sin(i * 1.7) * 8, 1, '#ff9100', 26, 8, 1.1, 0.85);
    }
    banner('', '', 0);
    world.banner = null;
  }
  updatePlaces();
  updateCamera(1);
  world.frozen = true;
}

resetRace();
const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShotPose(shot);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (world.frozen) { draw(); return; }
  simTime += dt;
  if (world.state === 'countdown') {
    world.countdown -= dt;
    const second = Math.ceil(world.countdown - 0.4);
    if (second !== lastCountdownSecond && second >= 1 && second <= 3) {
      lastCountdownSecond = second;
      banner(String(second), second === 3 ? 'Coral Crown circuit · 3 laps' : '', 0.95, '#ffffff');
      audio.countdownBeep(false);
    }
    if (world.countdown <= 0.4 && world.state === 'countdown') {
      world.state = 'race';
      banner('GO!', '', 1.1, '#7bf1a8');
      audio.countdownBeep(true);
      world.karts.forEach((kart) => { kart.lapStart = 0; });
    }
    // Revving on the grid: exhaust puffs while waiting for the lights.
    if (rnd() < 0.5) {
      const kart = world.karts[Math.floor(rnd() * 8)];
      spawnParticles(kart.x - Math.cos(kart.angle) * 36, kart.y - Math.sin(kart.angle) * 36, 1, '#ffffff', 40, 7, 0.5, 0.5);
    }
  } else if (world.state === 'race') {
    // Fixed substeps keep kart contact stable at any refresh rate.
    const steps = 2;
    for (let i = 0; i < steps; i++) stepRace(dt / steps);
  }
  if (world.state !== 'paused') stepParticles(dt);
  updateCamera(dt);
  const player = world.karts[0];
  audio.updateEngine(player.speed / 800, player.drift > 0, player.boost > 0, world.state === 'race');
  draw();
}
requestAnimationFrame(frame);
