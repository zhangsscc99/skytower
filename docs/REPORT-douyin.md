DONE sha=2eabe61f164ce98ce4e44cefdc4a252dbd6d5fcf

# 城市摩天楼 · 抖音小站版 CLI 验收

`lane/douyin4`，2026-12-15，Linux amd64。首行指向完成全部验收的实现提交。沿用 R5 的两次提交方式，随后只提交报告与状态，避免把提交自身的 SHA 写入该提交。可用 `git diff HEAD^ HEAD -- douyin/` 核实交付代码一致。[设计说明](DESIGN-douyin.md) 记录适配方式。

## 抖音小站CLI 校验

在仓库根目录进入 `douyin/`，下文命令均在此目录执行。首次原样执行和修复后复测使用同一命令，先落盘再读取。初次 JSON 另存为 `/tmp/dy4-initial.json`。

```sh
cd douyin
env -u NODE_CHANNEL_FD douyin-interact-bridge-cli check . --json > /tmp/dy4-chk.json 2>/tmp/dy4-chk.err
echo $?
node -e 'const r=require("/tmp/dy4-chk.json"); console.log(r.ok, r.errors.length, r.warnings.length, r.product_bytes)'
```

初次 rc=5，`ok:false`，2 个错误为 `common.runtime-audio` 和 `api.member`。最终 rc=0，输出 `true 0 10 539605`。CLI v1.2.0 返回 **`"ok": true`、`"errors": []`，错误数 0**。容器探针 `status=passed`、`ready_7001=true`，Feed 4 帧，详情 3 帧，2D 绘制 1856 次。代码指纹 `d38e7034e8c597991daa46ecd1dae7ad909a095d9747f3db62018072879218d4`。

- 音频全部预制，详情按事件复用包内播放器，无运行时合成、AudioParam 调度或远程音源。SDK 四组触摸事件与浏览器窗口指针回退互斥，坐标经 `pointer-coordinates.js` 进入安全区判断。
- 原始两项解决后，启动探针又依次报只读 `document.fonts.addEventListener`、`drawImage.arguments[0].classList.add` 和 `fill.arguments[0].addPath`。同步脚本从原画笔生成适配版 `paint.js`，去掉字体事件依赖，使用 SDK 离屏画布和直接路径绘制。`shared/`、`web/`、`docs/SPEC.md` 与分支起点一致。
- 余下 10 条警告中，`h5.dom-size`、`h5.local-storage` 和 `perf.three-canvas-todataurl` 各 1 条命中浏览器测试的尺寸取样、存档夹具和截图。5 条 `api.escape` 来自转换产物的跨函数传参。另有 `h5.legacy-sdk` 1 条，业务入口使用全局 `dy`，以及 `container.canvas2d-gradient-alpha-bleed` 1 条，原生渐变透明度需真机确认。音频、未知文件类型和启动覆盖告警已消失。

## 构建与单测

Node v24.5.0，FFmpeg 6.1.1。生成脚本和 MP3 均已纳入版本控制。需重新生成时先执行前两条命令，再跑校验与预览。

```sh
npm run render-audio
npm run sync
npm test
sha256sum -c SHARED.sha256.txt
for f in audio/*.mp3; do
  ffprobe -v error -select_streams a -show_entries stream=codec_name,sample_rate,channels,duration -of csv=p=0 "$f"
  cmp "$f" ".douyin-interact-bridge-cli/build/$f" || exit 1
done
```

`tests 26`、`pass 26`、`fail 0`、`skipped 0`。原 23 项涵盖规则、手势、SDK 生命周期、云档、共享哈希、业务运行时代码零外链与零 `.clip(`。新增 3 项覆盖画笔生成一致性、宿主多点触控与重复事件、音频复用及中断恢复。清单仅改扩展名，三行输出如下。

```text
shared/game.js: OK
shared/art.js: OK
shared/type.css: OK
```

六份文件与转换产物逐字节相同。按文件名字母顺序，ffprobe 输出如下，依次为倒塌、打开音效、落地、配乐、完美、松钩。

