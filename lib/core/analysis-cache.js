/**
 * dsh-novel-writer — core/analysis-cache.js（Layer 3B：逐章/全书客观分析缓存）
 *
 * 严格 DAG 3B 层：只依赖 Node 内置、../analysis.js、../style-metrics.js、../db.js、
 * ../log.js、./state.js 与 Layer 3A 的 ./rules.js。
 */
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { analyzeText, METRIC_CALIBER } from "../analysis.js";
import { classifyChapterScene, measureStyleMetrics } from "../style-metrics.js";
import {
  libraryDbPath, readAnalysisCache, readChapterMetrics,
  writeAnalysisCache, writeChapterMetrics
} from "../db.js";
import { logEvent } from "../log.js";
import {
  CACHE_VERSION, sanitizeSegment, isAbort, novelDataDir, featureEnabled
} from "./state.js";
import { detectCulture, detectGenre, detectTheme } from "./rules.js";

function chapterMetricHash(text) {
  return createHash("sha1").update(text).digest("hex");
}

function legacyChaptersFingerprint(chapters) {
  return createHash("sha1").update(
    chapters.slice()
      .sort((a, b) => String(a.file).localeCompare(String(b.file)))
      .map((chapter) => String(chapter.file) + "\u0000" + chapter.text)
      .join("\u0001")
  ).digest("hex").slice(0, 16);
}

function parseSqliteChapterRow(row) {
  if (!row || typeof row !== "object") return null;
  let metrics = null;
  try { metrics = JSON.parse(row.metrics_json); } catch { return null; }
  if (!metrics || typeof metrics !== "object" || Array.isArray(metrics)) return null;
  let scene = null;
  if (typeof row.scene_json === "string" && row.scene_json !== "") {
    try {
      const parsed = JSON.parse(row.scene_json);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) scene = parsed;
    } catch { scene = null; }
  }
  return { metrics, scene };
}

export async function metricChaptersCached(root, book, chapters, opts = {}) {
  const safeBook = sanitizeSegment(book, "book");
  const readOnly = opts?.readOnly === true;
  const caliber = METRIC_CALIBER;
  const list = Array.isArray(chapters) ? chapters : [];
  const qualifying = [];
  for (const chapter of list) {
    if (!chapter || typeof chapter.text !== "string" || chapter.text.trim().length < 40) continue;
    qualifying.push({
      file: chapter.file,
      chapterKey: String(chapter.file ?? ""),
      text: chapter.text,
      contentHash: chapterMetricHash(chapter.text),
      size: chapter.text.length
    });
  }

  let dbCache = { rows: [], byChapter: new Map() };
  try {
    dbCache = readChapterMetrics(root, safeBook, { readOnly: true });
  } catch (error) {
    if (isAbort(error)) throw error;
    dbCache = { rows: [], byChapter: new Map() };
  }

  if (dbCache.rows.length === 0) {
    const legacyFile = join(novelDataDir(root), "analysis", safeBook + "-chapters-metrics.json");
    if (existsSync(legacyFile)) {
      try {
        const cached = JSON.parse(await readFile(legacyFile, "utf8"));
        const fingerprint = legacyChaptersFingerprint(list);
        if (cached && cached.th === fingerprint && Array.isArray(cached.perChapter) && cached.ver === CACHE_VERSION) {
          const legacyByFile = new Map();
          for (const item of cached.perChapter) {
            if (item && typeof item === "object" && item.metrics && typeof item.metrics === "object" && !Array.isArray(item.metrics)) {
              legacyByFile.set(String(item.file ?? ""), item);
            }
          }
          const perChapter = [];
          const rowsToWrite = [];
          let validLegacy = true;
          for (const item of qualifying) {
            const legacy = legacyByFile.get(item.chapterKey);
            if (!legacy) { validLegacy = false; break; }
            const scene = legacy.scene?.band
              ? legacy.scene
              : classifyChapterScene({ text: item.text, metrics: legacy.metrics });
            perChapter.push({ file: item.file, metrics: legacy.metrics, scene });
            rowsToWrite.push({
              chapter: item.chapterKey,
              content_hash: item.contentHash,
              size: item.size,
              caliber,
              metrics_json: legacy.metrics,
              scene_json: scene
            });
          }
          if (validLegacy) {
            if (!readOnly && rowsToWrite.length > 0) {
              try {
                writeChapterMetrics(root, safeBook, rowsToWrite, true);
              } catch (error) {
                if (isAbort(error)) throw error;
                logEvent("cache", { file: libraryDbPath(root), book: safeBook, level: "warn", detail: "逐章六维测量缓存写入失败（后续每次都会重算）" });
              }
            }
            return perChapter;
          }
        }
      } catch (error) {
        if (isAbort(error)) throw error;
        // 无缓存或损坏：继续现算。
      }
    }
  }

  const perChapter = [];
  const rowsToWrite = [];
  const keepChapters = new Set();
  let needsWrite = false;
  for (const item of qualifying) {
    keepChapters.add(item.chapterKey);
    const existing = dbCache.byChapter.get(item.chapterKey);
    let metrics = null;
    let scene = null;
    let matchedRow = false;
    let preserveUpdatedAt = false;
    if (
      existing
      && existing.caliber === caliber
      && existing.content_hash === item.contentHash
      && existing.size === item.size
    ) {
      const parsed = parseSqliteChapterRow(existing);
      if (parsed) {
        metrics = parsed.metrics;
        scene = parsed.scene;
        matchedRow = true;
        if (!scene?.band) {
          scene = classifyChapterScene({ text: item.text, metrics });
          needsWrite = true;
        } else {
          preserveUpdatedAt = Number.isFinite(existing.updated_at);
        }
      }
    }
    if (!matchedRow) {
      metrics = measureStyleMetrics(item.text).metrics;
      scene = classifyChapterScene({ text: item.text, metrics });
      needsWrite = true;
    }
    perChapter.push({ file: item.file, metrics, scene });
    rowsToWrite.push({
      chapter: item.chapterKey,
      content_hash: item.contentHash,
      size: item.size,
      caliber,
      metrics_json: metrics,
      scene_json: scene,
      ...(preserveUpdatedAt ? { updated_at: existing.updated_at } : {})
    });
  }

  if (!needsWrite && dbCache.rows.some((row) => !keepChapters.has(row.chapter))) needsWrite = true;
  if (!readOnly && needsWrite) {
    try {
      writeChapterMetrics(root, safeBook, rowsToWrite, true);
    } catch (error) {
      if (isAbort(error)) throw error;
      logEvent("cache", { file: libraryDbPath(root), book: safeBook, level: "warn", detail: "逐章六维测量缓存写入失败（后续每次都会重算）" });
    }
  }
  return perChapter;
}

