// input-controls.js — keyboard and mouse stick, throttle lever, toggles.
// One job: turn raw keys and pointer position into one controls object the
// physics reads. Arrows or WASD fly, R/F or Shift/Ctrl work the throttle,
// the mouse steers while held over the canvas, F-flaps live on G to avoid clash.

export function createInputControls(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouseSteer = false, mouseX = 0.5, mouseY = 0.5;

  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.ctrlKey && key === 'f') event.preventDefault(); // Ctrl is throttle-down here, not Find
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pressed.clear(); mouseSteer = false; });
  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = (event.clientX - rect.left) / rect.width;
    mouseY = (event.clientY - rect.top) / rect.height;
  });
  canvas.addEventListener('pointerdown', () => { mouseSteer = true; });
  window.addEventListener('pointerup', () => { mouseSteer = false; });

  const held = (...names) => names.some((name) => keys.has(name));

  return {
    readControls() {
      let roll = 0, pitch = 0, throttleDelta = 0;
      if (held('arrowleft', 'a')) roll -= 1;
      if (held('arrowright', 'd')) roll += 1;
      if (held('arrowup', 'w')) pitch -= 1;   // stick forward: nose down
      if (held('arrowdown', 's')) pitch += 1; // stick back: nose up
      if (held('shift', 'r')) throttleDelta += 1;
      if (held('control', 'f')) throttleDelta -= 1;
      if (mouseSteer) {
        roll = Math.max(-1, Math.min(1, (mouseX - 0.5) * 2.6));
        pitch = Math.max(-1, Math.min(1, (0.52 - mouseY) * 2.6));
      }
      return { roll, pitch, throttleDelta };
    },
    wasPressed(key) {
      if (pressed.has(key)) { pressed.delete(key); return true; }
      return false;
    },
    clearPressed() { pressed.clear(); },
  };
}
