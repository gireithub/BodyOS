# BodyOS 暗黑解剖分步图解 · 标准 Prompt 手册

> 本文件由 `npm run anatomy:sync` 根据 [anatomy-specs.mjs](../scripts/anatomy-specs.mjs) 自动生成。

当前进度：**91 / 91** 张独立图已入库（覆盖 **97 / 97** 个动作位，含 6 项精确动作复用）。

## 一、Antigravity 一键续跑指令（直接复制发送）

只用 Antigravity 生图时，无需手动复制下方 Prompt 或挪文件；配额恢复后直接复制下面任意一条发送即可：

**1. 按顺序自动续跑（推荐，每批 3–5 张最稳）：**
```text
按 scripts/anatomy-specs.mjs 规范，继续串行生成下 4 张未入库的解剖图解（参考 public/exercises/anatomy/decline-deficit-pushup.webp 风格），逐张目视检查无文字且姿势准确后放入 assets/anatomy-inbox/，运行 npm run anatomy:sync 和 npm test，并出审图文档给我验收。
```

**2. 指定先做某个模块（如 Batch 2 脚踝康复 / Batch 3 热身 / Batch 4 拉伸）：**
```text
按 scripts/anatomy-specs.mjs 先串行生成 Batch 2（脚踝康复）的下 4 张图，验收后自动 anatomy:sync 入库并给我审图。
```

**3. 单独生成或重画某几张：**
```text
按 scripts/anatomy-specs.mjs 生成 rehab-sock-calf-raise 和 wu-open-book，验收后 anatomy:sync 入库。
```
> 如某张已入库图不满意，可直接发：`重画 <动作ID>，把 XXX 改一下，验收后重新 anatomy:sync 入库。`

## 二、通用三步生成与应用工作流（兼容外部生图工具）

1. **挑动作 Prompt**：从下方清单复制对应动作的英文 Prompt，或在终端运行：
   - 查单个动作：`npm run anatomy:prompt -- archer-pushup --ref`
   - 查下 5 个待生成：`npm run anatomy:prompt -- --next 5 --ref`
   - 查看进度：`npm run anatomy:prompt -- --status`
2. **生成 16:9 标杆图**（任意工具通用：Antigravity / Gemini 网页版 / GPT-Image / Imagen）：
   - **强烈建议垫图锁定画风**：上传 `public/exercises/anatomy/decline-deficit-pushup.webp` 或 `public/exercises/anatomy/bulgarian-split-squat.webp` 作为风格参考图，并在 Prompt 顶部保留「Style Reference Lock」段落。
   - 若目标工具不支持传参考图，直接复制下方纯文本 Prompt 即可。
3. **一键压缩校验并应用到项目**：
   - 将生成图按目标文件名命名（如 `archer-pushup.png`、`decline-deficit-pushup--L4.png`），放入 `assets/anatomy-inbox/`；
   - 运行 `npm run anatomy:sync` → 使用 `sharp` 自动校验 16:9、压成 960px 轻量 WebP（~25–40KB）放入 `public/exercises/anatomy/`、自动更新 `src/catalog/media.ts`、刷新本手册状态并生成本地审图页 `scripts/anatomy-review.html`。

## 三、Master Style 风格锚定规范

**附带参考图时前置段（`--ref`）：**
```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).
```

**核心视觉铁律：**
```text
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.
```

## 四、分批入库进度

| 批次 | 已入库 / 总独立图 | 说明 |
| :--- | :---: | :--- |
| Batch 1 · 主训力量与 L4 变式 | **28 / 28** | 28 双格 · 0 单格特写 |
| Batch 2 · 脚踝康复、护腰核心与开车急救 | **29 / 29** | 19 双格 · 10 单格特写 |
| Batch 3 · 动态热身 | **19 / 19** | 18 双格 · 1 单格特写 |
| Batch 4 · 静态拉伸 | **15 / 15** | 0 双格 · 15 单格特写 |

---

## Batch 1 · 主训力量与 L4 变式

### ✅ 已入库 `decline-deficit-pushup.webp` · 下斜深度俯卧撑

- **动作 ID**：`decline-deficit-pushup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/decline-deficit-pushup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Decline Deficit Push-Up on 10cm Push-Up Bars" (下斜深度俯卧撑).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a simple low flat bench/chair (~40cm high) under the feet behind, and a pair of 10cm high push-up parallettes/handles on the flat floor.
- Primary muscles (#a3e635 electric lime green): upper pectorals (clavicular chest) and anterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps and braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 起始平板): Athlete in a straight rigid decline plank — toes/feet elevated on the low bench behind, hands gripping the 10cm push-up bars on the floor, arms fully extended straight, body forming a straight diagonal line from ankles to shoulders with braced core.
  - RIGHT PANEL (Pose 2 · 沉胸底部): Elbows bent tucked ~45 degrees, chest lowered deeply BELOW the level of the hands between the 10cm push-up bars for a deep upper-chest stretch, spine and hips staying completely straight with zero sagging.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow beside the chest showing the lowering depth.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `archer-pushup.webp` · 弓箭手俯卧撑

- **动作 ID**：`archer-pushup` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/archer-pushup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Archer Push-Up" (弓箭手俯卧撑).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front-elevated 3/4 view.
- Equipment & environment: flat floor line only, no bench.
- Primary muscles (#a3e635 electric lime green): working right-side pectoralis major and right anterior deltoid.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right triceps and anti-rotation abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 宽距支撑): Athlete in a wide-grip high plank push-up position on the flat floor, hands placed wide beyond shoulder width with fingers turned slightly outward, arms extended, body straight and rigid.
  - RIGHT PANEL (Pose 2 · 单侧平移下放): Body shifted laterally over the working right arm (elbow bent ~45 degrees, chest lowered close to the right hand) while the assisting left arm extends completely straight out to the side with palm/fingertips lightly anchored for balance.
- Motion / tension arrow: Add a crisp electric lime green dashed diagonal arrow guiding the chest laterally down toward the working right hand.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `kneeling-db-ohp.webp` · 跪姿严格哑铃推举

- **动作 ID**：`kneeling-db-ohp` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/kneeling-db-ohp.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Tall Kneeling Dumbbell Overhead Press" (跪姿严格哑铃推举).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: thin minimalist knee pad on the floor and a pair of simple hex dumbbells.
- Primary muscles (#a3e635 electric lime green): anterior and lateral deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps and braced abdominal core/glutes.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 耳侧预备): Athlete in a tall kneeling stance (both knees on the floor pad, hips fully extended upright, glutes squeezed, ribs stacked down), holding a dumbbell in each hand at ear height with elbows angled slightly forward (~30 degrees scapular plane).
  - RIGHT PANEL (Pose 2 · 垂直推顶): Both dumbbells pressed straight overhead to full arm lockout directly above the shoulders, torso remaining tall and completely neutral with zero lower-back arching.
- Motion / tension arrow: Add a pair of crisp electric lime green dashed upward vertical arrows beside the dumbbells.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-lateral-raise.webp` · 哑铃侧平举

