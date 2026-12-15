# BRIEF-douyin3 — 城市摩天楼 · 抖音小站版（lane/douyin3）

网页版已定版（用户：「可以了」）。现在按 **抖音小站 CLI（douyin-interact-bridge-cli）容器规范** 把同一款《城市摩天楼》盖楼游戏做成抖音互动内容（Feed 首屏 + 详情页真玩法）。

用户原话：「可以了 适配给了抖音小站cli了吗」；此前口径：「先做一个网页版的 我们再慢慢适配抖音cli」「不到mac上做」。

工作区 `/data/app/wt-skytower-douyin3`（分支 `lane/douyin3`）。只改 `douyin/` 与 `docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`、`docs/STATUS.md`；**不改 `web/`、不改 `docs/SPEC.md`**。**服务器上没有抖音 CLI**（`douyin-interact-bridge-cli` 只在离线的 Mac 上），本轮用 容器规范 + 本地静态服务 + Playwright 手机视口验收；`check/preview/upload` 留到 CLI 可用时由调度方补跑。

## 先读 / 先看

1. **容器规范**（权威）：`/data/app/hermes-home/skills/software-development/douyin-interactive-content/SKILL.md` —— 尤其 §5「容器硬规」与 §5.1/5.2/5.3：
   - 桥没有 `ctx.clip()`（写成封闭路径描边 / 矩形分段；`grep -rn '\.clip(' douyin/` 不得命中）；
   - Feed 与详情页**必须两个场景文件** `scenes/feed.js`、`scenes/detail.js`（共用逻辑抽 `shared/`，不要单文件 if 两套）；
   - Feed 只用独立单击（禁双击/长按/拖动），可点热区 ≥88×88，无业务弹窗；
   - 全程禁自由文本；坐标走模板 `pointer-coordinates.js`；首屏在 `dy.deferFeedReady()` 回调里置就绪；生命周期只注册 `dy.onLifecycleChange` 一处；DPR 上限压到 2；画布物理中轴居中（别被 avoidAreas 带偏）。
2. `docs/SPEC.md` 的玩法 §1（50/60 层阶段、完美/连击/住户、无命数、无限掉落、塔倒塌才结束）——**以当前 `web/` 的 R4 行为为准**（`main` 上的 `web/` 代码就是定版）。
3. `docs/refs/csmtl/shot1~4.png`（官方截图，美术真相）与 `docs/refs/frame-*.png`（视频高层阶段）。
4. `web/` 的源码（`game.js` / `art.js` / `main.js` / `type.css` / `index.html` 和测试），这是要移植的内核。

## 仓库里已有

`douyin/` 已放好 CLI 模板脚手架：`index.html`（已引用 SDK 与 `main.js` 模块入口）、`douyin-interact-bridge-sdk.js`、`pointer-coordinates.js`、`layer-cache.js`、`cloud-progress.js`、`.dy/dy.d.ts`、`fonts/`（NotoSansSC 子集）、`openplay.json`（`{"detailEntry":"scenes/detail.js"}`）。你要补 `package.json`（`"type":"module"`, `"scripts":{"test":"node --test tests/*.test.js"}`）、`main.js`、`scenes/feed.js`、`scenes/detail.js`、`shared/`、`tests/`、`playwright.config.mjs`、本地静态服务脚本（`scripts/serve.mjs`，端口 4311）。

## 移植做法（必须照做，不许"照着再实现一遍"）

- **逐字节复制内核**：把 `web/game.js`、`web/art.js`（以及需要的 `web/type.css` 字体/字形逻辑）用 `cp` 原样复制到 `douyin/shared/`（内容不改；若是经典脚本作用域，可让 `index.html` 在模块之前按顺序用 `<script src>` 加载，或包一层不改内容的薄壳，但游戏内核与绘制代码本身必须与 web 同源同字节）。
- 写 `scripts/sync-shared.mjs`：从 `web/` 单向同步到 `douyin/shared/` 并输出 `SHARED.sha256`；`node --test` 里断言两边同名文件 sha256 一致（不一致就失败并提示跑同步脚本）。
- 抖音端只写容器外壳：两场景（Feed 封面 + Detail 玩法）、`dy` 生命周期、安全区避让与物理中轴居中、云存档 `dy.loadArchive/saveArchive`（配 `cloud-progress.js`）+ localStorage 兜底、平台主按钮、DPR 上限 2、dev-only `?scene=detail` / `#detail` 与 `?floor=N` 钩子（不带参数时与容器内行为一致）。
- **Feed 首屏**：按官方截图的卡通风做一张完整封面（楼塔 + 吊钩 + 白云 + 城市剪影 + 伞降居民 + 标题「城市摩天楼」+ 单点 CTA「开始盖楼」热区 ≥88×88，只接受独立单击；不要自创多步骤/弹窗）。点它进详情页。
- **Detail 玩法**：完整 R4 玩法（点屏松钩、完美/连击/住户伞降、无命数可无限掉落、塔倒塌才结束→结算→重开 <300ms、50/60 层阶段与大字、暂停/帮助/音乐音效）。触控：轻点画面任意处松钩（热区天然整屏）。
- 美术沿用 web 定版（扁平卡通矢量、官方截图配色/布局），Feed 与 Detail 同一套视觉与字体。

## 验收（自己跑完，命令与真实数字写进 `docs/REPORT-douyin.md`）

- `cd douyin && npm test` 全绿（零外部依赖）：内核规则断言（复用/搬 web 的测试并补容器断言）+ **shared sha256 与 web 一致** + 零 `ctx.clip(` + 运行时零外链 + 中轴居中/热区 ≥88/Feed 只单击等静态与单测断言。
- `scripts/serve.mjs` 起 4311 → Playwright（`/tmp/skytower-pw/node_modules` 可软链 `node_modules`，`workers:1`，`--repeat-each=3` 全绿，console 无 error）：
  - `http://127.0.0.1:4311/?scene=detail` 390×844：无白屏、canvas 非空像素占比高、真实点击盖到 ≥10 层、`?floor=49/59/60` 阶段断言、无限掉落不结束、落偏累计→倒塌→结算→重开 <300ms；
  - 无参数打开：Feed 首屏渲染正常、只接受独立单击（长按/拖回原点不触发）、单击进入详情页；
  - 性能 5s `TaskDuration` ≤ 3.0s（或按容器口径给出实测数字）。
- `grep -rn 'https\?://' douyin/` 运行时零外链（sdk 文件除外）；`grep -rn '\.clip(' douyin/` 零命中。
- 交付：`git add -A && git commit`（作者 Yuting Wang <yw4554@nyu.edu>，不加 co-author）→ `git push -u origin lane/douyin3`；不合并 main、不部署、不 upload/publish；`docs/REPORT-douyin.md` 顶部写 `DONE sha=<HEAD>`。
