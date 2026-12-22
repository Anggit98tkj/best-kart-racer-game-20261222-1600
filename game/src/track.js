// track.js — the Coral Crown circuit: a closed spline, its geometry queries,
// boost pads, item rows, hazards and the reef scenery scattered around it.

export const TRACK_WIDTH = 196;
export const WORLD = { w: 3000, h: 2150 };

// Control points of one lap: a fast harbour straight, a hairpin around the
// lighthouse rock, an S-bend through the coral garden and a banked final sweep.
const CONTROL = [
  [520, 1580], [980, 1660], [1460, 1600], [1900, 1680], [2320, 1560],
  [2580, 1260], [2500, 900], [2220, 720], [2340, 430], [2050, 260],
  [1620, 330], [1300, 200], [920, 300], [700, 560], [920, 800],
  [760, 1080], [430, 1180], [360, 1440],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrackSamples() {
  const samples = [];
  const per = 26;
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      samples.push({ x, y, angle: 0, curve: 0, dist: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.dist = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 6 + samples.length) % samples.length];
    const next = samples[(i + 6) % samples.length];
    let d = next.angle - prev.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    samples[i].curve = d;
  }
  return { samples, length: total };
}

export const TRACK = buildTrackSamples();
export const SAMPLE_COUNT = TRACK.samples.length;

export function sampleAt(index) {
  return TRACK.samples[((index % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT];
}

// Nearest centre-line sample near a hint index (karts search locally each frame).
export function nearestSample(x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let k = -42; k <= 42; k++) {
    const i = ((hint + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT;
    const s = TRACK.samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function pointAtProgress(frac, lateral) {
  const i = Math.floor(frac * SAMPLE_COUNT) % SAMPLE_COUNT;
  const s = sampleAt(i);
  const nx = -Math.sin(s.angle), ny = Math.cos(s.angle);
  return { x: s.x + nx * lateral, y: s.y + ny * lateral, angle: s.angle, index: i };
}

// The sandbar shortcut: a pale causeway cutting the coral-garden S-bend.
// Driving it is slower per metre than tarmac but much shorter, and it holds
// two boost pads — brave lines win races here.
export const SHORTCUT = (() => {
  const a = pointAtProgress(0.735, 0);
  const b = pointAtProgress(0.845, 0);
  const mid = { x: (a.x + b.x) / 2 + 60, y: (a.y + b.y) / 2 - 130 };
  return { a, b, mid, width: 118 };
})();

export function distanceToShortcut(x, y) {
  let best = Infinity;
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const u = 1 - t;
    const px = u * u * SHORTCUT.a.x + 2 * u * t * SHORTCUT.mid.x + t * t * SHORTCUT.b.x;
    const py = u * u * SHORTCUT.a.y + 2 * u * t * SHORTCUT.mid.y + t * t * SHORTCUT.b.y;
    best = Math.min(best, Math.hypot(px - x, py - y));
  }
  return best;
}

export const BOOST_PADS = [0.06, 0.205, 0.36, 0.52, 0.655, 0.925].map((f, i) =>
  ({ ...pointAtProgress(f, i % 2 ? -42 : 42), frac: f }));
export const SHORTCUT_PADS = [0.3, 0.72].map((t) => {
  const u = 1 - t;
  return {
    x: u * u * SHORTCUT.a.x + 2 * u * t * SHORTCUT.mid.x + t * t * SHORTCUT.b.x,
    y: u * u * SHORTCUT.a.y + 2 * u * t * SHORTCUT.mid.y + t * t * SHORTCUT.b.y,
    angle: Math.atan2(SHORTCUT.b.y - SHORTCUT.a.y, SHORTCUT.b.x - SHORTCUT.a.x),
  };
});

export const ITEM_ROWS = [0.13, 0.31, 0.47, 0.62, 0.79, 0.965];
export const OIL_SLICKS = [0.24, 0.44, 0.70, 0.88].map((f, i) =>
  ({ ...pointAtProgress(f, i % 2 ? 48 : -48), r: 34 }));
export const CORAL_ROCKS = [0.17, 0.40, 0.58, 0.83].map((f, i) =>
  ({ ...pointAtProgress(f, i % 2 ? -74 : 74), r: 26 }));

// Deterministic scenery: palms, coral fans, buoys, beach umbrellas, rocks.
// A tiny seeded generator keeps every load identical, screenshots included.
export function buildScenery() {
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const items = [];
  const kinds = ['palm', 'coral', 'buoy', 'umbrella', 'rock', 'starfish', 'shell'];
  let guard = 0;
  while (items.length < 240 && guard++ < 4000) {
    const x = 60 + rnd() * (WORLD.w - 120);
    const y = 60 + rnd() * (WORLD.h - 120);
    let near = Infinity;
    for (let i = 0; i < SAMPLE_COUNT; i += 6) {
      const s = TRACK.samples[i];
      near = Math.min(near, Math.hypot(s.x - x, s.y - y));
    }
    if (near < TRACK_WIDTH / 2 + 46) continue;
    if (distanceToShortcut(x, y) < SHORTCUT.width / 2 + 30) continue;
    items.push({ kind: kinds[Math.floor(rnd() * kinds.length)], x, y, s: 0.7 + rnd() * 0.9, rot: rnd() * Math.PI * 2, hue: rnd() });
  }
  return items;
}

export const START_FRAC = 0.0;
export function gridSlot(slot) {
  // Two columns behind the start line, staggered like a real grid.
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 70 + row * 86;
  const lateral = col === 0 ? -46 : 46;
  const frac = ((START_FRAC * SAMPLE_COUNT - back / (TRACK.length / SAMPLE_COUNT)) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT / SAMPLE_COUNT;
  return { ...pointAtProgress(frac, lateral), gridPos: slot };
}
