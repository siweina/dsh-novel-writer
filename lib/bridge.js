/**
 * dsh-novel-writer — lib/bridge.js（只读跨插件扩展桥 bridge.v1）
 *
 * 为独立配套插件（如 dsh-media-studio 等）提供受控、只读、零副作用的书库查询能力：
 * - 挂载点：globalThis[Symbol.for("dsh-novel-writer.bridge.v1")]（冻结对象）
 * - 严守红线：全程只读、不建目录、不写盘、不暴露删除/覆盖正文的破坏性接口；
 *   所有书名、扩展命名空间与文件路径均做严格穿越校验，插件私有数据统一隔离在
 *   `<书库>/.novel-writer/extensions/<namespace>/` 下，绝不触碰内核核心存储目录。
 */

import { readdir } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import {
  PLUGIN_VERSION,
  assert,
  bookDir,
  novelDataDir,
  novelsDir,
  readSentenceStateSync,
  resolveUiRoot,
  sanitizeSegment
} from "./core/state.js";
import { countTextLines, findChapter, readTextFile, scanChapters } from "./core/text.js";
import { readSettings as readBookSettings } from "./core/stores.js";
import { logEvent } from "./log.js";

export const BRIDGE_KEY = Symbol.for("dsh-novel-writer.bridge.v1");
export const BRIDGE_VERSION = 1;

const NAMESPACE_RE = /^[a-z0-9][a-z0-9_-]{0,47}$/;

function isInsideDir(parentDir, targetPath) {
  const parent = resolve(String(parentDir));
  const target = resolve(String(targetPath));
  const prefix = parent.endsWith(sep) ? parent : parent + sep;
  return target === parent || target.startsWith(prefix);
}

function assertStrictBookName(book) {
  assert(typeof book === "string" && book.trim() !== "", "参数 book 必须为非空字符串");
  const raw = book.trim();
  assert(!/[\\/]/.test(raw) && !raw.includes(".."), `非法书名（禁止包含路径分隔符或穿越片段）：${raw}`);
  const clean = sanitizeSegment(raw, "book");
  assert(clean === raw, `书名包含非法文件名字符或首尾点号：${raw}`);
  return clean;
}

function assertStrictNamespace(namespace) {
  assert(typeof namespace === "string" && NAMESPACE_RE.test(namespace),
    "参数 namespace 必须匹配 ^[a-z0-9][a-z0-9_-]{0,47}$");
  return namespace;
}

function resolveBridgeRoot(defaultConfig, override) {
  if (typeof override === "string" && override.trim() !== "") {
    return resolve(override.trim());
  }
  if (override && typeof override === "object" && typeof override.root === "string" && override.root.trim() !== "") {
    return resolve(override.root.trim());
  }
  const cfgRoot = typeof defaultConfig?.root === "string" ? defaultConfig.root.trim() : "";
  if (cfgRoot !== "") return resolve(cfgRoot);
  const envRoot = typeof process.env.DSH_NOVEL_WRITER_ROOT === "string" ? process.env.DSH_NOVEL_WRITER_ROOT.trim() : "";
  if (envRoot !== "") return resolve(envRoot);
  let st = null;
  try {
    st = readSentenceStateSync();
  } catch { /* 状态不可读时退回 resolveUiRoot 默认策略 */ }
  return resolve(resolveUiRoot(defaultConfig, st));
}

function clonePlain(value) {
  return structuredClone(value);
}

/**
 * 构造冻结的只读 bridge.v1 实例（全程无磁盘写副作用）。
 */
