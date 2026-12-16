#!/usr/bin/env node
/**
 * BodyOS 解剖图解一键入库与同步脚本 (`npm run anatomy:sync`)
 *
 * 功能：
 * 1. 扫描 assets/anatomy-inbox/ 中的新图（.png / .jpg / .jpeg / .webp），按动作 key 匹配；
 * 2. 使用 macOS 内置 sips 校验分辨率（>=640x360）与 16:9 比例（1.55~1.95），压缩为 960px 宽轻量 JPEG；
 * 3. 输出至 public/exercises/anatomy/<key>.jpg，并将已导入原图移至 assets/anatomy-inbox/_imported/；
 * 4. 根据磁盘实有文件 + ANATOMY_REUSE_MAP 自动重写 src/catalog/media.ts（零手改、零死链）；
 * 5. 自动刷新 docs/ANATOMY_PROMPTS.md（含进度统计与全部可复制 Prompt）和本地审图画廊 scripts/anatomy-review.html。
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANATOMY_REUSE_MAP,
  ANATOMY_SPEC_MAP,
  ANATOMY_SPECS,
  BATCH_META,
  MASTER_STYLE_BLOCK,
  STYLE_REFERENCE_ASSETS,
  STYLE_REFERENCE_PREFIX,
  UNILATERAL_HIGHLIGHT_RULE,
  buildAnatomyPrompt,
} from './anatomy-specs.mjs';

const ROOT = process.cwd();
const INBOX_DIR = path.join(ROOT, 'assets/anatomy-inbox');
const IMPORTED_DIR = path.join(INBOX_DIR, '_imported');
const OUT_DIR = path.join(ROOT, 'public/exercises/anatomy');
const MEDIA_TS_PATH = path.join(ROOT, 'src/catalog/media.ts');
const PROMPTS_MD_PATH = path.join(ROOT, 'docs/ANATOMY_PROMPTS.md');
const REVIEW_HTML_PATH = path.join(ROOT, 'scripts/anatomy-review.html');

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const keepInbox = args.has('--keep-inbox');
const forceRatio = args.has('--force');

function resolveSpecKeyFromFilename(filename) {
  const stem = path.basename(filename, path.extname(filename));
  if (ANATOMY_SPEC_MAP[stem]) return stem;

  // 兼容下划线、pilot_ 前缀、_v2 / 时间戳后缀（如 pilot_archer_pushup_1796815.png）
  let normalized = stem
    .replace(/^pilot[_-]/i, '')
    .replace(/[_-]\d{10,}$/, '')
    .replace(/[_-]v\d+$/i, '');

  // 保留 --L4 后缀，其余下划线转连字符
  const isL4 = /(?:--|[_-])l4$/i.test(normalized);
  if (isL4) {
    normalized = normalized.replace(/(?:--|[_-])l4$/i, '').replace(/_/g, '-') + '--L4';
  } else {
    normalized = normalized.replace(/_/g, '-');
  }

  return ANATOMY_SPEC_MAP[normalized] ? normalized : null;
}

function readImageDimensions(filePath) {
  const out = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', filePath], {
    encoding: 'utf8',
  });
  const wMatch = /pixelWidth:\s*(\d+)/.exec(out);
  const hMatch = /pixelHeight:\s*(\d+)/.exec(out);
  if (!wMatch || !hMatch) return null;
  return {
    width: Number.parseInt(wMatch[1], 10),
    height: Number.parseInt(hMatch[1], 10),
  };
}

function ingestInbox() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  if (!fs.existsSync(INBOX_DIR)) {
    return { imported: [], skipped: [], errors: [] };
  }

  const entries = fs
    .readdirSync(INBOX_DIR, { withFileTypes: true })
    .filter((e) => e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));

  const imported = [];
  const skipped = [];
  const errors = [];

  for (const entry of entries) {
    const srcPath = path.join(INBOX_DIR, entry.name);
    const key = resolveSpecKeyFromFilename(entry.name);
    if (!key) {
      skipped.push(`${entry.name}（未匹配到任何动作 key，请按 <key>.png 或 <key>--L4.png 命名）`);
      continue;
    }

    let dims;
    try {
      dims = readImageDimensions(srcPath);
    } catch (err) {
      errors.push(`${entry.name}：sips 读取尺寸失败 (${err.message})`);
      continue;
    }

    if (!dims || dims.width < 640 || dims.height < 360) {
      errors.push(
        `${entry.name} → ${key}：分辨率过低（${dims ? `${dims.width}×${dims.height}` : '未知'}，需 ≥ 640×360）`,
      );
      continue;
    }

    const ratio = dims.width / dims.height;
    if (!forceRatio && (ratio < 1.55 || ratio > 1.95)) {
      errors.push(
        `${entry.name} → ${key}：宽高比 ${ratio.toFixed(2)} 非 16:9（${dims.width}×${dims.height}，允许 1.55~1.95，如确认无误可加 --force 放行）`,
      );
      continue;
    }

    const outPath = path.join(OUT_DIR, `${key}.jpg`);
    if (dryRun) {
      imported.push(`${entry.name} → public/exercises/anatomy/${key}.jpg (${dims.width}×${dims.height}) [dry-run]`);
      continue;
    }

    try {
      execFileSync(
        'sips',
        ['-s', 'format', 'jpeg', '-s', 'formatOptions', '86', '-Z', '960', srcPath, '--out', outPath],
        { stdio: 'ignore' },
      );
      const stat = fs.statSync(outPath);
      if (stat.size <= 4096) {
        fs.unlinkSync(outPath);
        errors.push(`${entry.name} → ${key}：压缩产物异常过小 (${stat.size} B)`);
        continue;
      }

      if (!keepInbox) {
        fs.mkdirSync(IMPORTED_DIR, { recursive: true });
        fs.renameSync(srcPath, path.join(IMPORTED_DIR, entry.name));
      }

      imported.push(
        `${entry.name} → public/exercises/anatomy/${key}.jpg (${Math.round(stat.size / 1024)} KB)`,
      );
    } catch (err) {
      errors.push(`${entry.name} → ${key}：压缩失败 (${err.message})`);
    }
  }

  return { imported, skipped, errors };
}

function getPresentKeys() {
  if (!fs.existsSync(OUT_DIR)) return new Set();
  const keys = new Set();
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (!name.endsWith('.jpg')) continue;
    const stem = name.slice(0, -4);
    if (ANATOMY_SPEC_MAP[stem]) {
      const stat = fs.statSync(path.join(OUT_DIR, name));
      if (stat.size > 4096) {
        keys.add(stem);
      }
    }
  }
  return keys;
}

function formatTsKey(id) {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(id) ? id : `'${id}'`;
}

function hasAnatomyFileOnDisk(fileKey) {
  const filePath = path.join(OUT_DIR, `${fileKey}.jpg`);
  return fs.existsSync(filePath) && fs.statSync(filePath).size > 4096;
}

function renderMediaCall(fileKey, options) {
  const opts = [];
  opts.push(`layout: '${options.layout}'`);
  opts.push(`thumbFocus: '${options.thumbFocus}'`);
  if (options.phaseLabels) {
    opts.push(`phaseLabels: ['${options.phaseLabels[0]}', '${options.phaseLabels[1]}']`);
  }
  return `anatomy('${fileKey}', {\n    ${opts.join(',\n    ')},\n  })`;
}

function generateMediaTs(presentKeys) {
  const baseLines = [];
  const l4Lines = [];
  let fallbackCount = 0;

  for (const spec of ANATOMY_SPECS) {
    let entryLine = null;
    if (presentKeys.has(spec.key)) {
      entryLine = `  ${formatTsKey(spec.exerciseId)}: ${renderMediaCall(spec.key, {
        layout: spec.layout,
        thumbFocus: spec.thumbFocus,
        phaseLabels: spec.phaseLabels,
      })},`;
    } else if (spec.fallbackKey && hasAnatomyFileOnDisk(spec.fallbackKey)) {
      fallbackCount += 1;
      entryLine = `  ${formatTsKey(spec.exerciseId)}: ${renderMediaCall(spec.fallbackKey, {
        layout: spec.fallbackLayout ?? spec.layout,
        thumbFocus: spec.fallbackThumbFocus ?? spec.thumbFocus,
        phaseLabels: spec.fallbackPhaseLabels,
      })},`;
    }
    if (!entryLine) continue;
    if (spec.isL4) {
      l4Lines.push(entryLine);
    } else {
      baseLines.push(entryLine);
    }
  }

  // 注册已就绪的精确动作复用映射
  for (const reuse of Object.values(ANATOMY_REUSE_MAP)) {
    if (!presentKeys.has(reuse.targetKey)) continue;
    const targetSpec = ANATOMY_SPEC_MAP[reuse.targetKey];
    const entryLine = `  ${formatTsKey(reuse.exerciseId)}: ${renderMediaCall(reuse.targetKey, {
      layout: targetSpec.layout,
      thumbFocus: targetSpec.thumbFocus,
      phaseLabels: reuse.phaseLabels ?? targetSpec.phaseLabels,
    })},`;
    if (reuse.isL4) {
      l4Lines.push(entryLine);
    } else {
      baseLines.push(entryLine);
    }
  }

  const totalUnique = ANATOMY_SPECS.length;
  const totalSlots = totalUnique + Object.keys(ANATOMY_REUSE_MAP).length;
  const coveredSlots = baseLines.length + l4Lines.length;
  const fallbackNote = fallbackCount > 0 ? `，含 ${fallbackCount} 项旧图兜底待补新图` : '';

  return `// AUTO-GENERATED by \`npm run anatomy:sync\` — DO NOT EDIT MANUALLY.
// 源文件：scripts/anatomy-specs.mjs + public/exercises/anatomy/*.jpg
// 当前入库进度：${presentKeys.size}/${totalUnique} 独立图解（覆盖 ${coveredSlots}/${totalSlots} 动作位${fallbackNote}）

import type { ExerciseMedia } from '../types/models';

function anatomy(
  fileKey: string,
  options: {
    layout: ExerciseMedia['layout'];
    thumbFocus: NonNullable<ExerciseMedia['thumbFocus']>;
    phaseLabels?: [string, string];
  },
): ExerciseMedia {
  return {
    src: \`exercises/anatomy/\${fileKey}.jpg\`,
    layout: options.layout,
    source: 'anatomy-illustrated',
    thumbFocus: options.thumbFocus,
    ...(options.phaseLabels ? { phaseLabels: options.phaseLabels } : {}),
  };
}

/**
 * 定制暗黑扁平矢量解剖分步图解映射（exercises/anatomy/*.jpg）。
 * 尚未入库的动作自动回退至极简占位图标与动作口诀，保证零破图。
 */
