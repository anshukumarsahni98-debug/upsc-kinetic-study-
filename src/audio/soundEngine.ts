import { AUDIO_CUES, type AudioCue } from '../video/timeline';

export class EditorialSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastTriggeredIndex = -1;

  public isReady(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, now, 0.025);
    }
  }

  public async unlock(): Promise<void> {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  public getContextAndMaster(): { ctx: AudioContext; masterGain: GainNode } | null {
    if (!this.ctx || !this.masterGain) return null;
    return { ctx: this.ctx, masterGain: this.masterGain };
  }

  public resetCursorForTime(currentTime: number): void {
    let idx = -1;
    for (let i = 0; i < AUDIO_CUES.length; i++) {
      if (AUDIO_CUES[i].time < currentTime - 0.03) {
        idx = i;
      } else {
        break;
      }
    }
    this.lastTriggeredIndex = idx;
  }

  public syncPlaybackTime(prevTime: number, currentTime: number): void {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    if (currentTime < prevTime) {
      this.resetCursorForTime(currentTime);
    }
    for (let i = this.lastTriggeredIndex + 1; i < AUDIO_CUES.length; i++) {
      const cue = AUDIO_CUES[i];
      if (cue.time <= currentTime) {
        this.lastTriggeredIndex = i;
        if (!this.muted && currentTime - cue.time < 0.25) {
          this.triggerCue(this.ctx, this.masterGain, this.noiseBuffer, cue, this.ctx.currentTime);
        }
      } else {
        break;
      }
    }
  }

  /**
   * Creates a dedicated offline/export audio stream scheduled deterministically
   * from t=0..20s so exported WebM videos always carry crisp synchronized audio.
   */
  public scheduleExportAudioStream(): {
    stream: MediaStream;
    stop: () => void;
  } | null {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const exportCtx = new AudioCtx();
    if (exportCtx.state === 'suspended') {
      void exportCtx.resume();
    }
    const dest = exportCtx.createMediaStreamDestination();
    const gain = exportCtx.createGain();
    gain.gain.value = 0.88;
    gain.connect(dest);

    const noise = this.createNoiseBuffer(exportCtx);
    const startOffset = exportCtx.currentTime + 0.05;

    for (const cue of AUDIO_CUES) {
      this.triggerCue(exportCtx, gain, noise, cue, startOffset + cue.time);
    }

    return {
      stream: dest.stream,
      stop: () => {
        try {
          exportCtx.close();
        } catch {
          // ignore close errors
        }
      },
    };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-ish noise approximation for natural paper & nib textures
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.6));
    }
    return buffer;
  }

  private triggerCue(
    ctx: AudioContext,
    destination: AudioNode,
    noiseBuffer: AudioBuffer | null,
    cue: AudioCue,
    atTime: number
  ): void {
    if (cue.type === 'key' && cue.freq) {
      this.playFeltKey(ctx, destination, cue.freq, atTime, cue.duration ?? 0.9, cue.gain ?? 0.07);
    } else if (cue.type === 'chord' && cue.freqs) {
      const baseGain = (cue.gain ?? 0.08) / Math.sqrt(cue.freqs.length);
      cue.freqs.forEach((f, idx) => {
        this.playFeltKey(ctx, destination, f, atTime + idx * 0.028, cue.duration ?? 1.8, baseGain);
      });
    } else if (cue.type === 'paper' && noiseBuffer) {
      this.playPaperFlip(ctx, destination, noiseBuffer, atTime, cue.duration ?? 0.34, cue.gain ?? 0.09);
    } else if (cue.type === 'pen' && noiseBuffer) {
      this.playPenScratch(ctx, destination, noiseBuffer, atTime, cue.duration ?? 0.45, cue.gain ?? 0.05);
    } else if (cue.type === 'tick' && noiseBuffer) {
      this.playInkTick(ctx, destination, noiseBuffer, atTime, cue.gain ?? 0.06);
    }
  }

  private playFeltKey(
    ctx: AudioContext,
    destination: AudioNode,
    freq: number,
    atTime: number,
    duration: number,
    peakGain: number
  ): void {
    const osc = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, atTime);

    harmonic.type = 'triangle';
    harmonic.frequency.setValueAtTime(freq * 2, atTime);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.14, atTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, atTime);
    filter.frequency.exponentialRampToValueAtTime(340, atTime + duration);

    env.gain.setValueAtTime(0.0001, atTime);
    env.gain.linearRampToValueAtTime(peakGain, atTime + 0.014);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.35, atTime + duration * 0.32);
    env.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);

    osc.connect(filter);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(destination);

    osc.start(atTime);
    harmonic.start(atTime);
    osc.stop(atTime + duration + 0.04);
    harmonic.stop(atTime + duration + 0.04);
  }

  private playPaperFlip(
    ctx: AudioContext,
    destination: AudioNode,
    buffer: AudioBuffer,
    atTime: number,
    duration: number,
    peakGain: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.15, atTime);
    filter.frequency.setValueAtTime(1450, atTime);
    filter.frequency.exponentialRampToValueAtTime(520, atTime + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, atTime);
    env.gain.linearRampToValueAtTime(peakGain * 0.7, atTime + duration * 0.16);
    env.gain.linearRampToValueAtTime(peakGain, atTime + duration * 0.38);
    env.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);

    src.start(atTime, Math.random() * 0.35, duration + 0.02);
  }

  private playPenScratch(
    ctx: AudioContext,
    destination: AudioNode,
    buffer: AudioBuffer,
    atTime: number,
    duration: number,
    peakGain: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.2, atTime);
    filter.frequency.setValueAtTime(2800, atTime);
    filter.frequency.linearRampToValueAtTime(3800, atTime + duration * 0.6);
    filter.frequency.linearRampToValueAtTime(2400, atTime + duration);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, atTime);
    env.gain.linearRampToValueAtTime(peakGain * 0.85, atTime + 0.035);
    env.gain.setValueAtTime(peakGain, atTime + duration * 0.35);
    env.gain.exponentialRampToValueAtTime(peakGain * 0.55, atTime + duration * 0.75);
    env.gain.exponentialRampToValueAtTime(0.0001, atTime + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);

    src.start(atTime, 0.1 + Math.random() * 0.4, duration + 0.03);
  }

  private playInkTick(
    ctx: AudioContext,
    destination: AudioNode,
    buffer: AudioBuffer,
    atTime: number,
    peakGain: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, atTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, atTime);
    env.gain.linearRampToValueAtTime(peakGain, atTime + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, atTime + 0.075);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);

    src.start(atTime, 0.2, 0.1);
  }
}