- **动作 ID**：`db-lateral-raise` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/db-lateral-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Dumbbell Lateral Raise" (哑铃侧平举).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view.
- Equipment & environment: a pair of simple hex dumbbells, standing on flat floor.
- Primary muscles (#a3e635 electric lime green): lateral (middle) deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): supraspinatus/rotator cuff stabilizers and core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 微倾下垂): Athlete standing tall with a subtle 10-degree forward torso lean, holding dumbbells resting lightly at the outer thighs, elbows slightly soft and shoulders depressed away from ears.
  - RIGHT PANEL (Pose 2 · 肘导平举): Arms raised out to the sides (~30 degrees forward in the scapular plane) led by the elbows until dumbbells reach shoulder height, wrists neutral and upper traps relaxed without shrugging.
- Motion / tension arrow: Add symmetric electric lime green dashed curved upward arc arrows tracing both elbows rising to shoulder height.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `overhead-db-triceps.webp` · 过头哑铃臂屈伸

- **动作 ID**：`overhead-db-triceps` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/overhead-db-triceps.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Overhead Single-Dumbbell Triceps Extension" (过头哑铃臂屈伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: a single hex dumbbell gripped vertically by the top plate with both hands.
- Primary muscles (#a3e635 electric lime green): triceps brachii (especially long head).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 过头锁肘): Athlete standing upright with braced core and ribs down, holding one dumbbell straight overhead with both hands cupped under the top plate, upper arms vertical close to the ears.
  - RIGHT PANEL (Pose 2 · 颈后深屈): Upper arms stay locked vertical close to the head while elbows flex deeply, lowering the dumbbell behind the neck/upper back for a full triceps long-head stretch without flaring elbows or arching the lower back.
- Motion / tension arrow: Add a crisp electric lime green dashed curved arc arrow behind the head showing the forearm lowering and extending path.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `weighted-pullup.webp` · 负重正手引体向上

- **动作 ID**：`weighted-pullup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/weighted-pullup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Weighted Overhand Pull-Up" (负重正手引体向上).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: an overhead horizontal pull-up bar and a single dumbbell securely held/clamped between the ankles/feet (or light dip belt weight).
- Primary muscles (#a3e635 electric lime green): latissimus dorsi, teres major, and lower/middle trapezius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): biceps/brachialis and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 负重悬垂): Athlete hanging from the pull-up bar with a shoulder-width pronated (overhand) grip, shoulders actively depressed (scapulae engaged), legs straight/slightly crossed holding a compact weight between the ankles.
  - RIGHT PANEL (Pose 2 · 拉过下巴): Body pulled cleanly upward with chest lifted toward the bar and chin clearly above the bar, elbows driven down and slightly forward toward the ribs, weight held steady without swinging.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beside the torso showing the pull.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `one-arm-supported-row.webp` · 单臂哑铃支撑划船

- **动作 ID**：`one-arm-supported-row` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/one-arm-supported-row.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Arm Supported Dumbbell Row" (单臂哑铃支撑划船).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view facing the working right side.
- Equipment & environment: a sturdy low chair/bench surface for the non-working hand support and a single hex dumbbell in the working right hand.
- Primary muscles (#a3e635 electric lime green): working right latissimus dorsi, right rhomboids, and right middle/lower trapezius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right rear deltoid, right biceps, and anti-rotation core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 支撑下放): Athlete in a staggered hinged stance with flat neutral back nearly parallel to the floor, non-working left hand braced firmly on the chair/bench surface, working right arm hanging straight down holding a dumbbell with slight scapular protraction.
  - RIGHT PANEL (Pose 2 · 贴髋拉起): Working right elbow driven back in a sweeping arc toward the right hip pocket (not straight up to the shoulder), dumbbell tucked close to the hip while torso stays square and anti-rotated.
- Motion / tension arrow: Add a crisp electric lime green dashed curved arrow tracing the dumbbell sweeping back toward the right hip.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `chinup.webp` · 反手窄距引体

- **动作 ID**：`chinup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/chinup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Narrow-Grip Supinated Chin-Up" (反手窄距引体).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: an overhead horizontal pull-up bar.
- Primary muscles (#a3e635 electric lime green): lower latissimus dorsi and biceps brachii.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): forearm flexors and abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 反手悬垂): Athlete hanging from the overhead bar with a narrow (shoulder-width or slightly narrower) supinated (underhand, palms facing the athlete / away from the camera) grip — from this front view, the BACKS of both hands (dorsum) face forward toward the camera, hands positioned on the front side of the bar with fingers curling up and over the top of the bar away from the camera and thumbs on the outer lateral edges (NOT palms facing camera, NOT overhand). Arms straight and nearly parallel vertically with depressed scapulae, core lightly hollow.
  - RIGHT PANEL (Pose 2 · 拉至顶峰): Overhead bar stays at the EXACT same vertical height as the left panel while the athlete pulls their body cleanly upward (feet noticeably higher than Pose 1) with the exact same narrow supinated grip (backs of hands facing camera, palms facing athlete), chin clearly above the bar and upper chest approaching the bar, elbows tucked tightly in front of the ribs.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beside the chest.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bent-over-rear-delt-fly.webp` · 俯身哑铃反向飞鸟

- **动作 ID**：`bent-over-rear-delt-fly` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/bent-over-rear-delt-fly.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Bent-Over Dumbbell Rear Delt Fly" (俯身哑铃反向飞鸟).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: a pair of simple hex dumbbells, standing on flat floor (NO bench).
- Primary muscles (#a3e635 electric lime green): posterior (rear) deltoids and rhomboids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): middle trapezius and spinal/hip hinge stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 俯身垂铃): Athlete standing with knees softly bent, hinged at the hips ~70 degrees with a flat neutral spine, holding two dumbbells hanging straight beneath the chest with palms facing each other and slight elbow bend.
  - RIGHT PANEL (Pose 2 · 后展平举): Both arms swept wide out to the sides in a slight arc until upper arms align with the torso, focusing on squeezing the rear delts without shrugging upper traps or bobbing the torso.
- Motion / tension arrow: Add electric lime green dashed curved outward-upward arrows tracing both arms sweeping wide.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-hammer-curl.webp` · 哑铃锤式弯举

- **动作 ID**：`db-hammer-curl` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/db-hammer-curl.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Dumbbell Hammer Curl" (哑铃锤式弯举).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: a pair of simple hex dumbbells, standing on flat floor.
- Primary muscles (#a3e635 electric lime green): brachialis, brachioradialis (outer forearm), and biceps brachii.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): forearm stabilizers and upright core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 对握垂臂): Athlete standing upright with elbows pinned neatly at the sides of the ribcage, holding dumbbells with a neutral hammer grip (thumbs pointing forward, palms facing inward).
  - RIGHT PANEL (Pose 2 · 弯举顶峰): Forearms curled upward toward the front shoulders while keeping wrists neutral and upper arms completely vertical and stationary against the ribs, zero torso swing.
- Motion / tension arrow: Add a crisp electric lime green dashed curved upward arc arrow tracing the forearm curl.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bulgarian-split-squat.webp` · 保加利亚分腿蹲

- **动作 ID**：`bulgarian-split-squat` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/bulgarian-split-squat.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Dumbbell Bulgarian Split Squat" (保加利亚分腿蹲).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view.
- Equipment & environment: a pair of simple hex dumbbells held at sides and a low flat bench/chair behind for the rear foot.
- Primary muscles (#a3e635 electric lime green): front working leg quadriceps and front gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced core and front ankle/hip stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 分腿起始): Athlete standing upright in a split stance, holding a dumbbell in each hand at sides, rear foot instep resting on top of the low bench behind, front foot planted firmly flat on the floor ahead.
  - RIGHT PANEL (Pose 2 · 下蹲底部): Athlete lowered into a deep Bulgarian split squat — rear knee lowered close to the floor, front thigh parallel to the floor, slight athletic forward torso lean with neutral flat back, front knee aligned over mid-foot.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow beside the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `b-stance-rdl.webp` · 错步哑铃硬拉

- **动作 ID**：`b-stance-rdl` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/b-stance-rdl.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "B-Stance Dumbbell Romanian Deadlift" (错步哑铃硬拉).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view facing the front working leg.
- Equipment & environment: a pair of simple hex dumbbells, flat floor.
- Primary muscles (#a3e635 electric lime green): front working leg hamstrings and front gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): erector spinae and braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 错步站姿): Athlete standing upright in a staggered B-stance: front working foot planted flat bearing ~85% weight, back foot placed one foot-length behind with ONLY the toes lightly touching the floor as a kickstand, dumbbells held against front thighs.
  - RIGHT PANEL (Pose 2 · 髋铰链底): Hips pushed straight backward into a deep hip hinge with flat neutral back, front knee softly bent (~15 degrees), dumbbells sliding close down along the front shin to mid-shin level while back toes stay lightly grounded.
- Motion / tension arrow: Add a crisp electric lime green dashed backward horizontal arrow at the hip showing the hip hinge.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `heel-elevated-db-squat.webp` · 垫高脚跟哑铃深蹲

- **动作 ID**：`heel-elevated-db-squat` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/heel-elevated-db-squat.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Heel-Elevated Dumbbell Squat" (垫高脚跟哑铃深蹲).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view.
- Equipment & environment: a low 3-4cm wedge/thick book/weight plate under both heels and a pair of hex dumbbells held at sides.
- Primary muscles (#a3e635 electric lime green): quadriceps (full front thighs) and gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 垫跟站姿): Athlete standing tall with both heels elevated on a clean low 3-4cm wedge/block (forefeet flat on floor), holding a dumbbell in each hand at sides, chest upright.
  - RIGHT PANEL (Pose 2 · 直躯深蹲): Deep knee-dominant squat with knees tracking forward over toes, thighs well below parallel, torso remaining notably upright and neutral, dumbbells hanging cleanly beside the shins.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow beside the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bird-dog.webp` · 四足跪立触碰

- **动作 ID**：`bird-dog` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/bird-dog.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bird Dog Core Stability Exercise" (四足跪立触碰).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on a minimalist dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): deep lumbar multifidus/core stabilizers and extended left gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): extended right shoulder/upper back and supporting hip.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 四足中立): Athlete on hands and knees in a crisp tabletop quadruped position (hands directly under shoulders, knees under hips, spine completely flat and neutral).
  - RIGHT PANEL (Pose 2 · 对侧伸展): Right arm extended straight forward and opposite left leg extended straight back with heel pushed away, forming a flat horizontal line with zero lumbar arching or pelvis twisting.
- Motion / tension arrow: Add two crisp electric lime green dashed outward horizontal arrows extending from the reaching hand and rear heel.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `dead-bug-cross-crunch.webp` · 对侧卷腹（护腰控制版）

- **动作 ID**：`dead-bug-cross-crunch` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/dead-bug-cross-crunch.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Controlled Cross-Body Core Crunch" (对侧卷腹（护腰控制版）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated 3/4 side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): rectus abdominis and working right-to-left obliques.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): deep transverse abdominis lumbar stabilizer.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 贴腰预备): Athlete lying supine on the mat with lower back pressed flat against the floor, knees bent at 90 degrees (feet lightly grounded or tabletop), fingertips lightly behind the ears without pulling the neck.
  - RIGHT PANEL (Pose 2 · 对侧卷起): Upper shoulder blades curled off the mat with controlled thoracic rotation bringing the right shoulder/ribcage toward the opposite lifted left knee while the lower back stays firmly pressed flat to the floor.
- Motion / tension arrow: Add a crisp electric lime green dashed curved diagonal arrow guiding the right ribcage toward the left knee.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bar-deficit-pushup.webp` · 支架深度俯卧撑

- **动作 ID**：`bar-deficit-pushup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/bar-deficit-pushup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Flat Deficit Push-Up on 10cm Push-Up Bars" (支架深度俯卧撑).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a pair of 10cm high push-up parallettes/handles on the flat floor (feet flat on floor, NO bench).
- Primary muscles (#a3e635 electric lime green): pectoralis major and anterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps and braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 支架支撑): Athlete in a crisp horizontal high plank with toes on the flat floor and hands gripping the 10cm push-up bars, arms straight and protracting slightly at the top, straight rigid body line.
  - RIGHT PANEL (Pose 2 · 沉胸底部): Elbows tucked ~45 degrees as the chest lowers deeply BELOW the level of the hands between the 10cm bars for a full pectoral stretch, hips and lower back strictly neutral.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow at the chest.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `floor-db-fly.webp` · 地板哑铃飞鸟

- **动作 ID**：`floor-db-fly` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/floor-db-fly.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Floor Dumbbell Chest Fly" (地板哑铃飞鸟).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated symmetric 3/4 overhead-front view so both left and right arms are completely symmetrical and unobstructed.
- Equipment & environment: minimalist dark yoga mat on FLAT FLOOR (STRICTLY NO BENCH) and a pair of hex dumbbells.
- Primary muscles (#a3e635 electric lime green): mid and inner pectoralis major.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): anterior deltoids and biceps stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 仰卧合拢): Athlete lying flat on their back on the floor mat with knees bent and feet flat, holding two dumbbells pressed straight above the chest with palms facing each other and slight elbow bend.
  - RIGHT PANEL (Pose 2 · 展臂触地): BOTH left and right arms opened wide and symmetrically out to the sides in a hugging arc until the backs of BOTH upper arms/elbows gently touch the flat floor at the same height, wrists stacked above elbows.
- Motion / tension arrow: Add symmetric electric lime green dashed wide curved arc arrows tracing both arms opening to the floor.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `pullup-bw.webp` · 正手引体向上

- **动作 ID**：`pullup-bw` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/pullup-bw.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Strict Bodyweight Overhand Pull-Up" (正手引体向上).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: an overhead horizontal pull-up bar, bodyweight only (no added weight).
- Primary muscles (#a3e635 electric lime green): latissimus dorsi, middle/lower trapezius, and teres major.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): biceps/forearms and braced hollow core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 沉肩悬垂): Athlete hanging cleanly from the pull-up bar with a shoulder-width pronated (overhand) grip, shoulders depressed away from ears, legs straight and together in a slight hollow body.
  - RIGHT PANEL (Pose 2 · 拉过下巴): Body pulled strictly upward until chin clears the bar and upper chest approaches the bar, elbows driven down toward the sides without kipping.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beside the torso.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-reverse-lunge.webp` · 哑铃后撤箭步蹲

- **动作 ID**：`db-reverse-lunge` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/db-reverse-lunge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Dumbbell Reverse Lunge" (哑铃后撤箭步蹲).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a pair of simple hex dumbbells held at sides, flat floor.
- Primary muscles (#a3e635 electric lime green): front working leg gluteus maximus, quadriceps, and hamstrings (keep both calves strictly matte dark graphite with zero lime green).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced core and front ankle/hip stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 直立预备): Athlete standing tall with feet hip-width apart on the flat floor, holding a dumbbell in each hand at sides.
  - RIGHT PANEL (Pose 2 · 后撤下蹲): Rear leg stepped cleanly backward into a deep lunge with rear knee hovering just above the floor, front shin nearly vertical, front thigh parallel to the floor, slight forward torso lean.
- Motion / tension arrow: Add a crisp electric lime green dashed curved arrow showing the rear foot stepping back and hips lowering.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-single-leg-glute-bridge.webp` · 哑铃单腿臀桥

- **动作 ID**：`db-single-leg-glute-bridge` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/db-single-leg-glute-bridge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Dumbbell Single-Leg Glute Bridge" (哑铃单腿臀桥).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat and a single hex dumbbell resting across the hip crease held steady by both hands.
- Primary muscles (#a3e635 electric lime green): working right gluteus maximus and right hamstrings.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core stabilizing the pelvis.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 单脚踩地): Athlete lying supine on the floor mat with working right foot planted flat close to the glutes, non-working left knee pulled/held up at 90 degrees off the floor, single dumbbell resting on the right hip crease stabilized by hands.
  - RIGHT PANEL (Pose 2 · 顶髋夹臀): Hips driven upward by squeezing the working right glute until shoulders, hips, and right knee form a straight diagonal line (ribs tucked, zero lumbar hyperextension), left leg held suspended.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow at the right hip.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-bicep-curl.webp` · 哑铃弯举

- **动作 ID**：`db-bicep-curl` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/db-bicep-curl.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Strict Standing Dumbbell Bicep Curl" (哑铃弯举).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: a pair of simple hex dumbbells, standing on flat floor.
- Primary muscles (#a3e635 electric lime green): biceps brachii.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): forearm flexors and upright core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 掌心向前): Athlete standing upright with elbows pinned neatly to the sides of the torso, holding dumbbells down at the thighs with a supinated grip (palms facing forward).
  - RIGHT PANEL (Pose 2 · 顶峰收缩): Forearms curled upward to full elbow flexion with palms facing the shoulders, upper arms staying strictly vertical at the sides with zero lower-back lean.
- Motion / tension arrow: Add a crisp electric lime green dashed curved upward arc arrow tracing the forearm curl.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `floor-db-skullcrusher.webp` · 地板仰卧哑铃臂屈伸

- **动作 ID**：`floor-db-skullcrusher` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/floor-db-skullcrusher.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Floor Lying Dumbbell Skullcrusher" (地板仰卧哑铃臂屈伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on FLAT FLOOR (STRICTLY NO BENCH) and a pair of hex dumbbells.
- Primary muscles (#a3e635 electric lime green): triceps brachii (all three heads).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): shoulder stabilizers and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 仰卧锁臂): Athlete lying flat on their back on the floor mat with knees bent and feet flat, holding dumbbells straight up above the shoulders with a neutral grip (palms facing each other) and upper arms angled slightly back (~15 degrees).
  - RIGHT PANEL (Pose 2 · 屈肘触地): Upper arms remain locked stationary while elbows bend cleanly, lowering the dumbbells beside the ears until the rear heads of the dumbbells lightly tap the flat floor beside the head.
- Motion / tension arrow: Add a crisp electric lime green dashed curved arc arrow tracing the dumbbells lowering beside the head.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `decline-deficit-pushup--L4.webp` · 伪俄挺下斜深度俯卧撑（L4）

- **动作 ID**：`decline-deficit-pushup`（L4 进阶变式） ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/decline-deficit-pushup--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Pseudo Planche Decline Deficit Push-Up (L4)" (伪俄挺下斜深度俯卧撑（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a low flat bench (~40cm) under the feet behind and 10cm push-up parallettes positioned farther back near the lower ribs/waist.
- Primary muscles (#a3e635 electric lime green): upper pectoralis major and anterior deltoids (heavy lean load).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps, biceps tendon stabilizers, and tight hollow core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 前倾伪俄挺): Athlete in a decline plank with feet elevated on the low bench and hands gripping the 10cm push-up bars set noticeably farther back toward the waist, shoulders leaned dramatically forward PAST the hands (pseudo planche lean), protracting scapulae.
  - RIGHT PANEL (Pose 2 · 深度下放): Maintaining the strong forward shoulder lean past the hands, elbows tuck tight against the ribs as the chest sinks deeply below the 10cm bar plane while keeping a straight hollow-body plank.
- Motion / tension arrow: Add a crisp electric lime green dashed forward-and-down diagonal arrow at the shoulders.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `kneeling-db-ohp--L4.webp` · 单臂严格跪姿推举（L4）

- **动作 ID**：`kneeling-db-ohp`（L4 进阶变式） ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/kneeling-db-ohp--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Arm Tall Kneeling Dumbbell Overhead Press (L4)" (单臂严格跪姿推举（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view.
- Equipment & environment: thin knee pad on flat floor and a SINGLE hex dumbbell in the working right hand (left hand empty clenched/braced out for tension).
- Primary muscles (#a3e635 electric lime green): working right anterior/lateral deltoid and right triceps.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): opposite left obliques (anti-lateral-flexion core) and glutes.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 单臂耳侧): Athlete in a tall kneeling stance (both knees on pad, glutes squeezed, spine strictly vertical), holding ONE dumbbell in the right hand at ear height while the empty left arm braces slightly out to the side.
  - RIGHT PANEL (Pose 2 · 抗侧屈顶推): Right arm pressed straight overhead to full vertical lockout while the torso remains 100% upright with ZERO side-bending away from the weight.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beside the right dumbbell.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bulgarian-split-squat--L4.webp` · 赤字保加利亚分腿蹲（L4）

- **动作 ID**：`bulgarian-split-squat`（L4 进阶变式） ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/bulgarian-split-squat--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Front-Foot-Elevated Deficit Bulgarian Split Squat (L4)" (赤字保加利亚分腿蹲（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view.
- Equipment & environment: a low flat bench behind for the rear foot, a sturdy 6-8cm elevated block/stacked book under the FRONT working foot, and a pair of hex dumbbells.
- Primary muscles (#a3e635 electric lime green): front working leg quadriceps and deep-stretched front gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced core and front foot/ankle arch stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 前脚垫高): Athlete standing upright in a Bulgarian split stance holding dumbbells at sides, rear foot instep on the low bench behind, and FRONT working foot planted squarely on top of the 6-8cm elevated deficit block.
  - RIGHT PANEL (Pose 2 · 赤字深蹲): Deep deficit split squat with rear knee descending LOWER than the front foot block level (near the floor) for extra hip and knee range of motion, front knee tracking cleanly over toes.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow emphasizing the extra deficit depth.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `b-stance-rdl--L4.webp` · 悬空单腿哑铃硬拉（L4）

- **动作 ID**：`b-stance-rdl`（L4 进阶变式） ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/b-stance-rdl--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Unsupported Single-Leg Dumbbell RDL (L4)" (悬空单腿哑铃硬拉（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a pair of simple hex dumbbells, flat floor.
- Primary muscles (#a3e635 electric lime green): standing right leg hamstrings and right gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right ankle/foot balance stabilizers and anti-rotation core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 单腿站稳): Athlete standing balanced on the front working right leg with left foot lightly lifted off the floor, holding a dumbbell in each hand at the front thighs.
  - RIGHT PANEL (Pose 2 · 悬空 T 字): Hinged cleanly at the right hip into a horizontal T-shape: torso parallel to the floor, non-working left leg extended straight back in line with the flat torso (completely airborne off the floor), hips square, dumbbells hanging vertically beneath shoulders.
- Motion / tension arrow: Add a crisp electric lime green dashed curved seesaw arrow showing the torso hinging forward as the rear leg rises.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `bar-deficit-pushup--L4.webp` · 伪俄挺支架深度俯卧撑（L4）

- **动作 ID**：`bar-deficit-pushup`（L4 进阶变式） ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/bar-deficit-pushup--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Flat Pseudo Planche Deficit Push-Up on Bars (L4)" (伪俄挺支架深度俯卧撑（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a pair of 10cm push-up parallettes positioned farther back near the lower ribs/waist on flat floor (feet on flat floor, NO bench).
- Primary muscles (#a3e635 electric lime green): pectoralis major and heavily loaded anterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps and hollow-body core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 重心前移): Athlete in a flat floor plank gripping the 10cm push-up bars set back toward the waist, shoulders leaned dramatically forward PAST the hands (pseudo planche lean), toes pointed/pressed on floor, hollow body tight.
  - RIGHT PANEL (Pose 2 · 伪俄挺沉底): Maintaining the deep forward shoulder lean past the bars, elbows stay tight to the ribcage as the chest drops below the bar plane.
- Motion / tension arrow: Add a crisp electric lime green dashed forward-and-down diagonal arrow at the shoulders.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `db-reverse-lunge--L4.webp` · 前脚垫高赤字后撤箭步蹲（L4）

- **动作 ID**：`db-reverse-lunge`（L4 进阶变式） ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/db-reverse-lunge--L4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Front-Foot-Elevated Deficit Dumbbell Reverse Lunge (L4)" (前脚垫高赤字后撤箭步蹲（L4）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a sturdy 6-8cm elevated block/plate under the FRONT working foot and a pair of hex dumbbells.
- Primary muscles (#a3e635 electric lime green): front working leg gluteus maximus and quadriceps.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): front hamstrings and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 前脚垫高): Athlete standing upright on top of the 6-8cm elevated block with dumbbells held at sides, preparing to step back off the block.
  - RIGHT PANEL (Pose 2 · 赤字后撤): Non-working leg stepped backward down onto the floor below the block, rear knee descending deep below the front foot level for a deficit lunge stretch, front thigh deeply flexed and torso slightly leaned forward.
- Motion / tension arrow: Add a crisp electric lime green dashed downward-back curved arrow tracing the deficit descent.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

---

## Batch 2 · 脚踝康复、护腰核心与开车急救

### ✅ 已入库 `rehab-short-foot.webp` · 短足训练（Short Foot）

- **动作 ID**：`rehab-short-foot` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-short-foot.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Short Foot Intrinsic Arch Activation Close-Up" (短足训练（Short Foot）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: medial (inner side) close-up view of a single barefoot foot and lower ankle on flat floor.
- Equipment & environment: flat floor line only, barefoot close-up.
- Primary muscles (#a3e635 electric lime green): plantar intrinsic foot muscles along the domed medial arch.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): medial ankle tibialis posterior stabilizer.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 放松平足): Single barefoot foot resting flat and relaxed on the floor line with a low flattened medial arch and toes resting long and flat.
  - RIGHT PANEL (Pose 2 · 拱起短足): The ball of the big toe is drawn subtly toward the heel, visibly doming and lifting the inner medial foot arch UPWARD off the floor while ALL FIVE TOES STAY COMPLETELY FLAT AND LONG (zero toe curling/clawing).
- Motion / tension arrow: Add two crisp electric lime green dashed arrows: a small inward arrow pulling the forefoot toward the heel and a small upward arrow under the lifted medial arch.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-ankle-circles.webp` · 可控脚踝字母表 / 慢速画圈

- **动作 ID**：`rehab-ankle-circles` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-ankle-circles.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Controlled Ankle Mobility Circles Close-Up" (可控脚踝字母表 / 慢速画圈).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side close-up view of lower leg and barefoot foot elevated off the floor.
- Equipment & environment: barefoot lower leg suspended/seated, clean floating frame.
- Primary muscles (#a3e635 electric lime green): muscles surrounding the ankle joint (tibialis anterior, peroneals, lower calf).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): stabilized lower shin.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 小腿固定): Lower leg held strictly stationary and vertical while the barefoot ankle points downward and inward at the start of a controlled circular sweep.
  - RIGHT PANEL (Pose 2 · 全幅画圈): Lower leg remains completely still while the barefoot ankle sweeps up and outward into full dorsiflexion/eversion, tracing a clean full elliptical circle with the big toe.
- Motion / tension arrow: Add a crisp electric lime green dashed circular loop arrow around the forefoot showing smooth controlled rotation.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-wall-eversion.webp` · 墙角静态抗阻外翻

- **动作 ID**：`rehab-wall-eversion` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-wall-eversion.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Isometric Ankle Eversion Against Wall Close-Up" (墙角静态抗阻外翻).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front close-up view of a single barefoot lower leg and foot pressed against a vertical wall on the outer side.
- Equipment & environment: a clean minimalist vertical wall/corner line on the lateral (outer) edge of the barefoot foot.
- Primary muscles (#a3e635 electric lime green): lateral peroneus longus and brevis along the outer lower shin and outer ankle.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): lateral foot border stabilizers.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Seated/supported barefoot lower leg held strictly upright and stationary with the outer lateral edge (pinky-toe side) of the foot pressed firmly outward against the immovable vertical wall for an isometric hold — knee and shin stay completely still with zero inward/outward knee sway.
- Motion / tension arrow: Add a crisp electric lime green dashed horizontal arrow pushing the outer forefoot firmly against the wall.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-band-eversion.webp` · 弹力带抗阻外翻

- **动作 ID**：`rehab-band-eversion` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-band-eversion.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Resistance Band Ankle Eversion Close-Up" (弹力带抗阻外翻).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front close-up view of lower shin and barefoot foot.
- Equipment & environment: a flat slate-gray resistance band looped around the forefoot and anchored horizontally to the inner (medial) side.
- Primary muscles (#a3e635 electric lime green): peroneus longus and brevis along the outer lower leg and lateral ankle.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): lateral foot extensors.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 中立套带): Barefoot ankle in neutral upright position with the resistance band looped around the forefoot and lightly taut toward the inner side, shin held completely still.
  - RIGHT PANEL (Pose 2 · 抗阻外翻): Forefoot actively turned outward and slightly upward (eversion) pulling against the stretching resistance band while the lower shin stays strictly vertical without rotating.
- Motion / tension arrow: Add a crisp electric lime green dashed curved outward arrow showing the forefoot turning outward against the band.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-band-inversion.webp` · 弹力带抗阻内翻

- **动作 ID**：`rehab-band-inversion` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-band-inversion.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Resistance Band Ankle Inversion Close-Up" (弹力带抗阻内翻).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front close-up view of lower shin and barefoot foot.
- Equipment & environment: a flat slate-gray resistance band looped around the forefoot and anchored horizontally to the outer (lateral) side.
- Primary muscles (#a3e635 electric lime green): tibialis posterior along the inner lower shin and medial ankle.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): medial arch intrinsic stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 中立套带): Barefoot ankle in neutral upright position with the resistance band looped around the forefoot anchored to the outer side, lower shin completely still.
  - RIGHT PANEL (Pose 2 · 抗阻内翻): Forefoot actively turned inward and slightly downward (inversion) pulling against the stretching resistance band while the shin stays strictly vertical.
- Motion / tension arrow: Add a crisp electric lime green dashed curved inward arrow showing the forefoot turning inward against the band.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-slow-calf-raise-straight.webp` · 直膝双脚慢速提踵

- **动作 ID**：`rehab-slow-calf-raise-straight` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/rehab-slow-calf-raise-straight.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Slow Straight-Knee Bilateral Calf Raise" (直膝双脚慢速提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view, standing barefoot with light fingertip wall support.
- Equipment & environment: clean vertical wall line in front for light fingertip balance, flat floor.
- Primary muscles (#a3e635 electric lime green): gastrocnemius (upper calf) and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): plantar arch and neutral ankle stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 直膝平站): Athlete standing barefoot upright with both knees completely straight (not hyperextended), fingertips lightly touching the front wall, both heels flat on the floor with neutral ankle alignment.
  - RIGHT PANEL (Pose 2 · 3s 慢起顶峰): Keeping both knees strictly straight, athlete raises both heels high onto the balls of the feet (weight centered over big and second toes, zero outward ankle roll) at the top peak.
- Motion / tension arrow: Add crisp electric lime green dashed upward vertical arrow behind the raised heels.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-slow-calf-raise-bent.webp` · 微屈膝双脚慢速提踵

- **动作 ID**：`rehab-slow-calf-raise-bent` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/rehab-slow-calf-raise-bent.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Slow Bent-Knee Bilateral Calf Raise" (微屈膝双脚慢速提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view, standing barefoot with light fingertip wall support.
- Equipment & environment: clean vertical wall line in front for light fingertip balance, flat floor.
- Primary muscles (#a3e635 electric lime green): lower soleus and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): plantar arch and ankle neutral stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 微屈膝预备): Athlete standing barefoot with fingertips lightly touching the front wall and BOTH knees clearly and visibly bent ~25 degrees (noticeably bent forward over toes, not straight), heels flat on the floor.
  - RIGHT PANEL (Pose 2 · 屈膝慢起顶峰): Maintaining the exact clearly visible ~25 degree knee bend without straightening the legs, athlete raises both heels smoothly high onto the balls of the feet to isolate the deeper soleus.
- Motion / tension arrow: Add crisp electric lime green dashed upward vertical arrow behind the raised heels while knee angle stays fixed.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-sls-eyes-open.webp` · 睁眼单脚站立（硬地）

- **动作 ID**：`rehab-sls-eyes-open` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-sls-eyes-open.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Barefoot Single-Leg Balance Stand (Hard Floor)" (睁眼单脚站立（硬地）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 full-body view.
- Equipment & environment: flat hard floor line, barefoot.
- Primary muscles (#a3e635 electric lime green): standing right ankle/foot stabilizers, right lower calf, and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): upright abdominal core.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing tall and calm barefoot on the working right leg with knee softly unlocked, tripod foot grounded cleanly with lifted arch, opposite left foot lifted comfortably off the floor with knee bent, hips strictly level and hands resting lightly at sides.
- Motion / tension arrow: Add subtle electric lime green dashed curved balance-stabilizing arrows bracketing the standing right ankle.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-toe-piano.webp` · 站姿单脚脚趾钢琴

- **动作 ID**：`rehab-toe-piano` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-toe-piano.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Big Toe vs Four Lesser Toes Dissociation (Toe Piano) Close-Up" (站姿单脚脚趾钢琴).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front-elevated 3/4 close-up view of a single barefoot forefoot on the flat floor.
- Equipment & environment: flat floor line, barefoot close-up.
- Primary muscles (#a3e635 electric lime green): intrinsic forefoot and toe extensor/flexor muscles plus active medial arch.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): lower ankle stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 大趾下压四趾抬): Barefoot foot planted firmly with an active arch: the BIG TOE presses firmly flat down into the floor while the four smaller lateral toes lift cleanly upward off the floor.
  - RIGHT PANEL (Pose 2 · 四趾下压大趾抬): Reversed toe dissociation: the four smaller lateral toes press firmly flat down into the floor while ONLY the BIG TOE lifts cleanly upward off the floor, foot arch staying stable.
- Motion / tension arrow: Add crisp small electric lime green dashed upward/downward arrows above the lifting/pressing toes in each panel.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-eccentric-straight-raise.webp` · 台阶直膝单脚离心提踵

- **动作 ID**：`rehab-eccentric-straight-raise` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-eccentric-straight-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Straight-Knee Single-Leg Eccentric Heel Drop on Step" (台阶直膝单脚离心提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view of lower body on a sturdy step with light wall/rail hand support.
- Equipment & environment: a clean minimalist sturdy step (~15cm high) and a vertical wall/rail line for light hand balance.
- Primary muscles (#a3e635 electric lime green): working right gastrocnemius and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right ankle neutral stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 双脚直膝助起): Forefeet of BOTH feet planted side-by-side on the edge of the step with both knees completely straight, raising both heels high together to the top peak (two-leg assisted concentric).
  - RIGHT PANEL (Pose 2 · 单脚直膝慢落): Non-working left foot lifted clearly off behind, balancing strictly on the working right leg with right knee COMPLETELY STRAIGHT, slowly lowering the right heel clearly BELOW the horizontal top edge of the step in a 4-second eccentric drop.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow behind the right heel dropping below the step edge.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-eccentric-bent-raise.webp` · 台阶微屈膝单脚离心提踵

- **动作 ID**：`rehab-eccentric-bent-raise` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-eccentric-bent-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bent-Knee Single-Leg Eccentric Heel Drop on Step" (台阶微屈膝单脚离心提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view of lower body on a sturdy step with light wall/rail hand support.
- Equipment & environment: a clean minimalist sturdy step (~15cm high) and a vertical wall/rail line for light hand balance.
- Primary muscles (#a3e635 electric lime green): working right soleus and lower Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right ankle neutral stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 双脚屈膝助起): Forefeet of BOTH feet planted side-by-side on the edge of the step with both knees visibly bent ~20 degrees, raising both heels high together to the top peak (two-leg assisted concentric).
  - RIGHT PANEL (Pose 2 · 单脚屈膝慢落): Non-working left foot lifted clearly off behind, balancing strictly on the working right leg with right knee kept visibly bent ~20 degrees, slowly lowering the right heel clearly BELOW the horizontal top edge of the step in a controlled eccentric stretch of the Achilles and soleus.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow behind the right heel dropping below the step edge.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-sebt-reach.webp` · 星形单脚伸展触地（SEBT）

- **动作 ID**：`rehab-sebt-reach` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-sebt-reach.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Star Excursion Single-Leg Balance Reach (SEBT)" (星形单脚伸展触地（SEBT）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated 3/4 front view.
- Equipment & environment: barefoot on flat floor with subtle geometric 3-direction star guide lines on the floor beneath the standing foot.
- Primary muscles (#a3e635 electric lime green): standing right gluteus medius, right quadriceps, and right outer ankle stabilizers.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 前向伸展点地): Athlete balancing on a slightly bent working right leg (right knee strictly aligned over second toe, zero inward collapse), reaching the non-working left leg far FORWARD to lightly tap the floor with the toes.
  - RIGHT PANEL (Pose 2 · 后内/后外点地): Maintaining steady balance on the working right leg with hands on hips, athlete reaches the non-working left leg diagonally BACK-AND-OUTWARD (posterolateral reach) to lightly tap the floor.
- Motion / tension arrow: Add crisp electric lime green dashed directional floor-level reach arrows tracing the tapping left foot.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-sls-headturn.webp` · 睁眼转头单脚站立

- **动作 ID**：`rehab-sls-headturn` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-sls-headturn.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Leg Balance with Slow Head Turns" (睁眼转头单脚站立).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 full-body view.
- Equipment & environment: flat floor line, barefoot.
- Primary muscles (#a3e635 electric lime green): standing right ankle/foot proprioceptive stabilizers and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): upright core.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing barefoot on the working right leg with level hips, active foot arch, and opposite left foot lifted off the floor; head turned gently to the side with a subtle bidirectional horizontal curved arrow around the head indicating slow left-right head turns while keeping the ankle rock-steady.
- Motion / tension arrow: Add a crisp electric lime green dashed bidirectional curved arrow around the head plus subtle ankle stability arrows.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-sls-eyes-closed.webp` · 闭眼单脚站立

- **动作 ID**：`rehab-sls-eyes-closed` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-sls-eyes-closed.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Eyes-Closed Single-Leg Balance Stand" (闭眼单脚站立).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 full-body view.
- Equipment & environment: flat floor line with a clean vertical wall nearby for safety hover, barefoot.
- Primary muscles (#a3e635 electric lime green): standing right ankle/foot proprioceptive stabilizers and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): upright abdominal core.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing tall barefoot on the working right leg with knee softly unlocked, tripod foot grounded cleanly with lifted arch, opposite left foot lifted off the floor, one hand hovering lightly near a safety wall line; smooth dark graphite head displays two clean minimalist downward-curved closed-eyelid arcs (#9ca3af, zero text) to clearly signify eyes-closed proprioceptive focus.
- Motion / tension arrow: Add subtle electric lime green dashed curved balance-stabilizing arrows bracketing the standing right ankle.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-heel-walk.webp` · 脚跟慢走

- **动作 ID**：`rehab-heel-walk` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/rehab-heel-walk.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Barefoot Heel Walking Exercise" (脚跟慢走).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view of full body walking forward.
- Equipment & environment: flat floor line, barefoot.
- Primary muscles (#a3e635 electric lime green): tibialis anterior along both front shins.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): ankle neutral stabilizers and upright core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 勾脚准备): Athlete standing tall barefoot on flat floor pulling both forefeet and toes high upward into strong ankle dorsiflexion while balancing cleanly on the heels.
  - RIGHT PANEL (Pose 2 · 脚跟稳步前走): Athlete taking short controlled forward steps strictly on the HEELS with toes kept pulled high off the floor and upright posture.
- Motion / tension arrow: Add crisp electric lime green dashed forward horizontal step arrow plus upward toe-lift accent.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-toe-walk.webp` · 脚尖慢走

- **动作 ID**：`rehab-toe-walk` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/rehab-toe-walk.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Barefoot Tip-Toe Walking Exercise" (脚尖慢走).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view of full body walking forward.
- Equipment & environment: flat floor line, barefoot.
- Primary muscles (#a3e635 electric lime green): gastrocnemius, soleus, and plantar arch stabilizers.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): ankle stabilizers and upright core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 踮脚起踵): Athlete standing tall barefoot raising both heels high onto the balls of the feet with neutral ankle alignment (zero outward roll).
  - RIGHT PANEL (Pose 2 · 脚尖稳步前走): Athlete taking short controlled forward steps strictly high on the balls of the feet with heels elevated and torso upright.
- Motion / tension arrow: Add crisp electric lime green dashed forward horizontal step arrow plus upward heel-lift accent.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-towel-sls.webp` · 折叠厚毛巾单脚站立

- **动作 ID**：`rehab-towel-sls` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-towel-sls.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Leg Balance on Folded Thick Towel" (折叠厚毛巾单脚站立).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 full-body view.
- Equipment & environment: a clean minimalist folded thick towel pad (~3-4cm thick) on the floor under the standing barefoot foot.
- Primary muscles (#a3e635 electric lime green): standing right lateral/medial ankle stabilizers, intrinsic foot arch, and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): core stabilizers.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing barefoot on the working right foot centered on top of a folded thick towel (unstable compliant surface), knee softly unlocked, hips level, opposite left foot lifted off the floor, arms lightly relaxed at sides.
- Motion / tension arrow: Add subtle electric lime green dashed multi-directional stability arrows around the ankle above the folded towel.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-weighted-bent-raise.webp` · 单脚微屈膝负重提踵

- **动作 ID**：`rehab-weighted-bent-raise` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-weighted-bent-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Leg Bent-Knee Weighted Calf Raise" (单脚微屈膝负重提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view.
- Equipment & environment: a single hex dumbbell held in the same-side right hand and a clean vertical wall line for the opposite left fingertips.
- Primary muscles (#a3e635 electric lime green): working right soleus and right Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right ankle/arch stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 微屈膝预备): Athlete standing barefoot on the working right leg with right knee bent ~20 degrees, holding one dumbbell in the right hand while left fingertips touch the wall for balance, left foot lifted behind.
  - RIGHT PANEL (Pose 2 · 负重单脚提踵): Keeping the right knee steadily bent ~20 degrees, athlete raises the right heel high off the floor onto the forefoot in a controlled weighted bent-knee calf raise.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow behind the right heel.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-hop-and-stick.webp` · 单脚小幅轻落稳停（Hop & Stick）

- **动作 ID**：`rehab-hop-and-stick` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/rehab-hop-and-stick.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Leg Mini Hop and Stick Landing" (单脚小幅轻落稳停（Hop & Stick）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: flat floor line.
- Primary muscles (#a3e635 electric lime green): landing right calf/Achilles, right ankle stabilizers, and right gluteus medius/quadriceps.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 单脚轻跳起): Athlete springing lightly upward off the working right leg into a controlled low vertical mini-hop (foot hovering a few centimeters off the floor), opposite left leg tucked softly.
  - RIGHT PANEL (Pose 2 · 屈膝稳停缓冲): Athlete sticking a quiet, rock-steady single-leg landing on the working right foot with right knee softly bent ~25 degrees aligned directly over the second toe (zero inward knee valgus), arms balanced.
- Motion / tension arrow: Add a crisp electric lime green dashed small hop-arc arrow leading cleanly into the stable landing knee.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `rehab-sock-calf-raise.webp` · 夹卷袜 / 小球提踵

- **动作 ID**：`rehab-sock-calf-raise` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/rehab-sock-calf-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Heel Raise with Rolled Sock Between Inner Ankles (Posterior Close-Up)" (夹卷袜 / 小球提踵).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: rear posterior close-up view from directly behind showing ONLY mid-calves down to barefoot heels and feet.
- Equipment & environment: a small neat light-gray (#a1a1aa) rolled sock / soft ball gently squeezed horizontally between the two inner ankle bones (medial malleoli) in BOTH panels.
- Primary muscles (#a3e635 electric lime green): posterior calves (gastrocnemius/soleus), Achilles tendons, and inner tibialis posterior line.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): medial ankle squeeze zone around the rolled sock.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 平踩夹袜): Both barefoot heels resting flat on the horizontal floor line from behind, ankles straight and neutral, gently squeezing the small rolled sock between the two inner ankles.
  - RIGHT PANEL (Pose 2 · 中立提踵): Both heels raised high vertically onto the balls of the feet with straight neutral ankle alignment (zero outward rolling), keeping the rolled sock snugly squeezed between the two raised inner ankles.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beside the raised heels.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-mckenzie-extension.webp` · 站立扶腰后仰（麦肯基伸展）

- **动作 ID**：`acute-mckenzie-extension` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/acute-mckenzie-extension.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing McKenzie Lumbar Extension" (站立扶腰后仰（麦肯基伸展）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: standing on flat floor, no equipment.
- Primary muscles (#a3e635 electric lime green): lumbar spinal extension decompression zone and gently lengthening hip flexors/abdominals.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): glutes and upright leg support.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 掌根扶腰): Athlete standing upright with feet shoulder-width apart, both palms/heels of the hands placed firmly on the lower back/sacrum with fingers pointing downward.
  - RIGHT PANEL (Pose 2 · 温和后仰): Using the hands as a gentle fulcrum at the lower back, athlete bends the upper torso smoothly backward into a mild controlled lumbar extension while knees stay straight and chin stays gently tucked.
- Motion / tension arrow: Add a crisp electric lime green dashed curved backward arc arrow behind the upper torso.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-hip-flexor-stretch.webp` · 站姿弓步髂腰肌拉伸

- **动作 ID**：`acute-hip-flexor-stretch` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/acute-hip-flexor-stretch.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing High-Lunge Hip Flexor Stretch" (站姿弓步髂腰肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: standing on flat floor, no yoga mat, no equipment.
- Primary muscles (#a3e635 electric lime green): stretching back left iliopsoas (hip flexor) and anterior upper left thigh.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): back left glute gently stabilizing the posterior pelvic tilt.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing in a tall split high-lunge stance (NOT kneeling — back knee clearly hovering above the floor): front right foot flat ahead with right knee bent ~90 degrees, stretching back left leg extended behind with left heel lifted onto the ball of the foot and left knee softly bent above the ground, pelvis tucked posteriorly (left glute gently squeezed, tall upright torso with zero lower-back arch), left arm raised straight overhead reaching slightly upward to deepen the anterior hip stretch while right hand rests lightly on the right hip.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle forward-tuck arrow at the pelvis and upward reach arrow along the raised left arm.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-standing-cat-cow.webp` · 站姿扶膝猫牛式

- **动作 ID**：`acute-standing-cat-cow` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/acute-standing-cat-cow.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Cat-Cow Hands on Knees" (站姿扶膝猫牛式).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: standing on flat floor, no yoga mat, no equipment.
- Primary muscles (#a3e635 electric lime green): lumbar and thoracic spinal segments and erector spinae.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): abdominal wall and pelvic tilt stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 沉腹展胸): Athlete standing with feet shoulder-width apart and knees softly bent ~35 degrees in a quarter-squat athletic stance, both hands resting firmly on the front thighs just above the knees, torso hinged ~45 degrees forward in Standing Cow pose: belly softly dropped, tailbone tilted gently back, chest lifted forward with mild smooth spinal extension.
  - RIGHT PANEL (Pose 2 · 拱背卷尾): Same standing quarter-squat stance with both hands planted on the front thighs above the knees in Standing Cat pose: pelvis tucked posteriorly, entire lumbar and thoracic back rounded smoothly upward like an arch, chin tucked and head relaxed downward.
- Motion / tension arrow: Add crisp electric lime green dashed vertical arrows at the mid-back (downward on left, upward on right).
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-standing-figure-4.webp` · 扶支撑站姿 4 字臀肌拉伸

- **动作 ID**：`acute-standing-figure-4` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/acute-standing-figure-4.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Supported Figure-4 Glute & Piriformis Stretch" (扶支撑站姿 4 字臀肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view.
- Equipment & environment: a clean minimalist waist-high horizontal rail/bar geometric line (#71717a) on the left side for balance support, standing on flat floor, no yoga mat.
- Primary muscles (#a3e635 electric lime green): stretching elevated right piriformis, right gluteus maximus, and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced neutral core stabilizing the upright torso.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing with left hand resting lightly on the waist-high support rail on the left for rock-solid balance, standing left foot planted flat and stable on the floor with left knee softly bent; stretching right ankle crossed cleanly over the left thigh just above the knee in a clear Figure-4 shape (right knee opened outward, right foot gently flexed), hips pushed slightly back with a flat neutral spine to deepen the right glute/piriformis stretch, right hand resting lightly on the right ankle or hip.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle downward-back hip-sit arrow beside the stretching right glute.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-supported-traction-breathing.webp` · 扶支撑脊柱减压牵引呼吸

- **动作 ID**：`acute-supported-traction-breathing` ｜ **版式**：16:9 单格特写
- **收件箱命名**：`assets/anatomy-inbox/acute-supported-traction-breathing.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Supported Spine Traction & Decompression Breathing" (扶支撑脊柱减压牵引呼吸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: a clean minimalist waist-high flat ledge/rail geometric line (#71717a) in front symbolizing a car trunk edge or desk, standing on flat floor, no yoga mat.
- Primary muscles (#a3e635 electric lime green): decompressing lumbar spine, lengthening erector spinae, and latissimus dorsi.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): gently expanding lower ribcage and unloaded hamstrings.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing facing the waist-high front ledge with both palms resting comfortably on top of the ledge, feet stepped back and planted flat on the floor with knees softly unlocked, hips pushed gently backward so the arms and entire torso lengthen into a clean near-horizontal straight line (standing table-top / child-pose spine traction), head relaxed naturally between the straight arms, decompressing the lumbar spine while taking slow deep diaphragmatic breaths.
- Motion / tension arrow: Add a crisp electric lime green dashed horizontal backward traction arrow pulling the hips away from the hands plus subtle breathing arrows at the lower ribs.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-cat-cow.webp` · 猫牛式脊柱节段活动

- **动作 ID**：`acute-cat-cow` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/acute-cat-cow.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Gentle Quadruped Cat-Cow Spine Mobility" (猫牛式脊柱节段活动).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): lumbar and thoracic spinal segments and pelvic tilt muscles.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): abdominal wall and scapular stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 牛式微沉腰): Athlete on hands and knees in Cow pose: belly softly dropped, pelvis tilted anteriorly, chest lifted gently forward with mild smooth spinal extension.
  - RIGHT PANEL (Pose 2 · 猫式拱背): Athlete on hands and knees in Cat pose: pelvis tucked posteriorly, entire back rounded smoothly upward toward the ceiling like an arch, head relaxed downward.
- Motion / tension arrow: Add crisp electric lime green dashed vertical arrows at the mid-back (downward on left, upward on right).
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `acute-90-90-breathing.webp` · 仰卧 90-90 减压呼吸

- **动作 ID**：`acute-90-90-breathing` ｜ **版式**：16:9 单格特写
- **收件箱命名**：`assets/anatomy-inbox/acute-90-90-breathing.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Supine 90-90 Chair Decompression Breathing" (仰卧 90-90 减压呼吸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat and a clean low chair/box (~45cm high) supporting the calves.
- Primary muscles (#a3e635 electric lime green): relaxed unloaded lumbar spine / psoas decompression zone and diaphragm.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): gently expanding lower ribcage/core.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete lying completely relaxed supine on the mat with hips bent 90 degrees and knees bent 90 degrees, both calves resting heavily and comfortably on top of the chair seat so the lower back lies completely flat and unloaded on the floor; hands resting lightly on the lower ribcage/belly.
- Motion / tension arrow: Add subtle electric lime green dashed gentle upward-downward breathing arrows over the belly and lower ribs.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `core-side-plank.webp` · 侧桥（Side Plank）

- **动作 ID**：`core-side-plank` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/core-side-plank.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Forearm Side Plank Hold" (侧桥（Side Plank）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): bottom-side right obliques, quadratus lumborum, and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right shoulder stabilizer.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete holding a crisp straight forearm side plank on the working bottom right forearm (elbow directly beneath right shoulder), feet stacked, hips lifted high so ankles, hips, and shoulders form a perfectly straight diagonal line with zero sagging; top left hand resting on the hip.
- Motion / tension arrow: Add a crisp electric lime green dashed upward lifting arrow beneath the bottom right hip.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `core-glute-bridge.webp` · 臀桥（顶峰停 2 秒）

- **动作 ID**：`core-glute-bridge` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/core-glute-bridge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bilateral Glute Bridge with Peak Squeeze" (臀桥（顶峰停 2 秒）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): gluteus maximus and hamstrings.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 仰卧屈膝): Athlete lying supine on the floor mat with knees bent ~90 degrees, both heels planted flat hip-width apart, arms resting flat at sides, lower back neutral.
  - RIGHT PANEL (Pose 2 · 顶峰夹臀): Hips driven upward by squeezing both glutes until shoulders, hips, and knees form a straight diagonal ramp (ribs kept tucked down, zero lower-back hyperextension).
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beneath the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

---

## Batch 3 · 动态热身

### ✅ 已入库 `wu-open-book.webp` · 胸椎开合书本式

- **动作 ID**：`wu-open-book` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-open-book.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Open Book Thoracic Spine Rotation" (胸椎开合书本式).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated 3/4 view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): thoracic upper-back rotators, obliques, and opening top-side pectoral chest.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): stacked outer hip/pelvis anchored to the floor.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 侧卧合掌): Athlete lying on their side on the mat with both hips and knees bent at 90 degrees stacked tightly together pinned to the mat, both arms extended straight forward at shoulder height with palms pressed together.
  - RIGHT PANEL (Pose 2 · 胸椎展开): BOTH KNEES REMAIN TIGHTLY STACKED AND PINNED TO THE MAT (zero hip lifting!), while the top arm sweeps in a wide overhead arc all the way open behind the body toward the opposite floor, rotating the thoracic spine and chest open.
- Motion / tension arrow: Add a crisp electric lime green dashed curved sweeping arc arrow tracing the top arm opening wide behind.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-wrist-circles.webp` · 四足腕关节绕动

- **动作 ID**：`wu-wrist-circles` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-wrist-circles.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Quadruped Wrist Mobility Circles" (四足腕关节绕动).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): forearm wrist flexors and wrist joint capsule.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): shoulder stabilizers and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 四足预备): Athlete on hands and knees (quadruped) with palms flat, fingers spread wide directly under shoulders, elbows straight, neutral spine.
  - RIGHT PANEL (Pose 2 · 重心前倾绕腕): Keeping palms flat and elbows locked straight, athlete gently leans shoulders forward and circles around the wrists to mobilize wrist extension smoothly.
- Motion / tension arrow: Add a crisp electric lime green dashed circular arrow around the planted wrists/shoulders.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-scapular-pushup.webp` · 俯卧撑位肩胛前伸后缩

- **动作 ID**：`wu-scapular-pushup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-scapular-pushup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Scapular Push-Up (Protraction & Retraction)" (俯卧撑位肩胛前伸后缩).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): serratus anterior and middle/lower trapezius around the scapulae.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 肩胛沉夹): Athlete in a straight-arm quadruped / high-plank position with elbows strictly locked straight, allowing the chest to sink slightly as the shoulder blades pinch cleanly together (scapular retraction).
  - RIGHT PANEL (Pose 2 · 推地前伸): Keeping elbows strictly locked straight, athlete pushes the floor away strongly to round/dome the upper back slightly and spread the shoulder blades apart (scapular protraction).
- Motion / tension arrow: Add crisp electric lime green dashed small vertical arrows at the upper back showing scapular sinking and pushing up.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-wall-slides.webp` · 靠墙天使

- **动作 ID**：`wu-wall-slides` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-wall-slides.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Wall Slides (Wall Angels) Shoulder Mobility" (靠墙天使).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view against a minimalist vertical wall.
- Equipment & environment: clean vertical wall behind the athlete.
- Primary muscles (#a3e635 electric lime green): lower trapezius, rotator cuff external rotators, and thoracic extensors.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core keeping ribs down.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 靠墙 W 位): Athlete standing with upper back, head, and lower back gently against the wall, elbows bent 90 degrees in a W / goalpost position with backs of forearms and wrists pressed against the wall.
  - RIGHT PANEL (Pose 2 · 滑举 Y 位): Sliding both arms smoothly upward along the wall into a tall Y shape while keeping forearms close to the wall and ribs tucked down without shrugging.
- Motion / tension arrow: Add symmetric electric lime green dashed upward sliding arrows tracing both wrists along the wall.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-shoulder-ext-rot.webp` · 站姿屈肘肩外旋

- **动作 ID**：`wu-shoulder-ext-rot` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-shoulder-ext-rot.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Bent-Elbow Shoulder External Rotation (No-Money Drill)" (站姿屈肘肩外旋).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 upper-body view.
- Equipment & environment: flat floor, bodyweight only.
- Primary muscles (#a3e635 electric lime green): infraspinatus and teres minor (posterior rotator cuff).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): middle/lower trapezius and rhomboids.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 屈肘贴身): Athlete standing tall with chest open and shoulders depressed, upper arms pinned strictly to the ribs, elbows bent 90 degrees with forearms pointing straight forward and palms facing inward.
  - RIGHT PANEL (Pose 2 · 匀速外旋打开): Keeping both elbows strictly pinned to the sides of the torso, athlete smoothly rotates both forearms outward to the sides to activate the posterior rotator cuff without arching the lower back.
- Motion / tension arrow: Add symmetric electric lime green dashed outward curved arrows tracing both forearms rotating open.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-pushup-control.webp` · 徒手标准俯卧撑热身组

- **动作 ID**：`wu-pushup-control` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-pushup-control.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Controlled Bodyweight Floor Push-Up Warm-Up" (徒手标准俯卧撑热身组).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: flat floor line only (bodyweight, NO bars and NO bench).
- Primary muscles (#a3e635 electric lime green): pectoralis major and anterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): triceps and abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 平板撑稳): Athlete in a crisp high plank on the flat floor with hands directly beneath shoulders, body forming a straight line from heels to head.
  - RIGHT PANEL (Pose 2 · 慢控触地): Elbows bent ~45 degrees tucked neatly as the chest lowers smoothly near the flat floor with full scapular control and zero hip sag.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow beside the chest.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-thread-the-needle.webp` · 四足穿针胸椎旋转

- **动作 ID**：`wu-thread-the-needle` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-thread-the-needle.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Quadruped Thread-the-Needle Thoracic Rotation" (四足穿针胸椎旋转).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): thoracic spine rotators and upper-back extensors.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): stabilized core and hips.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 腋下穿针): From hands and knees with hips centered directly over knees, supporting left hand planted on mat while athlete threads the working right arm far UNDERNEATH the supporting left armpit across to the left side along the mat until the right shoulder lowers close to the mat.
  - RIGHT PANEL (Pose 2 · 旋胸开臂): Unwinding smoothly while keeping hips level, athlete rotates the thoracic chest open toward the right side and reaches the right arm straight up toward the ceiling.
- Motion / tension arrow: Add a crisp electric lime green dashed sweeping rotation arc arrow tracing the right arm from under-reach to overhead open.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-deadhang.webp` · 单杠自然死挂

- **动作 ID**：`wu-deadhang` ｜ **版式**：16:9 单格特写
- **收件箱命名**：`assets/anatomy-inbox/wu-deadhang.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Passive Bar Dead Hang Stretch" (单杠自然死挂).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: rear 3/4 full-body view.
- Equipment & environment: an overhead horizontal pull-up bar.
- Primary muscles (#a3e635 electric lime green): latissimus dorsi, shoulder capsule, and forearm flexors.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): relaxed core and spinal decompression.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete hanging passively and calmly from an overhead horizontal pull-up bar with pronated grip slightly wider than shoulders, arms fully straight, shoulders naturally elevated toward ears, legs relaxed straight down off the floor to decompress the lats and shoulder capsules.
- Motion / tension arrow: Add subtle electric lime green dashed downward gravity-decompression arrows along the sides of the torso.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-scap-pullup.webp` · 单杠肩胛下沉

- **动作 ID**：`wu-scap-pullup` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-scap-pullup.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Scapular Pull-Up (Straight-Arm Scapular Depression)" (单杠肩胛下沉).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: rear 3/4 view.
- Equipment & environment: an overhead horizontal pull-up bar.
- Primary muscles (#a3e635 electric lime green): lower trapezius and upper latissimus dorsi.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): forearm grip muscles and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 直臂悬垂): Athlete hanging from the overhead pull-up bar with arms completely straight and shoulders elevated naturally at the start position.
  - RIGHT PANEL (Pose 2 · 沉肩微提): KEEPING ELBOWS 100% STRAIGHT, athlete depresses and pulls the shoulder blades strongly downward and slightly back, lifting the chest ~5-8cm upward cleanly.
- Motion / tension arrow: Add a pair of crisp electric lime green dashed downward arrows at the shoulder blades + small upward lift arrow at the torso.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-prone-wy.webp` · 徒手俯身 W-Y 夹背激活

- **动作 ID**：`wu-prone-wy` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-prone-wy.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bent-Over Bodyweight W-to-Y Scapular Activation" (徒手俯身 W-Y 夹背激活).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated rear 3/4 view.
- Equipment & environment: flat floor, bodyweight only (no dumbbells).
- Primary muscles (#a3e635 electric lime green): middle/lower trapezius, rhomboids, and posterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): spinal erectors and hip hinge stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 俯身 W 夹背): Athlete hinged forward ~60 degrees with flat neutral back, elbows bent and pulled back into a crisp W shape squeezing the shoulder blades together with thumbs pointing up.
  - RIGHT PANEL (Pose 2 · 伸展 Y 上举): Maintaining the forward hinge, athlete extends both arms diagonally forward and upward into a wide Y shape with thumbs up, activating the lower traps and rear delts.
- Motion / tension arrow: Add symmetric electric lime green dashed diagonal upward arrows extending from W elbows into the Y reach.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-ankle-knee-to-wall.webp` · 靠墙膝触墙背屈摆动

- **动作 ID**：`wu-ankle-knee-to-wall` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-ankle-knee-to-wall.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Knee-to-Wall Ankle Dorsiflexion Mobilization" (靠墙膝触墙背屈摆动).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view facing a vertical wall.
- Equipment & environment: clean vertical wall in front, barefoot on flat floor.
- Primary muscles (#a3e635 electric lime green): front ankle dorsiflexion crease, lower soleus, and Achilles tendon stretch.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): front foot arch stability.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 足距准备): Athlete in a half-kneeling or split standing stance facing the wall with the front working foot ~8-10cm away from the wall, hands lightly resting on the wall, front shin vertical.
  - RIGHT PANEL (Pose 2 · 脚跟踩死触墙): Front working knee glides cleanly forward over the second toe until the knee touches the wall while the FRONT HEEL STAYS 100% GLUED FLAT TO THE FLOOR (zero heel lift).
- Motion / tension arrow: Add a crisp electric lime green dashed forward horizontal arrow guiding the front knee to the wall.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-ankle-calf-raise.webp` · 慢速双脚提踵预热

- **动作 ID**：`wu-ankle-calf-raise` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-ankle-calf-raise.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Slow Bilateral Standing Calf Raise Warm-Up" (慢速双脚提踵预热).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side close-up view of lower legs and barefoot feet.
- Equipment & environment: flat floor line, barefoot.
- Primary muscles (#a3e635 electric lime green): gastrocnemius, soleus, and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): plantar arch and ankle neutral stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 平站中立): Barefoot lower legs standing parallel hip-width apart on flat floor with neutral ankles and flat heels.
  - RIGHT PANEL (Pose 2 · 匀速提踵): Both heels rise smoothly upward onto the balls of the feet with weight centered over the big and second toes and zero outward ankle roll.
- Motion / tension arrow: Add crisp electric lime green dashed upward vertical arrows behind both rising heels.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-hip-90-90.webp` · 90-90 髋关节内外旋切换

- **动作 ID**：`wu-hip-90-90` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-hip-90-90.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Seated 90-90 Hip Internal & External Rotation Switch" (90-90 髋关节内外旋切换).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated front 3/4 view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): hip external and internal rotators (glute medius, deep hip rotators).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): upright core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 右侧 90-90): Athlete seated tall on the floor mat in a crisp 90-90 shin-box position facing right: front right leg bent 90 degrees in external rotation, rear left leg bent 90 degrees in internal rotation, hands lightly braced or out front.
  - RIGHT PANEL (Pose 2 · 旋转切左侧): Pivoting smoothly on both heels with an upright chest, athlete rotates both knees across through center to mirror the 90-90 position facing left.
- Motion / tension arrow: Add crisp electric lime green dashed sweeping curved arrows tracing both knees pivoting side to side.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-worlds-greatest.webp` · 世界最伟大拉伸

- **动作 ID**：`wu-worlds-greatest` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-worlds-greatest.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "World's Greatest Stretch (Lunge + Thoracic Rotation)" (世界最伟大拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): rear hip flexor, front inner thigh/glute, and rotating thoracic upper back.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): supporting shoulder and core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 深弓步沉肘): Athlete in a long deep runner's lunge with right foot forward, rear left leg extended straight with knee off the floor, left hand planted on the floor, right elbow dropped low inside the front right ankle.
  - RIGHT PANEL (Pose 2 · 开胸举臂旋转): Keeping the left hand firmly grounded and hips low, athlete rotates the thoracic spine open toward the front right leg, reaching the right arm straight up toward the ceiling.
- Motion / tension arrow: Add a crisp electric lime green dashed wide upward sweeping arc arrow tracing the right arm opening to the ceiling.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-bw-bulgarian.webp` · 徒手保加利亚分腿蹲（找站距）

- **动作 ID**：`wu-bw-bulgarian` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-bw-bulgarian.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bodyweight Bulgarian Split Squat Stance Drill" (徒手保加利亚分腿蹲（找站距）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view.
- Equipment & environment: a simple low flat bench/chair behind, bodyweight only (NO dumbbells).
- Primary muscles (#a3e635 electric lime green): front working right quadriceps and right gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right ankle stabilizers and braced core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 站距起始): Athlete standing tall in a split stance with rear left instep resting lightly on the low bench behind, front working right foot planted firmly ahead, hands on hips.
  - RIGHT PANEL (Pose 2 · 徒手下蹲底部): Lowering smoothly into a balanced bodyweight Bulgarian split squat with front working thigh parallel to the floor, front knee aligned over toes, torso slightly leaned forward.
- Motion / tension arrow: Add a crisp electric lime green dashed downward vertical arrow beside the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-bw-hip-hinge.webp` · 徒手屈髋铰链

- **动作 ID**：`wu-bw-hip-hinge` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-bw-hip-hinge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bodyweight Hip Hinge Pattern Warm-Up" (徒手屈髋铰链).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: flat floor, bodyweight only (NO dumbbells).
- Primary muscles (#a3e635 electric lime green): hamstrings and gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): spinal erectors and braced abdominal core.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 站立中立): Athlete standing tall with feet hip-width apart, knees softly unlocked, hands resting gently at the hip creases (or across chest), spine completely neutral.
  - RIGHT PANEL (Pose 2 · 推髋铰链底): Pushing the hips cleanly straight backward while keeping shins near-vertical and back dead flat, torso hinged forward ~60 degrees feeling a strong hamstring stretch.
- Motion / tension arrow: Add a crisp electric lime green dashed horizontal backward arrow behind the pelvis.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-bw-single-glute-bridge.webp` · 徒手单腿臀桥激活

- **动作 ID**：`wu-bw-single-glute-bridge` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-bw-single-glute-bridge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bodyweight Single-Leg Glute Bridge Activation" (徒手单腿臀桥激活).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor, bodyweight only.
- Primary muscles (#a3e635 electric lime green): working right gluteus maximus and right hamstrings.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): braced abdominal core keeping ribs tucked.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 仰卧预备): Athlete lying supine on the mat with working right foot planted flat, non-working left leg bent and lifted off the floor, arms flat at sides, lower back neutral.
  - RIGHT PANEL (Pose 2 · 单腿顶髋夹臀): Driving through the working right heel to lift the hips straight up into a crisp shoulder-hip-knee bridge line with level pelvis and strong right glute squeeze.
- Motion / tension arrow: Add a crisp electric lime green dashed upward vertical arrow beneath the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-bw-reverse-lunge.webp` · 徒手后撤箭步蹲

- **动作 ID**：`wu-bw-reverse-lunge` ｜ **版式**：16:9 左右双格 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/wu-bw-reverse-lunge.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Bodyweight Reverse Lunge Warm-Up" (徒手后撤箭步蹲).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view.
- Equipment & environment: flat floor, bodyweight only (NO dumbbells).
- Primary muscles (#a3e635 electric lime green): front working right quadriceps and right gluteus maximus.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): core and hip/ankle stabilizers.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 直立准备): Athlete standing tall on flat floor with feet hip-width apart and hands resting lightly on hips.
  - RIGHT PANEL (Pose 2 · 后撤下蹲): Stepping the non-working left leg smoothly backward into a controlled reverse lunge: front working right shin stays near-vertical, back left knee hovers just above the floor, torso upright.
- Motion / tension arrow: Add a crisp electric lime green dashed backward-and-downward arrow tracing the rear stepping foot.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `wu-arm-shoulder-circles.webp` · 站姿大范围绕肩

- **动作 ID**：`wu-arm-shoulder-circles` ｜ **版式**：16:9 左右双格
- **收件箱命名**：`assets/anatomy-inbox/wu-arm-shoulder-circles.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Large Shoulder Circles Warm-Up" (站姿大范围绕肩).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 upper-body view.
- Equipment & environment: flat floor, bodyweight only.
- Primary muscles (#a3e635 electric lime green): deltoids and shoulder joint capsule mobility.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): middle/lower trapezius and chest.
- Layout: Side-by-side 2-panel horizontal composition split cleanly down the exact center by a thin subtle #27272a vertical hairline divider, with identical figure scale, camera distance, ground line, and equipment placement in both halves:
  - LEFT PANEL (Pose 1 · 前举上展): Athlete standing tall with ribs tucked, sweeping both arms smoothly forward and upward in a wide controlled shoulder circle.
  - RIGHT PANEL (Pose 2 · 后绕沉肩): Continuing the wide smooth arc backward and downward with chest open and shoulder blades gliding smoothly down away from the ears.
- Motion / tension arrow: Add symmetric electric lime green dashed wide circular arrows around both shoulders.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

---

## Batch 4 · 静态拉伸

### ✅ 已入库 `st-doorway-pec.webp` · 门框胸大肌 / 胸小肌拉伸

- **动作 ID**：`st-doorway-pec` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-doorway-pec.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Doorway Pectoralis Major & Minor Stretch" (门框胸大肌 / 胸小肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view.
- Equipment & environment: a clean minimalist vertical doorframe structure.
- Primary muscles (#a3e635 electric lime green): working right pectoralis major and right pectoralis minor only.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right anterior deltoid.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing at the side of a minimalist doorframe in a split stance, with ONLY the right forearm and palm braced against the right vertical door jamb, elbow bent 90 degrees at shoulder height. The left arm hangs relaxed at the side and does NOT touch the doorframe. Same-side right foot forward, torso gently stepping forward and rotating slightly away from the jamb, ribs tucked and shoulders down, to open the right chest.
- Motion / tension arrow: Add a crisp electric lime green dashed arrow showing the torso stepping forward and rotating away from the braced right arm.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-overhead-triceps.webp` · 过头肱三头肌拉伸

- **动作 ID**：`st-overhead-triceps` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-overhead-triceps.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Overhead Triceps Stretch" (过头肱三头肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: standing upright, no equipment.
- Primary muscles (#a3e635 electric lime green): stretching right triceps brachii (especially long head).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right upper latissimus edge.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing tall with ribs down, right arm raised overhead and elbow flexed deeply so the right hand reaches down between the shoulder blades; opposite left hand gently rests on the right elbow guiding a mild stretch.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle inward-downward arrow at the right elbow.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-cross-body-rear-delt.webp` · 交叉臂三角肌后束拉伸

- **动作 ID**：`st-cross-body-rear-delt` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-cross-body-rear-delt.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Cross-Body Posterior Shoulder Stretch" (交叉臂三角肌后束拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front 3/4 view.
- Equipment & environment: standing upright, no equipment.
- Primary muscles (#a3e635 electric lime green): working right posterior deltoid and posterior shoulder capsule.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right upper back/rhomboid.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing tall with depressed shoulders, bringing the straight working right arm horizontally across the chest while the opposite left forearm hooks gently above the right elbow to hug it closer to the chest without elevating the right shoulder.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle horizontal arrow pulling the right upper arm across the chest.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-child-pose.webp` · 婴儿式胸椎放松

- **动作 ID**：`st-child-pose` ｜ **版式**：16:9 单格特写
- **收件箱命名**：`assets/anatomy-inbox/st-child-pose.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Child's Pose Thoracic & Lat Stretch" (婴儿式胸椎放松).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): latissimus dorsi, thoracic spine extensors, and lower back decompression zone.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): shoulders and hips.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete kneeling on the mat with hips seated smoothly back toward the heels, torso folded forward resting low between the thighs, both arms reaching long straight ahead on the mat with palms flat and forehead resting softly down.
- Motion / tension arrow: Add two crisp electric lime green dashed lengthening arrows: one reaching forward at the hands and one settling backward at the hips.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-lat-hang-door.webp` · 单手抓杠 / 门框背阔肌拉伸

- **动作 ID**：`st-lat-hang-door` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-lat-hang-door.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Single-Arm Doorframe Lat Stretch" (单手抓杠 / 门框背阔肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 rear-side view.
- Equipment & environment: a clean minimalist vertical doorframe edge.
- Primary muscles (#a3e635 electric lime green): working right latissimus dorsi and right teres major.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right oblique side-line.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing beside a vertical doorframe, gripping the doorframe edge at shoulder-to-head height with the working right hand, then hinging and pushing the hips gently backward and slightly away to create a long C-curve stretch down the entire right lat and side body.
- Motion / tension arrow: Add a crisp electric lime green dashed curved arrow pulling the hips back and away from the gripping right hand.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-wall-bicep-forearm.webp` · 扶墙肱二头肌与前臂拉伸

- **动作 ID**：`st-wall-bicep-forearm` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-wall-bicep-forearm.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Wall Bicep & Forearm Flexor Stretch" (扶墙肱二头肌与前臂拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 front-side view beside a vertical wall.
- Equipment & environment: a clean minimalist vertical wall.
- Primary muscles (#a3e635 electric lime green): working right biceps brachii and right anterior forearm flexors.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right anterior chest/shoulder.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing sideways next to a wall with the straight working right arm extended behind at shoulder height, right palm pressed flat against the wall with fingers pointing backward/downward, torso rotated gently away from the wall.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle rotation arrow turning the chest slightly away from the wall.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-upper-back-hug.webp` · 抱膝团身上背 / 后束拉伸

- **动作 ID**：`st-upper-back-hug` ｜ **版式**：16:9 单格特写
- **收件箱命名**：`assets/anatomy-inbox/st-upper-back-hug.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Seated Upper-Back Rhomboid Protraction Stretch" (抱膝团身上背 / 后束拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.

BIOMECHANICS & COMPOSITION:
- Camera angle: 3/4 side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): rhomboids, middle trapezius, and upper-back posterior deltoids.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): thoracic spine extensors.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete seated on the floor mat with knees bent and feet flat, arms wrapped around behind/under the knees (or hands clasped forward), gently leaning back and rounding the upper thoracic spine to pull the shoulder blades wide apart.
- Motion / tension arrow: Add a crisp electric lime green dashed curved backward-expansion arrow across the rounded upper back.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-neck-upper-trap.webp` · 颈侧上斜方放松

- **动作 ID**：`st-neck-upper-trap` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-neck-upper-trap.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Seated/Standing Upper Trapezius Neck Side Stretch" (颈侧上斜方放松).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: front close-up view of upper body and shoulders.
- Equipment & environment: no equipment.
- Primary muscles (#a3e635 electric lime green): stretching right upper trapezius and right levator scapulae along the right side of the neck.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right side neck stabilizers.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete upright with the stretching right shoulder actively depressed downward (right hand reaching softly toward the floor/behind back), head tilted gently toward the opposite left shoulder while the left hand rests lightly on top of the head for mild guidance.
- Motion / tension arrow: Add two gentle electric lime green dashed arrows: one tilting the head softly left and one depressing the right shoulder down.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-half-kneeling-hip-flexor.webp` · 半跪髂腰肌拉伸

- **动作 ID**：`st-half-kneeling-hip-flexor` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-half-kneeling-hip-flexor.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Half-Kneeling Hip Flexor (Iliopsoas) Stretch" (半跪髂腰肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): stretching back left iliopsoas (hip flexor).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): left glute squeeze stabilizing the posterior pelvic tilt.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete in a crisp half-kneeling 90-90 stance with the stretching back left knee resting on the mat and front right foot flat ahead, pelvis tucked posteriorly (left glute squeezed, torso tall upright with zero lower-back arch), shifting gently forward to stretch the front of the back left hip.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle forward-tuck arrow at the pelvis.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-standing-quad.webp` · 站姿扶墙股四头肌拉伸

- **动作 ID**：`st-standing-quad` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-standing-quad.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Standing Wall-Supported Quadriceps Stretch" (站姿扶墙股四头肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view next to a vertical wall.
- Equipment & environment: clean vertical wall in front for one-hand light balance, flat floor.
- Primary muscles (#a3e635 electric lime green): stretching right quadriceps along the front of the right thigh.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): right hip flexor and standing left leg balance stabilizers.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete standing tall upright with left hand resting lightly on the wall for balance, right hand reaching back to gently hold the right ankle/instep drawing the right heel toward the glute, both knees aligned neatly together pointing straight down with neutral pelvis and zero lower-back arch.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle upward-back arrow guiding the right heel toward the glute.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-figure-4-glute.webp` · 仰卧 4 字梨状肌 / 臀肌拉伸

- **动作 ID**：`st-figure-4-glute` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-figure-4-glute.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Supine Figure-4 Piriformis & Glute Stretch" (仰卧 4 字梨状肌 / 臀肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: elevated 3/4 side view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): stretching right piriformis, right gluteus maximus, and right gluteus medius.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): relaxed lumbar spine flat on mat.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete lying flat on their back on the mat with head and lower back relaxed on the floor; stretching right ankle crossed over the opposite left knee in a Figure-4 shape, both hands threaded gently behind the left thigh drawing the legs smoothly toward the chest.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle arrow pulling the Figure-4 legs toward the chest.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-gentle-hamstring.webp` · 温和腘绳肌拉伸

- **动作 ID**：`st-gentle-hamstring` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-gentle-hamstring.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Supine Gentle Hamstring Stretch" (温和腘绳肌拉伸).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view on dark yoga mat.
- Equipment & environment: minimalist dark yoga mat on flat floor.
- Primary muscles (#a3e635 electric lime green): stretching right hamstrings (posterior thigh).
- Secondary / stabilizer muscles (#fb923c warm coral-orange): neutral unloaded lower back on mat.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Athlete lying flat on their back on the mat with non-working left knee bent and foot flat on the floor (protecting the lower back), stretching right leg raised upward toward ~75-85 degrees with knee softly unlocked, both hands gently supporting behind the right thigh.
- Motion / tension arrow: Add a crisp electric lime green dashed gentle arrow guiding the raised right thigh slightly closer to the torso.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-calf-gastroc.webp` · 靠墙直膝小腿拉伸（腓肠肌）

- **动作 ID**：`st-calf-gastroc` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-calf-gastroc.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Wall Straight-Knee Gastrocnemius Calf Stretch" (靠墙直膝小腿拉伸（腓肠肌）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view facing a vertical wall.
- Equipment & environment: clean minimalist vertical wall in front, barefoot on flat floor.
- Primary muscles (#a3e635 electric lime green): stretching back right gastrocnemius (upper calf) and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): front supporting leg.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Hands braced on the wall in a split lunge stance: stretching back right leg kept COMPLETELY STRAIGHT with right heel pressed flat into the floor and toes pointing strictly straight ahead, leaning hips gently forward toward the wall to stretch the upper calf.
- Motion / tension arrow: Add a crisp electric lime green dashed forward-lean arrow at the hips while the back heel stays anchored.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-calf-soleus.webp` · 靠墙屈膝小腿拉伸（比目鱼肌）

- **动作 ID**：`st-calf-soleus` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-calf-soleus.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Wall Bent-Knee Soleus Calf Stretch" (靠墙屈膝小腿拉伸（比目鱼肌）).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: pure side profile view facing a vertical wall.
- Equipment & environment: clean minimalist vertical wall in front, barefoot on flat floor.
- Primary muscles (#a3e635 electric lime green): stretching back right lower soleus and Achilles tendon.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): front supporting leg.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Hands braced on the wall in a shorter split stance: stretching back right KNEE actively BENT forward over the toes while keeping the right heel strictly glued flat to the floor to isolate the deep lower calf and Achilles.
- Motion / tension arrow: Add a crisp electric lime green dashed forward-downward arrow at the bent back knee over the grounded heel.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

### ✅ 已入库 `st-plantar-release.webp` · 手揉 / 轻滚足底筋膜

- **动作 ID**：`st-plantar-release` ｜ **版式**：16:9 单格特写 · 单侧严格高亮
- **收件箱命名**：`assets/anatomy-inbox/st-plantar-release.png`（或 `.jpg` / `.webp`）

```text
STYLE REFERENCE LOCK: Match the EXACT art style, pure solid charcoal-black #09090b background, matte dark graphite #2c2c34 faceless athletic silhouette, clean #52525b contour/joint line weight, muted slate-gray #71717a geometric equipment, and electric lime #a3e635 + coral-orange #fb923c anatomical muscle shading of the attached reference image(s).

Generate a 16:9 widescreen modern flat vector anatomical fitness diagram for "Plantar Fascia Ball Release Close-Up" (手揉 / 轻滚足底筋膜).

STRICT ART DIRECTION (must follow exactly):
- Pure solid charcoal-black background (#09090b), completely flat and clean, no gradients, no floor reflections, no clutter.
- Minimalist modern flat vector anatomical fitness illustration: faceless athletic human figure rendered in matte dark graphite (#2c2c34) with crisp subtle slate (#52525b) anatomical contour and joint lines, sleek dark athletic silhouette, completely smooth faceless head, zero photographic realism.
- Primary target muscles highlighted with vivid translucent electric lime green (#a3e635) anatomical muscle-fiber shading.
- Secondary / stabilizer muscles softly highlighted in warm coral-orange (#fb923c) at lower intensity.
- Clean geometric minimalist equipment lines in muted light slate gray (#71717a), and crisp electric lime green (#a3e635) dashed directional motion/tension arrows.
- ABSOLUTELY CRITICAL: ZERO text, ZERO labels, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
- STRICT UNILATERAL RULE: Highlight ONLY the primary working side's target muscles in electric lime green (#a3e635). Keep the non-working / support limb strictly matte dark graphite (#2c2c34) with NO lime green shading.

BIOMECHANICS & COMPOSITION:
- Camera angle: medial (inner side) close-up view of a single barefoot foot rolling on a small massage/tennis ball on the flat floor.
- Equipment & environment: a clean minimalist light-gray massage/tennis ball beneath the barefoot foot arch on the flat floor.
- Primary muscles (#a3e635 electric lime green): plantar fascia band along the underside of the foot arch.
- Secondary / stabilizer muscles (#fb923c warm coral-orange): lower heel and forefoot arch pad.
- Layout: Single centered 16:9 focal anatomical close-up composition (NO center split divider) giving maximum clarity to the held posture and muscle tension:
  - CENTER POSE: Single barefoot foot resting with gentle controlled downward pressure on top of a small round massage ball positioned under the medial plantar arch between the heel and the ball of the foot, toes relaxed.
- Motion / tension arrow: Add a crisp electric lime green dashed bidirectional horizontal arrow along the sole showing slow forward-and-back rolling.
- FINAL CHECK: Verify ZERO text, ZERO numbers, ZERO letters, ZERO watermarks anywhere in the image.
```

---

## 五、6 项精确复用映射（自动同步，无需单独生图）

| 动作位 | 复用目标图 | 当前状态 | 复用原因 |
| :--- | :--- | :---: | :--- |
| `wu-kneeling-ohp-light` | `kneeling-db-ohp.webp` | ✅ 已生效 | 与跪姿严格哑铃推举动作轨迹完全一致（50% 轻重量热身） |
| `wu-easy-pullup` | `pullup-bw.webp` | ✅ 已生效 | 与自重正手引体向上姿势完全一致（热身组） |
| `wu-one-arm-row-light` | `one-arm-supported-row.webp` | ✅ 已生效 | 与单臂哑铃支撑划船姿势完全一致（轻重量热身） |
| `pullup-bw--L4` | `weighted-pullup.webp` | ✅ 已生效 | D4 正手引体 L4 进阶即负重正手引体向上 |
| `wu-cat-cow` | `acute-cat-cow.webp` | ✅ 已生效 | 与四足猫牛式脊柱节段活动动作完全一致 |
| `wu-ankle-shortfoot` | `rehab-short-foot.webp` | ✅ 已生效 | 与短足训练足弓激活动作特写完全一致 |
