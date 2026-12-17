import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  TERMINATORS,
  analyzeText,
  splitBlocks,
  splitSentences,
  densityOf,
  actionChainCandidates,
  METRIC_CALIBER
} from "../../lib/analysis.js";
import { buildTextFrame, splitRawSentences, splitTextSentences } from "../../lib/core/text-frame.js";
import * as embedding from "../../lib/embedding.js";
import {
  auditChapterToneDrift,
  detectSemanticLoop,
  checkOutlineFulfillment,
  __clearVectorCache
} from "../../lib/vector-audit.js";
import * as analysisCache from "../../lib/core/analysis-cache.js";

const OBJECTIVE_KEYS = [
  "totalChars",
  "totalSentences",
  "totalBlocks",
  "avgSentenceLen",
  "sentenceLenStats",
  "ratios",
  "sequence",
  "dialogueRatio",
  "fingerprint",
  "density",
  "caliber"
];

const vecAt = (angle) => [Math.cos(angle), Math.sin(angle)];
const ref = (id, chapter, angle) => ({ id, chapter, text: "原著锚段" + id, vec: vecAt(angle) });

beforeEach(() => __clearVectorCache());

test("retired vibe module and DUTIR archive are physically absent", () => {
  assert.equal(existsSync(new URL("../../lib/vibe.js", import.meta.url)), false);
  assert.equal(existsSync(new URL("../../lib/lexicons/dutir_seven.json.gz", import.meta.url)), false);
});

test("analyzeText(TextFrame) exposes only objective structure and density fields", () => {
  const text = [
    "# 第一章 雨夜",
    "",
    "“你来了。”他道。",
    "她推开门，抓起桌上的长刀，走进雨里。",
    "夜色压低了屋檐下的灯。"
  ].join("\r\n");
  const frame = buildTextFrame(text);
  const result = analyzeText(frame);

  assert.deepEqual(Object.keys(result), OBJECTIVE_KEYS);
  assert.equal(TERMINATORS, "。！？!?…");
  assert.equal(METRIC_CALIBER, "v9.0.0");
  assert.equal(result.caliber, METRIC_CALIBER);
  assert.equal(result.totalBlocks, 3);
  assert.ok(result.totalSentences >= 3);
  assert.ok(result.avgSentenceLen > 0);
  assert.ok(result.sentenceLenStats.distribution.length > 0);
  assert.ok(result.ratios.dialogue > 0);
  assert.equal(result.dialogueRatio, result.ratios.dialogue);
  assert.equal(typeof result.sequence, "string");
  assert.equal(typeof result.fingerprint, "string");
  assert.deepEqual(analyzeText(frame), analyzeText(text));
  assert.deepEqual(splitSentences(frame), splitRawSentences(frame.plainText));
  assert.deepEqual(splitSentences(frame), ["“你来了。”", "他道。", "她推开门，抓起桌上的长刀，走进雨里。", "夜色压低了屋檐下的灯。"]);

  for (const retired of ["emotion", "emotions", "emotionComplexity", "valence", "implicitEmotion", "vibe", "skeletons", "transitions", "guidance"]) {
    assert.equal(retired in result, false, retired + " must not be exposed");
  }

  assert.deepEqual(splitBlocks(frame), ["“你来了。”他道。", "她推开门，抓起桌上的长刀，走进雨里。", "夜色压低了屋檐下的灯。"]);
  assert.ok(densityOf(text).actionVerbsPer1000 > 0);
  assert.ok(actionChainCandidates(text).some((item) => item.text.includes("长刀")));
});

test("embedding keeps full 512-dimensional API and no implicit-emotion exports", () => {
  assert.equal(embedding.EMBED_DIM, 512);
  assert.equal(typeof embedding.embedMany, "function");
  assert.equal("detectImplicitEmotions" in embedding, false);
  assert.equal("IMPLICIT_EMOTION_PROTOTYPES" in embedding, false);
  for (const name of [
    "status", "isAvailable", "embed", "embedMany", "cosine", "search", "saveIndex",
    "loadIndexMeta", "fingerprint", "buildIndexIncremental", "chunkText", "MODEL_NAME", "EMBED_DIM", "engine"
  ]) assert.equal(name in embedding, true, "missing embedding export " + name);
});

test("tone cloud accepts TextFrame and keeps a same-distribution chapter in band", async () => {
  const refs = [-0.12, -0.06, 0, 0.06, 0.12, 0.18].map((angle, i) => ref("r" + i, "原著", angle));
  const target = buildTextFrame("目标段甲。\n\n目标段乙。");
  const result = await auditChapterToneDrift(target, refs, { embedFn: async () => vecAt(0) });

  assert.equal(result.available, true);
  assert.equal(result.refCount, 6);
  assert.equal(result.targetChunkCount, 2);
  assert.equal(result.drifted, false);
  assert.ok(Number.isFinite(result.driftZ));
  assert.ok(result.medianSim > 0.99);
  assert.ok(result.targetSim > 0.99);
});

test("tone cloud flags an out-of-style chapter with driftZ below -2", async () => {
  const refs = Array.from({ length: 6 }, (_, i) => ref("r" + i, "原著", 0));
  const result = await auditChapterToneDrift("完全异风的章节正文。", refs, {
    embedFn: async () => vecAt(Math.PI / 2)
  });

  assert.equal(result.available, true);
  assert.equal(result.drifted, true);
  assert.ok(result.driftZ < -2);
  assert.ok(Math.abs(result.targetSim) < 1e-12);
});

