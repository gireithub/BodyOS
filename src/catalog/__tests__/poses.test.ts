import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISE_MAP, EXERCISES } from '../exercises';
import { computeFullbodySkeleton, isSkeletonInBounds } from '../../domain/poseKinematics';
import {
  buildExerciseVideoLinks,
  resolveExerciseMedia,
  resolveExercisePose,
} from '../../domain/videoLinks';
import { ExerciseDefSchema } from '../../sync/schemas';
import type { ExerciseMedia, PoseDef } from '../../types/models';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

describe('exercise pose, media catalog & video links integrity', () => {
  it('every single built-in exercise has a pose, enName, and passes Zod validation', () => {
    expect(EXERCISES.length).toBeGreaterThanOrEqual(75);
    for (const ex of EXERCISES) {
      expect(ex.pose, `missing pose for ${ex.id}`).toBeDefined();
      expect(ex.enName, `missing enName for ${ex.id}`).toBeTruthy();
      const parsed = ExerciseDefSchema.safeParse(ex);
      expect(
        parsed.success,
        `Zod failed for ${ex.id}: ${parsed.success ? '' : JSON.stringify(parsed.error.issues)}`,
      ).toBe(true);
    }
  });

  it('every L4 variant with a distinct name has its own L4 pose override', () => {
    const l4Variants = EXERCISES.filter((ex) => Boolean(ex.tierOverrides?.[4]?.name));
    expect(l4Variants.length).toBeGreaterThanOrEqual(6);
    for (const ex of l4Variants) {
      const basePose = resolveExercisePose(ex, 1);
      const l4Pose = resolveExercisePose(ex, 4);
      expect(l4Pose, `missing L4 pose for ${ex.id}`).toBeDefined();
      expect(l4Pose).not.toBe(basePose);
    }
  });

  it('at least 60 base + L4 exercises have real-human photo media and all files exist on disk (>2KB JPEG)', () => {
    const mediaList: Array<{ label: string; media: ExerciseMedia }> = [];
    for (const ex of EXERCISES) {
      const baseMedia = resolveExerciseMedia(ex, 1);
      if (baseMedia) mediaList.push({ label: ex.id, media: baseMedia });
      if (ex.tierOverrides?.[4]?.media) {
        mediaList.push({ label: `${ex.id}#L4`, media: ex.tierOverrides[4]!.media! });
      }
    }

    expect(mediaList.length).toBeGreaterThanOrEqual(60);

    for (const { label, media } of mediaList) {
      for (const relPath of media.frames) {
        const absPath = path.join(PUBLIC_DIR, relPath);
        expect(fs.existsSync(absPath), `${label} missing file ${relPath}`).toBe(true);
        const buf = fs.readFileSync(absPath);
        expect(buf.length, `${label} file too small: ${relPath}`).toBeGreaterThan(2048);
        // JPEG magic bytes FF D8
        expect(buf[0]).toBe(0xff);
        expect(buf[1]).toBe(0xd8);
      }
    }
  });

  it('all fullbody poses (base + L4) stay finite and within viewBox bounds at t = 0..1', () => {
    const posesToCheck: Array<{ label: string; pose: PoseDef }> = [];
    for (const ex of EXERCISES) {
      if (ex.pose) posesToCheck.push({ label: ex.id, pose: ex.pose });
      if (ex.tierOverrides?.[4]?.pose) {
        posesToCheck.push({ label: `${ex.id}#L4`, pose: ex.tierOverrides[4]!.pose! });
      }
    }

    const samples = [0, 0.25, 0.5, 0.75, 1];
    for (const { label, pose } of posesToCheck) {
      if (pose.mode !== 'fullbody') continue;
      for (const t of samples) {
        const sk = computeFullbodySkeleton(pose, t);
        expect(isSkeletonInBounds(sk, 18), `${label} out of bounds at t=${t}`).toBe(true);
      }
    }
  });

  it('previously shared ankle rehab poses are now distinct closeup animations', () => {
    const getKind = (id: string) => {
      const p = EXERCISE_MAP[id]?.pose;
      return p?.mode === 'foot-closeup' ? p.closeupKind : p?.mode;
    };

    expect(getKind('rehab-wall-eversion')).toBe('wall-eversion');
    expect(getKind('rehab-band-eversion')).toBe('band-eversion');
    expect(getKind('rehab-band-inversion')).toBe('band-inversion');
    expect(getKind('rehab-slow-calf-raise')).toBe('heel-raise');
    expect(getKind('rehab-eccentric-step-raise')).toBe('eccentric-step');
    expect(getKind('rehab-heel-toe-walk')).toBe('heel-toe-walk');
    expect(getKind('rehab-sock-calf-raise')).toBe('sock-raise');
    expect(getKind('rehab-weighted-bent-raise')).toBe('fullbody');
  });

  it('buildExerciseVideoLinks generates valid YouTube (primary) and Xiaohongshu (secondary) search URLs', () => {
    const rdl = EXERCISE_MAP['b-stance-rdl'];
    const baseLinks = buildExerciseVideoLinks(rdl, 1);
    const l4Links = buildExerciseVideoLinks(rdl, 4);

    expect(baseLinks.youtubeUrl).toContain('https://www.youtube.com/results?search_query=');
    expect(baseLinks.xiaohongshuUrl).toContain(
      'https://www.xiaohongshu.com/search_result?keyword=',
    );
    expect(l4Links.keyword).not.toBe(baseLinks.keyword);

    const customLinks = buildExerciseVideoLinks({
      name: '自定义壶铃摇摆',
      kind: 'dumbbell',
    });
    expect(customLinks.youtubeUrl).toContain(encodeURIComponent('自定义壶铃摇摆'));
    expect(customLinks.xiaohongshuUrl).toContain(encodeURIComponent('自定义壶铃摇摆'));
  });
});
