// Delikatne dźwięki iOS (Web Audio API) + Wake Lock (żeby ekran nie gasł w alejce sklepowej)

class SoundAndWakeEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.wakeLock = null;
    this.wakeWanted = false;
  }

  ensureCtx() {
    if (!this.enabled) return null;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    } catch {
      return null;
    }
  }

  playTone(freq, dur = 0.08, delay = 0, vol = 0.08, type = 'sine') {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  }

  playCheck() {
    this.playTone(587.33, 0.07, 0, 0.09);
    this.playTone(880.00, 0.11, 0.055, 0.09);
    if (navigator.vibrate) navigator.vibrate(14);
  }

  playAdd() {
    this.playTone(523.25, 0.07, 0, 0.07);
    if (navigator.vibrate) navigator.vibrate(10);
  }

  playMove() {
    this.playTone(440.00, 0.06, 0, 0.07);
    this.playTone(659.25, 0.09, 0.05, 0.07);
  }

  playFinish() {
    this.playTone(523.25, 0.12, 0.00, 0.10);
    this.playTone(659.25, 0.12, 0.10, 0.10);
    this.playTone(783.99, 0.14, 0.20, 0.11);
    this.playTone(1046.5, 0.28, 0.31, 0.12);
    if (navigator.vibrate) navigator.vibrate([25, 40, 40]);
  }

  async setWakeLock(active) {
    this.wakeWanted = Boolean(active);
    if (!this.wakeWanted) {
      await this.releaseWakeLock();
      return false;
    }
    return this.acquireWakeLock();
  }

  async acquireWakeLock() {
    try {
      if ('wakeLock' in navigator) {
        if (this.wakeLock) return true;
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
        return true;
      }
    } catch {}
    return false;
  }

  async releaseWakeLock() {
    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {}
  }
}

export const sound = new SoundAndWakeEngine();

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && sound.wakeWanted) {
    sound.acquireWakeLock();
  }
});
