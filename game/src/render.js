// Emberfall Isle — everything the eye sees: the island, its trees and rocks,
// the castaway, the wolves, campfire light and the day-night sky. Canvas 2D,
// flat colours with a hand-drawn feel, one camera that follows the player.

import { TILE, VIEW_W, VIEW_H, NIGHT_START, NIGHT_END } from './config.js';
import { TILES } from './world.js';

const TILE_COLORS = {
  [TILES.DEEP]: '#1d4e6b',
  [TILES.SHALLOW]: '#3f8ea6',
  [TILES.SAND]: '#d9c184',
  [TILES.GRASS]: '#5d8a46',
  [TILES.FOREST]: '#47703a',
  [TILES.ROCK]: '#7d7d74',
};

// How dark the world gets, by time of day: 0 at noon, 1 in deep night.
export function darknessAt(time) {
  if (time < NIGHT_START) return 0.08;
  if (time < 0.65) return 0.08 + ((time - NIGHT_START) / 0.1) * 0.55;
  if (time < NIGHT_END) return 0.63;
  return Math.max(0.08, 0.63 - ((time - NIGHT_END) / 0.05) * 0.55);
}

export function timeLabel(time) {
  if (time < 0.12) return 'Dawn';
  if (time < 0.3) return 'Morning';
  if (time < 0.5) return 'Afternoon';
  if (time < NIGHT_START) return 'Dusk';
  if (time < 0.8) return 'Night';
  return 'Deep night';
}

