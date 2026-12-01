// Emberfall Isle — screenshot staging: deterministic moments of the game
// for the entry's screenshots. `?shot=day|gather|build|night` puts the world
// in a fixed state and pauses the clock so the frame is stable. This is the
// same game code, just a chosen moment of it — never a composed picture.

import { TILE } from './config.js';
import { addStructure, nearestNode, tileAt, TILES } from './world.js';
import { addItem } from './player.js';

function placeNear(state, kind, dx, dy) {
  // Find a node of the given kind near the player and move the player beside it.
  const p = state.player;
  let best = null, bestD = 1e9;
  for (const n of state.world.nodes) {
    if (n.kind !== kind) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  if (!best) return null;
  p.x = best.x + dx; p.y = best.y + dy;
  p.angle = Math.atan2(best.y - p.y, best.x - p.x);
  return best;
}

function setInventory(state, items) {
  for (const [id, n] of Object.entries(items)) state.player.inv[id] = n;
}

export const SHOT_NAMES = ['day', 'gather', 'build', 'night'];

export function applyShot(state, name) {
  const p = state.player;
  state.shot = name;
  state.paused = true; // freeze the clock: the screenshot is one stable frame
  state.started = true;

  if (name === 'day') {
    state.time = 0.22; // bright morning
    setInventory(state, { wood: 4, stone: 2, berry: 3 });
    placeNear(state, 'tree', 60, 30);
  } else if (name === 'gather') {
    state.time = 0.32; // midday, axe in hand, mid-chop
    p.hasAxe = true; p.inv.axe = 1;
    setInventory(state, { wood: 6, stone: 3, flint: 1, berry: 2 });
    const tree = placeNear(state, 'tree', 58, 10);
    if (tree) {
      tree.hp = 1; // one more chop finishes it
      p.gather = { node: tree, progress: 1.1 };
    }
  } else if (name === 'build') {
    state.time = 0.48; // golden dusk, camp built
    setInventory(state, { wood: 3, stone: 2, berry: 5, meat: 1 });
    p.hasAxe = true; p.inv.axe = 1;
    // Camp on solid ground: the nearest grass tile to where the player stood.
    const stx = Math.floor(p.x / TILE), sty = Math.floor(p.y / TILE);
    let camp = null;
    for (let r = 0; r < 8 && !camp; r++) {
      for (let ty = sty - r; ty <= sty + r && !camp; ty++) {
        for (let tx = stx - r; tx <= stx + r; tx++) {
          if (tileAt(state.world, (tx + 0.5) * TILE, (ty + 0.5) * TILE) >= TILES.GRASS) {
            camp = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
            break;
          }
        }
      }
    }
    if (camp) { p.x = camp.x; p.y = camp.y; }
    const fire = addStructure(state.world, 'campfire', p.x + 70, p.y + 30);
    fire.lit = true;
    addStructure(state.world, 'shelter', p.x - 90, p.y - 40);
    p.angle = Math.atan2(30, 70);
    state.objectives.axe = 'done';
    state.objectives.fire = 'done';
    state.objectives.shelter = 'done';
  } else if (name === 'night') {
    state.time = 0.78; // deep night, wolves closing in
    // Stage the scene on solid ground near the island's heart, not the beach.
    let land = null;
    for (let ty = 20; ty < 44 && !land; ty++) {
      for (let tx = 20; tx < 44; tx++) {
        if (tileAt(state.world, (tx + 0.5) * TILE, (ty + 0.5) * TILE) >= TILES.GRASS) {
          land = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
          break;
        }
      }
    }
    if (land) { p.x = land.x; p.y = land.y; }
    p.hasAxe = true; p.inv.axe = 1;
    p.hasTorch = true; p.inv.torch = 1;
    setInventory(state, { wood: 8, stone: 4, flint: 2, berry: 2, meat: 2 });
    p.health = 72; p.hunger = 54;
    const fire = addStructure(state.world, 'campfire', p.x + 80, p.y + 20);
    fire.lit = true;
    // Three wolves at the edge of the firelight, eyes glowing: pick
    // walkable spots at a hunting distance in different directions.
    let placed = 0;
    for (let a = 0; a < 12 && placed < 3; a++) {
      const ang = (a / 12) * Math.PI * 2 + 0.4;
      const dist = 190 + (a % 3) * 30;
      const wx = p.x + Math.cos(ang) * dist, wy = p.y + Math.sin(ang) * dist;
      if (tileAt(state.world, wx, wy) < TILES.SAND) continue;
      state.wolves.push({
        x: wx, y: wy, hp: 3, maxHp: 3, speed: 132,
        angle: Math.atan2(p.y - wy, p.x - wx), attackCd: 0, growlCd: 9,
        phase: Math.random() * 6, state: 'hunt',
      });
      placed++;
    }
    state.objectives.axe = 'done';
    state.objectives.fire = 'done';
  }
  // The HUD must show the staged state even though the game is paused.
  state.hudDirty = true;
}
