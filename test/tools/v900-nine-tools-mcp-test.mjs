import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { ALL_TOOLS, ALWAYS_VISIBLE_TOOLS } from "../../lib/manifest.js";
import { readSentenceState, readSentenceStateSync, writeSentenceState } from "../../lib/core/state.js";
import { apply } from "../../lib/index.js";

const PLUGIN_DIR = fileURLToPath(new URL("../../", import.meta.url));
const SERVER = join(PLUGIN_DIR, "mcp", "server.mjs");
const EXPECTED_TOOLS = Object.freeze([
  "novel_library", "novel_brief", "novel_write", "novel_review", "novel_style",
  "novel_bible", "novel_plot", "novel_search", "novel_system"
]);
const BASE_FEATURES = Object.freeze({
  semanticEmbedding: false,
  semanticStyle: false,
  semanticSearch: false,
  fallbackPromptHint: false,
  rawWriting: false,
  chatWriting: false
});
const PRIVATE_MARKER = "隐私正文标记-不应进入诊断报告";

let root;
let stateFile;
let previousState;
let previousDshHome;
let definitions = [];
let sections = new Map();
let byName = new Map();
let exec;

function writeState(patch = {}) {
  writeFileSync(stateFile, JSON.stringify({
    enabled: true,
    autoAnalyze: true,
    tools: {},
    features: { ...BASE_FEATURES },
    chatThreshold: 100,
    ...patch
  }));
}

function sectionText(name) {
  const section = sections.get(name);
  assert.ok(section, `缺少 systemPrompt section: ${name}`);
  return section.text();
}

async function call(name, args = {}) {
  const definition = byName.get(name);
  assert.ok(definition, `工具未注册: ${name}`);
  return await definition.execute({ root, ...args }, exec);
}

function stripJsComments(source) {
  const out = [];
  const backslash = String.fromCharCode(92);
  const regexPrefix = /(?:^|[([{:=,!;?&|+\-*%^~<>])$/;
  const regexKeywords = /(?:return|case|delete|void|typeof|instanceof|in|of|yield|await|else|do)$/;
  const templateDepths = [];
  let mode = "code", regexClass = false, previous = "", braceDepth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i], n = source[i + 1];
    if (mode === "line") {
      if (c === "\n") { mode = "code"; out.push(c); } else out.push(" ");
      continue;
    }
    if (mode === "block") {
      if (c === "*" && n === "/") { out.push("  "); i += 1; mode = "code"; }
      else out.push(c === "\n" ? "\n" : " ");
      continue;
    }
    if (mode === "single" || mode === "double") {
      out.push(c);
      if (c === backslash) { out.push(source[i + 1] ?? ""); i += 1; continue; }
      if ((mode === "single" && c === "'") || (mode === "double" && c === '"')) { mode = "code"; previous = ")"; }
      continue;
    }
    if (mode === "template") {
      out.push(c);
      if (c === backslash) { out.push(source[i + 1] ?? ""); i += 1; continue; }
      if (c === "`") { mode = "code"; previous = ")"; continue; }
      if (c === "$" && n === "{") {
        out.push(n); i += 1; templateDepths.push(braceDepth); braceDepth = 1; mode = "code";
      }
      continue;
    }
    if (mode === "regex") {
      out.push(c);
      if (c === backslash) { out.push(source[i + 1] ?? ""); i += 1; continue; }
      if (c === "[") regexClass = true;
      else if (c === "]") regexClass = false;
      else if (c === "/" && !regexClass) {
        i += 1; while (/[a-z]/i.test(source[i] ?? "")) out.push(source[i++]);
        mode = "code"; previous = ")"; continue;
      }
      continue;
    }
    if (templateDepths.length > 0) {
      if (c === "{") braceDepth += 1;
      else if (c === "}") {
        braceDepth -= 1;
        if (braceDepth === 0) { braceDepth = templateDepths.pop() ?? 0; mode = "template"; continue; }
      }
    }
    if (c === "/" && n === "/") { out.push("  "); i += 1; mode = "line"; continue; }
    if (c === "/" && n === "*") { out.push("  "); i += 1; mode = "block"; continue; }
    if (c === "'") { mode = "single"; out.push(c); continue; }
    if (c === '"') { mode = "double"; out.push(c); continue; }
    if (c === "`") { mode = "template"; out.push(c); continue; }
    if (c === "/" && (previous === "" || regexPrefix.test(previous) || regexKeywords.test(previous))) {
      mode = "regex"; regexClass = false; out.push(c); continue;
    }
    out.push(c);
    if (!/\s/.test(c)) previous = (previous + c).slice(-30);
  }
  return out.join("");
}

function walkJsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walkJsFiles(full) : entry.name.endsWith(".js") ? [full] : [];
  });
}

