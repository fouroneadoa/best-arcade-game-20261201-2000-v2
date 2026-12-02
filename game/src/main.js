// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, shop,
// paused and game over. Space vents heat while playing and starts the game
// elsewhere; the mouse steers the skiff and clicks the shop's rows.
//
// ?seed=N fixes the falling pattern. ?shot=start|play|climax|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot, with the scene's numbers on
// window.__shotInfo for checking.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BANK, EVENT_CORE, EVENT_CATCH, EVENT_HIT, EVENT_OVER, EVENT_VENT, EVENT_WAVE } from './world.js';
import { ACTION_CLICK, ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SHOP, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** The staged scene's numbers, for checking the screenshots add up. */
function shotInfo() {
  const s = world.state;
  return {
    seed,
    shot,
    screen: s.phase,
    score: s.score,
    wave: s.wave,
    hulls: s.hulls,
    heat: Math.round(s.heat),
    combo: s.combo,
    cargo: s.cargo,
    motesCaught: s.motesCaught,
    coresCaught: s.coresCaught,
    banked: s.banked,
    closeCalls: s.closeCalls,
    vents: s.vents,
    slagHits: s.slagHits,
    overloads: s.overloads,
    missed: s.missed,
    motePoints: s.motePoints,
    corePoints: s.corePoints,
    bankPoints: s.bankPoints,
    nearMissPoints: s.nearMissPoints,
    ventCosts: s.ventCosts,
    shopSpent: s.shopSpent,
    checks: renderer.auditChecks(s).filter(Boolean).length,
    checksTotal: renderer.auditChecks(s).length,
    log: [...s.log],
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      window.__shotInfo = shotInfo();
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. 3 hulls. Wave 1 of 7.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    audio.over();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** Steer: arrow keys win; otherwise the skiff follows the pointer. */
  function steer() {
    const keys = input.direction();
    if (keys !== 0) return keys;
    const px = input.pointerX();
    if (px === null) return 0;
    const field = renderer.fieldPoint(px, 0);
    if (field === null) return 0;
    const centre = world.state.player.x + world.state.player.width / 2;
    return field.x > centre + 6 ? 1 : field.x < centre - 6 ? -1 : 0;
  }

  function handleActions() {
    const actions = input.takeActions();
    const shopKey = input.takeShopKey();
    const click = input.takeClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & (ACTION_CONFIRM | ACTION_CLICK)) startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM | ACTION_CLICK)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_SHOP) {
      if (actions & ACTION_CONFIRM) world.skipShop();
      if (click) {
        const field = renderer.fieldPoint(click.x, click.y);
        if (field) {
          const row = renderer.shopRowAt(field.x, field.y);
          if (row) world.buyNow(row);
        }
      }
      return;
    }
    // Play screen.
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function playSounds(events) {
    if (events & EVENT_CATCH) audio.catch();
    if (events & EVENT_CORE) audio.core();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_BANK) audio.bank();
    if (events & EVENT_VENT) audio.vent();
    if (events & EVENT_WAVE) audio.wave();
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, false, null, true);
      return;
    }
    const actions = input.takeActions();
    const ventPressed = (actions & ACTION_CONFIRM) !== 0;
    const shopKey = input.takeShopKey();
    const events = world.step(STEP, steer(), ventPressed, shopKey, false);
    playSounds(events);
    if (events & EVENT_HIT) {
      announce(world.state.hulls === 1 ? 'Hit. 1 hull left.' : `Hit. ${world.state.hulls} hulls left.`);
    }
    if (world.state.phase === 'shop' && screen === SCREEN_PLAY) {
      screen = SCREEN_SHOP;
      announce(`Wave ${world.state.wave} clear. Shop open.`);
    } else if (world.state.phase === 'play' && screen === SCREEN_SHOP) {
      screen = SCREEN_PLAY;
      announce(`Wave ${world.state.wave} of 7.`);
    }
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_SHOP) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_SHOP)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting slag fall unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Nova Harvest. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
