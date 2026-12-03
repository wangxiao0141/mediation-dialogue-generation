# Issue tracker：本地 markdown

本项目的 issue 和需求文档以 markdown 文件放在 `.scratch/`。

## 约定

- 每个功能一个目录：`.scratch/<feature-slug>/`
- 需求文档：`.scratch/<feature-slug>/spec.md`
- 实现任务一个文件一张，放在 `.scratch/<feature-slug>/issues/<NN>-<slug>.md`，从 `01` 开始编号，不要合并成一个文件
- 分诊状态写在 issue 文件靠前位置的 `Status:` 行（状态词见 `triage-labels.md`）
- 评论和讨论记录追加到文件末尾的 `## Comments` 下

## 当 skill 要求“发布到 issue tracker”

在 `.scratch/<feature-slug>/` 下新建文件，目录不存在就创建。

## 当 skill 要求“获取相关任务”

读取对应路径的文件。用户通常会直接给路径或 issue 编号。

## Wayfinding 操作

供 `/wayfinder` 使用。**map** 是一个文件，每张任务是一个 **child** 文件。

- **Map**：`.scratch/<effort>/map.md`（包含 Notes、Decisions-so-far、Fog）。
- **Child ticket**：`.scratch/<effort>/issues/NN-<slug>.md`，从 `01` 开始编号，正文写问题。`Type:` 行记录类型（`research`/`prototype`/`grilling`/`task`），`Status:` 行记录 `claimed`/`resolved`。
- **Blocking**：靠前位置写 `Blocked by: NN, NN`。列出的文件全部 `resolved` 后才算解除阻塞。
- **Frontier**：扫描 `.scratch/<effort>/issues/`，找未完成、未阻塞、未认领的文件，编号最小的优先。
- **Claim**：动手前设置 `Status: claimed` 并保存。
- **Resolve**：把结论追加到 `## Answer` 下，设置 `Status: resolved`，再在 `map.md` 的 Decisions-so-far 里追加要点和链接。
