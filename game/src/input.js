// Keyboard and pointer input. Held keys give a steering direction; one-shot
// presses (start, vent, pause, shop choices) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never counted
// twice. The mouse steers too: the skiff follows the pointer's x while the
// pointer is down or moved.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_CLICK = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let left = false;
  let right = false;
  let actions = 0;
  let shopKey = null;
  let pointerX = null;
  let click = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') {
      if (!event.repeat) shopKey = event.code.slice(-1);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  window.addEventListener('blur', () => {
    left = false;
    right = false;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerX = event.clientX;
    click = { x: event.clientX, y: event.clientY };
    actions |= ACTION_CLICK;
  });
  target.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The pointer's x in CSS pixels, or null when the mouse has not moved yet. */
    pointerX() {
      return pointerX;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A shop key (1/2/3) pressed since the last call, or null. */
    takeShopKey() {
      const taken = shopKey;
      shopKey = null;
      return taken;
    },
    /** The last click position since the last call, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
