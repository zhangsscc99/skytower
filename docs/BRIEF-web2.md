# BRIEF-web2 — Skytower 网页版视觉还原轮（lane/web2）

用户原话（2026-12-15，看到第一版之后）：
> 怎么做那么差呀 让它看视频理解了吗

也就是说：**第一版没吃透参考视频**。这一轮唯一目标 = 真正看视频 → 把视觉还原到参考视频的样子。

工作区 `/data/app/wt-skytower-web2`（分支 `lane/web2`）。只改 `web/` 与 `docs/DESIGN-web.md`、`docs/REPORT-web.md`、`docs/REF-ANALYSIS-web.md`；**不碰 `douyin/`，不改 `docs/SPEC.md`**。现有 `web/` 是第一版实现（功能/测试都在），在它上面改，不要推倒重写引擎。

## 第 1 步（必须真的做，不许跳）：逐帧看参考

参考素材都在 `docs/refs/`：
- `ref-gameplay.mp4`（16s 参考实况）
- `seq/ref-01.png … ref-32.png`：2fps 抽帧，已裁出游戏画面区域（582×312）；`seq/ref-01-2x.png` 是 2 倍最近邻放大版
- `frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png`、`contact-2fps.jpg`

用你的看图工具**实际查看**至少这些关键帧：`seq/ref-02.png`(≈1s) `ref-07.png`(≈3.5s) `ref-13.png`(≈6s) `ref-19.png`(≈9.5s) `ref-23.png`(≈11.5s) `ref-27.png`(≈13.5s) `ref-31.png`(≈15.5s)，需要时自己用 ffmpeg 再抽更细的帧。

产出 `docs/REF-ANALYSIS-web.md`，每条都必须指到具体帧号：
1. **界面元素清单**：参考画面里到底有哪些 UI（位置、大小占比、形状、字体观感、颜色）；逐个对照我们第一版：多了什么、少了什么、哪里不一样。
2. **比例尺**：以画面里角色身高为 1，量平台宽/高、窗格、飞机、云、雁、星星的像素尺寸与间距，以及「50层」大字的高度和位置（用像素估算或直接量）。
3. **色板**：从参考帧采样——各阶段天空上下色、平台黄边/窗蓝色、角色各部位色、大字黄色。给十六进制，注明取自哪帧。
4. **玩法读解**：从连续帧里看出角色怎么跳（谁在动、平台动不动、镜头怎么跟）。

## 第 2 步：按 REF-ANALYSIS 重做视觉（风格统一 + 对齐参考）

- **UI 以参考为唯一真相**：参考里有的元素必须有（层数计数、黄色「50层」「60层」大字、右上角三个像素按钮等）；参考里没有的（如 BEST/区域名标签/中央横幅/左下大面板/右下大框等）不要自己堆，功能入口收进参考已有的菜单按钮。整体改成**统一像素风 UI**（像素字体、像素边框/切角/阴影），不要"像素场景 + 矢量无衬线 UI"两张皮。
- 平台/角色/飞机/云/星/大字提示的比例与像素尺度对齐第 1 步量出来的数；配色用采样值；角色至少不要比参考里小。
- 天空层次、摇晃/倾斜表现、阶段过渡观感对齐参考帧。
- 操作手感保持能玩（可以保留触屏/键鼠两套，但画面上的提示与按钮按参考精简）。

## 第 3 步：并排对照自查（至少 2 轮）

- 在 `docs/` 出并排对照图：`compare-50.png`（参考≈50 层帧 vs 我们 `?floor=50` 截图，同高并排）与 `compare-60.png`（参考≈60+ 层帧 vs 我们 `?floor=60`）。截图用 390×844 手机视口、真实渲染。
- 自己看图，把还差的地方列出来（`docs/REF-ANALYSIS-web.md` 末尾"对照记录"），改一轮再截图，至少走 2 轮；每轮写清改了什么、差距缩小在哪。

## 验收（自己跑完，结果写进 `docs/REPORT-web.md`）

- `cd web && npm test` 全绿；`npx playwright test --config=playwright.config.mjs --repeat-each=3` 全绿（端口 4310，`workers: 1`；playwright 在 `/tmp/skytower-pw/node_modules` 可直接 `ln -s` 过来），console 无 error；性能 5s TaskDuration ≤ 3.0s；`grep -rn 'https\?://' web/` 运行时零外链。
- 交付：`git add -A && git commit`（作者 Yuting Wang <yw4554@nyu.edu>，不加 co-author）→ `git push -u origin lane/web2`；不合并 main、不部署；`docs/REPORT-web.md` 顶部保留/更新 `DONE sha=<HEAD>`。
