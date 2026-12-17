/**
 * dsh-novel-writer — lib/tools/shared.js（工具层共享纯辅助函数）
 *
 * 严格单向底座：可被各领域工具模块引用，严禁导入其它 lib/tools/*.js 模块。
 */

import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { assert, assertToolEnabled } from "../core.js";

// ---- v9.0.0：正交工具分发与严格输入校验 ----

function assertKnownArgs(args, allowed, toolName) {
  const source = args !== null && typeof args === "object" && !Array.isArray(args) ? args : {};
  const known = new Set(allowed);
  const unknown = Object.keys(source).filter((key) => !known.has(key));
  assert(unknown.length === 0, `${toolName} 不接受参数：${unknown.join(" / ")}`);
  return source;
}

function assertArgTypes(args, types, toolName) {
  for (const [key, expected] of Object.entries(types)) {
    const value = args?.[key];
    if (value === void 0) continue;
    const accepts = (type) => {
      if (type === "array") return Array.isArray(value);
      if (type === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
      if (type === "integer") return Number.isInteger(value);
      if (type === "number") return typeof value === "number" && Number.isFinite(value);
      return typeof value === type;
    };
    const candidates = Array.isArray(expected) ? expected : [expected];
    assert(candidates.some(accepts), `${toolName} 参数 "${key}" 类型错误（期望 ${candidates.join(" / ")}）`);
  }
}

function choice(args, key, values, fallback, toolName) {
  const value = args?.[key];
  if (value === void 0) return fallback;
  assert(typeof value === "string" && values.includes(value),
    `${toolName} 参数 "${key}" 必须是 ${values.join(" / ")}（收到：${JSON.stringify(value)}）`);
  return value;
}

function requireArgs(args, keys, toolName) {
  for (const key of keys) {
    assert(args?.[key] !== void 0 && args[key] !== null, `${toolName} 缺少必填参数 "${key}"`);
  }
}

/** 捕获旧工具定义；只用于内部复用，不向宿主注册旧工具名。 */
function captureDefinitions(config, registrars) {
  const definitions = new Map();
  const captureCtx = {
    tools: {
      register(definition) {
        if (definition && typeof definition.name === "string") definitions.set(definition.name, definition);
        return () => {};
      }
    }
  };
  for (const register of registrars) register(captureCtx, config);
  return definitions;
}

function textFallback(value) {
  if (typeof value === "string") return value;
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}

/**
 * 注册一个正交工具，并把 action/mode/section 分发到既有核心实现。
 * 输出 schema 保持对象开放：各 action 的既有严格输出契约仍由原实现维护，
 * 分发层只统一宿主注册面，避免把互斥返回体错误地合并成一套伪 schema。
 */
function registerDispatchedTool(ctx, config, spec) {
  const definitions = captureDefinitions(config, spec.registrars ?? []);
  const routes = { ...(spec.routes ?? {}), ...Object.fromEntries(definitions) };
  const toolName = spec.name;
  ctx.tools.register({
    name: toolName,
    description: spec.description,
    parameters: spec.parameters,
    output: {
      schema: { type: "object", additionalProperties: true },
      render(args, value) {
        const key = spec.select(args);
        const route = routes[key];
        if (route?.output && typeof route.output.render === "function") {
          return route.output.render(args, value);
        }
        return [{ type: "text", text: textFallback(value) }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, toolName);
      const input = assertKnownArgs(args, Object.keys(spec.parameters.properties), toolName);
      assertArgTypes(input, spec.types ?? {}, toolName);
      const key = spec.select(input);
      assert(Object.prototype.hasOwnProperty.call(routes, key), `${toolName} 不支持的分发目标：${key}`);
      if (typeof spec.validate === "function") spec.validate(input, key);
      const forwarded = typeof spec.forward === "function" ? spec.forward(input, key) : input;
      const route = routes[key];
      return await route.execute(forwarded, exec);
    }
  });
}

// ---- v4.3.0：候选截断 / 分析报告缓存上限 ----

/** v4.3.0：连贯性审计候选的章节列表统一上限。 */
const CANDIDATE_CHAPTER_LIMIT = 5;
function capCandidateChapters(files) {
  const list = Array.isArray(files) ? files : [];
  return {
    chapters: list.slice(0, CANDIDATE_CHAPTER_LIMIT),
    note: list.length > CANDIDATE_CHAPTER_LIMIT ? `（共 ${list.length} 章，仅列前 ${CANDIDATE_CHAPTER_LIMIT}）` : ""
  };
}

/** v4.3.0：分析报告缓存上限，按书前缀只保留最近 REPORT_CACHE_KEEP 份。 */
const REPORT_CACHE_KEEP = 20;
async function pruneAnalysisReports(dir, book, kind) {
  try {
    const prefix = book + "-";
    const isReport = kind === "keywords"
      ? (name) => name.startsWith(prefix) && /^keywords-[0-9a-f]{12}\.json$/.test(name.slice(prefix.length))
      : (name) => name.startsWith(prefix) && /^[0-9a-f]{20}\.json$/.test(name.slice(prefix.length));
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile() || !isReport(entry.name)) continue;
      try { files.push({ name: entry.name, mtime: (await stat(join(dir, entry.name))).mtimeMs }); } catch { /* 统计失败：忽略该文件 */ }
    }
    if (files.length <= REPORT_CACHE_KEEP) return;
    files.sort((a, b) => b.mtime - a.mtime);
    for (const stale of files.slice(REPORT_CACHE_KEEP)) {
      try { await rm(join(dir, stale.name), { force: true }); } catch { /* 删除失败留待下次清理 */ }
    }
  } catch { /* 目录不存在/不可读不阻塞主流程 */ }
}

