---
name: mediation-gen
description: 用正向生成流水线造调解案子的对话。批量生成、新建案子（从种子、判决书或 自己准备的调解记录）、查生成到哪了、返工某一场、导出对话时用。
---

# 造调解对话

一个案子一个目录（放在 `rewrites/<编号>-<短名>/`），四步：案例说明 `notes.md` → 案子的设定 `setting`（案情、人物、每场的前情和梗概，存成 `setting.json`）→ 每场的情节 `story`（照梗概展开成回合，一场一次）→ 每场的对话 `dialogue`（按回合分几段写）。全部命令走一个入口 `npm run gen -- <命令>`，命令和参数的说明在 `forward/cli.ts` 开头。

## 步骤

1. **挑素材、写种子文件。** 用户给的是案由、判决书编号或一句种子，加上谈几场、成没成。只给了案由的，优先拿真实判决书：`npm run gen -- sources` 看各案由有多少篇，`npm run gen -- sources --cause <案由> --count 10` 挑具体的（同一案由要下一批加 `--skip`），`npm run gen -- source c3rd:<编号>` 打出全文看合不合适。种子文件是一个 JSON 数组，每项 `{"dir": "rewrites/<编号>-<短名>", "seed": "什么纠纷，谈几场，成没成", "source": "c3rd:<编号>"}`。一批里案由、场数、成没成要错开，同一篇判决书不用两次，`dir` 不重名。
2. **写骨架**：`npm run gen -- new --seeds <种子文件> --jobs 4`，默认走本机 Claude Code 登录的订阅，用 Sonnet、high 写出每个案子的 `notes.md`（一案 80 秒上下）；订阅额度紧的时候加 `--model haiku` 走 API。agent 不自己写，只照 `docs/preparing-cases.md` 第二节逐个读；毛病和处理见那份文档第一节第 4 步。
3. **开跑前看一眼**：`npm run gen -- status <目录>...`，“案例说明读不懂”的是出场的人那几行排得不对，改好再跑。
4. **生成**：`npm run gen -- run <目录>... --jobs 4`，几个案子同时跑。做完的步骤会跳过，断了（限流、网络）原样再跑一次就接着做。最后的汇总里有 ✗ 的，多半是模型交回的 JSON 用不了，再跑一次就接着做。程序不查内容。
5. **读对话**：`npm run gen -- show <目录>`，每一场都读（人看用 `npm run gen -- serve` 开的页面）。先对设定：骨架里的每一条在案情和梗概里都找得到；再照 `docs/preparing-cases.md` 第三节读，见到新毛病，补进那一节。
   有毛病不手改结果文件：先改提示词（读 `docs/prompt-writing.md`，并告诉用户），再用 `--from` 重做。毛病出在对话里的用 `--from dialogue:<场次>`；出在情节里的用 `--from story:<场次>`，连这一场的对话一起重做；出在设定（案情、人物、梗概）里的用 `--from setting`，全部重做。
6. **导出**：`npm run gen -- export <目录>... --out <目录>`。每个案子一个 JSON，句子只有 `id`、`speaker`、`start`、`end`、`text`，时间是模拟的。

## 要知道的

- `--from` 不删东西：要重做的结果挪到案子目录的 `_作废/<时间>/`。`--from setting` 连情节、对话一起重做；`--from story:2` 重做第 2 场的情节和对话；`--from dialogue:2` 只重做第 2 场的对话。每次调用发给模型的内容和回复都在调用记录里：`records.sqlite`（`sqlite3` 直接查，`case` 列是目录名），页面上每一块旁边的“提示词”也能看。
- 默认 haiku、思考等级 `low`。换模型用 `--model`，清单在 `common/models.ts`。
- 毛病都靠改提示词解决，不手改结果、不加检查。改提示词先读 `docs/prompt-writing.md`，并告诉用户。
