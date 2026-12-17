import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  analyzeText, classifySentence, compressSequence, densityOf,
  fingerprintSimilarity, splitBlocks, splitSentences, styleDiffs
} from "../../lib/analysis.js";
import { chunkText } from "../../lib/embedding.js";
import { scanSlop } from "../../lib/lexicons/slop.js";
import { checkOutlineFulfillment } from "../../lib/vector-audit.js";
import { diagnoseChapterSymptoms } from "../../lib/chapter-diagnose.js";

// 分块与空行归一：文末空行不得把全文并成一块。
const paragraph = "甲句一。\n甲句二。\n\n乙句一。\n乙句二。";
const extraBlank = "甲句一。\n甲句二。\n\n\n乙句一。\n乙句二。";
assert.deepEqual(splitBlocks(extraBlank), splitBlocks(paragraph));
assert.equal(splitBlocks(extraBlank).length, 2);
assert.deepEqual(splitBlocks("甲句一。\n甲句二。\n\n\n"), ["甲句一。", "甲句二。"]);

// 客观句式分类：祈使/陈述/感叹/引号引导语优先级。
for (const text of [
  "小心前面的陷阱！", "小心前面的陷阱。", "赶紧离开这个危险的地方！",
  "赶紧离开这个危险的地方。"
]) assert.equal(classifySentence(text).type, "imperative", text);
for (const [text, type] of [
  ["马上就到了。", "statement"],
  ["注意到他了。", "statement"],
  ["注意力非常集中！", "exclamation"],
  ["小心翼翼地走！", "exclamation"],
  ["大家小心翼翼地走！", "exclamation"],
  ["赶紧走了很远的地方。", "statement"],
  ["别人走了。", "statement"],
  ["快乐的日子。", "statement"]
]) assert.equal(classifySentence(text).type, type, text);
for (const text of [
  "他看见门上写着“危险”。", "他看见门上写着‘危险’。",
  "纸条上印着：“禁止入内”。"
]) assert.equal(classifySentence(text).type, "statement", text);
assert.equal(classifySentence("他说：“危险！”").type, "dialogue");
assert.equal(classifySentence("“你真的要走吗？”他低声问。 ").type, "dialogue");

// 语义分块：短章默认跳过，显式 chapter 时逐段成块。
const shortChapter = "他死了。\n\n她笑了。";
assert.deepEqual(chunkText(shortChapter), []);
assert.deepEqual(chunkText(shortChapter, { chapter: "第01章.md" }).map((entry) => entry.text), ["他死了。", "她笑了。"]);
assert.ok(chunkText(shortChapter, { chapter: "第01章.md" }).every((entry) => entry.chapter === "第01章.md"));
assert.equal(chunkText(shortChapter, { chapter: "全书" }).length, 2);

