#!/usr/bin/env node
/**
 * BodyOS 解剖图解 Prompt 终端速查 CLI (`npm run anatomy:prompt`)
 *
 * 用法：
 *   npm run anatomy:prompt -- <key> [--ref]          输出单个动作完整英文 Prompt
 *   npm run anatomy:prompt -- --next [N] [--batch B] [--ref]  输出接下来 N 个待生成动作 Prompt
 *   npm run anatomy:prompt -- --status               打印分批入库进度
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  ANATOMY_REUSE_MAP,
  ANATOMY_SPEC_MAP,
  ANATOMY_SPECS,
  BATCH_META,
  STYLE_REFERENCE_ASSETS,
  buildAnatomyPrompt,
} from './anatomy-specs.mjs';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public/exercises/anatomy');

function getPresentKeys() {
  if (!fs.existsSync(OUT_DIR)) return new Set();
  const keys = new Set();
  for (const name of fs.readdirSync(OUT_DIR)) {
    if (!name.endsWith('.webp')) continue;
    const stem = name.slice(0, -5);
    if (ANATOMY_SPEC_MAP[stem] && fs.statSync(path.join(OUT_DIR, name)).size > 1024) {
      keys.add(stem);
    }
  }
  return keys;
}

function printUsage() {
  console.log(`BodyOS 解剖图解 Prompt 查词工具

用法：
  npm run anatomy:prompt -- <key> [--ref]                 输出单个动作完整 Prompt（如 archer-pushup 或 decline-deficit-pushup--L4）
  npm run anatomy:prompt -- --next [5] [--batch 1] [--ref] 输出接下来 N 个待生成动作的 Prompt
  npm run anatomy:prompt -- --status                      查看各批次入库进度

参考图（搭配 --ref 垫图使用）：
  ${STYLE_REFERENCE_ASSETS.join('\n  ')}
`);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    printUsage();
    return;
  }

  const withReference = argv.includes('--ref');
  const presentKeys = getPresentKeys();

  if (argv.includes('--status')) {
    const reuseEntries = Object.values(ANATOMY_REUSE_MAP);
    const coveredReuse = reuseEntries.filter((r) => presentKeys.has(r.targetKey)).length;
    console.log(
      `📊 总进度：${presentKeys.size} / ${ANATOMY_SPECS.length} 张独立图已入库（覆盖 ${presentKeys.size + coveredReuse} / ${ANATOMY_SPECS.length + reuseEntries.length} 动作位）\n`,
    );
    for (const batchNum of [1, 2, 3, 4]) {
      const list = ANATOMY_SPECS.filter((s) => s.batch === batchNum);
      const done = list.filter((s) => presentKeys.has(s.key));
      const todo = list.filter((s) => !presentKeys.has(s.key));
      console.log(`${BATCH_META[batchNum].title}: ${done.length}/${list.length}`);
      if (done.length > 0) {
        console.log(`  ✅ 已入库: ${done.map((s) => s.key).join(', ')}`);
      }
      if (todo.length > 0) {
        console.log(`  ⬜ 待生成 (${todo.length}): ${todo.slice(0, 6).map((s) => s.key).join(', ')}${todo.length > 6 ? ' ...' : ''}`);
      }
    }
    return;
  }

  const nextIdx = argv.indexOf('--next');
  if (nextIdx !== -1) {
    const rawN = argv[nextIdx + 1];
    const count = rawN && /^\d+$/.test(rawN) ? Number.parseInt(rawN, 10) : 5;
    const batchIdx = argv.indexOf('--batch');
    const batchFilter =
      batchIdx !== -1 && argv[batchIdx + 1] && /^[1-4]$/.test(argv[batchIdx + 1])
        ? Number.parseInt(argv[batchIdx + 1], 10)
        : null;

    const pending = ANATOMY_SPECS.filter(
      (s) => !presentKeys.has(s.key) && (batchFilter === null || s.batch === batchFilter),
    ).slice(0, count);

    if (pending.length === 0) {
      console.log('🎉 所选范围内全部图解均已入库！');
      return;
    }

    if (withReference) {
      console.log(`📎 风格参考垫图：${STYLE_REFERENCE_ASSETS.join(' 或 ')}\n`);
    }

    for (const [idx, spec] of pending.entries()) {
      console.log(`════════════════════════════════════════════════════════════`);
      console.log(`[${idx + 1}/${pending.length}] ${spec.zhName}  →  assets/anatomy-inbox/${spec.key}.png`);
      console.log(`════════════════════════════════════════════════════════════`);
      console.log(buildAnatomyPrompt(spec, { withReference }));
      console.log('');
    }
    return;
  }

  // 单个 key 查询
  const key = argv.find((a) => !a.startsWith('--'));
  if (!key) {
    printUsage();
    return;
  }

  if (ANATOMY_REUSE_MAP[key]) {
    const reuse = ANATOMY_REUSE_MAP[key];
    console.log(
      `ℹ️  \`${key}\` 为精确复用动作，无需单独生图；请生成目标图 \`${reuse.targetKey}.webp\`（原因：${reuse.reason}）。`,
    );
    return;
  }

  const spec = ANATOMY_SPEC_MAP[key];
  if (!spec) {
    console.error(`❌ 未找到动作 key: "${key}"。运行 \`npm run anatomy:prompt -- --status\` 查看有效 key。`);
    process.exitCode = 1;
    return;
  }

  const status = presentKeys.has(spec.key) ? '✅ 已入库' : '⬜ 待生成';
  console.log(`# ${spec.zhName} (${spec.key}.webp) · ${status} · Batch ${spec.batch}`);
  if (withReference) {
    console.log(`# 风格参考垫图：${STYLE_REFERENCE_ASSETS.join(' 或 ')}`);
  }
  console.log(`# 保存到：assets/anatomy-inbox/${spec.key}.png 然后运行 npm run anatomy:sync\n`);
  console.log(buildAnatomyPrompt(spec, { withReference }));
}

main();
