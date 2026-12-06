/**
 * test/regressions/v840-perf-vibe-test.mjs —— dsh-novel-writer v8.4.0 性能与氛围回归测试套件（第 51 套）
 *
 * 覆盖四组核心契约与性能守卫：
 *   1. lib/analysis.js 单趟前缀 Trie 情感与效价扫描等价性（最长匹配区间消费、非重叠自重复推进、
 *      否定与 Set 副词查表/同形词守卫、DUTIR 27k dutirMaxLenByChar 零子数组兜底、valenceSeries \n 内容索引与 valenceStats 有限性）
 *   2. lib/vibe.js 单趟 WEB_NOVEL_SIGNALS Trie（含多轴共享词、重叠词、★ 剥离、>200k 三段 NGRAM_LIMIT 采样）
 *      与情感词密度按千字归一化（≤2500 连续兼容旧口径、100k 长文稀疏不饱和、100k 密集按 10次/千字饱和）
 *   3. 60,000 字合成中文小说全链路 analyzeText + computeVibe 性能上限守卫（< 3000ms）
 *   4. test/ 分层目录组织与顶层钉定套件位置守卫
 */

import assert from "node:assert/strict";
import { existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { analyzeText, valenceSeries, valenceStats } from "../../lib/analysis.js";
import { computeVibe } from "../../lib/vibe.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function scoreOf(list, emotion) {
  return list.find((item) => item.emotion === emotion)?.count ?? 0;
}

function topWordCount(topWords, word) {
  return topWords.find((item) => item.word === word)?.count ?? 0;
}

function makeMinimalDetect() {
  return {
    evidence: { western: [], modern: [] },
    scores: { western: 0, modern: 0 },
    theme: { dominant: "", themes: [] },
    genre: { dominant: "" }
  };
}

function makeNeutralEmotion(scores = []) {
  return {
    dominant: "neutral",
    cleanDominant: "neutral",
    caveat: "",
    scores,
    quantification: {
      implicit: { negative: 0, positive: 0, ambiguousRatio: 0, totalHits: 0, negHits: 0, posHits: 0 },
      semanticImplicit: { distribution: {} },
      stats: { delta: 0, variance: 0 }
    }
  };
}

function axisOf(vibe, key) {
  const axis = vibe.axes.find((item) => item.key === key);
  assert.ok(axis, `missing vibe axis: ${key}`);
  return axis;
}

function signalOf(axis, label) {
  return axis.signals.find((sig) => sig.label === label);
}

// ============================================================================
// 1. Single-pass Trie emotion & valence parity (lib/analysis.js)
// ============================================================================

test("1.1 analysis Trie longest-match interval consumption avoids nested double-counting (悲痛 ⊂ 悲痛欲绝)", () => {
  const combined = analyzeText("他悲痛欲绝，悲痛得说不出话。");
  assert.equal(scoreOf(combined.emotion.scores, "sorrow"), 2);
  assert.equal(scoreOf(combined.emotion.cleanScores, "sorrow"), 2);
  assert.equal(combined.emotion.dominant, "sorrow");
  assert.equal(combined.emotion.cleanDominant, "sorrow");
  assert.equal(topWordCount(combined.emotion.topWords, "悲痛欲绝"), 1);
  assert.equal(topWordCount(combined.emotion.topWords, "悲痛"), 1);
  assert.equal(
    combined.emotion.topWords.reduce((sum, item) => sum + item.count, 0),
    2,
    "topWords total must equal consumed occurrences (2), not nested raw count (3)"
  );

  const valCombined = valenceSeries("他悲痛欲绝，悲痛得说不出话。");
  assert.equal(valCombined.negWords, 2);
  assert.equal(valCombined.posWords, 0);
  assert.deepEqual(valCombined.series, [-0.9]);

  const single = analyzeText("他悲痛欲绝。");
  assert.equal(scoreOf(single.emotion.scores, "sorrow"), 1);
  assert.equal(scoreOf(single.emotion.cleanScores, "sorrow"), 1);
  assert.equal(topWordCount(single.emotion.topWords, "悲痛欲绝"), 1);
  assert.equal(topWordCount(single.emotion.topWords, "悲痛"), 0);
  assert.equal(valenceSeries("他悲痛欲绝。").negWords, 1);
});

