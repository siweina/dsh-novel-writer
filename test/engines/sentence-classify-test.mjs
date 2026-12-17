/**
 * 句子分类 / 引语状态 / 软化正则的客观回归。
 * v9.0.0 已移除情感词表与否定/副词加权，本文件只保留仍公开的句式、引号与密度契约。
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  analyzeText, classifySentence, densityOf, splitSentences
} from "../../lib/analysis.js";
import { measureExplicitness } from "../../lib/explicit.js";

// ── #11 多句引语拆句后丢失 quoted 标记 ────────────────────────────────────────
test("#11 多句引语切开后的每一句都必须是 quoted 对话/祈使，不能掉成陈述", () => {
  const source = "“你先走吧。我留下来断后。”";
  const parts = splitSentences(source);
  assert.deepEqual(parts, ["“你先走吧。", "我留下来断后。”"], "切句文本不应被改写（行号/偏移归因依赖原文子串）");
  for (const part of parts) {
    assert.ok(source.includes(part), "切出来的句子必须是原文子串：" + part);
    const classified = classifySentence(part);
    assert.equal(classified.quoted, true, "单边引号句必须带 quoted 标记：" + part + " → " + JSON.stringify(classified));
    assert.ok(["dialogue", "imperative"].includes(classified.type), "不能判成陈述/其它：" + part + " → " + classified.type);
  }
});

test("#11 三句以上的引语中段也不掉回陈述（跨句引号状态）", () => {
  const result = analyzeText("“我告诉你。今天必须走。不然来不及了。”");
  const dialogue = Math.round(result.ratios.dialogue * result.totalSentences);
  assert.equal(dialogue, 3, "整段引语 3 句都应是对话：" + JSON.stringify(result.ratios));
  assert.equal(result.sequence, "DLG×3", "主路径序列必须保持对话：" + result.sequence);
});

test("#11 修复不改写句子文本：densityOf 的动作链示例仍是原文子串", () => {
  const chainText = "他推开门板，抓起桌上的长刀，跨过门槛走进雨里。"
    + "这是一句没有动作的说明文字，用来把后半段推远一点。".repeat(6)
    + "他握紧长枪，一把扯开帐帘，翻身跃上那匹枣红战马。";
  for (const ex of densityOf(chainText).actionChainExamples) {
    assert.ok(chainText.includes(ex), "示例不是原文子串（说明切句改写了文本）：" + ex);
  }
  // 含引号的正文同理：引号补全若真的改了字符串，这里会红
  const quoted = "“他推开门板，抓起桌上的长刀，跨过门槛走进雨里。”";
  for (const ex of densityOf(quoted).actionChainExamples) {
    assert.ok(quoted.includes(ex), "含引号的示例不是原文子串：" + ex);
  }
});

// ── #12 台词与心理描写判定颠倒 ───────────────────────────────────────────────
test("#12 引号前的引导语优先：说话→对话，心理→心理，引语内心理词不得翻案", () => {
  assert.equal(classifySentence("他吼道：“我觉得你在骗人！”").type, "dialogue");
  assert.equal(classifySentence("他心想：“危险就要来了。”").type, "psychology");
  assert.equal(classifySentence("他低声说：“走吧。”").type, "dialogue");
  assert.equal(classifySentence("他心里想：他会不会来？").type, "psychology", "无引号的心理句口径不变");
  assert.equal(classifySentence("他问我：“你去哪？”").type, "dialogue");
  // 外部引导语缺失时才允许引语内部心理词兜底（保留既有口径）
  assert.equal(classifySentence("“我觉得他在骗人。”").type, "psychology");
  // 台词句的 quoted 标记仍在
  assert.equal(classifySentence("他吼道：“我觉得你在骗人！”").quoted, true);
});

// ── #41 软化正则把缩进空行当省略号 ───────────────────────────────────────────
test("#41 纯空白行不再算“整段省略号”，真省略号符号仍命中", () => {
  assert.equal(measureExplicitness("第一段正文。\n  \n第二段正文。").softening.total, 0,
    "两个空格的空行不是省略号");
  assert.equal(measureExplicitness("第一段正文。\n\t\t\n第二段正文。").softening.total, 0);
  assert.equal(measureExplicitness("第一段正文。\r\n  \r\n第二段正文。").softening.total, 0, "CRLF 空行同理");
  assert.equal(measureExplicitness("……").softening.total, 1);
  assert.equal(measureExplicitness("...").softening.total, 1);
  assert.equal(measureExplicitness("。 。 。").softening.total, 1);
});

// ── #48 单句成段对白仍须逐句计入客观序列 ─────────────────────────────────────
test("#48 单句成段与同段对白都计 4 句对话，且不重复", () => {
  const fourLines = analyzeText("“一。”\n“二。”\n“三。”\n“四。”");
  assert.equal(fourLines.totalSentences, 4);
  assert.equal(fourLines.totalBlocks, 4);
  assert.equal(fourLines.sequence, "DLG×4");
  assert.equal(Math.round(fourLines.ratios.dialogue * fourLines.totalSentences), 4);

  const sameParagraph = analyzeText("“一。”“二。”“三。”“四。”");
  assert.equal(sameParagraph.totalSentences, 4);
  assert.equal(sameParagraph.totalBlocks, 1);
  assert.equal(sameParagraph.sequence, "DLG×4");

  const twoParagraphs = analyzeText("“一。”“二。”\n“三。”“四。”");
  assert.equal(twoParagraphs.totalSentences, 4);
  assert.equal(twoParagraphs.totalBlocks, 2);
  assert.equal(twoParagraphs.sequence, "DLG×4");
});

// ── #50 省略号分类只认 Unicode … ────────────────────────────────────────────
test("#50 省略留白同时认 … / ... / 。。。 / ——", () => {
  for (const text of ["他走了……", "他走了...", "他走了。。。", "他走了——"]) {
    assert.equal(classifySentence(text).type, "ellipsis", "应判省略留白：" + text);
  }
  assert.equal(classifySentence("他走了。").type, "statement", "单个句号不是省略号");
  assert.equal(classifySentence("他走了。。").type, "statement", "两个句号仍不够（至少 3 个）");
});
