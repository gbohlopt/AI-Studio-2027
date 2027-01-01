import { getAudioContext } from './guitarSynth';

export interface MetronomeCallbacks {
  onBeat: (beatIndex: number, isAccent: boolean) => void;
}

/**
 * Sample-accurate lookahead Web Audio metronome scheduler.
 */
export class AcousticMetronome {
  private isRunning = false;
  private bpm = 80;
  private beatsPerBar = 4;
  private soundEnabled = true;
  private volume = 0.75;
  private currentBeat = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private readonly lookaheadMs = 25;
  private readonly scheduleAheadTimeSec = 0.1;
  private callbacks: MetronomeCallbacks;

  constructor(callbacks: MetronomeCallbacks) {
    this.callbacks = callbacks;
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(140, Math.round(bpm)));
  }

  public setBeatsPerBar(beats: 2 | 3 | 4): void {
    this.beatsPerBar = beats;
    if (this.currentBeat >= beats) {
      this.currentBeat = 0;
    }
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public start(): void {
    if (this.isRunning) return;
    const ctx = getAudioContext();
    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this.scheduler();
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public get running(): boolean {
    return this.isRunning;
  }

  private scheduleClick(time: number, beatIndex: number): void {
    const isAccent = beatIndex === 0;
    const ctx = getAudioContext();

    if (this.soundEnabled && this.volume > 0) {
      // Crisp wooden metronome click using a pitched sine body + brief percussive noise pop
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isAccent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(isAccent ? 1280 : 880, time);
      osc.frequency.exponentialRampToValueAtTime(isAccent ? 560 : 420, time + 0.032);

      const peak = (isAccent ? 0.34 : 0.2) * this.volume;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(peak, time + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.048);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + 0.055);
    }

    const delayMs = Math.max(0, Math.round((time - ctx.currentTime) * 1000));
    window.setTimeout(() => {
      if (this.isRunning) {
        this.callbacks.onBeat(beatIndex, isAccent);
      }
    }, delayMs);
  }

  private scheduler = (): void => {
    if (!this.isRunning) return;
    const ctx = getAudioContext();
    while (this.nextNoteTime < ctx.currentTime + this.scheduleAheadTimeSec) {
      this.scheduleClick(this.nextNoteTime, this.currentBeat);
      const secondsPerBeat = 60.0 / this.bpm;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
    }
    this.timerId = window.setTimeout(this.scheduler, this.lookaheadMs);
  };
}
