import { describe, expect, it } from 'vitest';
import { base64ToUtf8, canonicalizeJson, utf8ToBase64 } from '../serialize';

describe('sync/serialize', () => {
  it('produces identical canonical JSON regardless of object key order or log array order', () => {
    const a = {
      z: 1,
      a: { y: 2, x: 3 },
      workouts: [
        { id: 'w-2', date: '2026-12-10' },
        { id: 'w-1', date: '2026-12-09' },
      ],
    };
    const b = {
      workouts: [
        { date: '2026-12-09', id: 'w-1' },
        { date: '2026-12-10', id: 'w-2' },
      ],
      a: { x: 3, y: 2 },
      z: 1,
    };
    expect(canonicalizeJson(a)).toBe(canonicalizeJson(b));
  });

  it('roundtrips large UTF-8 Chinese strings across 32KB chunk boundaries and strips GitHub newlines', () => {
    const chunk = '右脚外踝久走后无明显酸痛，保加利亚分腿蹲 L2 节奏 3-1-1 流畅完成！🔥\n';
    const big = chunk.repeat(1200); // > 80 KB UTF-8
    const b64 = utf8ToBase64(big);
    // Simulate GitHub Contents API 60-char line wrapping
    const wrapped = b64.replace(/(.{60})/g, '$1\n');
    expect(base64ToUtf8(wrapped)).toBe(big);
  });
});
