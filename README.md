# 调解对话生成

用大模型批量生成调解对话：给一个种子，生成一个多场次的调解案子，每一场是一段像现场录音的中文对话。

分四步写：案例说明（`notes`）→ 案子的设定（`setting`）→ 每场的情节（`story`）→ 每场的对话（`dialogue`）。每一步看得到什么见 `docs/layers.md`，名词见 `GLOSSARY.md`。

## 用法

需要较新的 Node.js（用到内置的 `node:sqlite`）。

```bash
npm install
export ANTHROPIC_API_KEY=...        # 后三步默认用 Claude Haiku，走 API
npm run gen -- new rewrites/我的案子 --seed "邻居漏水的纠纷，谈两场，调解成功"
npm run gen -- run rewrites/我的案子      # 写设定、情节和对话，断了再跑会接着做
npm run gen -- export rewrites/我的案子   # 导出对话
```

写案例说明默认走本机 Claude Code 登录的订阅。其余命令、参数和换模型的办法见 `forward/cli.ts` 开头，能用的模型和各自要的环境变量见 `common/models.ts`。

看生成出来的案子：

```bash
(cd viewer && npm install && npm run build)
npm run gen -- serve                # http://127.0.0.1:8830
```

测试：`npm test`

## 素材和数据

- 可以拿真实判决书当素材改编，用的是 [C3RD](https://huggingface.co/datasets/yefd/C3RD) 数据集。数据不在仓库里，下载后放到 `data/c3rd/documents/`。
- `rewrites/` 里是生成的示例案子，人名、单位、金额和日期都是虚构的，如有雷同纯属巧合。

## 许可证

[MIT](LICENSE)
