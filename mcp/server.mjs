#!/usr/bin/env node
/**
 * dsh-novel-writer — stdio MCP 服务器
 *
 * 让 Claude Desktop / Cursor / 任何 MCP 客户端直接使用插件的 novel_* 工具（当前 9 个）。
 * 实现方式：不复制任何业务逻辑——用 stub ctx 启动插件（lib/index.js 的 apply()），
 * 捕获它注册的 { name, description, parameters, execute, output } 工具定义，
 * 再把 MCP 的 tools/list / tools/call 映射到这些定义上。
 * v4.3.0 修正：工具数与 stub ctx 暴露的服务面（tools/systemPrompt/inject 的 webServer+skills+effect）。
 * v5.0.0：工具数校验改为从 lib/core.js 的 ALL_TOOLS 派生（不再硬编码），因此**插件新增工具时本文件无需改动**；
 *         只有插件改用别的宿主服务时才需要同步下面的 stub ctx。
 *
 * 协议：换行分隔的 JSON-RPC 2.0（stdio），stdout 只走协议帧，日志一律写 stderr。
 * 依赖：仅 Node 内置模块（不依赖 @modelcontextprotocol/sdk）。
 *
 * 用法：node mcp/server.mjs [--root <书库根目录>] [--preset <all|writing|revising|auditing|setup>] [--allow-external-src] [--ignore-plugin-load-error] [--ui] [--ui-port <端口>]
 *   --root 缺省时读环境变量 DSH_NOVEL_WRITER_ROOT，再缺省用 process.cwd()。
 *   --preset 缺省时读环境变量 DSH_NOVEL_WRITER_PRESET，再缺省用 all；控制暴露的工具预设子集。
 *   --ui / DSH_NOVEL_WRITER_UI=1：同时启动独立 Web UI（URL 只写 stderr，绝不污染 stdout）；可用 --ui-port / DSH_NOVEL_WRITER_UI_PORT 指定端口（默认 0 自动分配）。
 *   v4.3.0：工具参数里的 root 必须落在 --root 之内；novel_library(action="import") 的 src 同样默认限根内，
 *           确需导入外部目录时加 --allow-external-src。
 *   --ignore-plugin-load-error：插件 apply() 失败时不再直接 exit(1)，改为照常应答 initialize，
 *           此后每个请求回 -32603 说明原因（便于客户端看到 JSON-RPC 错误帧而不是"管道被关闭"）。
 *   DEBUG=1 环境变量：stderr 额外打印完整错误堆栈（默认只打一行摘要，避免绝对路径/书名泄漏）。
 */

