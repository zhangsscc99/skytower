# BRIEF-web — Skytower 网页版（lane/web）

你是本条车道的执行器，工作区是这个 git worktree 的根目录，当前分支 `lane/web`。你**只能改 `web/` 目录**（以及你自己的 `docs/DESIGN-web.md`、`docs/REPORT-web.md`，和 `docs/STATUS.md` 里的 web 行）；**不要碰 `douyin/`**，不要改 `docs/SPEC.md` 第 1 节。

## 先读

1. `docs/SPEC.md`（全部，尤其 §1 已定死、§2 执行器决定、§4 验收）。
2. `docs/refs/`：`ref-gameplay.mp4`、`contact-2fps.jpg`、`frame-1s.png` / `frame-6s.png` / `frame-11s.png` / `frame-14s.png`。这就是唯一的视觉风格真相（像素风、黄色楼房块平台、红/黄色小人、深蓝→暗紫星空、大雁/飞机/客机/星星、50层/60层大字提示、右上角三个像素按钮）。自己用工具看图/看视频，别猜。
3. 若仓库里有 `web/` 现有代码，在其上继续做，不要推倒重来。

## 本轮目标

交付一个**完整可玩的竖屏像素风网页游戏**（纯静态、零构建依赖也可以，canvas 2D 即可）：

- 核心玩法按 SPEC §1：不断向上跳/攀，平台是黄色「楼房块」，50 层天空变深蓝 + 云/雁阵/小飞机，60 层渐变暗紫 + 星星 + 双层大客机 + 平台摇晃幅度大幅增加（难度陡增），楼层大字提示，右上角音乐/音效/主菜单按钮，底部道具/得分。
- 操作、失败条件、手感、生成曲线、道具、音效、是否用 Blender（Mac：`/Applications/Blender.app/Contents/MacOS/Blender`，可选，用了就提交脚本与产物并在 REPORT 写命令）——都按 SPEC §2 **你自己定**，写进 `docs/DESIGN-web.md` 并附理由。用户说"可以适当用 blender 优化建模"，你判断有增益就用。
- 手机竖屏优先（390×844），桌面也正常；`?floor=N` 测试钩子；localStorage 最高层数。
- 反过来当一次真实玩家走一遍：开局是否一眼会玩、有没有逻辑死路（例如平台生成不出可跳的下一块、卡在角落动不了、失败重开要确认框、60 层之后变成不可能通关……），修掉并写进 REPORT。

## 验收（你自己跑完，把命令与真实输出数字写进 `docs/REPORT-web.md`）

- `cd web && npm test` 全绿（`package.json` 的 `"test": "node --test"`；不传目录参数）。
- Playwright E2E 真实浏览器（390×844）：用真实输入玩到 ≥10 层；`?floor=49` / `?floor=59` / `?floor=60` 三个阶段断言；死亡→重开 <300ms；`--repeat-each=3` 稳定全绿；console 无 error。E2E 用 4310 端口，不要用 3044。
- `grep -rn 'https\?://' web/`：运行时资源不得命中外链。
- 性能：5 秒主线程占用（CDP `Performance.getMetrics` 的 `TaskDuration` 增量）≤ 3.0 秒。

## 交付方式

- 全部改完、验收全绿后：`git add -A && git commit`（作者用本仓库已配置的身份，不要加 co-author）→ `git push -u origin lane/web`。
- commit message 写清本轮做了什么。**不要合并 main，不要部署**（合并部署由调度方做）。
- 如果 push 报 `failed to get/store: -25308` 之类，以 `git ls-remote origin lane/web` 的 sha 为准，不要改 remote。
- 最后在 REPORT 顶部写一行 `DONE sha=<你的 HEAD>`。