export function createReadOnlyBridge(defaultConfig = {}) {
  const baseConfig = defaultConfig && typeof defaultConfig === "object" ? { ...defaultConfig } : {};

  function getLibraryRoot(override) {
    return resolveBridgeRoot(baseConfig, override);
  }

  function resolveBookDir(book, root) {
    const cleanBook = assertStrictBookName(book);
    const baseRoot = getLibraryRoot(root);
    const novelsBase = resolve(novelsDir(baseRoot));
    const dir = resolve(bookDir(baseRoot, cleanBook));
    assert(isInsideDir(novelsBase, dir) && dir !== novelsBase, `书目路径越界：${cleanBook}`);
    return dir;
  }

  function resolvePluginDataDir(namespace, book, root) {
    const ns = assertStrictNamespace(namespace);
    const baseRoot = getLibraryRoot(root);
    const extBase = resolve(join(novelDataDir(baseRoot), "extensions"));
    const nsDir = resolve(join(extBase, ns));
    assert(isInsideDir(extBase, nsDir) && nsDir !== extBase, `扩展命名空间路径越界：${ns}`);
    if (book === undefined || book === null) return nsDir;
    const cleanBook = assertStrictBookName(book);
    const target = resolve(join(nsDir, cleanBook));
    assert(isInsideDir(nsDir, target) && target !== nsDir, `扩展数据目录路径越界：${ns}/${cleanBook}`);
    return target;
  }

  async function listBooks(root) {
    const baseRoot = getLibraryRoot(root);
    const dir = resolve(novelsDir(baseRoot));
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (e) {
      if (e?.code === "ENOENT") return [];
      throw e;
    }
    const books = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.startsWith(".") || entry.name === "创作资料") continue;
      const bookPath = resolve(join(dir, entry.name));
      if (!isInsideDir(dir, bookPath)) continue;
      let chapters = 0;
      try {
        chapters = (await scanChapters(bookPath)).length;
      } catch {
        continue;
      }
      books.push({ name: entry.name, path: bookPath, chapters });
    }
    books.sort((a, b) => a.name.localeCompare(b.name));
    return books;
  }

  async function listChapters(book, root) {
    const dir = resolveBookDir(book, root);
    const chapters = await scanChapters(dir);
    return chapters.map((ch) => {
      const filePath = resolve(join(dir, ch.file));
      assert(isInsideDir(dir, filePath), `章节路径越界：${ch.file}`);
      const row = { file: ch.file, path: filePath, title: ch.title || "" };
      if (typeof ch.number === "number") row.number = ch.number;
      return row;
    });
  }

  async function readChapter(book, chapter, root) {
    const cleanBook = assertStrictBookName(book);
    assert(
      (typeof chapter === "string" && chapter.trim() !== "") || (typeof chapter === "number" && Number.isInteger(chapter) && chapter > 0),
      "参数 chapter 必须为非空字符串或正整数"
    );
    const dir = resolveBookDir(cleanBook, root);
    const chapters = await scanChapters(dir);
    const target = findChapter(chapters, String(chapter).trim());
    assert(target !== void 0, `在作品 "${cleanBook}" 中找不到章节 "${chapter}"`);
    const filePath = resolve(join(dir, target.file));
    assert(isInsideDir(dir, filePath), `章节路径越界：${target.file}`);
    const text = await readTextFile(filePath);
    const out = {
      book: cleanBook,
      file: target.file,
      path: filePath,
      title: target.title || "",
      text,
      chars: text.length,
      lines: countTextLines(text)
    };
    if (typeof target.number === "number") out.number = target.number;
    return out;
  }

  async function readSettings(book, root) {
    const cleanBook = assertStrictBookName(book);
    const baseRoot = getLibraryRoot(root);
    const data = await readBookSettings(baseRoot, cleanBook);
    return {
      book: cleanBook,
      characters: clonePlain(data.characters),
      locations: clonePlain(data.locations),
      items: clonePlain(data.items),
      timeline: clonePlain(data.timeline),
      worldview: clonePlain(data.worldview)
    };
  }

  return Object.freeze({
    bridgeVersion: BRIDGE_VERSION,
    pluginVersion: PLUGIN_VERSION,
    getLibraryRoot,
    listBooks,
    listChapters,
    resolveBookDir,
    resolvePluginDataDir,
    readChapter,
    readSettings
  });
}

/**
 * 将只读扩展桥挂载到 globalThis[BRIDGE_KEY]；任何挂载异常均不阻塞插件主流程。
 */
export function installReadOnlyBridge(config = {}) {
  try {
    const bridge = createReadOnlyBridge(config);
    globalThis[BRIDGE_KEY] = bridge;
    return bridge;
  } catch (error) {
    logEvent("internal", {
      tool: "bridge",
      status: "failed",
      level: "warn",
      detail: "只读扩展桥 bridge.v1 挂载失败（不影响主插件运行）：" + String(error?.message ?? error).slice(0, 120)
    });
    return null;
  }
}

/**
 * 卸载全局只读扩展桥；传入 expectedBridge 时仅清理匹配实例。
 */
export function uninstallReadOnlyBridge(expectedBridge) {
  try {
    if (expectedBridge !== void 0 && globalThis[BRIDGE_KEY] !== expectedBridge) return false;
    delete globalThis[BRIDGE_KEY];
    return true;
  } catch {
    return false;
  }
}