import { lstatSync, readFileSync, readlinkSync, realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const PLUGIN_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// v4.3.0：MCP 生命周期「版本协商」——客户端在 initialize 里请求的版本若受支持，服务端 **MUST** 原样回；
// 否则回自己支持的最新版本（规范原文见 specification/2025-11-25/basic/lifecycle#version-negotiation）。
// 顺序即"新→旧"，表首同时作为默认与回退版本。
const SUPPORTED_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const PROTOCOL_VERSION = SUPPORTED_PROTOCOL_VERSIONS[0];
/** 本会话协商出的协议版本（initialize 时确定；未协商前按默认版本处理）。 */
let negotiatedVersion = PROTOCOL_VERSION;
/** JSON-RPC batching 自 MCP 2025-06-18 起被移除（ISO 日期字符串可直接比较大小）。 */
const BATCHING_REMOVED_SINCE = "2025-06-18";
const SERVER_NAME = "dsh-novel-writer";
const SERVER_VERSION = readPackageVersion();
// v4.3.0：单行 JSON-RPC 报文长度上限（字节）。超限行整行丢弃并记 stderr——readline 本身不设上限，
// 一条畸形超长行（或忘记换行的巨型 payload）会让缓冲区无界增长直到 OOM。
const MAX_LINE_BYTES = 4 * 1024 * 1024;
const MAX_PENDING_LINES = 32;
// v7.0.1（审查 #2）：单 chunk 写入超时。旧值 2000ms 对"数 MB 响应 + 宿主瞬时卡顿"太短，
// 一次背压抖动就会让服务端自行退出。放宽到 20s，并在 drain 时重置计时（见 writeChunk）。
const OUTPUT_TIMEOUT_MS = 20000;
// 连续超时多少次才判定"客户端真的不读了"并致命退出。第一次超时只放弃当前响应的剩余部分
// 并记 stderr，把连接留给后续请求——偶发卡顿不该杀掉整个 MCP 会话。
const MAX_WRITE_TIMEOUTS = 3;
// A pipe may accept a large amount of data on Windows even when the peer never
// reads it. Cap one response before writing so a pathological tool result cannot
// accumulate indefinitely in the transport or the host process.
const MAX_OUTPUT_FRAME_BYTES = 8 * 1024 * 1024;
// DEBUG=1 时 stderr 才输出完整错误堆栈（默认只输出一行摘要，见 logError）
const DEBUG = process.env.DEBUG === "1";
const WIN32 = process.platform === "win32";
let REDACT_ROOTS = [];

// ---------------------------------------------------------------------------
// v6.3.0 修复（旧清单第 71 条）：进程级异常处理器与 console 改道必须注册在**任何 await 之前**。
// 旧版把它们写在模块底部（插件 import/apply 之后）——插件加载期间（顶层 await 挂起时）产生的
// 浮动 Promise 拒绝没有处理器，Node 默认 --unhandled-rejections=throw 会直接崩进程：实测 exit=1、
// 0 个 JSON-RPC 帧、--ignore-plugin-load-error 完全无效、stderr 是 Node 默认完整堆栈（含绝对路径）。
// 现在放在模块顶部（仍在常量初始化之后、首次 await 之前，log/logError 依赖的 SERVER_NAME/DEBUG 均已就绪）：
// 加载期异常走与底部原来同一条"记 stderr"降级路径；退出码语义不变——uncaughtException 仍 exit 1，
// 加载失败/队列异常照旧 1，EOF 照旧 0，unhandledRejection 仍只记日志不外抛。
//
// stdout 保护：插件内部若出现 console.log/info/debug（当前 lib/ 无此类调用），一律改道 stderr，
// 避免任何一行非 JSON 内容混进协议通道；同样必须早于插件加载，否则加载期日志会落进协议通道。
// ---------------------------------------------------------------------------
process.on("unhandledRejection", (reason) => {
  logError("未处理的 Promise 拒绝：", reason);
});
process.on("uncaughtException", (error) => {
  logError("未捕获异常：", error);
  process.exit(1);
});
for (const method of ["log", "info", "debug"]) {
  console[method] = (...args) => {
    try {
      process.stderr.write(`[plugin:${method}] ${args.map(toText).join(" ")}\n`);
    } catch {
      /* 忽略 */
    }
  };
}

// v8.0.0：在任何动态导入 lib/index.js（及 node:sqlite）之前校验 Node.js 版本（>= 22.13.0）。
// 优先动态加载 ../lib/node-version.js；若测试仅单文件复制 server.mjs，则退回内置极简校验，保持单文件可运行。
// 不支持时仅写 stderr 并 exit(1)，绝不向 stdout 写入任何非 JSON-RPC 内容。
const { formatNodeVersionError, isNodeVersionSupported } = await import("../lib/node-version.js").catch(() => ({
  isNodeVersionSupported(versionStr = process.versions?.node || process.version) {
    const m = /^v?(\d+)\.(\d+)/.exec(String(versionStr || "").trim());
    if (!m) return false;
    const major = Number(m[1]);
    const minor = Number(m[2]);
    return major > 22 || (major === 22 && minor >= 13);
  },
  formatNodeVersionError(versionStr = process.versions?.node || process.version) {
    return `[dsh-novel-writer] Unsupported Node.js ${versionStr}: requires >=22.13.0 for node:sqlite. Please upgrade Node.js or run inside DSH Desktop (bundled Node 24).`;
  },
}));
if (!isNodeVersionSupported()) {
  try {
    process.stderr.write(formatNodeVersionError() + "\n");
  } catch {
    /* 忽略 */
  }
  process.exit(1);
}

/** 读插件 package.json 的 version（服务器版本随插件版本走）。 */
function readPackageVersion() {
  try {
    const pkg = JSON.parse(readFileSync(join(PLUGIN_DIR, "package.json"), "utf8"));
    return typeof pkg.version === "string" && pkg.version.length > 0 ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

/** 任意值 → 可读文本（日志/兜底输出用）。 */
function toText(value) {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (value instanceof Error) return value.stack || value.message;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** 日志只写 stderr——stdout 是 JSON-RPC 协议通道，绝不能被污染。 */
function log(message) {
  try {
    process.stderr.write(`[${SERVER_NAME}-mcp] ${message}\n`);
  } catch {
    /* stderr 不可写时静默（例如父进程已关闭管道） */
  }
}

// v6.3.0（独立校验）：stderr 里不再出现**书库根**的绝对路径。之前只消除了堆栈帧与插件安装路径，
// 但错误消息本身往往内嵌书库根（如「书库中未找到作品目录：F:\…\novels\某书」），仍会进客户端日志。
// 现在把已解析的书库根（及其 resolve / 正斜杠变体）替换成占位符 <书库根>，定位信息（书名、子路径）保留。
function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function redactRoots(text) {
  let out = text;
  const allForms = new Set();
  for (const root of REDACT_ROOTS) {
    if (typeof root !== "string" || root.length < 3) continue;
    for (const candidate of [root, resolve(root)]) {
      if (typeof candidate !== "string" || candidate.length < 3) continue;
      allForms.add(candidate);
      allForms.add(candidate.replace(/\\/g, "/"));
      if (WIN32) allForms.add(candidate.replace(/\//g, "\\"));
    }
  }
  // 最长路径优先替换，避免短前缀命中后残留后缀片段
  const forms = [...allForms].sort((a, b) => b.length - a.length);
  for (const form of forms) {
    out = WIN32
      ? out.replace(new RegExp(escapeRegExp(form), "gi"), () => "<书库根>")
      : out.split(form).join("<书库根>");
  }
  return out;
}

function logError(prefix, error) {
  // v4.3.0：默认只打一行摘要——错误堆栈里含调用方机器上的绝对路径，错误消息里可能夹带书名/路径片段，
  // 而 stderr 会被 MCP 客户端原样写进日志文件。需要完整堆栈时用 DEBUG=1 显式开启。
  // v6.3.0 修复（旧清单第 70 条）：摘要只取 error.message，不再走 toText()——toText 对 Error 优先返回
  // stack，于是"默认不打堆栈"名存实亡：实测 DEBUG 未开时 stderr 直接出现
  // 「…执行失败：Error: 书库中未找到作品目录：… at scanChapters (file:///F:/…/lib/core.js:302:11) at async …」，
  // 插件安装绝对路径照样进了客户端日志。现在保留可诊断的单行摘要（error.message 全文，超 200 字符才截断 +
  // 记总长度），堆栈只在下面的 DEBUG 分支输出；Error 无 message 时退回 name（如 "TypeError"）而不是堆栈。
  const raw = error instanceof Error ? (error.message || error.name || String(error)) : error;
  const summary = redactRoots(toText(raw).replace(/\s+/g, " ").trim());
  log(prefix + (summary.length > 200 ? summary.slice(0, 200) + `…(共 ${summary.length} 字符)` : summary));
  if (DEBUG) {
    const stack = error instanceof Error && typeof error.stack === "string" ? error.stack : "";
    if (stack !== "") log(`${prefix}堆栈（DEBUG=1）：\n${stack}`);
  }
}

// ---------------------------------------------------------------------------
// stdout 保护（console 改道）已随进程级异常处理器一起上移到模块顶部——见文件开头 v6.3.0 注释：
// 它必须早于插件加载的顶层 await，否则加载期的插件日志会落进协议通道。
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// 书库根目录：命令行 --root > 环境变量 DSH_NOVEL_WRITER_ROOT > process.cwd()
// ---------------------------------------------------------------------------
function parseCliRoot(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") {
      const value = argv[i + 1];
      // v6.3.0 修复（旧清单第 72 条）：取值以 "-" 开头说明下一个开关被吞成了路径值
      // （实测 `node mcp/server.mjs --root --allow-external-src` 把书库根指到 "...\--allow-external-src"，
      // 且不告警）。现在按"缺值"处理：告警 + 回退到环境变量/cwd。
      if (typeof value !== "string" || value.trim() === "" || value.trim().startsWith("-")) {
        log(value && value.trim().startsWith("-")
          ? `警告：--root 缺少路径值（下一个参数 "${value.trim()}" 是开关，不是路径），忽略该参数，回退到环境变量或当前目录`
          : "警告：--root 缺少路径值，忽略该参数");
        return null;
      }
      return value.trim();
    }
    if (arg.startsWith("--root=")) {
      const value = arg.slice("--root=".length).trim();
      // v6.3.0：`--root=` 形式同样按"取值以 - 开头即缺值"处理（与上面的空格形式同口径，
      // 避免 `--root=--allow-external-src` 这类笔误静默把书库根指到一个开关名上）。
      if (value === "" || value.startsWith("-")) {
        log(value === ""
          ? "警告：--root= 缺少路径值，忽略该参数"
          : `警告：--root= 的取值 "${value}" 以 - 开头（疑似把开关写成了路径），忽略该参数，回退到环境变量或当前目录`);
        return null;
      }
      return value;
    }
  }
  return null;
}

function resolveLibraryRoot(argv) {
  const cliRoot = parseCliRoot(argv);
  if (cliRoot !== null) return { root: resolve(cliRoot), source: "命令行 --root" };
  const envRoot = process.env.DSH_NOVEL_WRITER_ROOT;
  if (typeof envRoot === "string" && envRoot.trim() !== "") {
    return { root: resolve(envRoot.trim()), source: "环境变量 DSH_NOVEL_WRITER_ROOT" };
  }
  return { root: process.cwd(), source: "process.cwd()" };
}

// ---------------------------------------------------------------------------
// 工具预设过滤：--preset > DSH_NOVEL_WRITER_PRESET > all
// 每个预设均保留 novel_library 与防死锁的 novel_system。
// ---------------------------------------------------------------------------
const MCP_TOOL_PRESETS = Object.freeze({
  all: null,
  writing: Object.freeze([
    "novel_library", "novel_brief", "novel_write", "novel_bible", "novel_plot", "novel_search", "novel_system"
  ]),
  revising: Object.freeze([
    "novel_library", "novel_review", "novel_style", "novel_bible", "novel_search", "novel_system"
  ]),
  auditing: Object.freeze([
    "novel_library", "novel_review", "novel_style", "novel_plot", "novel_bible", "novel_search", "novel_system"
  ]),
  setup: Object.freeze([
    "novel_library", "novel_bible", "novel_plot", "novel_style", "novel_system"
  ])
});

// v9.0：旧工具名仅用于迁移提示；所有值冻结，避免运行时被改写。
const LEGACY_TOOL_MIGRATION = Object.freeze({
  novel_books: Object.freeze({ tool: "novel_library", usage: 'novel_library(action="books")' }),
  novel_chapters: Object.freeze({ tool: "novel_library", usage: 'novel_library(action="chapters")' }),
  novel_read: Object.freeze({ tool: "novel_library", usage: 'novel_library(action="read")' }),
  novel_keywords: Object.freeze({ tool: "novel_search", usage: "novel_search（已淘汰独立高频词工具，请用语义检索或 novel_style）" }),
  novel_new_chapter: Object.freeze({ tool: "novel_write", usage: 'novel_write(mode="chapter")' }),
  novel_import: Object.freeze({ tool: "novel_library", usage: 'novel_library(action="import")' }),
  novel_sentence_analysis: Object.freeze({ tool: "novel_style", usage: 'novel_style(action="analyze")' }),
  novel_sentence_config: Object.freeze({ tool: "novel_system", usage: 'novel_system(action="config")' }),
  novel_style_check: Object.freeze({ tool: "novel_review", usage: 'novel_review(action="check")' }),
  novel_settings: Object.freeze({ tool: "novel_bible", usage: 'novel_bible(section="settings")' }),
  novel_summary: Object.freeze({ tool: "novel_bible", usage: 'novel_bible(section="summary")' }),
  novel_continuity_check: Object.freeze({ tool: "novel_review", usage: 'novel_review(action="continuity")' }),
  novel_semantic_search: Object.freeze({ tool: "novel_search", usage: "novel_search" }),
  novel_style_report: Object.freeze({ tool: "novel_style", usage: 'novel_style(action="profile")' }),
  novel_outline: Object.freeze({ tool: "novel_bible", usage: 'novel_bible(section="outline")' }),
  novel_chapter_brief: Object.freeze({ tool: "novel_brief", usage: "novel_brief" }),
  novel_fix_plan: Object.freeze({ tool: "novel_review", usage: 'novel_review(action="plan")' }),
  novel_lexicon: Object.freeze({ tool: "novel_bible", usage: 'novel_bible(section="lexicon")' }),
  novel_diagnose: Object.freeze({ tool: "novel_system", usage: 'novel_system(action="diagnose")' }),
  novel_delete_book: Object.freeze({ tool: "novel_library", usage: 'novel_library(action="delete")' }),
  novel_draft: Object.freeze({ tool: "novel_write", usage: 'novel_write(mode="draft")' })
});

function parseCliPreset(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--preset") {
      const value = argv[i + 1];
      if (typeof value !== "string" || value.trim() === "" || value.trim().startsWith("-")) {
        log(value && value.trim().startsWith("-")
          ? `警告：--preset 缺少预设名（下一个参数 "${value.trim()}" 是开关，不是预设名），忽略该参数，回退到环境变量或默认预设 all`
          : "警告：--preset 缺少预设名，忽略该参数");
        return null;
      }
      return value.trim();
    }
    if (arg.startsWith("--preset=")) {
      const value = arg.slice("--preset=".length).trim();
      if (value === "" || value.startsWith("-")) {
        log(value === ""
          ? "警告：--preset= 缺少预设名，忽略该参数"
          : `警告：--preset= 的取值 "${value}" 以 - 开头（疑似把开关写成了预设名），忽略该参数，回退到环境变量或默认预设 all`);
        return null;
      }
      return value;
    }
  }
  return null;
}

function resolveToolPreset(argv) {
  const cliPreset = parseCliPreset(argv);
  const envPreset = process.env.DSH_NOVEL_WRITER_PRESET;
  let raw = null;
  let source = null;
  if (cliPreset !== null) {
    raw = cliPreset;
    source = "命令行 --preset";
  } else if (typeof envPreset === "string" && envPreset.trim() !== "") {
    raw = envPreset.trim();
    source = "环境变量 DSH_NOVEL_WRITER_PRESET";
  }
  if (raw === null) {
    return { name: "all", set: null, source: "默认 all" };
  }
  const key = raw.trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(MCP_TOOL_PRESETS, key)) {
    const tools = MCP_TOOL_PRESETS[key];
    return { name: key, set: tools ? new Set(tools) : null, source };
  }
  const supported = Object.keys(MCP_TOOL_PRESETS).join(", ");
  log(`警告：未知的工具预设 "${raw}"（来源：${source}），支持的预设为：${supported}；已回退到 all`);
  return { name: "all", set: null, source: "fallback(all)" };
}

function parseCliUiPort(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--ui-port") {
      const value = argv[i + 1];
      const trimmed = typeof value === "string" ? value.trim() : "";
      if (trimmed === "" || (trimmed.startsWith("-") && !/^-\d+$/.test(trimmed))) {
        log(trimmed.startsWith("-")
          ? `警告：--ui-port 缺少端口号（下一个参数 "${trimmed}" 是开关，不是端口），忽略该参数`
          : "警告：--ui-port 缺少端口号，忽略该参数");
        return null;
      }
      return trimmed;
    }
    if (arg.startsWith("--ui-port=")) {
      const value = arg.slice("--ui-port=".length).trim();
      if (value === "" || (value.startsWith("-") && !/^-\d+$/.test(value))) {
        log(value === ""
          ? "警告：--ui-port= 缺少端口号，忽略该参数"
          : `警告：--ui-port= 的取值 "${value}" 以 - 开头（疑似把开关写成了端口），忽略该参数`);
        return null;
      }
      return value;
    }
  }
  return null;
}

