/**
 * Zero-dependency WebAudio retro 8-bit chiptune BGM & SFX synthesizer.
 * Safe in headless browsers (gracefully no-ops if AudioContext unavailable or suspended).
 */
export class RetroAudio {
  constructor() {
    this.ctx = null;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.bgmTimer = null;
    this.stepIndex = 0;
    this.stageId = 0;
  }

  unlock() {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.musicEnabled && !this.bgmTimer) {
      this.startBgmLoop();
    }
  }

  setConfig({ musicEnabled, sfxEnabled, stageId }) {
    if (typeof musicEnabled === 'boolean') this.musicEnabled = musicEnabled;
    if (typeof sfxEnabled === 'boolean') this.sfxEnabled = sfxEnabled;
    if (typeof stageId === 'number') this.stageId = stageId;

    if (this.musicEnabled && this.ctx && !this.bgmTimer) {
      this.startBgmLoop();
    } else if (!this.musicEnabled && this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  startBgmLoop() {
    if (this.bgmTimer) return;
    // Gentle 8-bit arpeggio motifs per sky stage
    const melodies = [
      // Stage 0 (<50): upbeat night climb (C major pentatonic)
      [261.6, 329.6, 392.0, 523.3, 392.0, 329.6, 293.7, 392.0],
      // Stage 1 (50..59): soaring deep blue sky (D major lift)
      [293.7, 370.0, 440.0, 587.3, 493.9, 440.0, 370.0, 440.0],
      // Stage 2 (60+): cosmic dark purple tension (A minor / space synth)
      [220.0, 261.6, 329.6, 440.0, 415.3, 329.6, 293.7, 329.6],
    ];

    this.bgmTimer = setInterval(() => {
      if (!this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const seq = melodies[this.stageId] || melodies[0];
      const freq = seq[this.stepIndex % seq.length];
      this.stepIndex += 1;
      this.playTone(freq, 0.14, 'triangle', 0.035);
    }, 240);
  }

  playTone(freq, duration = 0.1, type = 'square', volume = 0.08, endFreq = null) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch {
      // Ignore WebAudio transient errors
    }
  }

  handleEvent(event, payload = {}) {
    if (event === 'audioToggle') {
      this.setConfig(payload);
      return;
    }
    if (!this.sfxEnabled) return;
    if (!this.ctx || this.ctx.state !== 'running') return;

    switch (event) {
      case 'jump':
        this.playTone(260, 0.11, 'square', 0.06, 560);
        break;
      case 'land':
        this.playTone(340, 0.08, 'triangle', 0.07, 460);
        break;
      case 'perfectLand':
        this.playTone(523.3, 0.09, 'square', 0.06, 784.0);
        setTimeout(() => this.playTone(784.0, 0.12, 'triangle', 0.06, 1046.5), 65);
        break;
      case 'jetpack':
        this.playTone(180, 0.35, 'sawtooth', 0.06, 660);
        break;
      case 'milestone':
        this.playTone(523.3, 0.1, 'square', 0.07);
        setTimeout(() => this.playTone(659.3, 0.1, 'square', 0.07), 90);
        setTimeout(() => this.playTone(784.0, 0.18, 'square', 0.08), 180);
        break;
      case 'gameover':
        this.playTone(320, 0.25, 'sawtooth', 0.07, 95);
        break;
      default:
        break;
    }
  }

  destroy() {
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}
