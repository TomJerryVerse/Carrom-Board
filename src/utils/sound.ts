/**
 * Studio-grade procedural Carrom acoustic engine using Web Audio API.
 * Uses a master DynamicsCompressor + short plywood-frame impulse Convolver
 * so every acrylic striker flick, disc-to-disc clack, rosewood rail thud,
 * and pocket rattle feels like a real Carrom Board Online table.
 * Zero external downloads — instant zero-latency playback, works offline.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: AudioNode | null = null;
  private wetGain: AudioNode | null = null;
  private lastHitAt = 0;
  private lastWallAt = 0;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        const ctx = new AudioCtx();
        this.ctx = ctx;

        // Soft master bus compressor so break-shot crashes never clip
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-10, ctx.currentTime);
        comp.knee.setValueAtTime(14, ctx.currentTime);
        comp.ratio.setValueAtTime(4, ctx.currentTime);
        comp.attack.setValueAtTime(0.002, ctx.currentTime);
        comp.release.setValueAtTime(0.09, ctx.currentTime);

        const master = ctx.createGain();
        master.gain.setValueAtTime(0.95, ctx.currentTime);
        comp.connect(master);
        master.connect(ctx.destination);
        this.masterGain = comp;

        // Short hollow-plywood frame reverb (~95ms)
        const irLen = Math.floor(ctx.sampleRate * 0.095);
        const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          for (let i = 0; i < irLen; i++) {
            const env = Math.pow(1 - i / irLen, 3.2);
            d[i] = (Math.random() * 2 - 1) * env;
          }
        }
        const convolver = ctx.createConvolver();
        convolver.buffer = ir;
        const wetFilter = ctx.createBiquadFilter();
        wetFilter.type = 'bandpass';
        wetFilter.frequency.setValueAtTime(980, ctx.currentTime);
        wetFilter.Q.setValueAtTime(0.65, ctx.currentTime);
        const wet = ctx.createGain();
        wet.gain.setValueAtTime(0.16, ctx.currentTime);
        convolver.connect(wetFilter);
        wetFilter.connect(wet);
        wet.connect(comp);
        this.wetGain = convolver;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.35);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private route(node: AudioNode, sendWet = true) {
    if (!this.masterGain) return;
    node.connect(this.masterGain);
    if (sendWet && this.wetGain) {
      node.connect(this.wetGain);
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** Filtered impulse noise burst with sharp attack and natural exponential tail */
  private playNoiseBurst(
    ctx: AudioContext,
    at: number,
    centerFreq: number,
    q: number,
    duration: number,
    volume: number,
    type: BiquadFilterType = 'bandpass',
    sendWet = true
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(centerFreq, at);
    filter.Q.setValueAtTime(q, at);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.0012);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + duration);

    src.connect(filter);
    filter.connect(gain);
    this.route(gain, sendWet);
    src.start(at);
    src.stop(at + duration + 0.012);
  }

  /** Short pitched wood/acrylic modal resonator */
  private playModalTone(
    ctx: AudioContext,
    at: number,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    wave: OscillatorType = 'triangle',
    sendWet = true
  ) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(startFreq, at);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), at + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + duration);

    osc.connect(gain);
    this.route(gain, sendWet);
    osc.start(at);
    osc.stop(at + duration + 0.015);
  }

  /** Crisp subtle UI wood click */
  public playSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;
    this.playNoiseBurst(ctx, now, 1550 * jitter, 5.2, 0.02, 0.1, 'bandpass', false);
    this.playModalTone(ctx, now, 620 * jitter, 340 * jitter, 0.022, 0.045, 'triangle', false);
  }

  /** Crisp wooden clock tick for final 5 seconds of turn timer */
  public playTick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, now, 2250, 7.5, 0.018, 0.16, 'bandpass', false);
    this.playModalTone(ctx, now, 980, 560, 0.026, 0.085, 'sine', false);
  }

  /** Hardwood bead slide + tap (3 Guti & 16 Guti) */
  public playMove() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;
    this.playNoiseBurst(ctx, now, 640 * jitter, 1.8, 0.045, 0.06);
    this.playNoiseBurst(ctx, now + 0.026, 980 * jitter, 4.8, 0.036, 0.15);
    this.playModalTone(ctx, now + 0.024, 300 * jitter, 148 * jitter, 0.06, 0.12, 'triangle');
  }

  /** Hardwood jump capture knock (16 Guti) */
  public playCapture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;
    this.playNoiseBurst(ctx, now, 1480 * jitter, 5.5, 0.032, 0.18);
    this.playNoiseBurst(ctx, now + 0.045, 780 * jitter, 3.2, 0.055, 0.14);
    this.playModalTone(ctx, now + 0.01, 440 * jitter, 680 * jitter, 0.12, 0.13, 'sine');
  }

  /**
   * Authentic Carrom Board Online striker flick:
   * crisp nail-snap transient + heavy acrylic knock + silky boric-powder glide whoosh
   */
  public playCarromFlick(powerRatio = 0.7) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const p = Math.max(0.18, Math.min(1.25, powerRatio));
    const now = ctx.currentTime;
    const jitter = 0.96 + Math.random() * 0.08;

    // 1. Sharp fingernail flick snap off striker edge
    this.playNoiseBurst(ctx, now, (2650 + p * 850) * jitter, 4.4, 0.02, 0.13 + p * 0.17);
    // 2. Dense acrylic striker body release thock
    this.playModalTone(ctx, now, (620 + p * 260) * jitter, 175 * jitter, 0.048, 0.1 + p * 0.12, 'triangle');
    this.playModalTone(ctx, now, 195 * jitter, 88 * jitter, 0.055, 0.08 + p * 0.09, 'sine');
    // 3. Soft boric-acid powdered birch board sliding swish
    this.playNoiseBurst(
      ctx,
      now + 0.008,
      (780 + p * 280) * jitter,
      0.85,
      0.085 + p * 0.11,
      0.032 + p * 0.05,
      'bandpass',
      false
    );
  }

  /**
   * Authentic Carrom phenolic/hardwood coin-to-coin & striker-to-coin clack.
   * Layered 3-formant woody crack + crisp high sheen, debounced for realistic scatter crashes.
   */
  public playCarromHit(intensity = 0.6) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastHitAt < 20) return;
    this.lastHitAt = nowMs;

    const c = Math.max(0.08, Math.min(1, intensity));
    const now = ctx.currentTime;
    const jitter = 0.9 + Math.random() * 0.2;

    // High glossy rim snap (signature real Carrom sound)
    this.playNoiseBurst(ctx, now, (3200 + c * 1100) * jitter, 5.8, 0.014, 0.06 + c * 0.22);
    // Mid dense boxwood/acrylic disc clack
    this.playNoiseBurst(ctx, now, (1520 + c * 480) * jitter, 5.0, 0.024, 0.05 + c * 0.2);
    // Hollow resonant plywood board coupling mode
    this.playModalTone(
      ctx,
      now,
      (1320 + c * 540) * jitter,
      360 * jitter,
      0.03,
      0.045 + c * 0.14,
      'triangle'
    );
    this.playModalTone(
      ctx,
      now,
      (510 + c * 140) * jitter,
      210 * jitter,
      0.042,
      0.035 + c * 0.11,
      'sine'
    );
  }

  /**
   * Authentic Carrom solid rosewood frame rebound thud.
   * Deep warm wood knock + dry cushion edge slap.
   */
  public playCarromWall(intensity = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const nowMs = performance.now();
    if (nowMs - this.lastWallAt < 24) return;
    this.lastWallAt = nowMs;

    const c = Math.max(0.08, Math.min(1, intensity));
    const now = ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    // Dry wood rail impact transient
    this.playNoiseBurst(ctx, now, (540 + c * 220) * jitter, 2.8, 0.036, 0.06 + c * 0.19);
    // Crisp high edge tap
    this.playNoiseBurst(ctx, now, (1450 + c * 360) * jitter, 4.2, 0.016, 0.03 + c * 0.1);
    // Low hollow wooden box boom
    this.playModalTone(
      ctx,
      now,
      (175 + c * 75) * jitter,
      62,
      0.085,
      0.06 + c * 0.22,
      'sine'
    );
  }

  /**
   * Authentic Carrom wooden corner pocket drop & net rattle.
   * Optional golden harmonic bell shimmer when the Red Queen drops.
   */
  public playPocket(isQueen = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const j = 0.96 + Math.random() * 0.08;

    // 1. Coin clipping inner corner wooden rim
    this.playNoiseBurst(ctx, now, 920 * j, 4.0, 0.028, 0.19);
    this.playModalTone(ctx, now, 390 * j, 155 * j, 0.075, 0.16, 'triangle');

    // 2. Falling bounce rattle inside corner pocket net cup
    this.playNoiseBurst(ctx, now + 0.055, 520 * j, 3.0, 0.042, 0.15);
    this.playModalTone(ctx, now + 0.052, 240 * j, 108 * j, 0.08, 0.14, 'sine');

    this.playNoiseBurst(ctx, now + 0.118, 380 * j, 2.4, 0.055, 0.1);
    this.playModalTone(ctx, now + 0.115, 175 * j, 82 * j, 0.095, 0.1, 'sine');

    // 3. Soft cloth-net catch thump
    this.playNoiseBurst(ctx, now + 0.175, 280, 1.4, 0.06, 0.055);

    if (isQueen) {
      // Shimmering royal Red Queen bell chord
      const chord = [587.33, 739.99, 880, 1174.66, 1479.98];
      chord.forEach((f, idx) => {
        const t = now + 0.045 + idx * 0.048;
        this.playModalTone(ctx, t, f, f, 0.42, 0.12 - idx * 0.012, 'triangle');
        this.playModalTone(ctx, t, f * 2, f * 2, 0.22, 0.032, 'sine');
      });
    } else {
      // Subtle crisp pocket confirmation plink (like classic online Carrom)
      this.playModalTone(ctx, now + 0.03, 660, 880, 0.09, 0.055, 'sine');
    }
  }

  /** Heavy muted wooden foul bonk + gentle descending double tone */
  public playFoul() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, now, 310, 2.0, 0.08, 0.17);
    this.playModalTone(ctx, now, 188, 128, 0.14, 0.17, 'triangle');
    this.playModalTone(ctx, now + 0.11, 148, 92, 0.19, 0.16, 'triangle');
  }

  /** Celebratory warm victory fanfare */
  public playWin() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((n, i) => {
      const t = now + i * 0.08;
      this.playModalTone(ctx, t, n, n, 0.48, 0.15, 'triangle');
      this.playModalTone(ctx, t, n * 2, n * 2, 0.24, 0.035, 'sine');
    });
  }
}

export const sound = new SoundEngine();