function resolveUiPort(argv) {
  const cliPort = parseCliUiPort(argv);
  const envPort = process.env.DSH_NOVEL_WRITER_UI_PORT;
  let raw = null;
  let source = null;
  if (cliPort !== null) {
    raw = cliPort;
    source = "命令行 --ui-port";
  } else if (typeof envPort === "string" && envPort.trim() !== "") {
    raw = envPort.trim();
    source = "环境变量 DSH_NOVEL_WRITER_UI_PORT";
  }
  if (raw === null) return 0;
  if (!/^\d+$/.test(raw)) {
    log(`警告：无效的 Web UI 端口 "${raw}"（来源：${source}），需要 0..65535 的整数；已回退到 0`);
    return 0;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    log(`警告：Web UI 端口超出范围 "${raw}"（来源：${source}），需要 0..65535 的整数；已回退到 0`);
    return 0;
  }
  return port;
}

/** 参数类错误的标记：由 buildArgs 的调用方转成 JSON-RPC -32602（Invalid params）。 */
const INVALID_PARAMS = "INVALID_PARAMS";

const { root: LIBRARY_ROOT, source: ROOT_SOURCE } = resolveLibraryRoot(process.argv.slice(2));
// v6.3.0：stderr 摘要里把书库根的绝对路径替换成 <书库根>（见 logError 上方的 redactRoots）
// 同时纳入 canonicalPath(LIBRARY_ROOT)，避免 Windows 下小写盘符或 8.3 短路径启动时工具报错泄漏规范化绝对路径。
let CANONICAL_LIBRARY_ROOT = LIBRARY_ROOT;
try {
  CANONICAL_LIBRARY_ROOT = canonicalPath(LIBRARY_ROOT);
} catch {
  /* 驱动器不存在等情况延迟到具体工具调用时按 -32602 报错 */
}
REDACT_ROOTS = CANONICAL_LIBRARY_ROOT !== LIBRARY_ROOT
  ? [LIBRARY_ROOT, CANONICAL_LIBRARY_ROOT]
  : [LIBRARY_ROOT];
// v4.3.0：默认禁止 novel_library(action="import") 读取书库根之外的目录（防"文档注入 → 复制任意 .md/.txt 进书库再读出"）
const CLI_ARGV = process.argv.slice(2);
const ALLOW_EXTERNAL_SRC = CLI_ARGV.includes("--allow-external-src");
const { name: ACTIVE_PRESET_NAME, set: ACTIVE_PRESET_SET, source: PRESET_SOURCE } = resolveToolPreset(CLI_ARGV);
const UI_ENABLED = CLI_ARGV.includes("--ui") || process.env.DSH_NOVEL_WRITER_UI === "1";