```text
mp3,44100,1,1.593469
mp3,44100,1,0.156735
mp3,44100,1,0.339592
mp3,44100,1,5.146122
mp3,44100,1,0.496327
mp3,44100,1,0.130612
```

## CLI 无头预览

首次无头浏览器启动报 `Chrome 已结束: Target.createTarget: EOF`。本机以 root 运行，Chrome 直接启动提示 `Running as root without --no-sandbox is not supported`。用临时脚本为本地自检的隔离会话传入参数。编辑测试后曾触发旧产物保护，已重新 check。首次操作断言误用整页截图坐标，音效开关已切换但断言超时。改用 390×844 画布的实际按键文字区域后复测。

```sh
S=/root/.agents/skills/douyin-interact-bridge-skill
B=$(env -u NODE_CHANNEL_FD bash "$S/scripts/web-preview.sh" selftest-browser)
printf '#!/bin/sh\nexec "%s" --no-sandbox "$@"\n' "$B" > /tmp/dy4-chrome
chmod 700 /tmp/dy4-chrome
export DOUYIN_PREVIEW_HEADLESS=/tmp/dy4-chrome
python3 - <<'PY'
import json
steps=[]
def tap(id,x,y,region=(.42,.39,.16,.16,.25)):
    a,b,w,h,p=region
    steps.append(dict(id=id,name=id,scene='detail',canvas_point=dict(x=x/390,y=y/844),gesture=dict(type='tap'),expect=dict(region_change=dict(x=a,y=b,width=w,height=h,min_fraction=p))))
tap('help',64,145)
tap('close-help',195,580)
tap('pause',292,785)
tap('mute',130,498,(.36,.576,.055,.028,.08))
tap('unmute',130,498,(.36,.576,.055,.028,.08))
tap('music',256,498,(.675,.576,.055,.028,.08))
tap('resume',195,579)
tap('release',195,626,(.47,.556,.06,.026,.45))
json.dump(dict(steps=steps),open('/tmp/dy4-controls-input.json','w'),indent=2)
PY
env -u NODE_CHANNEL_FD bash "$S/scripts/web-preview.sh" selftest . --scene detail --evidence /tmp/dy4-detail > /tmp/dy4-detail.json 2>/tmp/dy4-detail.err
env -u NODE_CHANNEL_FD bash "$S/scripts/web-preview.sh" selftest . --actions /tmp/dy4-controls-input.json --evidence /tmp/dy4-controls > /tmp/dy4-controls.json 2>/tmp/dy4-controls.err
```

两次自检均 rc=0、`ok:true`、`report.errors:[]`、`unsupported_api:[]`，无 `selftest.error`，稳定性观察 1500 ms 通过。HeadlessChrome 160.0.8195.19。两份报告中 `scene_7001_mode=explicit`、`scene_7001_count=1`，均有首帧和实际绘制。

| 本次覆盖 | 实测 |
| --- | --- |
| 独立详情冷启动 DPR 1 | startup passed，非黑像素比例 1，亮度标准差 45.3 |
| DPR 1 同实例 Feed → 详情 → Feed → 详情 | startup / round_trip / actions 均 passed，8/8 步通过，四次亮度标准差 41.8、45.6、42.0、70.7 |
| DPR 2 同路径 | 同样通过 8/8，四次亮度标准差 41.7、45.2、41.8、70.7 |

两档操作都打开指南、关闭指南、暂停、关闭音效、打开音效、开音乐、继续并松钩。日志有本地 MP3 加载、播放及切页暂停记录。四个场景采样的非黑像素比例均为 1。取证图和自检 JSON 位于服务器临时目录 `/tmp/dy4-controls/` 与 `/tmp/dy4-detail/`。长局倒塌与重开由下方 Playwright 补验。

## 常驻预览

```sh
nohup setsid env -u NODE_CHANNEL_FD douyin-interact-bridge-cli preview . --no-open > /tmp/dy4-preview.log 2>&1 </dev/null &
echo $! > /tmp/dy4-preview.pid
node /tmp/dy4-frames.cjs > /tmp/dy4-frames.log 2>&1
cat /tmp/dy4-preview.log /tmp/dy4-frames.log
```