test("1.2 analysis Trie non-overlapping self-repeat advance matches indexOf semantics", () => {
  const res = analyzeText("哈哈哈！哈哈哈哈！");
  assert.equal(scoreOf(res.emotion.scores, "joy"), 3);
  assert.equal(scoreOf(res.emotion.cleanScores, "joy"), 0, "哈哈 is a weak emotion word");
  assert.equal(topWordCount(res.emotion.topWords, "哈哈"), 3);

  const val = valenceSeries("哈哈哈！哈哈哈哈！");
  assert.equal(val.posWords, 3);
  assert.equal(val.negWords, 0);
  assert.deepEqual(val.series, [0.3]);

  // 5 consecutive chars in one sentence: indexOf advances 0->2->4 (2 hits, not 4 overlapping hits)
  const fiveRun = analyzeText("哈哈哈哈哈。");
  assert.equal(scoreOf(fiveRun.emotion.scores, "joy"), 2);
  assert.equal(valenceSeries("哈哈哈哈哈。").posWords, 2);
});

test("1.3 negation, adverb weighting, homograph guard, and Set-based adverb exclusion", () => {
  const negated = analyzeText("不要害怕。");
  assert.equal(scoreOf(negated.emotion.scores, "fear"), 0);
  assert.equal(scoreOf(negated.emotion.cleanScores, "fear"), 0);
  assert.equal(negated.emotion.dominant, "neutral");
  assert.deepEqual(negated.emotion.topWords, []);
  assert.equal(valenceSeries("不要害怕。").negWords, 0);

  const strongWeakWord = analyzeText("非常开心。");
  assert.equal(scoreOf(strongWeakWord.emotion.scores, "joy"), 1.5);
  assert.equal(scoreOf(strongWeakWord.emotion.cleanScores, "joy"), 0);
  assert.equal(topWordCount(strongWeakWord.emotion.topWords, "开心"), 1);

  const strongStrongWord = analyzeText("非常幸福。");
  assert.equal(scoreOf(strongStrongWord.emotion.scores, "joy"), 1.5);
  assert.equal(scoreOf(strongStrongWord.emotion.cleanScores, "joy"), 1.5);

  const mildWeakWord = analyzeText("有点难过。");
  assert.equal(scoreOf(mildWeakWord.emotion.scores, "sorrow"), 0.6);
  assert.equal(scoreOf(mildWeakWord.emotion.cleanScores, "sorrow"), 0);
  assert.equal(topWordCount(mildWeakWord.emotion.topWords, "难过"), 1);

  const mildStrongWord = analyzeText("有点悲伤。");
  assert.equal(scoreOf(mildStrongWord.emotion.scores, "sorrow"), 0.6);
  assert.equal(scoreOf(mildStrongWord.emotion.cleanScores, "sorrow"), 0.6);

  // Homograph "太" in "老太太" must NOT trigger strong adverb 1.5
  const homograph = analyzeText("老太太高兴。");
  assert.equal(scoreOf(homograph.emotion.scores, "joy"), 1);
  const realStrongTai = analyzeText("太高兴。");
  assert.equal(scoreOf(realStrongTai.emotion.scores, "joy"), 1.5);

  // Standalone intensity adverbs must be excluded by STRONG_ADVERBS_SET / MILD_ADVERBS_SET in DUTIR fallback
  const adverbsOnly = analyzeText("非常。极其。特别。十分。格外。无比。简直。相当。超级。万分。极为。异常。有点。有些。稍微。些许。不太。稍稍。");
  for (const item of adverbsOnly.emotion.scores) {
    assert.equal(item.count, 0, `adverb-only text must not trigger ${item.emotion}`);
  }
  assert.deepEqual(adverbsOnly.emotion.topWords, []);
});