/** 递归丢弃 null/undefined；宿主不支持 type 数组，未知字段必须省略。 */
function dropNullDeep(value) {
  if (Array.isArray(value)) return value.map(dropNullDeep).filter((v) => v !== null && v !== void 0);
  if (value !== null && typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) {
      const v = value[key];
      if (v === null || v === void 0) continue;
      out[key] = dropNullDeep(v);
    }
    return out;
  }
  return value;
}

// 破坏性动作的执行账必须显式给全，不能用默认值掩盖漏填。
const APPLY_REPORT_REQUIRED_KEYS = ["targets", "totals", "warnings", "notTouched", "keys", "skipped", "partial", "failed", "remaining", "message"];
function deleteResultFor(action, patch) {
  if (action === "apply") {
    const provided = patch && typeof patch === "object" ? patch : {};
    const missing = APPLY_REPORT_REQUIRED_KEYS.filter((key) => !Object.prototype.hasOwnProperty.call(provided, key));
    assert(missing.length === 0, "deleteResultFor(\"apply\") 漏填必填键：" + missing.join(" / ")
      + "——这些键会静默回退成默认值（曾因此把「还有未选中内容」报成 remaining 0 / partial false）。"
      + "破坏性动作的执行账必须如实，请显式传全：" + APPLY_REPORT_REQUIRED_KEYS.join(" / "));
  }
  return {
    action,
    book: "",
    safeBook: "",
    found: false,
    blocked: false,
    blockedReason: "",
    targets: [],
    totals: { files: 0, bytes: 0 },
    warnings: [],
    notTouched: [],
    trash: [],
    trashId: "",
    trashDir: "",
    moved: 0,
    keys: [],
    skipped: [],
    partial: false,
    profileRemoved: false,
    profileRestored: false,
    restored: 0,
    conflicts: [],
    failed: [],
    remaining: { files: 0, bytes: 0 },
    purged: false,
    message: "",
    ...patch
  };
}

export {
  CANDIDATE_CHAPTER_LIMIT,
  REPORT_CACHE_KEEP,
  APPLY_REPORT_REQUIRED_KEYS,
  assertKnownArgs,
  assertArgTypes,
  choice,
  requireArgs,
  captureDefinitions,
  registerDispatchedTool,
  capCandidateChapters,
  pruneAnalysisReports,
  dropNullDeep,
  deleteResultFor
};
