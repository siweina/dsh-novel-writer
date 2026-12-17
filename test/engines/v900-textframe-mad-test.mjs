import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  TERMINATORS,
  isTextFrame,
  buildTextFrame,
  buildQuoteMask,
  splitTextSentences,
  lineAtOffset
} from "../../lib/core/text-frame.js";
import {
  MIN_ROBUST_CHAPTERS,
  MAD_SCALE,
  ROBUST_Z_OUT,
  ROBUST_REL_FLOOR,
  DIM_FLOORS,
  METRIC_ORDER,
  measureStyleMetrics,
  measureDialogueRatio,
  classifyChapterScene,
  computeBaselineFromPerChapter,
  judgeAgainstBaseline
} from "../../lib/style-metrics.js";
import { METRIC_CALIBER } from "../../lib/lexicons/collocation-guards.js";
import { diagnoseChapterSymptoms, scanCadenceMonotony } from "../../lib/chapter-diagnose.js";
import { measureExplicitness } from "../../lib/explicit.js";
import { buildTolerance } from "../../lib/core/baseline.js";

const GOLDEN_SAMPLES = [
  {
    id: "01_crlf_heading_quotes",
    text: "# 第一章 试探\r\n\r\n雨落在青石板上。\r\n“你确定要进去？”他压低声音，“门后可没人等你。”   \r\n“确定。”她把钥匙插进锁孔，轻轻一拧。\r\n……\r\n门开了！！！\r\n",
    sentenceCount: 7,
    metrics: { complexity: 1.29, modifierDensity: 0, abstractDensity: 0, actionDensity: 130.43, hedgeDensity: 0, gapIndex: 43.48 }
  },
  {
    id: "02_nested_and_unclosed_quotes",
    text: "他想起老人临终前的话：“记住，有人问起‘那把尺子’就说丢了。”\n他没答话，只是低头看了看掌心的裂口。\n“其实从头到尾——\n窗外忽然刮起一阵硬风，把蜡烛吹灭了。",
    sentenceCount: 4,
    metrics: { complexity: 2, modifierDensity: 25.32, abstractDensity: 0, actionDensity: 75.95, hedgeDensity: 0, gapIndex: 37.97 }
  },
  {
    id: "03_ascii_quotes_dialogue",
    text: "他推门进来，甩掉雨衣上的水珠。\n\"这么晚了还没睡？\"他问。\n\"睡不着。\"她把茶杯推过去，\"账本少了两页。\"\n两人沉默了片刻，只听见屋檐滴水。",
    sentenceCount: 6,
    metrics: { complexity: 1.5, modifierDensity: 14.29, abstractDensity: 0, actionDensity: 128.57, hedgeDensity: 0, gapIndex: 0 }
  },
  {
    id: "04_rapid_action_short",
    text: "刀光一闪。他侧身避开。铁靴踩碎瓦片。左肩擦过一道血线。他反手扣住对方手腕，借力一拧，短刃当啷落地。对方顺势后滚，翻出矮墙，没入黑巷。",
    sentenceCount: 6,
    metrics: { complexity: 1.67, modifierDensity: 0, abstractDensity: 0, actionDensity: 151.52, hedgeDensity: 0, gapIndex: 0 }
  },
  {
    id: "05_bare_dialogue_and_cadence",
    text: "“你去吗？”\n“不去。”\n“为什么？”\n“太晚了。”\n“明天呢？”\n“再说吧。”\n“那算了。”\n他站起身。他推开门。他走出屋子。他关上院门。他走进夜色。",
    sentenceCount: 12,
    metrics: { complexity: 1, modifierDensity: 0, abstractDensity: 0, actionDensity: 78.95, hedgeDensity: 0, gapIndex: 0 }
  },
  {
    id: "06_slop_and_ending_preach",
    text: "她攥紧指节，瞳孔骤缩，心中五味杂陈。空气仿佛凝固了一瞬，一种难以言喻的压迫感席卷而来。\n也许，这正是命运对每个人的考验，成长从来不是一蹴而就的事。",
    sentenceCount: 3,
    metrics: { complexity: 2.67, modifierDensity: 41.1, abstractDensity: 27.4, actionDensity: 109.59, hedgeDensity: 27.4, gapIndex: 0 }
  },
  {
    id: "07_restrained_zero_excl",
    text: "二月末的河岸还结着薄冰。书记官把账册摊在桌上，用铅笔在第二十四行画了一道横杠。\n“人齐了。”他说。\n“还少一个名字。”账房先生翻到末页，指腹按住空白处，“活人二十二，碗却有二十四只。”\n风从门缝钻进来，油灯晃了晃，没有灭。",
    sentenceCount: 7,
    metrics: { complexity: 1.86, modifierDensity: 9.01, abstractDensity: 9.01, actionDensity: 99.1, hedgeDensity: 0, gapIndex: 0 }
  },
  {
    id: "08_explicit_soft_stop",
    text: "两人对视片刻，灯光暗了下来。接下来的事情不可描述，此处省略三百字。不知过了多久，天边已经泛白，事后谁也没有再提起那一夜。",
    sentenceCount: 3,
    metrics: { complexity: 2.33, modifierDensity: 16.67, abstractDensity: 0, actionDensity: 66.67, hedgeDensity: 0, gapIndex: 0 }
  }
];