// ---------------------------------------------------------------------------
// 用 stub ctx 启动插件，捕获全部工具定义
// ---------------------------------------------------------------------------
const registry = [];
const ctx = {
  tools: {
    register(definition) {
      if (definition && typeof definition.name === "string") registry.push(definition);
      return () => {};
    }
  },
  systemPrompt: { section: () => () => {} },
  // 插件可选注入 UI 状态路由：headless 下用桩接管（effect 立即执行并返回 noop 清理器）
  inject(_names, callback) {
    try {
      callback({
        webServer: { register: () => () => {} },
        // v4.3.0：插件会可选注入 skills 注册内置 novel-writing 技能（P1-5），这里给个空桩
        skills: { registerProvider: () => () => {} },
        effect: (fn) => (typeof fn === "function" ? fn() : undefined)
      });
    } catch (error) {
      log("UI 路由注入跳过：" + toText(error && error.message));
    }
  }
};

// v4.3.0：插件加载失败时，默认仍 exit(1)（工具集为空时进程留着只会让客户端看到"连接已断开"），
// 但把原因写清 stderr；加 --ignore-plugin-load-error 则改为"带伤运行"——见下方 handleMessage 的
// INIT_FAILED 分支（照常应答 initialize，其余请求回 -32603，客户端能看到 JSON-RPC 错误帧）。
const IGNORE_PLUGIN_LOAD_ERROR = process.argv.slice(2).includes("--ignore-plugin-load-error");
let INIT_FAILED = null;
try {
  const plugin = await import("../lib/index.js");
  await plugin.apply(ctx, { root: LIBRARY_ROOT });
} catch (error) {
  if (!IGNORE_PLUGIN_LOAD_ERROR) {
    logError("插件加载失败，服务器退出（如需保留服务器并回 JSON-RPC 错误帧，改用 --ignore-plugin-load-error）：", error);
    process.exit(1);
  }
  INIT_FAILED = initFailedSummary(error);
  logError("插件加载失败，--ignore-plugin-load-error 已生效：initialize 仍会应答，其余请求回 -32603。原因：", error);
}

const toolMap = new Map(registry.map((definition) => [definition.name, definition]));
const presetToolCount = ACTIVE_PRESET_SET !== null
  ? registry.filter((definition) => ACTIVE_PRESET_SET.has(definition.name)).length
  : toolMap.size;
const presetInfo = ACTIVE_PRESET_SET !== null
  ? `；工具预设 = ${ACTIVE_PRESET_NAME}（暴露 ${presetToolCount} 个，来源：${PRESET_SOURCE}）`
  : "";
log(`已注册 ${toolMap.size} 个工具；书库根目录 = ${LIBRARY_ROOT}（来源：${ROOT_SOURCE}）${presetInfo}`);
// v5.0.0：预期工具数不再硬编码，改为从 lib/core.js 的 ALL_TOOLS **单一事实源**派生。
// 旧版写死 16，插件一加工具就必然失配——5.0.0 新增两个工具时每次启动都会打一条假告警
// （"工具数 18 != 预期 16"），而真正该被发现的是"注册表与 ALL_TOOLS 不一致"。
// 动态取放在插件加载之后、且带 try：与插件加载共用同一条降级路径，取不到就跳过这项校验，
// 不让它把整个服务器拖挂（--ignore-plugin-load-error 的语义保持不变）。
let expectedToolCount = null;
let isToolVisibleHelper = null;
try {
  const core = await import(pathToFileURL(join(PLUGIN_DIR, "lib", "core.js")).href);
  if (Array.isArray(core.ALL_TOOLS)) expectedToolCount = core.ALL_TOOLS.length;
  if (typeof core.isToolVisibleSync === "function") {
    isToolVisibleHelper = (name, options) => core.isToolVisibleSync(name, options);
  } else if (typeof core.readSentenceStateSync === "function" && typeof core.toolEnabled === "function") {
    let cachedState = null;
    isToolVisibleHelper = (name, options) => {
      if (options?.force || cachedState === null) {
        cachedState = core.readSentenceStateSync();
      }
      return core.toolEnabled(cachedState, name);
    };
  }
} catch { /* 取不到就跳过数量校验与状态文件动态过滤 */ }
if (expectedToolCount !== null && toolMap.size !== expectedToolCount) {
  log(`警告：实际注册 ${toolMap.size} 个工具，而 ALL_TOOLS 声明 ${expectedToolCount} 个（注册表与 ALL_TOOLS 不一致，请检查 lib/index.js 的 apply()）`);
}

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 响应构造
// ---------------------------------------------------------------------------
function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function rpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return { jsonrpc: "2.0", id, error };
}

function isNotification(message) {
  return !Object.prototype.hasOwnProperty.call(message, "id") || message.id === undefined;
}

// ---------------------------------------------------------------------------
// 在途请求取消（MCP 2025-06-18：notifications/cancelled 带 requestId）
// v4.3.0：旧版 stub exec 没有 signal，收到 cancelled 只是静默忽略——语义检索/风格分析这类长任务
// 一旦开始就只能跑完。现在按 callId 记录 AbortController，取消时 abort，插件侧 fetch/耗时循环可见。
// ---------------------------------------------------------------------------
const inFlightAbort = new Map();
const queuedCalls = new Map();

/** 取该 callId 对应的 AbortController 并注销（同一 id 只会被 abort 一次）。 */
function takeAbortController(id) {
  const controller = inFlightAbort.get(id);
  if (controller !== undefined) inFlightAbort.delete(id);
  return controller;
}

/** 撤销登记，且只在登记的仍是自己时删除（防止 id 复用后误删新请求的控制器）。 */
function releaseAbortController(id, controller) {
  if (inFlightAbort.get(id) === controller) inFlightAbort.delete(id);
}

/** 处理 notifications/cancelled：params.requestId 指向要取消的请求 id。 */
function handleCancelled(params) {
  const requestId = params && typeof params === "object" ? params.requestId : undefined;
  if (requestId === undefined || requestId === null) {
    log("收到 notifications/cancelled 但缺少 params.requestId，忽略");
    return;
  }
  const queued = queuedCalls.get(requestId);
  if (queued) queued.cancelled = true;
  const controller = takeAbortController(requestId);
  if (controller === undefined && !queued) {
    log(`收到 notifications/cancelled（requestId=${String(requestId)}），该请求不在途或已完成`);
    return;
  }
  if (controller !== undefined) controller.abort();
  log(`已取消请求 requestId=${String(requestId)}`);
}

/** 服务器自身结构不可用（插件加载失败）时的统一答复。 */
function initFailedError(id) {
  return rpcError(id, -32603, "服务器初始化失败：插件加载出错，工具不可用"
    + (INIT_FAILED ? `（${INIT_FAILED}）` : "")
    + "。请在启动日志中确认插件依赖是否完整。");
}

/** v6.3.0（旧清单第 70 条附带收紧）：回给客户端的加载失败原因只取首行并限长——
 * 旧版把 error.message 原样塞进 -32603，而语法错误的 message 带多行代码框（含插件文件内容与安装绝对路径），
 * 这条文本会随 JSON-RPC 错误帧进客户端日志。首行足以定位原因，详细信息仍全文写在 stderr。 */
function initFailedSummary(error) {
  const raw = error && error.message ? String(error.message) : toText(error);
  const first = raw.split(/\r?\n/).map((line) => line.trim()).find((line) => line !== "") ?? "";
  return first.length > 200 ? first.slice(0, 200) + "…" : first;
}

// ---------------------------------------------------------------------------
// 工具调用：参数补 root、执行、渲染文本、错误隔离
// ---------------------------------------------------------------------------
/** src 越界时的标记（tools/call 时报错用，不下传给插件）。 */
const SRC_OUT_OF_ROOT = Symbol("srcOutOfRoot");

function invalidParamsError(message) {
  const error = new Error(message);
  error.code = INVALID_PARAMS;
  return error;
}

const MAX_SYMLINK_DEPTH = 16;

function normalizeLinkTarget(linkTarget) {
  if (!WIN32 || typeof linkTarget !== "string") return linkTarget;
  if (linkTarget.startsWith("\\\\?\\UNC\\")) return "\\\\" + linkTarget.slice(8);
  if (linkTarget.startsWith("\\\\?\\")) return linkTarget.slice(4);
  return linkTarget;
}

