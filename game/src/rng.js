// Emberfall Isle — small deterministic random helpers (mulberry32).
// The island, the weather and every spawn use these so a seed always
// rebuilds the same world.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rand, min, max) {
  return min + rand() * (max - min);
}

export function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

// Value-noise in [0, 1) over integer grid points, for the island's shape.
export function makeNoise(rand) {
  const perm = new Uint8Array(512);
  const base = new Uint8Array(256);
  for (let i = 0; i < 256; i++) base[i] = i;
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = base[i]; base[i] = base[j]; base[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const fade = (t) => t * t * (3 - 2 * t);
  const grad = (h, x, y) => {
    switch (h & 3) {
      case 0: return x + y;
      case 1: return -x + y;
      case 2: return x - y;
      default: return -x - y;
    }
  };
  return function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const aa = grad(perm[(perm[xi & 255] + yi) & 511], xf, yf);
    const ba = grad(perm[(perm[(xi + 1) & 255] + yi) & 511], xf - 1, yf);
    const ab = grad(perm[(perm[xi & 255] + yi + 1) & 511], xf, yf - 1);
    const bb = grad(perm[(perm[(xi + 1) & 255] + yi + 1) & 511], xf - 1, yf - 1);
    const u = fade(xf), v = fade(yf);
    const x1 = aa + u * (ba - aa), x2 = ab + u * (bb - ab);
    return (x1 + v * (x2 - x1)) * 0.5 + 0.5;
  };
}
