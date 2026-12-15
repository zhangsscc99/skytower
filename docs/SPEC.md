# Skytower（摩天楼跳跃）— SPEC

## 用户原话（2026-12-15）

> 做这个游戏可以吗 网站做哦 然后可以适当用blender优化建模 mac上的blender。然后必须适配抖音小站cli 网页可以部署在我们服务器上任意不用的端口。可以创建github新仓库哦

> 追加（同日）：这个就在服务器上做好了

**开发环境**：服务器（Linux，8 核 / 16G），执行器 `agy`（`/root/.local/bin/agy`，模型 `gemini-4-neon-high`）。工作目录 `/data/app/wt-skytower-web`、`/data/app/wt-skytower-douyin`（两个 git worktree，各在分支 `lane/web`、`lane/douyin`）。**全程在服务器上做，不去 Mac 上做**（用户 2026-12-15 追加原话：「不到mac上做」）。服务器没有 Blender、没有抖音 CLI：Blender 建模优化不在本轮做（纯程序化像素绘制/规则生成 sprite）；抖音侧用浏览器（本地静态服务 + Playwright 手机视口）实跑验收，抖音 CLI 的 check/preview/上传留到用户明确要求投稿时再说。

附：用户发了一段 16 秒的参考游戏实况视频（已存 `docs/refs/ref-gameplay.mp4`，逐帧裁切图 `frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png`，2fps 联系表 `contact-2fps.jpg`）。视频是竖屏录屏里嵌了一块横屏游戏画面（582×312），字幕说明了阶段机制。

## 0. 交付物

- `web/`：纯静态 H5，手机竖屏优先（390×844 基准），部署端口 **3044**，公网 `https://openfolio.uk/skytower/`（服务器根目录 `/data/app/skytower/skytower`）。
- `douyin/`：抖音小站互动内容（canvas 引擎，Feed/detail 两个场景文件），浏览器预览 `https://openfolio.uk/skytower-dy/?scene=detail`。仓库里 `douyin/` 已经放好 CLI 模板脚手架（`index.html`、`main.js` 入口、`douyin-interact-bridge-sdk.js`、`pointer-coordinates.js`、`layer-cache.js`、`cloud-progress.js`、`.dy/dy.d.ts`、`fonts/`、`openplay.json`），从它接着写。
  - **动工前先读容器规范**：`/data/app/hermes-home/skills/software-development/douyin-interactive-content/SKILL.md`（§5「容器硬规」整节，尤其：桥没有 `ctx.clip()`、Feed/detail 两文件、Feed 只用独立单击且热区 ≥88×88、全程禁自由文本、坐标走 `pointer-coordinates.js`、首屏 `dy.deferFeedReady()`、生命周期只注册 `dy.onLifecycleChange`、DPR 上限 2、避免安全区且以画布物理中轴居中）。本 SPEC 与规范冲突时，容器硬规以规范为准。
- 一个 GitHub 仓库 `zhangsscc99/skytower`，两个子目录，两条车道互不修改对方目录（公共素材可各自复制一份）。

## 1. 已定死（来自参考视频，不许改）

1. **题材与视角**：像素风（pixel art）2D 竖版向上攀爬跳跃游戏。角色从下方平台逐层向上跳/攀，镜头跟随上升，楼层计数随高度上升；到 50 层、60 层时楼层数有醒目的大字提示（参考：黄色粗体黑边「50层」「60层」）。
2. **平台造型**：黄色/金色粗边框的方块「楼房块」，正面有蓝色两格窗（参考 `frame-1s.png`、`frame-11s.png`）。有单体小块，也有双联/叠放的大块；部分平台会**左右平移或倾斜摇晃**。
3. **天空阶段（面向玩家的里程碑，必须精确触发）**：
   - **50 层以下**：深色夜空/高空渐层，少量云。
   - **到 50 层**：天空变**深蓝色**；出现白云、**大雁（V 字雁阵）**、**小飞机及白色尾迹**横穿画面。
   - **到 60 层**：天空从深蓝**逐渐**过渡为**暗紫色**（渐变过渡，不是硬切）；空中出现**更大型的双层客机**；从 60 层开始天上出现**星星**；同时**大楼/平台摇晃幅度大幅增加**（难度明显变难）。
   - 画面内元素的运动（飞机横飞、雁群、星星闪烁、平台摇晃/倾斜）要看得出来。
4. **UI 元素（参考视频可见）**：左上角小计数（楼层/分数）；右上角 3 个像素小按钮（音乐开关 / 音效开关 / 主菜单或暂停）；底部有道具/能量条与得分数字（右下角黄色小图标 + 数字）。这些元素要有，具体样式执行器按参考图做。
5. **竖屏交付**：参考视频里游戏是横屏画面，但本产品 web 与抖音版**都做竖屏**，允许为竖屏重新安排镜头与平台布局，不要求复刻横屏构图。
6. **玩法主干**：只有向上攀爬一个目标，越爬越高、越爬越难，失败重来（失败判定方式见 §2）。角色、平台的造型风格对齐参考视频（像素、有限调色板、硬边）。
7. **零外链资源**：图片 / 字体 / 脚本不得引用 `http(s)://`（抖音侧只允许平台 SDK）。素材全部进仓库（程序化绘制或离线烘焙 PNG/WAV）。

## 2. 留给执行器决定（写进 DESIGN.md，附理由）

