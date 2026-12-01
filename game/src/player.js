// Emberfall Isle — the castaway: movement, gathering, fighting, eating.
// The player is a small state machine over the world: where they stand, what
// they carry, and what they are doing with their hands right now.

import {
  PLAYER_SPEED, PLAYER_RADIUS, GATHER_RANGE, ATTACK_RANGE, ATTACK_ARC,
  HUNGER_DRAIN, HUNGER_STARVE, HEALTH_REGEN, TILE,
} from './config.js';
import { isWalkable, nearestNode, nearestStructure, tileAt, TILES } from './world.js';

export function makePlayer(spawn) {
  return {
    x: spawn.x, y: spawn.y, angle: -Math.PI / 2,
    health: 100, hunger: 100,
    inv: { wood: 0, stone: 0, flint: 0, berry: 0, meat: 0, axe: 0, torch: 0 },
    hasAxe: false, hasTorch: false,
    moving: false, swing: 0, swingCd: 0,
    gather: null, // { node, progress } while a gather is in progress
    hurtFlash: 0, steps: 0,
    cooked: 0, // meat cooked at fires so far
  };
}

export function addItem(player, id, n) {
  player.inv[id] = (player.inv[id] || 0) + n;
}

export function takeItem(player, id, n) {
  if ((player.inv[id] || 0) < n) return false;
  player.inv[id] -= n;
  return true;
}

export function updatePlayer(player, input, dt, state, sfx) {
  const world = state.world;
  player.swingCd = Math.max(0, player.swingCd - dt);
  player.swing = Math.max(0, player.swing - dt * 3.2);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);

  // --- movement: WASD/arrows, blocked by water and by nodes/structures ---
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(mx, my);
  player.moving = len > 0;
  if (len > 0) {
    mx /= len; my /= len;
    player.angle = Math.atan2(my, mx);
    const step = PLAYER_SPEED * dt;
    const nx = player.x + mx * step, ny = player.y + my * step;
    const blocked = (x, y) => !isWalkable(world, x, y, PLAYER_RADIUS)
      || world.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < PLAYER_RADIUS + 15)
      || world.structures.some((s) => Math.hypot(s.x - x, s.y - y) < PLAYER_RADIUS + 18);
    if (!blocked(nx, player.y)) player.x = nx;
    if (!blocked(player.x, ny)) player.y = ny;
    player.steps += step;
    if (Math.floor(player.steps / 90) !== Math.floor((player.steps - step) / 90)) sfx('step');
  }

  // --- hunger and health: the slow clock that makes gathering urgent ---
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN * dt);
  if (player.hunger <= 0) {
    player.health = Math.max(0, player.health - HUNGER_STARVE * dt);
  } else if (player.hunger > 60 && player.health < 100) {
    player.health = Math.min(100, player.health + HEALTH_REGEN * dt);
  }

  // --- gathering: hold E (or hold the mouse) near a node to work it ---
  const wantGather = input.gather || input.mouseHeld;
  const node = nearestNode(world, player.x, player.y, GATHER_RANGE);
  if (wantGather && node && player.swingCd <= 0) {
    if (!player.gather || player.gather.node !== node) {
      player.gather = { node, progress: 0 };
    }
    const rate = player.hasAxe ? 1.9 : 1.0;
    player.gather.progress += dt * rate;
    const need = node.kind === 'tree' ? 1.6 : node.kind === 'rock' ? 2.0 : 0.7;
    if (Math.floor(player.gather.progress * 4) !== Math.floor((player.gather.progress - dt * rate) * 4)) {
      sfx(node.kind === 'tree' ? 'chop' : node.kind === 'rock' ? 'mine' : 'pick');
    }
    if (player.gather.progress >= need) {
      harvestNode(player, node, state, sfx);
      player.gather = null;
    }
  } else if (!wantGather) {
    player.gather = null;
  }

  // --- attack: a click swings the axe (or a bare hand) at what is near ---
  if (input.attack && player.swingCd <= 0) {
    player.swingCd = 0.45;
    player.swing = 1;
    sfx(player.hasAxe ? 'swing' : 'swing');
    swingHit(player, state, sfx);
  }
  input.attack = false;
}

function harvestNode(player, node, state, sfx) {
  node.hp -= 1;
  for (const [id, n] of Object.entries(node.yields)) addItem(player, id, n);
  const gained = Object.entries(node.yields).map(([id, n]) => `+${n} ${id}`).join(' ');
  state.events.push({ type: 'gathered', text: gained, x: node.x, y: node.y });
  sfx('pickup');
  if (node.hp <= 0) {
    const i = state.world.nodes.indexOf(node);
    if (i >= 0) state.world.nodes.splice(i, 1);
    state.events.push({ type: 'cleared', text: `${node.label.replace(/^(Chop|Mine|Pick|Gather) /, '')} cleared`, x: node.x, y: node.y });
  }
}

function swingHit(player, state, sfx) {
  // Wolves inside the swing arc take a hit; nodes in front get worked too.
  let hitSomething = false;
  for (const wolf of [...state.wolves]) {
    const d = Math.hypot(wolf.x - player.x, wolf.y - player.y);
    if (d > ATTACK_RANGE + 18) continue;
    let da = Math.atan2(wolf.y - player.y, wolf.x - player.x) - player.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > ATTACK_ARC / 2) continue;
    hitSomething = true;
    const alive = state.damageWolf(wolf, player.hasAxe ? 1 : 1, state);
    if (!alive) {
      const i = state.wolves.indexOf(wolf);
      if (i >= 0) state.wolves.splice(i, 1);
      addItem(player, 'meat', 2);
      state.events.push({ type: 'gathered', text: '+2 meat', x: wolf.x, y: wolf.y });
    }
    sfx('hit');
  }
  if (!hitSomething) {
    const node = nearestNode(state.world, player.x, player.y, ATTACK_RANGE + 20);
    if (node) {
      player.gather = { node, progress: (player.gather?.node === node ? player.gather.progress : 0) + 0.55 };
      if (player.gather.progress >= (node.kind === 'tree' ? 1.6 : node.kind === 'rock' ? 2.0 : 0.7)) {
        harvestNode(player, node, state, sfx);
        player.gather = null;
      }
    }
  }
}

export function eatBerry(player, state, sfx) {
  if (!takeItem(player, 'berry', 1)) return false;
  player.hunger = Math.min(100, player.hunger + 25);
  state.events.push({ type: 'ate', text: 'Ate a berry  +25 hunger' });
  sfx('eat');
  return true;
}

export function cookMeat(player, state, sfx) {
  const fire = nearestStructure(state.world, 'campfire', player.x, player.y, 130);
  if (!fire || !fire.lit) return 'no-fire';
  if (!takeItem(player, 'meat', 1)) return 'no-meat';
  player.hunger = Math.min(100, player.hunger + 30);
  player.cooked += 1;
  state.events.push({ type: 'ate', text: 'Cooked meat  +30 hunger' });
  sfx('cook');
  return 'ok';
}

export function sleepInShelter(player, state, sfx) {
  const shelter = nearestStructure(state.world, 'shelter', player.x, player.y, 120);
  if (!shelter) return false;
  player.health = Math.min(100, player.health + 40);
  player.hunger = Math.max(0, player.hunger - 15);
  state.time = 0.02; // sleep until dawn
  state.nightSpawned = false;
  state.wolves.length = 0;
  state.events.push({ type: 'slept', text: 'You slept in your shelter — dawn breaks' });
  sfx('sleep');
  return true;
}
