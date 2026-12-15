# STATUS

| 轮次 | 车道 | 内容 | 状态 |
|---|---|---|---|
| R1/R2 | lane/web, web2, douyin, douyin2 | 误做的"小人跳楼"版 | 已删除，封存 tag archive/climb-v2 |
| R3 | lane/web3 (codex gpt-6.3-astra high, 服务器) | 《城市摩天楼》盖大楼网页版（美术优先） | 已完成并合并（单元 9/9；E2E 15 项 ×3 绿；性能 1.02s） |
| R4 | lane/web4 (codex gpt-6.3-astra high) | 无限掉落，塔倒塌才结束 | 已合并部署（调度方复核：单元 14/14；E2E 15×3 绿；TaskDuration 1.09s） |
| R5 | lane/douyin3（codex gpt-6.3-astra high，服务器） | 抖音小站 Feed + R4 详情页，shared 与 web 逐字节同源 | 已并入 main（调度方复核：单测 23/23、E2E 27×3 绿、sha256 一致） |
| R6 | lane/douyin4（codex gpt-6.3-astra high，服务器） | 过抖音小站 CLI v1.2.0：包内 MP3、宿主触摸/画笔适配 | 已并入部署（调度方复核：CLI check ok:true / errors 0 / warnings 10；preview 自检通过、首帧 1404ms、0 error；单测 26/26；E2E 20×2 绿） |
| R7 | lane/douyin5 | 抖音浏览器预览入口不再限制域名，无参数保持 Feed，宿主场景优先 | 分支验收通过，未合并或部署。CLI 零错误、10 条警告，模拟器自检通过，单测 27/27，Playwright 12×2 全绿。见[验收报告](REPORT-douyin.md) |