/**
 * 解析已存在的最近祖先，连尚未创建的子路径与悬空符号链接也按真实目录校验。
 *
 * v7.0.1（审查 #6）：无法解析时**不再抛裸 Error**（会被 handleLine 兜底成 -32603
 * Internal error）。改为带 `code=INVALID_PARAMS` 的错误，由 handleToolCall 转成 -32602——
 * 客户端传 `Z:\novels` 这种不存在的盘符属于参数错误，不是服务器内部故障。
 */
function canonicalPath(target, depth = 0) {
  if (depth > MAX_SYMLINK_DEPTH) {
    throw invalidParamsError("路径符号链接嵌套层数过多（可能存在循环链接）：" + target);
  }
  let current = resolve(target);
  const missing = [];
  while (true) {
    let lst;
    try {
      lst = lstatSync(current);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") {
        const parent = dirname(current);
        if (parent === current) {
          throw invalidParamsError("无法解析路径的真实祖先（路径或所在磁盘不存在）：" + current);
        }
        missing.unshift(basename(current));
        current = parent;
        continue;
      }
      throw invalidParamsError("无法解析路径的真实位置：" + current + "（" + (error?.code || error?.message || "unknown") + "）");
    }
    if (lst.isSymbolicLink()) {
      let rawLink;
      try {
        rawLink = readlinkSync(current);
      } catch (error) {
        throw invalidParamsError("无法读取符号链接目标：" + current + "（" + (error?.code || error?.message || "unknown") + "）");
      }
      let realParent;
      try {
        realParent = realpathSync.native(dirname(current));
      } catch (error) {
        throw invalidParamsError("无法解析符号链接父目录：" + current + "（" + (error?.code || error?.message || "unknown") + "）");
      }
      const linkTarget = normalizeLinkTarget(rawLink);
      const resolvedLink = isAbsolute(linkTarget) ? linkTarget : resolve(realParent, linkTarget);
      const nextTarget = missing.length > 0 ? resolve(resolvedLink, ...missing) : resolve(resolvedLink);
      return canonicalPath(nextTarget, depth + 1);
    }
    try {
      return resolve(realpathSync.native(current), ...missing);
    } catch (error) {
      throw invalidParamsError("无法解析路径的真实位置：" + current + "（" + (error?.code || error?.message || "unknown") + "）");
    }
  }
}

/** 与 lib/core/state.js sanitizeSegment 同口径的本地净化（保持 server.mjs 单文件可独立运行）。 */
function sanitizeBookSegment(value) {
  let cleaned = String(value ?? "")
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/[.\s]+$/g, "")
    .replace(/^[.\s]+/g, "")
    .replace(/\.{2,}/g, "_");
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) cleaned = "_" + cleaned;
  return cleaned;
}

function isInsideDir(baseDir, target) {
  const rel = relative(canonicalPath(baseDir), canonicalPath(target));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel));
}

function isStrictlyInsideDir(baseDir, target) {
  const rel = relative(canonicalPath(baseDir), canonicalPath(target));
  return rel !== "" && rel !== ".." && !rel.startsWith(".." + sep) && !isAbsolute(rel);
}

/**
 * 判断路径是否落在 --root 指定的书库根内（含根本身）。
 * 路径无法解析（不存在的盘符）时把 INVALID_PARAMS 原样抛给调用方——那是参数问题，
 * 不该被"越界 → 回退默认根"这条正常分支吞掉。
 */
function isInsideRoot(target) {
  return isInsideDir(LIBRARY_ROOT, target);
}

function buildArgs(name, raw) {
  const args = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
  // 调用方未显式给 root 时注入服务器启动时确定的书库根目录
  if (typeof args.root !== "string" || args.root.trim() === "") {
    args.root = canonicalPath(LIBRARY_ROOT);
  } else {
    // v4.3.0 安全修正（P1-6）：旧版把调用方给的 root 原样放行——"只读写书库根目录"的承诺等于交给
    // 调用方决定（配合 novel_library(action="import",src,move:true) 就能复制/删除盘上任意 .md/.txt）。
    // 现限定：调用方给的 root 必须落在启动参数 --root 指定的书库根内（含根本身），越界则回退并记日志。
    const requested = resolve(LIBRARY_ROOT, args.root.trim());
    if (isInsideRoot(requested)) {
      args.root = canonicalPath(requested);
    } else {
      log(`拒绝越界 root：${requested}（不在书库根 ${resolve(LIBRARY_ROOT)} 内），已回退该书库根`);
      args.root = canonicalPath(LIBRARY_ROOT);
    }
  }
  // v4.3.0：novel_library(action="import") 的 src 默认限制在书库根内；确需导入外部稿件时用 --allow-external-src 放开
  if (name === "novel_library" && args.action === "import" && typeof args.src === "string" && args.src.trim() !== "") {
    const src = resolve(LIBRARY_ROOT, args.src.trim());
    if (!ALLOW_EXTERNAL_SRC && !isInsideRoot(src)) args[SRC_OUT_OF_ROOT] = src;
    else if (!ALLOW_EXTERNAL_SRC) args.src = canonicalPath(src);
    else args.src = src;
  }
  return args;
}

/** Guard paths derived inside the plugin from root/book before handing them over. */
function derivedPathViolation(args) {
  const root = args && typeof args.root === "string" ? args.root : LIBRARY_ROOT;
  const novelsRoot = join(root, "novels");
  const dataRoot = join(root, ".novel-writer");
  const creationRoot = join(novelsRoot, "创作资料");
  const draftsRoot = join(dataRoot, "drafts");
  const derivedRoots = [
    ["novels", novelsRoot],
    [".novel-writer", dataRoot],
    ["novels/创作资料", creationRoot],
    [".novel-writer/drafts", draftsRoot]
  ];
  for (const [label, target] of derivedRoots) {
    if (!isInsideRoot(target)) return `${label} 必须位于书库根内`;
  }
  if (typeof args?.book === "string" && args.book.trim() !== "") {
    const rawBook = args.book.trim();
    const rawBookPath = join(novelsRoot, rawBook);
    if (!isInsideRoot(rawBookPath) || !isStrictlyInsideDir(novelsRoot, rawBookPath)) {
      return "book 必须解析到书库根内的 novels 子目录";
    }
    const safeBook = sanitizeBookSegment(rawBook);
    if (safeBook === "") {
      return "book 清洗后无有效字符，无法解析到书库根内的 novels 子目录";
    }
    const safeBookPath = join(novelsRoot, safeBook);
    if (!isInsideRoot(safeBookPath) || !isStrictlyInsideDir(novelsRoot, safeBookPath)) {
      return "book 必须解析到书库根内的 novels 子目录";
    }
    const bookCreationPath = join(creationRoot, safeBook);
    if (!isInsideRoot(bookCreationPath) || !isStrictlyInsideDir(creationRoot, bookCreationPath)) {
      return "book 的创作资料目录必须位于书库根内的 novels/创作资料 子目录";
    }
    const bookDraftsPath = join(draftsRoot, safeBook);
    if (!isInsideRoot(bookDraftsPath) || !isStrictlyInsideDir(draftsRoot, bookDraftsPath)) {
      return "book 的草稿目录必须位于书库根内的 .novel-writer/drafts 子目录";
    }
  }
  return null;
}

/**
 * 输出文本：优先采用插件 output.render 的结果。
 * v4.3.0 修正：插件的 16 个 render 全部按 DSH 宿主契约返回 [{type:"text",text}] 数组
 * （旧实现只认字符串 → 快速路径 16/16 不可达，MCP 客户端永远收到整包 JSON、精修文本被丢弃）。
 * 现在两种形态都认：字符串直接用；数组过滤出 type==="text" 的 text 后 join("\n")。
 * 其余情况（undefined / 非文本对象 / render 抛错）回退 JSON.stringify(value, null, 2)。
 */
