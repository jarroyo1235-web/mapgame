type SoundKind = 'try1' | 'try23' | 'bonus' | 'wrong' | 'fail' | 'win';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function play8BitSfx(kind: SoundKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }

  const t = ctx.currentTime;

  const tone = (
    freq: number,
    start: number,
    dur: number,
    wave: OscillatorType = 'square',
    vol = 0.055,
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur);
  };

  if (kind === 'try1') {
    tone(987.77, t, 0.07, 'square', 0.055);
    tone(1318.51, t + 0.065, 0.18, 'square', 0.055);
  } else if (kind === 'try23') {
    tone(659.25, t, 0.07, 'triangle', 0.075);
    tone(880.0, t + 0.06, 0.14, 'triangle', 0.075);
  } else if (kind === 'bonus') {
    tone(783.99, t, 0.06, 'square', 0.055);
    tone(987.77, t + 0.06, 0.06, 'square', 0.055);
    tone(1174.66, t + 0.12, 0.07, 'square', 0.055);
    tone(1567.98, t + 0.19, 0.22, 'square', 0.06);
  } else if (kind === 'wrong') {
    tone(165, t, 0.09, 'sawtooth', 0.055);
    tone(110, t + 0.07, 0.12, 'sawtooth', 0.055);
  } else if (kind === 'fail') {
    tone(392, t, 0.11, 'square', 0.05);
    tone(349.23, t + 0.11, 0.11, 'square', 0.05);
    tone(293.66, t + 0.22, 0.22, 'square', 0.05);
  } else if (kind === 'win') {
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((freq, idx) => {
      tone(freq, t + idx * 0.08, 0.22, 'square', 0.05);
    });
  }
}
