# 解剖标杆图收件箱（`assets/anatomy-inbox/`）

将任意工具（Antigravity / Gemini 网页版 / GPT-Image / Imagen）生成的 **16:9 暗黑解剖图解** 放入本目录，运行一条命令即可自动通过 `sharp` 跨平台压缩为 WebP、校验并应用到 BodyOS。

## 1. 命名规范
- 基础动作：`<exerciseId>.png`、`<exerciseId>.jpg` 或 `<exerciseId>.webp`（例如 `archer-pushup.png`、`rehab-sock-calf-raise.png`）
- L4 进阶变式：`<exerciseId>--L4.png`（例如 `decline-deficit-pushup--L4.png`）

> 完整 91 张独立解剖图动作名（覆盖 97/97 个动作位）与可直接复制的英文 Prompt 见 [docs/ANATOMY_PROMPTS.md](../../docs/ANATOMY_PROMPTS.md)，或在终端运行：
> ```bash
> npm run anatomy:prompt -- --next 5 --ref
> ```

## 2. 推荐风格参考垫图
在支持上传参考图的工具中，附带以下任一已定稿标杆图可稳定锁定画风：
- `public/exercises/anatomy/decline-deficit-pushup.webp`
- `public/exercises/anatomy/bulgarian-split-squat.webp`

## 3. 一键应用到项目
```bash
npm run anatomy:sync
```
脚本会自动完成：
1. 使用 `sharp` 跨平台校验分辨率（≥ 640×360）与 16:9 比例；
2. 压缩为 960px 宽轻量 WebP（quality 82）输出到 `public/exercises/anatomy/<key>.webp`，并将原图归档至 `_imported/`；
3. 自动重写 `src/catalog/media.ts`（含 6 项精确动作复用）；
4. 刷新 `docs/ANATOMY_PROMPTS.md` 进度与本地审图画廊 `scripts/anatomy-review.html`。