function renderToolText(definition, args, value) {
  const render = definition && definition.output ? definition.output.render : undefined;
  if (typeof render === "function") {
    try {
      const rendered = render(args, value);
      if (typeof rendered === "string" && rendered !== "") return rendered;
      if (Array.isArray(rendered)) {
        const texts = rendered
          .filter((part) => part && part.type === "text" && typeof part.text === "string")
          .map((part) => part.text);
        if (texts.length > 0) return texts.join("\n");
      }
    } catch (error) {
      log("render 失败，回退 JSON：" + toText(error && error.message));
    }
  }
  if (value === undefined) return "null";
  try {
    const text = JSON.stringify(value, null, 2);
    return typeof text === "string" ? text : "null";
  } catch (error) {
    log("JSON 序列化失败，回退 String：" + toText(error && error.message));
    return String(value);
  }
}

/** 按 state.json 动态判断工具在 tools/list 中是否可见（novel_system 防死锁恒可见，异常 fail-open）。 */
function isToolVisible(name, forceRefresh) {
  if (name === "novel_system") return true;
  if (typeof isToolVisibleHelper !== "function") return true;
  try {
    return isToolVisibleHelper(name, { force: forceRefresh }) !== false;
  } catch {
    return true;
  }
}

function toolListPayload() {
  let refreshed = false;
  const tools = [];
  for (const definition of registry) {
    if (ACTIVE_PRESET_SET !== null && !ACTIVE_PRESET_SET.has(definition.name)) continue;
    const force = !refreshed;
    if (definition.name !== "novel_system" && typeof isToolVisibleHelper === "function") {
      refreshed = true;
    }
    if (!isToolVisible(definition.name, force)) continue;
    tools.push({
      name: definition.name,
      description: definition.description,
      inputSchema: definition.parameters
    });
  }
  return { tools };
}

async function handleToolCall(id, params) {
  if (queuedCalls.get(id)?.cancelled) {
    return rpcResult(id, {
      content: [{ type: "text", text: "错误：工具请求已被客户端取消（notifications/cancelled）。" }],
      isError: true
    });
  }
  const name = params && typeof params.name === "string" ? params.name : "";
  if (name === "") {
    return rpcError(id, -32602, "无效参数：tools/call 需要字符串 name");
  }
  const definition = toolMap.get(name);
  if (!definition) {
    // v7.3.4 修（#22）：这里原本还有一句 `if (INIT_FAILED !== null) return initFailedError(id);`，
    // 但它**恒不可达**：handleMessage 开头的闸门（`INIT_FAILED !== null && method !== "initialize"
    // && method !== "tools/list"`）已把 tools/call 全部挡在进入 handleToolCall 之前，
    // 而 handleToolCall 全仓只有那一个调用点。删掉，免得后人以为这里还兜着一条路。
    // v4.3.0：改为**符合规范**的协议错误。MCP《Tools → Error Handling》把 "Unknown tools" 明列为
    // Protocol Error，规范示例即 {"code":-32602,"message":"Unknown tool: invalid_tool_name"}
    // （见 specification/2025-11-25/server/tools#error-handling）。旧版回 isError 内容属于
    // "工具执行错误"，规范客户端会把它当成工具正常返回的文本，协议层无法处理。
    // 可读提示移到 error.data.hint，便于客户端展示又不违反分类。
    log(`未知工具：${name}`);
    const migration = Object.hasOwn(LEGACY_TOOL_MIGRATION, name) ? LEGACY_TOOL_MIGRATION[name] : null;
    if (migration !== null) {
      return rpcError(id, -32602, `Unknown tool: ${name}`, {
        hint: `${name} 已在 v9.0 迁至 ${migration.usage}；本服务器当前提供 ${toolMap.size} 个 novel_* 工具，可用 tools/list 查看`,
        migratedTo: migration.tool,
        suggestedUsage: migration.usage,
        availableToolCount: toolMap.size
      });
    }
    return rpcError(id, -32602, `Unknown tool: ${name}`, {
      hint: `本服务器提供 ${toolMap.size} 个 novel_* 工具，可用 tools/list 查看`,
      availableToolCount: toolMap.size
    });
  }
  if (ACTIVE_PRESET_SET !== null && !ACTIVE_PRESET_SET.has(name)) {
    log(`拒绝预设外工具：${name}（当前 --preset=${ACTIVE_PRESET_NAME}）`);
    return rpcResult(id, {
      content: [{
        type: "text",
        text: `错误：工具 ${name} 不在当前 MCP 预设（--preset ${ACTIVE_PRESET_NAME}）范围内。如需使用，请改用 --preset all（或移除 --preset）重启本 MCP 服务器。`
      }],
      isError: true
    });
  }
  // v7.0.1（审查 #6）：路径解析失败属于**参数错误**（-32602），不是内部错误（-32603）。
  // buildArgs/derivedPathViolation 里的 canonicalPath 会抛 code=INVALID_PARAMS，在这里统一转换。
  let args;
  try {
    args = buildArgs(name, params.arguments);
  } catch (error) {
    if (error && error.code === INVALID_PARAMS) {
      log(`参数错误（${name}）：${toText(error.message)}`);
      return rpcError(id, -32602, "无效参数：" + String(error.message ?? error));
    }
    throw error;
  }
  if (args[SRC_OUT_OF_ROOT] !== void 0) {
    const blocked = args[SRC_OUT_OF_ROOT];
    delete args[SRC_OUT_OF_ROOT];
    log(`拒绝越界 src：${blocked}`);
    return rpcResult(id, {
      content: [{
        type: "text",
        text: `错误：src 必须位于书库根（${resolve(LIBRARY_ROOT)}）内，已拒绝 ${blocked}。`
          + "如确需导入外部目录的稿件，请用 --allow-external-src 重新启动本 MCP 服务器。"
      }],
      isError: true
    });
  }
  let derivedViolation;
  try {
    derivedViolation = derivedPathViolation(args);
  } catch (error) {
    if (error && error.code === INVALID_PARAMS) {
      log(`参数错误（${name}）：${toText(error.message)}`);
      return rpcError(id, -32602, "无效参数：" + String(error.message ?? error));
    }
    throw error;
  }
  if (derivedViolation !== null) {
    log(`拒绝越界派生路径：${derivedViolation}`);
    return rpcResult(id, {
      content: [{ type: "text", text: `错误：派生路径不安全：${derivedViolation}。` }],
      isError: true
    });
  }
  // v4.3.0：登记 AbortController，notifications/cancelled 可按 callId 取消这次执行
  const controller = new AbortController();
  inFlightAbort.set(id, controller);
  const exec = {
    signal: controller.signal,
    agent: { session: { header: { cwd: LIBRARY_ROOT } } }
  };
  try {
    const value = await definition.execute(args, exec);
    return rpcResult(id, { content: [{ type: "text", text: renderToolText(definition, args, value) }] });
  } catch (error) {
    if (controller.signal.aborted) {
      log(`工具 ${name} 已被客户端取消（id=${String(id)}）`);
      return rpcResult(id, {
        content: [{ type: "text", text: `错误：工具 ${name} 已被客户端取消（notifications/cancelled）。` }],
        isError: true
      });
    }
    const message = error && error.message ? error.message : toText(error);
    logError(`工具 ${name} 执行失败：`, error);
    return rpcResult(id, {
      content: [{ type: "text", text: "错误：" + message }],
      isError: true
    });
  } finally {
    releaseAbortController(id, controller);
  }
}

