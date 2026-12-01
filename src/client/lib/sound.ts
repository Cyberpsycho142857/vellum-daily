/**
 * Procedural Web Audio synthesizer for VELLUM paper-craft shadowbox acoustics.
 * Crisp translucent vellum rustles, matte cardstock turns, ascending harmony cues, and gallery chords.
 */

const MUTE_STORAGE_KEY = 'vellum:v3:muted';

let audioCtx: AudioContext | null = null;
let cachedSlideBuffer: AudioBuffer | null = null;
let muted = (() => {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
})();

function getCtx(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function unlockAudio(): void {
  void getCtx();
}

export function setSoundMuted(nextMuted: boolean): void {
  muted = nextMuted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? '1' : '0');
    } catch {
      // ignore storage errors in restricted webviews
    }
  }
}

export function isSoundMuted(): boolean {
  return muted;
}

function getSlideNoiseBuffer(ctx: AudioContext, dur: number): AudioBuffer {
  const expectedLength = Math.floor(ctx.sampleRate * dur);
  if (
    cachedSlideBuffer &&
    cachedSlideBuffer.sampleRate === ctx.sampleRate &&
    cachedSlideBuffer.length === expectedLength
  ) {
    return cachedSlideBuffer;
  }
  const buffer = ctx.createBuffer(1, expectedLength, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < expectedLength; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.15 * white) / 1.15;
    data[i] = last * 2.5;
  }
  cachedSlideBuffer = buffer;
  return buffer;
}

export function playVellumSlide(pitchFactor = 1): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const dur = 0.12;

  const noise = ctx.createBufferSource();
  noise.buffer = getSlideNoiseBuffer(ctx, dur);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1040 * pitchFactor, now);
  filter.frequency.exponentialRampToValueAtTime(2250 * pitchFactor, now + dur * 0.72);
  filter.Q.setValueAtTime(2.0, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.042, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
  noise.stop(now + dur + 0.01);
}

export function playSheetTurn(pitch = 560): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(210, now + 0.036);

  gain.gain.setValueAtTime(0.05, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.048);

  playVellumSlide(0.95);
}

export function playDepthReorder(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(410, now + 0.048);

  gain.gain.setValueAtTime(0.052, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.056);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.06);

  playVellumSlide(1.12);
}

/**
 * Subtle warm ascending marimba ping when a move increases alignment toward Target Box!
 * Fires on the same frame as the visual match-percent rise (Apple Design §13 Harmony).
 */
export function playMatchHarmonic(matchPercent: number, delta: number): void {
  if (delta < 3) return;
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const scale = [392.0, 440.0, 493.88, 587.33, 659.25, 739.99, 880.0]; // G4..A5 warm pentatonic
  const idx = Math.min(scale.length - 1, Math.max(0, Math.floor(((matchPercent - 35) / 65) * scale.length)));
  const freq = scale[idx] ?? 587.33;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(Math.min(0.045, 0.02 + delta * 0.0015), now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0007, now + 0.24);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.26);
}

export function playShadowboxComplete(): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  const thump = ctx.createOscillator();
  const thumpGain = ctx.createGain();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(160, now);
  thump.frequency.exponentialRampToValueAtTime(64, now + 0.12);
  thumpGain.gain.setValueAtTime(0.09, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  thump.connect(thumpGain);
  thumpGain.connect(ctx.destination);
  thump.start(now);
  thump.stop(now + 0.15);

  const notes = [293.66, 369.99, 440.0, 554.37, 659.25];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = now + 0.045 + idx * 0.052;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.055, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0007, t + 0.68);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.72);
  });

  // Synchronized wooden museum ink-stamp thud (~170ms after frame lock, landing with the vermilion seal!)
  const stampAt = now + 0.17;
  const stampOsc = ctx.createOscillator();
  const stampGain = ctx.createGain();
  stampOsc.type = 'triangle';
  stampOsc.frequency.setValueAtTime(215, stampAt);
  stampOsc.frequency.exponentialRampToValueAtTime(68, stampAt + 0.058);
  stampGain.gain.setValueAtTime(0.001, stampAt);
  stampGain.gain.linearRampToValueAtTime(0.095, stampAt + 0.006);
  stampGain.gain.exponentialRampToValueAtTime(0.0008, stampAt + 0.075);
  stampOsc.connect(stampGain);
  stampGain.connect(ctx.destination);
  stampOsc.start(stampAt);
  stampOsc.stop(stampAt + 0.082);

  // Subtle crisp ink-pad kiss texture accompanying the wood stamp impact
  const kiss = ctx.createBufferSource();
  kiss.buffer = getSlideNoiseBuffer(ctx, 0.05);
  const kissFilter = ctx.createBiquadFilter();
  kissFilter.type = 'bandpass';
  kissFilter.frequency.setValueAtTime(1450, stampAt);
  kissFilter.Q.setValueAtTime(1.6, stampAt);
  const kissGain = ctx.createGain();
  kissGain.gain.setValueAtTime(0.001, stampAt);
  kissGain.gain.linearRampToValueAtTime(0.036, stampAt + 0.008);
  kissGain.gain.exponentialRampToValueAtTime(0.0008, stampAt + 0.048);
  kiss.connect(kissFilter);
  kissFilter.connect(kissGain);
  kissGain.connect(ctx.destination);
  kiss.start(stampAt);
  kiss.stop(stampAt + 0.055);
}