const mkMetrics = (value) => ({
  complexity: value,
  modifierDensity: value,
  abstractDensity: value,
  actionDensity: value,
  hedgeDensity: value,
  gapIndex: value
});
const chaptersOf = (values) => values.map((value) => ({ metrics: mkMetrics(value) }));
const metricVerdict = (result, key) => result.verdicts.find((verdict) => verdict.metric === key);

test("TextFrame is frozen, idempotent, normalized, and line-addressable", () => {
  const raw = "# 标题  \r\n\r\n“你好”  \r\n---\r\n末行\t\r\n";
  const frame = buildTextFrame(raw);
  assert.equal(isTextFrame(frame), true);
  assert.equal(isTextFrame(raw), false);
  assert.equal(isTextFrame({ raw }), false);
  assert.equal(buildTextFrame(frame), frame);
  assert.equal(frame.raw, raw);
  assert.equal(frame.normalized, "# 标题\n\n“你好”\n---\n末行\n");
  assert.deepEqual(frame.lines, ["# 标题", "", "“你好”", "---", "末行", ""]);
  assert.deepEqual([...frame.lineOffsets], [0, 5, 6, 11, 15, 18]);
  assert.deepEqual(frame.bodyLines.map((line) => line.lineNo), [2, 3, 5, 6]);
  assert.equal(frame.plainText, "\n“你好”\n末行\n");
  assert.equal(frame.paragraphs.length, 2);
  assert.deepEqual(
    frame.paragraphs.map(({ text, startLine, endLine, startOffset, endOffset }) => ({
      text, startLine, endLine, startOffset, endOffset
    })),
    [
      { text: "“你好”", startLine: 3, endLine: 3, startOffset: 6, endOffset: 10 },
      { text: "末行", startLine: 5, endLine: 5, startOffset: 15, endOffset: 17 }
    ]
  );
  assert.equal(lineAtOffset(frame, 0), 1);
  assert.equal(lineAtOffset(frame, 5), 2);
  assert.equal(lineAtOffset(frame, 6), 3);
  assert.equal(lineAtOffset(frame, 15), 5);
  assert.equal(lineAtOffset(frame, frame.normalized.length), 6);
  assert.equal(lineAtOffset(frame, -10), 1);
  for (const value of [frame, frame.lines, frame.bodyLines, frame.paragraphs, frame.sentences, frame.bodyLines[0], frame.paragraphs[0]]) {
    assert.equal(Object.isFrozen(value), true);
  }
});

test("splitTextSentences keeps v8.4 punctuation, quote, whitespace, and ellipsis rules", () => {
  assert.equal(TERMINATORS, "。！？!?…");
  assert.deepEqual(splitTextSentences("甲。\r\n“乙！”  \r\n"), ["甲。", "“乙！"]);
  assert.deepEqual(splitTextSentences("！！！？？"), []);
  assert.deepEqual(splitTextSentences("……"), ["……"]);
  assert.deepEqual(splitTextSentences("甲...乙。"), ["甲...乙。"]);
});