test("1.4 DUTIR 27k fallback (dutirMaxLenByChar + zero-subarray) counts 4-char & >=5-char idioms in raw only", () => {
  const res = analyzeText("一帆风顺，一帆风顺，久旱逢甘雨。");
  assert.equal(scoreOf(res.emotion.scores, "joy"), 3);
  assert.equal(scoreOf(res.emotion.cleanScores, "joy"), 0, "DUTIR fallback hits must stay excluded from cleanScores");
  assert.equal(res.emotion.dominant, "joy");
  assert.equal(res.emotion.cleanDominant, "neutral");

  const idiom4 = res.emotion.topWords.find((w) => w.word === "一帆风顺");
  const idiom5 = res.emotion.topWords.find((w) => w.word === "久旱逢甘雨");
  assert.deepEqual(idiom4, { word: "一帆风顺", count: 2, emotion: "joy" });
  assert.deepEqual(idiom5, { word: "久旱逢甘雨", count: 1, emotion: "joy" });

  // Negation also suppresses DUTIR fallback hits
  const negatedDutir = analyzeText("并非一帆风顺。没有久旱逢甘雨。");
  assert.equal(scoreOf(negatedDutir.emotion.scores, "joy"), 0);
  assert.deepEqual(negatedDutir.emotion.topWords, []);

  // Occupied primary Trie bytes stop DUTIR scan cleanly without losing adjacent DUTIR idiom
  const adjacent = analyzeText("幸福一帆风顺。");
  assert.equal(scoreOf(adjacent.emotion.scores, "joy"), 2);
  assert.equal(scoreOf(adjacent.emotion.cleanScores, "joy"), 1);
  assert.equal(topWordCount(adjacent.emotion.topWords, "幸福"), 1);
  assert.equal(topWordCount(adjacent.emotion.topWords, "一帆风顺"), 1);
});

test("1.5 valenceSeries ignores \\n in content window indexing and valenceStats yields consistent finite metrics", () => {
  // Three 100-char content windows: positive -> mild positive -> negative
  const w0 = "他感到非常欣喜，心中充满幸福与快乐。".padEnd(100, "木");
  const w1 = "她微笑着点头，心里既踏实又带着些许不安。".padEnd(100, "木");
  const w2 = "他顿时悲痛欲绝，感到恐惧、绝望与愤怒。".padEnd(100, "木");

  const plain = w0 + w1 + w2;
  const wrapped = [
    w0.slice(0, 45),
    w0.slice(45),
    w1.slice(0, 38),
    w1.slice(38),
    w2.slice(0, 52),
    w2.slice(52)
  ].join("\n\n");

  const seriesPlain = valenceSeries(plain, 100);
  const seriesWrapped = valenceSeries(wrapped, 100);
  assert.deepEqual(seriesWrapped, seriesPlain);
  assert.equal(seriesPlain.seriesFull.length, 3);
  assert.equal(seriesPlain.series.length, 3);
  assert.deepEqual(seriesPlain.hasHit, [true, true, true]);
  assert.ok(seriesPlain.posWords > 0 && seriesPlain.negWords > 0);

  // "\n" still acts as a token boundary so split words never match across a line break
  assert.equal(valenceSeries("高\n兴").posWords, 0);
  assert.equal(valenceSeries("高兴").posWords, 1);

  const statsPlain = valenceStats(plain);
  const statsWrapped = valenceStats(wrapped);
  assert.deepEqual(statsWrapped, statsPlain);
  assert.equal(statsPlain.deltaBasis, "seriesFull");
  assert.equal(statsPlain.windows, 3);
  assert.equal(statsPlain.hitWindows, 3);
  assert.equal(statsPlain.adjPairs, 2);

  for (const key of [
    "windows",
    "hitWindows",
    "adjPairs",
    "variance",
    "adjVariance",
    "delta",
    "deltaRobust",
    "conflict",
    "posRatio",
    "negRatio",
    "meanValence"
  ]) {
    assert.equal(Number.isFinite(statsPlain[key]), true, `valenceStats.${key} must be finite`);
  }
  assert.ok(statsPlain.variance > 0);
  assert.ok(statsPlain.adjVariance > 0);
  assert.ok(statsPlain.delta < 0, "positive -> negative arc must have negative delta");
  assert.ok(statsPlain.deltaRobust < 0, "positive -> negative arc must have negative deltaRobust");
  assert.ok(Math.abs(statsPlain.posRatio + statsPlain.negRatio - 1) <= 0.002);

  // Neutral text without valence hits returns clean zeroed finite stats
  const neutralStats = valenceStats("他推开门走进房间，把杯子放在桌上。");
  assert.equal(neutralStats.hitWindows, 0);
  assert.equal(neutralStats.adjPairs, 0);
  assert.equal(neutralStats.variance, 0);
  assert.equal(neutralStats.adjVariance, 0);
  assert.equal(neutralStats.delta, 0);
  assert.equal(neutralStats.meanValence, 0);
});

