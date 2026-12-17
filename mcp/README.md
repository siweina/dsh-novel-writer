# dsh-novel-writer — stdio MCP 服务器

把 **dsh-novel-writer** 插件的 **9 个正交 `novel_*` 领域工具**，以标准 **MCP（Model Context Protocol）stdio 服务器**暴露给 Claude Desktop、Cursor 等任意 MCP 客户端。

- **零业务复制**：服务器用 stub ctx 启动插件（`lib/index.js` 的 `apply()`），捕获 `{ name, description, parameters, execute, output }` 工具定义，再映射 MCP 的 `tools/list` / `tools/call`。
- **工具清单单一事实源**：启动时从 `lib/manifest.js` / `lib/core.js` 的 `ALL_TOOLS` 派生并核对实际注册表；插件增删工具只需同步清单，不需在 MCP 服务器硬编码数量。
- **零外部依赖**：只使用 Node 内置模块，手写 JSON-RPC 2.0。
- **stdout 只走协议帧**：所有日志写 stderr，绝不污染协议通道。

要求：Node.js **>= 22.13.0**（使用内置 `node:sqlite`；DSH Desktop 内置 Node 24，不受影响）。启动时先于插件加载校验版本，不满足则仅写 stderr 并非零退出。

---

## 0. 安全边界

| 限制 | 说明 | 放开方式 |
|---|---|---|
| 工具参数 `root` 必须落在 `--root` 之内 | 越界 root 被拒绝并回退到启动时书库根，stderr 留日志 | 把 `--root` 指向目标书库根 |
| `novel_library(action="import")` 的 `src` 默认限根内 | 防止把任意目录文件复制进书库；`mode="apply"` + `move:true` 还会移动源文件 | 确认来源可信后加 `--allow-external-src` |
| 单行报文上限 4 MiB | 超限整行丢弃，后续行照常处理 | 无 |
| 单个响应帧上限 8 MiB | 避免客户端不读时无限积压 | 分段读取正文或缩小请求 |
| stderr 默认不打印正文与堆栈 | 错误只记一行摘要，避免绝对路径/书名进入客户端日志 | 需要完整堆栈时用 `DEBUG=1` |
| 派生路径必须留在书库根内 | `novels/<book>`、`.novel-writer` 等通过联接或符号链接越界时拒绝调用 | 使用真实目录并移除越界联接 |

## 1. 快速开始

```bash
# 推荐：npx 直接拉起（-p 指定包名，bin 名为 dsh-novel-writer-mcp）
npx -y -p dsh-novel-writer dsh-novel-writer-mcp --root /abs/path/to/novels-workspace

# 或已装进项目后直接启动
node /abs/path/to/dsh-novel-writer/mcp/server.mjs --root /abs/path/to/novels-workspace
```