test("buildQuoteMask handles nested Chinese quotes, line-scoped ASCII, and paragraph ends", () => {
  const paired = buildQuoteMask("甲“乙”丙");
  assert.equal(paired.maskedText, "甲   丙");
  assert.deepEqual([...paired.inQuote], [0, 1, 1, 1, 0]);

  const ascii = buildQuoteMask("\"甲\n乙\"");
  assert.equal(ascii.maskedText, "  \n乙\"");
  assert.deepEqual([...ascii.inQuote], [1, 1, 0, 0, 0]);

  const unclosed = buildQuoteMask("甲“乙\n\n丙");
  assert.equal(unclosed.maskedText, "甲  \n\n丙");
  assert.deepEqual([...unclosed.inQuote], [0, 1, 1, 1, 0, 0]);
});

test("all 8 golden samples keep v8.4 sentence counts and six-dimensional metrics", () => {
  for (const sample of GOLDEN_SAMPLES) {
    const frame = buildTextFrame(sample.text);
    assert.equal(frame.sentences.length, sample.sentenceCount, sample.id + " frame sentences");
    assert.equal(splitTextSentences(frame.plainText).length, sample.sentenceCount, sample.id + " split sentences");
    const measured = measureStyleMetrics(sample.text);
    assert.equal(measured.detail.sentenceCount, sample.sentenceCount, sample.id + " style sentences");
    assert.deepEqual(measured.metrics, sample.metrics, sample.id + " metrics");
    assert.deepEqual(measureStyleMetrics(frame), measured, sample.id + " TextFrame metrics");
  }
});

test("measureStyleMetrics scans plainText so structural separators do not affect metrics", () => {
  const withSeparator = measureStyleMetrics("甲。\n---\n乙。");
  const withoutSeparator = measureStyleMetrics("甲。\n乙。");
  assert.deepEqual(withSeparator, withoutSeparator);
});

test("v9.0 constants and caliber are frozen and exact", () => {
  assert.equal(METRIC_CALIBER, "v9.0.0");
  assert.equal(MIN_ROBUST_CHAPTERS, 5);
  assert.equal(MAD_SCALE, 1.4826);
  assert.equal(ROBUST_Z_OUT, 2.5);
  assert.equal(ROBUST_REL_FLOOR, 0.10);
  assert.deepEqual(DIM_FLOORS, {
    complexity: 0.25,
    modifierDensity: 2.0,
    abstractDensity: 1.5,
    actionDensity: 6.0,
    hedgeDensity: 1.2,
    gapIndex: 2.0
  });
  assert.equal(Object.isFrozen(DIM_FLOORS), true);
});

test("Median + MAD resists six normal chapters plus one extreme outlier", () => {
  const baseline = computeBaselineFromPerChapter(chaptersOf([9, 10, 11, 10, 9, 10, 10000]));
  for (const key of METRIC_ORDER) {
    const dim = baseline[key];
    assert.equal(dim.medianRaw, 10, key + " median");
    assert.equal(dim.madRaw, 1, key + " MAD");
    assert.equal(dim.sigmaMad, 1.4826, key + " sigmaMAD");
    assert.equal(dim.scaleUsedRaw, Math.max(1.4826, DIM_FLOORS[key], 10 * ROBUST_REL_FLOOR), key + " scale");
    assert.equal(dim.basisMode, "robust", key + " mode");
    assert.equal(dim.robust, true, key + " robust flag");
    assert.equal(dim.sampleCount, 7, key + " sample count");
  }
  const normal = metricVerdict(judgeAgainstBaseline(mkMetrics(10), baseline), "complexity");
  const outlier = metricVerdict(judgeAgainstBaseline(mkMetrics(10000), baseline), "complexity");
  assert.equal(normal.status, "ok");
  assert.equal(normal.robustZ, 0);
  assert.equal(outlier.status, "out");
  assert.ok(Number.isFinite(outlier.robustZ));
});