// ============================================================================
// 2. Single-pass WEB_NOVEL_SIGNALS Trie & Emotion Density Length Normalization (lib/vibe.js)
// ============================================================================

test("2.1 vibe emotion density normalization: <=2500 continuity, 100k non-saturation, and 100k dense saturation", () => {
  const detect = makeMinimalDetect();
  const short500 = "木".repeat(500);
  const short2500 = "木".repeat(2500);
  const long100k = "木".repeat(100_000);

  const count25 = makeNeutralEmotion([
    { emotion: "fear", count: 25 },
    { emotion: "joy", count: 25 },
    { emotion: "sorrow", count: 25 },
    { emotion: "anger", count: 25 }
  ]);
  const count10 = makeNeutralEmotion([
    { emotion: "fear", count: 10 },
    { emotion: "joy", count: 10 },
    { emotion: "sorrow", count: 10 },
    { emotion: "anger", count: 10 }
  ]);
  const count1000 = makeNeutralEmotion([
    { emotion: "fear", count: 1000 },
    { emotion: "joy", count: 1000 },
    { emotion: "sorrow", count: 1000 },
    { emotion: "anger", count: 1000 }
  ]);

  // Helper for exact weighted average on neutral minimal fixture:
  //   nightmare base = 0.75 / 10.0, wne pushes (fearDensity * 1.2) with w=0.8 -> total w=10.8
  //   fluff     base = 0.15 / 4.5,  wne pushes (joyDensity)        with w=0.8 -> total w=5.3
  const expectedNightmareScore = (fearDensity) =>
    Math.round(((0.75 + fearDensity * 1.2 * 0.8) / 10.8) * 1000) / 1000;
  const expectedFluffScore = (joyDensity) =>
    Math.round(((0.15 + joyDensity * 0.8) / 5.3) * 1000) / 1000;

  // (a) Short text (<= 2500 chars) with count=25 saturates at density=1.0 (continuous with legacy count*0.04)
  const vShort500 = computeVibe(detect, count25, short500);
  const vShort2500 = computeVibe(detect, count25, short2500);

  // nightmare (fearDensity*1.2 = 1.2) and fluff (joyDensity = 1.0) scores reflect exact density contribution
  // (their signals arrays have 4 preceding unconditional base entries before wne, so topSignals(4) caps display)
  assert.equal(axisOf(vShort500, "nightmare").score, expectedNightmareScore(1.0)); // 0.158
  assert.equal(axisOf(vShort2500, "nightmare").score, expectedNightmareScore(1.0));
  assert.equal(axisOf(vShort500, "fluff").score, expectedFluffScore(1.0)); // 0.179
  assert.equal(axisOf(vShort2500, "fluff").score, expectedFluffScore(1.0));

  // tearjerker (sorrowDensity) and blaze (angerDensity) expose "情感词密度" directly in signals (index 3)
  assert.deepEqual(signalOf(axisOf(vShort500, "tearjerker"), "情感词密度"), { s: 1, w: 0.8, label: "情感词密度" });
  assert.deepEqual(signalOf(axisOf(vShort2500, "tearjerker"), "情感词密度"), { s: 1, w: 0.8, label: "情感词密度" });
  assert.deepEqual(signalOf(axisOf(vShort500, "blaze"), "情感词密度"), { s: 1, w: 0.8, label: "情感词密度" });

  // Intermediate continuity at <=2500: count=10 => density = (10/2.5)*0.1 = 0.4 === 10*0.04
  const vShort500Mid = computeVibe(detect, count10, short500);
  const vShort2500Mid = computeVibe(detect, count10, short2500);
  assert.equal(axisOf(vShort500Mid, "nightmare").score, expectedNightmareScore(0.4));
  assert.equal(axisOf(vShort2500Mid, "nightmare").score, expectedNightmareScore(0.4));
  assert.equal(axisOf(vShort500Mid, "fluff").score, expectedFluffScore(0.4));
  assert.equal(signalOf(axisOf(vShort500Mid, "tearjerker"), "情感词密度")?.s, 0.4);
  assert.equal(signalOf(axisOf(vShort2500Mid, "blaze"), "情感词密度")?.s, 0.4);

  // (b) Long text (100,000 chars) with count=25 MUST NOT saturate:
  //     emoScaleK = 100 -> density = (25/100)*0.1 = 0.025
  //     nightmare wne score = 0.025*1.2 = 0.03, fluff/tearjerker/blaze rounded signal = Math.round(0.025*100)/100 = 0.03
  const vLongSparse = computeVibe(detect, count25, long100k);
  const expectedDensitySparse = (25 / 100) * 0.1; // 0.025
  assert.equal(Math.round(expectedDensitySparse * 1.2 * 100) / 100, 0.03);
  assert.equal(Math.round(expectedDensitySparse * 100) / 100, 0.03);

  assert.equal(axisOf(vLongSparse, "nightmare").score, expectedNightmareScore(expectedDensitySparse)); // 0.072
  assert.ok(axisOf(vLongSparse, "nightmare").score < axisOf(vShort500, "nightmare").score);
  assert.equal(axisOf(vLongSparse, "fluff").score, expectedFluffScore(expectedDensitySparse)); // 0.032
  assert.ok(axisOf(vLongSparse, "fluff").score < axisOf(vShort500, "fluff").score);
  assert.deepEqual(signalOf(axisOf(vLongSparse, "tearjerker"), "情感词密度"), { s: 0.03, w: 0.8, label: "情感词密度" });
  assert.deepEqual(signalOf(axisOf(vLongSparse, "blaze"), "情感词密度"), { s: 0.03, w: 0.8, label: "情感词密度" });

  // (c) Dense long text (100,000 chars, count=1000 => 10 hits / 1k chars) DOES saturate to density=1.0
  const vLongDense = computeVibe(detect, count1000, long100k);
  assert.equal(axisOf(vLongDense, "nightmare").score, expectedNightmareScore(1.0)); // 0.158
  assert.equal(axisOf(vLongDense, "fluff").score, expectedFluffScore(1.0)); // 0.179
  assert.deepEqual(signalOf(axisOf(vLongDense, "tearjerker"), "情感词密度"), { s: 1, w: 0.8, label: "情感词密度" });
  assert.deepEqual(signalOf(axisOf(vLongDense, "blaze"), "情感词密度"), { s: 1, w: 0.8, label: "情感词密度" });
});

