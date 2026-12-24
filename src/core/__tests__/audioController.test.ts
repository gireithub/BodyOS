// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BodyOSAudioController } from '../audioController';

interface MockSourceNode {
  buffer: AudioBuffer | null;
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockOscNode {
  type: OscillatorType;
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> };
  onended: (() => void) | null;
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
}

interface MockGainNode {
  gain: {
    setValueAtTime: ReturnType<typeof vi.fn>;
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
  };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

class FakeAudioContext {
  state: AudioContextState | 'interrupted' = 'running';
  currentTime = 10;
  sampleRate = 22050;
  destination = {};
  private listeners = new Map<string, Array<() => void>>();

  sources: MockSourceNode[] = [];
  oscillators: MockOscNode[] = [];
  gains: MockGainNode[] = [];
  resumeMock = vi.fn(async () => {
    if (this.resumeTargetState) {
      this.state = this.resumeTargetState;
    } else {
      this.state = 'running';
    }
  });
  resumeTargetState: AudioContextState | 'interrupted' | null = null;
  decodeAudioDataMock = vi.fn(async (buf: ArrayBuffer) => ({ duration: 0.4, byteLength: buf.byteLength }) as unknown as AudioBuffer);

  addEventListener(type: string, cb: () => void): void {
    const arr = this.listeners.get(type) ?? [];
    arr.push(cb);
    this.listeners.set(type, arr);
  }

  emit(type: string): void {
    for (const cb of this.listeners.get(type) ?? []) cb();
  }

  resume(): Promise<void> {
    return this.resumeMock();
  }

  createBuffer(): AudioBuffer {
    return { duration: 0.001 } as AudioBuffer;
  }

