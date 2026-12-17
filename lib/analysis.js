/**
 * v9.0.0 objective sentence-pattern and density analysis.
 * TextFrame is the single normalization/sentence-splitting source.
 */
import {
  TERMINATORS,
  buildTextFrame,
  splitRawSentences
} from "./core/text-frame.js";
import { METRIC_CALIBER, guardRanges, inRanges } from "./lexicons/collocation-guards.js";

export { TERMINATORS, METRIC_CALIBER };

export const CATEGORY_LABELS = Object.freeze({
  statement: "陈述",
  environment: "环境",
  psychology: "心理",
  dialogue: "对话",
  question: "疑问",
  "rhetoric-question": "反问",
  exclamation: "感叹",
  imperative: "祈使",
  ellipsis: "省略留白"
});

export const CATEGORY_ORDER = Object.freeze([
  "statement", "environment", "psychology", "dialogue", "question",
  "rhetoric-question", "exclamation", "imperative", "ellipsis"
]);

export const TYPE_CODE = Object.freeze({
  statement: "S", environment: "ENV", psychology: "PSY", dialogue: "DLG", question: "Q",
  "rhetoric-question": "RQ", exclamation: "EX", imperative: "IMP", ellipsis: "…"
});

const PSYCH_MARKERS = [
  /心想|心道|心说|心念|暗自|暗暗|默默|不禁|不由得|忍不住|忽然想到|突然想到|转念一想|寻思|思忖|琢磨|盘算|嘀咕|犯嘀咕|扪心自问|自言自语|心里默念|喃喃自语/,
  /觉得|感到|认为|以为|意识到|察觉|发觉|感觉|预感/,
  /希望|盼望|渴望|期待|担心|担忧|害怕|恐惧|畏惧/,
  /回忆|回想|记起|想起|记得|遗忘|怀念|思念/,
  /明白|懂得|醒悟|恍然大悟|茅塞顿开|怀疑|猜想|猜测|料想|预计|估计/,
  /打算|计划|决定|下定决心|下决心|幻想|憧憬|想象/,
  /[他她我你](想|认为|觉得|感到|以为)/,
  /心(里|中|底|头|口|尖|一沉|一紧|一颤|跳|怦怦)/,
  /在(心里|心中|心底|心头|脑海)/,
  /心里|内心|心底|心头/
];

const RHETORIC_MARKERS = [
  /难道|岂不|岂非|岂能|岂敢|岂止|何尝|何曾|何必|何须|何苦|何不|谈何|莫非|岂|不成/,
  /哪(能|敢|会|曾|配|有)/,
  /怎(么)?(能|敢|会|肯|可能|可以|知道)/,
  /谁知道|谁说的|谁(能|会)(想到|料到|知道)|谁曾(想|料)|谁料|谁肯/,
  /凭什么|干嘛|干吗|至于吗|不是吗|何至于/,
  /不是[^。！？]{0,10}吗/
];

const IMPERATIVE_HARD = ["不准", "不许", "禁止", "闭嘴", "住手", "住口", "站住", "停下", "小心", "当心", "注意", "赶紧", "立刻", "马上", "给我", "跟我", "起来", "坐下", "躺下", "放下", "松开", "放开", "请", "快", "别", "勿", "莫", "滚"];
const IMPERATIVE_VERBS = ["去", "来", "走"];
const ENV_MARKERS = /夜色|月光|晨光|暮色|夕阳|黄昏|清晨|深夜|夜空|天边|星光|灯火|细雨|微风|大雨|暴雨|风雪|薄雾|浓雾|云层|远山|山影|河面|湖水|街道|巷子|烛火|窗|雨声|风声|树影|落叶|残雪|霜|天色|晚风|夜风|晨曦|晚霞|晴空|雨滴|溪水|江水|海浪|沙漠|草原|森林|群山|雪地|庭院|檐下|廊下/;