首轮使用 nohup 启动，外层会话清理后改用上面的 setsid 独立常驻。用无头 Chromium 访问日志里的本机模拟器链接，首轮日志保存在 `/tmp/dy4-first-preview.log`，节选如下。

```text
✔ 预览自检通过
运行报告：已开始运行，首次帧回调 1197 ms，0 个错误
  ✔ 已收到启动通知（346 ms）
    启动通知 1 次
    首个可交互帧 1145 ms
    模拟器 Feed 卡片展示 1351 ms
```

首轮临时脚本 `/tmp/dy4-frames.cjs` 用 Playwright 打开日志首行的完整地址。以 1200×1000 视口在加载后 15 秒截取 (405,54) 起的 390×844 模拟器，等待 550 ms 再截一帧。输出 `{ pixels: 329160, lit: 296626, changed: 20660 }`。首张有 296626 个非透明且 RGB 和在 (18,760) 内的像素。两张之间至少一个通道变化 ≥24 的像素占 6.28%。检查 `/tmp/dy4-feed-1.png` 与 `/tmp/dy4-feed-2.png`，标题、楼体和入口可见，吊钩由左向右摆动。常驻预览仅监听本机，当前链接见 `/tmp/dy4-preview.log`。

独立常驻后再次验证，日志显示「预览自检通过」，首次帧回调 1242 ms，启动通知 1 次（403 ms），模拟器 Feed 卡片展示 1396 ms，0 个错误。相同方法复测两帧输出 `{ pixels: 329160, lit: 296626, changed: 10545 }`。

## Playwright 回归

Playwright 1.65.2。启动前 4311 曾指向其他工作区的旧版服务，等待端口释放后使用本分支的服务，配置禁止自动复用。浏览器访问 `127.0.0.1:4311`，并确认服务的 main.js 已包含新输入适配。

```sh
test -e node_modules || ln -s /tmp/skytower-pw/node_modules node_modules
PLAYWRIGHT_HTML_OUTPUT_DIR=/tmp/dy4-html PLAYWRIGHT_HTML_OPEN=never \
  node_modules/.bin/playwright test --workers=1 --repeat-each=3 --reporter=list,html > /tmp/dy4-e2e.log 2>&1
```

输出 `Running 30 tests using 1 worker`、`30 passed (5.2m)`，即原 9 项加音频 1 项，重复 3 轮，30/30 通过。收集结果时外层 shell 会话返回 143。Playwright 已写完 HTML、30 条成功记录和 `/tmp/skytower-douyin4-results/.last-run.json`（`status=passed`、`failedTests=[]`）。

| 轮次 | 重开至新局双帧检查 | 触摸往返 | Feed 5 秒 TaskDuration | 详情 5 秒 TaskDuration |
| --- | ---: | ---: | ---: | ---: |
| 1 | 48.1 ms | 162.3 ms | 1.0897 s | 1.1003 s |
| 2 | 57.8 ms | 168.0 ms | 1.0166 s | 1.1769 s |
| 3 | 52.9 ms | 177.4 ms | 0.9167 s | 1.0956 s |

三轮均为 390×844、DPR 3、缓冲 780×1688。每轮十次完美盖到第 10 层、79 位住户。连续掉落 20 次仍在摆钩，另测第 6 层倒塌、12 位住户和重开。50、60 层渐变各取 34、45 帧。0、50、60 层三轮与网页版逐像素差异均为 0，SSIM 均为 1。另覆盖 Feed 单击和误触、帮助与设置、宿主安全区、云档模拟、切页与回前台。新增 MP3 用例检查开启音效、配乐循环标志、暂停后播放进度继续增长和松钩音的实际播放进度。浏览器报告在 `/tmp/dy4-html/`。

## 验证边界

模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准。本轮未验真机触摸、安全区、原生渐变、音频听感和在线云档。未合并 main、部署、上传或发布。