- 操作方式（触屏优先，如：按住左右移动 + 松手/点击跳、单指点哪跳哪、左右半屏点按……），必须**指尖手指遮挡友好**、热区大；桌面支持鼠标/键盘。
- 第一屏的教学引导（首 3 层要让人零说明就懂），开局 30 秒内能到 5 层以上。
- 失败条件（坠落出屏？被飞机撞？被摇晃甩下？）与复活/重开节奏（重开 < 300ms、不弹确认框）。
- 平台生成曲线、跳跃手感（重力/初速/最大跳高）、平台摇晃幅度随楼层的函数、道具（参考视频左下角有喷气背包/火箭图标，是否做成一次性道具由执行器定）。
- 分数规则、本地持久化（最高层数、解锁）。
- **Blender**：用户说"可以适当用 blender 优化建模"，但用户后来明确「不到mac上做」，服务器上也没有 Blender → **本轮不用 Blender**，全部用程序化像素绘制/离线规则生成 sprite；在 REPORT 里写一句「未用 Blender」及理由即可。
- 音效/音乐：离线合成（WebAudio 或预生成 WAV，零外链），有开关。

## 3. 质量要求

- 手机竖屏优先；桌面浏览器也正常可玩（居中 9:16 手机框或自适应全屏均可）。
- 60fps 目标；像素绘制用整数缩放 / `image-rendering: pixelated`，不要糊。
- web 端支持 URL 参数 `?floor=N`（或等价测试钩子）直达第 N 层，用于验收与试玩；不带参数时为正常全新开局。
- 抖音侧 dev-only 入口：URL 带 `?scene=detail` 或 `#detail` 时浏览器直进详情页；不带参数时与容器内行为完全一致。
- 无登录、无网络请求即可完整游玩。

## 4. 机器验收（全部通过 + 我复核通过才算完成；不许只做一部分）

### web/（`cd web && npm test`，node --test，零外部依赖；`package.json` 要写好）

- 生成器：任意种子、任意楼层，**每一块平台都可达**（相邻平台水平/垂直间距在跳跃能力内），不会生成必死局。
- 阶段阈值精确：`<50` 基础夜空；`50 ≤ floor < 60` 深蓝 + 云 + 大雁 + 小飞机；`floor ≥ 60` 暗紫 + 星星 + 大客机 + 摇晃幅度显著增大（60 层前后摇晃幅度断言，且 60→70 单调/有上界）。过渡为渐变（断言过渡函数在若干采样点连续）。
- 计数/分数/失败重置/最高层存档（localStorage）逻辑。
- 平台摇晃/倾斜的更新函数与碰撞判定在判定带内。
- Playwright E2E（`workers: 1`，`--repeat-each=3` 全绿）：390×844 视口，真实输入玩到 ≥10 层；`?floor=49`/`?floor=59`/`?floor=60` 分别断言画布/状态处于对应阶段（**并且能实际看到**：阶段色板或状态导出）；失败 → 重开 <300ms；console 无 error。
- `grep -rn 'https\?://' web/`（排除文档/测试说明）不得命中运行时资源。

### douyin/（全程在服务器上做；服务器上没有抖音 CLI，用本地静态服务 + Playwright 手机视口实跑验收）

- `npm test`（node --test，零依赖；不传目录参数，必要时 `node --test 'test/*.test.js'`）覆盖与 web 相同的规则断言。
- 用本地静态服务器（如 `npx http-server` 或自写 node 静态服务，端口 **4311**）+ Playwright（390×844 视口）打开 `http://127.0.0.1:4311/?scene=detail`：无白屏、画面非空像素占比高、无 console error、用真实输入能玩到 ≥10 层、`?floor=49/59/60` 阶段断言、失败重开 <300ms、`--repeat-each=3` 稳定。
- 同样在无 `?scene` 参数下打开 Feed 场景，断言首屏渲染正常。
- Feed/detail 两个场景文件（`scenes/feed.js`、`scenes/detail.js`）；Feed 只用独立单击，可点区域 ≥88×88；坐标走模板 `pointer-coordinates.js`；首屏 `dy.deferFeedReady()`；生命周期只用 `dy.onLifecycleChange`。
- 无 `ctx.clip()`（`grep -rn 'ctx.clip\|\.clip(' douyin/` 不得命中运行时绘制代码）。
- `grep -rn 'https\?://' douyin/`：运行时资源不得命中外链（SDK 文件除外）。

### 线上（合并 main 后由我部署 3044 再验）

- `http://127.0.0.1:3044/skytower/` 与 `https://openfolio.uk/skytower/` 200，`/skytower-dy/` 200。
- 公网手机竖屏视口（390×844, DPR 3）采指标：canvas 非空像素占比 ≈1、client 尺寸正确、console 无 error、能实际操作。
- 5 秒窗口主线程占用（`Performance.getMetrics` 的 TaskDuration 增量）≤ 3.0 秒。

## 5. 文档

- `docs/DESIGN.md`（共同设计口径 + 执行器各自补充 `DESIGN-web.md` / `DESIGN-douyin.md`）
- `docs/REPORT-web.md`、`docs/REPORT-douyin.md`：做了什么、怎么验的（贴命令与数字）、Blender 用法（用了/没用 + 理由）、遗留项。
- `docs/STATUS.md`：进度台账。