export const EXERCISE_MEDIA: Record<string, ExerciseMedia> = {
${baseLines.join('\n')}
};

/**
 * L4 进阶变式定制解剖图解映射。
 */
export const L4_VARIANT_MEDIA: Record<string, ExerciseMedia> = {
${l4Lines.join('\n')}
};
`;
}

function generatePromptsMarkdown(presentKeys) {
  const totalUnique = ANATOMY_SPECS.length;
  const reuseEntries = Object.entries(ANATOMY_REUSE_MAP);
  const coveredReuse = reuseEntries.filter(([, r]) => presentKeys.has(r.targetKey)).length;
  const coveredSlots = presentKeys.size + coveredReuse;
  const totalSlots = totalUnique + reuseEntries.length;

  const lines = [
    '# BodyOS 暗黑解剖分步图解 · 标准 Prompt 手册',
    '',
    '> 本文件由 `npm run anatomy:sync` 根据 [anatomy-specs.mjs](../scripts/anatomy-specs.mjs) 自动生成。',
    '',
    `当前进度：**${presentKeys.size} / ${totalUnique}** 张独立图已入库（覆盖 **${coveredSlots} / ${totalSlots}** 个动作位，含 ${reuseEntries.length} 项精确动作复用）。`,
    '',
    '## 一、Antigravity 一键续跑指令（直接复制发送）',
    '',
    '只用 Antigravity 生图时，无需手动复制下方 Prompt 或挪文件；配额恢复后直接复制下面任意一条发送即可：',
    '',
    '**1. 按顺序自动续跑（推荐，每批 3–5 张最稳）：**',
    '```text',
    '按 scripts/anatomy-specs.mjs 规范，继续串行生成下 4 张未入库的解剖图解（参考 public/exercises/anatomy/decline-deficit-pushup.jpg 风格），逐张目视检查无文字且姿势准确后放入 assets/anatomy-inbox/，运行 npm run anatomy:sync 和 npm test，并出审图文档给我验收。',
    '```',
    '',
    '**2. 指定先做某个模块（如 Batch 2 脚踝康复 / Batch 3 热身 / Batch 4 拉伸）：**',
    '```text',
    '按 scripts/anatomy-specs.mjs 先串行生成 Batch 2（脚踝康复）的下 4 张图，验收后自动 anatomy:sync 入库并给我审图。',
    '```',
    '',
    '**3. 单独生成或重画某几张：**',
    '```text',
    '按 scripts/anatomy-specs.mjs 生成 rehab-sock-calf-raise 和 wu-open-book，验收后 anatomy:sync 入库。',
    '```',
    '> 如某张已入库图不满意，可直接发：`重画 <动作ID>，把 XXX 改一下，验收后重新 anatomy:sync 入库。`',
    '',
    '## 二、通用三步生成与应用工作流（兼容外部生图工具）',
    '',
    '1. **挑动作 Prompt**：从下方清单复制对应动作的英文 Prompt，或在终端运行：',
    '   - 查单个动作：`npm run anatomy:prompt -- archer-pushup --ref`',
    '   - 查下 5 个待生成：`npm run anatomy:prompt -- --next 5 --ref`',
    '   - 查看进度：`npm run anatomy:prompt -- --status`',
    '2. **生成 16:9 标杆图**（任意工具通用：Antigravity / Gemini 网页版 / GPT-Image / Imagen）：',
    `   - **强烈建议垫图锁定画风**：上传 ${STYLE_REFERENCE_ASSETS.map((p) => `\`${p}\``).join(' 或 ')} 作为风格参考图，并在 Prompt 顶部保留「Style Reference Lock」段落。`,
    '   - 若目标工具不支持传参考图，直接复制下方纯文本 Prompt 即可。',
    '3. **一键压缩校验并应用到项目**：',
    '   - 将生成图按目标文件名命名（如 `archer-pushup.png`、`decline-deficit-pushup--L4.png`），放入 `assets/anatomy-inbox/`；',
    '   - 运行 `npm run anatomy:sync` → 自动校验 16:9、压成 960px 轻量 JPEG（~65KB）放入 `public/exercises/anatomy/`、自动更新 `src/catalog/media.ts`、刷新本手册状态并生成本地审图页 `scripts/anatomy-review.html`。',
    '',
    '## 三、Master Style 风格锚定规范',
    '',
    '**附带参考图时前置段（`--ref`）：**',
    '```text',
    STYLE_REFERENCE_PREFIX,
    '```',
    '',
    '**核心视觉铁律：**',
    '```text',
    MASTER_STYLE_BLOCK,
    `- ${UNILATERAL_HIGHLIGHT_RULE}`,
    '```',
    '',
    '## 四、分批入库进度',
    '',
    '| 批次 | 已入库 / 总独立图 | 说明 |',
    '| :--- | :---: | :--- |',
  ];

  for (const batchNum of [1, 2, 3, 4]) {
    const batchSpecs = ANATOMY_SPECS.filter((s) => s.batch === batchNum);
    const done = batchSpecs.filter((s) => presentKeys.has(s.key)).length;
    const twoPanelCount = batchSpecs.filter((s) => s.layout === 'two-panel').length;
    const singleCount = batchSpecs.length - twoPanelCount;
    lines.push(
      `| ${BATCH_META[batchNum].title} | **${done} / ${batchSpecs.length}** | ${twoPanelCount} 双格 · ${singleCount} 单格特写 |`,
    );
  }

  lines.push('');

  for (const batchNum of [1, 2, 3, 4]) {
    const batchSpecs = ANATOMY_SPECS.filter((s) => s.batch === batchNum);
    lines.push(`---`, '', `## ${BATCH_META[batchNum].title}`, '');

    for (const spec of batchSpecs) {
      const done = presentKeys.has(spec.key);
      const statusBadge = done
        ? '✅ 已入库'
        : spec.fallbackKey
          ? `⬜ 待生成（当前使用 \`${spec.fallbackKey}.jpg\` 兜底）`
          : '⬜ 待生成';
      const layoutBadge = spec.layout === 'two-panel' ? '16:9 左右双格' : '16:9 单格特写';
      const uniBadge = spec.unilateral ? ' · 单侧严格高亮' : '';
      lines.push(
        `### ${statusBadge} \`${spec.key}.jpg\` · ${spec.zhName}`,
        '',
        `- **动作 ID**：\`${spec.exerciseId}\`${spec.isL4 ? '（L4 进阶变式）' : ''} ｜ **版式**：${layoutBadge}${uniBadge}`,
        `- **收件箱命名**：\`assets/anatomy-inbox/${spec.key}.png\`（或 \`.jpg\`）`,
        '',
        '```text',
        buildAnatomyPrompt(spec, { withReference: true }),
        '```',
        '',
      );
    }
  }

  lines.push(
    '---',
    '',
    `## 五、${reuseEntries.length} 项精确复用映射（自动同步，无需单独生图）`,
    '',
    '| 动作位 | 复用目标图 | 当前状态 | 复用原因 |',
    '| :--- | :--- | :---: | :--- |',
  );

  for (const [key, r] of reuseEntries) {
    const ready = presentKeys.has(r.targetKey) ? '✅ 已生效' : '⏳ 待目标图入库';
    lines.push(`| \`${key}\` | \`${r.targetKey}.jpg\` | ${ready} | ${r.reason} |`);
  }

  lines.push('');
  return lines.join('\n');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function generateReviewHtml(presentKeys) {
  const cards = [];
  for (const spec of ANATOMY_SPECS) {
    if (!presentKeys.has(spec.key)) continue;
    const relImg = `../public/exercises/anatomy/${spec.key}.jpg`;
    const sizeKb = Math.round(
      fs.statSync(path.join(OUT_DIR, `${spec.key}.jpg`)).size / 1024,
    );
    const leftLabel = spec.phaseLabels?.[0] ?? '起始位';
    const rightLabel = spec.phaseLabels?.[1] ?? '底部/顶峰位';
    const isTwo = spec.layout === 'two-panel';
    const thumbClass = isTwo
      ? spec.thumbFocus === 'left'
        ? 'thumb-left'
        : 'thumb-right'
      : 'thumb-center';

    cards.push(`
      <article class="card">
        <header>
          <div>
            <h3>${escapeHtml(spec.zhName)} <code>${escapeHtml(spec.key)}.jpg</code></h3>
            <p class="meta">Batch ${spec.batch} · ${isTwo ? '左右双格' : '单格特写'}${spec.unilateral ? ' · 单侧严格高亮' : ''} · ${sizeKb} KB</p>
          </div>
          <div class="thumb-box" title="80×56 缩略图裁切预览">
            <img src="${relImg}" class="${thumbClass}" alt="${escapeHtml(spec.zhName)} 缩略图" />
          </div>
        </header>
        <div class="stage">
          <img src="${relImg}" alt="${escapeHtml(spec.zhName)}" />
          ${
            isTwo
              ? `<span class="pill left">1. ${escapeHtml(leftLabel)}</span><span class="pill right">2. ${escapeHtml(rightLabel)}</span>`
              : `<span class="pill left">特写保持</span>`
          }
        </div>
      </article>`);
  }

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>BodyOS 解剖图解审图画廊 (${presentKeys.size}/${ANATOMY_SPECS.length})</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 24px; background: #09090b; color: #fafafa; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
    h1 { margin: 0 0 6px; font-size: 20px; }
    .sub { margin: 0 0 20px; color: #a1a1aa; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(460px, 1fr)); gap: 18px; }
    .card { background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 14px; }
    .card header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 10px; }
    .card h3 { margin: 0; font-size: 14px; }
    .card code { font-size: 11px; color: #a3e635; background: #27272a; padding: 2px 6px; border-radius: 6px; margin-left: 6px; }
    .meta { margin: 4px 0 0; font-size: 11px; color: #a1a1aa; }
    .thumb-box { width: 80px; height: 56px; border-radius: 10px; overflow: hidden; border: 1px solid #3f3f46; background: #09090b; flex-shrink: 0; }
    .thumb-box img { height: 100%; object-fit: cover; display: block; }
    .thumb-box img.thumb-right { width: 200%; max-width: none; transform: translateX(-50%); }
    .thumb-box img.thumb-left { width: 200%; max-width: none; transform: translateX(0); }
    .thumb-box img.thumb-center { width: 100%; }
    .stage { position: relative; aspect-ratio: 16 / 9; background: #09090b; border: 1px solid #27272a; border-radius: 12px; overflow: hidden; }
    .stage img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .pill { position: absolute; bottom: 8px; padding: 2px 7px; border-radius: 6px; font-size: 11px; font-weight: 700; background: rgba(0,0,0,0.75); }
    .pill.left { left: 8px; color: #f4f4f5; }
    .pill.right { left: calc(50% + 8px); color: #bef264; }
  </style>
</head>
<body>
  <h1>BodyOS 解剖图解审图画廊</h1>
  <p class="sub">已入库 ${presentKeys.size} / ${ANATOMY_SPECS.length} 张独立图 · 右上角为训练卡片 80×56 缩略图裁切模拟</p>
  <section class="grid">${cards.join('\n') || '<p>尚无已入库图解。</p>'}</section>
</body>
</html>
`;
}

function main() {
  const { imported, skipped, errors } = ingestInbox();

  if (imported.length > 0) {
    console.log('✅ 本次导入压缩：');
    for (const item of imported) console.log(`  - ${item}`);
  }
  if (skipped.length > 0) {
    console.log('⚠️  收件箱未识别文件（已跳过）：');
    for (const item of skipped) console.log(`  - ${item}`);
  }
  if (errors.length > 0) {
    console.error('❌ 校验未通过文件：');
    for (const item of errors) console.error(`  - ${item}`);
  }

  const presentKeys = getPresentKeys();
  const totalUnique = ANATOMY_SPECS.length;
  const reuseEntries = Object.values(ANATOMY_REUSE_MAP);
  const coveredReuse = reuseEntries.filter((r) => presentKeys.has(r.targetKey)).length;
  const coveredSlots = presentKeys.size + coveredReuse;
  const totalSlots = totalUnique + reuseEntries.length;

  if (!dryRun) {
    fs.writeFileSync(MEDIA_TS_PATH, generateMediaTs(presentKeys), 'utf8');
    fs.writeFileSync(PROMPTS_MD_PATH, generatePromptsMarkdown(presentKeys), 'utf8');
    fs.writeFileSync(REVIEW_HTML_PATH, generateReviewHtml(presentKeys), 'utf8');
  }

  console.log('');
  console.log(
    `📊 解剖图解同步完成：已入库 ${presentKeys.size} / ${totalUnique} 张独立图（覆盖 ${coveredSlots} / ${totalSlots} 动作位）${dryRun ? ' [dry-run]' : ''}`,
  );
  if (!dryRun) {
    console.log('   已刷新：src/catalog/media.ts · docs/ANATOMY_PROMPTS.md · scripts/anatomy-review.html');
  }

  const nextPending = ANATOMY_SPECS.filter((s) => !presentKeys.has(s.key)).slice(0, 5);
  if (nextPending.length > 0) {
    console.log('');
    console.log('🎯 下一批推荐生成（运行 `npm run anatomy:prompt -- --next 5 --ref` 获取完整 Prompt）：');
    for (const spec of nextPending) {
      console.log(`   - ${spec.key}.jpg  (${spec.zhName} · Batch ${spec.batch})`);
    }
  }

  if (errors.length > 0) {
    process.exitCode = 1;
  }
}

main();
