# BRIEF-douyin — Skytower 抖音小站版（lane/douyin）

你是本条车道的执行器，工作区是这个 git worktree 的根目录，当前分支 `lane/douyin`。你**只能改 `douyin/` 目录**（以及 `docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`，和 `docs/STATUS.md` 的 douyin 行）；**不要碰 `web/`**，不要改 `docs/SPEC.md` 第 1 节。

## 先读（顺序别乱）

1. Mac 上随包规范：`~/.agents/skills/douyin-interact-bridge-skill/SKILL.md`，再按需读 `references/canvas2d.md`、`references/container.md`、`references/dy.md`。容器硬规（Feed 只用独立单击、禁自由文本、桥没有 `ctx.clip()`、两个场景文件、主按钮、安全区、DPR 上限 2、`dy.deferFeedReady()` 等）以它为准。
2. `docs/SPEC.md`（全部，尤其 §1 已定死、§2 执行器决定、§4 验收）。
3. `docs/refs/`：`ref-gameplay.mp4`、`contact-2fps.jpg`、`frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png` —— 唯一视觉风格真相（像素风、黄色楼房块平台、小人、50 层深蓝+云/雁阵/小飞机、60 层渐变暗紫+星星+双层大客机+平台摇晃骤增、黄色「50层」「60层」大字）。自己看图，别猜。

## 仓库里已有

`douyin/` 已经是 `douyin-interact-bridge-cli template --engine canvas` 生成的模板（含 `scenes/feed.js`、`scenes/detail.js`、`dy` SDK、`pointer-coordinates.js`、字体等）。**模板没有 `package.json`**，你补上：`{"scripts":{"test":"node --test"}}`（需要时加 `"type":"module"`，以模板实际模块风格为准）。所有 CLI 调用一律 `env -u NODE_CHANNEL_FD`。

## 本轮目标

把 SPEC §1 的游戏做成**抖音小站互动内容**（竖屏，Feed 首屏 + 详情页真玩法两段式）：

- 玩法与视觉口径与 web 版一致（你按 SPEC + refs 自己实现，不要等 web 版；抖音容器优先、触屏操作按容器规范，Feed 只用独立单击且热区 ≥88×88）。
- 操作、失败条件、手感、生成曲线、道具、音效、是否用 Blender（Mac `/Applications/Blender.app/Contents/MacOS/Blender`，可选，用了就提交脚本与产物）按 SPEC §2 你自己定，写进 `docs/DESIGN-douyin.md` 并附理由。
- dev-only 入口：URL 带 `?scene=detail` 或 `#detail` 时浏览器直进详情页，不带参数时与容器内完全一致。并提供测试钩子（如 `?floor=N`）便于验收阶段切换。
- 反过来自查一遍：有没有逻辑死路、平台不可达、60 层以后不可能通关、按钮热区掉进 `avoidAreas`、画面偏左等。
- 素材零外链；素材全部进仓库（程序化绘制或离线烘焙 PNG/WAV）。

## 验收（你自己跑完，命令与真实输出写进 `docs/REPORT-douyin.md`）

- `env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check . --json > /tmp/skytower-chk.json 2>/tmp/skytower-chk.err` → `ok:true` 且 `errors` 为空（先落文件再解析）。
- `preview . --no-open`（`nohup … > /tmp/skytower-preview.log 2>&1 &`）→ 首屏就绪、无白屏、画面有变化。
- `node --test`（不传目录参数）覆盖：平台可达性、50/60 层阶段阈值与过渡、摇晃幅度在 60 层显著增大、计数/分数/失败重置、存档。
- 浏览器里以 390×844 手机视口 + `?scene=detail` 实跑：非空像素占比、无 console error、能实际操作。

## 交付方式

- 全绿后：`git add -A && git commit`（作者用本仓库已配置的身份，不要加 co-author）→ `git push -u origin lane/douyin`。
- **不要 upload / publish / 投稿**（投稿必须用户明说并审文案标签）。不要合并 main，不要部署。
- push 报 `failed to get/store: -25308` 之类时以 `git ls-remote origin lane/douyin` 为准。
- 最后在 REPORT 顶部写一行 `DONE sha=<你的 HEAD>`。