  createBufferSource(): AudioBufferSourceNode {
    const node: MockSourceNode = {
      buffer: null,
      onended: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.sources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }

  createOscillator(): OscillatorNode {
    const node: MockOscNode = {
      type: 'sine',
      frequency: { setValueAtTime: vi.fn() },
      onended: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }

  createGain(): GainNode {
    const node: MockGainNode = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    };
    this.gains.push(node);
    return node as unknown as GainNode;
  }

  decodeAudioData(buf: ArrayBuffer): Promise<AudioBuffer> {
    return this.decodeAudioDataMock(buf);
  }
}

class FakeUtterance {
  text: string;
  lang = '';
  rate = 1;
  volume = 1;
  voice: unknown = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

describe('core/audioController (iOS AudioContext & voiceSeq hardening)', () => {
  let activeCtx: FakeAudioContext;
  let speakMock: ReturnType<typeof vi.fn>;
  let cancelMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    activeCtx = new FakeAudioContext();
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => activeCtx),
    );
    speakMock = vi.fn();
    cancelMock = vi.fn();
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        speaking: false,
        pending: false,
        paused: false,
        speak: speakMock,
        cancel: cancelMock,
        resume: vi.fn(),
        getVoices: () => [],
      },
    });
    vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('prevents stale slow voice cues from playing after a newer cue or cancelSpeech()', async () => {
    let resolveStart!: (res: Response) => void;
    let resolveDone!: (res: Response) => void;
    const fetchMock = vi.fn((input: string) => {
      if (input.includes('start.m4a')) {
        return new Promise<Response>((r) => {
          resolveStart = r;
        });
      }
      return new Promise<Response>((r) => {
        resolveDone = r;
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const ctrl = new BodyOSAudioController();
    ctrl.playVoiceCue('start');
    ctrl.playVoiceCue('done');

    // Second cue resolves first and plays
    resolveDone(new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 }));
    await vi.waitFor(() => expect(activeCtx.sources.length).toBe(1));

    // Stale first cue resolves afterwards -> must be ignored by voiceSeq
    resolveStart(new Response(new Uint8Array([5, 6, 7, 8]), { status: 200 }));
    await new Promise((r) => setTimeout(r, 15));
    expect(activeCtx.sources.length).toBe(1);

    // Trigger another in-flight cue, then cancelSpeech() before it finishes
    let resolveRestOver!: (res: Response) => void;
    fetchMock.mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolveRestOver = r;
        }),
    );
    ctrl.playVoiceCue('rest-over');
    ctrl.cancelSpeech();
    resolveRestOver(new Response(new Uint8Array([9, 10]), { status: 200 }));
    await new Promise((r) => setTimeout(r, 15));
    expect(activeCtx.sources.length).toBe(1);
    expect(speakMock).not.toHaveBeenCalled();
  });

  it('silently skips speechSynthesis when AudioContext stays interrupted (protects Apple Music)', async () => {
    activeCtx.state = 'interrupted';
    activeCtx.resumeTargetState = 'interrupted';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 404 })),
    );

    const ctrl = new BodyOSAudioController();
    ctrl.playVoiceCue('start');
    await new Promise((r) => setTimeout(r, 20));

    expect(activeCtx.resumeMock).toHaveBeenCalled();
    expect(activeCtx.sources.length).toBe(0);
    expect(speakMock).not.toHaveBeenCalled();
  });

  it('falls back to speechSynthesis only when m4a fails AND context is running, with 30s retry backoff', async () => {
    const fetchMock = vi.fn(async (_input: string) => new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const ctrl = new BodyOSAudioController();
    ctrl.playVoiceCue('start');
    await vi.waitFor(() => expect(speakMock).toHaveBeenCalledTimes(1));
    expect((speakMock.mock.calls[0][0] as FakeUtterance).text).toBe('Start');

    const callsAfterFail = fetchMock.mock.calls.filter((c) => String(c[0]).includes('start.m4a')).length;
    expect(callsAfterFail).toBe(1);

    // Preload within 30s backoff must NOT hammer failed start.m4a again
    ctrl.preloadVoiceClips();
    const callsAfterPreload = fetchMock.mock.calls.filter((c) => String(c[0]).includes('start.m4a')).length;
    expect(callsAfterPreload).toBe(1);
  });

  it('resumes AudioContext on statechange interruption when visible, and cleans up beep nodes onended', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array([1, 2]), { status: 200 })),
    );
    const ctrl = new BodyOSAudioController();
    ctrl.beep(880, 0.1, 0.2, -5); // negative offsetSec clamped to 0

    expect(activeCtx.oscillators.length).toBe(1);
    const osc = activeCtx.oscillators[0];
    const gain = activeCtx.gains[0];
    expect(osc.start).toHaveBeenCalledWith(10); // currentTime + 0

    osc.onended?.();
    expect(osc.disconnect).toHaveBeenCalledTimes(1);
    expect(gain.disconnect).toHaveBeenCalledTimes(1);

    // Simulate iOS interruption while page is visible
    activeCtx.state = 'interrupted';
    activeCtx.emit('statechange');
    expect(activeCtx.resumeMock).toHaveBeenCalled();
  });

  it('preserves done/rest-over cues when cancelSpeech({ preserveCompletion: true }) is called, but still cancels mid-set cues', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 })),
    );
    const ctrl = new BodyOSAudioController();

    ctrl.playVoiceCue('done', 0.24);
    ctrl.cancelSpeech({ preserveCompletion: true });
    await vi.waitFor(() => expect(activeCtx.sources.length).toBe(1));
    expect(activeCtx.sources[0].stop).not.toHaveBeenCalled();

    // Unconditional cancelSpeech() still stops 'done' immediately
    ctrl.cancelSpeech();
    expect(activeCtx.sources[0].stop).toHaveBeenCalledTimes(1);

    // Mid-set 'start' cue IS cancelled even with preserveCompletion: true
    ctrl.playVoiceCue('start', 0.05);
    await vi.waitFor(() => expect(activeCtx.sources.length).toBe(2));
    ctrl.cancelSpeech({ preserveCompletion: true });
    expect(activeCtx.sources[1].stop).toHaveBeenCalledTimes(1);
  });

  it('does not let a stale loadVoiceBuffer from a closed AudioContext poison retry backoff on the new AudioContext', async () => {
    let rejectOldFetch!: (err: Error) => void;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((_res, rej) => {
            rejectOldFetch = rej;
          }),
      )
      .mockImplementationOnce(async () => new Response(new Uint8Array([1, 2, 3, 4]), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const ctrl = new BodyOSAudioController();
    ctrl.playVoiceCue('start');

    // Old context closes and a fresh context is created
    const oldCtx = activeCtx;
    oldCtx.state = 'closed';
    const newCtx = new FakeAudioContext();
    activeCtx = newCtx;

    // Trigger stale rejection from old context
    rejectOldFetch(new Error('old ctx failed'));
    await new Promise((r) => setTimeout(r, 15));

    // New context must NOT be blocked by 30s backoff and must fetch & play cleanly
    ctrl.playVoiceCue('start');
    await vi.waitFor(() => expect(newCtx.sources.length).toBe(1));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