function resolveBookCacheKeyAndBook(keyName) {
  const safeKey = sanitizeSegment(keyName, "book");
  const cacheBook = safeKey.endsWith("__base") && safeKey.length > 6 ? safeKey.slice(0, -6) : safeKey;
  return { safeKey, cacheBook, cacheKey: "book_full:" + safeKey };
}

export async function bookAnalysisCached(root, keyName, text, featState, opts = {}) {
  const { safeKey, cacheBook, cacheKey } = resolveBookCacheKeyAndBook(keyName);
  const readOnly = opts?.readOnly === true;
  const caliber = METRIC_CALIBER;
  const dir = join(novelDataDir(root), "analysis");
  const file = join(dir, safeKey + "-full.json");
  const fingerprint = createHash("sha1").update(text).digest("hex").slice(0, 16);
  let cached = null;
  let hitFromSqlite = false;
  try {
    const row = readAnalysisCache(root, cacheKey, {
      kind: "book_full", fingerprint, caliber, readOnly: true
    });
    if (row && row.payload && row.payload.analysis) {
      cached = row.payload;
      hitFromSqlite = true;
    }
  } catch (error) {
    if (isAbort(error)) throw error;
    cached = null;
  }
  if (!cached) {
    try {
      const legacy = JSON.parse(await readFile(file, "utf8"));
      if (
        legacy && legacy.th === fingerprint && legacy.analysis
        && legacy.ver === CACHE_VERSION && legacy.caliber === caliber
      ) cached = legacy;
    } catch { /* 无缓存或损坏 */ }
  }

  if (cached && cached.th === fingerprint && cached.analysis) {
    const detection = cached.detection ? { ...cached.detection } : {};
    let recomputed = false;
    if (featState && featureEnabled(featState, "genreTheme")) {
      if (!detection.genre) {
        try { detection.genre = detectGenre(text); recomputed = true; }
        catch { logEvent("silent_skip", { file, detail: "流派识别失败（缓存补算路径，该维度缺省）" }); }
      }
      if (!detection.theme) {
        try { detection.theme = detectTheme(text); recomputed = true; }
        catch { logEvent("silent_skip", { file, detail: "题材识别失败（缓存补算路径，该维度缺省）" }); }
      }
    } else {
      detection.genre = undefined;
      detection.theme = undefined;
    }
    if (!readOnly && (recomputed || !hitFromSqlite)) {
      try {
        writeAnalysisCache(root, {
          cache_key: cacheKey,
          kind: "book_full",
          book: cacheBook,
          fingerprint,
          caliber,
          payload: { th: fingerprint, analysis: cached.analysis, detection, ver: CACHE_VERSION, caliber }
        });
      } catch {
        logEvent("cache", { file: libraryDbPath(root), level: "warn", detail: "全书分析缓存写回失败（流派/题材补算结果没落盘，下次仍要重算）" });
      }
    }
    return { analysis: cached.analysis, detection, file, root, cacheKey, book: cacheBook, th: fingerprint, caliber, readOnly };
  }

  const analysis = analyzeText(text, {});
  const detection = detectCulture(text);
  if (featState && featureEnabled(featState, "genreTheme")) {
    detection.genre = detectGenre(text);
    detection.theme = detectTheme(text);
  }
  if (!readOnly) {
    try {
      writeAnalysisCache(root, {
        cache_key: cacheKey,
        kind: "book_full",
        book: cacheBook,
        fingerprint,
        caliber,
        payload: { th: fingerprint, analysis, detection, ver: CACHE_VERSION, caliber }
      });
    } catch {
      logEvent("cache", { file: libraryDbPath(root), level: "warn", detail: "全书分析缓存写入失败（后续每次都会重算全书分析）" });
    }
  }
  return { analysis, detection, file, root, cacheKey, book: cacheBook, th: fingerprint, caliber, readOnly };
}