before(() => {
  previousState = process.env.DSH_NOVEL_WRITER_STATE;
  previousDshHome = process.env.DSH_HOME;
  root = mkdtempSync(join(PLUGIN_DIR, "test", ".v900-nine-tools-"));
  stateFile = join(root, "state.json");
  process.env.DSH_NOVEL_WRITER_STATE = stateFile;
  process.env.DSH_HOME = join(root, "dsh-home");
  mkdirSync(join(root, "novels", "测试书"), { recursive: true });
  writeFileSync(join(root, "novels", "测试书", "第01章 夜.md"), [
    "# 夜", "", "他推门进去，桌上有一盏灯。", "", "「你迟到了。」她说。", "", PRIVATE_MARKER, ""
  ].join("\n"));
  writeFileSync(join(root, "novels", "测试书", "第02章 雨.md"), [
    "# 雨", "", "雨落在窗边。他没有说话，只把伞收起来。", "",
    "她把灯放在门后，转身走进夜色里。", ""
  ].join("\n"));
  writeState();
  const ctx = {
    tools: { register(definition) { definitions.push(definition); return () => {}; } },
    systemPrompt: { section(section) { sections.set(section.name, section); return () => {}; } },
    inject() {}
  };
  apply(ctx, { root });
  byName = new Map(definitions.map((definition) => [definition.name, definition]));
  exec = { agent: { session: { header: { cwd: root } } } };
});

