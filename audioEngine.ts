// Web Audio procedural sound engine (zero external audio files)
// Routing: sfxBus / ambienceBus / uiBus -> masterGain -> DynamicsCompressor -> destination
// Reference levels: SFX ~ -10 dBFS (0.316), UI ~ -14 dBFS (0.200), Ambience ~ -26 dBFS (0.050)

const DB_MINUS_10 = 0.316;
const DB_MINUS_14 = 0.200;
const DB_MINUS_26 = 0.050;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

function normalizeAudioBuffer(buffer: AudioBuffer): AudioBuffer {
  let maxAbs = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const ch = buffer.getChannelData(c);
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > maxAbs) maxAbs = a;
    }
  }
  if (maxAbs > 1e-6 && maxAbs !== 1) {
    const inv = 1 / maxAbs;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const ch = buffer.getChannelData(c);
      for (let i = 0; i < ch.length; i++) {
        ch[i] *= inv;
      }
    }
  }
  return buffer;
}

function createNoiseBuffer(
  ctx: AudioContext,
  durationSec: number,
  color: 'white' | 'pink' | 'brown' = 'white',
): AudioBuffer {
  const length = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let lastOut = 0;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (color === 'white') {
      data[i] = white;
    } else if (color === 'pink') {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = b0 + b1 + b2 + white * 0.1848;
    } else {
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut;
    }
  }
  return normalizeAudioBuffer(buffer);
}

function createRoomImpulseBuffer(
  ctx: AudioContext,
  durationSec = 0.18,
  decayRate = 4.2,
): AudioBuffer {
  const length = Math.max(64, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const ch = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-t * decayRate);
    }
  }
  return normalizeAudioBuffer(buffer);
}