test("high-value MAD clusters keep the 10% relative floor", () => {
  const clustered = computeBaselineFromPerChapter(chaptersOf([48, 49, 48, 49, 48, 49]));
  const dim = clustered.modifierDensity;
  assert.equal(dim.medianRaw, 48.5);
  assert.equal(dim.madRaw, 0.5);
  assert.equal(dim.sigmaMad, 0.7413);
  assert.equal(dim.basisMode, "robust");
  assert.ok(Math.abs(dim.scaleUsedRaw - 4.85) < 1e-12);

  const constant = computeBaselineFromPerChapter(chaptersOf([100, 100, 100, 100, 100, 100]));
  const floor = constant.modifierDensity;
  assert.equal(floor.basisMode, "robust-floor");
  assert.equal(floor.scaleUsedRaw, 10);
});

test("n=3 identical samples use small-sample-fallback without NaN or division by zero", () => {
  const baseline = computeBaselineFromPerChapter(chaptersOf([2, 2, 2]));
  const dim = baseline.complexity;
  assert.equal(dim.medianRaw, 2);
  assert.equal(dim.madRaw, 0);
  assert.equal(dim.sigmaMad, 0);
  assert.equal(dim.scaleUsedRaw, 0.3125);
  assert.equal(dim.basisMode, "small-sample-fallback");
  assert.equal(dim.robust, false);
  for (const value of Object.values(dim)) {
    if (typeof value === "number") assert.equal(Number.isFinite(value), true);
  }
  const judged = judgeAgainstBaseline(mkMetrics(2), baseline);
  const verdict = metricVerdict(judged, "complexity");
  assert.equal(verdict.status, "ok");
  assert.equal(verdict.robustZ, 0);
  assert.equal(judged.baselineMode, "small-sample-fallback");
  assert.match(judged.sampleNote, /不足 5 章/);
  assert.match(judged.sampleNote, /保守回退/);
});

test("n=6 constant zero uses robust-floor and detects a sudden extreme value", () => {
  const baseline = computeBaselineFromPerChapter(chaptersOf([0, 0, 0, 0, 0, 0]));
  const dim = baseline.hedgeDensity;
  assert.equal(dim.basisMode, "robust-floor");
  assert.equal(dim.scaleUsedRaw, DIM_FLOORS.hedgeDensity);
  assert.equal(dim.sigmaMad, 0);
  assert.equal(dim.sigmaClamped, true);
  assert.equal(dim.robust, false);

  const edge = metricVerdict(judgeAgainstBaseline({ hedgeDensity: 3.0 }, baseline), "hedgeDensity");
  const extreme = metricVerdict(judgeAgainstBaseline({ hedgeDensity: 3.0001 }, baseline), "hedgeDensity");
  assert.equal(edge.robustZ, 2.5);
  assert.equal(edge.status, "warn");
  assert.equal(extreme.status, "out");
  assert.ok(Number.isFinite(extreme.robustZ));
});

test("robustZ thresholds use the raw value while output is rounded to two decimals", () => {
  const baseline = Object.fromEntries(METRIC_ORDER.map((key) => [key, { mu: 0, sigma: 1 }]));
  const rounded = metricVerdict(judgeAgainstBaseline({ complexity: 1.234567 }, baseline), "complexity");
  assert.equal(rounded.robustZ, 1.23);
  assert.equal(rounded.status, "ok");

  const warnBoundary = metricVerdict(judgeAgainstBaseline({ complexity: 1.254 }, baseline), "complexity");
  assert.equal(warnBoundary.robustZ, 1.25);
  assert.equal(warnBoundary.status, "warn");

  const warnBelowOut = metricVerdict(judgeAgainstBaseline({ complexity: 2.499 }, baseline), "complexity");
  assert.equal(warnBelowOut.robustZ, 2.5);
  assert.equal(warnBelowOut.status, "warn");

  const outBoundary = metricVerdict(judgeAgainstBaseline({ complexity: 2.501 }, baseline), "complexity");
  assert.equal(outBoundary.robustZ, 2.5);
  assert.equal(outBoundary.status, "out");
});

