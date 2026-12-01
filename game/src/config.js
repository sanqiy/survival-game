// Emberfall Isle — tuning constants, item definitions and crafting recipes.
// One place for every number the rest of the game balances against.

export const TILE = 48;            // world tile size in pixels
export const WORLD_W = 64;         // island width in tiles
export const WORLD_H = 64;         // island height in tiles
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const DAY_LENGTH = 150;     // seconds of real time per full day/night cycle
export const NIGHT_START = 0.55;   // time-of-day fraction when dusk begins
export const NIGHT_END = 0.95;     // fraction when dawn breaks again

export const PLAYER_SPEED = 175;   // pixels per second
export const PLAYER_RADIUS = 16;
export const GATHER_RANGE = 78;    // how close the player must stand to gather
export const ATTACK_RANGE = 64;
export const ATTACK_ARC = 1.9;     // radians of the swing in front of the player

export const HUNGER_DRAIN = 100 / 240; // hunger points lost per second (empty in ~4 min)
export const HUNGER_STARVE = 4;        // health lost per second while starving
export const HEALTH_REGEN = 3;         // health regained per second while well fed
export const WOLF_DAMAGE = 12;
export const WOLF_SPEED = 132;
export const WOLF_HP = 3;              // axe hits to kill a wolf
export const WOLF_SAFE_RADIUS = 190;   // wolves will not enter a lit campfire's glow

export const ITEMS = {
  wood:  { name: 'Wood',  icon: '🪵' },
  stone: { name: 'Stone', icon: '🪶' },
  flint: { name: 'Flint', icon: '🔶' },
  berry: { name: 'Berry', icon: '🫐' },
  meat:  { name: 'Meat',  icon: '🍖' },
  axe:   { name: 'Axe',   icon: '🪓' },
  torch: { name: 'Torch', icon: '🔦' },
};

// Crafting recipes: key -> { label, cost, apply(state) effect }.
// Costs are item counts; tools (axe/torch) are one-off, structures place on the map.
export const RECIPES = [
  { key: '1', id: 'axe',     label: 'Craft axe',        cost: { wood: 2, stone: 1 }, kind: 'tool',
    desc: 'Chop twice as fast, fight wolves' },
  { key: '2', id: 'torch',   label: 'Craft torch',      cost: { wood: 1, flint: 1 }, kind: 'tool',
    desc: 'Light that keeps wolves back' },
  { key: '3', id: 'campfire', label: 'Build campfire',  cost: { wood: 5, stone: 3 }, kind: 'build',
    desc: 'Warmth, light, cook meat nearby' },
  { key: '4', id: 'shelter', label: 'Build shelter',    cost: { wood: 8 },           kind: 'build',
    desc: 'Sleep through the night, heal up' },
  { key: '5', id: 'pyre',    label: 'Build signal pyre', cost: { wood: 10, stone: 5 }, kind: 'build',
    desc: 'Light it at night to be rescued' },
];

export const SEED_DEFAULT = 20261130; // the island every new game washes up on
