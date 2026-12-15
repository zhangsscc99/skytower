DONE sha=122d9c4e75ea4e0d210b692a9f02432210e1cd24

# 城市摩天楼 · 公网浏览器详情入口验收

2026-12-15，`lane/douyin5`。首行是受测实现的 HEAD，后续提交仅更新报告与状态。可用 `git diff 122d9c4 HEAD -- douyin/` 核对。上轮记录可用 `git show 459b7ab:docs/REPORT-douyin.md` 查看。

## 入口与输入

Chromium 在 390×844 移动视口中打开 `https://openfolio.uk/skytower-dy/` 及以下变体。Playwright 拦截该路径下的请求，以本分支的本地文件响应，浏览器保留真实的域名和子目录。未部署、未访问线上版本。详见[设计说明](DESIGN-douyin.md)。

| 场景 | 实测 |
| --- | --- |
| 无参数，公网域名与回环地址 | 显示 Feed 标题，无模拟按钮和调试钩子。触摸原按钮位置、鼠标点击画布均未创建详情局。 |
| `?scene=detail`、`#detail`、`?floor=60` | 分别从 0、0、60 层进入详情。用 `window.skyline()` 检查，触摸和鼠标均可将摆钩状态从 `swing` 切到 `drop`。 |
| 宿主先给 Feed，URL 带 `?scene=detail&floor=60` | 仅宿主控制切页。进入详情从 0 层开始，异形安全区、存档合并、前后台与再次进入时的暂停状态通过。 |
| 预览第 60 层时宿主才给详情 | 清除调试钩子，宿主从 0 层开始。SDK 触摸接口齐全时忽略鼠标事件，宿主触摸能松钩。 |

另用 WebKit 27.2 的 390×844、DPR 2 移动视口复测无参数 Feed 和三个预览入口的触摸松钩，均通过。临时脚本和结果在 `/tmp/dy5-webkit.cjs`、`/tmp/dy5-webkit-final.log`。

## 抖音小站CLI 校验

在仓库根目录进入 `douyin/` 后执行下列命令。CLI v1.2.0，Node v24.5.0。

```sh
cd douyin
env -u NODE_CHANNEL_FD douyin-interact-bridge-cli check . --json > /tmp/dy5-chk.json 2>/dev/null
```

退出码 0，**`ok:true`、`errors:[]`**。容器探针 `status=passed`、`ready_7001=true`，Feed 4 帧、详情 3 帧、2D 绘制 1856 次。产物 536966 字节，主包压缩后 297191 字节。

10 条警告与上轮同类。测试文件的画布尺寸、存档夹具与像素对照分别触发 `h5.dom-size`、`h5.local-storage`、`perf.three-canvas-todataurl` 各 1 条。转换代码的宿主对象跨函数传递触发 5 条 `api.escape`。另有 `h5.legacy-sdk` 和 `container.canvas2d-gradient-alpha-bleed` 各 1 条。业务使用全局 `dy`，原生画布渐变透明度仍需真机核对。

## 模拟器

```sh
nohup setsid env -u NODE_CHANNEL_FD douyin-interact-bridge-cli preview . --no-open > /tmp/dy5-preview.log 2>&1 </dev/null &
echo $! > /tmp/dy5-preview.pid
```

用无头 Chromium 打开日志中的完整模拟器地址，HTTP 200。日志出现 **✔ 预览自检通过**，0 个错误，首次帧回调 1385 ms，启动通知 1 次，首个可交互帧 1348 ms，Feed 卡片展示 1565 ms。自检后已停止本轮预览进程并核对无残留。

另用技能脚本运行独立详情冷启动和同实例 Feed → 详情 → Feed → 详情自检。两份 JSON 均为 `ok:true`、`report.errors:[]`、`unsupported_api:[]`，显式启动通知 1 次。详情冷启动首个可交互帧 783 ms。DPR 1、2 各 8/8 步通过，覆盖打开与关闭指南、暂停、关音效、开音效、开音乐、继续和松钩。检查截图可见 Feed 仅有平台入口，详情有吊钩、塔楼与计数器。结果位于 `/tmp/dy5-detail.json` 和 `/tmp/dy5-controls.json`，截图位于同名目录。

## 自动化回归

```sh
npm test
sha256sum -c SHARED.sha256.txt
ln -s /tmp/skytower-pw/node_modules node_modules
npx playwright test --workers=1 --repeat-each=2
unlink node_modules
```

单测 **27/27**，失败和跳过均为 0。包含 `hostname='openfolio.uk'` 的显式入口、无参数 Feed、空楼层、无 location 和宿主优先级断言。共享文件 game.js、art.js、type.css 的 SHA-256 全部匹配。日志见 `/tmp/dy5-unit.log`。

Playwright 1.65.2 退出码 0，**24 passed (3.6m)**，12 项各跑两次，报告 `failedTests:[]`。每轮 10 次完美落点得到 79 位住户，连续 20 次落空后仍可继续。倒塌后重开双帧耗时分别为 77.5 和 56.2 ms。两轮的 0、50、60 层画面与网页版逐像素差异均为 0，SSIM 均为 1。完整日志见 `/tmp/dy5-e2e.log`。已移除临时依赖软链。

首轮编写用例时，Feed 的离屏 HUD 缓存也会绘制“危险”，触发误判。现改为观察点击后是否创建详情局。另一次外层会话中断后，已用独立进程完整重跑 Playwright 和双 DPR 自检。

## 验证边界

模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准。本轮未做抖音真机或线上部署验证，未合并 main、上传或发布。未修改 `web/` 和 `docs/SPEC.md`。