// ---------------------------------------------------------------------------
// 方法分派
// 注：批量请求（JSON 数组）是 JSON-RPC 2.0 自带能力，但 MCP 2025-06-18 已把 batching 从规范中移除。
// v4.3.0：批量请求按**协商版本**决定是否接受——MCP 2025-06-18 起移除了 JSON-RPC batching，
// 协商到该版本（或更新）时一律按无效请求拒绝；协商到 2024-11-05 / 2025-03-26 时保留实现（兼容旧客户端）。
// ---------------------------------------------------------------------------
async function handleMessage(message, inBatch = false) {
  if (Array.isArray(message)) {
    if (inBatch) {
      return rpcError(null, -32600, "无效请求：不支持嵌套批量数组");
    }
    if (negotiatedVersion >= BATCHING_REMOVED_SINCE) {
      return rpcError(null, -32600, `无效请求：协议版本 ${negotiatedVersion} 不支持批量请求（JSON-RPC batching 自 MCP 2025-06-18 起移除）`);
    }
    if (message.length === 0) return rpcError(null, -32600, "无效请求：空批次");
    const responses = [];
    for (const item of message) {
      const response = await handleMessage(item, true);
      if (response !== null) responses.push(response);
    }
    return responses.length > 0 ? responses : null;
  }
  if (message === null || typeof message !== "object") {
    return rpcError(null, -32600, "无效请求：应为 JSON-RPC 对象");
  }

  const { id, method, params } = message;
  const notification = isNotification(message);
  const respond = (payload) => (notification ? null : payload);

  if (typeof method !== "string") {
    return rpcError(id === undefined ? null : id, -32600, "无效请求：缺少 method");
  }

  // 插件没能加载：initialize 照常应答、tools/list 回空清单（让客户端拿到 serverInfo 与合法工具集），
  // 其余请求回 -32603 说明原因
  if (INIT_FAILED !== null && method !== "initialize" && method !== "tools/list") {
    return respond(initFailedError(id));
  }

  switch (method) {
    case "initialize": {
      // v4.3.0：版本协商（MCP Lifecycle）：客户端请求的版本受支持 → 必须原样回；否则回自己最新的
      const requested = params && typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      negotiatedVersion = SUPPORTED_PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSION;
      return respond(rpcResult(id, {
        protocolVersion: negotiatedVersion,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION }
      }));
    }
    case "ping":
      return respond(rpcResult(id, {}));
    case "tools/list":
      // 插件加载失败时回空清单（结构合法，客户端能优雅展示"没有工具"），其余请求才回 -32603
      return respond(rpcResult(id, INIT_FAILED === null ? toolListPayload() : { tools: [] }));
    case "tools/call":
      if (notification) return null;
      return handleToolCall(id, params);
    // 通知类方法：无响应
    case "notifications/initialized":
    case "initialized":
    case "notifications/cancelled":
    case "notifications/roots/list_changed":
    case "notifications/progress":
      // v4.3.0：方法名以 notifications/ 开头 ≠ 一定是通知。JSON-RPC 里带 id 就是请求，
      // 旧实现无条件 return null → 该请求永不结算（客户端一直等）。带 id 时按无效请求回 -32600。
      if (!notification) {
        log(`带 id 的 notifications/* 请求：${method}（应作为通知发送），已回 -32600`);
        return rpcError(id, -32600, `无效请求：${method} 是通知方法，不应携带 id`);
      }
      if (method === "notifications/cancelled") handleCancelled(params);
      return null;
    default:
      log(`未知方法：${method}`);
      return respond(rpcError(id, -32601, `Method not found: ${method}`));
  }
}

// Each response must flush before the next one is written. A non-reading client
// terminates the transport after the deadline instead of accumulating frames.
process.stdout.on("error", (error) => {
  log("stdout 错误（客户端可能已断开）：" + toText(error && error.message));
});

// 连续写入超时的计数：成功写出一个 chunk 就归零（见 writeAndWait）。
let consecutiveWriteTimeouts = 0;

/** 单次 write 的字节上限（v7.3.1 #67：与 writeAndWait 共用，避免两处 16KB 各自漂移） */
const WRITE_CHUNK_BYTES = 16 * 1024;

function writeChunk(frame, offset) {
  return new Promise((resolveWrite, rejectWrite) => {
    let settled = false;
    const chunk = frame.subarray(offset, offset + Math.min(WRITE_CHUNK_BYTES, frame.length - offset));
    // Writable.write 的回调只接收可选错误参数，不会返回写入字节数。
    // 这里按提交给 stdout 的 chunk 长度推进偏移，避免 offset 变成 NaN 后卡死。
    let timer = null;
    /**
     * v7.0.1（审查 #2）：定时器改为**可重置**——stdout 的 'drain' 事件表示管道重新可写
     * （客户端在读了），此时把计时归零。旧版从提交写入起固定 2 秒，慢客户端即使一直在读，
     * 只要单 chunk 花了 2 秒就被判"客户端未读取"。
     */
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        process.stdout.off("drain", onDrain);
        const error = new Error("stdout 写入超时，客户端未读取响应");
        error.code = "WRITE_TIMEOUT";
        rejectWrite(error);
      }, OUTPUT_TIMEOUT_MS);
    };
    const onDrain = () => { if (!settled) arm(); };
    const finish = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.stdout.off("drain", onDrain);
      if (error) rejectWrite(error);
      else resolveWrite(chunk.length);
    };
    process.stdout.on("drain", onDrain);
    arm();
    try {
      process.stdout.write(chunk, finish);
    } catch (error) {
      finish(error);
    }
  });
}

/**
 * v7.0.1（审查 #2）：单 chunk 超时不再"每次都致命退出"。
 *
 * Node 的 Writable 不支持取消"某一次 write"：`stdout.write(chunk)` 一旦调用，这个 chunk 就已经
 * 排进了 stdout 的缓冲，超时只代表"回调没在期限内回来"，**不代表它没写出去**——它仍会随 drain 刷出。
 *
 * v7.3.1 修（#67）：正因为如此，旧版"放弃本帧剩余部分、连接保留给后续请求"只对
 * **最后一块**成立，对多 chunk 帧是**破坏行分帧**的：已提交的前缀会随 drain 刷出，变成半截 JSON，
 * 与下一帧黏在同一行（实测 40046 字节的帧需 3 个 chunk，只提交首块就丢弃 → 半截 JSON 与下一响应黏连）。
 * 现在的判据是"这一块写完之后本帧是否**已经整帧提交**"：
 *   · 是（本帧剩余 ≤ WRITE_CHUNK_BYTES，即本块就是最后一块，含单 chunk 帧）→ 即使回调超时，
 *     整帧字节都已进缓冲，分帧完好，只算"记账失败"：记一次连续超时后继续服务；
 *   · 否（多 chunk 帧只写出了前缀）→ 流里已经躺着半帧且无法撤回，任何后续帧都会与它黏连 →
 *     **立刻终止进程**（抛错走 enqueueLine 的 exit(1)），让客户端读到"连接断了"，
 *     而不是收到两帧黏在一起的坏 JSON。分帧损坏不可恢复，能选的最优解只有"别再往坏流里写"。
 * 连续 `MAX_WRITE_TIMEOUTS` 次超时（说明客户端真的不读了）同样抛错退出。
 */
