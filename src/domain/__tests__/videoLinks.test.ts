import { describe, expect, it } from 'vitest';
import {
  buildExerciseVideoLinks,
  extractFirstHttpUrl,
  parseVideoUrl,
  resolveActiveVideo,
  resolveExerciseEnName,
  resolveUserGuide,
} from '../videoLinks';
import type { ExerciseDef, ExerciseVideoOverride } from '../../types/models';

const sampleExercise: ExerciseDef = {
  id: 'kneeling-db-ohp',
  name: '跪姿哑铃推举',
  enName: 'Tall Kneeling Dumbbell Overhead Press',
  videoQuery: '跪姿哑铃推举 标准动作教学',
  kind: 'dumbbell',
  loadMode: 'pair',
  measure: 'reps',
  cues: ['收紧臀部与核心', '手肘微内收', '呼气垂直上推'],
  targetTags: ['肩部'],
  tierOverrides: {
    3: {
      technique: 'bottom-pause-2s',
    },
    4: {
      name: '单臂跪姿哑铃推举',
      enName: 'Single-Arm Tall Kneeling Dumbbell Press',
      videoQuery: '单臂跪姿哑铃推举 Single Arm Kneeling Press 标准动作',
    },
  },
};

describe('videoLinks', () => {
  describe('extractFirstHttpUrl', () => {
    it('extracts clean URL from Xiaohongshu full share copy text', () => {
      const shareText =
        '56 健身干货发布了一篇小红书笔记，快来看吧！ 😆 AbCd1234 😆 http://xhslink.com/a/XyZ987654，复制本条信息，打开【小红书】App查看精彩内容！';
      expect(extractFirstHttpUrl(shareText)).toBe('http://xhslink.com/a/XyZ987654');
    });

    it('extracts Xiaohongshu explore URL with xsec_token query params', () => {
      const text =
        '看这个动作示范 https://www.xiaohongshu.com/explore/66abcdef1234567890abcdef?xsec_token=tok123&xsec_source=pc_search 讲得很细';
      expect(extractFirstHttpUrl(text)).toBe(
        'https://www.xiaohongshu.com/explore/66abcdef1234567890abcdef?xsec_token=tok123&xsec_source=pc_search',
      );
    });

    it('extracts Bilibili and YouTube links from mixed text', () => {
      expect(extractFirstHttpUrl('【跪姿推举教学】 https://b23.tv/abc1234。')).toBe(
        'https://b23.tv/abc1234',
      );
      expect(extractFirstHttpUrl('https://youtu.be/abcDEF12345?t=1m30s')).toBe(
        'https://youtu.be/abcDEF12345?t=1m30s',
      );
    });

    it('rejects dangerous protocols and plain text without URL', () => {
      expect(extractFirstHttpUrl('javascript:alert(1)')).toBeNull();
      expect(extractFirstHttpUrl('纯文字笔记，没有链接')).toBeNull();
      expect(extractFirstHttpUrl('   ')).toBeNull();
    });
  });

  describe('parseVideoUrl', () => {
    it('parses Xiaohongshu explore/discovery note URLs with xhsdiscover://item/<id> and preserves query params', () => {
      const explore = parseVideoUrl(
        'http://www.xiaohongshu.com/explore/66abcdef1234567890abcdef?xsec_token=abc&xsec_source=app',
      );
      expect(explore).toEqual({
        provider: 'xiaohongshu',
        videoId: '66abcdef1234567890abcdef',
        appUrl: 'xhsdiscover://item/66abcdef1234567890abcdef',
        appLaunchUrl: 'xhsdiscover://',
        watchUrl:
          'https://www.xiaohongshu.com/explore/66abcdef1234567890abcdef?xsec_token=abc&xsec_source=app',
      });

      const discovery = parseVideoUrl(
        'https://www.xiaohongshu.com/discovery/item/66fedcba0987654321fedcba?app_platform=ios',
      );
      expect(discovery?.videoId).toBe('66fedcba0987654321fedcba');
      expect(discovery?.appUrl).toBe('xhsdiscover://item/66fedcba0987654321fedcba');
    });

    it('upgrades xhslink.com short links in share copy text to https and attaches appLaunchUrl', () => {
      const parsed = parseVideoUrl(
        '88 练肩干货 http://xhslink.com/a/DemoShort123，复制本条信息，打开【小红书】App查看！',
      );
      expect(parsed).toEqual({
        provider: 'xiaohongshu',
        appLaunchUrl: 'xhsdiscover://',
        watchUrl: 'https://xhslink.com/a/DemoShort123',
      });
      expect(parsed?.appUrl).toBeUndefined();
    });

    it('parses YouTube and Bilibili (BV embed + b23.tv direct) properly', () => {
      const yt = parseVideoUrl('https://youtu.be/abcDEF12345?t=1m30s');
      expect(yt?.provider).toBe('youtube');
      expect(yt?.startSec).toBe(90);
      expect(yt?.embedUrl).toContain('youtube-nocookie.com/embed/abcDEF12345');

      const bv = parseVideoUrl('https://www.bilibili.com/video/BV1xx411c7mD?t=30');
      expect(bv?.provider).toBe('bilibili');
      expect(bv?.startSec).toBe(30);
      expect(bv?.embedUrl).toContain('player.bilibili.com/player.html');

      const b23 = parseVideoUrl('【动作要点】https://b23.tv/short99');
      expect(b23?.provider).toBe('bilibili');
      expect(b23?.embedUrl).toBeUndefined();
      expect(b23?.watchUrl).toBe('https://b23.tv/short99');
    });
  });

  describe('buildExerciseVideoLinks', () => {
    it('builds YouTube, Xiaohongshu web, and Xiaohongshu App search links for base and L4 variants', () => {
      const base = buildExerciseVideoLinks(sampleExercise, 2);
      expect(base.xiaohongshuKeyword).toBe('跪姿哑铃推举 标准动作教学');
      expect(base.xiaohongshuAppUrl).toBe(
        `xhsdiscover://search/result?keyword=${encodeURIComponent('跪姿哑铃推举 标准动作教学')}`,
      );
      expect(base.xiaohongshuUrl).toBe(
        `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent('跪姿哑铃推举 标准动作教学')}`,
      );
      expect(base.youtubeUrl).toContain('youtube.com/results?search_query=');

      const l4 = buildExerciseVideoLinks(sampleExercise, 4);
      expect(l4.xiaohongshuKeyword).toBe('单臂跪姿哑铃推举 Single Arm Kneeling Press 标准动作');
      expect(l4.xiaohongshuAppUrl).toBe(
        `xhsdiscover://search/result?keyword=${encodeURIComponent('单臂跪姿哑铃推举 Single Arm Kneeling Press 标准动作')}`,
      );
    });
  });

  describe('resolveExerciseEnName', () => {
    it('returns tier-specific enName when defined and falls back to base enName otherwise', () => {
      expect(resolveExerciseEnName(undefined)).toBeUndefined();
      expect(resolveExerciseEnName(sampleExercise)).toBe('Tall Kneeling Dumbbell Overhead Press');
      expect(resolveExerciseEnName(sampleExercise, 2)).toBe(
        'Tall Kneeling Dumbbell Overhead Press',
      );
      expect(resolveExerciseEnName(sampleExercise, 3)).toBe(
        'Tall Kneeling Dumbbell Overhead Press',
      );
      expect(resolveExerciseEnName(sampleExercise, 4)).toBe(
        'Single-Arm Tall Kneeling Dumbbell Press',
      );
    });
  });

  describe('resolveUserGuide & resolveActiveVideo', () => {
    it('supports note-only, link-only, link+note, and tombstoned overrides', () => {
      const noteOnlyOverrides: Record<string, ExerciseVideoOverride> = {
        'kneeling-db-ohp': {
          note: '膝盖下面垫瑜伽垫\n手肘保持在肩胛骨平面',
          updatedAt: '2026-12-16T07:00:00.000Z',
          updatedBy: 'dev-iphone',
        },
      };
      const noteGuide = resolveUserGuide(sampleExercise, 2, noteOnlyOverrides);
      expect(noteGuide).toEqual({
        note: '膝盖下面垫瑜伽垫\n手肘保持在肩胛骨平面',
        video: null,
      });
      expect(resolveActiveVideo(sampleExercise, 2, noteOnlyOverrides)).toBeNull();

      const fullOverrides: Record<string, ExerciseVideoOverride> = {
        'kneeling-db-ohp': {
          url: 'https://www.xiaohongshu.com/explore/66abcdef1234567890abcdef',
          note: '沉肩不耸肩',
          updatedAt: '2026-12-16T07:05:00.000Z',
          updatedBy: 'dev-iphone',
        },
      };
      const fullGuide = resolveUserGuide(sampleExercise, 2, fullOverrides);
      expect(fullGuide?.note).toBe('沉肩不耸肩');
      expect(fullGuide?.video?.appUrl).toBe('xhsdiscover://item/66abcdef1234567890abcdef');
      expect(resolveActiveVideo(sampleExercise, 2, fullOverrides)?.origin).toBe('user');

      const deletedOverrides: Record<string, ExerciseVideoOverride> = {
        'kneeling-db-ohp': {
          note: '已删除',
          deletedAt: '2026-12-16T07:10:00.000Z',
          updatedAt: '2026-12-16T07:10:00.000Z',
          updatedBy: 'dev-iphone',
        },
      };
      expect(resolveUserGuide(sampleExercise, 2, deletedOverrides)).toBeNull();
      expect(resolveActiveVideo(sampleExercise, 2, deletedOverrides)).toBeNull();
    });
  });
});
