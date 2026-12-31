/**
 * Authentic procedural acoustic sound engine using Web Audio API.
 * Layers short filtered noise transients with resonant woody body modes
 * to mimic real hardwood guti beads, rosewood carrom frames, and netted pockets.
 * Zero external audio downloads required — instant latency, works offline.
 */
class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (!this.noiseBuffer && this.ctx) {
        const len = Math.floor(this.ctx.sampleRate * 0.25);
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

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** Short filtered wood impulse burst for tactile realism */
  private playWoodTransient(
    ctx: AudioContext,
    at: number,
    centerFreq: number,
    q: number,
    duration: number,
    volume: number
  ) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, at);
    filter.Q.setValueAtTime(q, at);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(at);
    src.stop(at + duration + 0.01);
  }

  /** Soft pick/select tap on a wooden bead */
  public playSelect() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    this.playWoodTransient(ctx, now, 1150 * jitter, 5, 0.025, 0.09);
  }

  /** Authentic hardwood bead slide + tap on a wooden board (3 Guti & 16 Guti) */
  public playMove() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.93 + Math.random() * 0.14;

    // Subtle board surface scrape + landing wood click
    this.playWoodTransient(ctx, now, 620 * jitter, 1.8, 0.045, 0.055);
    this.playWoodTransient(ctx, now + 0.028, 920 * jitter, 4.5, 0.036, 0.14);

    // Warm hollow wood body resonance
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280 * jitter, now + 0.025);
    osc.frequency.exponentialRampToValueAtTime(145 * jitter, now + 0.078);
    gain.gain.setValueAtTime(0.11, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.025);
    osc.stop(now + 0.09);
  }

  /** Authentic jump capture thock + crisp bead knock (16 Guti) */
  public playCapture() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    // Wood jump knock
    this.playWoodTransient(ctx, now, 1380 * jitter, 5.2, 0.032, 0.16);
    this.playWoodTransient(ctx, now + 0.045, 760 * jitter, 3.2, 0.055, 0.13);

    // Crisp lifted pop tone
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420 * jitter, now + 0.01);
    osc.frequency.exponentialRampToValueAtTime(660 * jitter, now + 0.095);
    gain.gain.setValueAtTime(0.12, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.01);
    osc.stop(now + 0.16);
  }

  /** Original Carrom finger-flick striker release snap + powder board glide */
  public playCarromFlick(powerRatio = 0.7) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const p = Math.max(0.15, Math.min(1, powerRatio));
    const now = ctx.currentTime;

    // Crisp finger snap transient
    this.playWoodTransient(ctx, now, 1850 + p * 750, 3.6, 0.024, 0.08 + p * 0.14);
    // Subtle talcum-powder birch board slide whoosh
    this.playWoodTransient(ctx, now + 0.01, 480 + p * 220, 0.9, 0.09 + p * 0.12, 0.03 + p * 0.045);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420 + p * 260, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.045);
    gain.gain.setValueAtTime(0.05 + p * 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /** Original Carrom acrylic/wood coin-to-coin clack scaled by velocity */
  public playCarromHit(intensity = 0.6) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const c = Math.max(0.06, Math.min(1, intensity));
    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    // Dual detuned hard-wood click modes (authentic Carrom disc "tock")
    this.playWoodTransient(ctx, now, (1950 + c * 950) * jitter, 6.2, 0.022, 0.04 + c * 0.2);
    this.playWoodTransient(ctx, now, (920 + c * 320) * jitter, 4.4, 0.034, 0.03 + c * 0.12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((1150 + c * 520) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.03);
    gain.gain.setValueAtTime(0.03 + c * 0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.034);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.038);
  }

  /** Original Carrom mahogany border frame cushion rebound thud */
  public playCarromWall(intensity = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const c = Math.max(0.06, Math.min(1, intensity));
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    this.playWoodTransient(ctx, now, 340 * jitter, 2.2, 0.055, 0.04 + c * 0.15);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((190 + c * 85) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.07);
    gain.gain.setValueAtTime(0.04 + c * 0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Authentic Carrom wooden pocket net double-rattle drop + Queen chime */
  public playPocket(isQueen = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Coin hitting inner rim and rattling into netted pocket
    this.playWoodTransient(ctx, now, 540, 2.8, 0.05, 0.15);
    this.playWoodTransient(ctx, now + 0.055, 390, 2.5, 0.06, 0.12);
    this.playWoodTransient(ctx, now + 0.115, 310, 2.2, 0.07, 0.08);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);

    if (isQueen) {
      // Bright celebratory Queen chime chord
      const queenNotes = [523.25, 659.25, 783.99, 1046.5];
      queenNotes.forEach((f, idx) => {
        const qo = ctx.createOscillator();
        const qg = ctx.createGain();
        qo.type = 'triangle';
        const t = now + 0.04 + idx * 0.05;
        qo.frequency.setValueAtTime(f, t);
        qg.gain.setValueAtTime(0.11, t);
        qg.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
        qo.connect(qg);
        qg.connect(ctx.destination);
        qo.start(t);
        qo.stop(t + 0.3);
      });
    }
  }

  /** Subtle muted wooden bonk for Carrom striker foul */
  public playFoul() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playWoodTransient(ctx, now, 260, 1.8, 0.09, 0.14);
    [195, 146].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.14);
      gain.gain.setValueAtTime(0.13, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  /** Warm celebratory wooden marimba arpeggio on victory */
  public playWin() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((n, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.078;
      osc.frequency.setValueAtTime(n, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }
}

export const sound = new SoundEngine();
