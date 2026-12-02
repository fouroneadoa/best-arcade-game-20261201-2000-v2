// The screenshot scenes behind ?shot=start|play|climax|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by a
// simple autopilot (look ahead each way the skiff could move, keep clear of slag,
// chase the lowest mote when that is safe), so every frame is what a real game
// really looks like and the same seed always gives the same frame. The four scenes
// are one arc: setup, mid-game, the late climax of the final wave, and the
// game-over receipt of a difficult run.
import { CARGO_MAX, FIELD, SKIFF, STEP } from './config.js';
import { EVENT_OVER, KIND_SLAG } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];
/** Extra room, each side, it keeps between the skiff and a slag rock. */
const MARGIN = 12;

/** Seconds until moving in `direction` runs the skiff into a slag rock; Infinity if never. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - player.width, Math.max(0, player.x + direction * SKIFF.speed * t));
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active || item.kind !== KIND_SLAG) continue;
      const y = item.y + item.speed * t;
      if (y + item.r > player.y && y - item.r < player.y + player.height
        && item.x + item.r > x - MARGIN && item.x - item.r < x + player.width + MARGIN) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest mote (or the centre); else the one hit last.
 *  With a full hold the pilot docks at BANK to cash the cargo in. */
function autopilot(world, horizon) {
  const state = world.state;
  const player = state.player;
  let targetX = FIELD.width / 2;
  if (state.cargo >= CARGO_MAX) {
    targetX = world.DOCK.x + 80; // full hold: dock to bank before catching more
  } else {
    let mote = null;
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (item.active && item.kind !== KIND_SLAG && (mote === null || item.y > mote.y)) mote = item;
    }
    targetX = mote === null ? FIELD.width / 2 : mote.x;
  }
  const centre = player.x + player.width / 2;
  const wanted = targetX > centre + 8 ? 1 : targetX < centre - 8 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let index = 0; index < DIRECTIONS.length && bestTime !== Infinity; index += 1) {
    const time = timeToHit(state, DIRECTIONS[index], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = DIRECTIONS[index];
    }
  }
  return best;
}

/** What the autopilot buys in the shop: repair a lost hull first, else a magnet coil. */
function shopPick(state) {
  if (state.hulls < 3 && state.score >= 100) return '1';
  if (state.score >= 200) return '3';
  return null;
}

/**
 * Play forward one step with the autopilot. `horizon` is how far ahead it looks:
 * a careful pilot (0.7) survives; a hurried one (0.25) is caught out once the slag
 * speeds up. `vent` lets it vent heat when it can pay; `buy` lets it shop.
 */
function autoStep(world, horizon, vent, buy) {
  const state = world.state;
  if (state.phase === 'shop') {
    return world.step(STEP, 0, false, buy ? shopPick(state) : null, false);
  }
  const ventNow = vent && state.heat >= 85 && state.score >= 25;
  return world.step(STEP, autopilot(world, horizon), ventNow, null, false);
}

/** Play until the start of `wave` (waves are 1-based), then `seconds` more into it. */
function playToWave(world, wave, seconds, horizon, vent, buy) {
  let guard = 0;
  while (world.state.phase !== 'over' && guard < 60000) {
    guard += 1;
    if (world.state.phase === 'play' && world.state.wave === wave && world.state.waveTime <= 40 - seconds) break;
    autoStep(world, horizon, vent, buy);
  }
  return world.state.phase === 'over';
}

/**
 * Set `world` to the named scene (start, play, climax or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'climax' && name !== 'end') {
    // Title: five seconds of drifting motes behind the panel.
    for (let index = 0; index < 5 / STEP; index += 1) world.step(STEP, 0, false, null, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Mid-game: careful pilot through waves 1-2, then 20 seconds into wave 3.
    playToWave(world, 3, 20, 0.7, true, true);
    return { screen: world.state.phase === 'over' ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'climax') {
    // Late climax: careful pilot to wave 7, then a hurried pilot into the storm until
    // the wave clock is nearly out or only one hull is left. Score shown is the best.
    playToWave(world, 7, 20, 0.7, true, true);
    let guard = 0;
    while (world.state.phase === 'play' && world.state.wave === 7 && guard < 60000) {
      guard += 1;
      if (world.state.waveTime <= 3 || world.state.hulls <= 1) break;
      autoStep(world, 0.12, true, true);
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // End: a hurried pilot that never vents and never shops — it is caught out, loses its
  // hulls, and the receipt shows a difficult run, not a perfect one.
  let guard = 0;
  while (world.state.phase !== 'over' && guard < 60000) {
    guard += 1;
    if (world.state.phase === 'shop') {
      world.step(STEP, 0, false, null, false);
      continue;
    }
    if (world.step(STEP, autopilot(world, 0.12), false, null, false) & EVENT_OVER) break;
  }
  return { screen: SCREEN_OVER, best: world.state.score };
}