手动冒烟：

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"novel_library","arguments":{"action":"books"}}}' \
| node mcp/server.mjs --root /abs/path/to/novels-workspace
```

## 2. 客户端配置

### Claude Desktop

配置文件：Windows `%APPDATA%\Claude\claude_desktop_config.json`；macOS `~/Library/Application Support/Claude/claude_desktop_config.json`；Linux `~/.config/Claude/claude_desktop_config.json`。

```json
{
  "mcpServers": {
    "dsh-novel-writer": {
      "command": "npx",
      "args": ["-y", "-p", "dsh-novel-writer", "dsh-novel-writer-mcp", "--root", "/绝对路径/novels-workspace"]
    }
  }
}
```

也可以把 `command` 写成 `node`、`args` 指向包内 `mcp/server.mjs`。路径必须是绝对路径；Windows 可使用正斜杠。

### Cursor

项目级 `.cursor/mcp.json` 或全局 `~/.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "dsh-novel-writer": {
      "command": "node",
      "args": ["/abs/path/to/dsh-novel-writer/mcp/server.mjs", "--root", "/abs/path/to/novels-workspace"]
    }
  }
}
```

### Web UI 与 Antigravity 侧栏

```bash
npm run ui -- --root /abs/path/to/novels-workspace --port 3847
node mcp/server.mjs --root /abs/path/to/novels-workspace --ui --ui-port 3847
node tools/install-antigravity-ui.mjs --root /abs/path/to/novels-workspace
node tools/install-antigravity-ui.mjs --apply --root /abs/path/to/novels-workspace
```

> 独立 Web UI / Antigravity 侧栏仅面向本机个人单人使用：默认绑定 `127.0.0.1` 并校验 `Host` / `Origin`，请勿反代或暴露给他人。不可逆操作均需面板内显式文字确认。

## 3. 命令行参数与环境变量

| 名称 | 说明 |
|---|---|
| `--root <path>` / `--root=<path>` | 书库根目录；优先级最高，同时作为 `root` / `src` 越界判定基准 |
| `--preset <name>` / `--preset=<name>` | 工具暴露预设：`all` / `writing` / `revising` / `auditing` / `setup`，默认 `all` |
| `--allow-external-src` | 放开 `novel_library(action="import")` 的 `src` 限制 |
| `--ignore-plugin-load-error` | 插件加载失败时仍应答 `initialize`，后续请求回 `-32603` |
| `--ui` | 同时启动本地回环 Web UI，URL 只写 stderr |
| `--ui-port <n>` | Web UI 端口，默认 `0` 自动分配 |
| `DEBUG=1` | stderr 输出完整错误堆栈 |
| `DSH_NOVEL_WRITER_ROOT` | 书库根，优先级低于 `--root` |
| `DSH_NOVEL_WRITER_PRESET` | 工具预设，优先级低于 `--preset` |
| `DSH_NOVEL_WRITER_UI=1` | 等价于 `--ui` |
| `DSH_NOVEL_WRITER_UI_PORT` | Web UI 端口 |
| `DSH_NOVEL_WRITER_STATE` | 插件状态文件路径 |
| `DSH_HOME` | 插件 UI 配置目录基准 |

**root 优先级**：`--root` > `DSH_NOVEL_WRITER_ROOT` > `process.cwd()`。

**preset 优先级**：`--preset` > `DSH_NOVEL_WRITER_PRESET` > 默认 `all`（忽略空白与大小写）。未知预设会告警并回退 `all`。每个非 `all` 预设均保留 `novel_library` 与防死锁的 `novel_system`：

| 预设名 | 适用场景 | 暴露工具（精确清单） |
|---|---|---|
| `all` | 全量模式（9 个） | 全部 9 个工具 |
| `writing` | 写新章（7 个） | `novel_library`、`novel_brief`、`novel_write`、`novel_bible`、`novel_plot`、`novel_search`、`novel_system` |
| `revising` | 改稿（6 个） | `novel_library`、`novel_review`、`novel_style`、`novel_bible`、`novel_search`、`novel_system` |
| `auditing` | 审计（7 个） | `novel_library`、`novel_review`、`novel_style`、`novel_plot`、`novel_bible`、`novel_search`、`novel_system` |
| `setup` | 建资料（5 个） | `novel_library`、`novel_bible`、`novel_plot`、`novel_style`、`novel_system` |

调用不在当前预设内的已注册工具时，服务器写 stderr 并返回 `isError: true`；调用不存在的工具名回 `-32602`。

### root、src 与动态工具列表

- 每次 `tools/call` 时，未显式传 `root`（或传空串）会注入启动时书库根；显式 `root` 必须落在该根之内，越界会拒绝并回退。
- `novel_library(action="import")` 的 `src` 默认必须落在书库根内；加 `--allow-external-src` 后不再检查 `src`，但 `root` 限制不受影响。
- 每次 `tools/list` 都会在预设过滤基础上实时检查 `state.json` 的 `tools` 开关；关闭的工具从清单隐藏。`novel_system` 始终可见，状态文件损坏时 fail-open。
- 若客户端在旧清单下仍调用已关闭工具，会返回 `isError: true`，提示通过 `novel_system(action="config")` 或 UI 重新开启。

## 4. 工具清单（9 个）

| # | 工具 | 用途 |
|---|---|---|
| 1 | `novel_library` | 书库与章节：`books` / `chapters` / `read` / `import` / `delete` |
| 2 | `novel_brief` | 开写包：写前一次取齐承接口、大纲、人物、伏笔、用语、基线、锚段与禁用清单 |
| 3 | `novel_write` | 正文写入：`mode="chapter"` 写正式章节；`mode="draft"` 追加草稿镜像 |
| 4 | `novel_review` | 质检与改稿台：`plan` / `verify` / `mark` / `check` / `continuity` / `audit` / `audit_brief` / `audit_verify` |
| 5 | `novel_style` | 文风画像：`profile` 生成 Median+MAD 六维基线；`analyze` 输出客观句式与密度 |
| 6 | `novel_bible` | 创作资料库：`settings` / `outline` / `lexicon` / `summary` |
| 7 | `novel_plot` | 伏笔与结构图：`list` / `add` / `update` / `resolve` / `scan` / `graph` |
| 8 | `novel_search` | 本地 512 维语义检索与原著锚段召回 |
| 9 | `novel_system` | 配置 9 工具与功能开关；脱敏诊断与事件日志 |

每个工具的 `inputSchema` 就是插件注册时声明的 `parameters`（原样透传，未做改写）。

## 5. 协议实现

支持协议版本：`2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`。客户端请求受支持版本时原样回显，否则回最新支持版本。

| 方法 | 行为 |
|---|---|
| `initialize` | 返回协商后的 `protocolVersion`、`capabilities: { tools: {} }`、`serverInfo` |
| `notifications/initialized` | 通知，无响应 |
| `notifications/cancelled` | 取消命中的在途 `tools/call` |
| `tools/list` | 返回当前预设与开关过滤后的工具清单 |
| `tools/call` | 成功返回 `content: [{ type: "text", text }]`；预设外工具回 `isError: true` |
| `tools/call`（未知工具） | 协议错误 `-32602` |
| `ping` | `{}` |
| 未知方法 | `-32601` |
| 非法 JSON 行 | `-32700` 后继续读流 |
| 带 id 的 `notifications/*` | `-32600` |
| 批量请求 | `2024-11-05` / `2025-03-26` 逐条处理；`2025-06-18` 及以后回 `-32600` |

### 输出与错误

优先使用插件 `output.render(args, value)`：字符串直接采用，`[{ type: "text", text }]` 数组拼接 text；否则回退 `JSON.stringify(value, null, 2)`。

工具执行出错不会中断进程：

```json
{
  "content": [{ "type": "text", "text": "错误：<message>" }],
  "isError": true
}
```

默认插件加载失败会 `exit(1)`；加 `--ignore-plugin-load-error` 后可收到 `-32603` 错误帧。

**通道纪律**：stdout 只写 JSON-RPC 帧；启动信息、工具错误摘要、非法行告警全部写 stderr。插件内部 `console.log/info/debug` 也会改道 stderr。

## 6. 测试

测试不在 npm 包里，请在 Git 仓库副本运行：

```bash
node --check mcp/server.mjs
node --test test/architecture-guard-test.mjs
node --test test/tools/v900-nine-tools-mcp-test.mjs
```

MCP 测试覆盖握手与版本、9 工具清单与 schema 透传、真实调用、render 文本、root/src 越界、工具抛错隔离、未知工具/方法、错误帧、批量请求、stderr 隐私、stdout 纯净性与退出行为。

## 7. 排障

| 现象 | 处理 |
|---|---|
| 启动即退出并提示 Node 版本不支持 | 升级到 Node.js >= 22.13.0 |
| 工具返回空书库 | 用 `novel_library(action="books")` 查看 `root`；确认 `--root` 指向包含 `novels/` 的目录 |
| `src` 越界 | 确认来源可信后加 `--allow-external-src` 重启 |
| 显式 `root` 被忽略 | 该 root 越界，已回退到启动根；改到 `--root` 之内 |
| 客户端看不到工具 | 检查 `server.mjs` 绝对路径、Node PATH、预设与 `state.json` 开关；用始终可见的 `novel_system` 恢复 |
| 开关改完后列表未更新 | 服务器只在下次 `tools/list` 时实时过滤；让客户端重新拉取或重连 |
| 首次语义检索较慢 | 本地模型懒加载并建索引，首次耗时较长；可发 `notifications/cancelled` 取消 |
| 正文乱码 | 章节文件需为 UTF-8 |
| Windows 路径报错 | JSON 中使用正斜杠或转义反斜杠 |
