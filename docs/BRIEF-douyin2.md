# BRIEF-douyin2 — Skytower 抖音小站版视觉还原轮（lane/douyin2）

用户原话（2026-12-15，看到第一版之后）：
> 怎么做那么差呀 让它看视频理解了吗

也就是说：**第一版没吃透参考视频**。这一轮唯一目标 = 真正看视频 → 把视觉还原到参考视频的样子，同时保持抖音容器硬规。

工作区 `/data/app/wt-skytower-douyin2`（分支 `lane/douyin2`）。只改 `douyin/` 与 `docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`、`docs/REF-ANALYSIS-douyin.md`；**不碰 `web/`，不改 `docs/SPEC.md`**。现有 `douyin/` 是第一版实现（功能/测试都在），在它上面改，不要推倒重写引擎。容器硬规仍看 `/data/app/hermes-home/skills/software-development/douyin-interactive-content/SKILL.md` §5（无 `ctx.clip()`、两场景文件、Feed 只单击且热区 ≥88×88、禁自由文本、中轴居中、DPR≤2、`dy.deferFeedReady()`）。

## 第 1 步（必须真的做，不许跳）：逐帧看参考

参考素材都在 `docs/refs/`：
- `ref-gameplay.mp4`（16s 参考实况）
- `seq/ref-01.png … ref-32.png`：2fps 抽帧，已裁出游戏画面区域（582×312）；`seq/ref-01-2x.png` 是 2 倍最近邻放大版
- `frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png`、`contact-2fps.jpg`

用你的看图工具**实际查看**至少这些关键帧：`seq/ref-02.png`(≈1s) `ref-07.png`(≈3.5s) `ref-13.png`(≈6s) `ref-19.png`(≈9.5s) `ref-23.png`(≈11.5s) `ref-27.png`(≈13.5s) `ref-31.png`(≈15.5s)，需要时自己用 ffmpeg 再抽更细的帧。

产出 `docs/REF-ANALYSIS-douyin.md`，每条都必须指到具体帧号：
1. **界面元素清单**：参考画面里到底有哪些 UI（位置、大小占比、形状、字体观感、颜色）；逐个对照我们第一版：多了什么、少了什么、哪里不一样。
2. **比例尺**：以画面里角色身高为 1，量平台宽/高、窗格、飞机、云、雁、星星的像素尺寸与间距，以及「50层」大字的高度和位置。
3. **色板**：从参考帧采样——各阶段天空上下色、平台黄边/窗蓝色、角色各部位色、大字黄色。给十六进制，注明取自哪帧。
4. **玩法读解**：从连续帧里看出角色怎么跳（谁在动、平台动不动、镜头怎么跟）。

## 第 2 步：按 REF-ANALYSIS 重做视觉（风格统一 + 对齐参考）

- **UI 以参考为唯一真相**：参考里有的元素必须有（层数计数、黄色「50层」「60层」大字、右上角三个像素按钮等）；参考里没有的（如 BEST/区域名标签/中央横幅/大 HUD 面板/底部三枚巨大按键等）不要堆；抖音侧可以从触屏可用性出发保留必要的触控按钮，但必须做成参考那种像素风小控件、不占大半个屏幕。整体统一像素风 UI（像素字体、像素边框/切角/阴影），不要"像素场景 + 矢量无衬线 UI"两张皮。
- 平台/角色/飞机/云/星/大字提示的比例与像素尺度对齐第 1 步量出来的数；配色用采样值；角色至少不要比参考里小。
- 天空层次、摇晃/倾斜表现、阶段过渡观感对齐参考帧；Feed 首屏同样按参考风格。

## 第 3 步：并排对照自查（至少 2 轮）

- 在 `docs/` 出并排对照图：`compare-50.png`（参考≈50 层帧 vs 我们 `?scene=detail&floor=50` 截图，同高并排）与 `compare-60.png`（参考≈60+ 层帧 vs 我们 `?scene=detail&floor=60`）。截图用 390×844 手机视口、真实渲染。
- 自己看图列出还差的地方（`docs/REF-ANALYSIS-douyin.md` 末尾"对照记录"），改一轮再截图，至少走 2 轮；每轮写清改了什么、差距缩小在哪。

## 验收（自己跑完，结果写进 `docs/REPORT-douyin.md`）

- `cd douyin && npm test` 全绿（`node --test tests/*.test.js`，现有 8 项 + 你新增的视觉/像素约束断言）；`npx playwright test --repeat-each=2` 全绿（playwright 在 `/tmp/skytower-pw/node_modules` 可直接 `ln -s` 过来；本地服务端口 4311）。
- 容器硬规自查仍全过（零 `ctx.clip()`、外链零命中、热区 ≥88×88、中轴居中、Feed 单击进详情）。
- 交付：`git add -A && git commit`（作者 Yuting Wang <yw4554@nyu.edu>，不加 co-author）→ `git push -u origin lane/douyin2`；不合并 main、不部署、不 upload/publish；`docs/REPORT-douyin.md` 顶部保留/更新 `DONE sha=<HEAD>`。
