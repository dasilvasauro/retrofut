// Pure Web Audio API procedural sound engine for Retrofut:
// - Upbeat PS1-era Retrofut background music synthesizer (menu & match modes)
// - Dynamic crowd ambience, goal roars, near-miss gasps, boos
// - Continuous rain ambience when weather === 'rain'
// - Ball kicks, passes, woodwork clang, net swish
// - Slide tackle turf swoosh + physical contact grunts!
// - Dual-tone pea referee whistle & PS1 UI bleeps

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private musicVolume = 0.45;
  private sfxVolume = 0.75;
  private unlocked = false;

  // Sequencer state for PS1 Retrofut background music
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'menu' | 'match' | 'off' = 'off';

  // Continuous ambient nodes
  private crowdNode: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private rainNode: AudioBufferSourceNode | null = null;
  private rainGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public unlock(): void {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = this.musicVolume;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.masterGain);

    // Pre-generate 3s pink/white noise buffer for crowd, rain, kicks, turf slides
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.12) * 1.4));
    }

    this.unlocked = true;
    if (this.musicMode !== 'off') {
      this.startMusicLoop();
    }
  }

  public setVolumes(music: number, sfx: number): void {
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(
        this.musicMode === 'match' ? this.musicVolume * 0.42 : this.musicVolume,
        this.ctx.currentTime,
        0.08
      );
    }
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicMode(mode: 'menu' | 'match' | 'off'): void {
    this.musicMode = mode;
    if (this.musicGain && this.ctx) {
      const targetVol = mode === 'off' ? 0 : mode === 'match' ? this.musicVolume * 0.42 : this.musicVolume;
      this.musicGain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.15);
    }
    if (mode === 'off') {
      this.stopMusicLoop();
    } else if (this.unlocked) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Catchy 132 BPM PS1 football anthem (Winning Eleven / ISS Pro inspired!)
    const stepMs = 113; // ~16th note at 132 BPM
    // Chord progression: Am - F - C - G (classic triumphant 90s sports vibe)
    const bassNotes = [
      110, 0, 110, 110, 130.8, 0, 110, 0,
      87.3, 0, 87.3, 87.3, 110, 0, 87.3, 0,
      130.8, 0, 130.8, 130.8, 146.8, 0, 130.8, 0,
      98, 0, 98, 110, 123.5, 0, 98, 0,
    ];
    const leadNotes = [
      440, 0, 523.25, 0, 587.33, 523.25, 440, 0,
      349.23, 0, 440, 0, 523.25, 0, 440, 392,
      523.25, 0, 659.25, 0, 587.33, 523.25, 587.33, 0,
      392, 0, 493.88, 587.33, 659.25, 0, 587.33, 0,
    ];
    const arpNotes = [220, 261.6, 329.6, 440, 174.6, 220, 261.6, 349.2, 261.6, 329.6, 392, 523.2, 196, 246.9, 293.7, 392];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.musicMode === 'off' || this.musicVolume <= 0.01) return;
      if (this.ctx.state !== 'running') return;

      const t = this.ctx.currentTime;
      const step = this.musicStep % 32;
      this.musicStep++;

      // Kick drum on 0, 4, 8, 12...
      if (step % 4 === 0 || step % 16 === 10) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(130, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.09);
        g.gain.setValueAtTime(0.24, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.12);
      }

      // Crisp 90s hi-hat / snare
      if (step % 4 === 2 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.value = 5500;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.055, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        src.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        src.start(t);
        src.stop(t + 0.055);
      }
      if (step % 8 === 4 && this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass';
        flt.frequency.value = 1800;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
        src.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        src.start(t);
        src.stop(t + 0.11);
      }

      // Synth Bass
      const bFreq = bassNotes[step];
      if (bFreq > 0) {
        const osc = this.ctx.createOscillator();
        const flt = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bFreq, t);
        flt.type = 'lowpass';
        flt.frequency.setValueAtTime(520, t);
        g.gain.setValueAtTime(0.16, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.17);
      }

      // Retro Brass/FM Lead (more prominent in menu, subtle groove in match)
      const lFreq = leadNotes[step];
      if (lFreq > 0 && (this.musicMode === 'menu' || step % 2 === 0)) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(lFreq, t);
        const amp = this.musicMode === 'menu' ? 0.12 : 0.055;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.22);
      }

      // Background arpeggio sparkle
      if (step % 2 === 0) {
        const chordIdx = Math.floor(step / 8);
        const aFreq = arpNotes[chordIdx * 4 + ((step / 2) % 4)];
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(aFreq * 2, t);
        g.gain.setValueAtTime(0.022, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
        osc.connect(g);
        g.connect(this.musicGain);
        osc.start(t);
        osc.stop(t + 0.1);
      }
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  // Start match stadium crowd & optional rain loops
  public startMatchAmbience(isRain: boolean): void {
    this.stopMatchAmbience();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // Stadium crowd roar hum
    const cSrc = this.ctx.createBufferSource();
    cSrc.buffer = this.noiseBuffer;
    cSrc.loop = true;
    const cFilter = this.ctx.createBiquadFilter();
    cFilter.type = 'bandpass';
    cFilter.frequency.value = 620;
    cFilter.Q.value = 0.9;
    const cGain = this.ctx.createGain();
    cGain.gain.value = 0.16;

    cSrc.connect(cFilter);
    cFilter.connect(cGain);
    cGain.connect(this.sfxGain);
    cSrc.start();
    this.crowdNode = cSrc;
    this.crowdFilter = cFilter;
    this.crowdGain = cGain;

    // Rain ambience
    if (isRain) {
      const rSrc = this.ctx.createBufferSource();
      rSrc.buffer = this.noiseBuffer;
      rSrc.loop = true;
      const rFilter = this.ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 3400;
      rFilter.Q.value = 0.5;
      const rGain = this.ctx.createGain();
      rGain.gain.value = 0.18;
      rSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(this.sfxGain);
      rSrc.start();
      this.rainNode = rSrc;
      this.rainGain = rGain;
    }
  }

  public stopMatchAmbience(): void {
    if (this.crowdNode) {
      try { this.crowdNode.stop(); } catch {}
      this.crowdNode.disconnect();
      this.crowdNode = null;
    }
    if (this.rainNode) {
      try { this.rainNode.stop(); } catch {}
      this.rainNode.disconnect();
      this.rainNode = null;
    }
  }

  public playKick(power = 0.6): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const p = Math.max(0.2, Math.min(1, power));

    // Low leather thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + p * 70, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.08 + p * 0.05);
    g.gain.setValueAtTime(0.35 + p * 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11 + p * 0.05);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.17);

    // Crisp boot slap transient
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1100 + p * 800;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18 + p * 0.2, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      n.connect(flt);
      flt.connect(ng);
      ng.connect(this.sfxGain);
      n.start(t);
      n.stop(t + 0.05);
    }
  }

  public playPostHit(): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(410, t);
    osc.frequency.exponentialRampToValueAtTime(290, t + 0.25);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  // Slide tackle turf swoosh + optional physical contact grunt!
  public playSlideTackle(hitPlayer: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    // Turf slide swoosh
    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(1600, t);
      flt.frequency.exponentialRampToValueAtTime(450, t + 0.26);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.26, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      n.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      n.start(t);
      n.stop(t + 0.3);
    }

    if (hitPlayer) {
      // Physical body thud + vocal grunt ("Ughh!" formant sweep)
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175 + Math.random() * 25, t + 0.04);
      osc.frequency.exponentialRampToValueAtTime(92, t + 0.26);
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(620, t + 0.04);
      flt.frequency.linearRampToValueAtTime(360, t + 0.25);
      flt.Q.value = 3.2;
      g.gain.setValueAtTime(0.001, t + 0.03);
      g.gain.linearRampToValueAtTime(0.42, t + 0.07);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + 0.03);
      osc.stop(t + 0.3);
    }
  }

  // Dual-tone pea referee whistle!
  public playWhistle(pattern: 'short' | 'foul' | 'long' | 'fulltime' = 'short'): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;

    const blow = (startOffset: number, dur: number, pitch = 2780) => {
      if (!this.ctx || !this.sfxGain) return;
      const s = t + startOffset;
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, s);
      // Pea trill modulation (26 Hz)
      lfo.frequency.value = 26;
      lfoGain.gain.value = 140;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      g.gain.setValueAtTime(0.001, s);
      g.gain.linearRampToValueAtTime(0.24, s + 0.02);
      g.gain.setValueAtTime(0.22, s + dur - 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, s + dur);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(s);
      lfo.start(s);
      osc.stop(s + dur + 0.02);
      lfo.stop(s + dur + 0.02);
    };

    if (pattern === 'short') blow(0, 0.22, 2820);
    else if (pattern === 'foul') blow(0, 0.45, 2950);
    else if (pattern === 'long') blow(0, 0.65, 2760);
    else {
      blow(0, 0.22, 2800);
      blow(0.32, 0.22, 2800);
      blow(0.66, 0.72, 2920);
    }
  }

  public playCrowdReaction(type: 'goal' | 'near_miss' | 'foul_boo'): void {
    if (!this.ctx || !this.crowdGain || !this.crowdFilter) return;
    const t = this.ctx.currentTime;
    if (type === 'goal') {
      this.crowdGain.gain.cancelScheduledValues(t);
      this.crowdGain.gain.setTargetAtTime(0.62, t, 0.12);
      this.crowdFilter.frequency.setTargetAtTime(1180, t, 0.15);
      this.crowdGain.gain.setTargetAtTime(0.18, t + 3.2, 0.9);
      this.crowdFilter.frequency.setTargetAtTime(640, t + 3.2, 0.9);
    } else if (type === 'near_miss') {
      this.crowdGain.gain.cancelScheduledValues(t);
      this.crowdGain.gain.setTargetAtTime(0.38, t, 0.08);
      this.crowdFilter.frequency.setTargetAtTime(920, t, 0.1);
      this.crowdGain.gain.setTargetAtTime(0.16, t + 1.1, 0.4);
      this.crowdFilter.frequency.setTargetAtTime(620, t + 1.1, 0.4);
    } else if (type === 'foul_boo') {
      this.crowdGain.gain.cancelScheduledValues(t);
      this.crowdGain.gain.setTargetAtTime(0.35, t, 0.1);
      this.crowdFilter.frequency.setTargetAtTime(380, t, 0.12);
      this.crowdGain.gain.setTargetAtTime(0.16, t + 1.5, 0.5);
      this.crowdFilter.frequency.setTargetAtTime(620, t + 1.5, 0.5);
    }
  }

  public playUI(type: 'move' | 'confirm' | 'back' = 'confirm'): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    if (type === 'move') {
      osc.frequency.setValueAtTime(520, t);
    } else if (type === 'confirm') {
      osc.frequency.setValueAtTime(660, t);
      osc.frequency.setValueAtTime(880, t + 0.045);
    } else {
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.setValueAtTime(310, t + 0.045);
    }
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }
}

export const soundEngine = new SoundEngine();
