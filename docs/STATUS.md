# STATUS

| 轮次 | 车道 | 内容 | 状态 |
|---|---|---|---|
| R1/R2 | lane/web, web2, douyin, douyin2 | 误做的"小人跳楼"版 | 已删除，封存 tag archive/climb-v2 |
| R3 | lane/web3 (codex gpt-6.3-astra high, 服务器) | 《城市摩天楼》盖大楼网页版（美术优先） | 已完成并合并（单元 9/9；E2E 15 项 ×3 绿；性能 1.02s） |
| R4 | lane/web4 (codex gpt-6.3-astra high) | 无限掉落，塔倒塌才结束 | 已合并部署（调度方复核：单元 14/14；E2E 15×3 绿；TaskDuration 1.09s） |
| R5 | lane/douyin3（Codex，服务器） | 抖音小站 Feed 与 R4 详情页，三份共享文件逐字节一致 | [本地验收通过](REPORT-douyin.md)，单测 23/23，Playwright 27/27，重开最慢 78.3 ms，5 秒 TaskDuration 最高 1.3256 s。CLI 与真机待调度方复核，未合并或部署 |
| R6 | lane/douyin4（Codex，服务器） | 抖音小站CLI v1.2.0 校验、包内 MP3、宿主触摸与画笔适配 | [验收通过](REPORT-douyin.md)，check 错误 0，警告 10，双 DPR 往返及详情冷启动通过，单测 26/26，Playwright 30/30。未验真机，未合并、部署、上传或发布 |
