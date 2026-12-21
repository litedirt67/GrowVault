export type SoundName =
  | 'punch'
  | 'break'
  | 'place'
  | 'jump'
  | 'land'
  | 'gem'
  | 'lock'
  | 'bounce'
  | 'hurt'
  | 'command'
  | 'error'
  | 'splash'
  | 'fish_bite'
  | 'catch_common'
  | 'catch_uncommon'
  | 'catch_rare'
  | 'catch_epic'
  | 'catch_legendary'
  | 'catch_mythic'
  | 'death'
  | 'respawn'
  | 'equip'
  | 'unequip'
  | 'equip_epic'
  | 'equip_mythic'
  | 'slash'
  | 'thunder';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private playTone(
    ctx: AudioContext,
    type: OscillatorType,
    freqStart: number,
    freqEnd: number | null,
    startOffset: number,
    duration: number,
    volume: number
  ): void {
    const t0 = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + Math.min(0.012, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    startOffset: number,
    duration: number,
    filterFreq: number,
    volume: number
  ): void {
    const sampleCount = Math.max(256, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / sampleCount, 1.4);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + startOffset);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + startOffset + duration);
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + startOffset;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, t0 + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
    src.stop(t0 + duration + 0.03);
  }

  public play(name: SoundName): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16; // ±8% pitch variation

    // Multi-voice synthesized effects for fishing fanfares, death & respawn
    switch (name) {
      case 'fish_bite':
        this.playTone(ctx, 'sine', 720, 980, 0, 0.08, 0.11);
        this.playTone(ctx, 'triangle', 1080, 1420, 0.08, 0.1, 0.12);
        return;

      case 'catch_common':
        this.playTone(ctx, 'sine', 440, 554, 0, 0.12, 0.08);
        this.playTone(ctx, 'sine', 554, 659, 0.09, 0.14, 0.08);
        return;

      case 'catch_uncommon':
        this.playTone(ctx, 'triangle', 523, null, 0, 0.1, 0.09);
        this.playTone(ctx, 'triangle', 659, null, 0.07, 0.11, 0.09);
        this.playTone(ctx, 'sine', 784, 820, 0.14, 0.18, 0.1);
        return;

      case 'catch_rare':
        [523, 659, 784, 1046].forEach((f, i) => {
          this.playTone(ctx, 'triangle', f, null, i * 0.065, 0.18, 0.1);
        });
        this.playTone(ctx, 'sine', 1046, 1318, 0.24, 0.24, 0.08);
        return;

      case 'catch_epic':
        [440, 554, 659, 880, 1108].forEach((f, i) => {
          this.playTone(ctx, 'triangle', f, null, i * 0.06, 0.24, 0.11);
          this.playTone(ctx, 'sine', f * 0.5, null, i * 0.06, 0.28, 0.06);
        });
        this.playTone(ctx, 'sine', 1318, 1760, 0.3, 0.32, 0.09);
        return;

      case 'catch_legendary':
        // Thunder crack + deep aura boom + golden brass heroic chord arpeggio
        this.playNoiseBurst(ctx, 0, 0.55, 1600, 0.16);
        this.playTone(ctx, 'sine', 120, 42, 0, 0.48, 0.2);
        [392, 494, 587, 784, 988, 1175].forEach((f, i) => {
          this.playTone(ctx, 'sawtooth', f, null, i * 0.06, 0.3, 0.06);
          this.playTone(ctx, 'triangle', f, null, i * 0.06, 0.38, 0.11);
        });
        this.playTone(ctx, 'sine', 196, 196, 0, 0.68, 0.12);
        this.playTone(ctx, 'sine', 1568, 1620, 0.36, 0.52, 0.1);
        return;

      case 'catch_mythic':
        // Twin lightning strike + sub bass aura shockwave + cosmic choir arpeggio
        this.playNoiseBurst(ctx, 0, 0.72, 2400, 0.2);
        this.playNoiseBurst(ctx, 0.22, 0.5, 1800, 0.13);
        this.playTone(ctx, 'sine', 145, 36, 0, 0.62, 0.22);
        [523, 659, 784, 988, 1046, 1318, 1568, 2093].forEach((f, i) => {
          this.playTone(ctx, 'triangle', f, null, i * 0.055, 0.42, 0.105);
          this.playTone(ctx, 'sine', f * 1.5, null, i * 0.055 + 0.02, 0.28, 0.05);
        });
        this.playTone(ctx, 'sawtooth', 523, null, 0.38, 0.62, 0.055);
        this.playTone(ctx, 'sawtooth', 784, null, 0.38, 0.62, 0.05);
        this.playTone(ctx, 'sine', 2093, 2637, 0.46, 0.68, 0.1);
        return;

      case 'death':
        this.playTone(ctx, 'sawtooth', 260, 52, 0, 0.42, 0.13);
        this.playTone(ctx, 'square', 195, 42, 0.06, 0.38, 0.08);
        this.playTone(ctx, 'triangle', 120, 34, 0.18, 0.32, 0.12);
        return;

      case 'respawn':
        [330, 440, 587, 880].forEach((f, i) => {
          this.playTone(ctx, 'sine', f, f * 1.06, i * 0.055, 0.2, 0.085);
        });
        return;

      case 'equip':
        this.playTone(ctx, 'triangle', 420, 630, 0, 0.09, 0.085);
        this.playTone(ctx, 'sine', 660, 880, 0.06, 0.13, 0.075);
        return;

      case 'unequip':
        this.playTone(ctx, 'triangle', 520, 300, 0, 0.09, 0.075);
        return;

      case 'thunder':
        this.playNoiseBurst(ctx, 0, 0.42, 1900, 0.14);
        this.playTone(ctx, 'sine', 110, 38, 0, 0.34, 0.14);
        return;

      case 'equip_epic':
        [392, 523, 659, 784, 1046].forEach((f, i) => {
          this.playTone(ctx, 'triangle', f, f * 1.03, i * 0.048, 0.22, 0.095);
        });
        this.playTone(ctx, 'sine', 196, 262, 0, 0.34, 0.09);
        return;

      case 'equip_mythic':
        this.playNoiseBurst(ctx, 0, 0.36, 1700, 0.11);
        this.playTone(ctx, 'sine', 140, 55, 0, 0.38, 0.16);
        [440, 554, 659, 880, 1108, 1318, 1760].forEach((f, i) => {
          this.playTone(ctx, 'triangle', f, null, i * 0.045, 0.32, 0.095);
          this.playTone(ctx, 'sine', f * 1.5, null, i * 0.045 + 0.02, 0.24, 0.04);
        });
        this.playTone(ctx, 'sine', 1760, 2217, 0.32, 0.45, 0.085);
        return;

      case 'slash':
        this.playTone(ctx, 'sawtooth', 640 * jitter, 170, 0, 0.085, 0.065);
        this.playTone(ctx, 'triangle', 920 * jitter, 240, 0.012, 0.07, 0.06);
        return;
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    switch (name) {
      case 'punch':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(75, now + 0.065);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now);
        osc.stop(now + 0.075);
        break;

      case 'break':
        osc.type = 'square';
        osc.frequency.setValueAtTime(280 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(65, now + 0.11);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.125);
        break;

      case 'place':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(240 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(340 * jitter, now + 0.055);
        gain.gain.setValueAtTime(0.1, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.start(now);
        osc.stop(now + 0.07);
        break;

      case 'jump':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(230 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(490 * jitter, now + 0.11);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.125);
        break;

      case 'land':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(115 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(55, now + 0.05);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.start(now);
        osc.stop(now + 0.06);
        break;

      case 'gem':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660 * jitter, now);
        osc.frequency.setValueAtTime(880 * jitter, now + 0.045);
        osc.frequency.setValueAtTime(1180 * jitter, now + 0.09);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.18);
        break;

      case 'lock':
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(523, now);
        osc.frequency.setValueAtTime(659, now + 0.07);
        osc.frequency.setValueAtTime(784, now + 0.14);
        osc.frequency.setValueAtTime(1046, now + 0.21);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.start(now);
        osc.stop(now + 0.37);
        break;

      case 'bounce':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(740, now + 0.15);
        gain.gain.setValueAtTime(0.11, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
        osc.start(now);
        osc.stop(now + 0.18);
        break;

      case 'hurt':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(180, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.16);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.start(now);
        osc.stop(now + 0.19);
        break;

      case 'command':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.setValueAtTime(720, now + 0.05);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.start(now);
        osc.stop(now + 0.12);
        break;

      case 'error':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(160, now);
        osc.frequency.setValueAtTime(125, now + 0.07);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.16);
        break;

      case 'splash':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(320 * jitter, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
