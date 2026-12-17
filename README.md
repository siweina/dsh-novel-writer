# 📚 dsh-novel-writer — 给网文作者的本地写作工作台

[English](./README.en.md) | 中文

[![npm version](https://img.shields.io/npm/v/dsh-novel-writer.svg?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-novel-writer)
[![npm downloads](https://img.shields.io/npm/dm/dsh-novel-writer.svg?style=flat-square&color=green)](https://www.npmjs.com/package/dsh-novel-writer)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.13-339933.svg)](https://nodejs.org)
[![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.1.1--rc.2-4b8bbe.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![GitHub stars](https://img.shields.io/github/stars/siweina/dsh-novel-writer.svg?style=flat-square&color=orange)](https://github.com/siweina/dsh-novel-writer/stargazers)

**v9.0 架构：9 个正交领域工具，贯通「动笔前取材料 → 正文写入 → 量化自检 → 改稿审计 → 跨章维护 → 诊断清理」完整创作闭环。**
随包附带 24 MB 中文语义模型（`bge-small-zh-v1.5`，WASM 本地推理）——**零 API 费用、正文不出本机、只测算与引导而不代写**。
面向 **DeepSeek Harness（DSH）**，亦支持内置 **stdio MCP 服务器**、**`--ui` 独立 Web UI** 与 **Antigravity 侧边辅栏插件**。

[官网](https://siweina.github.io/dsh-novel-writer/) · [技术文档（9 个工具）](https://siweina.github.io/dsh-novel-writer/tools/) · [核心能力](#核心能力) · [安装与快速上手](#安装与快速上手) · [v8.4→v9.0 迁移](#v84--v90-工具迁移对照22--9) · [MCP 服务器](#mcp-服务器非-dsh-用户) · [架构地图](ARCHITECTURE.md) · [更新日志](./CHANGELOG.md)

> **模块地图与构建边界**：仓库模块划分与构建边界见 [`ARCHITECTURE.md`](ARCHITECTURE.md)；前端产物 `lib/client.js` 由 `client/` 源码构建生成（`npm run build`）。

---

## 核心能力

- **9 工具 schema 压半（约 6.7 KB）**：22 个细碎入口收敛为 9 个正交领域工具，用 `action` / `mode` / `section` 分发；工具名更少、描述更短，客户端每轮加载的 schema 与选择成本显著下降。
- **系统提示默认 0 token**：日常工作流不再由 `lib/prompts.js` 重复注入，统一由 `skills/novel-writing/SKILL.md` 承载；只有用户开启可选写作模式或宿主兜底提示时才注入对应文本。
- **`Median + MAD` 同书稳健自比**：六维文笔基线以同书中位数和 MAD 为核心，极端章节不再把均值与标准差拉偏；对照样本 **`n < 5` 时显式采用保守回退尺度**，并在返回说明中披露。
- **无标签 512 维同书语义气质云**：`auditChapterToneDrift` 用同书参考块向量的归一化质心和 Median/MAD 估计目标章漂移，返回 Top-3 最近原著锚段与 Top-2 偏离块；**不再生成 12 轴主观氛围标签**，氛围理解交还宿主大模型结合上下文判断。
- **客观分析与写作判断分离**：`novel_style(action="analyze")` 只输出九类句式、句长节奏、风格指纹与密度；`novel_review` 负责定位、复测、连贯性审计和对抗性审计，不生成改写正文。
- **本地优先与安全维护**：语义检索、风格测量与向量审计均在本机完成；按书删除默认预览并移入回收站，诊断报告只含元数据，可安全分享。

> **语言范围说明**：词表、语用规范、句式规则与随包中文语义模型均面向中文小说语料构建与调优，目前不支持英文等非中文作品分析。

---

## 安装与快速上手

### 1. 安装（DSH 插件）

```sh
dsh plugin add dsh-novel-writer                     # 方式一：npm（推荐，指定配置加 --profile <名称>）
dsh plugin add github:siweina/dsh-novel-writer#main # 方式二：GitHub
```

要求 **Node.js ≥ 22.13**、**DSH ≥ 0.1.1-rc.2**。安装后重启 DSH，左栏主导航会出现「写作助手功能」入口。不用 DSH 可直接走 [MCP 服务器](#mcp-服务器非-dsh-用户)。

### 2. 一章完整闭环

将章节文件放入 `novels/<书名>/`（如 `第01章.md`、`第02章.md`），在对话里按顺序说：

| 步骤 | 你说什么 | 调用工具 | 拿到什么 |
|---|---|---|---|
| ① **定位** | 「看看书库里有哪些书」 | `novel_library(action="books")` | 作品、章数与总字数 |
| ② **取材料** | 「给下一章取材料」 | `novel_brief` | 承接口、大纲、人物、伏笔、用语、基线、锚段与禁用清单 |
| ③ **动笔** | 「写入第 N 章」 | `novel_write(mode="chapter")` | 正式章节文件；聊天模式用 `mode="draft"` 分段提交 |
| ④ **自检** | 「自检第 N 章」 | `novel_review(action="check")` | 风格相似度、偏差清单、六维对照与语义气质云 |
| ⑤ **改稿** | 「把这章排成改稿清单」 | `novel_review(action="plan")` | 带行号、目标与锚段的有序待办；改完可 `verify` 复测 |
| ⑥ **维护** | 「看看全书结构」 | `novel_plot(action="graph")` | 伏笔跨度、人物缺席、剧情线空档与大纲走偏排查 |

---

## 提供的工具（9 个）

> 各工具完整参数、返回要点与调用示例见 [在线工具文档](https://siweina.github.io/dsh-novel-writer/tools/)。

| 领域 | 工具 | 说明 |
|---|---|---|
| **书库与章节** | `novel_library` | `books` / `chapters` / `read` / `import` / `delete`：作品、章节、分段阅读、导入与回收站维护 |
| **开写包** | `novel_brief` | 写前一次取齐承接口、大纲、人物、伏笔、用语、基线、锚段与禁用清单 |
| **正文写入** | `novel_write` | `chapter` 写正式章节；`draft` 只追加草稿镜像，并按程序阈值返回 `continue` / `ask_user` |
| **质检与改稿台** | `novel_review` | `plan` / `verify` / `mark` / `check` / `continuity` / `audit` / `audit_brief` / `audit_verify` |
| **文风画像** | `novel_style` | `profile` 生成 Median+MAD 六维基线；`analyze` 输出客观句式分布、指纹与密度 |
| **创作资料库** | `novel_bible` | `settings` / `outline` / `lexicon` / `summary` 四个分区维护创作资料 |
| **伏笔与结构图** | `novel_plot` | `list` / `add` / `update` / `resolve` / `scan` / `graph` |
| **语义检索** | `novel_search` | 本地 512 维向量检索，召回相关段落与原著锚段 |
| **系统与诊断** | `novel_system` | `config` 管理 9 工具与功能开关；`diagnose` 输出脱敏体检报告或事件日志 |

## v8.4 → v9.0 工具迁移对照（22 → 9）

| v8.4 工具 | v9.0 入口 | 迁移说明 |
|---|---|---|
| `novel_books`、`novel_chapters`、`novel_read` | `novel_library` | 分别使用 `action="books"` / `"chapters"` / `"read"` |
| `novel_import` | `novel_library` | `action="import"`，保留 `mode="scan" / "apply"` |
| `novel_delete_book` | `novel_library` | `action="delete"` + `deleteAction="preview" / "apply" / "list" / "restore" / "purge"` |
| `novel_chapter_brief` | `novel_brief` | 参数收敛为 `book` / `chapter` / `budget` / `root` |
| `novel_new_chapter`、`novel_draft` | `novel_write` | 分别使用 `mode="chapter"` / `"draft"` |
| `novel_style_check`、`novel_fix_plan`、`novel_continuity_check` | `novel_review` | 使用 `action="check"` / `"plan"` / `"continuity"`；复测与审计动作同入口 |
| `novel_style_report`、`novel_sentence_analysis` | `novel_style` | 分别使用 `action="profile"` / `"analyze"` |
| `novel_settings`、`novel_outline`、`novel_lexicon`、`novel_summary` | `novel_bible` | 分别使用 `section="settings"` / `"outline"` / `"lexicon"` / `"summary"` |
| `novel_plot` | `novel_plot` | 保留工具名，`done` 动作迁移为 `resolve` |
| `novel_semantic_search` | `novel_search` | 参数精简为 `book` / `query` / `top` / `root` |
| `novel_sentence_config`、`novel_diagnose` | `novel_system` | 分别使用 `action="config"` / `"diagnose"` |
| `novel_keywords` | `novel_bible` | 独立词频入口退役；高频候选转用 `section="lexicon", action="scan"` |

---

## MCP 服务器（非 DSH 用户）

包内自带本地 **stdio MCP 服务器**（`mcp/server.mjs`），在 Claude Desktop / Cursor 等客户端的配置文件中使用：

```json
{
  "mcpServers": {
    "dsh-novel-writer": {
      "command": "npx",
      "args": ["-y", "-p", "dsh-novel-writer", "dsh-novel-writer-mcp", "--root", "/你的小说库路径"]
    }
  }
}
```

- 包名（`dsh-novel-writer`）与可执行名（`dsh-novel-writer-mcp`）不同，请保留 `-p` 参数；
- 书库根目录优先级：`--root` > `DSH_NOVEL_WRITER_ROOT` > 当前工作目录；
- `--preset <all|writing|revising|auditing|setup>` 按场景裁剪 `tools/list`，并与 `state.json` 取交集；每个预设都保留 `novel_library` 与防死锁的 `novel_system`；
- 参数中的 `root` 与 `novel_library(action="import")` 的 `src` 默认限制在书库根内（确需导入库外目录时传 `--allow-external-src`）。细节见 [mcp/README.md](./mcp/README.md)。

**独立 Web UI 与 Antigravity 侧栏**：

```sh
npm run ui
node mcp/server.mjs --ui --ui-port 3789 --root /你的小说库路径
node tools/install-antigravity-ui.mjs --apply
```

> 独立 Web UI / Antigravity 侧栏仅面向本机个人单人使用：严格绑定 `127.0.0.1` 回环并校验 `Host` / `Origin`，请勿反代或暴露给他人。

---

## 配置、数据目录与安全边界

**插件配置**：

```yaml
- id: novel-writer
  config:
    root: 'D:/我的小说库'
    allowLanState: false
```

**目录布局**：

- `novels/<书名>/` 存放章节正文；`novels/创作资料/<书名>/` 存放大纲、人物卡与钩子等 Markdown；
- `<书库根>/.novel-writer/cache.sqlite`（WAL 模式）集中存储可重算的派生缓存（逐章六维测量、分析缓存、512 维语义索引与审计向量）；**绝不存放正文**，损坏自动重建，随时可安全删除；
- `<书库根>/.novel-writer/` 其余文件保持可读 JSON：`plots`、`settings`、`packs`、`summaries`、`audits`、`style-reports`、`baseline`、`lexicon`、`drafts`、`analysis` / `embedding` 兼容缓存与 `trash` 回收站；
- 状态目录存放全局开关与本地日志；可通过 `DSH_NOVEL_WRITER_STATE` 覆盖状态文件路径。

**依赖、权限与边界**：

- 运行时依赖：`onnxruntime-web`、`@huggingface/tokenizers`；无生命周期脚本；
- 唯一外呼为 GitHub Releases API 版本检查（3 秒超时、24 小时缓存、不含书库信息）；
- 日志参数摘要只记录定位字段与正文长度，分享层进一步剔除自由文本；
- 语义引擎不可用时自动降级；缓存/状态损坏只影响当前重算或回退默认，不静默伪报成功。

---

## 许可证

[MIT](./LICENSE)

🔗 [官网](https://siweina.github.io/dsh-novel-writer/) · [技术文档](https://siweina.github.io/dsh-novel-writer/tools/) · [更新日志](./CHANGELOG.md) · [MCP 手册](./mcp/README.md) · [GitHub](https://github.com/siweina/dsh-novel-writer) · [npm](https://www.npmjs.com/package/dsh-novel-writer)