export function makeRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const particles = []; // embers, leaves, raindrops, floating texts

  function addFloatText(x, y, text, color) {
    particles.push({ kind: 'text', x, y, text, color: color || '#ffe9a8', life: 1.6, max: 1.6 });
  }

  function drawTiles(world, cam, time) {
    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const x1 = Math.min(63, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
    const y1 = Math.min(63, Math.ceil((cam.y + VIEW_H) / TILE) + 1);
    const wave = Math.sin(time * 40) * 0.5 + 0.5;
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const t = world.tiles[ty * 64 + tx];
        const px = tx * TILE - cam.x, py = ty * TILE - cam.y;
        ctx.fillStyle = TILE_COLORS[t];
        ctx.fillRect(px, py, TILE, TILE);
        // Speckle so flat tiles read as ground, not a grid.
        const seed = (tx * 73 + ty * 149) % 7;
        if (t === TILES.GRASS || t === TILES.FOREST) {
          ctx.fillStyle = 'rgba(0,0,0,0.12)';
          ctx.fillRect(px + 8 + seed * 3, py + 10 + seed * 2, 5, 3);
          ctx.fillRect(px + 28 - seed * 2, py + 30, 4, 3);
        }
        if (t === TILES.SHALLOW) {
          ctx.strokeStyle = `rgba(255,255,255,${0.10 + 0.08 * wave})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px + 6, py + 14 + seed);
          ctx.lineTo(px + 30, py + 14 + seed);
          ctx.stroke();
        }
        if (t === TILES.SAND) {
          ctx.fillStyle = 'rgba(120,90,40,0.25)';
          ctx.fillRect(px + 12 + seed * 2, py + 20, 3, 3);
          ctx.fillRect(px + 30, py + 8 + seed, 3, 3);
        }
      }
    }
  }

  function drawNode(node, cam, now) {
    const px = node.x - cam.x, py = node.y - cam.y;
    const sway = Math.sin(now * 1.2 + node.sway) * 2;
    if (node.kind === 'tree') {
      ctx.fillStyle = '#5d3a1e';
      ctx.fillRect(px - 4, py - 2, 8, 22);
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath();
      ctx.moveTo(px + sway, py - 46);
      ctx.lineTo(px - 22 + sway, py - 4);
      ctx.lineTo(px + 22 + sway, py - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c7d33';
      ctx.beginPath();
      ctx.moveTo(px + sway, py - 62);
      ctx.lineTo(px - 15 + sway, py - 28);
      ctx.lineTo(px + 15 + sway, py - 28);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e2574c';
      ctx.beginPath(); ctx.arc(px - 8 + sway, py - 30, 3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 10 + sway, py - 22, 3, 0, 7); ctx.fill();
    } else if (node.kind === 'rock') {
      ctx.fillStyle = '#8d8d84';
      ctx.beginPath();
      ctx.moveTo(px - 20, py + 12); ctx.lineTo(px - 14, py - 16);
      ctx.lineTo(px + 6, py - 22); ctx.lineTo(px + 20, py - 4);
      ctx.lineTo(px + 16, py + 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#a9a9a0';
      ctx.beginPath();
      ctx.moveTo(px - 14, py - 16); ctx.lineTo(px + 6, py - 22);
      ctx.lineTo(px + 2, py - 6); ctx.lineTo(px - 10, py - 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f2a541';
      ctx.beginPath(); ctx.arc(px + 8, py - 2, 3, 0, 7); ctx.fill();
    } else if (node.kind === 'bush') {
      ctx.fillStyle = '#2f6b2a';
      ctx.beginPath(); ctx.arc(px - 10, py + 2, 12, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 10, py + 4, 11, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px, py - 8, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#5b4fd8';
      for (const [bx, by] of [[-8, -4], [6, -8], [10, 4], [-2, 6]]) {
        ctx.beginPath(); ctx.arc(px + bx, py + by, 3.5, 0, 7); ctx.fill();
      }
    } else { // driftwood
      ctx.strokeStyle = '#8a6b3f';
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px - 18, py + 8); ctx.lineTo(px + 4, py - 4); ctx.lineTo(px + 20, py + 6);
      ctx.stroke();
      ctx.strokeStyle = '#6b4f2a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px + 2, py - 2); ctx.lineTo(px + 8, py - 14); ctx.stroke();
    }
    // A node being worked shows its remaining health as a small ring.
    if (node.hp < node.maxHp) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(px, py - 30, 12, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(px, py - 30, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (node.hp / node.maxHp)); ctx.stroke();
    }
  }

  function drawStructure(s, cam, now) {
    const px = s.x - cam.x, py = s.y - cam.y;
    if (s.kind === 'campfire') {
      ctx.fillStyle = '#6e6e66';
      for (const [ox, oy] of [[-12, 8], [12, 8], [0, 12], [-6, -2], [8, -2]]) {
        ctx.beginPath(); ctx.arc(px + ox, py + oy, 6, 0, 7); ctx.fill();
      }
      ctx.strokeStyle = '#5d3a1e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(px - 12, py + 4); ctx.lineTo(px + 12, py + 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 12, py + 4); ctx.lineTo(px - 12, py + 8); ctx.stroke();
      if (s.lit) {
        const flick = Math.sin(now * 9) * 2 + Math.sin(now * 23) * 1.5;
        ctx.fillStyle = '#ff8c2e';
        ctx.beginPath();
        ctx.moveTo(px, py - 26 + flick);
        ctx.quadraticCurveTo(px + 12, py - 6, px + 4, py + 6);
        ctx.quadraticCurveTo(px - 4, py + 6, px - 10, py - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffd23e';
        ctx.beginPath();
        ctx.moveTo(px, py - 14 + flick);
        ctx.quadraticCurveTo(px + 6, py - 2, px, py + 6);
        ctx.quadraticCurveTo(px - 6, py - 2, px, py - 14 + flick);
        ctx.closePath(); ctx.fill();
        if (Math.random() < 0.12) {
          particles.push({ kind: 'ember', x: s.x + (Math.random() - 0.5) * 14, y: s.y - 10,
            vx: (Math.random() - 0.5) * 12, vy: -28 - Math.random() * 20, life: 0.9, max: 0.9 });
        }
      }
    } else if (s.kind === 'shelter') {
      ctx.fillStyle = '#7a5230';
      ctx.beginPath();
      ctx.moveTo(px - 34, py + 16); ctx.lineTo(px, py - 26); ctx.lineTo(px + 34, py + 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5d3a1e';
      ctx.beginPath();
      ctx.moveTo(px - 26, py + 16); ctx.lineTo(px, py - 14); ctx.lineTo(px + 26, py + 16);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2b1d12';
      ctx.beginPath();
      ctx.moveTo(px - 10, py + 16); ctx.lineTo(px, py - 2); ctx.lineTo(px + 10, py + 16);
      ctx.closePath(); ctx.fill();
    } else { // signal pyre
      ctx.fillStyle = '#5d3a1e';
      ctx.fillRect(px - 20, py + 8, 40, 8);
      ctx.fillRect(px - 14, py - 2, 28, 8);
      ctx.fillRect(px - 8, py - 12, 16, 8);
      if (s.lit) {
        const flick = Math.sin(now * 11) * 3;
        ctx.fillStyle = '#ff6b1a';
        ctx.beginPath();
        ctx.moveTo(px, py - 52 + flick);
        ctx.quadraticCurveTo(px + 20, py - 12, px, py - 8);
        ctx.quadraticCurveTo(px - 20, py - 12, px, py - 52 + flick);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe27a';
        ctx.beginPath();
        ctx.moveTo(px, py - 30 + flick);
        ctx.quadraticCurveTo(px + 10, py - 10, px, py - 8);
        ctx.quadraticCurveTo(px - 10, py - 10, px, py - 30 + flick);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillStyle = '#e8dcc0';
        ctx.font = 'bold 13px Trebuchet MS, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SIGNAL PYRE — light it at night', px, py - 26);
      }
    }
  }

  function drawPlayer(player, cam, now) {
    const px = player.x - cam.x, py = player.y - cam.y;
    const bob = player.moving ? Math.sin(now * 11) * 2 : Math.sin(now * 2) * 0.8;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px, py + 14, 14, 5, 0, 0, 7); ctx.fill();
    // Cloak, head, lantern — a castaway in a teal cloak, easy to spot.
    ctx.fillStyle = '#2a7f7f';
    ctx.beginPath();
    ctx.moveTo(px - 12, py + 12); ctx.lineTo(px - 9, py - 8 + bob);
    ctx.lineTo(px + 9, py - 8 + bob); ctx.lineTo(px + 12, py + 12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath(); ctx.arc(px, py - 12 + bob, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#5d3a1e';
    ctx.beginPath(); ctx.arc(px, py - 15 + bob, 9, Math.PI, 0); ctx.fill();
    // Facing: a little nose and the tool in hand.
    const fx = Math.cos(player.angle), fy = Math.sin(player.angle);
    ctx.fillStyle = '#e8b98a';
    ctx.beginPath(); ctx.arc(px + fx * 8, py - 12 + bob + fy * 8, 2.5, 0, 7); ctx.fill();
    const hx = px + fx * 16, hy = py + bob + fy * 16;
    if (player.hasAxe) {
      ctx.strokeStyle = '#6b4f2a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + fx * 10, hy + fy * 10); ctx.stroke();
      ctx.fillStyle = '#b9c0c7';
      ctx.beginPath(); ctx.arc(hx + fx * 12, hy + fy * 12, 5, 0, 7); ctx.fill();
    }
    if (player.hasTorch) {
      ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(hx - fx * 4, hy - fy * 4, 5 + Math.sin(now * 13) * 1.2, 0, 7); ctx.fill();
    }
    // Swing arc while attacking.
    if (player.swing > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${player.swing * 0.8})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(px, py, 34, player.angle - 0.9, player.angle + 0.9 * (1 - player.swing) + 0.2);
      ctx.stroke();
    }
    // Hurt flash.
    if (player.hurtFlash > 0) {
      ctx.fillStyle = `rgba(255,40,20,${player.hurtFlash * 0.5})`;
      ctx.beginPath(); ctx.arc(px, py, 22, 0, 7); ctx.fill();
    }
  }

  function drawWolf(wolf, cam, now) {
    const px = wolf.x - cam.x, py = wolf.y - cam.y;
    const run = Math.sin(now * 14 + wolf.phase) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(px, py + 10, 16, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#23232e';
    ctx.beginPath(); ctx.ellipse(px, py + run * 0.3, 20, 10, 0, 0, 7); ctx.fill();
    const hx = px + Math.cos(wolf.angle) * 20, hy = py + Math.sin(wolf.angle) * 8 + run * 0.3;
    ctx.beginPath(); ctx.arc(hx, hy, 9, 0, 7); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy - 7); ctx.lineTo(hx - 3, hy - 14); ctx.lineTo(hx, hy - 7);
    ctx.moveTo(hx + 6, hy - 7); ctx.lineTo(hx + 9, hy - 14); ctx.lineTo(hx + 10, hy - 6);
    ctx.fill();
    ctx.fillStyle = '#3a3a48';
    ctx.beginPath(); ctx.ellipse(px - Math.cos(wolf.angle) * 18, py - Math.sin(wolf.angle) * 6, 8, 4, wolf.angle, 0, 7); ctx.fill();
    // Glowing eyes — the threat you see first in the dark.
    ctx.fillStyle = '#ff5340';
    ctx.beginPath(); ctx.arc(hx + Math.cos(wolf.angle) * 5 - 2, hy - 3, 1.8, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(hx + Math.cos(wolf.angle) * 5 + 3, hy - 3, 1.8, 0, 7); ctx.fill();
    if (wolf.hp < wolf.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(px - 14, py - 24, 28, 4);
      ctx.fillStyle = '#e2574c';
      ctx.fillRect(px - 14, py - 24, 28 * (wolf.hp / wolf.maxHp), 4);
    }
  }

  // The night is painted on an offscreen layer: darkness first, warm holes
  // of light cut out of it, then the layer is drawn over the world. Cutting
  // holes straight on the main canvas would erase the world itself.
  const darkLayer = document.createElement('canvas');
  darkLayer.width = VIEW_W;
  darkLayer.height = VIEW_H;
  const dctx = darkLayer.getContext('2d');

  function drawLighting(state, cam, now) {
    const dark = darknessAt(state.time);
    if (dark <= 0.09) return;
    dctx.clearRect(0, 0, VIEW_W, VIEW_H);
    dctx.globalCompositeOperation = 'source-over';
    dctx.fillStyle = `rgba(8, 10, 34, ${dark})`;
    dctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Cut warm holes of light around the player, fires and torches.
    const holes = [];
    const px = state.player.x - cam.x, py = state.player.y - cam.y;
    holes.push([px, py, state.player.hasTorch ? 170 : 110]);
    for (const s of state.world.structures) {
      if (s.kind === 'campfire' && s.lit) holes.push([s.x - cam.x, s.y - cam.y, 230]);
      if (s.kind === 'pyre' && s.lit) holes.push([s.x - cam.x, s.y - cam.y, 300]);
    }
    dctx.globalCompositeOperation = 'destination-out';
    for (const [hx, hy, r] of holes) {
      const g = dctx.createRadialGradient(hx, hy, 10, hx, hy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath(); dctx.arc(hx, hy, r, 0, 7); dctx.fill();
    }
    ctx.drawImage(darkLayer, 0, 0);
    // Warm tint over the lit areas.
    ctx.globalCompositeOperation = 'lighter';
    for (const [hx, hy, r] of holes) {
      const g = ctx.createRadialGradient(hx, hy, 10, hx, hy, r);
      g.addColorStop(0, 'rgba(255,170,60,0.10)');
      g.addColorStop(1, 'rgba(255,170,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    void now;
  }

  function drawRain(state, cam, dt) {
    if (state.world.weather.rain <= 0) return;
    ctx.strokeStyle = `rgba(180,200,230,${0.35 * state.world.weather.rain})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const rx = (i * 197.3 + state.elapsed * 900) % (VIEW_W + 40) - 20;
      const ry = (i * 311.7 + state.elapsed * 1400) % (VIEW_H + 40) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 16);
    }
    ctx.stroke();
    void cam; void dt;
  }

  function render(state, now, dt) {
    const player = state.player;
    const cam = {
      x: Math.max(0, Math.min(64 * TILE - VIEW_W, player.x - VIEW_W / 2)),
      y: Math.max(0, Math.min(64 * TILE - VIEW_H, player.y - VIEW_H / 2)),
    };
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawTiles(state.world, cam, state.time);

    // Draw everything in depth order: north things first.
    const drawables = [];
    for (const n of state.world.nodes) drawables.push({ y: n.y, draw: () => drawNode(n, cam, now) });
    for (const s of state.world.structures) drawables.push({ y: s.y, draw: () => drawStructure(s, cam, now) });
    for (const w of state.wolves) drawables.push({ y: w.y, draw: () => drawWolf(w, cam, now) });
    drawables.push({ y: player.y, draw: () => drawPlayer(player, cam, now) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();

    // Particles: embers rising, floating pickup texts.
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (p.kind === 'ember') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        ctx.fillStyle = `rgba(255,${140 + Math.floor(60 * (p.life / p.max))},40,${p.life / p.max})`;
        ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, 2.5, 0, 7); ctx.fill();
      } else if (p.kind === 'text') {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, p.life / 0.6);
        ctx.font = 'bold 15px Trebuchet MS, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x - cam.x, p.y - cam.y - (1.6 - p.life) * 30);
        ctx.globalAlpha = 1;
      }
    }

    drawLighting(state, cam, now);
    drawRain(state, cam, dt);
    return cam;
  }

  return { render, addFloatText, particles };
}
