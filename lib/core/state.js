/** state.js：基础状态、参数校验、路径解析与事务锁；仅依赖 Node 内置、manifest.js 与 log.js。 */
import { link, mkdir, readFile, rename, rm, unlink, writeFile } from "node:fs/promises";
import { existsSync, readFileSync, statSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { dirname, join, resolve, sep } from "node:path";
import { homedir } from "node:os";
import { createRequire } from "node:module";
import { ALL_TOOLS, TOOL_LABELS, ALWAYS_VISIBLE_TOOLS } from "../manifest.js";
import { logEvent } from "../log.js";
const require = createRequire(import.meta.url);
export const PLUGIN_VERSION = require("../../package.json").version;
export const CACHE_VERSION = PLUGIN_VERSION;
export function assert(condition, message) {
  if (!condition) throw new Error(message);
}
export function requiredString(args, key) {
  const value = args?.[key];
  assert(typeof value === "string" && value.trim() !== "", `参数 "${key}" 不能为空字符串`);
  return value.trim();
}
export function optionalString(args, key) {
  const value = args?.[key];
  return typeof value === "string" && value.trim() !== "" ? value.trim() : void 0;
}
export function optionalInt(args, key, min, max, fallback) {
  const value = args?.[key];
  if (value === void 0) return fallback;
  assert(Number.isInteger(value) && value >= min && value <= max, `参数 "${key}" 必须是 ${min} 到 ${max} 之间的整数`);
  return value;
}
export function sanitizeSegment(value, label) {
  let cleaned = String(value ?? "").replace(/[\\/:*?"<>|]/g, "").replace(/[.\s]+$/g, "").replace(/^[.\s]+/g, "").replace(/\.{2,}/g, "_");
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(cleaned)) cleaned = "_" + cleaned;
  assert(cleaned.length > 0, `参数 ${label} 不能为空（清洗后无有效字符）`);
  return cleaned;
}
export function isAbort(e) {
  return e?.name === "AbortError" || e?.code === "ABORT_ERR";
}
function sessionCwd(exec) {
  return exec?.agent?.session?.header?.cwd ?? process.cwd();
}
const MAX_TRACKED_ROOTS = 256;
function addBoundedSet(set, value, max = MAX_TRACKED_ROOTS) {
  if (set.has(value)) set.delete(value);
  set.add(value);
  if (set.size > max) {
    const oldest = set.values().next().value;
    if (oldest !== void 0) set.delete(oldest);
  }
}
const explicitRoots = new Set();
const cwdFallbackRoots = new Set();
export function resolveRoot(config, args, exec) {
  const override = optionalString(args, "root");
  if (override !== void 0) {
    addBoundedSet(explicitRoots, override);
    if (!looksLikeLibraryRoot(override)) {
      logEvent("root_resolve", {
        root: override, rootSource: "调用参数 root", level: "warn",
        detail: "显式 root 看起来不像书库根（其下既无 novels/ 也无 .novel-writer/）——注意 root 必须是 novels 的父目录，填成 novels 目录本身会去找 novels/novels"
      });
    }
    return override;
  }
  const configured = config?.root;
  if (typeof configured === "string" && configured.trim() !== "") {
    const root = configured.trim();
    explicitRoots.delete(root);
    cwdFallbackRoots.delete(root);
    if (!looksLikeLibraryRoot(root)) {
      logEvent("root_resolve", {
        root, rootSource: "插件配置 config.root", level: "warn",
        detail: "config.root 看起来不像书库根（其下既无 novels/ 也无 .novel-writer/）"
      });
    }
    return root;
  }
  const cwd = sessionCwd(exec);
  explicitRoots.delete(cwd);
  addBoundedSet(cwdFallbackRoots, cwd);
  if (!looksLikeLibraryRoot(cwd)) {
    logEvent("root_resolve", {
      root: cwd, rootSource: "cwd 兜底", level: "warn",
      detail: "既没有显式 root 也没有 config.root，回退到会话工作目录；该目录不像书库根，工具多半会报「未找到作品目录」"
    });
  }
  return cwd;
}
export function novelsDir(root) {
  return join(root, "novels");
}
export function novelDataDir(root) {
  return join(root, ".novel-writer");
}
export function looksLikeLibraryRoot(root) {
  if (typeof root !== "string" || root.trim() === "") return false;
  try {
    return existsSync(join(root, "novels")) || existsSync(join(root, ".novel-writer"));
  } catch {
    return false;
  }
}
function libRootWarning(root, source) {
  const where = {
    config: "来源：插件配置 config.root（profile 的 cordis.patch.yml）",
    "stale-lastRoot": "来源：lastRoot（上一次写操作记住的书库根）",
    cwd: "来源：当前会话的工作目录兜底"
  }[source] ?? "来源：" + source;
  const how = source === "stale-lastRoot"
    ? "这通常是在非库根目录的会话里跑过一次写操作造成的（写操作会把当时的根记进 lastRoot）。" +
      "修法二选一：① 在正确的库根目录下做一次写操作（如 novel_library(action=\"import\") / novel_write(mode=\"chapter\")）以刷新记录；" +
      "② 在 profile 的 cordis.patch.yml 里给 dsh-novel-writer 显式配 config.root（更稳，不受会话目录影响）。"
    : "修法：把根指向库根（novels/ 的父目录，该目录下通常还有 .novel-writer/），或在其中创建 novels/ 目录。";
  return "书库根「" + root + "」下既没有 novels/ 也没有 .novel-writer/ —— 面板将列不出任何书。" +
    where + "。注意 root 必须是 novels 的父目录，填成 novels 目录本身会让插件去找 novels/novels。" + how;
}
export function internalRoot() {
  return join(homedir(), ".dsh", "dsh-novel-writer", "library");
}
export function resolveUiRootInfo(config, state) {
  const skipped = [];
  const cfg = typeof config?.root === "string" ? config.root.trim() : "";
  if (cfg !== "") {
    return { root: cfg, source: "config", warning: looksLikeLibraryRoot(cfg) ? null : libRootWarning(cfg, "config") };
  }
  const last = typeof state?.lastRoot === "string" ? state.lastRoot.trim() : "";
  if (last !== "" && looksLikeLibraryRoot(last)) return { root: last, source: "lastRoot", warning: null };
  if (last !== "") skipped.push(libRootWarning(last, "stale-lastRoot"));
  const cwd = process.cwd();
  if (looksLikeLibraryRoot(cwd)) {
    return { root: cwd, source: "cwd", warning: skipped.length ? skipped.join("\n\n") : null };
  }
  return { root: internalRoot(), source: "internal", warning: skipped.length ? skipped.join("\n\n") : null };
}
export function resolveUiRoot(config, state) {
  return resolveUiRootInfo(config, state).root;
}
export function bookDir(root, book) {
  return join(novelsDir(root), sanitizeSegment(book, "book"));
}
export function isInsideBookDir(root, book, target) {
  const bookPath = join(novelDataDir(root), "..", "novels", sanitizeSegment(book, "book"));
  const a = resolvePathSafe(bookPath);
  const b = resolvePathSafe(target);
  if (a === "" || b === "") return false;
  const withSep = a.endsWith(sep) ? a : a + sep;
  return b === a || b.startsWith(withSep);
}
function resolvePathSafe(p) {
  try {
    return resolve(String(p));
  } catch {
    return "";
  }
}
const SENTENCE_ANALYSIS_DEFAULTS = Object.freeze({ enabled: true, autoAnalyze: true });
export { ALL_TOOLS, TOOL_LABELS, ALWAYS_VISIBLE_TOOLS };
export const CHAT_PROMPT_THRESHOLD_CHARS = 400;
const CHAT_THRESHOLD_MIN = 100;
const CHAT_THRESHOLD_MAX = 5000;
function normalizeChatThreshold(value) {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(CHAT_THRESHOLD_MAX, Math.max(CHAT_THRESHOLD_MIN, Math.round(n)));
}
export const FEATURE_DEFAULTS = Object.freeze({
  genreTheme: true,
  semanticEmbedding: true,
  semanticSearch: true,
  semanticStyle: true,
  rawWriting: false,
  lexiconFirst: true,
  chatWriting: false,
  fallbackPromptHint: false
});
export function featureEnabled(state, name) {
  const features = state?.features ?? {};
  const v = features[name];
  if (typeof v === "boolean") return v;
  return FEATURE_DEFAULTS[name] !== false;
}
export function semanticFeatureEnabled(state, name) {
  if (!featureEnabled(state, "semanticEmbedding")) return false;
  return featureEnabled(state, name);
}
const ALWAYS_VISIBLE_SET = new Set(ALWAYS_VISIBLE_TOOLS);
export function toolEnabled(state, name) {
  if (ALWAYS_VISIBLE_SET.has(name)) return true;
  const tools = state?.tools ?? {};
  return tools[name] !== false;
}
export async function assertToolEnabled(config, name) {
  const state = await readSentenceState();
  assert(toolEnabled(state, name), `工具 ${name}（${TOOL_LABELS[name] ?? name}）当前已在「写作助手功能」UI 中关闭。可用 novel_system(action="config") 或侧边栏面板重新开启。`);
}
const TOOL_VISIBILITY_CHECK_INTERVAL_MS = 300;
let toolVisibilityCache = { file: "", mtimeMs: -1, size: -1, checkedAt: 0, tools: {} };
function cloneToolsMap(raw) {
  if (raw !== null && typeof raw === "object" && !Array.isArray(raw)) {
    return { ...raw };
  }
  return {};
}
function updateToolVisibilityCache(file, toolsObj) {
  const tools = cloneToolsMap(toolsObj);
  let mtimeMs = -1;
  let size = -1;
  try {
    const st = statSync(file);
    mtimeMs = st.mtimeMs;
    size = st.size;
  } catch {
    mtimeMs = -1;
    size = -1;
  }
  toolVisibilityCache = { file, mtimeMs, size, checkedAt: Date.now(), tools };
}
export function resetToolVisibilityCache() {
  toolVisibilityCache = { file: "", mtimeMs: -1, size: -1, checkedAt: 0, tools: {} };
}
export function isToolVisibleSync(name, opts) {
  if (typeof name !== "string" || name === "" || ALWAYS_VISIBLE_SET.has(name)) return true;
  try {
    const file = stateFilePath();
    const now = Date.now();
    const force = opts?.force === true;
    const minInterval = typeof opts?.minIntervalMs === "number" && opts.minIntervalMs >= 0
      ? opts.minIntervalMs
      : TOOL_VISIBILITY_CHECK_INTERVAL_MS;
    if (force || file !== toolVisibilityCache.file || now - toolVisibilityCache.checkedAt >= minInterval) {
      let st;
      try {
        st = statSync(file);
      } catch {
        toolVisibilityCache = { file, mtimeMs: -1, size: -1, checkedAt: now, tools: {} };
        return true;
      }
      if (force || file !== toolVisibilityCache.file || st.mtimeMs !== toolVisibilityCache.mtimeMs || st.size !== toolVisibilityCache.size) {
        try {
          const parsed = JSON.parse(readFileSync(file, "utf8"));
          const tools = cloneToolsMap(parsed?.tools);
          toolVisibilityCache = { file, mtimeMs: st.mtimeMs, size: st.size, checkedAt: now, tools };
        } catch {
          toolVisibilityCache = { file, mtimeMs: st.mtimeMs, size: st.size, checkedAt: now, tools: {} };
          return true;
        }
      } else {
        toolVisibilityCache.checkedAt = now;
      }
    }
    return toolEnabled({ tools: toolVisibilityCache.tools }, name);
  } catch {
    return true;
  }
}
export function stateFilePath() {
  const override = process.env.DSH_NOVEL_WRITER_STATE;
  if (typeof override === "string" && override.length > 0) return override;
  return join(homedir(), ".dsh", "dsh-novel-writer", "state.json");
}
function styleConfigPath() {
  const home = process.env.DSH_HOME && process.env.DSH_HOME.trim() !== "" ? process.env.DSH_HOME : join(homedir(), ".dsh");
  return join(home, "novel-writer.json");
}
export function readStyleEnabled() {
  try {
    if (!existsSync(styleConfigPath())) return false;
    const parsed = JSON.parse(readFileSync(styleConfigPath(), "utf8"));
    return parsed?.stylePattern === true;
  } catch {
    logEvent("config", { file: styleConfigPath(), level: "warn", detail: "句式开关配置文件损坏或不可读，已按「未启用」处理" });
    return false;
  }
}
export async function readSentenceState() {
  try {
    const file = stateFilePath();
    if (!existsSync(file)) {
      return { exists: false, ...SENTENCE_ANALYSIS_DEFAULTS };
    }
    const parsed = JSON.parse(await readFile(file, "utf8"));
    return {
      exists: true,
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : SENTENCE_ANALYSIS_DEFAULTS.enabled,
      autoAnalyze: typeof parsed.autoAnalyze === "boolean" ? parsed.autoAnalyze : SENTENCE_ANALYSIS_DEFAULTS.autoAnalyze,
      tools: parsed.tools !== null && typeof parsed.tools === "object" ? parsed.tools : {},
      features: parsed.features !== null && typeof parsed.features === "object" ? parsed.features : {},
      chatThreshold: normalizeChatThreshold(parsed.chatThreshold) ?? CHAT_PROMPT_THRESHOLD_CHARS,
      styleTolerance: parsed.styleTolerance !== null && typeof parsed.styleTolerance === "object" ? parsed.styleTolerance : null,
      creationProfile: parsed.creationProfile !== null && typeof parsed.creationProfile === "object" && !Array.isArray(parsed.creationProfile) ? parsed.creationProfile : null,
      creationProfiles: parsed.creationProfiles !== null && typeof parsed.creationProfiles === "object" && !Array.isArray(parsed.creationProfiles) ? parsed.creationProfiles : {},
      lastRoot: typeof parsed.lastRoot === "string" ? parsed.lastRoot : void 0
    };
  } catch {
    logEvent("config", { file: stateFilePath(), level: "warn", detail: "状态文件损坏或不可读，已回退默认值（对外表现为 exists=false）" });
    return { exists: false, ...SENTENCE_ANALYSIS_DEFAULTS };
  }
}
function defaultSentenceStateSync() {
  return {
    enabled: SENTENCE_ANALYSIS_DEFAULTS.enabled, autoAnalyze: SENTENCE_ANALYSIS_DEFAULTS.autoAnalyze, tools: {}, features: {},
    chatThreshold: CHAT_PROMPT_THRESHOLD_CHARS, styleTolerance: null, creationProfile: null, creationProfiles: {}
  };
}
export function readSentenceStateSync() {
  try {
    const file = stateFilePath();
    if (!existsSync(file)) return { ...defaultSentenceStateSync(), exists: false, corrupt: false };
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    return {
      exists: true,
      corrupt: false,
      enabled: parsed.enabled !== false,
      autoAnalyze: parsed.autoAnalyze !== false,
      tools: parsed.tools !== null && typeof parsed.tools === "object" ? parsed.tools : {},
      features: parsed.features !== null && typeof parsed.features === "object" ? parsed.features : {},
      chatThreshold: normalizeChatThreshold(parsed.chatThreshold) ?? CHAT_PROMPT_THRESHOLD_CHARS,
      styleTolerance: parsed.styleTolerance !== null && typeof parsed.styleTolerance === "object" ? parsed.styleTolerance : null,
      creationProfile: parsed.creationProfile !== null && typeof parsed.creationProfile === "object" && !Array.isArray(parsed.creationProfile) ? parsed.creationProfile : null,
      creationProfiles: parsed.creationProfiles !== null && typeof parsed.creationProfiles === "object" && !Array.isArray(parsed.creationProfiles) ? parsed.creationProfiles : {},
      lastRoot: typeof parsed.lastRoot === "string" ? parsed.lastRoot : void 0
    };
  } catch {
    logEvent("config", { file: stateFilePath(), level: "warn", detail: "状态文件损坏或不可读（同步读），开关已回退默认值" });
    return { ...defaultSentenceStateSync(), exists: false, corrupt: true };
  }
}
function queueKeyOf(file) {
  if (typeof file !== "string" || file.trim() === "") return String(file ?? "");
  const abs = resolve(file);
  return process.platform === "win32" ? abs.toLowerCase() : abs;
}
const writeQueues = new Map();
export async function atomicWriteJson(file, obj) {
  const key = queueKeyOf(file);
  const prev = writeQueues.get(key) || Promise.resolve();
  const run = prev.then(async function () {
    const tmp = file + ".tmp-" + process.pid + "-" + Date.now();
  try {
    await writeFile(tmp, JSON.stringify(obj, null, 2), "utf8");
  } catch (writeErr) {
    try { await rm(tmp, { force: true }); } catch { /* 临时文件清理失败不掩盖主错误 */ }
    const err = new Error(`写盘失败（save failed）：${file} —— 临时文件 ${tmp} 写入未成功：` +
      `write=${writeErr?.code ?? writeErr?.message ?? writeErr}`);
    err.code = "ENOVELWRITEFAIL";
    err.cause = writeErr;
    throw err;
  }
  try {
    await rename(tmp, file);
  } catch (renameErr) {
    logEvent("silent_skip", { file, level: "warn", detail: "原子写 rename 失败，已回退直写：" + (renameErr?.code ?? renameErr?.message ?? renameErr) });
    try {
      await writeFile(file, JSON.stringify(obj, null, 2), "utf8");
    } catch (writeErr) {
      try { await rm(tmp, { force: true }); } catch { /* 临时文件清理失败不掩盖主错误 */ }
      const err = new Error(`写盘失败（save failed）：${file} —— rename 与直写都未成功：` +
        `rename=${renameErr?.code ?? renameErr?.message ?? renameErr}；write=${writeErr?.code ?? writeErr?.message ?? writeErr}`);
      err.code = "ENOVELWRITEFAIL"; // 调用方（路由层）据此区分"写盘失败 500"与"参数错误 400"
      err.cause = writeErr;
      throw err;
    }
    try { await rm(tmp, { force: true }); } catch { /* 已直写成功，临时文件残留不影响数据 */ }
  }
  });
  const tail = run.then(function () {}, function () {});
  writeQueues.set(key, tail);
  tail.finally(function () {
    if (writeQueues.get(key) === tail) writeQueues.delete(key);
  });
  return run;
}
export const LOCK_STALE_MS = 30_000;
const LOCK_TIMEOUT_MS = 5_000;
const LOCK_EMPTY_GRACE_MS = 500;
const LOCK_EPERM_MAX_RETRIES = 6;
const LOCK_FALLBACK_CODES = new Set(["EACCES", "ENOTDIR", "EPERM", "ENOENT", "EROFS"]);
const LINK_FALLBACK_CODES = new Set(["EXDEV", "EPERM", "ENOSYS", "ENOTSUP"]);
async function tryAcquireLockOnce(lockPath, payload, nonce) {
  const tmpPath = `${lockPath}.tmp-${process.pid}-${nonce}`;
  try {
    await writeFile(tmpPath, payload, { flag: "wx", encoding: "utf8" });
  } catch (err) {
    return { acquired: false, tmpFailed: true, err };
  }
  try {
    await link(tmpPath, lockPath);
    return { acquired: true, tmpFailed: false, err: null };
  } catch (linkErr) {
    if (!LINK_FALLBACK_CODES.has(linkErr?.code)) {
      return { acquired: false, tmpFailed: false, err: linkErr };
    }
    try {
      await writeFile(lockPath, payload, { flag: "wx", encoding: "utf8" });
      return { acquired: true, tmpFailed: false, err: null };
    } catch (wxErr) {
      return { acquired: false, tmpFailed: false, err: wxErr };
    }
  } finally {
    await unlink(tmpPath).catch(() => {});
  }
}
async function sleepLockBackoff(deadline, lockPath) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) {
    throw new Error(`文件锁获取超时（超过 ${LOCK_TIMEOUT_MS}ms）：${lockPath}`);
  }
  const jitterMs = 10 + Math.floor(Math.random() * 26); // 10..35 ms
  await new Promise((resolveWait) => setTimeout(resolveWait, Math.min(jitterMs, remaining)));
}
async function acquireFileLock(lockPath) {
  try {
    await mkdir(dirname(lockPath), { recursive: true });
  } catch (err) {
    if (LOCK_FALLBACK_CODES.has(err?.code)) return null;
    throw err;
  }
  const deadline = Date.now() + LOCK_TIMEOUT_MS;
  let emptySeenAt = 0;
  let epermRetries = 0;
  while (true) {
    const nonce = randomBytes(6).toString("hex");
    const payload = JSON.stringify({ pid: process.pid, ts: Date.now(), nonce });
    const attempt = await tryAcquireLockOnce(lockPath, payload, nonce);
    if (attempt.acquired) return payload;
    const err = attempt.err;
    if (err?.code === "EPERM") {
      if (attempt.tmpFailed && !existsSync(lockPath)) return null;
      epermRetries += 1;
      if (epermRetries > LOCK_EPERM_MAX_RETRIES) return null;
      await sleepLockBackoff(deadline, lockPath);
      continue;
    }
    epermRetries = 0;
    if (err?.code !== "EEXIST") {
      if (LOCK_FALLBACK_CODES.has(err?.code)) return null;
      throw err;
    }
    if (attempt.tmpFailed) {
      if (Date.now() <= deadline) continue;
      throw new Error(`文件锁获取超时（超过 ${LOCK_TIMEOUT_MS}ms）：${lockPath}`);
    }
    let retryNow = false;
    try {
      const raw = await readFile(lockPath, "utf8");
      if (raw.trim() === "") {
        const now = Date.now();
        if (emptySeenAt === 0) emptySeenAt = now;
        if (now - emptySeenAt >= LOCK_EMPTY_GRACE_MS) {
          try {
            await unlink(lockPath);
            emptySeenAt = 0;
            retryNow = true;
          } catch { /* 删除空锁失败时不忙等，走下方抖动退避 */ }
        }
      } else {
        emptySeenAt = 0;
        let stale = false;
        try {
          const parsed = JSON.parse(raw);
          const ts = parsed && typeof parsed.ts === "number" ? parsed.ts : NaN;
          if (!Number.isFinite(ts) || Date.now() - ts > LOCK_STALE_MS) {
            stale = true;
          }
        } catch {
          stale = true;
        }
        if (stale) {
          try {
            await unlink(lockPath);
            retryNow = true;
          } catch { /* 删除陈旧锁失败时不忙等，走下方抖动退避 */ }
        }
      }
    } catch (readErr) {
      if (readErr?.code === "ENOENT") {
        retryNow = true;
      }
    }
    if (retryNow && Date.now() <= deadline) {
      continue;
    }
    await sleepLockBackoff(deadline, lockPath);
  }
}
async function releaseFileLock(lockPath, lockPayload) {
  if (lockPayload === null) return;
  try {
    const current = await readFile(lockPath, "utf8");
    if (current !== lockPayload) return;
  } catch {
    return;
  }
  try {
    await unlink(lockPath);
  } catch (err) {
    if (err?.code !== "ENOENT") {
    }
  }
}
async function runWithCrossProcessLock(file, fn) {
  if (typeof file !== "string" || file.trim() === "") {
    return await fn();
  }
  const lockPath = file + ".lock";
  const lockPayload = await acquireFileLock(lockPath);
  try {
    return await fn();
  } finally {
    await releaseFileLock(lockPath, lockPayload);
  }
}
const txQueues = new Map();
export async function withFileTx(file, fn) {
  const key = queueKeyOf(file);
  const prev = txQueues.get(key) || Promise.resolve();
  const run = prev.catch(function () {}).then(() => runWithCrossProcessLock(file, fn));
  const tail = run.then(function () {}, function () {});
  txQueues.set(key, tail);
  tail.finally(function () {
    if (txQueues.get(key) === tail) txQueues.delete(key);
  });
  return run;
}
export function clampStyleTolerance(tol) {
  const cleaned = {};
  if (tol !== null && typeof tol === "object" && !Array.isArray(tol)) {
    for (const [tk, tv] of Object.entries(tol)) {
      if (tv !== null && typeof tv === "object" && !Array.isArray(tv)) {
        if (Number.isFinite(tv.low) && Number.isFinite(tv.high) && tv.low <= 0 && tv.high >= 0 && tv.low <= tv.high) {
          const low = Math.max(-99, Math.min(0, tv.low));
          const high = Math.max(0, Math.min(99, tv.high));
          cleaned[tk] = { low, high };
        }
      }
    }
  }
  return cleaned;
}
const ALLOWED_TOOL_SET = new Set(ALL_TOOLS), ALLOWED_FEATURE_SET = new Set(Object.keys(FEATURE_DEFAULTS));
const LEGACY_TOP_LEVEL_KEYS = ["systemPromptMode", "promptScene", "leanWorkflow"];
function filterBooleanStateMap(raw, allowedSet, omitSet) {
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = {};
  for (const key of Object.keys(raw)) {
    if (!allowedSet.has(key) || (omitSet && omitSet.has(key))) continue;
    if (typeof raw[key] === "boolean") out[key] = raw[key];
  }
  return out;
}
export async function writeSentenceState(patch) {
  if (patch !== void 0 && patch !== null && typeof patch === "object") {
    if (patch.tools !== void 0 && (patch.tools === null || typeof patch.tools !== "object" || Array.isArray(patch.tools))) {
      throw new Error("参数 \"tools\" 必须是键值对象（如 { novel_library: false }），不能是数组或非对象");
    }
    if (patch.features !== void 0 && (patch.features === null || typeof patch.features !== "object" || Array.isArray(patch.features))) {
      throw new Error("参数 \"features\" 必须是键值对象（如 { semanticEmbedding: false }），不能是数组或非对象");
    }
  }
  const file = stateFilePath();
  return withFileTx(file, async function () {
    const current = await readSentenceState();
    const currentTools = filterBooleanStateMap(current.tools, ALLOWED_TOOL_SET, ALWAYS_VISIBLE_SET) ?? {};
    const currentFeatures = filterBooleanStateMap(current.features, ALLOWED_FEATURE_SET) ?? {};
    const toolsPatch = filterBooleanStateMap(patch?.tools, ALLOWED_TOOL_SET, ALWAYS_VISIBLE_SET) ?? {};
    const featuresPatch = filterBooleanStateMap(patch?.features, ALLOWED_FEATURE_SET) ?? {};
    const legacyTools = Object.keys(current.tools ?? {}).length - Object.keys(currentTools).length;
    const legacyFeatures = Object.keys(current.features ?? {}).length - Object.keys(currentFeatures).length;
    let legacyTopLevel = 0; try { legacyTopLevel = LEGACY_TOP_LEVEL_KEYS.filter((key) => Object.hasOwn(JSON.parse(readFileSync(file, "utf8")), key)).length; } catch {}
    let tolPatch = {};
    if (patch?.styleTolerance === null) {
      tolPatch = { styleTolerance: null };
    } else if (patch?.styleTolerance !== void 0 && typeof patch?.styleTolerance === "object" && !Array.isArray(patch.styleTolerance)) {
      if (Object.keys(patch.styleTolerance).length === 0) {
        tolPatch = { styleTolerance: {} };
      } else {
        const cleanedTol = clampStyleTolerance(patch.styleTolerance);
        if (Object.keys(cleanedTol).length > 0) tolPatch = { styleTolerance: cleanedTol };
      }
    }
    const next = {
    ...current,
    ...(typeof patch?.enabled === "boolean" ? { enabled: patch.enabled } : {}),
    ...(typeof patch?.autoAnalyze === "boolean" ? { autoAnalyze: patch.autoAnalyze } : {}),
    tools: { ...currentTools, ...toolsPatch },
    ...(typeof patch?.lastRoot === "string" ? { lastRoot: patch.lastRoot } : {}),
    features: { ...currentFeatures, ...featuresPatch },
    ...(patch?.chatThreshold === null || patch?.chatThreshold === 0 ? { chatThreshold: CHAT_PROMPT_THRESHOLD_CHARS } : {}),
    ...(patch?.chatThreshold !== null && patch?.chatThreshold !== 0 && patch?.chatThreshold !== void 0
      && Number.isFinite(Number(patch.chatThreshold)) && Number(patch.chatThreshold) > 0
      ? { chatThreshold: normalizeChatThreshold(patch.chatThreshold) }
      : {}),
    ...tolPatch, // v3.9.0：写路径统一钳制；全维非法时保留原值，显式 {} 清除
    ...(patch?.creationProfile !== null && typeof patch?.creationProfile === "object" && !Array.isArray(patch?.creationProfile) ? { creationProfile: patch.creationProfile } : {}),
    ...(patch?.creationProfile === null ? { creationProfile: null } : {}),
    ...(patch?.creationProfiles === null || (patch?.creationProfiles !== null && typeof patch?.creationProfiles === "object" && !Array.isArray(patch?.creationProfiles) && Object.keys(patch.creationProfiles).length === 0) ? { creationProfiles: null } : {}),
    ...(patch?.creationProfiles !== null && typeof patch?.creationProfiles === "object" && !Array.isArray(patch?.creationProfiles) && Object.keys(patch.creationProfiles).length > 0 ? { creationProfiles: (function (merged) { for (const k of Object.keys(merged)) if (merged[k] === null || merged[k] === void 0) delete merged[k]; return merged; })({ ...(current.creationProfiles ?? {}), ...patch.creationProfiles }) } : {}),
    };
    await mkdir(dirname(file), { recursive: true });
    const { exists: _derivedExists, ...persisted } = next;
    await atomicWriteJson(file, persisted);
    updateToolVisibilityCache(file, persisted.tools);
    if (legacyTools + legacyFeatures + legacyTopLevel > 0) logEvent("config", { action: "prune_legacy_keys", count: legacyTools + legacyFeatures + legacyTopLevel, detail: `tools=${legacyTools}, features=${legacyFeatures}, topLevel=${legacyTopLevel}` });
    return { ...next, exists: true };
  });
}
export function effectiveSentenceAnalysis(config, state) {
  if (state?.exists === true) {
    return {
      enabled: state.enabled ?? SENTENCE_ANALYSIS_DEFAULTS.enabled,
      autoAnalyze: state.autoAnalyze ?? SENTENCE_ANALYSIS_DEFAULTS.autoAnalyze
    };
  }
  const configured = config?.sentenceAnalysis ?? {};
  const styleFileOn = readStyleEnabled();
  const enabled = styleFileOn ? true : configured.enabled ?? configured.stylePattern ?? SENTENCE_ANALYSIS_DEFAULTS.enabled;
  const autoAnalyze = configured.autoAnalyze ?? SENTENCE_ANALYSIS_DEFAULTS.autoAnalyze;
  return { enabled, autoAnalyze };
}
export async function noteRoot(root) {
  if (!root) return;
  if (explicitRoots.has(root)) {
    logEvent("root_resolve", { root, rootSource: "显式 root（跳过落盘）", detail: "调用方显式传入的根不改写宿主记住的书库位置——避免用临时书库跑一次写操作就把面板指向随后被删的目录" });
    return;
  }
  if (cwdFallbackRoots.has(root) && !looksLikeLibraryRoot(root)) {
    logEvent("root_resolve", { root, rootSource: "cwd 兜底（跳过落盘）", level: "warn", detail: "cwd 兜底的根不像书库根，已拒绝记为 lastRoot——这正是「面板列不出书」的历史成因（v6.4.0 修的坑）" });
    return;
  }
  let previous = null;
  try { previous = readSentenceStateSync()?.lastRoot ?? null; } catch { previous = null; }
  try {
    await writeSentenceState({ lastRoot: root });
    if (previous !== root) {
      logEvent("root_resolve", {
        root, rootSource: previous === null ? "lastRoot 首次记录" : "lastRoot 变更",
        detail: previous === null || previous === void 0 ? "首次记录书库根" : "由 " + String(previous).slice(0, 120) + " 改为 " + String(root).slice(0, 120)
      });
    }
  } catch (e) {
    logEvent("config", {
      root, status: "failed", level: "warn",
      detail: "lastRoot 写入失败（面板下次可能列不出书）：" + String(e?.message ?? e)
    });
  }
}
