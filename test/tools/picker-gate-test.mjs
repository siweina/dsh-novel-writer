/**
 * test/tools/picker-gate-test.mjs —— dsh-plugin-picker 会话级提示词开关（私有 gate v1）回归测试
 *
 * 覆盖：未装 picker 保持原行为；gate 契约不匹配 / 回调抛错时 fail-closed 并只留一条诊断日志；
 * 未勾选返回空串；勾选恢复三段提示词；无会话身份按未开启处理。
 * 隔离：临时 state 目录、try/finally 还原环境变量、globalThis gate 与清理临时目录。
 */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const GATE_KEY = Symbol.for("dsh-plugin-picker.gate.v1");
const PREV_STATE = process.env.DSH_NOVEL_WRITER_STATE;
const PREV_HOME = process.env.DSH_HOME;
const HAD_PREVIOUS_GATE = Object.prototype.hasOwnProperty.call(globalThis, GATE_KEY);
const PREVIOUS_GATE = globalThis[GATE_KEY];
let tempDir = null;

try {
  tempDir = realpathSync.native(mkdtempSync(join(tmpdir(), "nw-picker-gate-")));
  const stateFile = join(tempDir, "state.json");
  process.env.DSH_NOVEL_WRITER_STATE = stateFile;
  process.env.DSH_HOME = join(tempDir, "dsh-home");
  writeFileSync(stateFile, JSON.stringify({
    enabled: true, tools: {},
    features: { rawWriting: true, chatWriting: true, fallbackPromptHint: true },
  }));

  const { apply } = await import("../../lib/index.js");
  const { RAW_WRITING_PROMPT, CHAT_WRITING_PROMPT, FALLBACK_PROMPT_HINT } = await import("../../lib/prompts.js");
  const sections = new Map();
  apply({
    tools: { register() {} },
    systemPrompt: { section(def) { sections.set(def.name, def); } },
    on() {}, inject() {}, get() { return undefined; },
  }, {});
  const base = sections.get("novel-writing");
  const raw = sections.get("novel-writing:raw-writing");
  const chat = sections.get("novel-writing:chat-writing");
  assert.ok(base && raw && chat, "three prompt sections must be registered");
  const context = { session: { id: "session-picker-gate-test" }, scope: "scope-picker-gate-test" };
  const eventsFile = join(tempDir, "logs", "events.jsonl");
  const pickerGateEvents = () => {
    if (!existsSync(eventsFile)) return [];
    return readFileSync(eventsFile, "utf8").split(/\r?\n/).filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter((event) => event && event.kind === "internal" && event.tool === "pickerGate");
  };

  // 1) 未安装 picker：保持原版行为，不写诊断日志
  delete globalThis[GATE_KEY];
  assert.equal(raw.text(context), RAW_WRITING_PROMPT);
  assert.equal(chat.text(context), CHAT_WRITING_PROMPT);
  assert.ok(base.text(context).startsWith(FALLBACK_PROMPT_HINT));
  assert.equal(pickerGateEvents().length, 0);

  // 2) gate 已存在但契约版本不匹配：三段为空（fail-closed），仅写一条 internal 诊断日志
  globalThis[GATE_KEY] = { version: 0, isPluginEnabled() { return true; } };
  for (const section of [base, raw, chat]) assert.equal(section.text(context), "");
  const gateEvents = pickerGateEvents();
  assert.equal(gateEvents.length, 1, "契约不匹配时只应写一条 pickerGate 失败日志");
  assert.equal(gateEvents[0].level, "warn");
  assert.equal(gateEvents[0].status, "failed");
  assert.ok(typeof gateEvents[0].detail === "string" && gateEvents[0].detail.length > 0);

  // 3) 已存在的告警只报一次：连续调用与后续抛错都不再追加日志
  for (let i = 0; i < 3; i += 1) assert.equal(raw.text(context), "");
  globalThis[GATE_KEY] = { version: 1, isPluginEnabled() { throw new Error("gate boom"); } };
  for (const section of [base, raw, chat]) assert.equal(section.text(context), "");
  assert.equal(pickerGateEvents().length, 1, "模块级 flag 应阻止日志每轮刷屏");

  // 4) picker 已安装但本会话未勾选：三段全部为空
  let seen = null;
  globalThis[GATE_KEY] = { version: 1, isPluginEnabled(ids, ctx) { seen = { ids, ctx }; return false; } };
  for (const section of [base, raw, chat]) assert.equal(section.text(context), "");
  assert.deepEqual([...seen.ids], ["dsh-novel-writer", "novel-writer"]);
  assert.equal(seen.ctx, context);

  // 5) picker 已勾选：恢复注入
  globalThis[GATE_KEY] = { version: 1, isPluginEnabled() { return true; } };
  assert.equal(raw.text(context), RAW_WRITING_PROMPT);
  assert.equal(chat.text(context), CHAT_WRITING_PROMPT);
  assert.ok(base.text(context).startsWith(FALLBACK_PROMPT_HINT));

  // 6) 没有会话身份：picker 自己 fail-closed，插件不注入
  globalThis[GATE_KEY] = { version: 1, isPluginEnabled(ids, ctx) { return Boolean(ctx && ctx.session && ctx.session.id); } };
  assert.equal(raw.text(undefined), "");
  assert.equal(raw.text({}), "");

  console.log("picker gate tests passed (6/6)");
} finally {
  if (PREV_STATE === undefined) delete process.env.DSH_NOVEL_WRITER_STATE;
  else process.env.DSH_NOVEL_WRITER_STATE = PREV_STATE;
  if (PREV_HOME === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = PREV_HOME;
  if (HAD_PREVIOUS_GATE) globalThis[GATE_KEY] = PREVIOUS_GATE;
  else delete globalThis[GATE_KEY];
  if (tempDir && existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
}
