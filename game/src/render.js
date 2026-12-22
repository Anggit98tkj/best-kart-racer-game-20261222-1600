// render.js — everything the player sees: the reef lagoon, the Coral Crown
// circuit with kerbs and a chequered start, karts with drivers and boost
// flames, item crates, the HUD (lap counter, position, item slot, minimap,
// speedometer) and the menu, countdown and results screens.

import { TRACK, TRACK_WIDTH, WORLD, SHORTCUT, OIL_SLICKS, CORAL_ROCKS, sampleAt } from './track.js';
import { ITEM_INFO } from './items.js';

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds == null) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function trackPath(ctx) {
  ctx.beginPath();
  const s = TRACK.samples;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

export function drawWorld(ctx, world, cam, view, time) {
  // Lagoon water with drifting light bands.
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  grad.addColorStop(0, '#0a5e7a');
  grad.addColorStop(0.55, '#0b7d96');
  grad.addColorStop(1, '#0a4f73');
  ctx.fillStyle = grad;
  ctx.fillRect(cam.x - view.w / cam.zoom, cam.y - view.h / cam.zoom, view.w * 2 / cam.zoom, view.h * 2 / cam.zoom);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 5;
  for (let i = 0; i < 46; i++) {
    const wx = ((i * 613) % WORLD.w) + Math.sin(time * 0.4 + i) * 24;
    const wy = (i * 389) % WORLD.h;
    ctx.beginPath();
    ctx.arc(wx, wy, 34 + (i % 5) * 13, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.restore();

  // Sandy island the circuit sits on.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  trackPath(ctx);
  ctx.strokeStyle = '#e9d8a6';
  ctx.lineWidth = TRACK_WIDTH + 190;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#f4e7bd';
  ctx.lineWidth = TRACK_WIDTH + 120;
  ctx.stroke();

  drawShortcut(ctx, time);

  // Kerbs: alternating coral red and white dashes under the asphalt edge.
  trackPath(ctx);
  ctx.strokeStyle = '#e63946';
  ctx.lineWidth = TRACK_WIDTH + 46;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = TRACK_WIDTH + 46;
  ctx.setLineDash([46, 46]);
  ctx.lineDashOffset = 46;
  ctx.stroke();
  ctx.setLineDash([]);

  // Asphalt with a subtle two-tone racing surface.
  trackPath(ctx);
  ctx.strokeStyle = '#3d4451';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  trackPath(ctx);
  ctx.strokeStyle = '#454e5e';
  ctx.lineWidth = TRACK_WIDTH - 34;
  ctx.stroke();
  // Centre dashes.
  trackPath(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.stroke();
  ctx.setLineDash([]);

  drawStartLine(ctx);
  drawBoostPads(ctx, world, time);
  drawHazards(ctx, time);
  for (const item of world.scenery) drawScenery(ctx, item, time);
  for (const crate of world.crates) if (crate.active) drawItemCrate(ctx, crate, time);
  for (const mine of world.mines) drawMine(ctx, mine, time);
  drawParticles(ctx, world);
  const sorted = [...world.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  for (const jelly of world.jellies) drawJelly(ctx, jelly, time);
}

function drawShortcut(ctx, time) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.a.x, SHORTCUT.a.y);
  ctx.quadraticCurveTo(SHORTCUT.mid.x, SHORTCUT.mid.y, SHORTCUT.b.x, SHORTCUT.b.y);
  ctx.strokeStyle = '#e9d8a6';
  ctx.lineWidth = SHORTCUT.width + 46;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#d9c48f';
  ctx.lineWidth = SHORTCUT.width;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(146,110,52,0.5)';
  ctx.lineWidth = 4;
  ctx.setLineDash([18, 26]);
  ctx.lineDashOffset = -time * 30;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawStartLine(ctx) {
  const s = sampleAt(0);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  const rows = 2, cols = 8, cell = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14181f' : '#ffffff';
      ctx.fillRect(-cell / 2 + r * cell, -TRACK_WIDTH / 2 + c * cell, cell, cell);
    }
  }
  // Gantry posts and banner.
  ctx.fillStyle = '#22303c';
  ctx.fillRect(-8, -TRACK_WIDTH / 2 - 42, 16, 42);
  ctx.fillRect(-8, TRACK_WIDTH / 2, 16, 42);
  ctx.restore();
}

function drawBoostPads(ctx, world, time) {
  for (const pad of world.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6 + pad.x) * 0.25;
    ctx.fillStyle = 'rgba(255,140,0,' + (0.35 * pulse) + ')';
    roundedRect(ctx, -44, -40, 88, 80, 12); ctx.fill();
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const ox = -26 + i * 26;
      ctx.moveTo(ox, -26); ctx.lineTo(ox + 20, 0); ctx.lineTo(ox, 26);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawHazards(ctx, time) {
  for (const oil of OIL_SLICKS) {
    ctx.save();
    ctx.translate(oil.x, oil.y);
    const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, oil.r);
    g.addColorStop(0, 'rgba(90,60,140,0.95)');
    g.addColorStop(0.6, 'rgba(24,20,38,0.95)');
    g.addColorStop(1, 'rgba(24,20,38,0.25)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, oil.r, oil.r * 0.72, oil.x * 0.01, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(-10, -8, 12, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const rock of CORAL_ROCKS) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(4, 8, rock.r + 6, rock.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff8fa3';
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rock.r * 0.55, Math.sin(a) * rock.r * 0.55, rock.r * 0.48, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffb3c1';
    ctx.beginPath(); ctx.arc(0, -4, rock.r * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff0f3';
    ctx.beginPath(); ctx.arc(-6, -12, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawScenery(ctx, item, time) {
  ctx.save();
  ctx.translate(item.x, item.y);
  ctx.scale(item.s, item.s);
  ctx.rotate(item.rot);
  if (item.kind === 'palm') {
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(6, 0, 2, -14); ctx.stroke();
    ctx.strokeStyle = '#1d9e6b'; ctx.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.sin(time * 1.3 + item.x) * 0.05;
      ctx.beginPath();
      ctx.moveTo(2, -14);
      ctx.quadraticCurveTo(2 + Math.cos(a) * 26, -14 + Math.sin(a) * 26 - 8, 2 + Math.cos(a) * 42, -14 + Math.sin(a) * 42 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4226';
    ctx.beginPath(); ctx.arc(0, -12, 6, 0, Math.PI * 2); ctx.arc(9, -10, 5, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'coral') {
    ctx.strokeStyle = item.hue > 0.5 ? '#ff6b9d' : '#ff9e5e';
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.quadraticCurveTo(i * 8, 0, i * 13, -16 - Math.abs(2 - Math.abs(i)) * 6);
      ctx.stroke();
    }
  } else if (item.kind === 'buoy') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 6, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-13, -4, 26, 8);
  } else if (item.kind === 'umbrella') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(6, 8, 30, 12, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : (item.hue > 0.5 ? '#ff5d8f' : '#118ab2');
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 30, i / 8 * Math.PI * 2, (i + 1) / 8 * Math.PI * 2);
      ctx.fill();
    }
  } else if (item.kind === 'rock') {
    ctx.fillStyle = '#7d8590';
    ctx.beginPath();
    ctx.moveTo(-22, 10); ctx.lineTo(-12, -14); ctx.lineTo(8, -20); ctx.lineTo(24, 4); ctx.lineTo(14, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath(); ctx.moveTo(-12, -14); ctx.lineTo(8, -20); ctx.lineTo(4, 2); ctx.lineTo(-10, 4); ctx.closePath(); ctx.fill();
  } else if (item.kind === 'starfish') {
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 8 : 19;
      const a = i / 10 * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  } else {
    ctx.strokeStyle = '#ffd6e0'; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(0, 6, 6 + i * 5, Math.PI, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawItemCrate(ctx, crate, time) {
  const bob = Math.sin(time * 3 + crate.bob) * 5;
  ctx.save();
  ctx.translate(crate.x, crate.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  glow.addColorStop(0, 'rgba(76,201,240,0.55)');
  glow.addColorStop(1, 'rgba(76,201,240,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(time * 2 + crate.bob) * 0.18);
  const g = ctx.createLinearGradient(-24, -24, 24, 24);
  g.addColorStop(0, '#7bf1ff'); g.addColorStop(0.5, '#4361ee'); g.addColorStop(1, '#f72585');
  ctx.fillStyle = g;
  roundedRect(ctx, -24, -24, 48, 48, 10); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  roundedRect(ctx, -24, -24, 48, 48, 10); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawMine(ctx, mine, time) {
  ctx.save();
  ctx.translate(mine.x, mine.y);
  ctx.rotate(mine.spin);
  ctx.fillStyle = mine.arm > 0 ? '#c9a227' : '#ffd166';
  ctx.strokeStyle = '#9a6a00'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 13 : 27;
    const a = i / 10 * Math.PI * 2 - Math.PI / 2;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5f0f40';
  ctx.beginPath(); ctx.arc(-6, -3, 3.4, 0, Math.PI * 2); ctx.arc(6, -3, 3.4, 0, Math.PI * 2); ctx.fill();
  if (mine.arm <= 0 && Math.sin(time * 8) > 0.4) {
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.arc(0, 6, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawJelly(ctx, jelly, time) {
  ctx.save();
  ctx.translate(jelly.x, jelly.y + Math.sin(jelly.wobble) * 4);
  ctx.fillStyle = 'rgba(247,37,133,0.35)';
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ff8fc7'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 9, 10);
    ctx.quadraticCurveTo(i * 9 + Math.sin(jelly.wobble + i) * 9, 26, i * 11, 40);
    ctx.stroke();
  }
  const g = ctx.createRadialGradient(-8, -12, 4, 0, 0, 30);
  g.addColorStop(0, '#ffd6f2'); g.addColorStop(1, '#f72585');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 27, Math.PI, 0); ctx.quadraticCurveTo(27, 16, 0, 14); ctx.quadraticCurveTo(-27, 16, -27, 0); ctx.fill();
  ctx.fillStyle = '#3a0ca3';
  ctx.beginPath(); ctx.arc(-9, -4, 3.6, 0, Math.PI * 2); ctx.arc(9, -4, 3.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a * (p.alpha ?? 0.7);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawKart(ctx, kart, time) {
  const c = kart.colours;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(5, 12, 34, 20, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  // Boost flames behind the exhausts.
  if (kart.boost > 0) {
    const flick = 26 + Math.sin(time * 42 + kart.slot * 3) * 10 + kart.speed * 0.05;
    for (const side of [-11, 11]) {
      const g = ctx.createLinearGradient(-30, side, -30 - flick, side);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.3, kart.boostKind === 'drift' ? '#4cc9f0' : '#ffb703');
      g.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-28, side - 7);
      ctx.lineTo(-30 - flick, side);
      ctx.lineTo(-28, side + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels, front pair steered.
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#15181d';
    roundedRect(ctx, -11, -7, 22, 14, 5); ctx.fill();
    ctx.fillStyle = '#e8edf2';
    ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  wheel(20, -24, kart.steerVis);
  wheel(20, 24, kart.steerVis);
  wheel(-20, -25, 0);
  wheel(-20, 25, 0);

  // Body: nose, side pods, seat, spoiler.
  ctx.fillStyle = c.body;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.quadraticCurveTo(34, -15, 14, -17);
  ctx.lineTo(-16, -19);
  ctx.quadraticCurveTo(-32, -18, -32, -8);
  ctx.lineTo(-32, 8);
  ctx.quadraticCurveTo(-32, 18, -16, 19);
  ctx.lineTo(14, 17);
  ctx.quadraticCurveTo(34, 15, 38, 0);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c.trim;
  ctx.beginPath();
  ctx.moveTo(38, 0); ctx.quadraticCurveTo(30, -9, 16, -10); ctx.lineTo(16, 10); ctx.quadraticCurveTo(30, 9, 38, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.ellipse(24, 0, 9, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#14181f';
  ctx.font = '900 11px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.slot + 1), 24, 0.5);
  // Rear wing.
  ctx.fillStyle = c.trim;
  roundedRect(ctx, -40, -27, 10, 54, 4); ctx.fill(); ctx.stroke();
  // Seat and driver.
  ctx.fillStyle = '#23272f';
  roundedRect(ctx, -22, -13, 26, 26, 8); ctx.fill();
  ctx.fillStyle = c.suit;
  ctx.beginPath(); ctx.ellipse(-6, 0, 13, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = c.suit; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -11); ctx.lineTo(10, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 11); ctx.lineTo(10, 8); ctx.stroke();
  // Steering wheel.
  ctx.strokeStyle = '#14181f'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(13, 0, 8, 0, Math.PI * 2); ctx.stroke();
  // Helmet with visor and stripe.
  ctx.fillStyle = c.body;
  ctx.beginPath(); ctx.arc(-7, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-18, -3.5, 22, 7);
  ctx.fillStyle = '#bfe9ff';
  ctx.beginPath(); ctx.ellipse(1, 0, 5.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();

  ctx.restore();

  // Bubble shield.
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const g = ctx.createRadialGradient(-14, -16, 6, 0, 0, 52);
    g.addColorStop(0, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.7, 'rgba(76,201,240,0.18)');
    g.addColorStop(1, 'rgba(76,201,240,0.5)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(160,230,255,0.9)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
  }
  // Name tag and player marker.
  ctx.save();
  ctx.translate(kart.x, kart.y - 52);
  if (kart.isPlayer) {
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(0, 8 + Math.sin(time * 5) * 3);
    ctx.lineTo(-9, -6 + Math.sin(time * 5) * 3);
    ctx.lineTo(9, -6 + Math.sin(time * 5) * 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5c00'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(kart.name).width + 16;
    ctx.fillStyle = 'rgba(6,24,38,0.72)';
    roundedRect(ctx, -w / 2, -13, w, 24, 12); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, 0, 0);
  }
  ctx.restore();
}

export function drawItemIcon(ctx, item, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 48;
  ctx.scale(s, s);
  if (item === 'flame' || item === 'triple') {
    const flames = item === 'triple' ? [-16, 0, 16] : [0];
    for (const ox of flames) {
      const g = ctx.createLinearGradient(0, 20, 0, -24);
      g.addColorStop(0, '#ff3d00'); g.addColorStop(0.6, '#ff9100'); g.addColorStop(1, '#ffd60a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(ox, -26);
      ctx.quadraticCurveTo(ox + 16, -4, ox + 10, 12);
      ctx.quadraticCurveTo(ox + 5, 22, ox, 22);
      ctx.quadraticCurveTo(ox - 12, 20, ox - 11, 4);
      ctx.quadraticCurveTo(ox - 10, -10, ox, -26);
      ctx.fill();
    }
  } else if (item === 'bubble') {
    const g = ctx.createRadialGradient(-8, -10, 3, 0, 0, 24);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.6, 'rgba(120,220,255,0.45)');
    g.addColorStop(1, 'rgba(67,97,238,0.65)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#caf0f8'; ctx.lineWidth = 3; ctx.stroke();
  } else if (item === 'jelly') {
    ctx.strokeStyle = '#ff8fc7'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 8, 6); ctx.quadraticCurveTo(i * 8 + 5, 16, i * 9, 24); ctx.stroke();
    }
    ctx.fillStyle = '#f72585';
    ctx.beginPath(); ctx.arc(0, 2, 22, Math.PI, 0); ctx.quadraticCurveTo(22, 14, 0, 12); ctx.quadraticCurveTo(-22, 14, -22, 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-7, -5, 3, 0, Math.PI * 2); ctx.arc(7, -5, 3, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'star') {
    ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#9a6a00'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 11 : 25;
      const a = i / 10 * Math.PI * 2 - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(5,26,40,0.78)';
  roundedRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.45)'; ctx.lineWidth = 2;
  roundedRect(ctx, x, y, w, h, 16); ctx.stroke();
}

export function drawHud(ctx, world, view, time) {
  const player = world.karts[0];
  ctx.save();
  ctx.textBaseline = 'middle';

  // Lap counter and times, top left.
  panel(ctx, 18, 16, 252, 104);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8ecae6';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('LAP', 38, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(Math.min(player.lap, world.totalLaps) + ' / ' + world.totalLaps, 96, 44);
  ctx.font = '700 17px ui-monospace, monospace';
  ctx.fillStyle = '#caf0f8';
  ctx.fillText('TIME  ' + formatTime(world.raceTime), 38, 84);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  ctx.fillText('BEST  ' + formatTime(best), 38, 106);

  // Position, top right.
  panel(ctx, view.w - 196, 16, 178, 104);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8ecae6';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('POSITION', view.w - 107, 40);
  ctx.fillStyle = player.place === 1 ? '#ffd60a' : '#ffffff';
  ctx.font = '900 52px system-ui, sans-serif';
  const suffix = ['st', 'nd', 'rd'][player.place - 1] || 'th';
  ctx.fillText(player.place + suffix, view.w - 107, 86);

  // Item slot, bottom left.
  panel(ctx, 18, view.h - 128, 196, 110);
  ctx.fillStyle = '#8ecae6';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('ITEM  [SPACE]', 36, view.h - 106);
  if (player.item) {
    drawItemIcon(ctx, player.item, 66, view.h - 58, 62);
    ctx.fillStyle = ITEM_INFO[player.item].colour;
    ctx.font = '900 19px system-ui, sans-serif';
    const words = ITEM_INFO[player.item].label.split(' ');
    ctx.fillText(words[0], 108, view.h - 72);
    if (words[1]) ctx.fillText(words[1], 108, view.h - 48);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([7, 7]); ctx.lineWidth = 3;
    roundedRect(ctx, 38, view.h - 92, 56, 56, 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillText('drive through', 108, view.h - 72);
    ctx.fillText('a ? crate', 108, view.h - 48);
  }

  // Drift charge meter above the item slot.
  if (player.drift > 0 || player.driftCharge > 0) {
    const frac = Math.min(1, player.driftCharge / 0.55);
    panel(ctx, 18, view.h - 168, 196, 30);
    ctx.fillStyle = frac >= 1 ? '#4cc9f0' : '#ffb703';
    roundedRect(ctx, 26, view.h - 160, 180 * frac, 14, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(frac >= 1 ? 'RELEASE FOR MINI-TURBO' : 'DRIFT CHARGING', 116, view.h - 152);
  }

  drawMinimap(ctx, world, view);
  drawSpeedometer(ctx, player, view);

  // Centre banners: countdown, final lap, warnings.
  if (world.banner && time < world.banner.until) {
    ctx.textAlign = 'center';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(5,26,40,0.85)';
    ctx.strokeText(world.banner.text, view.w / 2, view.h * 0.3);
    ctx.fillStyle = world.banner.colour || '#ffd60a';
    ctx.fillText(world.banner.text, view.w / 2, view.h * 0.3);
    if (world.banner.sub) {
      ctx.font = '800 26px system-ui, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeText(world.banner.sub, view.w / 2, view.h * 0.3 + 62);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(world.banner.sub, view.w / 2, view.h * 0.3 + 62);
    }
  }
  if (world.jellies.some((j) => j.target === player) && Math.sin(time * 10) > -0.2) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f72585';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('! JELLYFISH INCOMING !', view.w / 2, 64);
  }
  ctx.restore();
}

function drawMinimap(ctx, world, view) {
  const w = 238, h = 172, x = view.w - w - 18, y = view.h - h - 18;
  panel(ctx, x, y, w, h);
  const sx = (w - 28) / WORLD.w, sy = (h - 28) / WORLD.h;
  const s = Math.min(sx, sy);
  const ox = x + (w - WORLD.w * s) / 2, oy = y + (h - WORLD.h * s) / 2;
  ctx.save();
  ctx.beginPath();
  const samples = TRACK.samples;
  ctx.moveTo(ox + samples[0].x * s, oy + samples[0].y * s);
  for (let i = 4; i < samples.length; i += 4) ctx.lineTo(ox + samples[i].x * s, oy + samples[i].y * s);
  ctx.closePath();
  ctx.strokeStyle = 'rgba(233,216,166,0.9)';
  ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5; ctx.stroke();
  // Start tick.
  ctx.fillStyle = '#14181f';
  ctx.fillRect(ox + samples[0].x * s - 2, oy + samples[0].y * s - 7, 4, 14);
  for (const kart of world.karts) {
    ctx.fillStyle = kart.colours.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, kart.isPlayer ? 7 : 5.5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawSpeedometer(ctx, player, view) {
  const cx = view.w - 330, cy = view.h - 72;
  ctx.save();
  ctx.fillStyle = 'rgba(5,26,40,0.78)';
  ctx.beginPath(); ctx.arc(cx, cy, 58, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(140,220,255,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  const frac = Math.min(1, player.speed / 800);
  ctx.strokeStyle = player.boost > 0 ? '#ff7b00' : '#4cc9f0';
  ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 46, Math.PI * 0.75, Math.PI * 0.75 + frac * Math.PI * 1.5);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText(String(Math.round(player.speed * 0.24)), cx, cy - 6);
  ctx.fillStyle = '#8ecae6';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText('km/h', cx, cy + 20);
  ctx.restore();
}

export function drawMenu(ctx, view, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,32,48,0.42)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 86px system-ui, sans-serif';
  ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(4,32,48,0.9)';
  ctx.strokeText('NEON REEF', view.w / 2, view.h * 0.2);
  const g = ctx.createLinearGradient(view.w / 2 - 320, 0, view.w / 2 + 320, 0);
  g.addColorStop(0, '#ffd60a'); g.addColorStop(0.5, '#ff7b00'); g.addColorStop(1, '#f72585');
  ctx.fillStyle = g;
  ctx.fillText('NEON REEF', view.w / 2, view.h * 0.2);
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeText('KART GRAND PRIX', view.w / 2, view.h * 0.2 + 74);
  ctx.fillStyle = '#caf0f8';
  ctx.fillText('KART GRAND PRIX', view.w / 2, view.h * 0.2 + 74);
  ctx.font = '700 23px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('3 laps of the Coral Crown circuit against 7 rivals. Drift the hairpins,', view.w / 2, view.h * 0.2 + 132);
  ctx.fillText('grab ? crates, and dare the sandbar shortcut.', view.w / 2, view.h * 0.2 + 164);

  const bw = 620, bh = 196, bx = view.w / 2 - bw / 2, by = view.h * 0.56;
  panel(ctx, bx, by, bw, bh);
  ctx.textAlign = 'left';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffffff';
  const lines = [
    ['Drive', 'Arrow keys or WASD'],
    ['Drift (hold, then release)', 'SHIFT  —  charges a mini-turbo'],
    ['Use item', 'SPACE'],
    ['Pause / Restart / Mute', 'P  /  R  /  M'],
  ];
  lines.forEach(([a, b], i) => {
    ctx.fillStyle = '#8ecae6';
    ctx.fillText(a, bx + 36, by + 40 + i * 40);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(b, bx + 330, by + 40 + i * 40);
  });
  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(view.w / 2, by + bh + 58);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ffd60a';
  roundedRect(ctx, -190, -30, 380, 60, 30); ctx.fill();
  ctx.fillStyle = '#5f4300';
  ctx.font = '900 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRESS ENTER TO RACE', 0, 2);
  ctx.restore();
  ctx.restore();
}

export function drawResults(ctx, world, view, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,32,48,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  const rows = [...world.karts].sort((a, b) => a.place - b.place);
  const player = world.karts[0];
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 70px system-ui, sans-serif';
  ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(4,32,48,0.9)';
  const title = player.place === 1 ? 'YOU WIN THE REEF CUP!' : 'FINISHED ' + player.place + (['st', 'nd', 'rd'][player.place - 1] || 'th');
  ctx.strokeText(title, view.w / 2, view.h * 0.14);
  ctx.fillStyle = player.place === 1 ? '#ffd60a' : '#caf0f8';
  ctx.fillText(title, view.w / 2, view.h * 0.14);

  const bw = 560, bh = 64 + rows.length * 46, bx = view.w / 2 - bw / 2, by = view.h * 0.23;
  panel(ctx, bx, by, bw, bh);
  rows.forEach((kart, i) => {
    const y = by + 48 + i * 46;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,214,10,0.22)';
      roundedRect(ctx, bx + 14, y - 21, bw - 28, 42, 10); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.fillStyle = i === 0 ? '#ffd60a' : '#ffffff';
    ctx.fillText(String(kart.place), bx + 38, y);
    ctx.fillStyle = kart.colours.body;
    ctx.beginPath(); ctx.arc(bx + 92, y, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(kart.name, bx + 122, y);
    ctx.textAlign = 'right';
    ctx.font = '700 22px ui-monospace, monospace';
    ctx.fillStyle = '#caf0f8';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : '+' + Math.max(0, (world.totalLaps - kart.progress) * 38).toFixed(1) + 's', bx + bw - 38, y);
  });
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText('Your best lap ' + formatTime(best) + '   ·   ENTER to race again', view.w / 2, by + bh + 46);
  ctx.restore();
}

export function drawPause(ctx, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,32,48,0.55)';
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', view.w / 2, view.h / 2 - 30);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = '#caf0f8';
  ctx.fillText('P to resume · R to restart · M to mute', view.w / 2, view.h / 2 + 34);
  ctx.restore();
}
