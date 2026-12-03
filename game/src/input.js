// Keyboard input for RAINLINE GP: arrows or WASD to drive, 1 to pit, 2 to push
// on, R to restart, M to mute. One object holds the live key state; the game
// loop reads it every step, so holding a key is smooth and releasing it stops.

const KEYS = new Set();

export function attachInput() {
  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    KEYS.add(event.key.toLowerCase());
  });
  window.addEventListener('keyup', (event) => {
    KEYS.delete(event.key.toLowerCase());
  });
  window.addEventListener('blur', () => KEYS.clear());
}

function down(...names) {
  return names.some((n) => KEYS.has(n));
}

// The driving input for this step: throttle 0/1, brake 0/1, steer -1..1.
export function readDrivingInput() {
  return {
    throttle: down('arrowup', 'w') ? 1 : 0,
    brake: down('arrowdown', 's') ? 1 : 0,
    steer: (down('arrowleft', 'a') ? -1 : 0) + (down('arrowright', 'd') ? 1 : 0),
  };
}

export function pressedOnce(key) {
  if (!KEYS.has(key)) return false;
  KEYS.delete(key);
  return true;
}