test("empty baseline has the full shape and produces no verdicts", () => {
  const baseline = computeBaselineFromPerChapter([]);
  for (const key of METRIC_ORDER) {
    const dim = baseline[key];
    assert.equal(dim.basisMode, "empty");
    assert.equal(dim.sampleCount, 0);
    assert.equal(dim.medianRaw, 0);
    assert.equal(dim.scaleUsedRaw, 0);
    assert.equal(dim.recTol, 15);
  }
  const judged = judgeAgainstBaseline(mkMetrics(100), baseline);
  assert.deepEqual(judged.verdicts, []);
  assert.equal(judged.baselineMode, "empty");
  assert.ok(judged.skippedDims.every((item) => item.reason === "no-baseline"));
});

test("custom percentage tolerance overrides status but keeps robustZ", () => {
  const baseline = computeBaselineFromPerChapter(chaptersOf([8, 9, 10, 11, 12, 10]));
  const value = baseline.complexity.medianRaw + baseline.complexity.scaleUsedRaw * 1.5;
  const automatic = buildTolerance(baseline, 6);
  const defaultVerdict = metricVerdict(judgeAgainstBaseline({ complexity: value }, baseline, automatic), "complexity");
  assert.equal(defaultVerdict.status, "warn");
  assert.equal(defaultVerdict.basis, "robust-z");

  const strict = metricVerdict(
    judgeAgainstBaseline({ complexity: value }, baseline, { complexity: { low: -5, high: 5 } }),
    "complexity"
  );
  assert.equal(strict.status, "out");
  assert.equal(strict.basis, "percentage");
  assert.ok(Math.abs(strict.robustZ - 1.5) < 1e-12);

  const wide = metricVerdict(
    judgeAgainstBaseline({ complexity: value }, baseline, { complexity: { low: -50, high: 50 } }),
    "complexity"
  );
  assert.equal(wide.status, "ok");
  assert.ok(Math.abs(wide.robustZ - 1.5) < 1e-12);
});

test("legacy mu/sigma baselines fall back to finite robustZ judgments", () => {
  const baseline = Object.fromEntries(METRIC_ORDER.map((key) => [key, { mu: 10, sigma: 1 }]));
  const judged = judgeAgainstBaseline({ complexity: 13 }, baseline);
  const verdict = metricVerdict(judged, "complexity");
  assert.equal(verdict.robustZ, 3);
  assert.equal(verdict.status, "out");
  assert.equal(verdict.basisMode, "legacy");
  assert.equal(judged.baselineMode, "legacy");
});

test("chapter-diagnose, cadence, explicitness, dialogue ratio, and scene classification accept TextFrame", () => {
  const dialogueSample = GOLDEN_SAMPLES[2];
  const dialogueFrame = buildTextFrame(dialogueSample.text);
  assert.equal(measureDialogueRatio(dialogueFrame), measureDialogueRatio(dialogueSample.text));
  assert.deepEqual(classifyChapterScene(dialogueFrame), classifyChapterScene(dialogueSample.text));

  const bareDialogue = GOLDEN_SAMPLES[4].text;
  assert.ok(diagnoseChapterSymptoms(bareDialogue).length > 0);
  assert.deepEqual(diagnoseChapterSymptoms(buildTextFrame(bareDialogue)), diagnoseChapterSymptoms(bareDialogue));

  const cadence = [
    "他缓缓走过长街，抬头看了看远处的灯火。",
    "他缓缓走过长街，抬头看了看远处的灯火。",
    "他缓缓走过长街，抬头看了看远处的灯火。"
  ].join("\n");
  assert.ok(scanCadenceMonotony(cadence).total > 0);
  assert.deepEqual(scanCadenceMonotony(buildTextFrame(cadence)), scanCadenceMonotony(cadence));

  const explicit = "接下来的事情不可描述，此处省略三百字。不知过了多久，天边已经泛白。";
  assert.ok(measureExplicitness(explicit).softening.total > 0);
  assert.deepEqual(measureExplicitness(buildTextFrame(explicit)), measureExplicitness(explicit));
});

test("baseline consumer stays below the 650-line architecture limit", () => {
  const source = readFileSync(new URL("../../lib/core/baseline.js", import.meta.url), "utf8");
  assert.ok(source.split(/\r?\n/).length < 650);
});
