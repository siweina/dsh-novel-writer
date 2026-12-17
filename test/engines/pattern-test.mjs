// 句式模式分析引擎测试（v9.0.0：只保留客观分类、分块、密度、指纹与截断）
import { analyzeText, classifySentence, fingerprintSimilarity, styleDiffs, splitBlocks } from "../../lib/analysis.js";

const SAMPLE = `雨下了一整夜。她站在窗前，心里想着明天的事。
“你真的要走吗？”他低声问。
难道这就是结局？她不禁这样想。
窗外风急，雨打芭蕉。
多安静啊！
快睡吧，明天还要上班。
……
`;

let ok = true;
const checks = [
  ["窗外风急，雨打芭蕉。", "environment"],
  ["她心里一紧，想起当年那场大火。", "psychology"],
  ["「小姐，先歇下吧。」", "dialogue"],
  ["难道这就是结局？", "rhetoric-question"],
  ["快睡吧，明天还要上班。", "imperative"],
  ["他拿起桌上的杯子，喝了一口水。", "statement"],
  ["你明天还会来吗？", "question"],
  ["多安静啊！", "exclamation"],
  ["……", "ellipsis"],
  ["别走。", "imperative"],
  ["请坐。", "imperative"],
  ["别走！", "imperative"],
  ["站住！", "imperative"],
  ["走吧。", "imperative"],
  ["太美了！", "exclamation"]
];
for (const [text, expect] of checks) {
  const got = classifySentence(text).type;
  if (got !== expect) { ok = false; console.log("✗", expect, "<=", text, "实际:", got); }
}
console.log("九类分类抽查:", ok ? "PASS" : "FAIL");

// 文末空行不得改变分块结果。
const blockA = splitBlocks("第一行。\n第二行。\n\n");
const blockB = splitBlocks("第一行。\n第二行。\n");
console.log("splitBlocks 文末空行:", JSON.stringify(blockA), "|", JSON.stringify(blockB), blockA.length === 2 && blockB.length === 2 ? "PASS" : "FAIL");
if (blockA.length !== 2 || blockB.length !== 2) ok = false;

// 客观密度：对话占比与动作密度必须有限，且空输入安全。
const densitySample = "“你来了。”他推开门，走到窗边。";
const densityRes = analyzeText(densitySample);
const densityOk = densityRes.dialogueRatio >= 0 && densityRes.dialogueRatio <= 1
  && Number.isFinite(densityRes.density.actionVerbsPer1000)
  && densityRes.density.actionVerbsPer1000 >= 0;
console.log("客观密度:", densityRes.dialogueRatio, densityRes.density.actionVerbsPer1000, densityOk ? "PASS" : "FAIL");
if (!densityOk) ok = false;

// maxSentences 前缀截断仍生效，但不再输出已退役的 guidance 字段。
const truncRes = analyzeText(Array(25).fill("雨下了一整夜。她站在窗前，心里想着明天的事。").join(""), { maxSentences: 5 });
const truncOk = truncRes.totalSentences === 5 && !("guidance" in truncRes);
console.log("maxSentences 截断:", truncRes.totalSentences, truncOk ? "PASS" : "FAIL");
if (!truncOk) ok = false;

// 相似度与偏差：返回值必须有限、自比为零偏差。
const r1 = analyzeText("她叹了口气，笑着说：\"没事。\" 她一点都不害怕，反而觉得很温暖。");
const r2 = analyzeText(SAMPLE);
const sim = fingerprintSimilarity(r1, r2);
const simOk = typeof sim === "number" && Number.isFinite(sim) && sim >= 0 && sim <= 1;
console.log("指纹相似度(不同文本):", sim, simOk ? "PASS" : "FAIL");
if (!simOk) ok = false;
const sdSelf = styleDiffs(r1, r1);
console.log("styleDiffs(自比):", sdSelf.length === 0 ? "PASS" : "FAIL");
if (sdSelf.length !== 0) ok = false;

// v9.0.0 客观分析不得再暴露情感/vibe/骨架字段。
const objective = analyzeText(SAMPLE);
const retiredOk = !("emotion" in objective) && !("vibe" in objective) && !("skeletons" in objective);
console.log("退役字段清除:", retiredOk ? "PASS" : "FAIL");
if (!retiredOk) ok = false;

console.log("\n" + (ok ? "ALL PATTERN TESTS PASSED" : "SOME TESTS FAILED"));
process.exit(ok ? 0 : 1);