async function writeAndWait(payload) {
  const frame = Buffer.from(JSON.stringify(payload) + "\n", "utf8");
  if (frame.length > MAX_OUTPUT_FRAME_BYTES) {
    throw new Error(`stdout 写入超时：响应帧 ${frame.length} 字节超过 ${MAX_OUTPUT_FRAME_BYTES} 字节安全上限，客户端未读取响应`);
  }
  for (let offset = 0; offset < frame.length;) {
    // 本块覆盖的字节数（成功则推进这么多；失败时用来判断"是不是最后一块"）
    const chunkLen = Math.min(WRITE_CHUNK_BYTES, frame.length - offset);
    try {
      offset += await writeChunk(frame, offset);
      // 写出成功 = 背压已恢复，连续超时计数归零
      consecutiveWriteTimeouts = 0;
    } catch (error) {
      if (error && error.code === "WRITE_TIMEOUT") {
        consecutiveWriteTimeouts += 1;
        const wholeFrameSubmitted = offset + chunkLen >= frame.length;
        if (wholeFrameSubmitted) {
          log(`stdout 写入等待超时（连续第 ${consecutiveWriteTimeouts} 次，上限 ${MAX_WRITE_TIMEOUTS}）：`
            + `本帧 ${frame.length} 字节已整帧提交 stdout（最后一块），行分帧未受破坏`
            + (consecutiveWriteTimeouts < MAX_WRITE_TIMEOUTS ? "，继续处理后续请求" : "；客户端持续未读取，关闭连接"));
          if (consecutiveWriteTimeouts < MAX_WRITE_TIMEOUTS) return;
        } else {
          log(`stdout 写入等待超时（连续第 ${consecutiveWriteTimeouts} 次）：本帧 ${frame.length} 字节只写出前缀 `
            + `（已提交 ${offset + chunkLen} / ${frame.length} 字节），剩余部分无法撤回——半截 JSON 会与下一个响应黏连，`
            + "分帧不可恢复，立即终止进程");
          const fatal = new Error("stdout 写入超时：响应帧已部分写出，行分帧不可恢复（终止进程以免半截 JSON 与后续帧黏连）");
          fatal.code = "WRITE_TIMEOUT_FATAL";
          fatal.cause = error;
          throw fatal;
        }
      }
      throw error;
    }
  }
}

async function handleLine(line) {
  const trimmed = typeof line === "string" ? line.trim() : "";
  if (trimmed === "") return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    // 非法 JSON 行：JSON-RPC 2.0 要求回 Parse error（-32700，id=null）后继续读流——旧实现只记 stderr
    // 不回帧，"服务器已收到但解析失败"对客户端不可见。这里补帧，并继续处理后续行（不能退出）。
    // v4.3.0：日志只记长度，不打正文前 N 字符（可能是用户稿件片段，stderr 会被客户端写进日志文件）。
    log(`非法 JSON 行（${trimmed.length} 字符），已回 -32700 Parse error`);
    await writeAndWait(rpcError(null, -32700, "Parse error: 不是合法的 JSON-RPC 报文"));
    return;
  }
  let response;
  try {
    response = await handleMessage(message);
  } catch (error) {
    logError("处理请求失败：", error);
    const id = message && typeof message === "object" && !Array.isArray(message) && message.id !== undefined
      ? message.id
      : null;
    response = rpcError(id, -32603, "内部错误：" + toText(error && error.message));
  }
  if (response !== null && response !== undefined) {
    // The write callback fires after this frame is flushed; timeout closes a stalled pipe.
    await writeAndWait(response);
  }
}

// ---------------------------------------------------------------------------
// stdio 主循环：按原始字节分帧，避免 UTF-8 解码后的字符数误作字节数。
// ---------------------------------------------------------------------------
let queue = Promise.resolve();
let bufferParts = [];
let bufferBytes = 0;
let dropping = false;
let droppedBytes = 0;
let pendingLines = 0;

function enqueueLine(line) {
  if (line.trim() === "") return;
  let message;
  try { message = JSON.parse(line); } catch { /* 解析错误仍由 handleLine 应答 */ }
  if (message && !Array.isArray(message) && message.method === "notifications/cancelled" && isNotification(message)) {
    handleCancelled(message.params);
    return;
  }
  const tracked = [];
  for (const item of Array.isArray(message) ? message : [message]) {
    if (item && !Array.isArray(item) && item.method === "tools/call" && !isNotification(item)) {
      const entry = { cancelled: false };
      queuedCalls.set(item.id, entry);
      tracked.push([item.id, entry]);
    }
  }
  if (pendingLines >= MAX_PENDING_LINES) {
    log(`待处理请求超过 ${MAX_PENDING_LINES} 行，关闭连接`);
    process.exit(1);
  }
  pendingLines += 1;
  // Calls stay serialized, but cancellation notifications bypass this queue.
  queue = queue.then(() => handleLine(line)).finally(() => {
    pendingLines -= 1;
    for (const [id, entry] of tracked) if (queuedCalls.get(id) === entry) queuedCalls.delete(id);
  }).catch((error) => {
    logError("行处理异常，关闭连接：", error);
    process.exit(1);
  });
}

function onStdinData(chunk) {
  let start = 0;
  while (start < chunk.length) {
    const end = chunk.indexOf(10, start);
    const hasNewline = end !== -1;
    const stop = hasNewline ? end : chunk.length;
    const length = stop - start;
    if (dropping) {
      droppedBytes += length + (hasNewline ? 1 : 0);
      if (hasNewline) {
        log(`已丢弃超长行（>${MAX_LINE_BYTES} 字节，共 ${droppedBytes} 字节）`);
        dropping = false;
        droppedBytes = 0;
      }
    } else if (bufferBytes + length > MAX_LINE_BYTES) {
      droppedBytes = bufferBytes + length + (hasNewline ? 1 : 0);
      bufferParts = [];
      bufferBytes = 0;
      if (hasNewline) {
        log(`已丢弃超长行（>${MAX_LINE_BYTES} 字节，共 ${droppedBytes} 字节）`);
        droppedBytes = 0;
      } else {
        dropping = true;
      }
    } else {
      if (length > 0) bufferParts.push(chunk.subarray(start, stop));
      bufferBytes += length;
      if (hasNewline) {
        const line = Buffer.concat(bufferParts, bufferBytes).toString("utf8").replace(/\r$/, "");
        bufferParts = [];
        bufferBytes = 0;
        enqueueLine(line);
      }
    }
    if (!hasNewline) break;
    start = stop + 1;
  }
}

let uiServer = null;
if (UI_ENABLED) {
  const uiPort = resolveUiPort(CLI_ARGV);
  try {
    const { startWebUiServer } = await import("../lib/web-ui.js");
    uiServer = await startWebUiServer({
      root: LIBRARY_ROOT,
      port: uiPort,
      onError: (err) => logError("Web UI 运行时错误（MCP 工具仍可正常使用）：", err)
    });
    log(`Web UI 已启动：${uiServer.url}`);
  } catch (error) {
    logError("Web UI 启动失败（MCP 工具仍可正常使用）：", error);
  }
}

let ended = false;
function onStdinEnd() {
  if (ended) return;
  ended = true;
  if (dropping) {
    log(`已丢弃未结束的超长行（>${MAX_LINE_BYTES} 字节）`);
    droppedBytes = 0;
    dropping = false;
  }
  if (bufferBytes > 0) {
    enqueueLine(Buffer.concat(bufferParts, bufferBytes).toString("utf8"));
    bufferParts = [];
    bufferBytes = 0;
  }
  const done = () => process.exit(0);
  // 等队列清空并让 stdout 落盘后再退出，避免最后一条响应被截断；
  // 绝不在 stdin 关闭瞬间启动强退定时器，以免提前腰斩耗时 >5s 的在途请求。
  queue
    .then(async () => {
      await uiServer?.close?.().catch(() => {});
      log("stdin 已关闭，服务器正常退出");
      // 队列已排空：先允许事件循环自然退出（stdout/stderr 完整刷盘），
      // 仅设短兜底定时器防范插件残留句柄卡住进程。
      process.exitCode = 0;
      const timer = setTimeout(() => {
        log("退出兜底超时（1s），强制退出");
        done();
      }, 1000);
      timer.unref();
    })
    .catch(async () => {
      await uiServer?.close?.().catch(() => {});
      done();
    });
}

process.stdin.on("data", onStdinData);
process.stdin.on("end", onStdinEnd);
process.stdin.on("error", (error) => {
  logError("stdin 读取失败：", error);
  onStdinEnd();
});
process.stdin.resume();

// 注：process.on("unhandledRejection") / process.on("uncaughtException") 与 console 改道已在模块顶部注册
// （见文件开头 v6.3.0 注释）——它们必须在插件加载的顶层 await 之前生效，否则加载期的浮动拒绝会绕过处理器崩进程。
