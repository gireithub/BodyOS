# BodyOS

> 零后端、完全隐私隔离、离线优先的个人力量训练、伤病康复与身体状态管理 PWA

BodyOS 专为 iPhone / 移动端主屏幕全屏实时陪练（`100dvh`）与桌面端宽屏计划编排设计：所有个人数据默认落盘在本机 IndexedDB（`BodyOSDB_v4`），可选绑定个人 GitHub 私有数据仓实现多端无感 CRDT 自动同步。

---

## 核心能力

- **5 天 × 4 周弹性力量周期 + 四维抗阻引擎（`L1–L4`）**
  - 纯弹性课次队列（不绑定星期，支持跳课/补练与周期结算），覆盖动态热身 → 主训打卡（组间防漂移倒计时、跨阶段休息胶囊、节拍器与离线英语关键语音提示）→ 静态拉伸（4-6 深呼吸 CSS 动画引导）完整闭环。
  - 在固定哑铃重量下，通过容量密度、`3-1-1` / `4-2-1` 慢离心停顿、`1.5 次` 技术与高阶单侧/赤字 L4 变式持续制造渐进超负荷。
- **模块化康复体系 & 5 分钟护腰急救流**
  - 内置「脚踝稳定与耐力康复（3 阶段 + 7 天滑动窗口半自动升阶 + 红灯保护降阶 + 2 分钟忙碌保底版）」与「核心与臀肌护腰强化（周目标弹性联动）」，并支持在计划页自由新增自定义康复模块自动挂载至今日页。
  - 提供随时一键拉起的 5 分钟全程站姿护腰急救流，不覆盖正在进行的主训/康复草稿。
- **97 / 97 全覆盖定制暗黑 WebP 解剖图解 + 双 Tab 真人视频示范**
  - 内置 91 张 16:9 定制暗黑扁平矢量 WebP 解剖分步图（总计仅 ~1.09 MB，960px 宽，由 `sharp` 压缩生成）+ 6 项精确复用，100% 离线缓存覆盖 90 个内置动作与 7 个 L4 变式。
  - 示范弹窗按需懒加载，支持「解剖图解 | 真人视频」双 Tab：默认秒开离线图解，视频 Tab 按需加载精选教学片段或用户自绑链接（YouTube / B站 / 小红书，跨端同步）。
- **全图形化计划编辑 & 双区极简设置**
  - 计划页全面基于统一 `FormKit` 图形化编辑（单节课、热身/拉伸/急救流、康复模块、周期与等级规则、自定义动作库），桌面端自动展开左右双栏，同时保留原生 JSON + Zod 校验兜底。
  - 设置页采用「高频开关与器械常驻 + 高级与数据维护统一折叠抽屉」双区布局，支持本地 JSON 导出与原子合并导入、离线缓存分项清理及 Undo 一键撤销。
- **iOS 独立 PWA 稳定性加固 + GitHub 私有仓多端 CRDT 同步（`SyncShards V4`）**
  - **音频与计时器**：单调 `voiceSeq` 防异步语音竞态、`AudioContext.statechange` 与手势自动恢复、`audioSession.type = 'ambient'` 与 Apple Music 自然混音、共享 250ms 组休订阅器消除多显示不同步、统一纯状态机（`metronomeEngine` + `stepTimerEngine`）。
  - **存储与同步**：按 `state.json`、`plans.json`、`logs/YYYY-MM.json` 分片存储，配合 HLC-lite 与状态型 LWW-Map 自动合并；`fetchJson` 超时中止防互斥锁死锁、HTTP 403 限流区分、`forcePullAll` 内存预校验后单事务原子替换、`StorageErrorBanner` 全局落盘异常提示；训练中挂起后台同步与静默 PWA 更新，离场自动补发；PWA 更新兜底清理保留离线解剖图缓存。

---

## 隐私与安全边界