test("2.2 WEB_NOVEL_SIGNALS single-pass Trie: short overlapping/multi-axis/★-stripped & >200k 3-segment NGRAM_LIMIT", () => {
  const detect = makeMinimalDetect();
  const emptyEmo = makeNeutralEmotion([]);

  // Short text:
  // - sensual: 耳畔, 温存, 呼吸 => 3 hits (s = Math.round(3*0.025*100)/100 = 0.08)
  // - mystery: 蛛丝马迹(★), 身份反转(★), 震惊(★) => 3 hits (s = Math.round(3*0.025*100)/100 = 0.08)
  const vShort = computeVibe(detect, emptyEmo, "耳畔温存呼吸。蛛丝马迹与身份反转让人震惊。");
  assert.deepEqual(signalOf(axisOf(vShort, "sensual"), "网文词群×3"), { s: 0.08, w: 1.2, label: "网文词群×3" });
  assert.deepEqual(signalOf(axisOf(vShort, "mystery"), "网文词群×3"), { s: 0.08, w: 0.9, label: "网文词群×3" });

  // Multi-axis shared token ("悔婚" in tearjerker & absurd) + overlapping prefix ("下跪地" => 下跪 + 跪地 in absurd)
  const vSharedOverlap = computeVibe(detect, emptyEmo, "悔婚之后再次悔婚，当场下跪地。");
  assert.deepEqual(signalOf(axisOf(vSharedOverlap, "tearjerker"), "网文词群×2"), { s: 0.05, w: 1.0, label: "网文词群×2" });
  assert.deepEqual(signalOf(axisOf(vSharedOverlap, "absurd"), "网文词群×4"), { s: 0.1, w: 1.1, label: "网文词群×4" });

  // Saturation cap at 0.3 when hits >= 12
  const vCap = computeVibe(detect, emptyEmo, "耳畔温存".repeat(7)); // 14 hits
  assert.deepEqual(signalOf(axisOf(vCap, "sensual"), "网文词群×14"), { s: 0.3, w: 1.2, label: "网文词群×14" });

  // > 200,000-char text triggers 3-segment NGRAM_LIMIT sampling:
  //   NGRAM_LIMIT = 200000, third = 66666, len = 300000, seg = 100000
  //   Scanned slices: head [0, 66666), mid [100000, 166666), tail [233334, 300000)
  //   Dropped gaps:   gap1 [66666, 100000), gap2 [166666, 233334)
  const chars = new Array(300_000).fill("木");
  const place = (offset, word) => {
    for (let i = 0; i < word.length; i += 1) chars[offset + i] = word[i];
  };
  // Head (counted): sensual×2, mystery×1
  place(1_000, "耳畔温存");
  place(2_000, "蛛丝马迹");
  // Gap 1 (dropped decoys)
  place(80_000, "耳畔温存呼吸发烫");
  place(81_000, "蛛丝马迹身份反转");
  // Middle (counted): sensual×3, mystery×2
  place(110_000, "呼吸发烫柔软");
  place(112_000, "身份反转谜团");
  // Gap 2 (dropped decoys)
  place(200_000, "耳畔温存呼吸发烫");
  place(201_000, "蛛丝马迹身份反转");
  // Tail (counted): sensual×1, mystery×1
  place(290_000, "肌肤");
  place(292_000, "震惊");

  const long300k = chars.join("");
  assert.equal(long300k.length, 300_000);
  const vLong = computeVibe(detect, emptyEmo, long300k);
  assert.deepEqual(signalOf(axisOf(vLong, "sensual"), "网文词群×6"), { s: 0.15, w: 1.2, label: "网文词群×6" });
  assert.deepEqual(signalOf(axisOf(vLong, "mystery"), "网文词群×4"), { s: 0.1, w: 0.9, label: "网文词群×4" });
});

