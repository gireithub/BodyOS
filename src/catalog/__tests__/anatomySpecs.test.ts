import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../exercises';
import {
  ANATOMY_REUSE_MAP,
  ANATOMY_SPEC_MAP,
  ANATOMY_SPECS,
  UNILATERAL_HIGHLIGHT_RULE,
  buildAnatomyPrompt,
} from '../../../scripts/anatomy-specs.mjs';

describe('anatomy illustration prompt specs integrity (97/97 coverage)', () => {
  it('contains exactly 91 unique specs (65 two-panel + 26 single-closeup) and 6 reuse mappings with zero duplicates', () => {
    const keys = ANATOMY_SPECS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(ANATOMY_SPECS.length).toBe(91);

    const twoPanelCount = ANATOMY_SPECS.filter((s) => s.layout === 'two-panel').length;
    const singleCount = ANATOMY_SPECS.filter((s) => s.layout === 'single-closeup').length;
    expect(twoPanelCount).toBe(65);
    expect(singleCount).toBe(26);

    const reuseEntries = Object.entries(ANATOMY_REUSE_MAP);
    expect(reuseEntries.length).toBe(6);
    for (const [key, entry] of reuseEntries) {
      expect(ANATOMY_SPEC_MAP[entry.targetKey], `invalid reuse target for ${key}`).toBeDefined();
      expect(ANATOMY_SPEC_MAP[key], `reuse key ${key} duplicates a unique spec`).toBeUndefined();
    }
  });

  it('has all 91 dedicated webp files on disk and zero orphan or legacy files', () => {
    const anatomyDir = path.resolve(process.cwd(), 'public/exercises/anatomy');
    const files = fs
      .readdirSync(anatomyDir)
      .filter((f) => !f.startsWith('.'))
      .sort();

    const expectedFiles = ANATOMY_SPECS.map((s) => `${s.key}.webp`).sort();
    expect(files).toEqual(expectedFiles);
  });

  it('covers 100% of built-in base exercises (90) and distinct L4 variants (7) with zero orphans', () => {
    const expectedSlots = new Set<string>();
    for (const ex of EXERCISES) {
      expectedSlots.add(ex.id);
      if (ex.tierOverrides?.[4]?.name) {
        expectedSlots.add(`${ex.id}--L4`);
      }
    }
    expect(expectedSlots.size).toBe(97);

    const coveredSlots = new Set<string>([
      ...ANATOMY_SPECS.map((s) => s.key),
      ...Object.keys(ANATOMY_REUSE_MAP),
    ]);

    const missing = [...expectedSlots].filter((k) => !coveredSlots.has(k));
    const orphans = [...coveredSlots].filter((k) => !expectedSlots.has(k));
    expect(missing).toEqual([]);
    expect(orphans).toEqual([]);
  });

  it('compiles valid prompts with art-direction guards, unilateral rule, and optional reference prefix', () => {
    for (const spec of ANATOMY_SPECS) {
      const prompt = buildAnatomyPrompt(spec);
      expect(prompt, `${spec.key} missing charcoal background`).toContain('#09090b');
      expect(prompt, `${spec.key} missing lime primary color`).toContain('#a3e635');
      expect(prompt, `${spec.key} missing ZERO text rule`).toContain('ZERO text');

      if (spec.layout === 'two-panel') {
        expect(spec.panel1, `${spec.key} missing panel1`).toBeTruthy();
        expect(spec.panel2, `${spec.key} missing panel2`).toBeTruthy();
      } else {
        expect(spec.pose, `${spec.key} missing pose`).toBeTruthy();
      }

      if (spec.unilateral) {
        expect(prompt, `${spec.key} missing unilateral rule`).toContain(UNILATERAL_HIGHLIGHT_RULE);
      }

      const refPrompt = buildAnatomyPrompt(spec, { withReference: true });
      expect(refPrompt).toContain('STYLE REFERENCE LOCK:');
    }
  });
});
