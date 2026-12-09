import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXERCISE_MAP, EXERCISES } from '../exercises';
import { computeFullbodySkeleton, isSkeletonInBounds } from '../../domain/poseKinematics';
import {
  buildExerciseVideoLinks,
  parseVideoUrl,
  resolveActiveVideo,
  resolveExerciseMedia,
  resolveExercisePose,
} from '../../domain/videoLinks';
import { ExerciseDefSchema } from '../../sync/schemas';
import type { ExerciseMedia, ExerciseVideoOverride, PoseDef } from '../../types/models';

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

  it('all registered anatomy illustrations exist on disk (>4KB valid image) and zero legacy fedb folders remain', () => {
    const mediaList: Array<{ label: string; media: ExerciseMedia }> = [];
    for (const ex of EXERCISES) {
      const baseMedia = resolveExerciseMedia(ex, 1);
      if (baseMedia) mediaList.push({ label: ex.id, media: baseMedia });
      if (ex.tierOverrides?.[4]?.media) {
        mediaList.push({ label: `${ex.id}#L4`, media: ex.tierOverrides[4]!.media! });
      }
    }

    expect(mediaList.length).toBeGreaterThanOrEqual(2);

    for (const { label, media } of mediaList) {
      expect(media.source).toBe('anatomy-illustrated');
      const absPath = path.join(PUBLIC_DIR, media.src);
      expect(fs.existsSync(absPath), `${label} missing file ${media.src}`).toBe(true);
      const buf = fs.readFileSync(absPath);
      expect(buf.length, `${label} file too small: ${media.src}`).toBeGreaterThan(4096);
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8;
      const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isWebp =
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
      expect(isJpeg || isPng || isWebp, `${label} invalid image header: ${media.src}`).toBe(true);
    }

    const exercisesDir = path.join(PUBLIC_DIR, 'exercises');
    if (fs.existsSync(exercisesDir)) {
      const legacyDirs = fs
        .readdirSync(exercisesDir)
        .filter((name) => name.startsWith('fedb-'));
      expect(legacyDirs).toEqual([]);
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

  it('parseVideoUrl handles YouTube/Bilibili/Xiaohongshu and rejects unsafe protocols', () => {
    const ytWatch = parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1m20s');
    expect(ytWatch?.provider).toBe('youtube');
    expect(ytWatch?.startSec).toBe(80);
    expect(ytWatch?.embedUrl).toContain('youtube-nocookie.com/embed/dQw4w9WgXcQ');
    expect(ytWatch?.embedUrl).toContain('start=80');

    const ytShort = parseVideoUrl('https://youtu.be/abcDEF12345?start=45');
    expect(ytShort?.provider).toBe('youtube');
    expect(ytShort?.startSec).toBe(45);

    const ytShorts = parseVideoUrl('https://www.youtube.com/shorts/xyz12345678');
    expect(ytShorts?.provider).toBe('youtube');
    expect(ytShorts?.videoId).toBe('xyz12345678');

    const bili = parseVideoUrl('https://www.bilibili.com/video/BV1xx411c7mD?t=35');
    expect(bili?.provider).toBe('bilibili');
    expect(bili?.startSec).toBe(35);
    expect(bili?.embedUrl).toContain('player.bilibili.com/player.html?bvid=BV1xx411c7mD');
    expect(bili?.embedUrl).toContain('t=35');

    const xhs = parseVideoUrl('https://www.xiaohongshu.com/explore/1234567890');
    expect(xhs?.provider).toBe('xiaohongshu');
    expect(xhs?.embedUrl).toBeUndefined();

    expect(parseVideoUrl('javascript:alert(1)')).toBeNull();
    expect(parseVideoUrl('not-a-url')).toBeNull();
  });

  it('resolveActiveVideo prioritizes active user overrides and ignores tombstoned overrides', () => {
    const pushup = EXERCISE_MAP['decline-deficit-pushup'];
    const activeOverrides: Record<string, ExerciseVideoOverride> = {
      'decline-deficit-pushup': {
        url: 'https://youtu.be/abcDEF12345?t=25',
        note: '支架深度讲解',
        updatedAt: '2026-12-09T10:00:00.000Z',
        updatedBy: 'dev-iphone',
      },
    };

    const resolved = resolveActiveVideo(pushup, 1, activeOverrides);
    expect(resolved?.origin).toBe('user');
    expect(resolved?.provider).toBe('youtube');
    expect(resolved?.startSec).toBe(25);
    expect(resolved?.note).toBe('支架深度讲解');

    const tombstonedOverrides: Record<string, ExerciseVideoOverride> = {
      'decline-deficit-pushup': {
        ...activeOverrides['decline-deficit-pushup'],
        deletedAt: '2026-12-09T11:00:00.000Z',
        updatedAt: '2026-12-09T11:00:00.000Z',
      },
    };
    const afterDelete = resolveActiveVideo(pushup, 1, tombstonedOverrides);
    expect(afterDelete).toBeNull();
  });
});
