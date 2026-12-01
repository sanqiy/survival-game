// Emberfall Isle — the night's threat: shadow wolves.
// Wolves spawn at the island's edge after dusk, hunt the player, and shy
// away from firelight. They are the reason a campfire matters.

import { WOLF_SPEED, WOLF_HP, WOLF_DAMAGE, WOLF_SAFE_RADIUS, TILE } from './config.js';
import { isWalkable } from './world.js';

export function spawnWolf(world, rand, player) {
  // Pick a land point on the island's outer ring, away from the player so
  // the hunt reads as an arrival, not a pop-in on top of them.
  for (let tries = 0; tries < 40; tries++) {
    const angle = rand() * Math.PI * 2;
    const r = 0.42 + rand() * 0.22; // ring around the island's middle
    const tx = 32 + Math.cos(angle) * 32 * r;
    const ty = 32 + Math.sin(angle) * 32 * r;
    const x = tx * TILE, y = ty * TILE;
    if (!isWalkable(world, x, y, 14)) continue;
    if (Math.hypot(x - player.x, y - player.y) < 380) continue;
    return {
      x, y, hp: WOLF_HP, maxHp: WOLF_HP, speed: WOLF_SPEED * (0.9 + rand() * 0.25),
      angle: 0, attackCd: 0, growlCd: 2 + rand() * 4, phase: rand() * Math.PI * 2,
      state: 'hunt',
    };
  }
  return null;
}

// How many wolves the night should hold: more each night, capped for fairness.
export function wolvesForNight(day) {
  return Math.min(2 + day, 6);
}

export function updateWolf(wolf, dt, state, sfx) {
  const player = state.player;
  const dx = player.x - wolf.x, dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  wolf.angle = Math.atan2(dy, dx);
  wolf.attackCd = Math.max(0, wolf.attackCd - dt);
  wolf.growlCd -= dt;
  if (wolf.growlCd <= 0) { wolf.growlCd = 5 + Math.random() * 6; sfx('growl'); }

  // Firelight is safety: a wolf will not close inside a lit campfire's glow.
  let blocked = false;
  for (const s of state.world.structures) {
    if (s.kind === 'campfire' && s.lit && Math.hypot(wolf.x - s.x, wolf.y - s.y) < WOLF_SAFE_RADIUS) {
      blocked = true;
      break;
    }
  }
  if (state.player.hasTorch) {
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d < 110) blocked = true;
  }

  if (dist > 46 && !blocked) {
    const step = wolf.speed * dt;
    const nx = wolf.x + (dx / dist) * step;
    const ny = wolf.y + (dy / dist) * step;
    if (isWalkable(state.world, nx, ny, 14)) { wolf.x = nx; wolf.y = ny; }
    else if (isWalkable(state.world, nx, wolf.y, 14)) wolf.x = nx;
    else if (isWalkable(state.world, wolf.x, ny, 14)) wolf.y = ny;
  } else if (dist <= 46 && wolf.attackCd <= 0) {
    // The wolf lunges: a bite that costs health and shoves the player.
    wolf.attackCd = 1.1;
    player.health = Math.max(0, player.health - WOLF_DAMAGE);
    player.hurtFlash = 0.5;
    const push = 260;
    player.x += (dx / dist) * -push * dt * 4;
    player.y += (dy / dist) * -push * dt * 4;
    sfx('bite');
    state.events.push({ type: 'damage', amount: WOLF_DAMAGE, from: 'wolf' });
  }
  return wolf.hp > 0;
}

export function damageWolf(wolf, amount, state) {
  wolf.hp -= amount;
  wolf.x -= Math.cos(wolf.angle) * 26; // knockback away from the player
  wolf.y -= Math.sin(wolf.angle) * 26;
  if (wolf.hp <= 0) {
    state.events.push({ type: 'wolfDown', x: wolf.x, y: wolf.y });
    return false;
  }
  return true;
}
