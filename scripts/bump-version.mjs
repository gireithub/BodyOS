#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pkgPath = path.join(root, 'package.json');
const lockPath = path.join(root, 'package-lock.json');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function parseSemver(version) {
  const clean = String(version || '0.0.0').trim().replace(/^v/i, '').replace(/[-+].*$/, '');
  const parts = clean.split('.').map((n) => Number.parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 3);
}

const args = process.argv.slice(2);
const mode = args[0] ?? 'patch';

const pkg = readJson(pkgPath);
const [major, minor, patch] = parseSemver(pkg.version);

let nextVersion;
if (mode === 'set') {
  const target = (args[1] ?? '').trim().replace(/^v/i, '');
  if (!/^\d+\.\d+\.\d+$/.test(target)) {
    console.error(`❌ 无效的目标版本号: "${args[1] ?? ''}"（格式应为 x.y.z）`);
    process.exit(1);
  }
  nextVersion = target;
} else if (mode === 'major') {
  nextVersion = `${major + 1}.0.0`;
} else if (mode === 'minor') {
  nextVersion = `${major}.${minor + 1}.0`;
} else if (mode === 'patch') {
  nextVersion = `${major}.${minor}.${patch + 1}`;
} else {
  console.error(`❌ 未知递增模式: "${mode}"（可选: patch | minor | major | set <x.y.z>）`);
  process.exit(1);
}

pkg.version = nextVersion;
writeJson(pkgPath, pkg);

if (fs.existsSync(lockPath)) {
  const lock = readJson(lockPath);
  lock.version = nextVersion;
  if (lock.packages && lock.packages['']) {
    lock.packages[''].version = nextVersion;
  }
  writeJson(lockPath, lock);
}

process.stdout.write(`${nextVersion}\n`);
