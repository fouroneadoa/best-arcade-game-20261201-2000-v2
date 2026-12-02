// Sound, synthesized with WebAudio: no audio files, no network, nothing to load.
// A tiny beep per event, pitched by what happened. M toggles mute.
export function createAudio() {
  let context = null;
  let muted = false;

  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) muted = !muted;
  });

  function ensure() {
    if (!context) {
      try {
        context = new (window.AudioContext || window.webkitAudioContext)();
      } catch {
        context = null;
      }
    }
    if (context && context.state === 'suspended') context.resume();
    return context;
  }

  function beep(freq, seconds, type, gainValue) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(gainValue || 0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    catch() { beep(660, 0.09, 'sine', 0.07); },
    core() { beep(880, 0.16, 'triangle', 0.09); beep(1320, 0.12, 'sine', 0.05); },
    hit() { beep(140, 0.25, 'sawtooth', 0.1); },
    bank() { beep(523, 0.1, 'sine', 0.08); beep(784, 0.14, 'sine', 0.08); },
    vent() { beep(330, 0.2, 'triangle', 0.07); },
    wave() { beep(440, 0.12, 'square', 0.05); beep(587, 0.16, 'square', 0.05); },
    over() { beep(220, 0.4, 'sawtooth', 0.09); beep(110, 0.5, 'sawtooth', 0.08); },
    isMuted() { return muted; },
  };
}
