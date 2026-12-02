// NOVA HARVEST rules and state, with no drawing and no browser in it: the skiff,
// the pool of falling motes, cores and slag, spawning, collisions, score, hulls,
// heat, cargo, waves and the shop. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about
// screens or sound. Nothing here allocates after createWorld returns.
//
// Scoring (every point is accounted for in the receipt):
//   score = motePoints + corePoints + bankPoints + nearMissPoints - ventCosts - shopSpent
// A mote pays 10 x combo when caught; a core pays 50 and cools 15 heat; banking
// cargo pays 25 per unit at the dock; a slag near-miss pays 5; venting costs 25.
import {
  CARGO_MAX, COMBO_MAX, CORE, FIELD, HEAT, HULLS, MOTE, POOL_SIZE, SHOP,
  SHOP_SECONDS, SKIFF, SLAG, SPAWN, WAVES, WAVE_SECONDS,
} from './config.js';

export const KIND_MOTE = 0;
export const KIND_CORE = 1;
export const KIND_SLAG = 2;

export const EVENT_CATCH = 1;
export const EVENT_CORE = 2;
export const EVENT_HIT = 4;
export const EVENT_BANK = 8;
export const EVENT_OVER = 16;
export const EVENT_WAVE = 32;
export const EVENT_SHOP = 64;
export const EVENT_VENT = 128;
export const EVENT_OVERLOAD = 256;
export const EVENT_NEAR_MISS = 512;