// v9.0.0 工具接线：客观画像不再依赖已退役的 vibe/semanticDiagnostics。
const testRoot = mkdtempSync(join(tmpdir(), "dsh-analysis-regression-"));
const priorState = process.env.DSH_NOVEL_WRITER_STATE;
try {
  process.env.DSH_NOVEL_WRITER_STATE = join(testRoot, "state.json");
  mkdirSync(join(testRoot, "novels", "回归"), { recursive: true });
  writeFileSync(join(testRoot, "novels", "回归", "第01章.md"), "她走到门前，看见门上写着‘危险’。\n\n他死了。", "utf8");
  const { apply } = await import("../../lib/index.js");
  const registry = [];
  const ctx = {
    tools: { register: (def) => { registry.push(def); return () => {}; } },
    systemPrompt: { section: () => () => {} },
    inject: (_names, cb) => cb({ webServer: { register: () => () => {} }, effect: (fn) => fn() })
  };
  apply(ctx, { root: testRoot, sentenceAnalysis: { enabled: true }, allowLanState: true });
  const defs = Object.fromEntries(registry.map((def) => [def.name, def]));
  const exec = { agent: { session: { header: { cwd: testRoot } } } };
  await defs.novel_system.execute({ action: "config", configAction: "set", features: { semanticEmbedding: false } }, exec);
  const report = await defs.novel_style.execute({ action: "profile", book: "回归", root: testRoot }, exec);
  assert.ok(report.baseline && typeof report.baseline === "object");
  assert.ok(report.rhythm && typeof report.rhythm === "object");
  assert.notEqual(report.fingerprint, undefined);
  assert.equal("semanticDiagnostics" in report, false);
  assert.equal("vibe" in report, false);
} finally {
  if (priorState === undefined) delete process.env.DSH_NOVEL_WRITER_STATE;
  else process.env.DSH_NOVEL_WRITER_STATE = priorState;
  rmSync(testRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
}

// Markdown 标题/分割线不得变成假句；分章节奏与主路径同口径。
const mdChapter = "# 第01章 夜雨\n\n雨下了一整夜。\n\n她走了。\n";
const mdAnalysis = analyzeText(mdChapter, { chapterTexts: [{ chapter: "第01章", text: mdChapter }] });
assert.equal(mdAnalysis.totalSentences, 2);
assert.equal(mdAnalysis.sequence, "S×2");
const hrChapter = "# 第01章\n\n雨下了一整夜。\n\n---\n\n她走了。\n";
const hrAnalysis = analyzeText(hrChapter, { chapterTexts: [{ chapter: "第01章", text: hrChapter }] });
assert.equal(hrAnalysis.totalSentences, 2);
assert.equal(hrAnalysis.sequence, "S×2");

// emoji 示例按码点截断，不得留下孤立代理项；动作链示例必须是原文子串。
const emojiText = "啊".repeat(41) + "\u{1F600}" + "结尾。";
const emojiSentences = splitSentences(emojiText);
assert.ok(emojiSentences.every((line) => emojiText.includes(line)));
assert.ok(emojiSentences.every((line) => !/[\uD800-\uDBFF]$/.test(line)));
assert.ok(emojiSentences.every((line) => !/^[\uDC00-\uDFFF]/.test(line)));
const emojiChain = analyzeText("\u{1F600}".repeat(3) + "他拿起杯子推开门走出去。").density.actionChainExamples;
assert.deepEqual(emojiChain, ["\u{1F600}\u{1F600}\u{1F600}他拿起杯子推开门走出去。"]);
assert.ok(emojiChain.every((line) => !/[\uD800-\uDBFF]$/.test(line)));

// 公开 API 入参防御一致（只保留 v9.0 仍存在的客观函数）。
assert.deepEqual(splitSentences(null), []);
assert.deepEqual(splitSentences(undefined), []);
assert.deepEqual(splitBlocks(null), []);
assert.equal(densityOf(null).actionVerbsPer1000, 0);
assert.equal(densityOf(undefined).actionChainRatio, 0);
assert.equal(fingerprintSimilarity(null, null), 0);
assert.deepEqual(styleDiffs(null, null), []);
assert.equal(compressSequence(null), "");
assert.equal("emotion" in analyzeText("他拿起杯子，喝了一口水。"), false);
assert.equal("vibe" in analyzeText("他拿起杯子，喝了一口水。"), false);

// scanSlop 与章末诊断的换行口径：LF/CRLF/CR 必须一致。
{
  const base = "他眼中闪过一丝慌乱。\n她走了。\n全场哗然，不知道的是，一切才刚刚开始。\n他停下。\n命运的齿轮转动。";
  const expectedHits = [["eye_cliche", 1], ["shock_crowd", 3], ["ending_preach", 5]];
  for (const [tag, nl] of [["LF", "\n"], ["CRLF", "\r\n"], ["CR", "\r"]]) {
    const r = scanSlop(base.replace(/\n/g, nl));
    assert.equal(r.lines, 5, tag + "：行数必须是 5");
    assert.deepEqual(r.hits.map((h) => [h.category, h.line]), expectedHits, tag + "：命中行号必须稳定");
    assert.equal(r.densityPer1000, 61.2, tag + "：密度按归一后的长度算");
  }
  const endingBase = "他推开门走出去。\n\n夜色渐深。\n\n她在门口停住。\n\n多年以后，她还是站在门口。\n";
  for (const [tag, nl] of [["LF", "\n"], ["CRLF", "\r\n"], ["CR", "\r"]]) {
    const symptoms = diagnoseChapterSymptoms(endingBase.replace(/\n/g, nl));
    assert.deepEqual(symptoms.map((x) => x.key), ["ending_preach"], tag + "：章末升华必须稳定检出");
  }
}

// checkOutlineFulfillment 的 opts.maxClauses 必须真正生效。
{
  const direction = "甲甲，乙乙，丙丙，丁丁，戊戊，己己，庚庚，辛辛";
  const text = "他没有说话，只是把灯芯挑亮了一点，屋里于是又亮了一些，墙上的影子也跟着晃动。".repeat(6);
  const embed = async () => [1, 0, 0, 0, 0, 0, 0, 0];
  const base = { embed, isAvailable: async () => true };
  assert.equal((await checkOutlineFulfillment(direction, text, base)).clauses, 6);
  assert.equal((await checkOutlineFulfillment(direction, text, { ...base, maxClauses: 2 })).clauses, 2);
  assert.equal((await checkOutlineFulfillment(direction, text, { ...base, maxClauses: 10 })).clauses, 8);
  assert.equal((await checkOutlineFulfillment(direction, text, { ...base, maxClauses: 0 })).clauses, 6);
  assert.equal((await checkOutlineFulfillment(direction, text, { ...base, maxClauses: 2.5 })).clauses, 6);
}

console.log("Analysis regression tests passed");