const QUOTE_PAIRS = [["“", "”"], ["「", "」"], ["『", "』"], ["‘", "’"], ["\"", "\""], ["'", "'"]];
const QUOTE_CLOSE_FOR = Object.freeze({
  "“": "”", "‘": "’", "「": "」", "『": "』", "\"": "\"", "'": "'"
});
const QUOTE_CLOSE_CHARS = "”’」』\"'";

/** Text -> paragraph blocks, preserving the historical blank-line fallback. */
export function splitBlocks(textOrFrame) {
  const frame = buildTextFrame(textOrFrame);
  const lines = frame.bodyLines.map((line) => line.text);
  const firstContent = lines.findIndex((line) => line.trim() !== "");
  const lastContent = lines.findLastIndex((line) => line.trim() !== "");
  const hasBlank = lines.some((line, index) =>
    line.trim() === "" && index > firstContent && index < lastContent
  );
  const blocks = [];
  let current = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === "") {
      if (current.length > 0) {
        blocks.push(current.join("\n").trim());
        current = [];
      }
      continue;
    }
    if (!hasBlank) {
      blocks.push(trimmed);
      continue;
    }
    current.push(trimmed);
  }
  if (current.length > 0) blocks.push(current.join("\n").trim());
  return blocks.filter((block) => block.length > 0);
}

/** Sentence splitting preserving closing quotes for quote-state tracking and exact substring attribution. */
export function splitSentences(textOrFrame) {
  const frame = buildTextFrame(textOrFrame);
  return splitRawSentences(frame.plainText);
}

function isInnerApostrophe(src, idx) {
  return src[idx] === "'" && idx > 0 && idx + 1 < src.length
    && /[A-Za-z]/.test(src[idx - 1]) && /[A-Za-z]/.test(src[idx + 1]);
}

function extractQuoted(text) {
  const segments = [];
  let i = 0;
  while (i < text.length) {
    let matched = false;
    for (const [open, close] of QUOTE_PAIRS) {
      if (text[i] === open) {
        const end = text.indexOf(close, i + 1);
        if (end !== -1) {
          segments.push({ text: text.slice(i, end + 1), start: i });
          i = end + 1;
          matched = true;
          break;
        }
      }
    }
    if (!matched) i += 1;
  }
  return segments;
}

function isWrittenQuote(text, start) {
  const before = text.slice(0, start).trimEnd();
  return /(?:写着|刻着|印着|标着|贴着|写有|刻有|印有|标有|题为|名为|叫作|叫做)[：:]?$/.test(before);
}

function scanQuoteStack(text, initialStack = []) {
  const src = String(text ?? "");
  const stack = initialStack.map((item) => (
    item && typeof item === "object"
      ? { close: item.close ?? null, start: -1, written: Boolean(item.written) }
      : { close: typeof item === "string" ? item : null, start: -1, written: false }
  ));
  let strayClose = false;
  let emptied = false;
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (isInnerApostrophe(src, i)) continue;
    const expectedClose = QUOTE_CLOSE_FOR[ch];
    const isOpen = expectedClose !== void 0;
    const isClose = QUOTE_CLOSE_CHARS.includes(ch);
    if (isOpen && isClose) {
      let matchIdx = -1;
      for (let k = stack.length - 1; k >= 0; k -= 1) {
        if (stack[k].close === ch || stack[k].close === null) { matchIdx = k; break; }
      }
      if (matchIdx !== -1) {
        stack.length = matchIdx;
        if (stack.length === 0) emptied = true;
      } else {
        const parentWritten = stack.length > 0 && stack[stack.length - 1].written;
        stack.push({ close: expectedClose, start: i, written: parentWritten || isWrittenQuote(src, i) });
      }
    } else if (isOpen) {
      const parentWritten = stack.length > 0 && stack[stack.length - 1].written;
      stack.push({ close: expectedClose, start: i, written: parentWritten || isWrittenQuote(src, i) });
    } else if (isClose) {
      let matchIdx = -1;
      for (let k = stack.length - 1; k >= 0; k -= 1) {
        if (stack[k].close === ch || stack[k].close === null) { matchIdx = k; break; }
      }
      if (matchIdx !== -1) {
        stack.length = matchIdx;
        if (stack.length === 0) emptied = true;
      } else {
        strayClose = true;
      }
    }
  }
  return { stack, strayClose, emptied };
}

