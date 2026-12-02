// NOVA HARVEST — tuning, palette and copy in one place.
//
// The playfield is a fixed 1280x480 logical stage (the screenshot size). The
// renderer scales it to the window, so no rule below depends on the screen.
export const FIELD = { width: 1280, height: 480, dockY: 436 };

/** Fixed simulation step, seconds: 60 updates a second at any display rate. */
export const STEP = 1 / 60;

/** The last wave. Wave 7 is the final wave: a slag storm, and the score there is the best. */
export const WAVES = 7;
/** Seconds of falling per wave, then a 6-second shop break (none after wave 7). */
export const WAVE_SECONDS = 40;
export const SHOP_SECONDS = 6;

export const SKIFF = {
  width: 84,
  height: 22,
  speed: 620,
};

export const HULLS = 3;
export const CARGO_MAX = 10;

/** Heat: slag hits add it, venting removes it. At 100 the skiff overloads and loses a hull. */
export const HEAT = {
  max: 100,
  slagHit: 25,
  overloadReset: 40,
  ventCost: 25,
  ventAmount: 40,
  coreCooling: 15,
};

/** Points: a mote pays 10 times the combo at the moment it is caught. */
export const MOTE = { radius: 10, points: 10, bankBonus: 25 };
export const CORE = { radius: 13, points: 50 };
export const SLAG = { radius: 12, nearMiss: 5, nearMissRange: 26 };

export const COMBO_MAX = 8;

/** Spawn tuning per wave: the interval shrinks, fall speed grows, slag share grows. */
export const SPAWN = {
  moteInterval: 0.52,
  moteIntervalScale: 0.9,
  minMoteInterval: 0.26,
  slagInterval: 1.15,
  slagIntervalScale: 0.86,
  minSlagInterval: 0.42,
  fallSpeed: 170,
  fallSpeedPerWave: 26,
  fallJitter: 60,
};

/** The shop between waves: three priced choices, each with a real score cost. */
export const SHOP = [
  { key: '1', id: 'repair', name: 'REPAIR HULL', cost: 100, desc: '+1 hull (max 3)' },
  { key: '2', id: 'coolant', name: 'COOLANT FLUSH', cost: 150, desc: 'heat to 0 + shield 1 hit' },
  { key: '3', id: 'magnet', name: 'MAGNET COIL', cost: 200, desc: 'catch radius +40% next wave' },
];

/** How many falling things can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 96;

export const PALETTE = {
  backdrop: '#0a0e1a',
  skyTop: '#131a33',
  skyBottom: '#0a0e1a',
  stars: '#cdd7ff',
  dock: '#1d2b4d',
  dockEdge: '#3d6df2',
  skiff: '#37e0c8',
  skiffGlow: '#0e5f56',
  mote: '#ffd23f',
  moteCore: '#ff9d3f',
  core: '#4fc3f7',
  slag: '#ff4b3e',
  slagGlow: '#7a130c',
  panel: '#141b30',
  panelEdge: '#3d6df2',
  text: '#f2f5ff',
  muted: '#93a0c4',
  danger: '#ff6b5e',
  gold: '#ffd23f',
  ok: '#5ee6a8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'nova-harvest.best';
