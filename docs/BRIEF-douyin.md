# BRIEF-douyin — Skytower 抖音小站版（lane/douyin）

你是本条车道的执行器。工作区在服务器上：`/data/app/wt-skytower-douyin`（git worktree，分支 `lane/douyin`）。你**只能改 `douyin/` 目录**（以及 `docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`、`docs/STATUS.md` 里的 douyin 行）；**不要碰 `web/`**，不要改 `docs/SPEC.md`。

## 先读（顺序别乱）

1. 容器规范：`/data/app/hermes-home/skills/software-development/douyin-interactive-content/SKILL.md`（§5「容器硬规」必读：桥没有 `ctx.clip()`；Feed/detail 必须两个场景文件；Feed 只用独立单击、可点区域 ≥88×88、无业务弹窗；全程禁自由文本；坐标走 `pointer-coordinates.js`；首屏 `dy.deferFeedReady()`；生命周期只注册 `dy.onLifecycleChange`；安全区避让但以画布物理中轴居中；DPR 上限 2）。服务器上没有抖音 CLI（Mac 离线），CLI 的 `check`/`preview` 由调度方后续补跑；你不能靠它，改用浏览器实跑验收。
2. `docs/SPEC.md`（全部，尤其 §1 已定死、§2 执行器决定、§4 验收）。
3. `docs/refs/`：`ref-gameplay.mp4`、`contact-2fps.jpg`、`frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png` —— 唯一视觉风格真相（像素风、黄边蓝窗的黄色楼房块平台、带红帽/红披风的小人、50 层深蓝+云/雁阵/小飞机、60 层渐变暗紫+星星+双层大客机+平台摇晃骤增、黄色粗体黑边「50层」「60层」大字、右上角三个像素按钮）。用工具自己看图/抽帧，别猜。

## 仓库里已有

`douyin/` 已放好 CLI 模板脚手架（从线上已验证的抖音小站工程复制）：`index.html`、`douyin-interact-bridge-sdk.js`、`pointer-coordinates.js`、`layer-cache.js`、`cloud-progress.js`、`.dy/dy.d.ts`、`fonts/`（NotoSansSC 子集）、`openplay.json`（`{"detailEntry":"scenes/detail.js"}`）。你要新建：`main.js`（入口，模块脚本，`<script type="module" src="main.js">` 已经在 index.html 里）、`scenes/feed.js`、`scenes/detail.js`、以及 `shared/` 下你自己的游戏模块；**补 `package.json`**：`{"name":"skytower-douyin","private":true,"type":"module","scripts":{"test":"node --test tests/*.test.js"}}`。可以参考 `cloud-progress.js` / `layer-cache.js` 的用法（用 `dy.loadArchive/saveArchive` 云档 + localStorage 兜底）。

## 本轮目标

把 SPEC §1 的游戏做成**抖音小站互动内容**（竖屏，Feed 首屏 + 详情页真玩法两段式）：

- 玩法与视觉口径同 SPEC §1（你独立实现，不等 web 版）：向上跳/攀、黄色楼房块平台、层数计数、50 层深蓝+云/雁阵/小飞机、60 层渐变暗紫+星星+双层大客机+摇晃骤增、「50层」「60层」大字、右上角音乐/音效/主菜单像素按钮、底部道具/得分、像素小人。
- 操作、失败条件、手感、生成曲线、道具、音效按 SPEC §2 **你自己定**，写进 `docs/DESIGN-douyin.md` 并附理由。触屏操作优先、大热区；Feed 只用独立单击。
- dev-only 入口：URL 带 `?scene=detail` 或 `#detail` 时浏览器直进详情页，不带参数时与容器内完全一致。提供测试钩子（如 `?floor=N`）便于验收阶段切换。
- 反过来自查一遍：逻辑死路、平台不可达、60 层以后不可能通关、按钮热区掉进 `avoidAreas`、画面偏左、帧率卡等，修掉写进 REPORT。
- 素材零外链；素材全部进仓库（程序化绘制或离线烘焙 PNG/WAV）。

## 验收（自己跑完，命令与真实输出写进 `docs/REPORT-douyin.md`）

- `cd douyin && npm test`（node --test，零外部依赖）覆盖：平台可达性、50/60 层阶段阈值与过渡、摇晃幅度在 60 层显著增大、计数/分数/失败重置、存档。
- 本地静态服务（端口 **4311**，如自己写个 node 静态服务器脚本 `scripts/serve.mjs` 或 `npx http-server`）+ Playwright（`@playwright/test` 作 devDependency，`workers: 1`）：
  - `http://127.0.0.1:4311/?scene=detail&floor=N` 在 390×844 视口：无白屏、canvas 非空像素占比高、console 无 error、真实输入能玩到 ≥10 层；`floor=49/59/60` 阶段断言；失败→重开 <300ms；`--repeat-each=3` 稳定全绿。
  - 无 `?scene` 参数：Feed 首屏渲染正常、单击可进详情。
- `grep -rn 'https\?://' douyin/`：运行时资源不得命中外链（`douyin-interact-bridge-sdk.js` 除外）。
- `grep -rn '\.clip(' douyin/`：运行时绘制代码不得用 `ctx.clip`。
- 零 `ctx.clip()`、Feed/detail 两文件、热区 ≥88×88、坐标走 `pointer-coordinates.js`、首屏 `dy.deferFeedReady()`。

## 交付方式

- 全绿后：`git add -A && git commit`（作者用仓库已配置身份 Yuting Wang <yw4554@nyu.edu>，不要加 co-author）→ `git push -u origin lane/douyin`。
- **不要 upload / publish / 投稿**。不要合并 main，不要部署。
- 最后在 `docs/REPORT-douyin.md` 顶部写一行 `DONE sha=<你的 HEAD>`。
