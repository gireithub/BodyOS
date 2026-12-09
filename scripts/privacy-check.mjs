import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['src', 'dist'];
const TEXT_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.html', '.css', '.webmanifest']);

const FORBIDDEN_PATTERNS = [
  { label: 'GitHub PAT (ghp_)', regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { label: 'GitHub Fine-grained PAT', regex: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { label: 'Hardcoded personal heightCm', regex: /heightCm\s*:\s*178\b/ },
  { label: 'Hardcoded personal bodyWeightKg', regex: /bodyWeightKg\s*:\s*74\b/ },
];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      walk(full, out);
    } else if (TEXT_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

const findings = [];
for (const root of ROOTS) {
  for (const file of walk(root)) {
    const content = fs.readFileSync(file, 'utf8');
    for (const { label, regex } of FORBIDDEN_PATTERNS) {
      if (regex.test(content)) {
        findings.push(`${file}: 命中禁止规则 [${label}]`);
      }
    }
  }
}

if (findings.length > 0) {
  console.error('❌ 隐私扫描未通过:');
  for (const f of findings) console.error('  -', f);
  process.exit(1);
}

console.log('✅ 隐私扫描通过：src/ 与 dist/ 未发现个人体征硬编码或 Token。');