function scanQuoteState(text, state) {
  const initStack = Array.isArray(state?.stack)
    ? state.stack
    : (state?.inQuote ? [{ close: null, written: false }] : []);
  const { stack, emptied } = scanQuoteStack(text, initStack);
  const inQuote = stack.some((frame) => !frame.written);
  const kind = inQuote && state && state.inQuote && !emptied ? (state.kind || "") : "";
  return {
    inQuote,
    stack: stack.map((frame) => ({ close: frame.close, written: Boolean(frame.written) })),
    kind,
    emptied
  };
}

function hasUnbalancedQuote(text, context) {
  const initStack = Array.isArray(context?.stack)
    ? context.stack
    : (context?.inQuote ? [{ close: null, written: false }] : []);
  const { stack, strayClose } = scanQuoteStack(text, initStack);
  return strayClose || stack.some((frame) => !frame.written);
}

function brokenQuoteInner(text, quotedSegments, unclosedStart = -1) {
  if (unclosedStart >= 0 && (quotedSegments.length === 0 || unclosedStart < quotedSegments[0].start)) {
    return text.slice(unclosedStart + 1);
  }
  if (quotedSegments.length > 0) return quotedSegments.map((segment) => segment.text).join(" ");
  const openAt = text.search(/[“‘「『"']/);
  if (openAt !== -1) {
    if ((text[openAt] === "\"" || text[openAt] === "'") && text.slice(openAt + 1).trim() === "") {
      return text.slice(0, openAt);
    }
    return text.slice(openAt + 1);
  }
  const closeAt = text.search(/[”’」』"']/);
  if (closeAt !== -1) return text.slice(0, closeAt);
  return text;
}

const PSYCH_LEAD_RE = /(?:心想|心道|心说|心念|暗想|暗忖|暗道|暗叹|寻思|思忖|琢磨|盘算|回想|回忆|默念|想着|想道|想了?想|想|心里(?:想|说|道)?|心中(?:想|道)?|心头(?:想|道)?|脑海(?:里|中)?)[^。！？!?；;，,\n]{0,6}[：:,，]?$/;
const SPEECH_LEAD_RE = /(?:说|问|答|喊|吼|道|叫|嚷|嘟囔|低语|冷笑|开口|回答|念叨|告诉|骂道|笑道|喝道|叹道|喊道|问道|答道|应道|咆哮|冷哼|嗤笑|嘀咕|自语)[^。！？!?；;，,\n]{0,4}[：:,，]?$/;

function classifyQuoted(text, quotedSegments, context) {
  if (context && context.inQuote) {
    return context.kind === "psychology" ? "psychology" : "dialogue";
  }
  const scanned = scanQuoteStack(text);
  const firstUnclosed = scanned.stack.find((frame) => !frame.written && frame.start >= 0);
  const unclosedStart = firstUnclosed ? firstUnclosed.start : -1;
  const segStart = quotedSegments.length > 0 ? quotedSegments[0].start : -1;
  let firstQuoteStart = -1;
  if (unclosedStart >= 0 && segStart >= 0) firstQuoteStart = Math.min(unclosedStart, segStart);
  else if (segStart >= 0) firstQuoteStart = segStart;
  else if (unclosedStart >= 0) firstQuoteStart = unclosedStart;
  else firstQuoteStart = text.search(/[“‘「『"']/);
  const lead = firstQuoteStart >= 0 ? text.slice(0, firstQuoteStart) : "";
  if (PSYCH_LEAD_RE.test(lead)) return "psychology";
  if (SPEECH_LEAD_RE.test(lead)) return "dialogue";
  return hasPsychMarker(brokenQuoteInner(text, quotedSegments, unclosedStart)) ? "psychology" : "dialogue";
}

function hasPsychMarker(text) {
  return PSYCH_MARKERS.some((marker) => marker.test(text));
}

function endsWithQuestion(text) {
  return /[？?]$/.test(text) || /(吗|么|呢|嘛)$/.test(text);
}

function isRhetoric(text) {
  return endsWithQuestion(text) && RHETORIC_MARKERS.some((marker) => marker.test(text));
}

function isQuestion(text) {
  if (/[？?]$/.test(text)) return true;
  if (/(吗|嘛)$/.test(text)) return true;
  if (/呢$/.test(text)) {
    if (/(谁|什么|哪|怎么|多少|几|何处|为何|是不是|有没有|要不要|能不能|会不会)/.test(text)) return true;
    return text.length <= 4;
  }
  if (/么$/.test(text) && !/(什么|这么|那么|多么|要么)$/.test(text)) return true;
  return /(是不是|好不好|行不行|要不要|能不能|会不会|有没有|对不对|愿不愿意)/.test(text) && /(吧|吗)$/.test(text);
}

function isExclamation(text) {
  if (/[！!]$/.test(text)) return true;
  if (/太[^。！？，,；;、]{0,8}了[。！？…!?]*$/.test(text) && !/了(就|便|才|于是|然后|接着)/.test(text)) return true;
  if (/真(是)?[^。！？]{0,10}(啊|呀|！)/.test(text)) return true;
  if (/多么|何等|好不/.test(text)) return true;
  return /(啊|呀|哇|哎哟|唉|哦|呵|哈哈|嘿嘿|嘻嘻|天哪|天啊|天呐)[。！？…]*$/.test(text);
}

const SINGLE_HARD_FALSE_POSITIVES = new Set([
  "别人", "别处", "别的", "别样", "别墅", "别致", "别扭", "别具", "别名", "别号", "别离",
  "快乐", "快步", "快递", "快车", "快餐", "快照", "快感", "快艇", "快门", "快板", "快活", "快捷", "快讯", "快报",
  "请柬", "请帖", "滚烫", "滚动", "滚滚", "滚球", "滚轮", "莫大", "莫非", "莫不", "莫如", "莫过"
]);

function isImperative(text) {
  const caller = "^(?:你|您|我们|咱们|大家|喂)?";
  const cautiousAdjective = /^(?:你|您|我们|咱们|大家|喂)?小心翼翼/.test(text);
  const hardMulti = IMPERATIVE_HARD.filter((word) => word.length >= 2);
  const hardSingle = IMPERATIVE_HARD.filter((word) => word.length === 1);
  if (hardMulti.length > 0) {
    const multiRe = new RegExp(caller + "(" + hardMulti.slice().sort((a, b) => b.length - a.length).join("|") + ")(?![\u4e00-\u9fa5])");
    if (multiRe.test(text)) return true;
    const relaxWords = hardMulti
      .filter((word) => word !== "马上" && word !== "立刻")
      .sort((a, b) => b.length - a.length);
    const relaxRe = new RegExp(caller + "(" + relaxWords.join("|") + ")(?![到过着了力])[\u4e00-\u9fa5]{0,3}(?:[。！？!?…]|吧|$)");
    const relaxHit = relaxRe.exec(text);
    if (relaxHit && !cautiousAdjective) return true;
    const longRe = new RegExp(caller + "(" + relaxWords.join("|") + ")([\u4e00-\u9fa5，,、 ]{4,})[。！!]$");
    const longHit = longRe.exec(text);
    if (longHit && !/[到过着了力]/.test(longHit[2][0]) && !longHit[2].includes("了") && !cautiousAdjective) return true;
  }
  if (hardSingle.length > 0) {
    const singleRe = new RegExp(caller + "(" + hardSingle.join("|") + ")[\u4e00-\u9fa5]{0,2}(?:[。！？!?…]|吧|$)");
    const singleHit = singleRe.exec(text);
    if (singleHit) {
      const at = singleHit[0].indexOf(singleHit[1]);
      if (!SINGLE_HARD_FALSE_POSITIVES.has(text.slice(at, at + 2))) return true;
    }
  }
  const verbRe = new RegExp(caller + "(" + IMPERATIVE_VERBS.join("|") + ")(吧|[。！？!?…]|$)");
  if (verbRe.test(text)) return true;
  if (/太[^。！？]{0,12}了吧/.test(text)) return false;
  if (/(酒吧|网吧|吧台|吧嗒|吧唧|吧友)/.test(text)) return false;
  return /吧[，。！？!?…]*$/.test(text);
}

/** Single-sentence objective classification with optional cross-sentence quote state. */
export function classifySentence(raw, context) {
  const text = (raw === null || raw === undefined ? "" : String(raw)).trim();
  if (text === "") return { type: "statement", text, quoted: false };
  const quotedSegments = extractQuoted(text).filter((segment) => !isWrittenQuote(text, segment.start));
  if (quotedSegments.length > 0 || hasUnbalancedQuote(text, context) || (context && context.inQuote)) {
    return { type: classifyQuoted(text, quotedSegments, context), text, quoted: true };
  }
  if (hasPsychMarker(text)) return { type: "psychology", text, quoted: false };
  if (isRhetoric(text)) return { type: "rhetoric-question", text, quoted: false };
  if (isQuestion(text)) return { type: "question", text, quoted: false };
  if (isImperative(text)) return { type: "imperative", text, quoted: false };
  if (isExclamation(text)) return { type: "exclamation", text, quoted: false };
  if (ENV_MARKERS.test(text)) return { type: "environment", text, quoted: false };
  if (/(?:…+|\.{3,}|。{3,}|—{2,})$/.test(text)) return { type: "ellipsis", text, quoted: false };
  return { type: "statement", text, quoted: false };
}

/** 跑长编码压缩排列序列。 */
export function compressSequence(codes, maxRuns = 48) {
  const runs = [];
  for (const code of Array.isArray(codes) ? codes : []) {
    const last = runs[runs.length - 1];
    if (last !== void 0 && last.code === code) last.n += 1;
    else runs.push({ code, n: 1 });
  }
  const limit = Number.isInteger(maxRuns) && maxRuns > 0 ? maxRuns : 48;
  const parts = runs.slice(0, limit).map((run) => run.code + "×" + run.n);
  if (runs.length > limit) parts.push("…(共" + runs.length + "段)");
  return parts.join(" ");
}

function round(value, digits = 4) {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  const out = Math.round(value * factor) / factor;
  return out === 0 ? 0 : out;
}

function median(values) {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : round((sorted[mid - 1] + sorted[mid]) / 2, 2);
}

/**
 * Classify TextFrame sentences while retaining quote state from the source.
 * TextFrame deliberately strips a trailing closing quote; scanning the source
 * segment keeps multi-sentence dialogue and following narration consistent.
 */
function classifyFrameSentences(frame, limit = Infinity) {
  const out = [];
  const source = frame.plainText;
  let cursor = 0;
  let state = { inQuote: false, stack: [], kind: "" };
  for (const part of frame.sentences) {
    if (out.length >= limit) break;
    let start = source.indexOf(part, cursor);
    if (start < 0) start = cursor;
    let end = start + part.length;
    while (end < source.length && /[”’」』"']/.test(source[end])) end += 1;
    let leadClose = 0;
    while (leadClose < part.length && /[”’」』"']/.test(part[leadClose])) leadClose += 1;
    const context = leadClose > 0
      ? scanQuoteState(part.slice(0, leadClose), state)
      : state;
    const classified = classifySentence(part.slice(leadClose), context);
    const next = scanQuoteState(source.slice(start, end), state);
    if (next.inQuote && (!state.inQuote || next.emptied)) {
      next.kind = classified.type === "psychology" ? "psychology" : "dialogue";
    }
    state = next;
    cursor = Math.max(cursor, end);
    out.push({ text: part, type: classified.type, len: part.length });
  }
  return out;
}

function sentenceLengthStats(lengths) {
  const avg = lengths.length === 0 ? 0 : round(lengths.reduce((a, b) => a + b, 0) / lengths.length, 2);
  const short = lengths.filter((len) => len <= 10).length;
  const medium = lengths.filter((len) => len > 10 && len <= 24).length;
  const long = lengths.filter((len) => len > 24).length;
  return {
    avg,
    median: median(lengths),
    min: lengths.length === 0 ? 0 : Math.min(...lengths),
    max: lengths.length === 0 ? 0 : Math.max(...lengths),
    shortRatio: lengths.length === 0 ? 0 : round(short / lengths.length, 4),
    mediumRatio: lengths.length === 0 ? 0 : round(medium / lengths.length, 4),
    longRatio: lengths.length === 0 ? 0 : round(long / lengths.length, 4),
    distribution: [
      { range: "1-10", count: lengths.filter((len) => len <= 10).length },
      { range: "11-24", count: medium },
      { range: "25-40", count: lengths.filter((len) => len > 24 && len <= 40).length },
      { range: "41+", count: lengths.filter((len) => len > 40).length }
    ]
  };
}

/** Analyze only objective structure, sentence rhythm, and density. */
export function analyzeText(textOrFrame, options = {}) {
  const frame = buildTextFrame(textOrFrame);
  const maxSentences = Math.max(1, Number.isInteger(options?.maxSentences) ? options.maxSentences : 20000);
  const sentences = classifyFrameSentences(frame, maxSentences);
  const totalSentences = sentences.length;
  const counts = Object.fromEntries(CATEGORY_ORDER.map((type) => [type, 0]));
  for (const sentence of sentences) counts[sentence.type] += 1;
  const ratios = Object.fromEntries(CATEGORY_ORDER.map((type) => [
    type, totalSentences === 0 ? 0 : round(counts[type] / totalSentences, 4)
  ]));
  const lengths = sentences.map((sentence) => sentence.len);
  const sentenceLenStats = sentenceLengthStats(lengths);
  const sampleText = sentences.map((sentence) => sentence.text).join("\n");
  const sequence = compressSequence(sentences.map((sentence) => TYPE_CODE[sentence.type]));
  const fingerprintParts = CATEGORY_ORDER.map((type) =>
    TYPE_CODE[type] + ":" + Math.round(ratios[type] * 1000) / 10
  );
  const fingerprint = fingerprintParts.join(" ")
    + " | len:" + sentenceLenStats.avg
    + " short:" + sentenceLenStats.shortRatio
    + " long:" + sentenceLenStats.longRatio
    + " dlg:" + ratios.dialogue;
  return {
    totalChars: frame.raw.length,
    totalSentences,
    totalBlocks: splitBlocks(frame).length,
    avgSentenceLen: sentenceLenStats.avg,
    sentenceLenStats,
    ratios,
    sequence,
    dialogueRatio: ratios.dialogue,
    fingerprint,
    density: densityOf(sampleText),
    caliber: METRIC_CALIBER
  };
}

function fingerprintVector(result) {
  const src = result ?? {};
  const ratios = src.ratios ?? Object.fromEntries((src.categories ?? []).map((item) => [item.type, item.ratio ?? 0]));
  const stats = src.sentenceLenStats ?? src.lengths ?? {};
  return [
    ...CATEGORY_ORDER.map((type) => ratios[type] ?? 0),
    Math.min(src.avgSentenceLen ?? stats.avg ?? 0, 100) / 100,
    stats.shortRatio ?? 0,
    stats.longRatio ?? 0,
    src.dialogueRatio ?? src.style?.dialogueRatio ?? 0
  ];
}

/** Cosine similarity between two objective fingerprints (0~1). */
export function fingerprintSimilarity(a, b) {
  const va = fingerprintVector(a);
  const vb = fingerprintVector(b);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < va.length; i += 1) {
    dot += va[i] * vb[i];
    na += va[i] * va[i];
    nb += vb[i] * vb[i];
  }
  if (na === 0 || nb === 0) return 0;
  return Math.round((dot / (Math.sqrt(na) * Math.sqrt(nb))) * 1000) / 1000;
}

/** Objective style differences of b relative to a. */
export function styleDiffs(a, b, threshold = 0.06) {
  a = a ?? {};
  b = b ?? {};
  const diffs = [];
  const ratiosA = a.ratios ?? Object.fromEntries((a.categories ?? []).map((item) => [item.type, item.ratio ?? 0]));
  const ratiosB = b.ratios ?? Object.fromEntries((b.categories ?? []).map((item) => [item.type, item.ratio ?? 0]));
  for (const type of CATEGORY_ORDER) {
    const diff = (ratiosB[type] ?? 0) - (ratiosA[type] ?? 0);
    if (Math.abs(diff) >= threshold) {
      diffs.push({
        dimension: CATEGORY_LABELS[type] + "占比",
        diff: Math.round(diff * 1000) / 10,
        note: diff > 0 ? "偏高" : "偏低"
      });
    }
  }
  const statsA = a.sentenceLenStats ?? a.lengths;
  const statsB = b.sentenceLenStats ?? b.lengths;
  if (statsB && statsA) {
    const avgA = a.avgSentenceLen ?? statsA.avg ?? 0;
    const avgB = b.avgSentenceLen ?? statsB.avg ?? 0;
    const lenDiff = avgB - avgA;
    if (Math.abs(lenDiff) >= 5) diffs.push({ dimension: "平均句长", diff: Math.round(lenDiff * 10) / 10, note: lenDiff > 0 ? "偏长" : "偏短" });
    const shortDiff = (statsB.shortRatio ?? 0) - (statsA.shortRatio ?? 0);
    if (Math.abs(shortDiff) >= 0.08) diffs.push({ dimension: "短句占比", diff: Math.round(shortDiff * 1000) / 10, note: shortDiff > 0 ? "偏高" : "偏低" });
  }
  return diffs;
}

/** v0.8.0 detail-density lexicons. */
const DENSITY_ACTION_VERBS = /摸|拿|推|拉|走|跑|蹲|躺|靠|趴|倚|站|坐|转|伸|握|点|掀|翻|跪|爬|钻|抱|搂|抬|放|挂|摘|系|披|踩|迈|跨|扑|撞|躲|闪|看|盯|瞥|望|听|闻|尝|咬|喝|吃|敲|拍|捏|揉|擦|吹|按|拨|拧|捡|拾|丢|抛|接|递|塞|掏|捞|舀|倒|浇|洗|叠|铺|盖|关|开|掩|合/;
const DENSITY_OBJECT_WORDS = /油灯|灯|床|门|窗|桌|椅|凳|杯|碗|碟|盘|筷|勺|剑|刀|枪|书|本|纸|笔|衣|裙|帽|鞋|镜|烛台|蜡烛|铁罐|罐|盒|箱|马车|车|墙|柱|帘|毯|被子|棉被|锦被|被褥|被角|被面|枕|簪|铃|钟|画|架|梯|绳|袋|篮|桶|壶|锅|铲|柴|炭|火|灰/;
const DENSITY_SENSE = {
  visual: /看|见|映入|光|亮|暗|色|影|闪|照|映|目光|眼神|脸|面|状|样/,
  auditory: /听|声|音|响|钟|脚步|敲|喊|叫|低语|呢喃|咕哝|咚|砰|咔/,
  tactile: /疼|痛|滑|糙|冰|湿|干|硬|软|麻|痒/,
  olfactory: /香|臭|味|气|腥|甜|苦|酸/,
  temperature: /热|烫|凉|冷|暖|温/
};
const DENSITY_ACTION_RE = new RegExp(DENSITY_ACTION_VERBS.source, "g");
const DENSITY_OBJECT_RE = new RegExp(DENSITY_OBJECT_WORDS.source, "g");
const DENSITY_SENSE_RE = Object.fromEntries(
  Object.entries(DENSITY_SENSE).map(([kind, re]) => [kind, new RegExp(re.source, "g")])
);

function sampleSentencesEvenly(list, max) {
  if (!Array.isArray(list) || list.length === 0 || max <= 0) return [];
  if (list.length <= max) return list.slice();
  if (max === 1) return [list[Math.floor((list.length - 1) / 2)]];
  const out = [];
  const step = (list.length - 1) / (max - 1);
  for (let i = 0; i < max; i += 1) out.push(list[Math.round(i * step)]);
  return out;
}

export function densityChannelCovers(channel, text) {
  const re = channel === "action" ? DENSITY_ACTION_RE
    : channel === "object" ? DENSITY_OBJECT_RE
      : DENSITY_SENSE_RE[channel];
  if (!re) return false;
  const raw = String(text ?? "");
  if (raw === "") return false;
  re.lastIndex = 0;
  const hit = re.test(raw);
  re.lastIndex = 0;
  return hit;
}

export function actionChainCandidates(text) {
  const out = [];
  for (const sentence of splitSentences(text)) {
    if (/["“”「」『』]/.test(sentence)) continue;
    const cpLen = Array.from(sentence).length;
    if (cpLen < 15 || cpLen > 70) continue;
    const actionGuards = guardRanges(sentence, "action");
    let verbs = 0;
    for (const match of sentence.matchAll(DENSITY_ACTION_RE)) {
      if (!inRanges(actionGuards, match.index)) verbs += 1;
    }
    if (verbs < 2) continue;
    const objectGuards = guardRanges(sentence, "object");
    let objects = 0;
    for (const match of sentence.matchAll(DENSITY_OBJECT_RE)) {
      if (!inRanges(objectGuards, match.index)) objects += 1;
    }
    if (objects < 1) continue;
    out.push({ text: sentence, verbs, objects });
  }
  return out;
}

export function densityOf(text) {
  const src = String(text ?? "");
  const sentences = splitSentences(src);
  const totalChars = src.length;
  let actionVerbs = 0;
  let actionChainSentences = 0;
  let objectHits = 0;
  const sense = { visual: 0, auditory: 0, tactile: 0, olfactory: 0, temperature: 0 };
  const chainCandidates = [];
  for (const sentence of sentences) {
    const actionGuards = guardRanges(sentence, "action");
    let verbs = 0;
    for (const match of sentence.matchAll(DENSITY_ACTION_RE)) {
      if (!inRanges(actionGuards, match.index)) verbs += 1;
    }
    if (verbs >= 2) {
      actionChainSentences += 1;
      const cpLen = Array.from(sentence).length;
      if (cpLen >= 15 && cpLen <= 70) chainCandidates.push(sentence);
    }
    actionVerbs += verbs;
    const objectGuards = guardRanges(sentence, "object");
    for (const match of sentence.matchAll(DENSITY_OBJECT_RE)) {
      if (!inRanges(objectGuards, match.index)) objectHits += 1;
    }
    for (const [kind, re] of Object.entries(DENSITY_SENSE_RE)) {
      const guards = guardRanges(sentence, kind);
      for (const match of sentence.matchAll(re)) {
        if (!inRanges(guards, match.index)) sense[kind] += 1;
      }
    }
  }
  const actionChains = sampleSentencesEvenly(chainCandidates, 3);
  const per1000 = (count) => Math.round((count / Math.max(totalChars, 1)) * 1000 * 10) / 10;
  const ratio = sentences.length === 0 ? 0 : Math.round((actionChainSentences / sentences.length) * 1000) / 10;
  return {
    actionVerbsPer1000: per1000(actionVerbs),
    actionChainRatio: ratio,
    actionChainExamples: actionChains,
    objectNounsPer1000: per1000(objectHits),
    sensePer1000: per1000(Object.values(sense).reduce((sum, count) => sum + count, 0)),
    sense: { ...sense }
  };
}