function createSpatialPanner(
  ctx: AudioContext,
  x: number,
  y: number,
  z: number,
  refDistance = 1.6,
  maxDistance = 18,
  rolloffFactor = 1.35,
): PannerNode {
  const panner = ctx.createPanner();
  panner.panningModel = 'HRTF';
  panner.distanceModel = 'inverse';
  panner.refDistance = refDistance;
  panner.maxDistance = maxDistance;
  panner.rolloffFactor = rolloffFactor;
  panner.coneInnerAngle = 360;
  panner.coneOuterAngle = 360;
  panner.coneOuterGain = 1;
  panner.positionX.value = x;
  panner.positionY.value = y;
  panner.positionZ.value = z;
  return panner;
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private uiBus: GainNode | null = null;

  private smallReverb: ConvolverNode | null = null;
  private tileNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;

  private ambienceBedGain: GainNode | null = null;
  private uvHumGain: GainNode | null = null;
  private ambienceStarted = false;
  private wingAmbienceActive = false;

  private muted = false;
  private masterVolume = 0.85;
  private effectsVolume = 0.9;
  private ambienceVolume = 0.75;
  private stepParity = 0;

  get sampleRate(): number | null {
    return this.ctx?.sampleRate ?? null;
  }

  unlock(playChime = false): boolean {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        const ctx = this.ctx;

        this.compressor = ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 12;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.003;
        this.compressor.release.value = 0.18;

        this.masterGain = ctx.createGain();
        this.sfxBus = ctx.createGain();
        this.ambienceBus = ctx.createGain();
        this.uiBus = ctx.createGain();

        this.sfxBus.connect(this.masterGain);
        this.ambienceBus.connect(this.masterGain);
        this.uiBus.connect(this.masterGain);
        this.masterGain.connect(this.compressor);
        this.compressor.connect(ctx.destination);

        this.tileNoiseBuf = createNoiseBuffer(ctx, 0.25, 'white');
        this.whiteNoiseBuf = createNoiseBuffer(ctx, 2.0, 'white');
        this.pinkNoiseBuf = createNoiseBuffer(ctx, 3.0, 'pink');

        this.smallReverb = ctx.createConvolver();
        this.smallReverb.buffer = createRoomImpulseBuffer(ctx, 0.2, 4.5);
        const revGain = ctx.createGain();
        revGain.gain.value = 0.28;
        this.smallReverb.connect(revGain);
        revGain.connect(this.sfxBus);

        this.applyBusVolumes(true);
        console.info(`[AUDIO] AudioContext ready — sampleRate: ${ctx.sampleRate} Hz`);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      if (!this.ambienceStarted) {
        this.startContinuousAmbience();
      }

      if (playChime) {
        this.playStartChime();
      }

      return true;
    } catch {
      return false;
    }
  }

  private applyBusVolumes(immediate = false): void {
    if (!this.ctx || !this.masterGain || !this.sfxBus || !this.uiBus || !this.ambienceBus) {
      return;
    }
    const now = this.ctx.currentTime;
    const masterTarget = this.muted ? 0 : this.masterVolume;
    const fxTarget = this.effectsVolume;
    const ambTarget = this.ambienceVolume;

    if (immediate) {
      this.masterGain.gain.setValueAtTime(masterTarget, now);
      this.sfxBus.gain.setValueAtTime(fxTarget, now);
      this.uiBus.gain.setValueAtTime(fxTarget, now);
      this.ambienceBus.gain.setValueAtTime(ambTarget, now);
    } else {
      this.masterGain.gain.setTargetAtTime(masterTarget, now, 0.03);
      this.sfxBus.gain.setTargetAtTime(fxTarget, now, 0.03);
      this.uiBus.gain.setTargetAtTime(fxTarget, now, 0.03);
      this.ambienceBus.gain.setTargetAtTime(ambTarget, now, 0.04);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyBusVolumes();
  }

  setMasterVolume(value: number): void {
    this.masterVolume = Math.max(0, Math.min(1, value));
    this.applyBusVolumes();
  }

  setEffectsVolume(value: number): void {
    this.effectsVolume = Math.max(0, Math.min(1, value));
    this.applyBusVolumes();
  }

  setAmbienceVolume(value: number): void {
    this.ambienceVolume = Math.max(0, Math.min(1, value));
    this.applyBusVolumes();
  }

  setWingAmbienceActive(active: boolean): void {
    this.wingAmbienceActive = active;
    if (this.ctx && this.ambienceBedGain) {
      const now = this.ctx.currentTime;
      this.ambienceBedGain.gain.cancelScheduledValues(now);
      this.ambienceBedGain.gain.setTargetAtTime(active ? 1.0 : 0.22, now, 0.25);
    }
  }

  updateListener(pos: Vec3Like, forward: Vec3Like, up: Vec3Like): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    if (l.positionX) {
      l.positionX.value = pos.x;
      l.positionY.value = pos.y;
      l.positionZ.value = pos.z;
      l.forwardX.value = forward.x;
      l.forwardY.value = forward.y;
      l.forwardZ.value = forward.z;
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    } else {
      const legacy = l as unknown as {
        setPosition?: (x: number, y: number, z: number) => void;
        setOrientation?: (fx: number, fy: number, fz: number, ux: number, uy: number, uz: number) => void;
      };
      legacy.setPosition?.(pos.x, pos.y, pos.z);
      legacy.setOrientation?.(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  private startContinuousAmbience(): void {
    if (!this.ctx || !this.ambienceBus || !this.sfxBus || this.ambienceStarted) return;
    this.ambienceStarted = true;
    const ctx = this.ctx;

    this.ambienceBedGain = ctx.createGain();
    this.ambienceBedGain.gain.value = this.wingAmbienceActive ? 1.0 : 0.22;
    this.ambienceBedGain.connect(this.ambienceBus);

    // 1. Low room tone (~56 Hz warm resonance + dark pink air bed) -> ~ -26 dBFS total
    const roomOsc = ctx.createOscillator();
    roomOsc.type = 'sine';
    roomOsc.frequency.value = 56;
    const roomOscGain = ctx.createGain();
    roomOscGain.gain.value = DB_MINUS_26 * 0.45;
    roomOsc.connect(roomOscGain);
    roomOscGain.connect(this.ambienceBedGain);
    roomOsc.start();

    if (this.pinkNoiseBuf) {
      const roomAir = ctx.createBufferSource();
      roomAir.buffer = this.pinkNoiseBuf;
      roomAir.loop = true;
      const roomLp = ctx.createBiquadFilter();
      roomLp.type = 'lowpass';
      roomLp.frequency.value = 160;
      const airGain = ctx.createGain();
      airGain.gain.value = DB_MINUS_26 * 0.55;
      roomAir.connect(roomLp);
      roomLp.connect(airGain);
      airGain.connect(this.ambienceBedGain);
      roomAir.start();

      // 2. Distant HVAC mechanical air handler loop
      const hvac = ctx.createBufferSource();
      hvac.buffer = this.pinkNoiseBuf;
      hvac.loop = true;
      const hvacBp = ctx.createBiquadFilter();
      hvacBp.type = 'bandpass';
      hvacBp.frequency.value = 210;
      hvacBp.Q.value = 1.4;
      const hvacGain = ctx.createGain();
      hvacGain.gain.value = DB_MINUS_26 * 0.45;
      hvac.connect(hvacBp);
      hvacBp.connect(hvacGain);
      hvacGain.connect(this.ambienceBedGain);
      hvac.start();

      // 3. Quiet wind + distant city loop positioned at Lab dusk window (-9.5, 1.85, -12.0)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = this.pinkNoiseBuf;
      windSrc.loop = true;
      const windBp = ctx.createBiquadFilter();
      windBp.type = 'bandpass';
      windBp.frequency.value = 340;
      windBp.Q.value = 1.1;
      const windLfo = ctx.createOscillator();
      windLfo.type = 'sine';
      windLfo.frequency.value = 0.13;
      const windLfoGain = ctx.createGain();
      windLfoGain.gain.value = 120;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(windBp.frequency);
      windLfo.start();

      const windowGain = ctx.createGain();
      windowGain.gain.value = DB_MINUS_26 * 1.1;
      const windowPanner = createSpatialPanner(ctx, -9.5, 1.85, -12.0, 2.0, 12, 1.4);
      windSrc.connect(windBp);
      windBp.connect(windowGain);
      windowGain.connect(windowPanner);
      windowPanner.connect(this.ambienceBedGain);
      windSrc.start();
    }

    // 4. Spatial fluorescent ballast buzz near the three corridor ceiling tubes
    const tubePositions: Array<[number, number, number, number]> = [
      [0, 3.15, 0, 1.0],
      [-8, 3.15, 0, 0.72],
      [8.5, 3.15, 0, 0.72],
    ];
    for (const [tx, ty, tz, weight] of tubePositions) {
      const humOsc = ctx.createOscillator();
      humOsc.type = 'sawtooth';
      humOsc.frequency.value = 120;
      const humFilter = ctx.createBiquadFilter();
      humFilter.type = 'bandpass';
      humFilter.frequency.value = 240;
      humFilter.Q.value = 2.6;
      const humGain = ctx.createGain();
      humGain.gain.value = DB_MINUS_26 * 0.85 * weight;
      const panner = createSpatialPanner(ctx, tx, ty, tz, 1.8, 9.5, 1.6);
      humOsc.connect(humFilter);
      humFilter.connect(humGain);
      humGain.connect(panner);
      panner.connect(this.ambienceBedGain);
      humOsc.start();
    }

    // 5. Spatial vending machine cooling compressor hum at (1.9, 1.0, 1.55)
    const vendOsc = ctx.createOscillator();
    vendOsc.type = 'triangle';
    vendOsc.frequency.value = 92;
    const vendFilter = ctx.createBiquadFilter();
    vendFilter.type = 'lowpass';
    vendFilter.frequency.value = 240;
    const vendGain = ctx.createGain();
    vendGain.gain.value = DB_MINUS_26 * 0.9;
    const vendPanner = createSpatialPanner(ctx, 1.9, 1.0, 1.55, 1.2, 8.0, 1.7);
    vendOsc.connect(vendFilter);
    vendFilter.connect(vendGain);
    vendGain.connect(vendPanner);
    vendPanner.connect(this.ambienceBedGain);
    vendOsc.start();

    // 6. Spatial CCTV monitor hum in Staff Room (4.65, 1.04, 9.35)
    const cctvOsc = ctx.createOscillator();
    cctvOsc.type = 'sine';
    cctvOsc.frequency.value = 185;
    const cctvGain = ctx.createGain();
    cctvGain.gain.value = DB_MINUS_26 * 0.65;
    const cctvPanner = createSpatialPanner(ctx, 4.65, 1.04, 9.35, 1.0, 7.0, 1.8);
    cctvOsc.connect(cctvGain);
    cctvGain.connect(cctvPanner);
    cctvPanner.connect(this.ambienceBedGain);
    cctvOsc.start();

    // 7. UV torch hum oscillator (muted until UV torch is toggled on)
    const uvOscA = ctx.createOscillator();
    const uvOscB = ctx.createOscillator();
    uvOscA.type = 'sawtooth';
    uvOscA.frequency.value = 120;
    uvOscB.type = 'triangle';
    uvOscB.frequency.value = 242;
    const uvFilter = ctx.createBiquadFilter();
    uvFilter.type = 'bandpass';
    uvFilter.frequency.value = 280;
    uvFilter.Q.value = 2.4;
    this.uvHumGain = ctx.createGain();
    this.uvHumGain.gain.value = 0;

    uvOscA.connect(uvFilter);
    uvOscB.connect(uvFilter);
    uvFilter.connect(this.uvHumGain);
    this.uvHumGain.connect(this.sfxBus);
    uvOscA.start();
    uvOscB.start();
  }

  playStartChime(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [293.66, 440.0, 659.25];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.uiBus) return;
        const t0 = now + i * 0.055;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = i === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(DB_MINUS_14 * 0.85, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(t0);
        osc.stop(t0 + 0.45);
      });
    } catch {
      // Safe no-op
    }
  }

  playTestSound(): void {
    this.unlock(false);
    if (!this.ctx || !this.uiBus || !this.sfxBus) return;
    console.info(`[AUDIO TEST] Triggered test tone at sampleRate=${this.ctx.sampleRate} Hz`);
    this.playStartChime();
    setTimeout(() => this.playClueInspect(), 220);
  }

  playClick(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(580, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);

      gain.gain.setValueAtTime(DB_MINUS_14 * 0.82, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);

      osc.connect(gain);
      gain.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.06);
    } catch {
      // Safe no-op
    }
  }

  playPageFlip(): void {
    if (this.muted || !this.ctx || !this.uiBus || !this.whiteNoiseBuf) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.whiteNoiseBuf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(3100, now + 0.09);
      filter.Q.value = 1.6;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(DB_MINUS_14 * 0.92, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.uiBus);
      src.start(now);
      src.stop(now + 0.12);
    } catch {
      // Safe no-op
    }
  }

  playTypeTick(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(840 + Math.random() * 140, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.018);

      gain.gain.setValueAtTime(DB_MINUS_14 * 0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

      osc.connect(gain);
      gain.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.025);
    } catch {
      // Safe no-op
    }
  }

  playUvToggle(on: boolean): void {
    if (!this.ctx || !this.sfxBus) return;
    try {
      const now = this.ctx.currentTime;
      if (this.uvHumGain) {
        this.uvHumGain.gain.cancelScheduledValues(now);
        this.uvHumGain.gain.setTargetAtTime(on ? DB_MINUS_10 * 0.34 : 0, now, 0.05);
      }
      if (this.muted) return;

      // Mechanical switch click + coil engage
      const clickOsc = this.ctx.createOscillator();
      const clickGain = this.ctx.createGain();
      clickOsc.type = 'square';
      clickOsc.frequency.setValueAtTime(on ? 420 : 520, now);
      clickOsc.frequency.exponentialRampToValueAtTime(on ? 880 : 210, now + 0.045);
      clickGain.gain.setValueAtTime(DB_MINUS_10 * 0.72, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      clickOsc.connect(clickGain);
      clickGain.connect(this.sfxBus);
      clickOsc.start(now);
      clickOsc.stop(now + 0.065);

      if (this.tileNoiseBuf) {
        const snap = this.ctx.createBufferSource();
        snap.buffer = this.tileNoiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2400;
        const snapGain = this.ctx.createGain();
        snapGain.gain.setValueAtTime(DB_MINUS_10 * 0.65, now);
        snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
        snap.connect(hp);
        hp.connect(snapGain);
        snapGain.connect(this.sfxBus);
        snap.start(now);
        snap.stop(now + 0.03);
      }
    } catch {
      // Safe no-op
    }
  }

  playDoorSlide(opening: boolean, pos?: Vec3Like): void {
    if (this.muted || !this.ctx || !this.sfxBus || !this.whiteNoiseBuf) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const out: AudioNode = pos
        ? createSpatialPanner(ctx, pos.x, pos.y, pos.z, 1.8, 16, 1.35)
        : this.sfxBus;
      if (pos) {
        out.connect(this.sfxBus);
      }

      // Layer 1: Electric track motor whirr
      const motor = ctx.createOscillator();
      const motorGain = ctx.createGain();
      motor.type = 'triangle';
      motor.frequency.setValueAtTime(opening ? 130 : 225, now);
      motor.frequency.exponentialRampToValueAtTime(opening ? 235 : 120, now + 0.34);
      motorGain.gain.setValueAtTime(0.001, now);
      motorGain.gain.linearRampToValueAtTime(DB_MINUS_10 * 0.52, now + 0.04);
      motorGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      motor.connect(motorGain);
      motorGain.connect(out);
      motor.start(now);
      motor.stop(now + 0.38);

      // Layer 2: Brushed metal slide rail noise
      const noise = ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(opening ? 620 : 980, now);
      filter.frequency.exponentialRampToValueAtTime(opening ? 1350 : 480, now + 0.32);
      filter.Q.value = 2.0;
      const slideGain = ctx.createGain();
      slideGain.gain.setValueAtTime(0.001, now);
      slideGain.gain.linearRampToValueAtTime(DB_MINUS_10 * 0.78, now + 0.05);
      slideGain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      noise.connect(filter);
      filter.connect(slideGain);
      slideGain.connect(out);
      noise.start(now);
      noise.stop(now + 0.36);

      // Layer 3: Rubber stop / latch thump
      const thumpAt = now + 0.31;
      const thump = ctx.createOscillator();
      const thumpGain = ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(118, thumpAt);
      thump.frequency.exponentialRampToValueAtTime(46, thumpAt + 0.08);
      thumpGain.gain.setValueAtTime(DB_MINUS_10 * 0.85, thumpAt);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, thumpAt + 0.09);
      thump.connect(thumpGain);
      thumpGain.connect(out);
      thump.start(thumpAt);
      thump.stop(thumpAt + 0.1);
    } catch {
      // Safe no-op
    }
  }

  playClueInspect(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [587.33, 880.0];
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.uiBus) return;
        const t0 = now + idx * 0.06;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(DB_MINUS_14 * 0.9, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.28);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(t0);
        osc.stop(t0 + 0.3);
      });
    } catch {
      // Safe no-op
    }
  }

  playGutCheck(isAnomaly: boolean): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Double-thump heartbeat ("lub-dub")
      const beats = [
        { offset: 0, startF: isAnomaly ? 74 : 68, peak: DB_MINUS_10 * 0.95 },
        { offset: 0.19, startF: isAnomaly ? 92 : 78, peak: DB_MINUS_10 * 0.78 },
      ];
      for (const b of beats) {
        const t0 = now + b.offset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(b.startF, t0);
        osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.14);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(b.peak, t0 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 0.18);
      }

      if (isAnomaly) {
        // Subtle anomalous harmonic ring
        const chime = ctx.createOscillator();
        const cg = ctx.createGain();
        chime.type = 'triangle';
        chime.frequency.setValueAtTime(493.88, now + 0.04);
        chime.frequency.exponentialRampToValueAtTime(440, now + 0.45);
        cg.gain.setValueAtTime(0.001, now + 0.04);
        cg.gain.linearRampToValueAtTime(DB_MINUS_10 * 0.45, now + 0.08);
        cg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        chime.connect(cg);
        cg.connect(this.sfxBus);
        chime.start(now + 0.04);
        chime.stop(now + 0.5);
      }
    } catch {
      // Safe no-op
    }
  }

  playFootstep(surface: 'wood' | 'tile', running = false): void {
    if (this.muted || !this.ctx || !this.sfxBus || !this.tileNoiseBuf) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      this.stepParity = (this.stepParity + 1) % 2;
      const side = this.stepParity === 0 ? -1 : 1;
      const pitchVar = (side === -1 ? 0.96 : 1.04) * (0.95 + Math.random() * 0.1);
      const levelScale = running ? 1.0 : 0.78;

      const panner = ctx.createStereoPanner();
      panner.pan.value = side * 0.14;
      panner.connect(this.sfxBus);
      if (this.smallReverb) {
        panner.connect(this.smallReverb);
      }

      if (surface === 'tile') {
        // Heel click (crisp bandpass transient)
        const click = ctx.createBufferSource();
        click.buffer = this.tileNoiseBuf;
        const clickBp = ctx.createBiquadFilter();
        clickBp.type = 'bandpass';
        clickBp.frequency.value = 1850 * pitchVar;
        clickBp.Q.value = 2.8;
        const clickGain = ctx.createGain();
        clickGain.gain.setValueAtTime(DB_MINUS_10 * 0.76 * levelScale, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        click.connect(clickBp);
        clickBp.connect(clickGain);
        clickGain.connect(panner);
        click.start(now);
        click.stop(now + 0.05);

        // Soft sole thud
        const thud = ctx.createOscillator();
        const thudGain = ctx.createGain();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(125 * pitchVar, now);
        thud.frequency.exponentialRampToValueAtTime(52, now + 0.055);
        thudGain.gain.setValueAtTime(DB_MINUS_10 * 0.56 * levelScale, now);
        thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        thud.connect(thudGain);
        thudGain.connect(panner);
        thud.start(now);
        thud.stop(now + 0.07);
      } else {
        // Wood: hollow plank knock
        const knock = ctx.createOscillator();
        const knockGain = ctx.createGain();
        knock.type = 'triangle';
        knock.frequency.setValueAtTime(165 * pitchVar, now);
        knock.frequency.exponentialRampToValueAtTime(74, now + 0.075);
        knockGain.gain.setValueAtTime(DB_MINUS_10 * 0.85 * levelScale, now);
        knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        knock.connect(knockGain);
        knockGain.connect(panner);
        knock.start(now);
        knock.stop(now + 0.09);

        // Resonant wood grain transient
        const scuff = ctx.createBufferSource();
        scuff.buffer = this.tileNoiseBuf;
        const woodBp = ctx.createBiquadFilter();
        woodBp.type = 'bandpass';
        woodBp.frequency.value = 410 * pitchVar;
        woodBp.Q.value = 3.5;
        const scuffGain = ctx.createGain();
        scuffGain.gain.setValueAtTime(DB_MINUS_10 * 0.72 * levelScale, now);
        scuffGain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        scuff.connect(woodBp);
        woodBp.connect(scuffGain);
        scuffGain.connect(panner);
        scuff.start(now);
        scuff.stop(now + 0.07);
      }
    } catch {
      // Safe no-op
    }
  }

  playDeflectTap(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(115, now + 0.085);
      gain.gain.setValueAtTime(DB_MINUS_14 * 0.92, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      osc.connect(gain);
      gain.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.1);
    } catch {
      // Safe no-op
    }
  }

  playCrackStinger(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Low dramatic impact hit
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(105, now);
      sub.frequency.exponentialRampToValueAtTime(36, now + 0.42);
      subGain.gain.setValueAtTime(DB_MINUS_10 * 0.98, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      sub.connect(subGain);
      subGain.connect(this.sfxBus);
      sub.start(now);
      sub.stop(now + 0.5);

      // Rising amber shimmer chord
      const chord = [220, 329.63, 440, 659.25, 880];
      const shimmerFilter = ctx.createBiquadFilter();
      shimmerFilter.type = 'lowpass';
      shimmerFilter.frequency.setValueAtTime(600, now);
      shimmerFilter.frequency.exponentialRampToValueAtTime(3800, now + 0.55);
      shimmerFilter.connect(this.sfxBus);

      chord.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(f * 0.98, now + idx * 0.025);
        osc.frequency.exponentialRampToValueAtTime(f * 1.01, now + 0.85);
        gain.gain.setValueAtTime(0.001, now + idx * 0.025);
        gain.gain.linearRampToValueAtTime(DB_MINUS_10 * 0.34, now + idx * 0.025 + 0.06);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
        osc.connect(gain);
        gain.connect(shimmerFilter);
        osc.start(now + idx * 0.025);
        osc.stop(now + 1.0);
      });
    } catch {
      // Safe no-op
    }
  }

  playKeypadBeep(digit = 5): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const base = 580 + digit * 36;
      [base, base * 1.33].forEach((f) => {
        if (!this.ctx || !this.uiBus) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(DB_MINUS_14 * 0.55, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(now);
        osc.stop(now + 0.08);
      });
    } catch {
      // Safe no-op
    }
  }

  playKeypadBuzz(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      [0, 0.12].forEach((offset) => {
        if (!this.ctx || !this.uiBus) return;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 950;
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(140, now + offset);
        gain.gain.setValueAtTime(DB_MINUS_14 * 0.9, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.uiBus);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      });
    } catch {
      // Safe no-op
    }
  }

  playKeypadUnlock(): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    try {
      const now = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        if (!this.ctx || !this.sfxBus) return;
        const t0 = now + i * 0.065;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(DB_MINUS_10 * 0.72, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
        osc.connect(gain);
        gain.connect(this.sfxBus);
        osc.start(t0);
        osc.stop(t0 + 0.38);
      });
    } catch {
      // Safe no-op
    }
  }

  playLockerCreak(pos?: Vec3Like): void {
    if (this.muted || !this.ctx || !this.sfxBus) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const out: AudioNode = pos
        ? createSpatialPanner(ctx, pos.x, pos.y, pos.z, 1.5, 14, 1.4)
        : this.sfxBus;
      if (pos) out.connect(this.sfxBus);

      const carrier = ctx.createOscillator();
      carrier.type = 'sawtooth';
      carrier.frequency.setValueAtTime(210, now);
      carrier.frequency.linearRampToValueAtTime(295, now + 0.22);
      carrier.frequency.linearRampToValueAtTime(175, now + 0.58);

      const mod = ctx.createOscillator();
      mod.type = 'sine';
      mod.frequency.value = 18;
      const modGain = ctx.createGain();
      modGain.gain.value = 34;
      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640;
      bp.Q.value = 4.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(DB_MINUS_10 * 0.8, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);

      carrier.connect(bp);
      bp.connect(gain);
      gain.connect(out);
      carrier.start(now);
      mod.start(now);
      carrier.stop(now + 0.64);
      mod.stop(now + 0.64);
    } catch {
      // Safe no-op
    }
  }

  playPaChime(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      [783.99, 659.25, 523.25].forEach((freq, i) => {
        if (!this.ctx || !this.uiBus) return;
        const t0 = now + i * 0.22;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.001, t0);
        gain.gain.linearRampToValueAtTime(DB_MINUS_14 * 0.95, t0 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.68);
        osc.connect(gain);
        gain.connect(this.uiBus);
        osc.start(t0);
        osc.stop(t0 + 0.72);
      });
    } catch {
      // Safe no-op
    }
  }

  playCctvScrub(): void {
    if (this.muted || !this.ctx || !this.uiBus) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(460, now);
      osc.frequency.exponentialRampToValueAtTime(260, now + 0.028);
      gain.gain.setValueAtTime(DB_MINUS_14 * 0.65, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
      osc.connect(gain);
      gain.connect(this.uiBus);
      osc.start(now);
      osc.stop(now + 0.035);
    } catch {
      // Safe no-op
    }
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.compressor = null;
      this.masterGain = null;
      this.sfxBus = null;
      this.ambienceBus = null;
      this.uiBus = null;
      this.smallReverb = null;
      this.ambienceBedGain = null;
      this.uvHumGain = null;
      this.ambienceStarted = false;
    }
  }
}

export const audioEngine = new AudioEngine();
