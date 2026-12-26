import { SoundscapePreset } from '../constants/studyMusic';

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private currentPreset: SoundscapePreset | null = null;
  private volume = 0.65;
  private muted = false;
  private playing = false;
  private cricketInterval: number | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.45;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'brown' | 'pink' | 'white'): AudioBuffer {
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const output = buffer.getChannelData(ch);
      if (type === 'white') {
        for (let i = 0; i < bufferSize; i++) {
          output[i] = Math.random() * 2 - 1;
        }
      } else if (type === 'brown') {
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 3.5;
        }
      } else {
        // Pink noise (Paul Kellet approximation)
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
      }
    }
    return buffer;
  }

  private cleanupNodes() {
    if (this.cricketInterval !== null) {
      window.clearInterval(this.cricketInterval);
      this.cricketInterval = null;
    }
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {
        // Node may already be stopped
      }
    }
    this.activeNodes = [];
  }

  public play(preset: SoundscapePreset, volumePercent: number, muted: boolean): void {
    const ctx = this.ensureContext();
    this.volume = Math.max(0, Math.min(1, volumePercent / 100));
    this.muted = muted;
    this.cleanupNodes();

    const master = this.masterGain!;
    master.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.45, ctx.currentTime, 0.12);

    if (preset === 'brown_noise') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      src.connect(filter);
      filter.connect(master);
      src.start();
      this.activeNodes.push(src, filter);
    } else if (preset === 'pink_noise') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1100;
      src.connect(filter);
      filter.connect(master);
      src.start();
      this.activeNodes.push(src, filter);
    } else if (preset === 'soft_rain') {
      const pink = ctx.createBufferSource();
      pink.buffer = this.createNoiseBuffer(ctx, 'pink');
      pink.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1900;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 260;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.7;
      pink.connect(hp);
      hp.connect(lp);
      lp.connect(rainGain);
      rainGain.connect(master);
      pink.start();

      // Subtle low rumble bed
      const brown = ctx.createBufferSource();
      brown.buffer = this.createNoiseBuffer(ctx, 'brown');
      brown.loop = true;
      const blp = ctx.createBiquadFilter();
      blp.type = 'lowpass';
      blp.frequency.value = 220;
      const bgain = ctx.createGain();
      bgain.gain.value = 0.35;
      brown.connect(blp);
      blp.connect(bgain);
      bgain.connect(master);
      brown.start();

      this.activeNodes.push(pink, lp, hp, rainGain, brown, blp, bgain);
    } else if (preset === 'forest_wind') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'pink');
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 420;
      bp.Q.value = 1.2;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 210;
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);

      const g = ctx.createGain();
      g.gain.value = 0.85;
      src.connect(bp);
      bp.connect(g);
      g.connect(master);

      src.start();
      lfo.start();
      this.activeNodes.push(src, bp, lfo, lfoGain, g);
    } else if (preset === 'deep_drone') {
      const freqs = [55, 82.41, 110.2];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;
      filter.connect(master);
      this.activeNodes.push(filter);

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.35 : 0.1;
        osc.connect(g);
        g.connect(filter);
        osc.start();
        this.activeNodes.push(osc, g);
      });
    } else if (preset === 'warm_pad') {
      // Soft ambient major 9th chord pad (C3, G3, B3, D4)
      const freqs = [130.81, 196.0, 246.94, 293.66];
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 460;
      lp.connect(master);
      this.activeNodes.push(lp);

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain);
      lfoGain.connect(lp.frequency);
      lfo.start();
      this.activeNodes.push(lfo, lfoGain);

      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = f;
        const g = ctx.createGain();
        g.gain.value = 0.12;
        osc.connect(g);
        g.connect(lp);
        osc.start();
        this.activeNodes.push(osc, g);
      });
    } else if (preset === 'night_crickets') {
      const air = ctx.createBufferSource();
      air.buffer = this.createNoiseBuffer(ctx, 'brown');
      air.loop = true;
      const airLp = ctx.createBiquadFilter();
      airLp.type = 'lowpass';
      airLp.frequency.value = 280;
      const airGain = ctx.createGain();
      airGain.gain.value = 0.45;
      air.connect(airLp);
      airLp.connect(airGain);
      airGain.connect(master);
      air.start();
      this.activeNodes.push(air, airLp, airGain);

      // Gentle rhythmic ambient cricket pulses
      const schedulePulse = () => {
        if (!this.ctx || !this.masterGain || !this.playing) return;
        const t = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(3400, t);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.012, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.22);
      };
      this.cricketInterval = window.setInterval(schedulePulse, 1450);
    }

    this.currentPreset = preset;
    this.playing = true;
  }

  public stop(): void {
    this.playing = false;
    this.currentPreset = null;
    this.cleanupNodes();
  }

  public setVolume(volumePercent: number): void {
    this.volume = Math.max(0, Math.min(1, volumePercent / 100));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.45,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.45,
        this.ctx.currentTime,
        0.08
      );
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getCurrentPreset(): SoundscapePreset | null {
    return this.currentPreset;
  }
}

export const ambientAudio = new AmbientAudioEngine();
