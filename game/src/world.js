// Emberfall Isle — the island itself: tile map, resource nodes and structures.
// Generation is seeded, so the same seed always grows the same island.

import { WORLD_W, WORLD_H, TILE } from './config.js';
import { mulberry32, makeNoise, range, pick } from './rng.js';

// Tile kinds. Water is impassable; everything else can be walked on.
export const TILES = { DEEP: 0, SHALLOW: 1, SAND: 2, GRASS: 3, FOREST: 4, ROCK: 5 };

// A resource node the player can gather from: tree, rock, bush or driftwood.
export function makeNode(kind, tx, ty, rand) {
  const base = {
    tree:       { hp: 3, yields: { wood: 3 },        label: 'Chop tree' },
    rock:       { hp: 4, yields: { stone: 3, flint: 1 }, label: 'Mine rock' },
    bush:       { hp: 1, yields: { berry: 4 },       label: 'Pick berries' },
    driftwood:  { hp: 1, yields: { wood: 2 },        label: 'Gather driftwood' },
  }[kind];
  return {
    kind, x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE,
    hp: base.hp, maxHp: base.hp, yields: base.yields, label: base.label,
    sway: rand() * Math.PI * 2, // each tree sways on its own phase
  };
}

export function generateWorld(seed) {
  const rand = mulberry32(seed);
  const noise = makeNoise(rand);
  const tiles = new Uint8Array(WORLD_W * WORLD_H);
  const cx = WORLD_W / 2, cy = WORLD_H / 2;

  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const dx = (x - cx) / cx, dy = (y - cy) / cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Island height: rolling noise hills falling away toward the shore,
      // so the island spans most of the map instead of a puddle at its heart.
      const n = noise(x * 0.09, y * 0.09) * 0.7 + noise(x * 0.23, y * 0.23) * 0.3;
      const h = 0.45 + n * 0.55 - dist * 0.75;
      let t;
      if (h < 0.18) t = TILES.DEEP;
      else if (h < 0.30) t = TILES.SHALLOW;
      else if (h < 0.38) t = TILES.SAND;
      else if (h > 0.70) t = TILES.ROCK;
      else if (noise(x * 0.15 + 40, y * 0.15 + 40) > 0.58) t = TILES.FOREST;
      else t = TILES.GRASS;
      tiles[y * WORLD_W + x] = t;
    }
  }

  const nodes = [];
  const isLand = (x, y) => x >= 1 && y >= 1 && x < WORLD_W - 1 && y < WORLD_H - 1
    && tiles[y * WORLD_W + x] >= TILES.SAND;
  const farFrom = (x, y, list, d) => list.every((n) => {
    const nx = n.x / TILE - 0.5, ny = n.y / TILE - 0.5;
    return (nx - x) * (nx - x) + (ny - y) * (ny - y) > d * d;
  });

  // Scatter resource nodes by tile kind: trees in the forest, rocks on the
  // high ground, berry bushes on the grass, driftwood along the beach.
  const scatter = (kind, tileKind, count, minGap) => {
    let placed = 0, tries = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = 2 + Math.floor(rand() * (WORLD_W - 4));
      const y = 2 + Math.floor(rand() * (WORLD_H - 4));
      if (tiles[y * WORLD_W + x] !== tileKind) continue;
      if (!farFrom(x, y, nodes, minGap)) continue;
      nodes.push(makeNode(kind, x, y, rand));
      placed++;
    }
  };
  scatter('tree', TILES.FOREST, 46, 2);
  scatter('tree', TILES.GRASS, 10, 2);
  scatter('rock', TILES.ROCK, 16, 2);
  scatter('rock', TILES.GRASS, 6, 2);
  scatter('bush', TILES.GRASS, 18, 2);
  scatter('bush', TILES.FOREST, 6, 2);
  scatter('driftwood', TILES.SAND, 10, 2);

  // The player washes up on open grass just above a southern beach, with
  // room to walk in every direction — never on a one-tile sand strip.
  let spawn = { x: cx * TILE, y: (WORLD_H - 6) * TILE };
  const nearBeach = (x, y) => {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const t = tiles[(y + dy) * WORLD_W + (x + dx)];
        if (t === TILES.SAND || t === TILES.SHALLOW) return true;
      }
    }
    return false;
  };
  const openGround = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (tiles[(y + dy) * WORLD_W + (x + dx)] < TILES.SAND) return false;
      }
    }
    return true;
  };
  outer:
  for (let y = WORLD_H - 4; y > WORLD_H / 2; y--) {
    for (let x = 2; x < WORLD_W - 2; x++) {
      if (tiles[y * WORLD_W + x] === TILES.GRASS && nearBeach(x, y) && openGround(x, y)) {
        spawn = { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
        break outer;
      }
    }
  }

  return {
    seed, tiles, nodes,
    structures: [],   // campfires, shelters, pyres the player builds
    spawn,
    weather: { rain: 0, target: 0, timer: range(rand, 20, 45) },
  };
}

export function tileAt(world, px, py) {
  const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return TILES.DEEP;
  return world.tiles[ty * WORLD_W + tx];
}

export function isWalkable(world, px, py, radius) {
  // A circle is walkable when the four points of its bounding box are land.
  return [tileAt(world, px - radius, py - radius), tileAt(world, px + radius, py - radius),
    tileAt(world, px - radius, py + radius), tileAt(world, px + radius, py + radius)]
    .every((t) => t >= TILES.SAND);
}

// The closest gatherable node within range of a point, or null.
export function nearestNode(world, px, py, maxDist) {
  let best = null, bestD = maxDist;
  for (const n of world.nodes) {
    const d = Math.hypot(n.x - px, n.y - py);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

// The closest lit structure of a kind within range of a point, or null.
export function nearestStructure(world, kind, px, py, maxDist) {
  let best = null, bestD = maxDist;
  for (const s of world.structures) {
    if (s.kind !== kind) continue;
    const d = Math.hypot(s.x - px, s.y - py);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

export function addStructure(world, kind, x, y) {
  const s = { kind, x, y, lit: kind === 'campfire', builtAt: 0 };
  world.structures.push(s);
  return s;
}
