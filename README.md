# Agent Hub Utils

给已有程序加上本地文本整理、手工交接和排队能力。无需账号、API 密钥、网络或桌面自动化。使用 Node.js 20 及以上的标准库，无需安装依赖。

**[免费下载 v0.1.1](https://github.com/wubingshuazi/agent-hub-utils/releases/download/v0.1.1/agent-hub-utils-0.1.1.zip)**　·　[全部版本](https://github.com/wubingshuazi/agent-hub-utils/releases)　·　[反馈问题](https://github.com/wubingshuazi/agent-hub-utils/issues)　·　[AGPL-3.0-only](LICENSE)

原版由 [wubingshuazi](https://github.com/wubingshuazi/agent-hub-utils) 免费提供。使用这些功能无需向本项目购买激活码、订阅或专属账号。付费安装、培训和技术支持可以单独存在。核对版本时请以本仓库发布页的文件和校验值为准。

## 快速体验

Windows 下可双击 `demo.cmd`。也可以在解压后的目录中运行以下命令。

```console
node demo.mjs
node --test
```

将 `example.json` 中的虚构案例改成自己的任务，在 PowerShell 7 运行以下命令。

```powershell
Get-Content -Raw -Encoding utf8 ./example.json | node cli.mjs handoff
'5 小时额度 26% 已使用' | node cli.mjs quota
'已修复“余额不足”提示。测试通过。' | node cli.mjs review
```

上述额度示例应得到 `fiveHourRemainingPct` 为 74。CLI 接受标准输入，输出到标准输出，不搜索历史记录，不读取项目树。

## 作为库使用

```js
import { createQueue, dependencyOrder } from './index.mjs';

const order = dependencyOrder([{id:'检查',dependsOn:['整理']}, {id:'整理'}]);
const q = createQueue({concurrency:1});
console.log(await Promise.all(order.map(id => q.add(() => id))));
```

| 命令 | 对应导出 | 输入 |
| --- | --- | --- |
| clean | cleanGroupReplyText(text, 'antigravity') | 受支持的界面包装文字，无法确认则原样返回 |
| quota | parseQuotaText(text, agentName, options) | 中英文额度文字，可选第二个命令行参数 gemini 或 antigravity |
| review | reviewReply(text) | 提示当前阻塞、待核实或未发现阻塞 |
| brief | renderBrief(input) | 含 goal 的对象，支持 deliverable、constraints、background、acceptance、location |
| handoff | renderHandoff(brief, outcome) | 见 example.json，明确区分要求和已做的验证 |
| order | dependencyOrder(steps) | 步骤数组，每项有 id 和可选的 dependsOn 数组 |

另有 `normalizeBrief`、`summarize` 和 `createQueue`。队列在当前进程内运行调用方提供的函数，支持 concurrency、minIntervalMs 和 `add(fn, {signal})`。等待中的函数可取消，已开始的函数需自己响应信号。依赖排序只校验并返回拓扑顺序，不保证并行任务间的等待关系。

## 使用边界

- 解析器最多读取开头 32,000 个 UTF-16 单元。无时区的绝对时间按 UTC+8 解释。只有明确用量才做百分比换算，无周期信息保留为未分配。不要以解析结果直接决定付费或切换账号。
- `reviewReply` 是文本提示，clear 仅表示未命中阻塞规则。结果仍需按交付要求人工核对。
- 清理界面包装不会匿名化正文。交接位置仅作为普通文字处理，不读取文件。展示结果前先检查敏感内容。

## 使用、修改和再分发

欢迎学习、改进和商业使用。项目采用 **GNU AGPL 第 3 版（仅此版本）**。请阅读 [完整许可证](LICENSE) 和 [来源、署名及第 7 条说明](NOTICE.md)。

- 重新分发应保留适用的版权和许可声明。交付修改版时标明修改及日期，并按同一许可提供受覆盖的作品。交付目标代码时按第 6 条提供对应源码。
- 如果修改后的程序支持用户通过网络远程交互，须按第 13 条向这些用户显著提供免费取得该版本对应源码的途径。
- 可提交问题和改进建议。请只附最小虚构样例，先去掉个人路径、聊天、密钥和真实工作资料。

Copyright (C) 2026 wubingshuazi. GNU AGPL version 3 only. See [NOTICE.md](NOTICE.md) for section 7 terms. No warranty.
