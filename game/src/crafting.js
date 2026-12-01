// Emberfall Isle — crafting: turning gathered stock into tools and shelter.
// Recipes live in config.js; this file checks them, spends them, and places
// the structures they build.

import { RECIPES } from './config.js';
import { addStructure } from './world.js';
import { takeItem, addItem } from './player.js';

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function canAfford(player, recipe) {
  return Object.entries(recipe.cost).every(([id, n]) => (player.inv[id] || 0) >= n);
}

export function missingFor(player, recipe) {
  return Object.entries(recipe.cost)
    .filter(([id, n]) => (player.inv[id] || 0) < n)
    .map(([id, n]) => `${n - (player.inv[id] || 0)} ${id}`);
}

export function craft(player, recipeId, state, sfx) {
  const recipe = recipeById(recipeId);
  if (!recipe) return { ok: false, why: 'no-recipe' };
  if (recipe.kind === 'tool' && ((recipeId === 'axe' && player.hasAxe) || (recipeId === 'torch' && player.hasTorch))) {
    return { ok: false, why: 'already-have' };
  }
  if (!canAfford(player, recipe)) {
    return { ok: false, why: 'need', missing: missingFor(player, recipe) };
  }
  for (const [id, n] of Object.entries(recipe.cost)) takeItem(player, id, n);

  if (recipe.kind === 'tool') {
    if (recipeId === 'axe') { player.hasAxe = true; addItem(player, 'axe', 1); state.objectives.axe = 'done'; }
    if (recipeId === 'torch') { player.hasTorch = true; addItem(player, 'torch', 1); }
    state.events.push({ type: 'crafted', text: `Crafted ${recipe.label.replace('Craft ', '')}` });
  } else {
    // Structures go down just in front of the player, on walkable ground.
    const px = player.x + Math.cos(player.angle) * 56;
    const py = player.y + Math.sin(player.angle) * 56;
    addStructure(state.world, recipeId, px, py);
    state.events.push({ type: 'built', text: `Built ${recipe.label.replace('Build ', '')}`, x: px, y: py });
    if (recipeId === 'pyre') state.objectives.pyre = 'built';
    if (recipeId === 'campfire') state.objectives.fire = 'done';
    if (recipeId === 'shelter') state.objectives.shelter = 'done';
  }
  sfx('craft');
  return { ok: true, recipe };
}

// Lighting the signal pyre is the win condition: it only burns at night,
// and the rescue boat comes with the dawn that follows.
export function lightPyre(player, state, sfx) {
  const pyre = state.world.structures.find((s) => s.kind === 'pyre' && !s.lit);
  if (!pyre) return { ok: false, why: 'no-pyre' };
  if (Math.hypot(pyre.x - player.x, pyre.y - player.y) > 130) {
    return { ok: false, why: 'too-far' };
  }
  if (!player.hasTorch && !state.world.structures.some((s) => s.kind === 'campfire' && s.lit)) {
    return { ok: false, why: 'no-flame' };
  }
  pyre.lit = true;
  state.objectives.pyre = 'lit';
  state.events.push({ type: 'lit', text: 'The signal pyre is lit! Survive until dawn!' });
  sfx('flare');
  return { ok: true };
}
