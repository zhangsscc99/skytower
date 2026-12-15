# BRIEF-douyin5 — 公网预览的 dev 直入详情钩子（lane/douyin5）

合并部署后调度方线上复核发现：`https://openfolio.uk/skytower-dy/?scene=detail` 进不去详情页——`main.js` 第 9 行把 `local` 限定成 `localhost / 127.0.0.1 / [::1]`，于是公网域名下 `preview=false`、`?scene=detail / #detail / ?floor=` 全部失效，手机浏览器打不开玩法（只能看到 Feed，而浏览器里没有宿主主按钮点了没反应）。容器规范要求「抖音侧 dev-only 入口：URL 带 `?scene=detail` 或 `#detail` 时浏览器直进详情页；不带参数时与容器内行为完全一致」。

工作区 `/data/app/wt-skytower-douyin5`（分支 `lane/douyin5`）。只改 `douyin/`、`docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`、`docs/STATUS.md`；**不改 `web/`、`docs/SPEC.md`**。

## 要改什么

- 把「浏览器预览（无宿主）」的判定从 hostname 白名单改成**不依赖域名**：只要 URL 带 `?scene=detail`、`#detail` 或 `?floor=` 就进浏览器预览（直达详情页 / 按 floor 起步），并据此开启 `window.skyline` 调试钩子与 pointer 输入回退；**不带参数**时行为保持与容器一致（Feed 首屏，等宿主生命周期/主按钮切详情）。容器真机（宿主注入 `dy.onLifecycleChange` 带 `scene`）的现有路径不能坏：宿主给出 scene 时以宿主为准。
- 确认带上这些参数时 `app.preview`/输入回退逻辑自洽（详情页触摸/鼠标都能点屏松钩）。
- 修完把以下全部重跑，结果写进 `docs/REPORT-douyin.md`（顶部 `DONE sha=<HEAD>`）：
  1. `cd douyin && env -u NODE_CHANNEL_FD douyin-interact-bridge-cli check . --json > /tmp/dy5-chk.json 2>/dev/null` → `ok:true` 且 `errors` 为空（必须仍然过）。
  2. 建议再跑一次 `preview . --no-open`（`nohup`/`setsid` 起、日志在 `/tmp/dy5-preview.log`；模拟器地址要用浏览器打开完成自检 → 日志出现「✔ 预览自检通过」；跑完杀掉进程）。
  3. `npm test` 全绿（新增断言：非 localhost 域名下（模拟 location.hostname='openfolio.uk'）带 `?scene=detail` 会进入详情、不带参数仍是 Feed）；`npx playwright test --workers=1 --repeat-each=2` 全绿（node_modules 可软链 `/tmp/skytower-pw/node_modules`，结束后 `unlink node_modules`）。
- 交付：`git add -A && git commit`（作者 Yuting Wang <yw4554@nyu.edu>，不加 co-author）→ `git push -u origin lane/douyin5`；不合并 main、不部署、不 upload/publish。
