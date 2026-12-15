# BRIEF-douyin4 — 抖音小站版过 CLI 校验（lane/douyin4）

R5 已经把《城市摩天楼》移植到 `douyin/`（Feed+Detail、shared 与 web 同源），浏览器验收全绿。现在发现**服务器上其实有抖音小站 CLI**：`/root/.local/bin/douyin-interact-bridge-cli`（v1.2.0，linux/amd64）。第一步先纯跑 CLI `check`，有 2 个硬错必须修到 `ok:true` 且 `errors` 为空，然后跑 `preview` 自检。

工作区 `/data/app/wt-skytower-douyin4`（分支 `lane/douyin4`，从 `lane/douyin3` 切出）。只改 `douyin/`、`docs/DESIGN-douyin.md`、`docs/REPORT-douyin.md`、`docs/STATUS.md`；**不改 `web/`、`docs/SPEC.md`**。所有 CLI 调用带 `env -u NODE_CHANNEL_FD`，习惯加 `--json`，参数不确定先 `--help-json`；`check` 输出先落文件再解析。

## 已知的 CLI 硬错（我自己跑 `douyin-interact-bridge-cli check . --json` 得到，rc=5）

1. `common.runtime-audio`：`scenes/detail.js:16` 与产物 chunk 里有运行时音频生成（`createOscillator`）。fix：**构建前离线渲染音效/音轨成包内 44.1kHz MP3**，运行时按事件播放音频文件/已解码缓冲，保留暂停、循环、切页行为。顺带清掉 `common.native-audio-param` 警告（`AudioParam.setValueAtTime / exponentialRampToValueAtTime` 在 dy 上下文真机可能缺失）——优先在构建期离线渲染；若保留调度必须 `typeof` 探测 + `.value` 回退。
2. `api.member`：`dy.createCanvas().addEventListener` —— 当前 SDK 对象合同未开放此操作（被转换进 `dy-web-chunks/index.js`）。按 SDK 合同改：不要给 `dy.createCanvas()` 返回的画布对象挂 `addEventListener`；用 SDK 开放的宿主事件（如 `dy.onTouchStart/onTouchMove/onTouchEnd` 等，以 CLI 自带的 sdk 合同/`--help-json` 与已有可用工程例如 `/data/app/untangle/repo/douyin/`、`/data/app/xmas-card/repo/douyin/` 的写法为准）+ `pointer-coordinates.js` 做坐标换算；保留能力探测与降级。

也看一眼其它 warnings（`h5.local-storage`、`h5.legacy-sdk`、`runtime-coverage` 等）：`warnings` 里命中 `dy-web-chunks/` 的条目属平台侧静态告警忽略即可；能顺手修的小问题（如 `SHARED.sha256` 样本文件被报未知类型可移出包目录）就修，但以 `ok:true` 且 `errors` 为空为唯一硬门槛。内存里的音频/osc 相关做法（原 web 版是 WebAudio 合成）：音效改为离线渲染 mp3（可以用 node 脚本/ffmpeg/python 生成，产物与生成脚本都进仓库），BGM 同样；保持离线合成、零外链。

## 验收（全部自己跑，命令与真实输出写进 `docs/REPORT-douyin.md`）

1. `cd douyin && env -u NODE_CHANNEL_FD douyin-interact-bridge-cli check . --json > /tmp/dy4-chk.json 2>/tmp/dy4-chk.err` → **`ok:true` 且 `errors` 为空**（贴出真实 ok/errors 数）。
2. `preview . --no-open`：按规范用 `nohup … > /tmp/dy4-preview.log 2>&1 &` 起（常驻），读日志确认首屏就绪、无白屏、画面有变化；如果 CLI 需要登录/授权导致跑不了，把真实报错写进 REPORT 并说明。
3. 既有验证不能退化：`cd douyin && npm test` 全绿（含 shared sha256 与 web 一致、零 `ctx.clip(`、零外链）；如果为离线音频改了 shared/ 同步来源，同步脚本与 sha256 一起更新（`web/` 不许动 → 音频若必须改，把离线渲染放在 `douyin/scripts/` 的输出资源里，shared 同步的仍是 web 同源文件；若确实必须改 shared，就在 REPORT 说明冲突并停手等我决定）。
4. Playwright E2E 仍全绿（4311，`workers:1`，`--repeat-every` 用 `--repeat-each=3`）。
5. 交付：`git add -A && git commit`（作者 Yuting Wang <yw4554@nyu.edu>，不加 co-author）→ `git push -u origin lane/douyin4`；不合并 main、不部署、不 upload/publish；`docs/REPORT-douyin.md` 顶部更新 `DONE sha=<HEAD>`。
