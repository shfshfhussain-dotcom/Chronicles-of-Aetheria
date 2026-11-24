import { WeaponCategory } from './types';

export type MusicSituation =
  | 'title'
  | 'green'
  | 'village'
  | 'forest'
  | 'dark'
  | 'frozen'
  | 'desert'
  | 'volcanic'
  | 'coastal'
  | 'combat'
  | 'boss_p1'
  | 'boss_p2'
  | 'boss_p3'
  | 'victory';

interface ThemeConfig {
  bpm: number;
  chords: [number, number, number][]; // 4 MIDI triads across 32 steps
  bass: number[];
  melodyScale: number[];
  lead: 'strings' | 'harp' | 'flute' | 'brass' | 'crystalline' | 'oud';
  drumIntensity: number; // 0..1
}

const THEMES: Record<MusicSituation, ThemeConfig> = {
  title: {
    bpm: 74,
    // Noble D Dorian fantasy progression: Dm - C - Bb - A7/C
    chords: [
      [50, 57, 62],
      [48, 55, 60],
      [46, 53, 58],
      [45, 52, 57],
    ],
    bass: [38, 36, 34, 33],
    melodyScale: [62, 64, 65, 67, 69, 72, 74, 76],
    lead: 'strings',
    drumIntensity: 0.25,
  },
  green: {
    bpm: 88,
    // Pastoral C Major / Mixolydian: C - G - Am - F
    chords: [
      [48, 55, 64],
      [43, 50, 59],
      [45, 52, 60],
      [41, 48, 57],
    ],
    bass: [36, 31, 33, 29],
    melodyScale: [60, 62, 64, 67, 69, 72, 74, 76],
    lead: 'flute',
    drumIntensity: 0.22,
  },
  village: {
    bpm: 96,
    // Warm Medieval Tavern/Town: G - C - D - G
    chords: [
      [43, 50, 59],
      [48, 55, 64],
      [50, 57, 66],
      [43, 50, 59],
    ],
    bass: [31, 36, 38, 31],
    melodyScale: [67, 69, 71, 74, 76, 79, 74, 71],
    lead: 'harp',
    drumIntensity: 0.42,
  },
  forest: {
    bpm: 80,
    // Mystical E Minor: Em - C - D - Bm
    chords: [
      [40, 47, 55],
      [48, 55, 64],
      [50, 57, 66],
      [47, 54, 62],
    ],
    bass: [40, 36, 38, 35],
    melodyScale: [64, 67, 69, 71, 74, 76, 79, 74],
    lead: 'flute',
    drumIntensity: 0.18,
  },
  dark: {
    bpm: 68,
    // Ominous A Phrygian: Am - Bb - Gm - E
    chords: [
      [45, 52, 60],
      [46, 53, 62],
      [43, 50, 58],
      [40, 47, 56],
    ],
    bass: [33, 34, 31, 28],
    melodyScale: [57, 58, 60, 64, 65, 69, 64, 58],
    lead: 'strings',
    drumIntensity: 0.35,
  },
  frozen: {
    bpm: 72,
    // Shimmering C Minor Winter: Cm - Ab - Eb - Bb
    chords: [
      [48, 55, 63],
      [44, 51, 60],
      [51, 58, 67],
      [46, 53, 62],
    ],
    bass: [36, 32, 39, 34],
    melodyScale: [60, 63, 67, 70, 72, 75, 79, 72],
    lead: 'crystalline',
    drumIntensity: 0.16,
  },
  desert: {
    bpm: 94,
    // Golden Dunes D Hijaz: D - Eb - Cm - D
    chords: [
      [50, 57, 66],
      [51, 58, 67],
      [48, 55, 63],
      [50, 57, 66],
    ],
    bass: [38, 39, 36, 38],
    melodyScale: [62, 63, 66, 67, 69, 70, 74, 69],
    lead: 'oud',
    drumIntensity: 0.52,
  },
  volcanic: {
    bpm: 108,
    // Volcanic Fury: Am - F - Dm - E
    chords: [
      [45, 52, 60],
      [41, 48, 57],
      [50, 57, 65],
      [40, 47, 56],
    ],
    bass: [33, 29, 38, 28],
    melodyScale: [57, 58, 61, 64, 65, 69, 64, 61],
    lead: 'brass',
    drumIntensity: 0.72,
  },
  coastal: {
    bpm: 92,
    // Sea Breeze F Lydian: F - G - Am - C
    chords: [
      [41, 48, 57],
      [43, 50, 59],
      [45, 52, 60],
      [48, 55, 64],
    ],
    bass: [29, 31, 33, 36],
    melodyScale: [65, 67, 69, 72, 74, 77, 74, 72],
    lead: 'harp',
    drumIntensity: 0.34,
  },
  combat: {
    bpm: 130,
    // Driving Heroic Combat: Dm - Bb - C - A
    chords: [
      [50, 57, 65],
      [46, 53, 62],
      [48, 55, 64],
      [45, 52, 61],
    ],
    bass: [38, 34, 36, 33],
    melodyScale: [62, 65, 67, 69, 70, 74, 72, 69],
    lead: 'brass',
    drumIntensity: 0.85,
  },
  boss_p1: {
    bpm: 136,
    chords: [
      [48, 55, 63],
      [44, 51, 60],
      [41, 48, 56],
      [43, 50, 59],
    ],
    bass: [36, 32, 29, 31],
    melodyScale: [60, 63, 65, 67, 68, 72, 70, 67],
    lead: 'brass',
    drumIntensity: 0.9,
  },
  boss_p2: {
    bpm: 148,
    chords: [
      [48, 55, 63],
      [46, 53, 61],
      [44, 51, 60],
      [43, 50, 59],
    ],
    bass: [36, 34, 32, 31],
    melodyScale: [60, 62, 63, 67, 68, 72, 75, 74],
    lead: 'brass',
    drumIntensity: 0.96,
  },
  boss_p3: {
    bpm: 160,
    chords: [
      [48, 55, 64],
      [49, 56, 65],
      [43, 50, 59],
      [44, 51, 60],
    ],
    bass: [36, 37, 31, 32],
    melodyScale: [60, 61, 64, 67, 68, 72, 76, 79],
    lead: 'brass',
    drumIntensity: 1.0,
  },
  victory: {
    bpm: 102,
    chords: [
      [48, 55, 64],
      [41, 48, 57],
      [43, 50, 59],
      [48, 55, 64],
    ],
    bass: [36, 29, 31, 36],
    melodyScale: [60, 64, 67, 72, 74, 76, 79, 84],
    lead: 'brass',
    drumIntensity: 0.55,
  },
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class FantasyAudioManager {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delaySend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public masterVol = 0.72;
  public musicVol = 0.58;
  public sfxVol = 0.82;
  public muted = false;

  private currentTheme: MusicSituation = 'title';
  private stepIdx = 0;
  private nextStepTime = 0;
  private schedulerTimer: number | null = null;
  private activeVoices = 0;
  private maxVoices = 16;
  private lastFootstepTime = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ua = (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (!this.ctx && ua && !ua.hasBeenActive) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      // Studio Master Chain: Compressor -> Master Gain -> Destination
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 3.5;
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      // Warm 4-Tap Schroeder Hall Reverb Network (ultra-low CPU, zero FFT stall)
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.28;
      const revFilter = this.ctx.createBiquadFilter();
      revFilter.type = 'lowpass';
      revFilter.frequency.value = 1850;
      revFilter.connect(this.compressor);
      for (const [dt, fb] of [
        [0.037, 0.52],
        [0.053, 0.48],
        [0.079, 0.44],
        [0.113, 0.4],
      ] as [number, number][]) {
        const d = this.ctx.createDelay(0.5);
        d.delayTime.value = dt;
        const g = this.ctx.createGain();
        g.gain.value = fb;
        this.reverbSend.connect(d);
        d.connect(g);
        g.connect(d);
        d.connect(revFilter);
      }

      // Warm Stereo Delay Bus (for harp, flute, magic)
      this.delayNode = this.ctx.createDelay(1.0);
      this.delayNode.delayTime.value = 0.32;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.28;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1650;
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.2;

      this.delaySend.connect(this.delayNode);
      this.delayNode.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(this.delayNode);
      delayFilter.connect(this.compressor);

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.createNoiseBuffer();
      this.applyVolumes();
      this.startMusicLoop();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 1.5;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setVolumes(master: number, music: number, sfx: number, muted: boolean): void {
    this.masterVol = master;
    this.musicVol = music;
    this.sfxVol = sfx;
    this.muted = muted;
    this.applyVolumes();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyVolumes();
    return this.muted;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.52, now, 0.1);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.82, now, 0.04);
  }

  public setMusicSituation(next: MusicSituation): void {
    if (this.currentTheme === next) return;
    this.currentTheme = next;
    if (this.ctx && this.musicGain) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(this.musicVol * 0.16, now, 0.2);
      this.musicGain.gain.setTargetAtTime(this.musicVol * 0.52, now + 0.38, 0.35);
    }
  }

  private startMusicLoop(): void {
    if (this.schedulerTimer !== null || !this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.schedulerTimer = window.setInterval(() => this.tickMusic(), 80);
  }

  public stopAllLoops(): void {
    if (this.schedulerTimer !== null) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private tickMusic(): void {
    if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
    if (this.ctx.currentTime <= 0.01) return;
    const cfg = THEMES[this.currentTheme];
    const stepDur = 60 / cfg.bpm / 2; // eighth-note pulse

    if (this.nextStepTime < this.ctx.currentTime) {
      this.nextStepTime = this.ctx.currentTime + 0.04;
    }

    let steps = 0;
    while (this.nextStepTime < this.ctx.currentTime + 0.16 && steps < 2) {
      this.scheduleMusicStep(this.nextStepTime, stepDur, cfg, this.stepIdx);
      this.nextStepTime += stepDur;
      this.stepIdx = (this.stepIdx + 1) % 32;
      steps++;
    }
  }

  private scheduleMusicStep(t: number, stepDur: number, cfg: ThemeConfig, step: number): void {
    if (!this.ctx || !this.musicGain || this.activeVoices > this.maxVoices) return;

    const bar = Math.floor(step / 8) % 4;
    const localStep = step % 8;
    const chord = cfg.chords[bar];
    const bassMidi = cfg.bass[bar];

    // 1. Lush Sustained Orchestral String Pad at start of each 8-step bar
    if (localStep === 0) {
      this.playStringsPad(chord, t, stepDur * 7.6, 0.075);
      // Deep Warm Bass Drone / Cello
      this.playWarmBass(midiToFreq(bassMidi), t, stepDur * 7.2, 0.19);
    } else if (cfg.drumIntensity > 0.65 && localStep === 4) {
      this.playWarmBass(midiToFreq(bassMidi), t, stepDur * 3.4, 0.15);
    }

    // 2. Celtic Harp / Lute Arpeggiated Accompaniment
    if (localStep % 2 === 0 || cfg.lead === 'harp' || cfg.lead === 'oud') {
      const arpNote = chord[(localStep + bar) % 3] + 12;
      this.playHarpPluck(midiToFreq(arpNote), t, stepDur * 2.2, 0.085, (localStep % 4 - 1.5) * 0.25);
    }

    // 3. Expressive 32-Step A/B Fantasy Lead Motif
    const motifA = [0, -1, 2, 4, 3, -1, 5, 4, 2, -1, 4, 3, 1, -1, 2, 0];
    const motifB = [4, -1, 6, 5, 4, 2, 3, -1, 5, 7, 6, 4, 3, 2, 0, -1];
    const deg = step < 16 ? motifA[step] : motifB[step - 16];

    if (deg >= 0) {
      const freq = midiToFreq(cfg.melodyScale[deg % cfg.melodyScale.length]);
      if (cfg.lead === 'flute') {
        this.playWoodenFlute(freq, t, stepDur * 2.2, 0.13);
      } else if (cfg.lead === 'strings') {
        this.playLeadString(freq, t, stepDur * 2.4, 0.11);
      } else if (cfg.lead === 'crystalline') {
        this.playCrystallineBell(freq * 2, t, stepDur * 2.6, 0.09);
      } else if (cfg.lead === 'brass') {
        this.playWarBrass(freq, t, stepDur * 1.9, 0.12);
      } else {
        this.playHarpPluck(freq, t, stepDur * 2.4, 0.14, 0.1);
      }
    }

    // 4. Layered Timpani, Frame Drum & Tambourine Percussion
    if (cfg.drumIntensity > 0.15) {
      if (localStep === 0) {
        this.playTimpani(t, 64, 0.24 * cfg.drumIntensity, 0.32);
      } else if (localStep === 4 && cfg.drumIntensity > 0.35) {
        this.playTimpani(t, 76, 0.16 * cfg.drumIntensity, 0.22);
      } else if (cfg.drumIntensity > 0.65 && localStep % 2 === 1) {
        this.playTimpani(t, 118, 0.11 * cfg.drumIntensity, 0.12);
      }
      if (cfg.drumIntensity > 0.3 && localStep % 2 === 1) {
        this.playShaker(t, 0.035 * cfg.drumIntensity);
      }
    }
  }

  // === MULTI-OSCILLATOR STUDIO INSTRUMENTS ===

  private routeToBus(node: AudioNode, dryDest: AudioNode, reverbAmt: number, delayAmt = 0, pan = 0): AudioNode[] {
    const cleanup: AudioNode[] = [node];
    if (!this.ctx) return cleanup;
    if (Math.abs(pan) > 0.02 && this.ctx.createStereoPanner) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(dryDest);
      cleanup.push(panner);
      if (reverbAmt > 0 && this.reverbSend) {
        const rs = this.ctx.createGain();
        rs.gain.value = reverbAmt;
        panner.connect(rs);
        rs.connect(this.reverbSend);
        cleanup.push(rs);
      }
      if (delayAmt > 0 && this.delaySend) {
        const ds = this.ctx.createGain();
        ds.gain.value = delayAmt;
        panner.connect(ds);
        ds.connect(this.delaySend);
        cleanup.push(ds);
      }
    } else {
      node.connect(dryDest);
      if (reverbAmt > 0 && this.reverbSend) {
        const rs = this.ctx.createGain();
        rs.gain.value = reverbAmt;
        node.connect(rs);
        rs.connect(this.reverbSend);
        cleanup.push(rs);
      }
      if (delayAmt > 0 && this.delaySend) {
        const ds = this.ctx.createGain();
        ds.gain.value = delayAmt;
        node.connect(ds);
        ds.connect(this.delaySend);
        cleanup.push(ds);
      }
    }
    return cleanup;
  }

  private disconnectNodes(nodes: AudioNode[]): void {
    for (const n of nodes) {
      try {
        n.disconnect();
      } catch {
        // already disconnected
      }
    }
  }

  private playStringsPad(chord: number[], startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    for (let idx = 0; idx < chord.length; idx++) {
      if (this.activeVoices >= this.maxVoices) break;
      const freq = midiToFreq(chord[idx]);
      for (const detune of [-8, 8]) {
        this.activeVoices++;
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, startTime);
        osc.detune.setValueAtTime(detune, startTime);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(620, startTime);
        filter.frequency.linearRampToValueAtTime(1150, startTime + dur * 0.45);
        filter.frequency.linearRampToValueAtTime(580, startTime + dur);

        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.linearRampToValueAtTime(peak * 0.45, startTime + 0.35);
        gain.gain.setValueAtTime(peak * 0.4, startTime + dur - 0.3);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

        osc.connect(filter);
        filter.connect(gain);
        const bus = this.routeToBus(gain, this.musicGain, 0.75, 0, (idx - 1) * 0.35);
        osc.start(startTime);
        osc.stop(startTime + dur + 0.04);
        osc.onended = () => {
          this.activeVoices = Math.max(0, this.activeVoices - 1);
          this.disconnectNodes([osc, filter, ...bus]);
        };
      }
    }
  }

  private playWarmBass(freq: number, startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, startTime);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(340, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.35, 0, 0);
    osc.start(startTime);
    sub.start(startTime);
    osc.stop(startTime + dur + 0.03);
    sub.stop(startTime + dur + 0.03);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc, sub, filter, ...bus]);
    };
  }

  private playHarpPluck(freq: number, startTime: number, dur: number, peak: number, pan = 0): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, startTime);
    osc2.detune.setValueAtTime(4, startTime);

    filter.type = 'lowpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(Math.min(5200, freq * 6.5), startTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(220, freq * 1.15), startTime + dur);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.55, 0.45, pan);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.03);
    osc2.stop(startTime + dur + 0.03);
    osc1.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc1, osc2, filter, ...bus]);
    };
  }

  private playWoodenFlute(freq: number, startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, startTime);
    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.18;

    lfo.frequency.value = 5.4;
    lfoGain.gain.value = freq * 0.012;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.65, 0.35, -0.15);

    osc.start(startTime);
    harm.start(startTime);
    lfo.start(startTime);
    osc.stop(startTime + dur + 0.03);
    harm.stop(startTime + dur + 0.03);
    lfo.stop(startTime + dur + 0.03);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc, harm, lfo, lfoGain, harmGain, ...bus]);
    };
  }

  private playLeadString(freq: number, startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq, startTime);
    osc2.detune.setValueAtTime(10, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1450, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.72, 0.25, 0.12);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.03);
    osc2.stop(startTime + dur + 0.03);
    osc1.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc1, osc2, filter, ...bus]);
    };
  }

  private playWarBrass(freq: number, startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(freq * 0.5, startTime);

    filter.type = 'lowpass';
    filter.Q.value = 2.1;
    filter.frequency.setValueAtTime(320, startTime);
    filter.frequency.linearRampToValueAtTime(1950, startTime + 0.09);
    filter.frequency.exponentialRampToValueAtTime(650, startTime + dur);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.65, 0.15, 0);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.03);
    osc2.stop(startTime + dur + 0.03);
    osc1.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc1, osc2, filter, ...bus]);
    };
  }

  private playCrystallineBell(freq: number, startTime: number, dur: number, peak: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.01, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc1.connect(gain);
    osc2.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.85, 0.55, (Math.random() - 0.5) * 0.5);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + dur + 0.03);
    osc2.stop(startTime + dur + 0.03);
    osc1.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc1, osc2, ...bus]);
    };
  }

  private playTimpani(startTime: number, baseFreq: number, peak: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.activeVoices++;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.9, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.58, startTime + dur * 0.7);
    gain.gain.setValueAtTime(peak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
    osc.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.45, 0, 0);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
    osc.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      this.disconnectNodes([osc, ...bus]);
    };
  }

  private playShaker(startTime: number, peak: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 5200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.05);
    src.connect(hp);
    hp.connect(gain);
    const bus = this.routeToBus(gain, this.musicGain, 0.25, 0, 0.3);
    src.start(startTime, Math.random() * 0.4, 0.06);
    src.onended = () => this.disconnectNodes([src, hp, ...bus]);
  }

  // === PUNCHY STUDIO-LAYERED COMBAT & MAGIC SFX ===

  public playFootstep(surface: 'grass' | 'stone' | 'wood' | 'sand' | 'snow' | 'water', mounted: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFootstepTime < (mounted ? 0.16 : 0.23)) return;
    this.lastFootstepTime = now;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    const pitch = 0.92 + Math.random() * 0.16;
    if (surface === 'stone' || surface === 'wood') {
      filter.type = 'bandpass';
      filter.frequency.value = (surface === 'stone' ? 980 : 540) * pitch;
    } else if (surface === 'water') {
      filter.type = 'bandpass';
      filter.frequency.value = 1450 * pitch;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = (surface === 'snow' ? 680 : 880) * pitch;
    }

    gain.gain.setValueAtTime(mounted ? 0.12 : 0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (mounted ? 0.09 : 0.07));
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now, Math.random() * 0.4, 0.1);
  }

  public playWeaponSwing(category: WeaponCategory, isHeavy: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    if (category === 'shortbow' || category === 'longbow' || category === 'crossbow') {
      this.playSfxTone(category === 'crossbow' ? 165 : 220, now, 0.18, 'triangle', 0.26, 2200, 0.25);
      return;
    }
    if (category.includes('staff')) {
      this.playSfxTone(520, now, 0.25, 'sine', 0.18, 2800, 0.5);
      this.playSfxTone(780, now + 0.03, 0.26, 'triangle', 0.14, 3200, 0.5);
      return;
    }

    // Airy Blade Whoosh + Crisp Steel Shimmer
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    const base = isHeavy || category.includes('great') || category === 'hammer' ? 420 : 860;
    filter.frequency.setValueAtTime(base * 1.55, now);
    filter.frequency.exponentialRampToValueAtTime(base * 0.48, now + (isHeavy ? 0.26 : 0.16));
    gain.gain.setValueAtTime(isHeavy ? 0.34 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.28 : 0.17));
    src.connect(filter);
    filter.connect(gain);
    this.routeToBus(gain, this.sfxGain, 0.28, 0, 0);
    src.start(now, 0, 0.3);

    // Subtle steel harmonic
    this.playSfxTone(isHeavy ? 480 : 940, now, 0.12, 'sine', 0.08, 2800, 0.25);
  }

  public playHitImpact(heavy: boolean, crit: boolean, blocked: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    if (blocked) {
      this.playSfxTone(920, now, 0.28, 'triangle', 0.28, 3400, 0.55);
      this.playSfxTone(1380, now, 0.22, 'sine', 0.22, 3800, 0.55);
      return;
    }

    // Sub-bass punch
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy || crit ? 185 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.16);
    g.gain.setValueAtTime(heavy || crit ? 0.42 : 0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    this.routeToBus(g, this.sfxGain, 0.22, 0, 0);
    osc.start(now);
    osc.stop(now + 0.18);

    // Crisp impact crunch
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = crit ? 1800 : 950;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(heavy || crit ? 0.26 : 0.16, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0, 0.1);

    if (crit) {
      this.playSfxTone(1120, now, 0.22, 'sine', 0.2, 4200, 0.5);
    }
  }

  public playParryClang(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSfxTone(1180, now, 0.42, 'triangle', 0.34, 4500, 0.75);
    this.playSfxTone(1760, now + 0.015, 0.35, 'sine', 0.26, 4800, 0.75);
    this.playSfxTone(2640, now + 0.025, 0.25, 'sine', 0.16, 5200, 0.75);
  }

  public playQuake(intensity = 1.0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSfxTone(52, now, 0.75 * intensity, 'sawtooth', 0.48 * intensity, 170, 0.85);
    this.playSfxTone(78, now + 0.04, 0.65 * intensity, 'triangle', 0.4 * intensity, 220, 0.8);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, now);
    lp.frequency.exponentialRampToValueAtTime(50, now + 0.75);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55 * intensity, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.82);
    src.connect(lp);
    lp.connect(ng);
    this.routeToBus(ng, this.sfxGain, 0.75, 0.35, 0);
    src.start(now, 0, 0.85);
  }

  public playAbility(school: string): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(0.9);
    if (school === 'fire') {
      // Ignition boom + blazing noise roar
      this.playSfxTone(160, now, 0.45, 'sawtooth', 0.28, 1200, 0.55);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, now);
      lp.frequency.exponentialRampToValueAtTime(420, now + 0.55);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.32, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      src.connect(lp);
      lp.connect(ng);
      this.routeToBus(ng, this.sfxGain, 0.6, 0.2, 0);
      src.start(now, 0, 0.6);
    } else if (school === 'lightning') {
      // Crackling electric snap + thunder clap
      this.playSfxTone(880, now, 0.16, 'sawtooth', 0.22, 3800, 0.55);
      this.playSfxTone(1480, now + 0.04, 0.22, 'triangle', 0.2, 4200, 0.65);
      this.playSfxTone(110, now + 0.05, 0.48, 'sawtooth', 0.24, 650, 0.75);
    } else if (school === 'ice') {
      // Crystalline ice burst chimes
      [987, 1318, 1567, 1975].forEach((f, idx) => {
        this.playSfxTone(f, now + idx * 0.03, 0.38, 'sine', 0.18, 4800, 0.75);
      });
    } else if (school === 'warrior') {
      // Whirlwind steel cyclone + horn hit
      this.playSfxTone(293, now, 0.35, 'sawtooth', 0.22, 1600, 0.55);
      this.playSfxTone(440, now + 0.06, 0.32, 'triangle', 0.2, 2400, 0.55);
    } else {
      // Holy / Shadow arcane chord
      this.playSfxTone(523, now, 0.36, 'triangle', 0.22, 2800, 0.7);
      this.playSfxTone(784, now + 0.05, 0.4, 'sine', 0.2, 3200, 0.7);
    }
  }

  public playBossRoar(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const sub = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(44, now + 0.75);
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(59, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.75);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, now);
    gain.gain.setValueAtTime(0.36, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain);
    this.routeToBus(gain, this.sfxGain, 0.75, 0, 0);
    osc.start(now);
    sub.start(now);
    osc.stop(now + 0.82);
    sub.stop(now + 0.82);
  }

  public playPickupOrLevel(isLevelUp = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (isLevelUp) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        this.playSfxTone(f, now + idx * 0.08, 0.55, 'triangle', 0.24, 3800, 0.7);
      });
    } else {
      this.playSfxTone(740, now, 0.2, 'triangle', 0.18, 3400, 0.45);
      this.playSfxTone(987, now + 0.06, 0.24, 'sine', 0.18, 3600, 0.45);
    }
  }

  public playRaceSpinTick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSfxTone(720 + Math.random() * 140, now, 0.045, 'triangle', 0.14, 3200, 0.2);
  }

  public playRaceUnlockFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.065, 0.5, 'triangle', 0.22, 4200, 0.72);
    });
  }

  public playHeavenBirds(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Celestial angelic choir chord + soaring hawk-dove cry + impact burst
    [1046.5, 1318.5, 1567.98, 2093].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.045, 0.55, 'sine', 0.17, 5200, 0.85);
    });
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1680, now);
    osc.frequency.exponentialRampToValueAtTime(840, now + 0.38);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g);
    this.routeToBus(g, this.sfxGain, 0.8, 0, 0);
    osc.start(now);
    osc.stop(now + 0.44);
    this.playQuake(0.65);
  }

  public playLightningRainBolt(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const base = 920 + Math.random() * 480;
    this.playSfxTone(base, now, 0.11, 'sawtooth', 0.2, 4400, 0.45);
    this.playSfxTone(base * 1.45, now + 0.02, 0.09, 'square', 0.12, 4600, 0.45);
    this.playSfxTone(96, now + 0.025, 0.22, 'sawtooth', 0.2, 520, 0.65);
  }

  public playRabbitBlueShock(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1550, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.11);
    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    this.routeToBus(g, this.sfxGain, 0.45, 0, 0);
    osc.start(now);
    osc.stop(now + 0.13);
    this.playSfxTone(2150, now, 0.08, 'sine', 0.14, 5200, 0.45);
  }

  public playSharkGrab(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Rapid water dash surge + sharp jaw clamp
    this.playSfxTone(240, now, 0.18, 'triangle', 0.28, 1200, 0.45);
    this.playSfxTone(580, now + 0.05, 0.14, 'sawtooth', 0.24, 2400, 0.4);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(480, now + 0.2);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.32, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0, 0.24);
  }

  public playSharkNeckCrush(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Sharp bone snap + heavy sub-bass execution shock
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2400, now);
    hp.Q.value = 1.8;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    snap.connect(hp);
    hp.connect(ng);
    ng.connect(this.sfxGain);
    snap.start(now, 0, 0.12);

    this.playSfxTone(110, now + 0.015, 0.35, 'sawtooth', 0.42, 340, 0.65);
    this.playSfxTone(56, now + 0.02, 0.45, 'triangle', 0.48, 220, 0.75);
  }

  public playDevilGateSummon(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(0.85);
    [130.81, 196, 261.63, 329.63].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.08, 0.45, 'sawtooth', 0.2, 1400, 0.7);
    });
  }

  public playInfernoExplosion(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(1.2);
    this.playSfxTone(65.41, now, 0.7, 'sawtooth', 0.55, 320, 0.85);
    this.playSfxTone(130.81, now + 0.05, 0.5, 'square', 0.35, 850, 0.75);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.6);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.6, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0, 0.7);
  }

  public playDevilDeathHole(isPulse = false): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    if (isPulse) {
      this.playSfxTone(72, now, 0.24, 'sawtooth', 0.2, 240, 0.7);
      this.playSfxTone(144, now + 0.02, 0.18, 'triangle', 0.14, 520, 0.65);
      return;
    }
    this.playQuake(1.0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.85);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    osc.connect(g);
    this.routeToBus(g, this.sfxGain, 0.85, 0, 0);
    osc.start(now);
    osc.stop(now + 0.92);
    this.playSfxTone(220, now + 0.04, 0.6, 'triangle', 0.2, 680, 0.8);
  }

  private playSfxTone(
    freq: number,
    startTime: number,
    dur: number,
    type: OscillatorType,
    gainPeak: number,
    cutoff: number,
    reverbAmt: number
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);

    osc.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.sfxGain, reverbAmt, 0, 0);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.03);
    osc.onended = () => this.disconnectNodes([osc, filter, ...bus]);
  }

  public playPageSwipe(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1800, now);
    bp.frequency.exponentialRampToValueAtTime(700, now + 0.22);
    bp.Q.value = 2.0;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.3, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0, 0.26);
    this.playSfxTone(440, now, 0.08, 'triangle', 0.1, 1200, 0.3);
  }

  public playSkillUnlock(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.07, 0.45, 'triangle', 0.22, 3800, 0.7);
    });
  }

  public playJusticeGrab(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playSfxTone(145, now, 0.28, 'sawtooth', 0.34, 980, 0.6);
    this.playSfxTone(72, now + 0.02, 0.34, 'triangle', 0.36, 420, 0.65);
    this.playSfxTone(440, now + 0.04, 0.2, 'sine', 0.16, 2200, 0.7);
  }

  public playJusticeDestroy(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(1.15);
    const snap = this.ctx.createBufferSource();
    snap.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2200, now);
    bp.Q.value = 1.6;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.65, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    snap.connect(bp);
    bp.connect(ng);
    this.routeToBus(ng, this.sfxGain, 0.55, 0.15, 0);
    snap.start(now, 0, 0.18);

    this.playSfxTone(98, now + 0.02, 0.55, 'sawtooth', 0.48, 360, 0.8);
    this.playSfxTone(46, now + 0.03, 0.75, 'triangle', 0.55, 180, 0.85);
    this.playSfxTone(196, now + 0.08, 0.42, 'sawtooth', 0.22, 720, 0.85);
  }

  public playNukeExplosion(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Brief high-energy drop + colossal atomic detonation & lingering shockwave
    this.playSfxTone(620, now, 0.16, 'sawtooth', 0.22, 2400, 0.6);
    this.playQuake(1.45);
    this.playSfxTone(42, now + 0.04, 1.35, 'sawtooth', 0.62, 220, 0.9);
    this.playSfxTone(58, now + 0.06, 1.25, 'triangle', 0.58, 280, 0.9);

    const blast = this.ctx.createBufferSource();
    blast.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2400, now + 0.04);
    lp.frequency.exponentialRampToValueAtTime(95, now + 1.35);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.75, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
    blast.connect(lp);
    lp.connect(ng);
    this.routeToBus(ng, this.sfxGain, 0.9, 0.3, 0);
    blast.start(now + 0.04, 0, 1.42);
  }

  public playDevilGiantTransform(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(1.25);
    [65.41, 98, 130.81, 146.83].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.06, 0.72, 'sawtooth', 0.34, 900, 0.85);
    });
    this.playDevilGiantRoar();
  }

  public playDevilGiantStep(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.22);
    g.gain.setValueAtTime(0.46, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    this.routeToBus(g, this.sfxGain, 0.45, 0, 0);
    osc.start(now);
    osc.stop(now + 0.26);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(260, now);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.24, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    src.start(now, 0, 0.16);
  }

  public playDevilGiantRoar(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(1.1);

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(104, now);
    osc1.frequency.linearRampToValueAtTime(132, now + 0.14);
    osc1.frequency.exponentialRampToValueAtTime(38, now + 1.05);

    osc2.type = 'square';
    osc2.frequency.setValueAtTime(52, now);
    osc2.frequency.exponentialRampToValueAtTime(27, now + 1.05);

    lfo.frequency.value = 26;
    lfoGain.gain.value = 18;
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);

    filter.type = 'lowpass';
    filter.Q.value = 2.6;
    filter.frequency.setValueAtTime(1250, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 1.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.52, now + 0.06);
    gain.gain.setValueAtTime(0.42, now + 0.48);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.08);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    const bus = this.routeToBus(gain, this.sfxGain, 0.88, 0.22, 0);

    osc1.start(now);
    osc2.start(now);
    lfo.start(now);
    osc1.stop(now + 1.12);
    osc2.stop(now + 1.12);
    lfo.stop(now + 1.12);
    osc1.onended = () => this.disconnectNodes([osc1, osc2, lfo, lfoGain, filter, ...bus]);

    const breath = this.ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(620, now);
    bp.frequency.exponentialRampToValueAtTime(190, now + 0.95);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.38, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
    breath.connect(bp);
    bp.connect(ng);
    this.routeToBus(ng, this.sfxGain, 0.75, 0, 0);
    breath.start(now, 0, 1.0);
  }

  public playRoyalWelcomeFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      const t = now + idx * 0.095;
      this.playSfxTone(f, t, 0.48, 'triangle', 0.24, 3400, 0.75);
      this.playSfxTone(f * 0.5, t, 0.45, 'sawtooth', 0.11, 1400, 0.55);
    });
  }

  public playThroneSit(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.055, 0.55, 'sine', 0.18, 4200, 0.8);
    });
  }

  public playDevilInvasionHorn(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(0.95);
    this.playSfxTone(110, now, 0.75, 'sawtooth', 0.36, 720, 0.75);
    this.playSfxTone(82.41, now + 0.18, 0.85, 'sawtooth', 0.38, 620, 0.8);
    this.playSfxTone(73.42, now + 0.42, 0.95, 'triangle', 0.4, 420, 0.85);
  }

  public playHeavenPurgeZ(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    this.playQuake(1.55);
    [261.63, 392.0, 523.25, 783.99, 1046.5, 1567.98].forEach((f, idx) => {
      this.playSfxTone(f, now + idx * 0.045, 0.95, 'triangle', 0.28, 4800, 0.85);
    });
    this.playSfxTone(65.41, now + 0.08, 1.25, 'sawtooth', 0.52, 420, 0.9);
    const roar = this.ctx.createBufferSource();
    roar.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now + 0.06);
    bp.frequency.exponentialRampToValueAtTime(220, now + 1.2);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.65, now + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
    roar.connect(bp);
    bp.connect(ng);
    this.routeToBus(ng, this.sfxGain, 0.9, 0.3, 0);
    roar.start(now + 0.06, 0, 1.3);
  }
}

export const audioManager = new FantasyAudioManager();
