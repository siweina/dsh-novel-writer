/**
 * test/regressions/v840-perf-vibe-test.mjs —— v9.0 分析与共享文本帧性能回归套件
 *
 * v9 已物理退役 lib/vibe.js 与情绪/氛围扫描；本套件改为守护瘦身后的
 * lib/analysis.js（客观句式/节奏/密度）与 lib/core/text-frame.js（共享规范化文本帧）。
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { analyzeText, METRIC_CALIBER } from "../../lib/analysis.js";
import { buildQuoteMask, buildTextFrame, getPlainQuoteMask, lineAtOffset, splitRawSentences } from "../../lib/core/text-frame.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function syntheticNovel(chars) {
  const paragraph =
    "夜色渐深，细雨敲打着旧木窗，他站在廊下望着远处的灯火，心里有些不安却又隐约觉得欣慰。" +
    "「你真的打算明天出发吗？」她轻声问了一句，手里还握着那只温热的茶杯。" +
    "他没有立刻回答，只是抬头看了一眼云层后的月光，忽然感到一阵莫名的悲伤与忐忑，仿佛一帆风顺的日子早已结束。" +
    "片刻后他又笑了起来，呼吸微微发烫，低声说这件事还有蛛丝马迹值得继续调查。\n\n";
  return paragraph.repeat(Math.ceil(chars / paragraph.length)).slice(0, chars);
}

test("1.1 analyzeText returns the frozen v9 objective-structure contract", () => {
  const result = analyzeText(syntheticNovel(12_000));
  assert.equal(result.totalChars, 12_000);
  assert.ok(result.totalSentences > 100);
  assert.ok(result.totalBlocks > 20);
  assert.equal(Object.keys(result.ratios).length, 9);
  assert.equal(result.caliber, METRIC_CALIBER);
  assert.equal(typeof result.fingerprint, "string");
  assert.ok(result.fingerprint.includes("len:"));
  assert.ok(Number.isFinite(result.avgSentenceLen));
  assert.ok(Number.isFinite(result.sentenceLenStats.median));
  assert.ok(Number.isFinite(result.dialogueRatio));
  assert.ok(result.density && typeof result.density === "object");
});

test("1.2 analyzeText honors maxSentences and ignores Markdown headings as body text", () => {
  const text = "# 强情绪标题\n\n他推开门。\n\n她抬起头。\n\n他走进雨里。";
  const full = analyzeText(text);
  const limited = analyzeText(text, { maxSentences: 1 });
  assert.equal(full.totalSentences, 3);
  assert.equal(limited.totalSentences, 1);
  assert.equal(full.totalChars, text.length);
  assert.equal(full.ratios.dialogue, 0);
});

test("2.1 text frame normalizes line endings, excludes structural Markdown, and preserves offsets", () => {
  const raw = "# 标题\r\n第一段。  \r\n---\r\n第二段。\r\n";
  const frame = buildTextFrame(raw);
  assert.equal(frame.normalized, "# 标题\n第一段。\n---\n第二段。\n");
  assert.deepEqual(frame.bodyLines.map((line) => line.text), ["第一段。", "第二段。", ""]);
  assert.equal(frame.plainText, "第一段。\n第二段。\n");
  assert.deepEqual([...frame.sentences], ["第一段。", "第二段。"]);
  assert.deepEqual(splitRawSentences(frame.plainText), ["第一段。", "第二段。"]);
  assert.equal(frame.paragraphs.length, 2);
  assert.equal(frame.paragraphs[0].startLine, 2);
  assert.equal(frame.paragraphs[0].endLine, 2);
  assert.equal(frame.paragraphs[1].startLine, 4);
  assert.equal(frame.paragraphs[1].endLine, 4);
  assert.equal(lineAtOffset(frame, frame.lineOffsets[1]), 2);
  assert.equal(lineAtOffset(frame, frame.lineOffsets[3]), 4);
  assert.equal(buildTextFrame(frame), frame, "已有 frame 必须幂等复用");
});

test("2.2 quote mask is lazy, line-scoped for ASCII quotes, and safe on large input", () => {
  const closed = buildQuoteMask("他说：“秘密。”\n旁白继续。");
  assert.equal(closed.maskedText.includes("秘密"), false, "成对中文引号内内容必须被掩码");
  assert.ok(closed.maskedText.includes("旁白继续"), "引号外的旁白不能被掩码");

  const ascii = buildQuoteMask('他说："未闭合\n旁白继续。');
  assert.equal(ascii.maskedText.includes("未闭合"), false, "行首对白后的未闭合 ASCII 引号必须掩码到行尾");
  assert.ok(ascii.maskedText.includes("旁白继续"), "ASCII 引号不得跨行泄漏");

  const frame = buildTextFrame("第一段。\n\n第二段。");
  const maskA = frame.quoteMask;
  const maskB = frame.quoteMask;
  assert.equal(maskA, maskB, "quoteMask 必须惰性缓存");
  assert.equal(getPlainQuoteMask(frame), maskA);

  const huge = "“" + "夜雨落在石阶上。".repeat(12_000);
  const startedAt = performance.now();
  const hugeMask = buildQuoteMask(huge);
  const elapsedMs = performance.now() - startedAt;
  assert.equal(hugeMask.maskedText.length, huge.length);
  assert.ok(elapsedMs < 500, `large quote mask took ${elapsedMs.toFixed(1)}ms (must be <500ms)`);
});

test("3.1 performance ceiling: 60,000-char synthetic novel analyzeText + buildTextFrame finishes under 3000ms", () => {
  const novel60k = syntheticNovel(60_000);
  assert.equal(novel60k.length, 60_000);

  const startedAt = performance.now();
  const analysis = analyzeText(novel60k);
  const frame = buildTextFrame(novel60k);
  const plainMask = getPlainQuoteMask(frame);
  const elapsedMs = performance.now() - startedAt;

  assert.equal(analysis.totalChars, 60_000);
  assert.ok(analysis.totalSentences > 500, `expected >500 sentences, got ${analysis.totalSentences}`);
  assert.equal(Object.keys(analysis.ratios).length, 9);
  assert.equal(analysis.caliber, METRIC_CALIBER);

  assert.equal(frame.normalized.length, novel60k.length);
  assert.ok(frame.sentences.length > 500);
  assert.ok(frame.paragraphs.length > 100);
  assert.equal(plainMask.maskedText.length, frame.plainText.length);
  assert.ok(lineAtOffset(frame, frame.lineOffsets[Math.floor(frame.lineOffsets.length / 2)]) > 0);

  assert.ok(
    elapsedMs < 3000,
    `60,000-char analyzeText + buildTextFrame exceeded 3000ms ceiling: ${elapsedMs.toFixed(1)}ms`
  );
});

test("4.1 vibe.js is physically retired and test layout remains intact", () => {
  assert.equal(existsSync(join(REPO_ROOT, "lib", "vibe.js")), false, "v9 已物理退役 lib/vibe.js");
  const testDir = join(REPO_ROOT, "test");
  for (const subdir of ["engines", "tools", "storage", "regressions"]) {
    const abs = join(testDir, subdir);
    assert.equal(existsSync(abs), true, `expected directory test/${subdir} to exist`);
    assert.equal(statSync(abs).isDirectory(), true, `expected test/${subdir} to be a directory`);
    const suites = readdirSync(abs).filter((name) => name.endsWith("-test.mjs"));
    assert.ok(suites.length > 0, `expected test/${subdir} to contain at least one *-test.mjs suite`);
  }

  for (const pinned of ["style-rule-test.mjs", "client-test.mjs"]) {
    const abs = join(testDir, pinned);
    assert.equal(existsSync(abs), true, `expected pinned top-level suite test/${pinned} to remain at test/`);
    assert.equal(statSync(abs).isFile(), true, `expected test/${pinned} to be a file`);
  }

  const selfPath = join(testDir, "regressions", "v840-perf-vibe-test.mjs");
  assert.equal(existsSync(selfPath), true, "expected v840-perf-vibe-test.mjs inside test/regressions/");
});