after(() => {
  if (previousState === undefined) delete process.env.DSH_NOVEL_WRITER_STATE;
  else process.env.DSH_NOVEL_WRITER_STATE = previousState;
  if (previousDshHome === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = previousDshHome;
  if (root) rmSync(root, { recursive: true, force: true });
});

test("manifest 冻结为精确 9 工具，novel_system 恒可见", () => {
  assert.deepEqual([...ALL_TOOLS], [...EXPECTED_TOOLS]);
  assert.equal(Object.isFrozen(ALL_TOOLS), true);
  assert.deepEqual([...ALWAYS_VISIBLE_TOOLS], ["novel_system"]);
  assert.equal(Object.isFrozen(ALWAYS_VISIBLE_TOOLS), true);
});

test("apply 注册精确 9 工具，MCP schema 总字符数 <= 9000", () => {
  assert.deepEqual(definitions.map((definition) => definition.name), [...EXPECTED_TOOLS]);
  const mcpTools = definitions.map(({ name, description, parameters }) => ({ name, description, inputSchema: parameters }));
  assert.ok(JSON.stringify(mcpTools).length <= 9000, `schema 字符数超限: ${JSON.stringify(mcpTools).length}`);
  for (const definition of definitions) assert.equal(definition.parameters.additionalProperties, false, definition.name);
});

test("主 systemPrompt 默认 0 token，fallback 仅一行；raw/chat 按开关生效", () => {
  writeState();
  assert.equal(sectionText("novel-writing"), "");
  assert.equal(sectionText("novel-writing:raw-writing"), "");
  assert.equal(sectionText("novel-writing:chat-writing"), "");
  writeState({ features: { ...BASE_FEATURES, fallbackPromptHint: true, rawWriting: true, chatWriting: true } });
  assert.equal(sectionText("novel-writing").split("\n").length, 1);
  assert.match(sectionText("novel-writing:raw-writing"), /非净化模式/);
  assert.match(sectionText("novel-writing:chat-writing"), /实时聊天写作/);
  writeState();
});

test("novel_library 覆盖列表、读章与回收站删除安全链", async () => {
  const books = await call("novel_library", { action: "books" });
  assert.ok(books.books.some((book) => book.name === "测试书"));
  const chapters = await call("novel_library", { action: "chapters", book: "测试书" });
  assert.equal(chapters.chapters.length, 2);
  const read = await call("novel_library", { action: "read", book: "测试书", chapter: "1", limit: 50 });
  assert.ok(read.lines.length > 0);
  assert.equal(read.truncated, false);

  mkdirSync(join(root, "novels", "删除书"), { recursive: true });
  writeFileSync(join(root, "novels", "删除书", "第01章.md"), "# 删除书\n\n待恢复正文。\n");
  const preview = await call("novel_library", { action: "delete", deleteAction: "preview", book: "删除书" });
  assert.equal(preview.found, true);
  assert.equal(existsSync(join(root, "novels", "删除书")), true);
  const applied = await call("novel_library", { action: "delete", deleteAction: "apply", book: "删除书" });
  assert.ok(applied.trashId);
  assert.equal(existsSync(join(root, "novels", "删除书")), false);
  const trash = await call("novel_library", { action: "delete", deleteAction: "trash" });
  assert.ok(trash.trash.some((item) => item.id === applied.trashId));
  const restored = await call("novel_library", { action: "delete", deleteAction: "restore", trashId: applied.trashId });
  assert.ok(restored.restored > 0);
  assert.equal(existsSync(join(root, "novels", "删除书", "第01章.md")), true);
});

test("novel_system 配置 9 工具，诊断报告不含正文", async () => {
  const config = await call("novel_system", { action: "config" });
  assert.deepEqual(Object.keys(config.tools), [...EXPECTED_TOOLS]);
  assert.equal(config.features.fallbackPromptHint, false);
  const updated = await call("novel_system", {
    action: "config", configAction: "set", features: { fallbackPromptHint: true }, tools: { novel_library: false }
  });
  assert.equal(updated.features.fallbackPromptHint, true);
  assert.equal(updated.tools.novel_library, false);
  assert.equal(updated.tools.novel_system, true);
  const diagnosis = await call("novel_system", { action: "diagnose", diagnoseAction: "report", days: 7 });
  assert.equal(diagnosis.tools.registered, 9);
  assert.equal(diagnosis.report.includes(PRIVATE_MARKER), false);
  const events = await call("novel_system", { action: "diagnose", diagnoseAction: "events", days: 7 });
  assert.ok(Array.isArray(events.events));
  writeState({ tools: { novel_library: true }, features: { ...BASE_FEATURES, fallbackPromptHint: false } });
});

test("novel_write 正式建章与草稿镜像只追加/阈值契约", async () => {
  const created = await call("novel_write", {
    mode: "chapter", book: "测试书", chapter: 3, title: "灯", content: "灯还亮着。他坐下，听见雨声。"
  });
  assert.equal(created.file, "第03章 灯.md");
  assert.equal(existsSync(join(root, "novels", "测试书", created.file)), true);
  await assert.rejects(() => call("novel_write", {
    mode: "chapter", book: "测试书", chapter: 3, title: "重复", content: "不应覆盖。"
  }), /已存在|不会覆盖/);

  const first = await call("novel_write", {
    mode: "draft", book: "测试书", chapter: "4", text: "镜像标记-" + "字".repeat(130)
  });
  assert.equal(first.nextAction, "ask_user");
  assert.ok(first.combinedText.includes("镜像标记-"));
  const second = await call("novel_write", {
    mode: "draft", book: "测试书", chapter: "4", text: "第二段只追加。"
  });
  assert.equal(second.nextAction, "continue");
  const mirror = readFileSync(first.draftFile, "utf8");
  assert.equal(mirror.split("镜像标记-").length - 1, 1);
  assert.ok(mirror.includes("第二段只追加。"));
  const chapters = await call("novel_library", { action: "chapters", book: "测试书" });
  assert.equal(chapters.chapters.length, 3);
});

test("novel_brief / novel_review / novel_style 核心路径可用且无退役字段", async () => {
  const brief = await call("novel_brief", { book: "测试书", budget: "compact" });
  assert.ok(brief.plan && typeof brief.plan === "object");
  const plan = await call("novel_review", { action: "plan", book: "测试书", chapter: "2" });
  assert.ok(Array.isArray(plan.items));
  const check = await call("novel_review", { action: "check", book: "测试书", chapter: "2" });
  assert.ok(["high", "medium", "low"].includes(check.verdict));
  const continuity = await call("novel_review", { action: "continuity", book: "测试书", chapter: "2" });
  assert.equal(continuity.action, "衔接");
  assert.ok(Array.isArray(continuity.candidates));

  const profile = await call("novel_style", { action: "profile", book: "测试书", brief: true });
  assert.ok(profile.baseline && typeof profile.baseline === "object");
  assert.equal(profile.baselineChapterCount > 0, true);
  const analysis = await call("novel_style", { action: "analyze", book: "测试书", chapter: "1", brief: true });
  assert.ok(analysis.totalSentences > 0);
  assert.equal("emotion" in analysis, false);
  assert.equal("vibe" in analysis, false);
  assert.equal("skeletons" in analysis, false);
});

test("novel_bible / novel_plot / novel_search 分发与核心路径可用", async () => {
  const settings = await call("novel_bible", { section: "settings", action: "list", book: "测试书" });
  assert.equal(settings.action, "list");
  const outline = await call("novel_bible", { section: "outline", action: "init", book: "测试书" });
  assert.equal(outline.action, "init");
  const lexiconAdd = await call("novel_bible", {
    section: "lexicon", action: "add", book: "测试书", terms: ["灵灯"], kind: "专名", avoid: ["灯"]
  });
  assert.ok(lexiconAdd.added.includes("灵灯"));
  const lexicon = await call("novel_bible", { section: "lexicon", action: "list", book: "测试书" });
  assert.ok(lexicon.entries.some((entry) => entry.term === "灵灯"));
  const summary = await call("novel_bible", {
    section: "summary", action: "add", book: "测试书", chapter: "1", summary: "他进屋见到灯。"
  });
  assert.equal(summary.summaries[0].summary, "他进屋见到灯。");

  const addedPlot = await call("novel_plot", {
    action: "add", book: "测试书", content: "门后的灯", chapter: "1", priority: "high"
  });
  const plotId = addedPlot.entries[0].id;
  assert.ok(plotId);
  const resolved = await call("novel_plot", { action: "resolve", book: "测试书", id: plotId });
  assert.equal(resolved.entries[0].status, "done");
  const plots = await call("novel_plot", { action: "list", book: "测试书" });
  assert.ok(plots.entries.some((entry) => entry.id === plotId && entry.status === "done"));
  const graph = await call("novel_plot", { action: "graph", book: "测试书" });
  assert.equal(graph.action, "graph");
  assert.ok(Array.isArray(graph.plotLifecycle));

  const search = await call("novel_search", { book: "测试书", query: "雨夜的灯" });
  assert.equal(search.available, false);
  assert.ok(Array.isArray(search.results));
  assert.equal("vibe" in search, false);
});

async function listMcpTools(preset) {
  const child = spawn(process.execPath, [SERVER, "--root", root, "--preset", preset], {
    cwd: PLUGIN_DIR,
    env: { ...process.env, DSH_NOVEL_WRITER_STATE: stateFile, DSH_HOME: join(root, "dsh-home") },
    stdio: ["pipe", "pipe", "pipe"]
  });
  const frames = new Map();
  let stderr = "";
  let parseError = "";
  let spawnError = null;
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.on("error", (error) => { spawnError = error; });
  const rl = createInterface({ input: child.stdout });
  rl.on("line", (line) => {
    try {
      const frame = JSON.parse(line);
      if (frame && frame.id !== undefined) frames.set(frame.id, frame);
    } catch (error) { parseError = String(error); }
  });
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } }) + "\n");
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");
  try {
    const started = Date.now();
    while (!frames.has(1) || !frames.has(2)) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error("MCP 提前退出: " + child.exitCode + " " + stderr);
      if (Date.now() - started > 10000) throw new Error("MCP tools/list 超时: " + stderr);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  } finally {
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2000))]);
    rl.close();
  }
  assert.equal(parseError, "", "MCP stdout 含非 JSON 内容");
  const result = frames.get(2)?.result;
  assert.ok(result && Array.isArray(result.tools), "MCP tools/list 返回结构非法");
  return { tools: result.tools, stderr };
}

