interface AudioSessionLike {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}

export type MetronomePhase = 'eccentric' | 'pause' | 'concentric';

/**
 * 全局单例音频合成器：
 * - 全应用共享 1 个 AudioContext，彻底杜绝 iOS Safari 多上下文泄漏（上限约 4~6 个）
 * - 使用 audioSession.type = 'ambient' 与 Apple Music / 播客自然混音不打断背景音乐
 * - 播音前自动 await ctx.resume() 修复 iOS 锁屏/切后台后失声
 */
class BodyOSAudioController {
  private ctx: AudioContext | null = null;
  private visibilityBound = false;

  private bindVisibilityOnce() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.ctx) {
        const state = this.ctx.state as AudioContextState | 'interrupted';
        if (state === 'suspended' || state === 'interrupted') {
          void this.ctx.resume().catch(() => {});
        }
      }
    });
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        const nav = navigator as unknown as { audioSession?: AudioSessionLike };
        if (nav.audioSession) {
          nav.audioSession.type = 'ambient';
        }
      } catch {
        // Ignore if unsupported
      }
      this.ctx = new AudioCtx();
      this.bindVisibilityOnce();
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void ctx.resume().catch(() => {});
    }
  }

  beep(
    freq: number,
    durationSec: number,
    gainPeak = 0.2,
    offsetSec = 0,
    type: OscillatorType = 'sine',
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const schedule = () => {
      try {
        const now = ctx.currentTime + offsetSec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {
        // Ignore synthesis errors on restricted devices
      }
    };

    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void ctx
        .resume()
        .then(schedule)
        .catch(() => {});
    } else {
      schedule();
    }
  }
}

export const audioController = new BodyOSAudioController();