- **公开仓零个人数据**：本代码仓、文档与构建产物 `dist/` 不包含任何个人体征、训练日志或 Token；CI 与本地均通过 `npm run check:privacy` 强校验。
- **最小权限凭据**：GitHub Fine-grained PAT 仅授权单一私有数据仓的 `Contents: Read & Write`，仅保存在本机独立持久层与 IndexedDB，永不同步、永不导出；支持从旧版 `BodyOSDB_v3` 自动只读继承与设置页单行配置串跨设备粘贴导入。
- **本地应急备份隔离**：`.gitignore` 与 `start.sh` 均自动拦截 `bodyos-emergency*.json`，防止本地导出文件误提交至公开仓库。

---

## 技术栈

- **前端**：React 19 · TypeScript 5.8 · Vite 6 · Tailwind CSS 4（`@tailwindcss/vite`）· Lucide Icons
- **状态与存储**：Zustand 5（4 切片架构 + 精确原子 selector + 分级草稿防抖）· Dexie 4（IndexedDB 单事务原子写入）· Zod 3（按需动态加载 V4 Schema 校验）
- **PWA、媒体与测试**：`vite-plugin-pwa 1.0`（Workbox 零重复预缓存 + `version.json` 远端版本检测）· `sharp`（跨平台 WebP 解剖图入库管线）· Vitest 3 · React Testing Library · `fake-indexeddb`

---

## 本地开发与常用命令

```bash
# 安装依赖
npm ci

# 启动本地开发服务器
npm run dev

# 运行全部单元测试与组件测试（31 个测试文件 / 181 项测试）
npm test

# TypeScript 类型检查 + 生产构建（含 PWA 与 dist/version.json）
npm run build

# 公开产物隐私扫描
npm run check:privacy

# 预览生产构建
npm run preview
```

仓库根目录同时提供交互式辅助脚本 `./start.sh`（支持本地启动、校验构建、自动升版与一键同步推送）。

### 本地开发 `.env.local` 自动预填（可选）

为避免本地频繁重置数据库时反复输入同步配置，可在仓库根目录创建 `.env.local`（已被 `.gitignore` 与 `start.sh` 严格拦截，绝不提交到 GitHub）：

```dotenv
BODYOS_DEV_GITHUB_OWNER=your-github-username
BODYOS_DEV_GITHUB_REPO=bodyos-data
BODYOS_DEV_GITHUB_BRANCH=main
BODYOS_DEV_GITHUB_TOKEN=github_pat_xxx
```

- 仅在 `vite dev`（`command === 'serve'`）且本机尚无已保存配置（也未显式解绑）时自动兜底预填并启用；
- `vite build` 生产构建阶段完全不读取上述变量，确保线上静态产物 `dist/` 零泄露。

---

## 自动版本号与部署

- **语义化版本管理**：通过 `scripts/bump-version.mjs` 同步维护 `package.json` 与 `package-lock.json`：
  ```bash
  # 启用本地 pre-commit 钩子（每次提交自动递增 patch 版本，跳过请加 SKIP_AUTO_BUMP=1）
  git config core.hooksPath .githooks

  # 手动递增或指定版本
  npm run version:bump -- patch   # 或 minor / major / set 1.2.0
  ```
- **GitHub Pages 自动部署**：推送至 `main` 分支后，[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) 自动执行 `npm test` → `npm run build`（自动注入 `VITE_BASE`）→ `npm run check:privacy` → 发布至 GitHub Pages。

---

## 相关文档

- [docs/DESIGN.md](docs/DESIGN.md) — 完整系统架构、周期与抗阻引擎、康复协议、SyncShards V4 数据模型与设计决策记录
- [docs/ANATOMY_PROMPTS.md](docs/ANATOMY_PROMPTS.md) — 91 张独立暗黑 WebP 解剖图解标准 Prompt 手册与覆盖进度（由 `npm run anatomy:sync` 自动生成）
- [assets/anatomy-inbox/README.md](assets/anatomy-inbox/README.md) — 外部生图入库、WebP 压缩校验与自动同步流程
