# Skytower（摩天楼跳跃）

像素风竖屏向上攀爬跳跃小游戏：踩着黄色「楼房块」往上跳，50 层天空变深蓝（云、大雁、飞机），60 层转暗紫星空（大型客机、平台摇晃加剧），越往上越难。

参考游戏实况：`docs/refs/ref-gameplay.mp4`（`contact-2fps.jpg` 是 2fps 联系表）。

## 交付形态（一个仓库，两个子目录）

- `web/` — 纯静态 H5，手机竖屏优先，部署在 `https://openfolio.uk/skytower/`（服务器端口 3044）。
- `douyin/` — 抖音小站互动内容（`douyin-interact-bridge-cli` canvas 工程，Feed/detail 两文件），浏览器预览 `https://openfolio.uk/skytower-dy/?scene=detail`。

## 文档

- `docs/SPEC.md` — 需求、已定死设定、机器验收。
- `docs/DESIGN.md` / `docs/DESIGN-web.md` / `docs/DESIGN-douyin.md` — 玩法与实现设计（执行器写）。
- `docs/STATUS.md` — 进度台账。

## 本地开发

```bash
cd web && npm test          # node --test，零外部依赖
cd douyin && npm test       # node --test，零外部依赖
```