async function callMcpTools(preset, names) {
  const child = spawn(process.execPath, [SERVER, "--root", root, "--preset", preset], {
    cwd: PLUGIN_DIR,
    env: { ...process.env, DSH_NOVEL_WRITER_STATE: stateFile, DSH_HOME: join(root, "dsh-home") },
    stdio: ["pipe", "pipe", "pipe"]
  });
  const frames = new Map();
  let stderr = "", parseError = "", spawnError = null;
  child.stdout.setEncoding("utf8");
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.on("error", (error) => { spawnError = error; });
  const rl = createInterface({ input: child.stdout });
  rl.on("line", (line) => {
    try {
      const frame = JSON.parse(line);
      if (frame && frame.id !== undefined) frames.set(frame.id, frame);
    } catch (error) { parseError = String(error); }
  });
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-11-25", capabilities: {} } }) + "\n");
  names.forEach((name, index) => {
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: index + 2, method: "tools/call", params: { name, arguments: {} } }) + "\n");
  });
  try {
    const started = Date.now();
    while (frames.size < names.length + 1) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null) throw new Error("MCP 提前退出: " + child.exitCode + " " + stderr);
      if (Date.now() - started > 10000) throw new Error("MCP tools/call 超时: " + stderr);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  } finally {
    child.kill("SIGTERM");
    await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 2000))]);
    rl.close();
  }
  assert.equal(parseError, "", "MCP stdout 含非 JSON 内容");
  return names.map((_name, index) => frames.get(index + 2));
}