// ============================================================================
// 3. Performance ceiling guard (60,000-char synthetic novel)
// ============================================================================

test("3.1 performance ceiling: 60,000-char synthetic novel analyzeText + computeVibe finishes under 3000ms", () => {
  const paragraph =
    "夜色渐深，细雨敲打着旧木窗，他站在廊下望着远处的灯火，心里有些不安却又隐约觉得欣慰。" +
    "「你真的打算明天出发吗？」她轻声问了一句，手里还握着那只温热的茶杯。" +
    "他没有立刻回答，只是抬头看了一眼云层后的月光，忽然感到一阵莫名的悲伤与忐忑，仿佛一帆风顺的日子早已结束。" +
    "片刻后他又笑了起来，呼吸微微发烫，低声说这件事还有不少蛛丝马迹值得继续调查。\n\n";
  const novel60k = paragraph.repeat(Math.ceil(60_000 / paragraph.length)).slice(0, 60_000);
  assert.equal(novel60k.length, 60_000);

  const detect = makeMinimalDetect();
  const startedAt = performance.now();
  const analysis = analyzeText(novel60k);
  const vibe = computeVibe(detect, analysis.emotion, novel60k);
  const elapsedMs = performance.now() - startedAt;

  assert.equal(analysis.totalChars, 60_000);
  assert.ok(analysis.totalSentences > 500, `expected >500 sentences, got ${analysis.totalSentences}`);
  assert.equal(analysis.categories.length, 9);
  assert.equal(analysis.emotion.scores.length, 5);
  assert.equal(analysis.emotion.cleanScores.length, 5);
  assert.equal(Number.isFinite(analysis.emotion.quantification.stats.meanValence), true);

  assert.equal(vibe.axes.length, 12);
  assert.equal(vibe.top.length, 3);
  assert.equal(Number.isFinite(vibe.confidence), true);
  assert.ok(vibe.confidence >= 0 && vibe.confidence <= 1);
  for (const axis of vibe.axes) {
    assert.equal(Number.isFinite(axis.score), true, `axis ${axis.key} score must be finite`);
    assert.ok(axis.score >= 0 && axis.score <= 1, `axis ${axis.key} score out of [0,1]: ${axis.score}`);
  }

  assert.ok(
    elapsedMs < 3000,
    `60,000-char analyzeText + computeVibe exceeded 3000ms ceiling: ${elapsedMs.toFixed(1)}ms`
  );
});

// ============================================================================
// 4. Test directory organization guard
// ============================================================================

test("4.1 test/ layered directory structure and pinned top-level suites remain intact", () => {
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
