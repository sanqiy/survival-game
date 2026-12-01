// Emberfall Isle — keyboard and mouse input, kept as plain state the
// player update reads each frame. Mouse position is in canvas pixels so the
// player can face the cursor and click to gather or attack.

export function makeInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    gather: false,           // E held
    mouseHeld: false,        // left button held (gather near a node)
    attack: false,           // a click this frame: swing once
    mouseX: 640, mouseY: 360,
    onKey: null,             // main.js hooks single-press keys here
  };

  const KEYMAP = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyE: 'gather',
  };

  window.addEventListener('keydown', (e) => {
    const mapped = KEYMAP[e.code];
    if (mapped) { input[mapped] = true; e.preventDefault(); }
    if (input.onKey) input.onKey(e.code, e);
  });
  window.addEventListener('keyup', (e) => {
    const mapped = KEYMAP[e.code];
    if (mapped) input[mapped] = false;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
    input.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    input.mouseHeld = true;
    input.attack = true;
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) input.mouseHeld = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}
