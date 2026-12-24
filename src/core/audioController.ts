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

const VOICE_RETRY_BACKOFF_MS = 30_000;

function resolveVoiceClipUrl(cueId: VoiceCueId): string {
  const base = import.meta.env.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}audio/voice/${cueId}.m4a`;
}

function nowPerfMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * 全局单例音频合成器与离线英语语音播放器：
 * - 全应用共享 1 个 AudioContext，彻底杜绝 iOS Safari 多上下文泄漏（上限约 4~6 个）
 * - 使用 audioSession.type = 'ambient' 与 Apple Music / 播客自然混音不打断背景音乐
 * - 监听 visibilitychange + AudioContext.statechange + 手势恢复，兼容蓝牙切换/来电/Siri 中断
 * - 英语语音提示采用内置离线短音频（public/audio/voice/*.m4a）经 Web Audio 播放；
 *   单调 voiceSeq 杜绝异步竞态与静音后迟到播放；仅在离线音频加载/解码失败时才兜底 speechSynthesis
 */
export class BodyOSAudioController {
  private ctx: AudioContext | null = null;
  private lifecycleBound = false;
  private silentUnlocked = false;
  private voiceSeq = 0;
  private activeVoiceCueId: VoiceCueId | null = null;
  private activeVoiceRequestedAt = 0;
  private voiceBuffers = new Map<VoiceCueId, AudioBuffer>();
  private voiceLoading = new Map<VoiceCueId, Promise<AudioBuffer | null>>();
  private voiceFailedAt = new Map<VoiceCueId, number>();
  private activeVoiceSource: AudioBufferSourceNode | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;

  private tryResumeContext(): void {
    if (!this.ctx) return;
    const state = this.ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private bindLifecycleOnce(): void {
    if (this.lifecycleBound || typeof document === 'undefined') return;
    this.lifecycleBound = true;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.tryResumeContext();
      }
    });

    if (typeof window !== 'undefined') {
      const onGesture = () => {
        this.tryResumeContext();
      };
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('touchend', onGesture, { passive: true });
    }
  }

  private bindContextStateChange(ctx: AudioContext): void {
    if (typeof ctx.addEventListener !== 'function') return;
    ctx.addEventListener('statechange', () => {
      if (this.ctx !== ctx) return;
      const state = ctx.state as AudioContextState | 'interrupted';
      if (
        (state === 'suspended' || state === 'interrupted') &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        void ctx.resume().catch(() => {});
      }
    });
  }

  private playSilentUnlockBuffer(ctx: AudioContext): void {
    if (this.silentUnlocked) return;
    if (
      typeof ctx.createBuffer !== 'function' ||
      typeof ctx.createBufferSource !== 'function'
    ) {
      return;
    }
    try {
      const buffer = ctx.createBuffer(1, 1, Math.max(8000, ctx.sampleRate || 22050));
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.onended = () => {
        try {
          source.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      };
      source.start(0);
      this.silentUnlocked = true;
    } catch {
      // Ignore silent unlock failure on restricted platforms
    }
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
      this.silentUnlocked = false;
      this.voiceBuffers.clear();
      this.voiceLoading.clear();
      this.voiceFailedAt.clear();
      this.bindContextStateChange(this.ctx);
      this.bindLifecycleOnce();
    }
    return this.ctx;
  }

  private loadVoiceBuffer(
    cueId: VoiceCueId,
    ctx: AudioContext,
    forceRetry = false,
  ): Promise<AudioBuffer | null> {
    const cached = this.voiceBuffers.get(cueId);
    if (cached) return Promise.resolve(cached);

    const inflight = this.voiceLoading.get(cueId);
    if (inflight) return inflight;

    if (!forceRetry) {
      const failedAt = this.voiceFailedAt.get(cueId);
      if (failedAt !== undefined && Date.now() - failedAt < VOICE_RETRY_BACKOFF_MS) {
        return Promise.resolve(null);
      }
    }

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
        if (decoded && this.ctx === ctx) {
          this.voiceBuffers.set(cueId, decoded);
          this.voiceFailedAt.delete(cueId);
          return decoded;
        }
        if (this.ctx === ctx) {
          this.voiceFailedAt.set(cueId, Date.now());
        }
        return null;
      })
      .catch(() => {
        if (this.ctx === ctx) {
          this.voiceFailedAt.set(cueId, Date.now());
        }
        return null;
      })
      .finally(() => {
        if (this.voiceLoading.get(cueId) === promise) {
          this.voiceLoading.delete(cueId);
        }
      });

    this.voiceLoading.set(cueId, promise);
    return promise;
  }

  preloadVoiceClips(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    for (const cueId of VOICE_CUE_IDS) {
      if (this.voiceBuffers.has(cueId) || this.voiceLoading.has(cueId)) continue;
      const failedAt = this.voiceFailedAt.get(cueId);
      if (failedAt !== undefined && Date.now() - failedAt < VOICE_RETRY_BACKOFF_MS) {
        continue;
      }
      void this.loadVoiceBuffer(cueId, ctx);
    }
  }

  unlock(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      void ctx
        .resume()
        .then(() => {
          if (this.ctx === ctx && ctx.state === 'running') {
            this.playSilentUnlockBuffer(ctx);
          }
        })
        .catch(() => {});
    } else if (state === 'running') {
      this.playSilentUnlockBuffer(ctx);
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
    const safeOffset = Math.max(0, offsetSec);

    const schedule = () => {
      try {
        const now = ctx.currentTime + safeOffset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.onended = () => {
          try {
            osc.disconnect();
            gain.disconnect();
          } catch {
            // Ignore cleanup errors
          }
        };
        osc.start(now);
        osc.stop(now + durationSec + 0.02);
      } catch {
        // Ignore synthesis errors on restricted devices
      }
    };

    const state = ctx.state as AudioContextState | 'interrupted';
    if (state === 'suspended' || state === 'interrupted') {
      const requestedAt = nowPerfMs();
      void ctx
        .resume()
        .then(() => {
          const nowTs = nowPerfMs();
          // 超过 250ms 才恢复的旧提示音直接丢弃，防止挂起期间积压的 beep 在下次点击瞬间爆音
          if (nowTs - requestedAt > 250) return;
          if (this.ctx === ctx && ctx.state === 'running') {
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
    this.activeVoiceCueId = null;
  }

  /**
   * 播放内置离线英语语音短音频（与提示音共享 ambient AudioContext，iPhone PWA 稳定发声）。
   * - 使用单调 voiceSeq 杜绝慢返回旧语音覆盖新语音，以及 cancelSpeech() 之后仍播报的问题
   * - 仅当离线 .m4a 加载/解码失败（buffer === null）时才降级 en-US speechSynthesis；
   *   当 AudioContext 处于 suspended/interrupted 时静默跳过，避免 speechSynthesis 打断背景音乐
   */
  playVoiceCue(cueId: VoiceCueId, offsetSec = 0): void {
    const seq = ++this.voiceSeq;
    const requestedAt = nowPerfMs();
    this.activeVoiceCueId = cueId;
    this.activeVoiceRequestedAt = requestedAt;
    const safeOffset = Math.max(0, offsetSec);
    const ctx = this.getContext();
    if (!ctx) {
      this.speak(VOICE_CUE_TEXT[cueId]);
      return;
    }

    const playBuffer = (buffer: AudioBuffer, delaySec: number) => {
      if (seq !== this.voiceSeq || this.ctx !== ctx || ctx.state !== 'running') return;
      try {
        this.stopActiveVoiceSource();
        this.activeVoiceCueId = cueId;
        this.activeVoiceRequestedAt = requestedAt;
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        gain.gain.setValueAtTime(1, ctx.currentTime);
        source.connect(gain);
        gain.connect(ctx.destination);
        source.onended = () => {
          if (this.activeVoiceSource === source) {
            this.activeVoiceSource = null;
            this.activeVoiceCueId = null;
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
        // Ignore playback errors
      }
    };

    const cached = this.voiceBuffers.get(cueId);
    const state = ctx.state as AudioContextState | 'interrupted';

    if (cached && state === 'running') {
      playBuffer(cached, safeOffset);
      return;
    }

    const readyPromise =
      state === 'suspended' || state === 'interrupted'
        ? ctx.resume().catch(() => {})
        : Promise.resolve();

    void Promise.all([readyPromise, this.loadVoiceBuffer(cueId, ctx)])
      .then(([, buffer]) => {
        if (seq !== this.voiceSeq || this.ctx !== ctx) return;
        const nowTs = nowPerfMs();
        const elapsedSec = (nowTs - requestedAt) / 1000;
        if (elapsedSec > 0.8) return;
        if (buffer) {
          if (ctx.state === 'running') {
            playBuffer(buffer, Math.max(0, safeOffset - elapsedSec));
          }
          // 若 AudioContext 仍未 running（如锁屏/电话/蓝牙刚中断），静默跳过以保护背景音乐
          return;
        }
        // 仅当离线 .m4a 缺失或解码失败且当前 AudioContext 正常可用时兜底朗读
        if (ctx.state === 'running') {
          this.speak(VOICE_CUE_TEXT[cueId]);
        }
      })
      .catch(() => {
        // Ignore unhandled voice errors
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

  cancelSpeech(options?: { preserveCompletion?: boolean }): void {
    if (
      options?.preserveCompletion &&
      (this.activeVoiceCueId === 'done' || this.activeVoiceCueId === 'rest-over') &&
      nowPerfMs() - this.activeVoiceRequestedAt < 1800
    ) {
      return;
    }
    // 递增序号，令所有 in-flight 异步语音加载/恢复自然作废
    this.voiceSeq += 1;
    this.activeVoiceCueId = null;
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