const DOCK = { x: 560, width: 160 };

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const state = {
    player: {
      x: FIELD.width / 2 - SKIFF.width / 2,
      y: FIELD.dockY - SKIFF.height - 6,
      width: SKIFF.width,
      height: SKIFF.height,
      invulnerable: 0,
      shield: false,
    },
    items: [],
    phase: 'play', // 'play' | 'shop' | 'over'
    score: 0,
    combo: 0,
    cargo: 0,
    hulls: HULLS,
    heat: 0,
    wave: 1,
    waveTime: WAVE_SECONDS,
    shopTime: 0,
    shopChoice: null,
    dockTime: 0,
    magnetWave: 0,
    surgeDone: false,
    cargoFullNoted: false,
    // Receipt counters: every point the score holds is one of these.
    motesCaught: 0,
    coresCaught: 0,
    banked: 0,
    closeCalls: 0,
    vents: 0,
    slagHits: 0,
    overloads: 0,
    missed: 0,
    motePoints: 0,
    corePoints: 0,
    bankPoints: 0,
    nearMissPoints: 0,
    ventCosts: 0,
    shopSpent: 0,
    log: [],
  };
  for (let i = 0; i < POOL_SIZE; i += 1) {
    state.items.push({ active: false, kind: KIND_MOTE, x: 0, y: 0, r: 0, speed: 0, counted: false });
  }

  let moteTimer = 0.5;
  let slagTimer = 1.2;
  let coreTimer = 14;
  let attractSlagTimer = 3;

  function note(text) {
    state.log.push(text);
    if (state.log.length > 4) state.log.shift();
  }

  function spawn(kind) {
    for (let i = 0; i < state.items.length; i += 1) {
      const item = state.items[i];
      if (item.active) continue;
      const speed = SPAWN.fallSpeed + SPAWN.fallSpeedPerWave * (state.wave - 1)
        + random() * SPAWN.fallJitter;
      item.active = true;
      item.kind = kind;
      item.r = kind === KIND_MOTE ? MOTE.radius : kind === KIND_CORE ? CORE.radius : SLAG.radius;
      item.x = item.r + random() * (FIELD.width - item.r * 2);
      item.y = -item.r * 2;
      item.speed = speed * (kind === KIND_SLAG && state.wave === WAVES ? 1.5 : 1);
      item.counted = false;
      return;
    }
  }

  function spawnTimers(dt) {
    moteTimer -= dt;
    if (moteTimer <= 0) {
      spawn(KIND_MOTE);
      const interval = Math.max(
        SPAWN.minMoteInterval,
        SPAWN.moteInterval * Math.pow(SPAWN.moteIntervalScale, state.wave - 1),
      );
      moteTimer = interval * (0.7 + random() * 0.6);
    }
    slagTimer -= dt;
    if (slagTimer <= 0) {
      spawn(KIND_SLAG);
      // Final-wave slag storm: two rocks per tick, faster and more often.
      if (state.wave === WAVES) spawn(KIND_SLAG);
      let interval = Math.max(
        SPAWN.minSlagInterval,
        SPAWN.slagInterval * Math.pow(SPAWN.slagIntervalScale, state.wave - 1),
      );
      if (state.wave === WAVES) interval *= 0.35;
      slagTimer = interval * (0.7 + random() * 0.6);
    }
    coreTimer -= dt;
    if (coreTimer <= 0) {
      spawn(KIND_CORE);
      coreTimer = 13 + random() * 8;
    }
  }

  function loseHull(cause) {
    state.hulls -= 1;
    state.combo = 0;
    state.player.invulnerable = 1.5;
    if (cause === 'slag') state.slagHits += 1;
    if (cause === 'overload') state.overloads += 1;
    note(`${cause === 'slag' ? 'SLAG HIT' : 'OVERLOAD'} -1 HULL (${state.hulls} LEFT)`);
    if (state.hulls <= 0) {
      state.hulls = 0;
      state.phase = 'over';
      return EVENT_OVER;
    }
    return 0;
  }

  function bankCargo() {
    if (state.cargo === 0) return 0;
    const paid = state.cargo * MOTE.bankBonus;
    state.bankPoints += paid;
    state.score += paid;
    state.banked += state.cargo;
    note(`BANKED ${state.cargo} CARGO +${paid}`);
    state.cargo = 0;
    state.dockTime = 0;
    state.cargoFullNoted = false;
    return EVENT_BANK;
  }

  function catchItem(item) {
    if (item.kind === KIND_MOTE) {
      state.combo = Math.min(state.combo + 1, COMBO_MAX);
      const paid = MOTE.points * state.combo;
      state.motePoints += paid;
      state.score += paid;
      state.motesCaught += 1;
      if (state.cargo < CARGO_MAX) {
        state.cargo += 1;
        state.cargoFullNoted = false;
      } else if (!state.cargoFullNoted) {
        state.cargoFullNoted = true;
        note('CARGO FULL — DOCK TO BANK');
      }
      return EVENT_CATCH;
    }
    if (item.kind === KIND_CORE) {
      state.corePoints += CORE.points;
      state.score += CORE.points;
      state.coresCaught += 1;
      state.heat = Math.max(0, state.heat - HEAT.coreCooling);
      note(`CORE +${CORE.points}  HEAT -${HEAT.coreCooling}`);
      return EVENT_CORE;
    }
    return 0;
  }

  function hitSlag(item) {
    if (state.player.shield) {
      state.player.shield = false;
      state.player.invulnerable = 1.5;
      note('SHIELD ABSORBED SLAG');
      return EVENT_HIT;
    }
    state.heat = Math.min(HEAT.max, state.heat + HEAT.slagHit);
    let events = EVENT_HIT;
    events |= loseHull('slag');
    if (state.heat >= HEAT.max) {
      state.heat = HEAT.overloadReset;
      events |= EVENT_OVERLOAD;
      events |= loseHull('overload');
    }
    return events;
  }

  /** Vent heat: costs 25 score, cools 40. Refused when the score cannot pay. */
  function vent() {
    if (state.phase !== 'play' || state.heat <= 0) return 0;
    if (state.score < HEAT.ventCost) {
      note(`VENT DENIED — NEED ${HEAT.ventCost} PTS`);
      return 0;
    }
    state.score -= HEAT.ventCost;
    state.ventCosts += HEAT.ventCost;
    state.vents += 1;
    state.heat = Math.max(0, state.heat - HEAT.ventAmount);
    note(`VENT -${HEAT.ventAmount} HEAT (-${HEAT.ventCost} PTS)`);
    return EVENT_VENT;
  }

  /** Buy one shop item, once per intermission. Returns the event flags. */
  function buy(choice) {
    if (state.phase !== 'shop' || state.shopChoice !== null) return 0;
    const item = SHOP.find((s) => s.key === choice);
    if (!item) return 0;
    state.shopChoice = item.id;
    if (state.score < item.cost) {
      note(`${item.name} DENIED — NEED ${item.cost} PTS`);
      state.shopChoice = null;
      return 0;
    }
    state.score -= item.cost;
    state.shopSpent += item.cost;
    if (item.id === 'repair') {
      state.hulls = Math.min(HULLS, state.hulls + 1);
      note(`REPAIR +1 HULL (-${item.cost} PTS)`);
    } else if (item.id === 'coolant') {
      state.heat = 0;
      state.player.shield = true;
      note(`COOLANT: HEAT 0 + SHIELD (-${item.cost} PTS)`);
    } else if (item.id === 'magnet') {
      state.magnetWave = state.wave + 1;
      note(`MAGNET COIL ARMED (-${item.cost} PTS)`);
    }
    return EVENT_SHOP;
  }

  function endWave() {
    bankCargo();
    if (state.wave >= WAVES) {
      state.phase = 'over';
      note(`HARVEST COMPLETE — WAVE ${WAVES}/${WAVES}`);
      return EVENT_OVER;
    }
    state.phase = 'shop';
    state.shopTime = SHOP_SECONDS;
    state.shopChoice = null;
    note(`WAVE ${state.wave} CLEAR — SHOP OPEN`);
    return EVENT_WAVE;
  }

  function stepItems(dt, events) {
    const player = state.player;
    const magnet = state.magnetWave === state.wave;
    // The magnet widens the catch for motes and cores only: slag still uses the
    // skiff's true half-width, so buying the coil never makes a hit more likely.
    const catchHalf = player.width / 2 + (magnet ? player.width * 0.2 : 0);
    const slagHalf = player.width / 2 - 4;
    for (let i = 0; i < state.items.length; i += 1) {
      const item = state.items[i];
      if (!item.active) continue;
      item.y += item.speed * dt;
      const centreX = player.x + player.width / 2;
      const half = item.kind === KIND_SLAG ? slagHalf : catchHalf;
      const overlapX = item.x > centreX - half && item.x < centreX + half;
      const overlapY = item.y + item.r > player.y && item.y - item.r < player.y + player.height;
      if (overlapX && overlapY) {
        item.active = false;
        if (item.kind === KIND_SLAG) {
          if (player.invulnerable <= 0) events |= hitSlag(item);
        } else {
          events |= catchItem(item);
        }
        continue;
      }
      // A slag that slips past the skiff close by pays a near-miss bonus, once.
      if (item.kind === KIND_SLAG && !item.counted && item.y > player.y + player.height) {
        item.counted = true;
        if (Math.abs(item.x - centreX) < player.width / 2 + SLAG.nearMissRange) {
          state.nearMissPoints += SLAG.nearMiss;
          state.score += SLAG.nearMiss;
          state.closeCalls += 1;
          events |= EVENT_NEAR_MISS;
        }
      }
      if (item.y - item.r > FIELD.height) {
        item.active = false;
        if (item.kind === KIND_MOTE) {
          state.missed += 1;
          state.combo = 0;
        }
      }
    }
    return events;
  }

  function stepDock(dt) {
    const player = state.player;
    const centreX = player.x + player.width / 2;
    const onDock = centreX > DOCK.x && centreX < DOCK.x + DOCK.width
      && player.y + player.height >= FIELD.dockY - 6;
    if (onDock && state.cargo > 0) {
      state.dockTime += dt;
      if (state.dockTime >= 0.8) return bankCargo();
    } else {
      state.dockTime = 0;
    }
    return 0;
  }

  return {
    state,
    DOCK,
    /** End the shop early (Space): the next wave starts at once. */
    skipShop() {
      if (state.phase === 'shop') state.shopTime = 0;
    },
    /** Buy from the shop outside a step (mouse click on a shop row). */
    buyNow(key) {
      buy(key);
    },
    /** Reset to a fresh run. */
    reset() {
      state.score = 0;
      state.combo = 0;
      state.cargo = 0;
      state.hulls = HULLS;
      state.heat = 0;
      state.wave = 1;
      state.waveTime = WAVE_SECONDS;
      state.phase = 'play';
      state.shopTime = 0;
      state.shopChoice = null;
      state.dockTime = 0;
      state.magnetWave = 0;
      state.surgeDone = false;
      state.cargoFullNoted = false;
      state.player.x = FIELD.width / 2 - SKIFF.width / 2;
      state.player.invulnerable = 0;
      state.player.shield = false;
      state.motesCaught = 0;
      state.coresCaught = 0;
      state.banked = 0;
      state.closeCalls = 0;
      state.vents = 0;
      state.slagHits = 0;
      state.overloads = 0;
      state.missed = 0;
      state.motePoints = 0;
      state.corePoints = 0;
      state.bankPoints = 0;
      state.nearMissPoints = 0;
      state.ventCosts = 0;
      state.shopSpent = 0;
      state.log = [];
      moteTimer = 0.5;
      slagTimer = 1.2;
      coreTimer = 14;
      for (const item of state.items) item.active = false;
      note('LAUNCH — WAVE 1/7');
    },
    /** One fixed step. `direction` -1/0/1, `ventPressed` and `shopKey` one-shot. */
    step(dt, direction, ventPressed, shopKey, attract) {
      let events = 0;
      const player = state.player;
      if (player.invulnerable > 0) player.invulnerable -= dt;
      if (attract) {
        // Title screen: motes drift down, a little slag for colour, nothing
        // scores, nothing hurts.
        moteTimer -= dt;
        if (moteTimer <= 0) {
          spawn(KIND_MOTE);
          moteTimer = 0.45;
        }
        attractSlagTimer -= dt;
        if (attractSlagTimer <= 0) {
          spawn(KIND_SLAG);
          attractSlagTimer = 3.2;
        }
        for (const item of state.items) {
          if (item.active) {
            item.y += item.speed * 0.5 * dt;
            if (item.y - item.r > FIELD.height) item.active = false;
          }
        }
        return 0;
      }
      if (state.phase === 'over') return 0;
      if (state.phase === 'shop') {
        if (shopKey) events |= buy(shopKey);
        state.shopTime -= dt;
        if (state.shopTime <= 0) {
          state.wave += 1;
          state.waveTime = WAVE_SECONDS;
          state.phase = 'play';
          state.surgeDone = false;
          moteTimer = 0.4;
          slagTimer = 1.0;
          note(`WAVE ${state.wave}/${WAVES} — ${state.wave === WAVES ? 'FINAL: SLAG STORM' : 'GO'}`);
          events |= EVENT_WAVE;
        }
        return events;
      }
      // Play phase.
      player.x = clamp(
        player.x + direction * SKIFF.speed * dt,
        0,
        FIELD.width - player.width,
      );
      if (ventPressed) events |= vent();
      spawnTimers(dt);
      if (!state.surgeDone && state.waveTime <= WAVE_SECONDS / 2) {
        state.surgeDone = true;
        for (let i = 0; i < 3; i += 1) spawn(KIND_SLAG);
        note('SLAG SURGE INCOMING');
      }
      events = stepItems(dt, events);
      if (state.phase === 'over') return events | EVENT_OVER;
      events |= stepDock(dt);
      state.waveTime -= dt;
      if (state.waveTime <= 0) {
        state.waveTime = 0;
        events |= endWave();
      }
      return events;
    },
  };
}