test("MCP --preset writing/all 启动并返回精确工具子集", async () => {
  writeState();
  const writing = await listMcpTools("writing");
  assert.deepEqual(writing.tools.map((tool) => tool.name), [
    "novel_library", "novel_brief", "novel_write", "novel_bible", "novel_plot", "novel_search", "novel_system"
  ]);
  const all = await listMcpTools("all");
  assert.deepEqual(all.tools.map((tool) => tool.name), [...EXPECTED_TOOLS]);
  assert.ok(JSON.stringify(all.tools).length <= 9000);
});

test("MCP 动态过滤下 novel_system 仍恒可见", async () => {
  writeState({ tools: { novel_system: false, novel_library: false }, features: { ...BASE_FEATURES } });
  const all = await listMcpTools("all");
  const names = all.tools.map((tool) => tool.name);
  assert.ok(names.includes("novel_system"));
  assert.equal(names.includes("novel_library"), false);
  writeState();
});

test("永久守卫 1：lib 非注释代码与字符串只允许 9 个 novel_* 工具名", () => {
  const allowed = new Set(ALL_TOOLS);
  const violations = [];
  for (const file of walkJsFiles(join(PLUGIN_DIR, "lib"))) {
    if (file === join(PLUGIN_DIR, "lib", "client.js")) continue;
    const stripped = stripJsComments(readFileSync(file, "utf8"));
    for (const match of stripped.matchAll(/\bnovel_[a-z_]+\b/g)) {
      if (!allowed.has(match[0])) violations.push(`${relative(PLUGIN_DIR, file)}: ${match[0]}`);
    }
  }
  assert.deepEqual(violations, [], `发现退役或未注册工具名：\n${violations.join("\n")}`);
});

