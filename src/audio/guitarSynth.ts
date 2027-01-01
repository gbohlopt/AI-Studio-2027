import { OPEN_STRING_HZ } from '../data/chords';
import type { ChordDefinition } from '../types';

let sharedAudioCtx: AudioContext | null = null;
let sharedMasterGain: GainNode | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => undefined);
  }
  if (!sharedMasterGain && sharedAudioCtx) {
    const compressor = sharedAudioCtx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, sharedAudioCtx.currentTime);
    compressor.knee.setValueAtTime(18, sharedAudioCtx.currentTime);
    compressor.ratio.setValueAtTime(3.2, sharedAudioCtx.currentTime);
    compressor.attack.setValueAtTime(0.004, sharedAudioCtx.currentTime);
    compressor.release.setValueAtTime(0.18, sharedAudioCtx.currentTime);

    sharedMasterGain = sharedAudioCtx.createGain();
    sharedMasterGain.gain.setValueAtTime(0.75, sharedAudioCtx.currentTime);

    // Subtle warm acoustic body filter
    const bodyFilter = sharedAudioCtx.createBiquadFilter();
    bodyFilter.type = 'peaking';
    bodyFilter.frequency.setValueAtTime(195, sharedAudioCtx.currentTime);
    bodyFilter.Q.setValueAtTime(1.1, sharedAudioCtx.currentTime);
    bodyFilter.gain.setValueAtTime(3.0, sharedAudioCtx.currentTime);

    const trebleTame = sharedAudioCtx.createBiquadFilter();
    trebleTame.type = 'lowpass';
    trebleTame.frequency.setValueAtTime(5200, sharedAudioCtx.currentTime);

    sharedMasterGain.connect(bodyFilter);
    bodyFilter.connect(trebleTame);
    trebleTame.connect(compressor);
    compressor.connect(sharedAudioCtx.destination);
  }
  return sharedAudioCtx;
}

/**
 * Generates a realistic acoustic guitar string pluck using the Karplus-Strong algorithm
 * with fractional linear interpolation for accurate tuning on upper treble strings.
 */
function renderKarplusStrongBuffer(
  ctx: AudioContext,
  frequency: number,
  durationSec: number,
  stringIndex: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const totalSamples = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const output = buffer.getChannelData(0);

  // Account for slight group delay (~0.5 sample) of the averaging lowpass filter
  const period = sampleRate / frequency - 0.5;
  const delayLen = Math.max(2, Math.floor(period));
  const frac = period - delayLen;
  const ring = new Float32Array(delayLen + 2);

  // Excite with pick-shaped filtered noise burst (warmer on wound bass strings)
  const brightness = 0.25 + (stringIndex / 5) * 0.45;
  let prevNoise = 0;
  for (let i = 0; i <= delayLen; i++) {
    const white = Math.random() * 2 - 1;
    prevNoise = brightness * white + (1 - brightness) * prevNoise;
    // Soft windowing to emulate acoustic pick position
    const pickPos = Math.sin((Math.PI * i) / (delayLen + 1));
    ring[i] = prevNoise * (0.55 + 0.45 * pickPos);
  }

  // Decay slightly faster on high unwound strings, longer on bass strings
  const damping = 0.9965 - stringIndex * 0.00055;
  let readIdx = 0;
  let prevSample = 0;

  // Allpass-free linear interpolation fractional delay line
  for (let i = 0; i < totalSamples; i++) {
    const idx0 = readIdx;
    const idx1 = (readIdx + 1) % ring.length;
    const delayed = ring[idx0] * (1 - frac) + ring[idx1] * frac;

    const current = 0.5 * (delayed + prevSample) * damping;
    prevSample = delayed;
    ring[idx0] = current;

    // Gentle fade out in final 120ms so zero click at buffer end
    const tailFade =
      i > totalSamples - sampleRate * 0.12
        ? (totalSamples - i) / (sampleRate * 0.12)
        : 1;
    output[i] = current * Math.max(0, tailFade);

    readIdx = (readIdx + 1) % ring.length;
  }

  return buffer;
}

export function playSingleString(
  stringIndex: number,
  fret: number,
  options?: { volume?: number; durationSec?: number; startDelaySec?: number }
): void {
  if (fret < 0) return;
  const ctx = getAudioContext();
  if (!sharedMasterGain) return;

  const baseFreq = OPEN_STRING_HZ[stringIndex];
  const freq = baseFreq * Math.pow(2, fret / 12);
  const duration = options?.durationSec ?? (stringIndex <= 2 ? 2.8 : 2.2);
  const volume = options?.volume ?? 0.52;
  const startTime = ctx.currentTime + (options?.startDelaySec ?? 0);

  const buffer = renderKarplusStrongBuffer(ctx, freq, duration, stringIndex);
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, startTime);

  // Subtle stereo pan mimicking player perspective (bass slightly left, treble slightly right)
  let panner: StereoPannerNode | null = null;
  if (typeof ctx.createStereoPanner === 'function') {
    panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime((stringIndex - 2.5) * 0.11, startTime);
  }

  source.connect(gain);
  if (panner) {
    gain.connect(panner);
    panner.connect(sharedMasterGain);
  } else {
    gain.connect(sharedMasterGain);
  }

  source.start(startTime);
}

export function playChord(
  chord: ChordDefinition,
  options?: {
    strumSpreadMs?: number;
    direction?: 'down' | 'up';
    onStringPluck?: (stringIndex: number) => void;
  }
): void {
  const spreadSec = (options?.strumSpreadMs ?? 28) / 1000;
  const direction = options?.direction ?? 'down';

  const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0];
  let delayStep = 0;

  for (const sIdx of order) {
    const fret = chord.frets[sIdx];
    if (fret < 0) continue;

    const delaySec = delayStep * spreadSec;
    playSingleString(sIdx, fret, {
      startDelaySec: delaySec,
      volume: sIdx <= 1 ? 0.46 : sIdx <= 3 ? 0.42 : 0.36,
      durationSec: sIdx <= 2 ? 3.1 : 2.5,
    });

    if (options?.onStringPluck) {
      const triggerMs = Math.round(delaySec * 1000);
      window.setTimeout(() => options.onStringPluck?.(sIdx), triggerMs);
    }

    delayStep += 1;
  }
}

export function playDrillChime(): void {
  const ctx = getAudioContext();
  if (!sharedMasterGain) return;
  const now = ctx.currentTime;
  const freqs = [523.25, 659.25, 783.99]; // warm C major triad chime

  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f, now + idx * 0.08);

    gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.08 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.65);

    osc.connect(gain);
    gain.connect(sharedMasterGain!);
    osc.start(now + idx * 0.08);
    osc.stop(now + idx * 0.08 + 0.7);
  });
}

export function playCountInBeep(isFinalGo = false): void {
  const ctx = getAudioContext();
  if (!sharedMasterGain) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(isFinalGo ? 880 : 520, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(isFinalGo ? 0.24 : 0.16, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + (isFinalGo ? 0.24 : 0.1));

  osc.connect(gain);
  gain.connect(sharedMasterGain);
  osc.start(now);
  osc.stop(now + 0.26);
}
