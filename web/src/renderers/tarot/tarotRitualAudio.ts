/**
 * Zero-dependency Web Audio procedural foley synthesizer for the Tarot ritual.
 *
 * Produces subtle, warm physical cues (cardstock riffle, felt cut thud, velvet
 * fan brush, crisp card deal/flip snap, and Major Arcana harmonic chime).
 * Safe in SSR/jsdom/headless browsers and strictly respects mute preference.
 */

export type TarotSoundCue =
  | "riffle"
  | "cut"
  | "scrub"
  | "deal"
  | "flip"
  | "major"
  | "complete";

let sharedCtx: AudioContext | null = null;
let lastScrubMs = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx) {
      sharedCtx = new Ctor();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume().catch(() => {});
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    channel[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function playFilteredBurst(
  ctx: AudioContext,
  startOffset: number,
  durationSec: number,
  freqHz: number,
  q: number,
  peakGain: number,
  filterType: BiquadFilterType = "bandpass",
) {
  const now = ctx.currentTime + startOffset;
  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(ctx, durationSec);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freqHz, now);
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + Math.min(0.012, durationSec * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
  src.stop(now + durationSec + 0.01);
}

function playHarmonicTone(
  ctx: AudioContext,
  startOffset: number,
  freqHz: number,
  durationSec: number,
  peakGain: number,
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freqHz, now);

  const overtone = ctx.createOscillator();
  overtone.type = "triangle";
  overtone.frequency.setValueAtTime(freqHz * 2, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  const overGain = ctx.createGain();
  overGain.gain.setValueAtTime(0.0001, now);
  overGain.gain.exponentialRampToValueAtTime(peakGain * 0.24, now + 0.014);
  overGain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec * 0.65);

  osc.connect(gain);
  overtone.connect(overGain);
  overGain.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  overtone.start(now);
  osc.stop(now + durationSec + 0.02);
  overtone.stop(now + durationSec + 0.02);
}

export function playTarotCue(cue: TarotSoundCue, enabled: boolean): void {
  if (!enabled) return;
  if (cue === "scrub") {
    const nowMs = Date.now();
    if (nowMs - lastScrubMs < 48) return;
    lastScrubMs = nowMs;
  }
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case "riffle": {
        // 7 crisp cascading cardstock flicks simulating a clean riffle shuffle
        for (let i = 0; i < 7; i += 1) {
          playFilteredBurst(ctx, i * 0.032, 0.045, 1350 + i * 110, 2.2, 0.055);
        }
        playFilteredBurst(ctx, 0.24, 0.09, 320, 1.1, 0.04, "lowpass");
        break;
      }
      case "cut": {
        // Soft weighted felt table thud + crisp edge slide
        playFilteredBurst(ctx, 0, 0.075, 260, 0.9, 0.095, "lowpass");
        playFilteredBurst(ctx, 0.028, 0.055, 980, 1.8, 0.035);
        break;
      }
      case "scrub": {
        // Ultra-light velvet-cardstock brush tick
        playFilteredBurst(ctx, 0, 0.032, 1680, 2.8, 0.026);
        break;
      }
      case "deal": {
        // Airy slide + crisp landing tap
        playFilteredBurst(ctx, 0, 0.085, 1220, 1.6, 0.05);
        playFilteredBurst(ctx, 0.055, 0.06, 380, 1.0, 0.055, "lowpass");
        break;
      }
      case "flip": {
        // Clean paper snap + soft resonant settle
        playFilteredBurst(ctx, 0, 0.065, 1820, 2.0, 0.068);
        playFilteredBurst(ctx, 0.042, 0.07, 460, 1.2, 0.045, "lowpass");
        break;
      }
      case "major": {
        // Warm golden fifth harmonic chime (D5 + A5)
        playHarmonicTone(ctx, 0, 587.33, 0.62, 0.052);
        playHarmonicTone(ctx, 0.07, 880.0, 0.72, 0.038);
        break;
      }
      case "complete": {
        // Gentle three-note resolving arpeggio (D5 -> F#5 -> A5)
        playHarmonicTone(ctx, 0, 587.33, 0.55, 0.042);
        playHarmonicTone(ctx, 0.09, 739.99, 0.62, 0.04);
        playHarmonicTone(ctx, 0.18, 880.0, 0.85, 0.046);
        break;
      }
    }
  } catch {
    /* Web Audio errors must never block ritual flow */
  }
}
