// Seed-robustness duel: the same staged scenes on seeds 11 and 23 must still
// show a hard climax (wave 7, hulls low) and a real game over — the design must
// not be seed-7 luck. Run: node seed-duel.mjs
import { createRandom } from './game/src/random.js';
import { createWorld } from './game/src/world.js';
import { stageShot } from './game/src/shots.js';

let failures = 0;
for (const seed of [11, 23]) {
  for (const scene of ['climax', 'end']) {
    const world = createWorld(createRandom(seed));
    stageShot(scene, world);
    const s = world.state;
    const ok = scene === 'climax'
      ? s.wave === 7 && s.hulls <= 2 && s.slagHits >= 1 && (s.hulls <= 1 || s.waveTime <= 3)
      : s.phase === 'over' && s.hulls === 0 && s.wave === 7;
    console.log(`${ok ? 'PASS' : 'FAIL'} seed=${seed} scene=${scene} score=${s.score} wave=${s.wave} hulls=${s.hulls} heat=${Math.round(s.heat)} slagHits=${s.slagHits} waveTime=${s.waveTime.toFixed(1)}`);
    if (!ok) failures += 1;
  }
}
console.log(failures === 0 ? 'SEED DUEL ALL PASS' : `SEED DUEL ${failures} FAILURES`);
process.exit(failures === 0 ? 0 : 1);
