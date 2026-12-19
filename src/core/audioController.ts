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
      const requestedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
      void ctx
        .resume()
        .then(() => {
          const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
          // 超过 250ms 才恢复的旧提示音直接丢弃，防止挂起期间积压的 beep 在下次点击瞬间爆音
          if (nowTs - requestedAt > 250) return;
          if (ctx.state === 'running') {
            schedule();
          }
        })
        .catch(() => {});
    } else {
      schedule();
    }
  }

  /**
   * 关键节点中文语音播报（安全容错：SSR/Node/受限浏览器自动静默降级）。
   */
  speak(text: string): void {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return;
    }
    try {
      const synth = window.speechSynthesis;
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-CN';
      utterance.rate = 1.08;
      utterance.volume = 1;
      const voices = synth.getVoices();
      const zhVoice =
        voices.find((v) => v.lang.toLowerCase() === 'zh-cn') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('zh'));
      if (zhVoice) {
        utterance.voice = zhVoice;
      }
      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  cancelSpeech(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

export const audioController = new BodyOSAudioController();
