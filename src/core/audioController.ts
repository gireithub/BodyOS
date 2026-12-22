interface AudioSessionLike {
  type: 'auto' | 'playback' | 'transient' | 'transient-solo' | 'ambient' | 'play-and-record';
}

export type MetronomePhase = 'eccentric' | 'pause' | 'concentric';

export type VoiceCueId =
  | 'start'
  | 'switch-side'
  | 'three-more'
  | 'five-seconds'
  | 'target-reached'
  | 'done'
  | 'rest-over';

export const VOICE_CUE_IDS: readonly VoiceCueId[] = [
  'start',
  'switch-side',
  'three-more',
  'five-seconds',
  'target-reached',
  'done',
  'rest-over',
];

const VOICE_CUE_TEXT: Record<VoiceCueId, string> = {
  start: 'Start',
  'switch-side': 'Switch side',
  'three-more': 'Three more',
  'five-seconds': 'Five seconds',
  'target-reached': 'Target reached',
  done: 'Done',
  'rest-over': 'Rest over',
};

function resolveVoiceClipUrl(cueId: VoiceCueId): string {
  const base = import.meta.env.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/voice/${cueId}.m4a`;
}

/**
 * 全局单例音频合成器与离线英语语音播放器：
 * - 全应用共享 1 个 AudioContext，彻底杜绝 iOS Safari 多上下文泄漏（上限约 4~6 个）
 * - 使用 audioSession.type = 'ambient' 与 Apple Music / 播客自然混音不打断背景音乐
 * - 英语语音提示采用内置离线短音频（public/audio/voice/*.m4a）经 Web Audio 播放，
 *   绕过 iOS PWA 定时器内 speechSynthesis 静默拦截问题，并保留 en-US speechSynthesis 兜底
 */
class BodyOSAudioController {
  private ctx: AudioContext | null = null;
  private visibilityBound = false;
  private voiceBuffers = new Map<VoiceCueId, AudioBuffer>();
  private voiceLoading = new Map<VoiceCueId, Promise<AudioBuffer | null>>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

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
      this.voiceBuffers.clear();
      this.voiceLoading.clear();
      this.bindVisibilityOnce();
    }
    return this.ctx;
  }

  private loadVoiceBuffer(cueId: VoiceCueId, ctx: AudioContext): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(cueId);
    if (cached) return Promise.resolve(cached);

    const inflight = this.voiceLoading.get(cueId);
    if (inflight) return inflight;

    if (typeof fetch !== 'function' || typeof ctx.decodeAudioData !== 'function') {
      return Promise.resolve(null);
    }

    const promise = fetch(resolveVoiceClipUrl(cueId))
      .then((res) => {
        if (!res.ok) return null;
        return res.arrayBuffer();
      })
      .then((arr) => {
        if (!arr) return null;
        return ctx.decodeAudioData(arr.slice(0));
      })
      .then((decoded) => {
        if (decoded) {
          this.voiceBuffers.set(cueId, decoded);
        }
        return decoded ?? null;
      })
      .catch(() => null)
      .finally(() => {
        this.voiceLoading.delete(cueId);
      });

    this.voiceLoading.set(cueId, promise);
    return promise;
  }

  preloadVoiceClips(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    for (const cueId of VOICE_CUE_IDS) {
      void this.loadVoiceBuffer(cueId, ctx);
    }
  }

  unlock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void ctx.resume().catch(() => {});
    }
    this.preloadVoiceClips();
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

  private stopActiveVoiceSource(): void {
    if (!this.activeVoiceSource) return;
    try {
      this.activeVoiceSource.onended = null;
      this.activeVoiceSource.stop();
      this.activeVoiceSource.disconnect();
    } catch {
      // Ignore already stopped source
    }
    this.activeVoiceSource = null;
  }

  /**
   * 播放内置离线英语语音短音频（与提示音共享 ambient AudioContext，iPhone PWA 稳定发声）。
   * 若离线音频加载失败，自动降级至 en-US speechSynthesis。
   */
  playVoiceCue(cueId: VoiceCueId, offsetSec = 0): void {
    const ctx = this.getContext();
    if (!ctx) {
      this.speak(VOICE_CUE_TEXT[cueId]);
      return;
    }

    const playBuffer = (buffer: AudioBuffer, delaySec: number) => {
      try {
        this.stopActiveVoiceSource();
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.setValueAtTime(1, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => {
          if (this.activeVoiceSource === source) {
            this.activeVoiceSource = null;
          }
          try {
            source.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
        this.activeVoiceSource = source;
        source.start(ctx.currentTime + Math.max(0, delaySec));
      } catch {
        this.speak(VOICE_CUE_TEXT[cueId]);
      }
    };

    const requestedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const cached = this.voiceBuffers.get(cueId);
    const state = ctx.state as AudioContextState | 'interrupted';

    if (cached && state === 'running') {
      playBuffer(cached, offsetSec);
      return;
    }

    const readyPromise =
      state === 'suspended' || state === 'interrupted'
        ? ctx.resume().catch(() => {})
        : Promise.resolve();

    void Promise.all([readyPromise, this.loadVoiceBuffer(cueId, ctx)])
      .then(([, buffer]) => {
        const nowTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const elapsedSec = (nowTs - requestedAt) / 1000;
        if (elapsedSec > 0.8) return;
        if (buffer && ctx.state === 'running') {
          playBuffer(buffer, Math.max(0, offsetSec - elapsedSec));
        } else {
          this.speak(VOICE_CUE_TEXT[cueId]);
        }
      })
      .catch(() => {
        this.speak(VOICE_CUE_TEXT[cueId]);
      });
  }

  /**
   * 关键节点英语语音播报兜底（en-US；安全容错：SSR/Node/受限浏览器自动静默降级）。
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
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      if (synth.paused) {
        synth.resume();
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-US';
      utterance.rate = 1.05;
      utterance.volume = 1;
      const voices = synth.getVoices();
      const enVoice =
        voices.find((v) => v.lang.toLowerCase() === 'en-us') ??
        voices.find((v) => v.lang.toLowerCase().startsWith('en'));
      if (enVoice) {
        utterance.voice = enVoice;
      }
      utterance.onend = () => {
        if (this.activeUtterance === utterance) {
          this.activeUtterance = null;
        }
      };
      utterance.onerror = () => {
        if (this.activeUtterance === utterance) {
          this.activeUtterance = null;
        }
      };
      this.activeUtterance = utterance;
      synth.speak(utterance);
    } catch {
      // Ignore speech synthesis errors on restricted devices
    }
  }

  cancelSpeech(): void {
    this.stopActiveVoiceSource();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
      this.activeUtterance = null;
    } catch {
      // Ignore
    }
  }
}

export const audioController = new BodyOSAudioController();
