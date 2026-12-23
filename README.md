<div align="center">

# 自然写 · 中文去AI味 / 去AIGC 工具

**把 AI 写的中文，改得像人写的。** 小说、公众号、论文写作去除 AI 痕迹，朱雀检测显示人工特征。
去AI味 Skill + 命令行工具 + MCP 插件 + JavaScript SDK，一个仓库搞定。

[在线使用](https://zrx.plannote.cn/?from=github) · [获取 API Key](https://zrx.plannote.cn/account.html?from=github#apikey) · [接口文档](https://zrx.plannote.cn/api.html) · [English](#english)

[![npm](https://img.shields.io/npm/v/ziranxie?color=1f7a63)](https://www.npmjs.com/package/ziranxie)
![node](https://img.shields.io/badge/node-%3E%3D18-1f7a63)
![deps](https://img.shields.io/badge/dependencies-0-1f7a63)
![license](https://img.shields.io/badge/license-MIT-1f7a63)

</div>

---

ChatGPT、DeepSeek、豆包写出来的稿子，一眼就能看出是 AI：句式整齐、“首先其次最后”、“值得注意的是”、“总而言之”，读着空。拿去做 AI 检测，分数也高。

**自然写**会把文本分段重写：打散模板句式，换掉套话，同时保留原意、事实、人名地名和数字。每一段改完都会检查数字和长度，检查没通过的段落保留原文，不会改错内容。

这个仓库是自然写的官方开源客户端，适合：

- 📝 **公众号 / 小红书作者**：命令行一键改整篇稿子，批量处理一个文件夹
- 🤖 **用 Claude、Cursor、Codex 写作的人**：装上 MCP 插件，在对话里直接说“去一下 AI 味”
- 🛠 **开发者**：把去 AI 味接进你自己的写作工具、发文流水线或 SaaS

<p align="center"><img src="https://raw.githubusercontent.com/Cunwo/ziranxie/main/docs/site.png" width="760" alt="自然写网页版：中文去AI味、去AIGC在线工具"></p>

## 适用场景

| 场景 | 解决什么问题 |
| --- | --- |
| **小说去AI味** | AI 辅助写的网文、短篇小说，对话和叙述一股模板腔。改写后句式有长有短，读起来像作者自己写的 |
| **公众号文章去AI味** | 公众号、头条、小红书的稿子被平台判成 AI 内容、限流。改写后去除 AI 痕迹，保留原文观点和数据 |
| **论文写作降AIGC率** | 论文、报告、作业里 AI 生成的段落，AIGC 检测率高。改写后降低 AI 率，专业术语、数字、引用保持不变 |
| **朱雀检测 / AI 检测** | 腾讯朱雀等 AI 检测显示“AI 特征”。改写后用户实测朱雀检测显示“人工特征显著”、100%人工（结果因文本而异） |

一句话：**去AI味、去AIGC、降AI率、降AIGC、去除AI痕迹、提高人工特征**，都是它要做的事。

## 效果

改写强度 4，真实输出，没有手动修改：

<table>
<tr><th width="50%">原文（AI 生成）</th><th>自然写改写后</th></tr>
<tr><td>

在当今快速发展的数字化时代，人工智能技术正以前所未有的速度深刻改变着我们的生活方式。……然而，值得注意的是，AI 生成的内容往往存在句式单一、表达空洞等问题。因此，我们需要在享受技术便利的同时，保持独立思考的能力。总而言之，只有合理利用人工智能，才能真正实现人与技术的和谐共生。

</td><td>

在当今这个迅速发展起来的数字化时代里，人工智能的技术以惊人的力度改变了人们的生活方式。……但是要注意到的是，人工智能生成的内容一般都会有句子结构单一、含义空白等缺点。所以我们在享受技术带来的方便的时候要保留自己的判断能力。总之一句话，如果能正确地使用人工智能的话，人和机器就可以一起生活在一起了。

</td></tr>
</table>

用户实测：改写后的文章在腾讯朱雀 AI 检测中显示“人工创作特征显著”。

<p align="center"><img src="https://raw.githubusercontent.com/Cunwo/ziranxie/main/docs/zhuque-result.png" width="260" alt="朱雀 AI 检测结果：人工特征 100%"></p>

> 检测结果因文本而异，自然写不保证任何检测工具的判定。改写后请自己通读校对。

## 去AI味 Skill：Claude Code / Codex 直接用

仓库里带了一个 **去AI味 Skill**（[`skills/qu-ai-wei`](https://github.com/Cunwo/ziranxie/tree/main/skills/qu-ai-wei)），整理了中文 AI 味的常见写法和改法：套话开头、首先其次最后、排比三连、空泛拔高、万能结尾，以及小说、公众号、论文各自的特征（[完整清单](https://github.com/Cunwo/ziranxie/blob/main/skills/qu-ai-wei/references/ai-patterns.md)）。

- **不用 API Key 也能用**：AI 按清单逐句改写，事实和数字不动
- **配了自然写 API Key**：自动调用自然写一键改写整篇，再按清单通读修补，长文和要过朱雀检测的稿子更稳

装好之后，对 AI 说“把这段去一下AI味”“帮我降一下这篇论文的AIGC率”“这章小说读着太像AI了，改改”就会触发。

**Claude Code 一键安装**（Skill 和 MCP 插件一起装）：

```text
/plugin install qu-ai-wei --marketplace Cunwo/ziranxie
```

老版本 Claude Code 分两步：`/plugin marketplace add Cunwo/ziranxie`，然后 `/plugin install qu-ai-wei@ziranxie`。

**手动安装**（Claude Code、Codex 等支持 `SKILL.md` 的工具）：

```bash
git clone https://github.com/Cunwo/ziranxie.git
cp -r ziranxie/skills/qu-ai-wei ~/.claude/skills/   # Claude Code
cp -r ziranxie/skills/qu-ai-wei ~/.codex/skills/    # Codex
```

按 Skill 规则改写的示例（没有调用 API，信息和数字保持不变）：

> **原文**：在当今快速发展的数字化时代，人工智能技术正以前所未有的速度深刻改变着我们的生活方式。首先，AI 极大地提升了工作效率，让许多重复性任务得以自动化完成。其次，它为内容创作提供了全新的可能性。值得注意的是，2025 年国内 AI 写作用户已超过 2.3 亿。总而言之，只有合理利用人工智能，才能真正实现人与技术的和谐共生。
>
> **改后**：人工智能正在改变我们的生活，而且变得很快。不少重复、机械的活儿，现在交给 AI 就能自动做完，效率高了一大截；写文章、做内容，也多了一个随叫随到的帮手。到 2025 年，国内用 AI 写作的人已经超过 2.3 亿。说到底，AI 得用对地方，人和技术才能处得好。

## 30 秒上手

**1. 拿到 API Key**

[注册自然写](https://zrx.plannote.cn/?from=github)（注册即送免费试用额度），在 **套餐与账户 → 我的 API Key** 里创建一把密钥。

**2. 保存密钥**

```bash
npx ziranxie login
```

**3. 改写**

```bash
npx ziranxie 文章.md -o auto          # 生成 文章.自然写.md
npx ziranxie 文章.md -l 4 > 新稿.md    # 强度 4，输出到新文件
pbpaste | npx ziranxie | pbcopy       # macOS：改写剪贴板里的文字
```

需要 Node.js 18 或更高版本。想全局安装：`npm i -g ziranxie`，之后直接用 `ziranxie`。

## 命令行用法

```text
ziranxie <文件>                改写文件，结果输出到屏幕
ziranxie <文件> -o <输出文件>  结果写入文件；-o auto 写到“原文件名.自然写.扩展名”
cat a.md | ziranxie            从标准输入读取
ziranxie login                 保存 API Key（~/.ziranxie/config.json）
ziranxie me                    查看剩余额度
ziranxie mcp                   以 MCP 服务运行

-l, --level <1-5>   改写强度，默认 3。越高改动越大
    --key <密钥>     临时指定 API Key（也可用环境变量 ZIRANXIE_API_KEY）
    --json           输出 JSON，包含保留原文的段落数
-q, --quiet          不显示进度
```

超过 2 万字的长文会在段落处自动切开，依次处理，再按原顺序拼回去。

批量改写一个文件夹：

```bash
for f in drafts/*.md; do npx ziranxie "$f" -o auto; done
```

## MCP 插件：在 Claude / Cursor / Codex 里用

装好之后，直接在对话里说“把这段去一下 AI 味”或“把 draft.md 改自然一点”，AI 会自动调用自然写。

提供三个工具：

| 工具 | 作用 |
| --- | --- |
| `humanize_text` | 改写一段文字，返回结果 |
| `humanize_file` | 改写本地文件，另存为 `原文件名.自然写.md`，不覆盖原文件 |
| `get_quota` | 查看剩余额度 |

<details open>
<summary><b>Claude Desktop / Claude Code</b></summary>

Claude Code 一行命令：

```bash
claude mcp add ziranxie -e ZIRANXIE_API_KEY=你的密钥 -- npx -y ziranxie mcp
```

Claude Desktop：编辑 `claude_desktop_config.json`（设置 → 开发者 → 编辑配置）：

```json
{
  "mcpServers": {
    "ziranxie": {
      "command": "npx",
      "args": ["-y", "ziranxie", "mcp"],
      "env": {"ZIRANXIE_API_KEY": "你的密钥"}
    }
  }
}
```
</details>

<details>
<summary><b>Cursor</b></summary>

`~/.cursor/mcp.json` 或项目里的 `.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "ziranxie": {
      "command": "npx",
      "args": ["-y", "ziranxie", "mcp"],
      "env": {"ZIRANXIE_API_KEY": "你的密钥"}
    }
  }
}
```
</details>

<details>
<summary><b>Codex CLI</b></summary>

`~/.codex/config.toml`：

```toml
[mcp_servers.ziranxie]
command = "npx"
args = ["-y", "ziranxie", "mcp"]
env = { ZIRANXIE_API_KEY = "你的密钥" }
```
</details>

<details>
<summary><b>Windows 提示</b></summary>

如果客户端找不到 `npx`，把 `"command": "npx"` 改成 `"command": "cmd"`，`args` 改成 `["/c", "npx", "-y", "ziranxie", "mcp"]`。
</details>

运行过 `npx ziranxie login` 的话，配置里的 `env` 可以省略，插件会读取已保存的密钥。

## 在代码里调用

```js
import {Ziranxie} from 'ziranxie'

const zrx = new Ziranxie({apiKey: process.env.ZIRANXIE_API_KEY})

const result = await zrx.humanize(article, {
  level: 3,
  onProgress: p => console.log(`${p.part}/${p.parts} ${p.percent}%`),
})
console.log(result.content)    // 改写后的全文
console.log(result.preserved)  // 检查未通过、保留原文的段落数

const quota = await zrx.me()
console.log(quota.remaining)   // 剩余字数
```

- 零依赖，自带 TypeScript 类型
- 任意长度，自动分段
- 网络错误、限流、服务端错误自动重试；每个任务带幂等编号，重试不会重复扣费
- 传 `signal` 可以取消，服务端任务同步取消，预留的额度会退回

不用 Node 的话，可以直接调 HTTP 接口，见 [接口文档](https://zrx.plannote.cn/api.html)。

## 价格

按输入字数计费，**网站、命令行、MCP、API 共用同一份额度**。有字数包，也有包月（每天固定字数）。注册即送免费试用额度，用完后在[套餐与账户](https://zrx.plannote.cn/account.html?from=github#buy)购买。

## 常见问题

**改写会不会改错内容？**
每段改完会检查数字和长度，检查没通过的段落保留原文，`--json` 输出里的 `preserved` 就是这类段落的数量。人名、地名、日期、数字都会保留。即便如此，发布前还是请自己通读一遍。

**原文会被保存吗？**
任务完成后，原文从服务端的任务记录中清除，结果保留 24 小时供查询。

**强度选几？**
默认 3，大多数稿件够用。想改动更大可以用 4 或 5，代价是离原文更远。

**这个仓库开源了什么？**
客户端：命令行、MCP 插件和 SDK，MIT 协议，可以随意修改和集成。改写模型和服务端不开源，由 [自然写](https://zrx.plannote.cn/?from=github) 提供。

## English

**ziranxie** is the official open-source client for [自然写 (Ziranxie)](https://zrx.plannote.cn/?from=github), a service that rewrites AI-generated **Chinese** text so it reads as human-written, while keeping meaning, facts, names and numbers intact.

- **Skill** for Claude Code / Codex: `/plugin install qu-ai-wei --marketplace Cunwo/ziranxie`. Works without an API key
- **CLI**: `npx ziranxie article.md -o auto`
- **MCP server** for Claude, Cursor, Codex: `npx -y ziranxie mcp`, tools `humanize_text`, `humanize_file`, `get_quota`
- **SDK**: `new Ziranxie({apiKey}).humanize(text)`. Zero dependencies, typed, auto-chunks long text, retries safely with idempotency keys

Get an API key at [zrx.plannote.cn](https://zrx.plannote.cn/?from=github) (free trial quota on sign-up). Usage is billed per input character, shared between the website and the API.

## License

[MIT](LICENSE)。问题和建议请提 [Issue](https://github.com/Cunwo/ziranxie/issues)。改写服务由 [自然写](https://zrx.plannote.cn/?from=github) 提供。