test("永久守卫 2：MCP 旧工具名返回准确迁移元数据，编造名保持原提示", async () => {
  writeState();
  const cases = [
    ["novel_books", "novel_library", 'novel_library(action="books")'],
    ["novel_settings", "novel_bible", 'novel_bible(section="settings")'],
    ["novel_fix_plan", "novel_review", 'novel_review(action="plan")'],
    ["novel_sentence_config", "novel_system", 'novel_system(action="config")']
  ];
  const frames = await callMcpTools("all", [...cases.map(([name]) => name), "novel_nonexistent_xyz"]);
  cases.forEach(([name, tool, usage], index) => {
    const error = frames[index]?.error;
    assert.ok(error, `缺少 ${name} 的错误帧`);
    assert.equal(error.code, -32602);
    assert.equal(error.message, `Unknown tool: ${name}`);
    assert.equal(error.data.migratedTo, tool);
    assert.equal(error.data.suggestedUsage, usage);
    assert.equal(error.data.availableToolCount, EXPECTED_TOOLS.length);
    assert.equal(error.data.hint, `${name} 已在 v9.0 迁至 ${usage}；本服务器当前提供 ${EXPECTED_TOOLS.length} 个 novel_* 工具，可用 tools/list 查看`);
  });
  const unknown = frames.at(-1)?.error;
  assert.ok(unknown, "缺少编造工具名的错误帧");
  assert.equal(unknown.code, -32602);
  assert.equal(unknown.message, "Unknown tool: novel_nonexistent_xyz");
  assert.deepEqual(unknown.data, {
    hint: `本服务器提供 ${EXPECTED_TOOLS.length} 个 novel_* 工具，可用 tools/list 查看`,
    availableToolCount: EXPECTED_TOOLS.length
  });
});

test("永久守卫 3：state 读取只读，写入清理遗留键并保留有效状态", async () => {
  writeFileSync(stateFile, JSON.stringify({
    enabled: true,
    autoAnalyze: true,
    tools: { novel_books: false, novel_library: false },
    features: { webnovelVibe: true, rawWriting: true },
    systemPromptMode: "full",
    promptScene: "writing",
    leanWorkflow: true
  }, null, 2));
  const before = readFileSync(stateFile, "utf8");
  try {
    await readSentenceState();
    assert.equal(readFileSync(stateFile, "utf8"), before, "readSentenceState 不得写盘");
    readSentenceStateSync();
    assert.equal(readFileSync(stateFile, "utf8"), before, "readSentenceStateSync 不得写盘");
    await writeSentenceState({ autoAnalyze: false });
    const persisted = JSON.parse(readFileSync(stateFile, "utf8"));
    assert.equal(persisted.autoAnalyze, false);
    assert.deepEqual(persisted.tools, { novel_library: false });
    assert.deepEqual(persisted.features, { rawWriting: true });
    for (const key of ["systemPromptMode", "promptScene", "leanWorkflow"]) assert.equal(Object.hasOwn(persisted, key), false, key);
    assert.equal(Object.hasOwn(persisted.tools, "novel_books"), false);
    assert.equal(Object.hasOwn(persisted.features, "webnovelVibe"), false);
    const events = readFileSync(join(root, "logs", "events.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
    const prune = events.find((event) => event.action === "prune_legacy_keys");
    assert.ok(prune, "缺少 prune_legacy_keys 事件");
    assert.equal(prune.count, 5);
    assert.equal(prune.detail, "tools=1, features=1, topLevel=3");
    assert.equal(JSON.stringify(prune).includes(root), false, "清理事件不得泄漏路径");
  } finally {
    writeState();
  }
});




