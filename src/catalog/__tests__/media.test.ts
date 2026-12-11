import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../exercises';

describe('exercise catalog anatomy media & video meta', () => {
  it('every built-in exercise has anatomy media, 3 cues, and an existing jpg asset', () => {
    for (const ex of EXERCISES) {
      expect(ex.media, `missing media for ${ex.id}`).toBeDefined();
      expect(ex.cues).toHaveLength(3);
      for (const cue of ex.cues) {
        expect(cue.trim().length, `empty cue for ${ex.id}`).toBeGreaterThan(0);
      }
      expect(ex.enName, `missing enName for ${ex.id}`).toBeTruthy();

      const filePath = path.resolve(process.cwd(), 'public', ex.media!.src);
      expect(fs.existsSync(filePath), `missing image file for ${ex.id}: ${filePath}`).toBe(true);
    }
  });

  it('every L4 named variant has its own anatomy media asset', () => {
    for (const ex of EXERCISES) {
      const l4 = ex.tierOverrides?.[4];
      if (!l4?.name) continue;
      expect(l4.media, `missing L4 media for ${ex.id}`).toBeDefined();
      const filePath = path.resolve(process.cwd(), 'public', l4.media!.src);
      expect(fs.existsSync(filePath), `missing L4 image file for ${ex.id}: ${filePath}`).toBe(true);
    }
  });
});