test("identical reference vectors produce MAD=0 without division by zero", async () => {
  const refs = Array.from({ length: 5 }, (_, i) => ref("same" + i, "原著", 0));
  const result = await auditChapterToneDrift("同分布目标章节。", refs, {
    embedFn: async () => vecAt(0)
  });

  assert.equal(result.available, true);
  assert.equal(result.sigmaMad, 0);
  assert.equal(result.driftZ, 0);
  assert.equal(result.drifted, false);
  assert.ok(Number.isFinite(result.driftZ));
});

test("excludeChapter removes target chapter references before centroid estimation", async () => {
  const keep = Array.from({ length: 5 }, (_, i) => ref("keep" + i, "keep", 0));
  const drop = Array.from({ length: 5 }, (_, i) => ref("drop" + i, "drop", Math.PI / 2));
  const result = await auditChapterToneDrift("目标章节正文。", [...keep, ...drop], {
    excludeChapter: "drop",
    embedFn: async () => vecAt(0)
  });

  assert.equal(result.available, true);
  assert.equal(result.refCount, 5);
  assert.equal(result.medianSim, 1);
  assert.equal(result.targetSim, 1);
  assert.ok(result.closestAnchors.every((anchor) => anchor.chapter === "keep"));
});

test("tone cloud returns Top-3 closest anchors and Top-2 farthest target chunks", async () => {
  const refs = [0, 0.2, 0.4, 0.6, 0.8, 1.0].map((angle, i) => ref("r" + i, "原著", angle));
  const byText = new Map([
    ["甲段正文。", vecAt(0.1)],
    ["乙段正文。", vecAt(0.5)],
    ["丙段正文。", vecAt(0.9)]
  ]);
  const result = await auditChapterToneDrift("甲段正文。\n\n乙段正文。\n\n丙段正文。", refs, {
    embedFn: async (text) => byText.get(text)
  });

  assert.equal(result.available, true);
  assert.equal(result.targetChunkCount, 3);
  assert.equal(result.closestAnchors.length, 3);
  assert.deepEqual(result.closestAnchors.map((anchor) => anchor.id), ["r2", "r3", "r1"]);
  assert.ok(result.closestAnchors.every((anchor) =>
    Object.keys(anchor).join(",") === "id,chapter,score,excerpt"
  ));
  for (let i = 1; i < result.closestAnchors.length; i += 1) {
    assert.ok(result.closestAnchors[i - 1].score >= result.closestAnchors[i].score);
  }

  assert.equal(result.outlierChunks.length, 2);
  assert.deepEqual(new Set(result.outlierChunks.map((chunk) => chunk.id)), new Set(["target#0", "target#2"]));
  assert.ok(result.outlierChunks.every((chunk) =>
    Object.keys(chunk).join(",") === "id,score,excerpt"
  ));
  assert.ok(result.outlierChunks[0].score <= result.outlierChunks[1].score);
});

test("invalid and dimension-mismatched references are filtered", async () => {
  const refs = Array.from({ length: 5 }, (_, i) => ref("ok" + i, "原著", 0));
  refs.push(
    { id: "null", chapter: "原著", text: "空向量", vec: null },
    { id: "nan", chapter: "原著", text: "坏向量", vec: [NaN, 1] },
    { id: "dim", chapter: "原著", text: "异维", vec: [1, 0, 0] }
  );
  const result = await auditChapterToneDrift("目标章节正文。", refs, {
    embedFn: async () => vecAt(0)
  });

  assert.equal(result.available, true);
  assert.equal(result.refCount, 5);
  assert.ok(result.closestAnchors.every((anchor) => anchor.id.startsWith("ok")));
});

test("insufficient references degrade gracefully", async () => {
  const refs = Array.from({ length: 4 }, (_, i) => ref("r" + i, "原著", 0));
  const result = await auditChapterToneDrift("目标章节正文。", refs, {
    embedFn: async () => vecAt(0)
  });

  assert.deepEqual(result, {
    available: false,
    reason: "insufficient-reference",
    refCount: 4,
    closestAnchors: [],
    outlierChunks: []
  });
});

test("vector audit and objective cache public contracts remain available", () => {
  assert.equal(typeof detectSemanticLoop, "function");
  assert.equal(typeof checkOutlineFulfillment, "function");
  assert.equal(typeof __clearVectorCache, "function");
  assert.equal(typeof analysisCache.metricChaptersCached, "function");
  assert.equal(typeof analysisCache.bookAnalysisCached, "function");
  for (const retired of ["resolveAmbiguousCarriers", "enrichSemanticImplicit", "cropEmotion", "writeBookSemanticCache"]) {
    assert.equal(retired in analysisCache, false, retired + " must not be exported");
  }
});

test("analysis-cache and baseline stay below the 650-line architecture limit", () => {
  for (const path of ["../../lib/core/analysis-cache.js", "../../lib/core/baseline.js"]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.ok(source.split(/\r?\n/).length < 650, path + " must stay below 650 lines");
  }
});
