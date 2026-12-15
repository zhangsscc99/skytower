// 离线程序化 WebAudio 8-bit 音效与像素 BGM 合成器（零外链、支持静音开关与前后台暂停）

export function createAudioSystem() {
  let ctx = null;
  let musicEnabled = true;
  let sfxEnabled = true;
  let foreground = true;
  let bgmTimer = null;
  let bgmStep = 0;
  let currentPhase = 'night_low';

  // 三个阶段略微不同的明快 8-bit 旋律音阶（Hz）
  const MELODIES = {
    night_low: [261.6, 329.6, 392.0, 523.3, 392.0, 329.6, 293.7, 349.2],
    deep_blue: [293.7, 370.0, 440.0, 587.3, 440.0, 370.0, 329.6, 392.0],
    dark_purple: [329.6, 392.0, 493.9, 659.3, 587.3, 493.9, 440.0, 392.0],
  };

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended' && foreground) {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }
    try {
      const AudioCtor = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AudioCtor) {
        ctx = new AudioCtor();
      } else if (globalThis.dy && typeof globalThis.dy.getAudioContext === 'function') {
        ctx = globalThis.dy.getAudioContext();
      }
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'square', volume = 0.08, endFreq = null) {
    if (!foreground) return;
    const ac = ensureContext();
    if (!ac) return;
    try {
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    } catch {
      // 静默忽略未解锁音频异常
    }
  }

  function startBgmLoop() {
    if (bgmTimer !== null || !musicEnabled || !foreground) return;
    bgmTimer = setInterval(() => {
      if (!musicEnabled || !foreground || !ctx || ctx.state !== 'running') return;
      const notes = MELODIES[currentPhase] || MELODIES.night_low;
      const freq = notes[bgmStep % notes.length];
      bgmStep += 1;
      playTone(freq, 0.16, 'triangle', 0.032);
    }, 300);
  }

  function stopBgmLoop() {
    if (bgmTimer !== null) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function unlock() {
    const ac = ensureContext();
    if (ac && ac.state === 'suspended' && foreground) {
      ac.resume().catch(() => {});
    }
    if (musicEnabled && foreground) startBgmLoop();
  }

  function playSfx(name) {
    if (!sfxEnabled || !foreground) return;
    if (name === 'jump') {
      playTone(280, 0.11, 'square', 0.06, 560);
    } else if (name === 'land') {
      playTone(170, 0.06, 'triangle', 0.055, 110);
    } else if (name === 'milestone') {
      playTone(523.3, 0.12, 'square', 0.075);
      setTimeout(() => playTone(659.3, 0.12, 'square', 0.075), 90);
      setTimeout(() => playTone(784.0, 0.22, 'square', 0.085), 180);
    } else if (name === 'rocket') {
      playTone(140, 0.35, 'sawtooth', 0.07, 680);
    } else if (name === 'click') {
      playTone(480, 0.05, 'square', 0.045, 620);
    } else if (name === 'gameover') {
      playTone(340, 0.16, 'sawtooth', 0.07, 220);
      setTimeout(() => playTone(210, 0.26, 'sawtooth', 0.07, 110), 150);
    }
  }

  function setPhase(phase) {
    currentPhase = phase;
  }

  function toggleMusic() {
    musicEnabled = !musicEnabled;
    if (musicEnabled) {
      unlock();
      startBgmLoop();
    } else {
      stopBgmLoop();
    }
    return musicEnabled;
  }

  function toggleSfx() {
    sfxEnabled = !sfxEnabled;
    if (sfxEnabled) playSfx('click');
    return sfxEnabled;
  }

  function setForeground(visible) {
    foreground = !!visible;
    if (!foreground) {
      stopBgmLoop();
      if (ctx && typeof ctx.suspend === 'function') {
        ctx.suspend().catch(() => {});
      }
    } else {
      if (ctx && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      if (musicEnabled) startBgmLoop();
    }
  }

  function dispose() {
    stopBgmLoop();
  }

  return {
    get musicEnabled() {
      return musicEnabled;
    },
    get sfxEnabled() {
      return sfxEnabled;
    },
    unlock,
    playSfx,
    setPhase,
    toggleMusic,
    toggleSfx,
    setForeground,
    dispose,
  };
}
