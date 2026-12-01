// Emberfall Isle — the game loop: state, day and night, HUD, win and loss.
// Wires the modules together and owns nothing the other files do not already
// know how to do: this file is the clock and the switchboard.

import {
  DAY_LENGTH, NIGHT_START, NIGHT_END, RECIPES, ITEMS, SEED_DEFAULT,
} from './config.js';
import { generateWorld, nearestStructure } from './world.js';
import { makePlayer, updatePlayer, eatBerry, cookMeat, sleepInShelter } from './player.js';
import { spawnWolf, wolvesForNight, updateWolf, damageWolf } from './creatures.js';
import { craft, lightPyre } from './crafting.js';
import { makeRenderer, timeLabel, darknessAt } from './render.js';
import { makeInput } from './input.js';
import { playSound, ensureAudio } from './audio.js';
import { applyShot, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
const renderer = makeRenderer(canvas);
const input = makeInput(canvas);

export function newGame(seed) {
  const world = generateWorld(seed);
  const player = makePlayer(world.spawn);
  return {
    seed,
    world,
    player,
    wolves: [],
    time: 0.08,            // fraction of the day: 0 is dawn
    day: 1,
    elapsed: 0,
    started: false,
    paused: false,
    over: false,
    won: false,
    nightSpawned: false,
    pyreLitDay: 0,
    objectives: { axe: 'todo', fire: 'todo', shelter: 'todo', pyre: 'todo' },
    events: [],            // drained each frame into toasts and float texts
    damageWolf,
    hudDirty: true,
    shot: null,
  };
}

let state = newGame(SEED_DEFAULT);
let lastTs = 0;
let toastTimer = null;

window.__game = {
  get state() { return state; },
  newGame: (seed) => { state = newGame(seed ?? SEED_DEFAULT); syncHud(); },
};

// ---- HUD ----

const $ = (id) => document.getElementById(id);
const hud = $('hud');

function syncHud() {
  const p = state.player;
  $('health-fill').style.width = `${Math.max(0, p.health)}%`;
  $('hunger-fill').style.width = `${Math.max(0, p.hunger)}%`;
  $('health-num').textContent = Math.ceil(p.health);
  $('hunger-num').textContent = Math.ceil(p.hunger);
  $('day-label').textContent = `Day ${state.day}`;
  $('time-label').textContent = timeLabel(state.time);
  $('weather-label').textContent = state.world.weather.rain > 0.4 ? '🌧 Rain' : '';
  // Inventory slots, in a fixed order so the eye learns them.
  const order = ['wood', 'stone', 'flint', 'berry', 'meat', 'axe', 'torch'];
  const inv = $('inventory');
  inv.innerHTML = '';
  for (const id of order) {
    const n = p.inv[id] || 0;
    const div = document.createElement('div');
    div.className = 'slot' + (n === 0 ? ' empty' : '')
      + ((id === 'axe' && p.hasAxe) || (id === 'torch' && p.hasTorch) ? ' equipped' : '');
    div.innerHTML = `<div class="icon">${ITEMS[id].icon}</div><div class="name">${ITEMS[id].name}</div><div class="count">${n}</div>`;
    inv.appendChild(div);
  }
  // Crafting buttons with their costs; disabled when unaffordable.
  const bar = $('craft-bar');
  bar.innerHTML = '';
  for (const r of RECIPES) {
    const b = document.createElement('button');
    b.className = 'craft-btn';
    const cost = Object.entries(r.cost).map(([id, n]) => `${n} ${ITEMS[id].name}`).join(' + ');
    const afford = Object.entries(r.cost).every(([id, n]) => (p.inv[id] || 0) >= n);
    const owned = (r.id === 'axe' && p.hasAxe) || (r.id === 'torch' && p.hasTorch);
    b.disabled = !afford || owned;
    b.innerHTML = `<span class="key">${r.key}</span><span>${r.label}<br><span class="cost">${owned ? 'owned ✓' : cost}</span></span>`;
    b.title = r.desc;
    b.addEventListener('click', () => tryCraft(r.id));
    bar.appendChild(b);
  }
  // Objectives.
  for (const li of document.querySelectorAll('#objective-list li')) {
    const v = state.objectives[li.dataset.obj];
    li.classList.toggle('done', v === 'done' || v === 'lit');
    li.querySelector('.obj-state').textContent = v === 'done' || v === 'lit' ? '✔' : v === 'built' ? '◐' : '○';
  }
  // Gather progress ring.
  const g = p.gather;
  $('gather-ring').classList.toggle('hidden', !g);
  if (g) {
    const need = g.node.kind === 'tree' ? 1.6 : g.node.kind === 'rock' ? 2.0 : 0.7;
    $('gather-fill').style.width = `${Math.min(100, (g.progress / need) * 100)}%`;
    $('gather-label').textContent = `${g.node.label}…`;
  }
}

function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function hint() {
  const p = state.player;
  const nearPyre = nearestStructure(state.world, 'pyre', p.x, p.y, 130);
  const nearFire = nearestStructure(state.world, 'campfire', p.x, p.y, 130);
  const nearShelter = nearestStructure(state.world, 'shelter', p.x, p.y, 120);
  if (nearPyre && !nearPyre.lit && (p.hasTorch || state.world.structures.some((s) => s.kind === 'campfire' && s.lit))) {
    $('hint').textContent = 'Press F — light the signal pyre!';
  } else if (nearShelter && state.time > NIGHT_START) {
    $('hint').textContent = 'Press F — sleep in the shelter until dawn';
  } else if (nearFire && (p.inv.meat || 0) > 0) {
    $('hint').textContent = 'Press C — cook meat at the fire';
  } else if (state.time > NIGHT_START) {
    $('hint').textContent = 'Night — stay in the firelight, wolves hunt in the dark';
  } else {
    $('hint').textContent = 'WASD move · E gather · click attack';
  }
}

// ---- actions ----

function tryCraft(id) {
  ensureAudio();
  const res = craft(state.player, id, state, playSound);
  if (!res.ok) {
    if (res.why === 'need') toast(`Need ${res.missing.join(', ')}`);
    else if (res.why === 'already-have') toast('Already have one');
    return;
  }
  toast(`${res.recipe.label} ✓`);
  state.hudDirty = true;
}

function tryInteract() {
  const p = state.player;
  const pyre = nearestStructure(state.world, 'pyre', p.x, p.y, 130);
  if (pyre && !pyre.lit) {
    const res = lightPyre(p, state, playSound);
    if (res.ok) { toast('The signal pyre burns! Survive until dawn!'); state.pyreLitDay = state.day; }
    else if (res.why === 'no-flame') toast('You need a torch or a lit campfire to light it');
    return;
  }
  const shelter = nearestStructure(state.world, 'shelter', p.x, p.y, 120);
  if (shelter && state.time > NIGHT_START) {
    sleepInShelter(p, state, playSound);
    toast('You slept until dawn');
    state.hudDirty = true;
  }
}

input.onKey = (code) => {
  if (!state.started || state.over) return;
  if (code === 'KeyP' || code === 'Escape') {
    state.paused = !state.paused;
    toast(state.paused ? 'Paused' : 'Back to it');
    return;
  }
  if (state.paused) return;
  const recipe = RECIPES.find((r) => r.key === code.slice(-1) && code.startsWith('Digit'));
  if (recipe) { tryCraft(recipe.id); return; }
  if (code === 'KeyQ') {
    if (eatBerry(state.player, state, playSound)) state.hudDirty = true;
    else toast('No berries — pick some from a bush');
  }
  if (code === 'KeyC') {
    const res = cookMeat(state.player, state, playSound);
    if (res === 'no-fire') toast('Stand by a lit campfire to cook');
    else if (res === 'no-meat') toast('No raw meat — hunt a wolf');
    else state.hudDirty = true;
  }
  if (code === 'KeyF') tryInteract();
  if (code === 'KeyM') { /* reserved: mute toggle wired below */ }
};

// ---- day, night and weather ----

function advanceDayNight(dt) {
  const prev = state.time;
  state.time += dt / DAY_LENGTH;
  if (state.time >= 1) {
    state.time -= 1;
    state.day += 1;
    state.nightSpawned = false;
    if (state.pyreLitDay > 0) return winGame(); // the rescue boat came at dawn
    toast(`Day ${state.day} — the island wakes`);
  }
  // Dusk: the wolves come out.
  if (!state.nightSpawned && prev < NIGHT_START && state.time >= NIGHT_START) {
    state.nightSpawned = true;
    const n = wolvesForNight(state.day);
    let spawned = 0;
    for (let i = 0; i < n; i++) {
      const w = spawnWolf(state.world, Math.random, state.player);
      if (w) { state.wolves.push(w); spawned++; }
    }
    if (spawned > 0) {
      toast(`Night falls — ${spawned} shadow ${spawned === 1 ? 'wolf' : 'wolves'} on the hunt`);
      playSound('growl');
    }
  }
  // Dawn: surviving wolves slink back into the forest.
  if (prev < NIGHT_END && state.time >= NIGHT_END && state.wolves.length > 0) {
    state.wolves.length = 0;
    toast('Dawn breaks — the wolves are gone');
  }
}

function updateWeather(dt) {
  const w = state.world.weather;
  w.timer -= dt;
  if (w.timer <= 0) {
    w.target = w.target > 0.3 ? 0 : 0.5 + Math.random() * 0.5;
    w.timer = 25 + Math.random() * 40;
  }
  w.rain += (w.target - w.rain) * dt * 0.2;
}

// ---- end states ----

function winGame() {
  state.won = true;
  state.over = true;
  playSound('win');
  showEnd('🌅 Rescued!',
    'At dawn a fishing boat spots your pyre\'s smoke and takes you home. You survived Emberfall Isle.',
    `Days survived: ${state.day} · Meat cooked: ${state.player.cooked}`);
}

function loseGame() {
  state.over = true;
  playSound('lose');
  showEnd('💀 The island keeps you',
    state.player.health <= 0 && state.player.hunger <= 0
      ? 'Hunger and the cold took you before the wolves could.'
      : 'Your strength gave out on Emberfall Isle.',
    `You survived ${state.day - 1} full day${state.day - 1 === 1 ? '' : 's'} · Try again — gather first, build before dark.`);
}

function showEnd(title, text, stats) {
  $('end-title').textContent = title;
  $('end-text').textContent = text;
  $('end-stats').textContent = stats;
  $('end-overlay').classList.remove('hidden');
}

// ---- main loop ----

function drainEvents() {
  for (const ev of state.events) {
    if (ev.type === 'gathered' || ev.type === 'built' || ev.type === 'cleared') {
      renderer.addFloatText(ev.x ?? state.player.x, ev.y ?? state.player.y, ev.text);
    }
    if (ev.type === 'ate' || ev.type === 'slept' || ev.type === 'lit' || ev.type === 'crafted') {
      toast(ev.text);
    }
  }
  state.events.length = 0;
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  const now = ts / 1000;

  if (state.started && !state.paused && !state.over) {
    state.elapsed += dt;
    advanceDayNight(dt);
    if (state.over) { syncHud(); return; }
    updateWeather(dt);
    updatePlayer(state.player, input, dt, state, playSound);
    for (let i = state.wolves.length - 1; i >= 0; i--) {
      if (!updateWolf(state.wolves[i], dt, state, playSound)) state.wolves.splice(i, 1);
    }
    if (state.player.health <= 0) loseGame();
    drainEvents();
    hint();
    state.hudDirty = true;
  }
  renderer.render(state, now, dt);
  if (state.hudDirty) { syncHud(); state.hudDirty = false; }
  void darknessAt;
}

// ---- start / restart ----

$('start-btn').addEventListener('click', () => {
  ensureAudio();
  $('overlay').classList.add('hidden');
  hud.classList.remove('hidden');
  state.started = true;
  state.hudDirty = true;
  toast('You wash up on Emberfall Isle — gather before dark');
});

$('again-btn').addEventListener('click', () => {
  state = newGame(state.seed);
  $('end-overlay').classList.add('hidden');
  hud.classList.remove('hidden');
  state.started = true;
  state.hudDirty = true;
});

// A screenshot preset from the URL starts the game already staged.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot && SHOT_NAMES.includes(shot)) {
  $('overlay').classList.add('hidden');
  hud.classList.remove('hidden');
  applyShot(state, shot);
  syncHud();
}

requestAnimationFrame(frame);
