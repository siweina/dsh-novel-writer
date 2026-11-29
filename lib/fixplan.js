/**
 * v5.0.0 改稿台（fixplan.js）——把风格诊断从「一堆数据」变成「按优先级排好的待办清单」。
 *
 * 与既有引擎的分工：
 * - novel_style_check 给的是「数据」：diffs + fixAnchors + verdict + 六维 verdicts；
 *   模型拿到后还得自己组织成行动。本模块直接给「行动」：items（谁、在哪、差多少、往哪改、多难改）。
 * - 本文件只做「规则计算 + 定位 + 排序 + 落盘」，**不生成任何改写后的正文句子**。
 *   hint 只给方向（如「这句抽象词过密，改成具体动作或物件」）——生成正文是宿主模型的事。
 *
 * 三类导出：
 * - buildFixPlan  生成/刷新清单（保留人工 done/skip 状态）
 * - verifyFixPlan 读回清单 + 对当前正文重算 → resolved / pending / new
 * - markFixItem   人工标记单项 done / skip
 *
 * 关键实现约束（见下各处注释）：
 * - locate 行号宁可粗（整段）也不能给错：指标类问题只归因到「段落区间」，
 *   字面类问题（禁用词/语用）才用逐行 includes 精确定位。
 * - 不误报是硬要求：无基线、无 worldview、无伏笔、无法判定章号时一律**跳过该类检查**，
 *   而不是退化成默认词表兜底。
 *   v6.3.0（缺陷清单 #48）：跳过必须**双向**披露——summary 里说「这一项没查」，verify 里也不许把
 *   「没查」当成「已解决」（检查域 checkedScopes / skippedScopes 就是为此记录，见下）。
 * - 降级 ≠ 取消：任何 catch 降级分支都要先放行 AbortError（core.isAbort），
 *   否则一次被取消的调用会返回"成功但清单为空"。
 */
import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  atomicWriteJson,
  bookDir,
  buildStyleAnchorPackage,
  buildTolerance,
  detectChapterBridge,
  resolveBaselineScope,
  findChapter,
  formatLineRanges,
  isAbort,
  isGuardedArtifact,
  linesContaining,
  mergeLineRanges,
  metricChaptersCached,
  MIN_BASELINE_CHAPTERS,
  novelDataDir,
  normalizeChapterKey,
  parseChapterNumber,
  readBookCreationProfile,
  readPlots,
  readSentenceState,
  readSettings,
  readTextFile,
  resolveStyleRule,
  sanitizeSegment,
  scanChapters,
  splitSentences,
  // v7.0.0（Phase 2）：大纲方向行 + 语义开关——向量审计只在开关打开且引擎可用时跑
  creationDir,
  CREATION_FILES,
  semanticFeatureEnabled,
  validatePattern,
  PLUGIN_VERSION,
  OUTLINE_LINE_RE,
  withFileTx
} from "./core.js";
// v7.0.0（v2.1 模块 5）：网文 / AI 高频套话词表——审计侧全表扫描，与生成侧的"类别模式描述"共用同一张表
import { buildSlopExemptions, scanSlop, SLOP_CATEGORIES } from "./lexicons/slop.js";
// v8.3.0：轻量级句式同构与密集并列检测（纯规则、零 IO、对白静音）
import { scanCadenceMonotony } from "./chapter-diagnose.js";
// v7.0.0（v2.1 Phase 2）：本地向量审计——只在**改稿台**跑（单块约 47ms，进 brief/new_chapter 会拖垮高频路径）
import { checkOutlineFulfillment, detectSemanticLoop } from "./vector-audit.js";
import {
  enrichPerChapterScenes,
  judgeAgainstBaseline,
  measureStyleMetrics,
  METRIC_LABELS,
  selectSceneBaseline
} from "./style-metrics.js";

// ─────────────────────────────────────────────────────────────────────────────
// v5.0.0 常量与阈值
// ─────────────────────────────────────────────────────────────────────────────

/**
 * v5.0.0：伏笔「未回收」判定阈值 = 20 章。取 20 的三条理由：
 * ① 中文网文的常见节奏是「三章一小钩、十章一中线、一卷一主线」，20 章≈一个中卷的跨度；
 * ② 低于 20 章时，「刚埋下还没到回收点」与「作者忘了这条线」在文本上无法区分，报出来必是噪声；
 * ③ novel_plot 的 lastMentioned 记录的是「最近一次被提及的章节」，20 章内被提及过即视为仍在线上。
 */
const PLOT_STALE_CHAPTERS = 20;

/** v5.0.0：基线章节数少于 3 时 σ 不可靠（小样本），容差下限抬到 25%，避免「只有两章的书」互相误报。
 *  容差公式与常量已上移到 core.js（buildTolerance / MIN_BASELINE_CHAPTERS）——开写包要用同一口径。 */

/**
 * v5.0.0 修正（降本）：同一维度最多归因 1 个段落（原为多个）。
 * 同一维度归因多个段落会让清单成倍膨胀：模型面对同质待办会倾向「逐段改写」，
 * 一次改稿动辄刷出十几条，既贵（每条都要重发整章上下文），又会让全章语气被抹成同一种（越改越僵）。
 * 只报该维度**最严重**的那 1 段，其余段落的量由 summary 的计数体现——要看全章分布时读计数即可。
 */
const MAX_PARAGRAPH_ITEMS_PER_METRIC = 1;

/**
 * v5.0.0 修正（降本）：单次清单的条数上限（超出按排序截断，summary 会披露截断数）。
 * 清单是「先改最要紧的」，不是「一次改完」：上限压低后模型不会去追长尾——
 * 被截断的部分在 summary 备注里如实披露，改完这几条重跑清单，下一批自然浮现。
 */
const DEFAULT_MAX_ITEMS = 12;

/** v5.0.0：参与段落级指标归因的最小段长——与 computeBaseline 的「<40 字章节不参与基线」口径一致。 */
const MIN_PARA_CHARS = 40;

/**
 * v5.0.0：指标类判定所需的最小基线章节数 = 2。
 * 只有 1 个基线章节时，「波动」无从估计（σ 会被钳到 0.15μ），任何写法差异都会被判成出带——
 * 实测：两章都正常的书，仅因一句「的」的多少就会报「抽象度过高」。故单章基线直接跳过指标类检查。
 * 常量定义在 core.js（与开写包的 lastVerdict 共用同一门槛）。
 */

/**
 * v5.0.0：每维的**绝对**最小偏差门槛（低于此值不出条）——不误报的第二道闸。
 * 六维都是「每千字计数」或「平均小句数」，μ 很小时相对偏差可以轻松破百（μ=2 的书，一章 5 就是 +150%），
 * 但读者根本感知不到。下列数值是「小到读不出来」的量级：
 * complexity 是平均每句小句数（0.3 ≈ 每 3 句多一个小句）；modifierDensity / abstractDensity / actionDensity
 * 是每千字点数（8 ≈ 每 125 字 1 个）；gapIndex 是每千字留白点数（12 ≈ 每 83 字 1 点）；
 * hedgeDensity 同为每千字点数但阈值取 4（「似乎/仿佛/大概」是限知视角的正常写法，最容易触发，故减半）。
 * 低于门槛的维度按「无量级差异」忽略。
 */
const METRIC_MIN_DELTA = {
  complexity: 0.3,
  modifierDensity: 8,
  abstractDensity: 8,
  actionDensity: 8,
  hedgeDensity: 4,
  gapIndex: 12
};

/** v5.0.0：六维 → type 映射。四类"写法维度"统一归入「句式偏离」，抽象度/留白各成一类。 */
const METRIC_TYPE = {
  complexity: "句式偏离",
  modifierDensity: "句式偏离",
  actionDensity: "句式偏离",
  hedgeDensity: "句式偏离",
  abstractDensity: "抽象度过高",
  gapIndex: "留白异常"
};

/** v5.0.0：type → ASCII slug（用于稳定 id，避免中文出现在 id 里）。 */
const TYPE_SLUG = {
  句式偏离: "sentence",
  抽象度过高: "abstract",
  留白异常: "gap",
  禁用词: "banned",
  语用不符: "pragmatic",
  衔接缺失: "bridge",
  伏笔未回收: "plot",
  情感过直: "emotion",
  // v7.0.0：AI 套话（lib/lexicons/slop.js）。加 slug 只让 id 可读；
  // id 里还含 type|key|行号的 sha1，本类型是本版新增，不影响任何既有清单的 id。
  AI套话: "slop",
  // v7.0.0（Phase 2）：向量审计两类
  原地打转: "loop",
  大纲漏写: "outline-miss",
  // v8.3.0：句式同构与密集并列
  句式单调: "cadence"
};

/**
 * v6.3.0（缺陷清单 #48）：检查域（scope）——verify 用它回答「这一类检查本次到底跑没跑」。
 * 关键词是**没跑 ≠ 没问题**：早退路径（目录/章节读不到、章号重号、找不到目标章）与各类跳过路径
 * 一项检查都没做，若照旧把「本次现算不出该项」当成「问题已解决」，输出的就是全绿假复测。
 * 属于被跳过域的旧条目一律不做判定：保留待处理，并在 detail 里写明「无法复测」及原因。
 */
const CHECK_SCOPES = Object.freeze({
  metrics: "指标类（句式偏离/抽象度/留白）",
  banned: "禁用词",
  pragmatic: "语用",
  bridge: "衔接",
  plot: "伏笔",
  emotion: "情感过直",
  // v7.0.0：必须登记——否则 skippedScopes 里的 label 是 undefined（前端与模型都读不懂这是哪一域）；
  // 原地打转与大纲漏写**拆成两个域**：两者对"块数"的要求不同（循环要 ≥6 块、大纲只要 ≥1 块），
  // 合成一个 "vector" 会导致「一个跳过、一个成功」时 verify 用跳过的那个去卡另一个，永远卡在 pending。
  slop: "AI 套话",
  cadence: "句式同构与密集并列",
  vector_loop: "语义原地打转",
  vector_outline: "大纲兑现"
});

/** v6.3.0：条目 type → 检查域（与各类判定函数一一对应；未列出的 type 返回 undefined）。 */
const TYPE_SCOPE = Object.freeze({
  句式偏离: "metrics",
  抽象度过高: "metrics",
  留白异常: "metrics",
  禁用词: "banned",
  语用不符: "pragmatic",
  衔接缺失: "bridge",
  伏笔未回收: "plot",
  情感过直: "emotion",
  // v7.0.0：套话域。**必须登记**——否则套话扫描被跳过时，verify 无法判断"这一域本次没跑"，
  // 会把旧清单里的 AI 套话项误当成"已解决"（与 #48 那类静默误判同源）。
  AI套话: "slop",
  // v8.3.0：句式同构与密集并列域
  句式单调: "cadence",
  // v7.0.0（Phase 2）：向量域**拆成两个**——循环要求 ≥6 块、大纲只要 ≥1 块，
// 合成一个域会让「一个跳过、一个成功」互相卡死（verify 会把已修好的项永远留在 pending）。
  原地打转: "vector_loop",
  大纲漏写: "vector_outline"
});

/** v6.3.0（#48）：早退路径的「六个检查域全部未执行」登记（reason 会进 verify 的 detail 与 summary）。 */
function allScopesSkipped(reason) {
  return Object.keys(CHECK_SCOPES).map((key) => ({ key, label: CHECK_SCOPES[key], reason }));
}

/**
 * v5.0.0：维度偏离方向 → 改写**方向**（不是句子）。key = 维度；值 = { high, low }，按偏离方向取。
 * 全部是「怎么改」的动作描述，不含任何可直接粘贴进正文的成句文本。
 */
const METRIC_DIRECTION = {
  complexity: {
    high: "把长句拆开：并列小句改成独立句，或把从句提到句首",
    low: "一味短句会让叙述发干：该用逗号/分号把相关小句串起来的地方串起来"
  },
  modifierDensity: {
    high: "删掉多余的「的/地」修饰，把定语换成动作或可见细节",
    low: "该具体的地方补一个限定修饰（谁的、哪来的、什么材质）"
  },
  abstractDensity: {
    high: "这句抽象词过密，改成具体动作或物件",
    low: "该收束的地方用一句抽象概括点题，别一路只写事"
  },
  actionDensity: {
    high: "动作密度过高，补一两句停顿/环境让节奏喘口气",
    low: "叙述停在静态描写或心理上，补一个可见的动作把场景推进"
  },
  hedgeDensity: {
    high: "「似乎/仿佛/大概」这类模糊语过多，确定的地方就写确定",
    low: "叙述过于斩钉截铁，可用一处推测语留出人物的不确定"
  },
  gapIndex: {
    high: "省略号/破折号过于密集或未完句太多：把该说完的句子补完，收掉多余的留白",
    low: "此处需要留白：删掉解释性的半句，让情绪停在断口上"
  }
};

/**
 * v5.0.0 修正（降本）：指标类 hint 的**软化后缀**——只加在「抒情/心理/留白段落本来就这么写」的三个维度上。
 * 抽象度过高不该一律改：抒情与心理段落本就偏抽象；留白异常（省略号/破折号）常是刻意的节奏手段；
 * hedgeDensity（似乎/仿佛/大概）更是限知视角下的正常写法。这三类若一律按「待改」处理，
 * 模型会把全章语气统一成同一种（实测反馈：越改越僵），故只提示「读起来确实别扭才改」并给出 skip 出口。
 * 其余维度（complexity / modifierDensity / actionDensity）是明确的句式问题，不加此句，保持指令的直接性。
 */
const METRIC_HINT_SOFT = { abstractDensity: true, gapIndex: true, hedgeDensity: true };
const METRIC_HINT_SOFT_SUFFIX = "（仅当这里读起来确实别扭才改；抒情、心理、留白段落属正常写法，可标记 skip 保留。）";

/** v5.0.0 修正（降本）：取该维度的软化后缀（不属于上述三类则返回空串，hint 文案保持原样）。 */
function softSuffix(metric) {
  return METRIC_HINT_SOFT[metric] ? METRIC_HINT_SOFT_SUFFIX : "";
}

/**
 * v5.0.0：「情感过直」判定词表——程度副词 + 情绪词紧邻出现（中间只允许 0-2 字）。
 * 刻意只在「全章命中 ≥ 3 次」时才报：单次出现多半是正常行文（「她非常高兴地答应了」）。
 * 词表只覆盖"情绪被直接点名"的典型写法，不追求高召回（宁可少报，见文件头「不误报是硬要求」）。
 */
// v5.0.0：词表里曾同时列 "异常" 与 "异常地"，而正则交替左优先——"异常地" 永远匹配不到，属死条目（已删）。
// "异常地难过" 仍能经 "异常" + 允许的 1 个 "地" + "难过" 命中，行为不变。
const EMOTION_DEGREE_WORDS = ["非常", "十分", "极其", "极为", "无比", "格外", "特别", "相当", "异常", "万分", "分外"];
const EMOTION_WORDS = [
  "难过", "悲伤", "伤心", "痛苦", "悲哀", "高兴", "开心", "快乐", "愤怒", "生气", "恼怒",
  "恐惧", "害怕", "惊恐", "绝望", "失落", "孤独", "委屈", "激动", "紧张", "焦虑", "厌恶",
  "厌倦", "幸福", "甜蜜", "兴奋", "震惊", "愧疚", "羞愧", "心疼", "心酸", "沉重", "低落"
];
const EMOTION_DIRECT_RE = new RegExp(
  "(" + EMOTION_DEGREE_WORDS.join("|") + ")[的地得]?[^，。！？…\\n]{0,2}(" + EMOTION_WORDS.join("|") + ")",
  "g"
);
/** v5.0.0：全章至少命中这么多次「程度副词+情绪词」才认为本章情感直给（低于此视为正常行文，不报）。 */
const EMOTION_DIRECT_MIN_HITS = 3;

// ─────────────────────────────────────────────────────────────────────────────
// v5.0.0 通用工具（行号、段落索引、id、落盘）
// ─────────────────────────────────────────────────────────────────────────────

/** v5.0.0：清单落盘路径——<root>/.novel-writer/audits/fix-plan-<book>-<归一化章键>.json */
function planFilePath(root, book, chapterKey) {
  return join(novelDataDir(root), "audits", "fix-plan-" + book + "-" + chapterKey + ".json");
}

/** v5.0.0：章键归一（normalizeChapterKey）+ 路径安全清洗（chapterArg 可能含非法字符）。 */
function chapterKeyOf(chapterArg) {
  return sanitizeSegment(normalizeChapterKey(chapterArg), "chapter");
}

/** v5.0.0：稳定 id —— 「类型 + lineStart」派生（同一文本重复调用必得同一 id）。 */
function makeItemId(type, key, lineStart, lineEnd) {
  const slug = TYPE_SLUG[type] || "misc";
  const hash = createHash("sha1").update(type + "|" + key + "|" + lineStart + "|" + lineEnd).digest("hex").slice(0, 8);
  return "fix-" + slug + "-" + lineStart + "-" + hash;
}

/**
 * v5.0.0：行号索引。行号口径 1-based，与 novel_read/formatRead 一致；
 * 换行先归一到 \n（\r\n / \r 都算一个换行），这样「字符偏移 → 行号」与「行数组」永远同一个坐标系。
 */
function buildParagraphIndex(text) {
  const normalized = String(text ?? "").replace(/\r\n?/g, "\n");
  const rawLines = normalized.split("\n");
  const paras = [];
  let cur = null;
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    const lineNo = i + 1;
    if (line.trim() === "") {
      if (cur) { paras.push(cur); cur = null; }
      continue;
    }
    if (!cur) cur = { lineStart: lineNo, lineEnd: lineNo, lines: [] };
    cur.lineEnd = lineNo;
    cur.lines.push(line);
  }
  if (cur) paras.push(cur);
  for (const p of paras) p.text = p.lines.join("\n").trim();
  return { text: normalized, rawLines, paras };
}

// v7.3.1 修（#32）：删除 lineOfOffset（字符偏移 → 行号）——全仓零调用。
// 定位早已改用 locateWord / lineOfIndex（逐行/邻接守卫判定），这个偏移换算函数是 v5.0.0 的遗留。

/** v5.0.0：逐行找首个包含 needle 的行号（找不到返回 0）。字面类问题用它做**精确**定位。 */
function firstLineContaining(rawLines, needle) {
  if (!needle) return 0;
  for (let i = 0; i < rawLines.length; i += 1) {
    if (rawLines[i].includes(needle)) return i + 1;
  }
  return 0;
}

/** v5.0.0：取某行的原文（截 80 字）作为 excerpt；行号越界返回 ""。 */
function lineExcerpt(rawLines, lineNo) {
  if (!Number.isInteger(lineNo) || lineNo < 1 || lineNo > rawLines.length) return "";
  return rawLines[lineNo - 1].trim().slice(0, 80);
}

/**
 * v6.5.0：字面类命中（禁用词 / 客套禁词）的**逐词定位**——与 novel_continuity_check 的
 * 用语审计（index.js 的 collectStyleCandidates.locate）同口径：
 *   逐行 indexOf 找**全部**命中 → 邻接守卫过滤（子串巧合不算）→ 行号 → 合并成区间。
 *
 * 为什么不用 firstLineContaining：它只回答「这一行包不包含该词」，既拿不到全部位置，
 * 也无法对**每一处**命中单独做守卫判定（守卫看的是命中处紧邻的前/后一个字）。
 * 为什么必须过滤守卫：审计说「这[里正]是」不是问题，改稿台却报一条待办，用户就得两边对着猜
 * ——两个消费方口径分叉比少报更糟。被守卫挡掉的处数（guarded）必须如实透出，不能悄悄消失。
 *
 * @returns {{lineNos:number[], ranges:Array<{from:number,to:number}>, rangesText:string,
 *            hits:number, kept:number, guarded:number}}
 */
function locateWord(rawLines, word) {
  const out = { lineNos: [], ranges: [], rangesText: "", hits: 0, kept: 0, guarded: 0 };
  if (!word || !Array.isArray(rawLines)) return out;
  // 候选行用 core.linesContaining（与审计同一行号口径：文件内真实行号），再逐处做守卫判定
  for (const lineNo of linesContaining(rawLines, word)) {
    const line = String(rawLines[lineNo - 1] ?? "");
    let from = 0;
    let keptOnLine = false;
    for (;;) {
      const at = line.indexOf(word, from);
      if (at < 0) break;
      out.hits += 1;
      if (isGuardedArtifact(word, line, at)) out.guarded += 1;
      else { out.kept += 1; keptOnLine = true; }
      from = at + word.length;
    }
    if (keptOnLine) out.lineNos.push(lineNo);
  }
  out.ranges = mergeLineRanges(out.lineNos);
  out.rangesText = formatLineRanges(out.ranges);
  return out;
}

/**
 * v6.5.0：行号区间 → makeItem 需要的 locate 三元组。
 *
 * 口径延续本文件的「宁可粗也不给错的行号」：lineStart 取**首个**区间起点、lineEnd 取**末个**区间终点，
 * 因此声明的区间一定是全部命中的**超集**（中间那些不连续的行只是"粗"，不会指向一个真实命中之外的错处）；
 * 精确位置（可能是不连续的几段，如「第2-10行，第52行」）写进 current / hint 的「位置：」里。
 * 只有一个区间时，两端即该区间本身——与审计输出的 ranges 逐字一致。
 */
function locateOfRanges(rawLines, loc) {
  const first = loc.ranges[0];
  const last = loc.ranges[loc.ranges.length - 1];
  return {
    lineStart: first.from,
    lineEnd: last.to,
    excerpt: lineExcerpt(rawLines, loc.lineNos[0] ?? first.from)
  };
}

/** v6.5.0：命中处数 + 位置区间的统一话术（禁用词 / 客套禁词共用）。 */
function hitClause(kept, rangesText, guarded) {
  return kept + " 处（位置：" + rangesText + "）" + (guarded > 0 ? "，另有 " + guarded + " 处疑似相邻巧合（邻接守卫忽略）" : "");
}

/** v6.5.0：档位标签——type 字符串按契约不变（会破坏 e2e 契约），档位只在这句里表达，与审计的 tier 同义。 */
const TIER_TAG = { hard: "【硬命中·3字以上】", review: "【待判·2字词】" };

/**
 * v6.5.0：2 字词的**待判**话术——与审计的 reviewTail 同口径。
 *
 * 判定本质是纯子串匹配，而中文没有词边界、禁用词 93% 是 2 字词，于是「词」与「恰好相邻的两个字」
 * 在字面上无法区分（「这[里正]是」「[在下]面」「大[大人]物」）。插件负责指出可疑 + 给可核对的位置，
 * 判断交给读得到原文的模型。**必须显式给出「可以不改」的出口**，否则会退化成一律照改。
 */
function reviewTierTail(word, rangesText) {
  return "「" + word + "」是 2 字词，可能是相邻两个字凑成的巧合（如「这[里正]是」「[在下]面」「大[大人]物」）。" +
    "请读" + (rangesText === "" ? "上面这些行" : rangesText) + "自行判断：若确为该词就改；" +
    "若读该行发现只是相邻巧合，可跳过本项（mark state=\"skip\"），并说明判断依据。";
}

/**
 * 取某一章的大纲方向行（供"大纲漏写"核对）。
 *
 * v7.1.0：**统一走 core 的 `OUTLINE_LINE_RE`**（审查 #52）。此前这里自拼一条正则，
 * 与 core 判重、graph 解析、brief 的 `parseNumberedLines` 共四份，一处补了另一处没补。
 * 现在只认 core 那一份：`- 3 标题` / `* 第3节 …` / `# 第3章 …` / `3.` / `3、` / `3 标题` / `第3章`。
 */
async function readOutlineDirection(root, book, number, exec) {
  if (!Number.isFinite(number)) return { direction: "", error: "" };
  const file = join(creationDir(root, book), CREATION_FILES.outline);
  let text = "";
  try {
    // v8.2.0（#67）：统一走 core.readTextFile（支持 GBK/UTF-16 解码与 exec.signal 取消）
    text = await readTextFile(file, exec);
  } catch (e) {
    if (isAbort(e)) throw e;
    if (e?.code === "ENOENT") return { direction: "", error: "" };
    return { direction: "", error: "剧情大纲读取失败：" + String(e?.message ?? e).slice(0, 120) };
  }
  for (const line of String(text).split(/\r?\n/)) {
    const m = OUTLINE_LINE_RE.exec(line);
    if (!m) continue;
    if (parseInt(m[1], 10) !== number) continue;
    // v8.2.0（#67）：空正文标题行（如 `## 第2章`）跳过继续向后查找真实方向行
    const body = String(m[2] ?? "").trim();
    if (!body) continue;
    return { direction: body, error: "" };
  }
  return { direction: "", error: "" };
}

function truncateCodePoints(text, max = 80) {
  const src = String(text ?? "");
  if (src.length <= max) return src;
  const points = [...src];
  return points.length <= max ? src : points.slice(0, max).join("");
}

/** v5.0.0：组装一个 item（返回对象严格只含约定的 9 个字段；key/state 只在落盘文件里追加）。 */
function makeItem(type, key, locate, current, target, anchor, severity, effort, hint) {
  return {
    id: makeItemId(type, key, locate.lineStart, locate.lineEnd),
    type,
    locate: {
      lineStart: locate.lineStart,
      lineEnd: locate.lineEnd,
      excerpt: truncateCodePoints(locate.excerpt ?? "", 80)
    },
    current,
    target,
    anchor: anchor || "",
    severity: Math.max(1, Math.min(5, Math.round(severity))),
    effort: Math.max(1, Math.min(3, Math.round(effort))),
    hint
  };
}

/** v5.0.0：排序规则 —— severity 降序 → effort 升序 → lineStart 升序。 */
function sortItems(items) {
  return items.slice().sort((a, b) =>
    b.severity - a.severity ||
    a.effort - b.effort ||
    a.locate.lineStart - b.locate.lineStart ||
    String(a.id).localeCompare(String(b.id))
  );
}

/** v5.0.0：按 σ 距离给严重度（σ 越大越离谱：≥3σ → 5，≥2σ → 4，其余出带 → 3）。 */
function severityFromSigma(sigma) {
  const s = Math.abs(Number(sigma) || 0);
  if (s >= 3) return 5;
  if (s >= 2) return 4;
  return 3;
}

/** v5.0.0：读清单文件（不存在/损坏 → null，不抛错）。 */
async function readPlanFile(file) {
  try {
    const parsed = JSON.parse(await readFile(file, "utf8"));
    if (!parsed || !Array.isArray(parsed.items)) return null;
    // v6.3.0（缺陷清单 #50）：元素形状也要校验。旧实现只查 items 是数组，`{"items":[null]}` 能通过，
    // 随后 verify 的 nowById.has(o.id) 抛 TypeError；同一份文件还会让 buildFixPlan 的 ⑦
    // （(prevPlan?.items ?? []).map((it) => [it.id, it])) 抛错——⑦ 在 ⑧ 的 try/catch 之外，
    // 异常直接冒到工具层，用户既不能 verify 也不能重新 plan（只能手删文件）。这里把脏元素过滤掉。
    const out = { ...parsed, items: parsed.items.filter((it) => it && typeof it === "object" && typeof it.id === "string" && it.id !== "") };
    // v6.3.0（缺陷清单 #49）：上次「检出过但被清单上限截断」的 id 一并读回，verify 据此不再把它们报成新检出。
    if (Array.isArray(parsed.detectedIds)) out.detectedIds = parsed.detectedIds.filter((id) => typeof id === "string");
    return out;
  } catch {
    return null;
  }
}

// v5.0.0 容差口径说明（实现见 core.buildTolerance，本文件与开写包共用同一实现）：
// - 与 novel_style_check 的差别：用**排除本章后的基线**自身的推荐容差 recTol（作者自身章节波动的 1.5σ），
//   而不是「含本章的全书基线」——含本章时一个故意写坏的章节会把 σ 抬到 90%+，导致它自己反而不出带（改稿台就哑了）。
// - 小样本（基线 < 3 章）抬高下限到 25%，避免「只有两章的书」互相误报。

/** v5.0.0：按维度挑一条原著锚段（对照修正用；取不到返回 ""）。 */
function pickAnchor(anchors, metric) {
  if (!Array.isArray(anchors) || anchors.length === 0) return "";
  const prefer = metric === "hedgeDensity" ? ["心理", "描写", "对话"] : ["描写", "对话", "心理"];
  for (const label of prefer) {
    const hit = anchors.find((a) => a && a.label === label && typeof a.text === "string" && a.text.trim() !== "");
    if (hit) return hit.text;
  }
  const first = anchors.find((a) => a && typeof a.text === "string" && a.text.trim() !== "");
  return first ? first.text : "";
}

/**
 * v5.0.0：worldview 规则取值——与 novel_continuity_check（index.js）同口径：
 * bannedWords 与 speechStyle 各自取「最近登记且含该字段」的条目（后登记的 speechStyle 不得遮蔽先登记的禁用词表）。
 *
 * v6.4.0（P0-4 补齐）：**本函数已删除**。它曾是这个仓库里的**第三个独立词源**——自带一套取值逻辑、
 * 且没有默认表兜底。独立验证子代理实测确认：同一本只登记 basis 的欧式书，开写包注入 69 词、
 * continuity_check 报出「掌柜」，而改稿台写「未登记 worldview 禁用词表，禁用词检查已跳过」。
 * 现在改稿台与开写包/审计共用 `core.resolveStyleRule`，取值逻辑归一到单一裁决点。
 */

// ─────────────────────────────────────────────────────────────────────────────
// v5.0.0 各类问题的判定（每类都遵循：判定不出 → 跳过，绝不猜）
// ─────────────────────────────────────────────────────────────────────────────

/**
 * v5.0.0：指标类问题（句式偏离 / 抽象度过高 / 留白异常）。
 * 归因策略：先看章级 judge 哪些维度出带；对每个出带维度，逐段跑 measureStyleMetrics，
 * 只收「该段自身也出带」的段落（复用 judgeAgainstBaseline，判定口径与章级完全一致），
 * 按 σ 距离取前几名。一个出带段落都没有时，退化成一条「全章层面」的 item（lineStart=lineEnd=0）。
 */
function collectMetricItems(judge, baseline, tol, index, anchors, notes) {
  const items = [];
  if (!judge || !baseline) return items;
  const { paras } = index;
  for (const v of judge.verdicts || []) {
    if (v.status !== "out") continue;
    const type = METRIC_TYPE[v.metric];
    if (!type) continue;
    // v5.0.0：量级门槛——相对偏差出带但绝对差值太小（读不出来）时忽略，避免「正常文本被报」的假阳性
    const minDelta = METRIC_MIN_DELTA[v.metric] ?? 0;
    const absDelta = typeof v.value === "number" && typeof v.mu === "number" ? Math.abs(v.value - v.mu) : Infinity;
    if (absDelta < minDelta) {
      if (notes) notes.push(METRIC_LABELS[v.metric] + " 虽出带但差值 " + (Math.round(absDelta * 100) / 100) + " < 门槛 " + minDelta + "，已按「无量级差异」忽略");
      continue;
    }
    const dir = (typeof v.value === "number" && typeof v.mu === "number" && v.value < v.mu) ? "low" : "high";
    const guide = METRIC_DIRECTION[v.metric]?.[dir] || "按基线方向微调该维度";
    const sev = severityFromSigma(v.sigma);
    const current = v.metric + " " + v.value;
    const target = typeof v.mu === "number" && v.mu > 0 ? baseline[v.metric].low + "~" + baseline[v.metric].high : "";
    const anchor = pickAnchor(anchors, v.metric);
    const devText = v.devPct === null || v.devPct === undefined ? "基线为 0，按绝对尺度判定" : (v.devPct > 0 ? "+" : "") + v.devPct + "%";
    const hits = [];
    for (const p of paras) {
      if (p.text.length < MIN_PARA_CHARS) continue;
      let m;
      try { m = measureStyleMetrics(p.text).metrics; } catch { continue; }
      if (typeof m[v.metric] !== "number" || !isFinite(m[v.metric])) continue;
      // v5.0.0：段落必须**与全章同向**偏离才算「这段是主要贡献者」——
      // 否则会出现「全章留白偏高，却指向一段根本不带省略号的文字」这种自相矛盾的定位（实测踩过）。
      if (dir === "high" ? !(m[v.metric] > v.mu) : !(m[v.metric] < v.mu)) continue;
      // 段落必须自己也出带
      let sub;
      try { sub = judgeAgainstBaseline(m, baseline, tol); } catch { continue; }
      const sv = (sub.verdicts || []).find((x) => x.metric === v.metric);
      if (!sv || sv.status !== "out") continue;
      hits.push({ p, value: m[v.metric], sigma: Math.abs(Number(sv.sigma) || 0) });
    }
    // v6.3.0（缺陷清单 #54）：lineStart 是数字，旧实现按字符串比较（"10".localeCompare("2") < 0），
    // 两段 σ 并列（judge 把 sigma 圆整到 0.1，很容易并列）时会选中行号更大的段落，
    // 与该排序的意图（同 σ 取靠前的段）相反——情感分支用的就是数值比较，这里与之统一。
    hits.sort((a, b) => b.sigma - a.sigma || a.p.lineStart - b.p.lineStart);
    const top = hits.slice(0, MAX_PARAGRAPH_ITEMS_PER_METRIC);
    if (top.length > 0) {
      for (const h of top) {
        items.push(makeItem(
          type,
          v.metric,
          { lineStart: h.p.lineStart, lineEnd: h.p.lineEnd, excerpt: h.p.text.slice(0, 80) },
          current,
          target,
          anchor,
          sev,
          2, // v5.0.0：段落级问题只需改这一段 → 最容易改
          METRIC_LABELS[v.metric] + "偏离：全章 " + v.value + "（基线 " + v.mu + "，偏差 " + devText + "），本段 " + h.value + "。" + guide + "。只改这一段的写法，不要整章重写。" +
          softSuffix(v.metric)
        ));
      }
    } else {
      items.push(makeItem(
        type,
        v.metric,
        { lineStart: 0, lineEnd: 0, excerpt: "" },
        current,
        target,
        anchor,
        Math.max(1, sev - 1), // v5.0.0：无段落归因 → 无具体落点，严重度降一档
        3,
        METRIC_LABELS[v.metric] + "偏离：全章 " + v.value + "（基线 " + v.mu + "，偏差 " + devText + "）。" + guide + "。" +
        "该维度没有单段显著偏离，属**全章层面**的问题（本章各段写法普遍如此）——请按上面方向通读本章相关段落处理，不要只改一句。" +
        softSuffix(v.metric)
      ));
    }
  }

  // v7.3.1 修（#29）：删除「全书基线 μ=0 的绝对量级兜底」整段分支（原 :609-636）。
  // 为什么删而不是改判据：
  //   ① 它消费的旧语义已经不存在——v7.0.x（审查 #40）起 style-metrics.judgeAgainstBaseline 把
  //      μ=0 的维度改判成 basis:"absolute" 的 verdict（带 status/outOfBand），不再登记进 skippedDims；
  //      skippedDims 现在只剩 no-baseline / no-value 两种「根本没判」的维度，而
  //      computeBaselineFromPerChapter 恒产出六维键、measureStyleMetrics 恒产出数值，所以这段恒不可执行。
  //   ② 一旦将来可达，它会拿 no-baseline/no-value 的值去报「全书基线该维度恒为 0（从未出现过），
  //      本章却达到 X」——把「没有可比数据」谎报成「全书确实为 0」，正是本项目最忌讳的那类谎报。
  //   ③ μ=0 该报的离群点现在由 verdicts 分支（status:"out"）正常落成待办，删掉不丢覆盖。
  // 跳过的维度仍然如实披露（不能一边跳过一边宣称没问题），只是不再伪造判定。
  const skipped = (judge.skippedDims || []).filter((sk) => sk && METRIC_TYPE[sk.metric]);
  if (skipped.length > 0 && notes) {
    // 口径与 novel_style_check 对齐：跳过的维度必须披露，并说清"是缺数据，不是没问题"
    const skipWhy = (reason) => (reason === "no-value" ? "本章无该维度取值" : reason === "no-baseline" ? "基线缺该维度" : "未判定");
    notes.push("有 " + skipped.length + " 个维度未做判定（" + skipped.map((s) => s.label + "：" + skipWhy(s.reason)).join("、") + "）——它们不是「没问题」，只是缺少可比数据");
  }
  return items;
}

/**
 * v5.0.0：禁用词（worldview.bannedWords 是字符串数组，逐个在正文里扫）。
 *
 * v6.5.0：定位口径改为**行号区间**（locateWord），并跳过子串巧合（locateWord 内的邻接守卫）；
 * 档位由 hint 前缀表达（2 字词 = 待判，模型读那几行可判无问题 → 可 skip）。
 * @param {{guardedWords:Array<{word:string,guarded:number}>}} [stat] 被守卫整词挡掉的词，供 summary 披露
 */
function collectBannedItems(bannedEntry, index, stat) {
  const items = [];
  if (!bannedEntry || !Array.isArray(bannedEntry.bannedWords)) return items;
  const { rawLines } = index;
  const seen = new Set();
  for (const raw of bannedEntry.bannedWords) {
    const word = String(raw ?? "").trim();
    if (word === "" || seen.has(word)) continue; // 空串/重复词跳过（防脏数据刷屏）
    seen.add(word);
    const loc = locateWord(rawLines, word);
    // v6.5.0：该词的全部命中都被邻接守卫判为巧合 → **不产生待办**（与审计同口径：
    // 审计说这处不是问题，改稿台就不许再报一条）。挡掉的词记进 stat，由 summary 如实披露。
    if (loc.lineNos.length === 0) {
      if (loc.guarded > 0 && stat) stat.guardedWords.push({ word, guarded: loc.guarded });
      continue;
    }
    const rec = bannedEntry.recommended && typeof bannedEntry.recommended === "object" ? bannedEntry.recommended[word] : void 0;
    const culture = String(bannedEntry.name ?? "").trim() || "当前世界观";
    const isReview = word.length < 3;
    items.push(makeItem(
      "禁用词",
      "word:" + word,
      locateOfRanges(rawLines, loc),
      "命中「" + word + "」" + hitClause(loc.kept, loc.rangesText, loc.guarded),
      rec ? "改用「" + rec + "」" : "避免使用该词",
      "",
      4,
      rec ? 1 : 2,
      TIER_TAG[isReview ? "review" : "hard"] +
      "「" + word + "」与世界观用语规范「" + culture + "」冲突（登记为禁用词）。" +
      (rec ? "设定表登记的替代词是「" + rec + "」，直接换词即可，不要改动句子结构。" : "请改用符合该世界观的表达；若确属情节需要（如外来人物口吻），保留但需有上下文支撑。") +
      (isReview ? reviewTierTail(word, loc.rangesText) : "")
    ));
  }
  return items;
}

/**
 * v5.0.0：语用不符（speechStyle：honorBad 客套禁词 / ritualBadPatterns 仪式禁式 / title 称谓规范）。
 * title 只在规范**明确禁用「小姐」**时才扫 XX小姐——与 novel_continuity_check 同口径，
 * 否则中式默认规范「小姐…可用」会被系统性误报（v3.9.5 修正过的坑，这里沿用）。
 *
 * v6.5.0：客套禁词改用与禁用词同一套定位（行号区间 + 邻接守卫 + 2 字词待判档）；
 * 仪式禁式不再只报第一处，改为汇总全部命中行的区间。
 * @param {{guardedWords:Array<{word:string,guarded:number}>}} [stat] 被守卫整词挡掉的词，供 summary 披露
 */
function collectPragmaticItems(speechEntry, index, stat) {
  const items = [];
  if (!speechEntry || !speechEntry.speechStyle) return items;
  const speech = speechEntry.speechStyle;
  const { rawLines } = index;
  const culture = String(speechEntry.name ?? "").trim() || "当前世界观";

  if (Array.isArray(speech.honorBad)) {
    const seen = new Set();
    for (const raw of speech.honorBad) {
      const word = String(raw ?? "").trim();
      if (word === "" || seen.has(word)) continue;
      seen.add(word);
      const loc = locateWord(rawLines, word);
      // v6.5.0：全部命中被守卫挡掉 → 不产生待办（与审计口径一致，见 collectBannedItems 的同一分支）
      if (loc.lineNos.length === 0) {
        if (loc.guarded > 0 && stat) stat.guardedWords.push({ word, guarded: loc.guarded });
        continue;
      }
      const rec = speech.honorGood && typeof speech.honorGood === "object" ? speech.honorGood[word] : void 0;
      const isReview = word.length < 3;
      items.push(makeItem(
        "语用不符",
        "honor:" + word,
        locateOfRanges(rawLines, loc),
        "客套禁词「" + word + "」" + hitClause(loc.kept, loc.rangesText, loc.guarded),
        rec ? "改用「" + rec + "」" : "避免该类客套表达",
        "",
        4,
        rec ? 1 : 2,
        TIER_TAG[isReview ? "review" : "hard"] +
        "「" + word + "」属「" + culture + "」说话方式规范里明确不用的客套表达（honorBad）。" +
        (rec ? "设定表登记的替代说法是「" + rec + "」。" : "请换成该世界观下人物的自然说法。") +
        "这是说法层面的替换，不要顺手改剧情。" +
        (isReview ? reviewTierTail(word, loc.rangesText) : "")
      ));
    }
  }

  if (Array.isArray(speech.ritualBadPatterns)) {
    // v6.5.0：与审计**同一套**安全护栏。
    //
    // 此前这里只判长度就 `new RegExp` 整章扫，于是 `(上*)*香` 这类模式在**改稿台这条路径**上
    // 仍能把工具卡死几十秒（审计侧已修，改稿台漏了——独立核对子代理发现）。
    // 现在两道一起上：
    //   ① validatePattern 静态拒绝指数回溯 / 无界通配（危险模式显式报出，不静默跳过）
    //   ② 逐句扫描（整章扫时通配会跨越句号与换行；句内扫描让跨句在结构上不可能）
    const seenPatterns = new Set();
    for (const pattern of speech.ritualBadPatterns) {
      const patKey = typeof pattern === "string" ? pattern : String(pattern ?? "");
      if (seenPatterns.has(patKey)) continue;
      seenPatterns.add(patKey);
      const verdict = validatePattern(pattern);
      if (!verdict.ok && verdict.level === "reject") {
        items.push(makeItem(
          "语用不符",
          "ritual:" + pattern,
          { lineStart: 0, lineEnd: 0, excerpt: "" },
          "仪式禁式模式 /" + pattern + "/ 未生效",
          "按建议改写该模式后重新登记（novel_settings update category=worldview）",
          "",
          2,
          1,
          "该模式**未被执行**：" + verdict.reason + "。建议：" + verdict.suggestion +
          "。在此之前这条仪式禁式不提供任何保护作用（审计侧同样会拒绝它）。"
        ));
        continue;
      }
      let regex = null;
      try { regex = new RegExp(pattern, "g"); } catch { regex = null; }
      if (!regex) continue;
      // 逐句扫（单位 = 行内句子），命中句回填它所在的行号
      const units = [];
      for (let i = 0; i < rawLines.length; i += 1) {
        for (const s of splitSentences(rawLines[i])) units.push({ lineNo: i + 1, text: s });
      }
      const lineNos = [];
      let sample = "";
      let count = 0;
      for (const u of units) {
        regex.lastIndex = 0;
        let m = null;
        try { m = regex.exec(u.text); } catch { m = null; }
        if (!m) continue;
        count += 1;
        if (sample === "") sample = String(m[0]).slice(0, 20);
        if (!lineNos.includes(u.lineNo)) lineNos.push(u.lineNo);
        if (count >= 200 || lineNos.length >= 200) break;
      }
      if (lineNos.length === 0) continue;
      const ranges = mergeLineRanges(lineNos);
      const warnNote = !verdict.ok && verdict.level === "warn" ? "（该模式：" + verdict.reason + "）" : "";
      items.push(makeItem(
        "语用不符",
        "ritual:" + pattern,
        locateOfRanges(rawLines, { ranges, lineNos }),
        "仪式禁式「" + sample + "」（模式 /" + pattern + "/）" + count + " 处（位置：" + formatLineRanges(ranges) + "）" + (count >= 200 ? "，仅列出前 200 处" : "") + warnNote,
        "按仪式规范改写该处动作",
        "",
        4,
        2,
        "该处命中仪式类禁式（规范：" + (String(speech.ritualGoodNote ?? "").trim() || "见 worldview 设定") + "）。" +
        "请按规范改掉这个仪式动作/器物的写法；若这是反派或异文化人物的刻意行为，保留但要让读者看出是刻意的。"
      ));
    }
  }

  if (typeof speech.title === "string" && /不用.{0,8}小姐|小姐.{0,8}(禁用|不用)|禁用.{0,8}小姐|不称.{0,6}小姐/.test(speech.title)) {
    for (let i = 0; i < rawLines.length; i += 1) {
      const hit = rawLines[i].match(/[A-Za-z\u4e00-\u9fff]+小姐/g);
      if (!hit) continue;
      const lineNo = i + 1;
      items.push(makeItem(
        "语用不符",
        "title:sister",
        { lineStart: lineNo, lineEnd: lineNo, excerpt: lineExcerpt(rawLines, lineNo) },
        "称谓「" + String(hit[0]).slice(0, 12) + "」（位置：" + formatLineRanges([{ from: lineNo, to: lineNo }]) + "）",
        "改用规范要求的称谓形式",
        "",
        3,
        2,
        "称谓规范要求：" + speech.title + "。请把「XX小姐」这类称谓换成规范里的形式（如 Miss+名）；" +
        "同一称谓在本章出现多处时，这里只标了第一处，请全章统一。"
      ));
      break; // v5.0.0：同一章只报一条称谓问题（第一处），细节里提示全章统一
    }
  }
  return items;
}

/** v5.0.0：情感过直——章内「程度副词+情绪词」命中 ≥ 3 次才报，且只在含命中的段落上定位。 */
function collectEmotionItems(index) {
  const items = [];
  const { paras } = index;
  const perPara = [];
  let total = 0;
  for (const p of paras) {
    let count = 0;
    const re = new RegExp(EMOTION_DIRECT_RE.source, "g");
    let m;
    while ((m = re.exec(p.text)) !== null) {
      count += 1;
      if (re.lastIndex === m.index) re.lastIndex += 1; // 防零宽死循环（词表不会命中零宽，纯保险）
    }
    if (count > 0) { perPara.push({ p, count }); total += count; }
  }
  if (total < EMOTION_DIRECT_MIN_HITS) return items; // v5.0.0：低于阈值视为正常行文，不报
  perPara.sort((a, b) => b.count - a.count || a.p.lineStart - b.p.lineStart);
  for (const h of perPara.slice(0, 2)) {
    items.push(makeItem(
      "情感过直",
      "emotion:direct",
      { lineStart: h.p.lineStart, lineEnd: h.p.lineEnd, excerpt: h.p.text.slice(0, 80) },
      "情绪直陈 " + h.count + " 处（全章 " + total + " 处）",
      "",
      "",
      3,
      2,
      "这段把情绪直接说出来了（程度副词+情绪词）。改成用具体动作、身体反应或环境细节去承载同一种情绪，" +
      "让读者自己读出来；全章这类直陈共 " + total + " 处，建议一并压到 1 处以内。"
    ));
  }
  return items;
}

/** v5.0.0：衔接缺失——直接复用 detectChapterBridge（上一章 → 本章）的候选，转成 items。
 *  v6.3.0（缺陷清单 #48）：改为回传 { items, checked, reason }——「检查没做」必须能被 verify 区分出来，
 *  否则上一次的衔接待办会在本章衔接检查失败时被误判成「已解决」。 */
async function collectBridgeItems(root, book, chapters, target, index, exec) {
  const items = [];
  const ti = chapters.findIndex((c) => c.file === target.file);
  if (ti <= 0) return { items, checked: false, reason: "本章是全书第一章，没有上一章可比对" }; // 第一章无可比对对象
  const prev = chapters[ti - 1];
  let checked = true;
  let skipReason = "";
  let cands = [];
  try {
    const rawCands = await detectChapterBridge(root, book, prev.file, target.file, exec);
    cands = Array.isArray(rawCands) ? rawCands : [];
  } catch (e) {
    if (isAbort(e)) throw e; // v5.0.0：取消不是"检查失败"，继续上抛（见 core.isAbort）
    // v8.2.0（#20）：检查本身失败只通过 checked=false + skipReason 上报给 skipScope，
    // 绝不把合成的「衔接·检查跳过」塞进 items（否则 verify 会报出伪造的 new 项）。
    checked = false;
    skipReason = "衔接检查执行失败：" + String(e?.message ?? e).slice(0, 120);
    cands = [];
  }
  const { rawLines } = index;
  for (const c of cands) {
    const ctype = String(c?.type ?? "衔接");
    const detail = String(c?.detail ?? "");
    // v8.2.0（#20）：detectChapterBridge 读取章节失败时会返回合成的「衔接·检查跳过」候选，
    // 必须识别为本域未检查（checked=false），绝不放进 items，避免 verify 误把旧衔接项判成 resolved 或把跳过本身报成 new。
    if (ctype.includes("检查跳过")) {
      checked = false;
      const reasonText = detail.trim();
      if (!skipReason) skipReason = reasonText || "衔接检查已跳过";
      continue;
    }
    // 候选详情里的「XXX」往往就是命中的词（如「三天后」或「三天后/一夜过去」），用它做精确行定位；取不到就退回全章层面
    // v8.2.0（#128）：多个命中词用 `/` 拼接时拆开后定位首次包含任一词的行
    const quoted = (detail.match(/「([^」]{1,12})」/) || [])[1] || "";
    const tokens = quoted ? quoted.split("/").map((t) => t.trim()).filter(Boolean) : [];
    let lineNo = 0;
    if (tokens.length === 1) {
      lineNo = firstLineContaining(rawLines, tokens[0]);
    } else if (tokens.length > 1) {
      for (let i = 0; i < rawLines.length; i += 1) {
        if (tokens.some((tok) => rawLines[i].includes(tok))) {
          lineNo = i + 1;
          break;
        }
      }
    }
    const severity = ctype.includes("时间跳跃") ? 4 : 3;
    const effort = ctype.includes("时间跳跃") || ctype.includes("时间过渡") || ctype.includes("钩子未接") ? 1 : 2;
    const direction = ctype.includes("时间跳跃")
      ? "在上一章结尾与本章开头之间补 1 句时间流逝/过渡（天色、季节、路程、状态的推移），不要把跳跃留给读者自行补全。"
      : ctype.includes("时间过渡")
        ? "软跳可接受：确认时间线读起来连贯即可，必要时补半句交代。"
        : ctype.includes("人物断线")
          ? "让上一章结尾在场的人物在本章开头有个承接动作或一句台词，再切到新场景。"
          : ctype.includes("语义距离")
            ? "本章开头补一句承上：点明与上一章结尾同一场景/同一情绪的接续关系。"
            : ctype.includes("钩子未接")
              ? "本章开头回应上一章结尾留下的悬念（哪怕只是人物提到它），确认是故意另起线再说明。"
              : "先排除读取/配置问题（章节文件、创作资料是否可读），再重跑衔接检查。";
    items.push(makeItem(
      "衔接缺失",
      "bridge:" + ctype,
      lineNo > 0 ? { lineStart: lineNo, lineEnd: lineNo, excerpt: lineExcerpt(rawLines, lineNo) } : { lineStart: 0, lineEnd: 0, excerpt: "" },
      ctype,
      "补过渡/承接句（1 句即可）",
      "",
      severity,
      effort,
      (detail.endsWith("。") || detail.endsWith("！") || detail.endsWith("？") ? detail : detail + "。") +
      (lineNo > 0 ? "" : "（该项没有可精确定位的行，属本章开头的整体衔接问题）") + direction
    ));
  }
  return { items, checked, reason: skipReason };
}

/** v5.0.0：从伏笔条目里取「最近一次提及」的章号（lastMentioned 存的是文件名，chapter 存登记时的章号）。 */
function plotMentionNumber(entry) {
  for (const raw of [entry?.lastMentioned, entry?.chapter]) {
    if (raw === void 0 || raw === null || String(raw).trim() === "") continue;
    const n = parseChapterNumber(String(raw));
    if (typeof n === "number" && isFinite(n)) return n;
  }
  return void 0;
}

/**
 * v5.0.0：伏笔未回收——openPlots 中「最近提及章号」距本章 ≥ PLOT_STALE_CHAPTERS(20) 章。
 * 无法解析章号（缺失/不是章号格式）的一律跳过：宁可漏报，也不把「距离未知」当成「超过阈值」。
 * 注意 readPlots 的条目没有 distance 字段（distance 是本模块按章号现推的派生量）。
 *
 * v6.3.0（缺陷清单 #51）：回传 { items, checked, reason }——旧实现只回数组，调用方**无法区分**
 * 「没有超过 20 章未回收的伏笔」与「这一项检查根本没做」（章号解析不出 / readPlots 抛错），
 * 于是 summary 对着「序章」也敢写「无超过 20 章未回收的伏笔」，而其余五类在跳过时都会 push 备注。
 */
async function collectPlotItems(root, book, target, opts) {
  const items = [];
  const threshold = Number.isInteger(opts?.plotStaleChapters) && opts.plotStaleChapters > 0 ? opts.plotStaleChapters : PLOT_STALE_CHAPTERS;
  const baseNum = typeof target.number === "number" ? target.number : void 0;
  if (typeof baseNum !== "number") return { items, checked: false, reason: "本章章号解析不出（序章/楔子/番外等），无法计算伏笔距离" };
  let entries = [];
  try {
    // v8.2.0（#21）：strict 读取——伏笔表损坏或读失败必须抛进 catch 触发 skipScope("plot")，
    // 防止 verifyFixPlan 把无法读取的旧伏笔项误判为 resolved。
    entries = await readPlots(root, book, { readOnly: true, strict: true });
  } catch (e) {
    if (isAbort(e)) throw e; // v5.0.0：取消上抛，不当作"伏笔表读不到"
    const why = e instanceof SyntaxError || e?.name === "SyntaxError"
      ? "文件内容不是合法 JSON（解析失败）"
      : String(e?.message ?? e).slice(0, 120);
    return { items, checked: false, reason: "伏笔表读取失败：" + why };
  }
  for (const entry of entries) {
    if (!entry || entry.status === "done") continue;
    const refNum = plotMentionNumber(entry);
    if (typeof refNum !== "number") continue;
    const distance = baseNum - refNum;
    if (distance < threshold) continue;
    const refLabel = String(entry.lastMentioned || entry.chapter || "第 " + refNum + " 章");
    const content = String(entry.content ?? "").replace(/\s+/g, " ").trim();
    const isHigh = entry.priority === "high";
    items.push(makeItem(
      "伏笔未回收",
      "plot:" + String(entry.id ?? content.slice(0, 12)),
      // v5.0.0：伏笔是跨章问题，正文里没有"哪一行"可指——按约定给 0/0，并在 hint 里说明是全章/跨章层面
      { lineStart: 0, lineEnd: 0, excerpt: "" },
      "未回收 " + distance + " 章（伏笔 #" + String(entry.id ?? "") + "，最近提及：" + refLabel + "）",
      "在近几章内回收或登记新进展",
      "",
      distance >= 40 || isHigh ? 4 : 3,
      3,
      "伏笔「" + content.slice(0, 40) + (content.length > 40 ? "…" : "") + "」自 " + refLabel + " 之后已过 " + distance +
      " 章仍未回收（阈值 " + threshold + " 章）。这是**跨章层面**的问题，正文里没有具体行可指——" +
      "请在本章或近 2 章内给它一个回收动作，或用 novel_plot update 登记本回收条件/新进展；确属长线伏笔可说明后忽略。"
    ));
  }
  return { items, checked: true, reason: "" };
}

// ─────────────────────────────────────────────────────────────────────────────
// v5.0.0 主计算
// ─────────────────────────────────────────────────────────────────────────────

/** v5.0.0：空/不可用结果（保持字段齐全，调用方无需分支）。 */
function emptyResult(book, chapterArg, planFile, summary, chapterMeta) {
  return {
    book,
    chapter: chapterMeta || { file: String(chapterArg ?? ""), number: null, title: "" },
    items: [],
    summary,
    planFile
  };
}

/**
 * v5.0.0：核心计算。persist=false（verifyFixPlan 用）时只算不落盘。
 * 返回 { book, chapter, items（严格 9 字段）, summary, planFile, notes,
 *        detectedItems（未截断的全量检出）, unavailableTypes,
 *        checkedScopes / skippedScopes（v6.3.0：本次真正执行过 / 被跳过的检查域，供 verify 判断能否下结论） }
 */
async function computeFixPlan(root, book, chapterArg, opts, exec, persist) {
  const o = opts && typeof opts === "object" ? opts : {};
  const safeBook = sanitizeSegment(book, "book");
  // v5.0.0：先用原参数算一个**回退**文件名（早退路径不落盘，这个路径只作提示文字）。
  const fallbackKey = chapterKeyOf(chapterArg);
  let chapterKey = fallbackKey;
  let planFile = planFilePath(root, safeBook, fallbackKey);
  const dir = bookDir(root, safeBook);

  let chapters;
  try {
    chapters = await scanChapters(dir);
  } catch (e) {
    // v5.0.0：目录读不到（书名打错/未建目录）不抛裸错，但 summary 必须说清楚，
    // 不能让它看起来像「本章没有问题」——那会让用户以为已经检查通过。
    const reason = String(e?.message ?? e).slice(0, 200);
    const why = "无法读取作品目录";
    // v6.3.0（#48）：早退路径要显式声明「六个检查域一个都没跑」，否则 verify 会把「没检查」当成「已解决」。
    return {
      ...emptyResult(safeBook, chapterArg, planFile, why + "，未做任何检查：" + reason),
      notes: [],
      checkedScopes: [],
      skippedScopes: allScopesSkipped(why)
    };
  }
  if (chapters.length === 0) {
    const why = "作品下还没有章节文件";
    return {
      ...emptyResult(safeBook, chapterArg, planFile, "作品「" + safeBook + "」下还没有章节文件（novels/" + safeBook + "/ 为空），无可检查内容。"),
      notes: [],
      checkedScopes: [],
      skippedScopes: allScopesSkipped(why)
    };
  }

  let target;
  try {
    target = findChapter(chapters, chapterArg);
  } catch (e) {
    // findChapter 在「同章号多文件」时会拒绝（v4.3.1 P0 行为）——照实透出，用户才能改名/指定文件名
    const why = "无法确定要检查哪一章（同章号多文件等原因）";
    return {
      ...emptyResult(safeBook, chapterArg, planFile, "无法确定要检查哪一章：" + String(e?.message ?? e).slice(0, 200)),
      notes: [],
      checkedScopes: [],
      skippedScopes: allScopesSkipped(why)
    };
  }
  if (!target) {
    return {
      ...emptyResult(
        safeBook,
        chapterArg,
        planFile,
        "在作品「" + safeBook + "」中找不到章节「" + chapterArg + "」（可用 novel_chapters 查看章节列表）。",
        { file: String(chapterArg), number: null, title: "" }
      ),
      notes: [],
      checkedScopes: [],
      skippedScopes: allScopesSkipped("找不到章节「" + String(chapterArg).slice(0, 60) + "」")
    };
  }

  const chapterMeta = { file: target.file, number: typeof target.number === "number" ? target.number : null, title: String(target.title ?? "") };
  // v5.0.0 修正：清单文件名改用**解析后的章文件**归一，而不是调用方原样传的 chapterArg。
  // chapter="1" 与 chapter="第01章.md" 与 chapter="码头等船" 指向同一章；按原参数命名会落成多份清单，
  // 之后 verify/mark 换个写法就"看不到"刚生成的那一份（表现为清单神秘消失）。
  chapterKey = chapterKeyOf(target.file);
  planFile = planFilePath(root, safeBook, chapterKey);
  const targetText = await readTextFile(join(dir, target.file), exec);
  // v6.5.5：基线范围走单一裁决点（按全书 / 按用户选中的部分章）。
  // 先对磁盘章节列表做一次范围裁决，保留「真缺失（已改名/删除）」口径供下方 custom 文案与回退原因区分；
  // 再先读入全部非目标章并用 metricChaptersCached 滤出 ≥40 字可测量章集合传入 resolveBaselineScope，
  // 防止 custom 仅选中 <40 字短章时误判为有效选集后测量为空却未回退全书（#10）。
  const diskScopeInfo = await resolveBaselineScope(root, safeBook, chapters, target.file, exec);
  const nonTargetChapters = chapters.filter((c) => c.file !== target.file);
  const allOtherTexts = [];
  const failedFiles = new Set();
  for (const ch of nonTargetChapters) {
    try {
      allOtherTexts.push({ file: ch.file, text: await readTextFile(join(dir, ch.file), exec) });
    } catch (e) {
      if (isAbort(e)) throw e; // v5.0.0：取消上抛，不当作"单章读失败"
      // v5.0.0：单章读失败不拖垮整次计算（该章不参与基线，summary 里披露数量差）
      failedFiles.add(ch.file);
    }
  }
  let baselineScopeInfo = diskScopeInfo;
  const diskFileSet = new Set(diskScopeInfo.items.map((c) => c.file));
  let baselineChapters = allOtherTexts.filter((ch) => diskFileSet.has(ch.file));
  let baselineReadFailed = diskScopeInfo.items.filter((ch) => failedFiles.has(ch.file)).length;

  const index = buildParagraphIndex(targetText);
  const notes = [];
  const items = [];
  // v6.3.0（#48）：本次「真正执行过」与「被跳过（含原因）」的检查域。
  // verify 靠它区分「检查过且没检出」与「根本没检查」——后者不许判成 resolved。
  const checkedScopes = new Set();
  const skippedScopes = [];
  const markScope = (key) => {
    checkedScopes.add(key);
    const at = skippedScopes.findIndex((s) => s.key === key);
    if (at >= 0) skippedScopes.splice(at, 1);
  };
  const skipScope = (key, reason) => {
    if (checkedScopes.has(key) || skippedScopes.some((s) => s.key === key)) return;
    skippedScopes.push({ key, label: CHECK_SCOPES[key], reason });
  };
  // v5.0.0：章节正文过短（空章/占位章）不做指标类判定——空文本的六维全是 0，与基线一比必然"处处出带"，
  // 报出来是纯噪声（"全章 complexity 0"对作者毫无行动价值）。
  const tooShort = targetText.trim().length < MIN_PARA_CHARS;

  // ① 指标类（句式偏离 / 抽象度过高 / 留白异常）
  let judge = null;
  let baseline = null;
  let sceneBand = null;
  let tol = {};
  // v6.3.0（#53）：真正参与基线的章数 = excluding.length（computeBaseline 会丢掉「不足 40 字」的章）。
  // 旧实现 summary 用的是 baselineChapters.length（**读盘成功**的章数），与 MIN_BASELINE_CHAPTERS 判定、
  // buildTolerance 的 sampleCount 口径不一致——同一事实在同一函数里有三个数。
  let baselineMeasured = 0;
  try {
    const allCh = allOtherTexts.concat([{ file: target.file, text: targetText }]);
    const allPerCh = await metricChaptersCached(root, safeBook, allCh, { readOnly: true });
    const measurablePool = allPerCh.filter((pc) => pc.file !== target.file);
    baselineScopeInfo = await resolveBaselineScope(root, safeBook, measurablePool, target.file, exec);
    const excluding = baselineScopeInfo.items;
    const effectiveFiles = new Set(excluding.map((pc) => pc.file));
    baselineChapters = allOtherTexts.filter((ch) => effectiveFiles.has(ch.file));
    const candidateChapters = baselineScopeInfo.mode === "custom" ? diskScopeInfo.items : nonTargetChapters;
    baselineReadFailed = candidateChapters.filter((ch) => failedFiles.has(ch.file)).length;
    baselineMeasured = excluding.length;
    if (tooShort) {
      const why = "本章正文不足 " + MIN_PARA_CHARS + " 字";
      notes.push(why + "，指标类检查已跳过");
      skipScope("metrics", why);
    } else if (excluding.length >= MIN_BASELINE_CHAPTERS) {
      const enrichedExcluding = enrichPerChapterScenes(excluding, allOtherTexts);
      const targetMetrics = measureStyleMetrics(targetText).metrics;
      const scenePick = selectSceneBaseline({ text: targetText, metrics: targetMetrics }, enrichedExcluding);
      baseline = scenePick.baseline;
      sceneBand = {
        band: scenePick.band,
        label: scenePick.label,
        ...(typeof scenePick.conflictDensity === "number" ? { conflictDensity: scenePick.conflictDensity } : {}),
        usedSceneBand: scenePick.usedSceneBand,
        peerCount: scenePick.peerCount,
        chapterCount: scenePick.chapterCount,
        note: scenePick.note
      };
      let stateTolerance = null;
      try {
        const st = await readSentenceState();
        stateTolerance = st && typeof st.styleTolerance === "object" ? st.styleTolerance : null;
      } catch { stateTolerance = null; }
      tol = buildTolerance(baseline, scenePick.items.length, o, stateTolerance);
      judge = judgeAgainstBaseline(targetMetrics, baseline, tol);
      markScope("metrics");
    } else if (excluding.length === 0) {
      // v6.3.0（#48/#53）：区分「全书只有本章」与「其余章都不可测量」——后者不是"没有基线"，
      // 而是基线章读不到/过短，说成「本章是全书唯一可测量的章节」会掩盖读取失败。
      const why = candidateChapters.length === 0
        ? "本章是全书唯一可测量的章节"
        : "全书其余 " + candidateChapters.length + " 章都没有可测量的正文（不足 " + MIN_PARA_CHARS + " 字或读取失败）";
      notes.push("无基线：" + why + "，指标类检查已跳过");
      skipScope("metrics", why);
    } else {
      const why = "基线只有 " + excluding.length + " 章（至少需要 " + MIN_BASELINE_CHAPTERS + " 章），无法估计作者自身波动";
      notes.push(why + "，指标类检查已跳过");
      skipScope("metrics", why);
    }
  } catch (e) {
    if (isAbort(e)) throw e;
    const why = "六维测量失败：" + String(e?.message ?? e).slice(0, 80);
    notes.push(why + "，指标类检查已跳过");
    skipScope("metrics", why);
  }
  // v5.0.0 注释原本写「summary 里披露数量差」，但此前没有任何地方真的披露——补上（#53 同族：别让数字悄悄消失）。
  if (baselineReadFailed > 0) notes.push("有 " + baselineReadFailed + " 章基线正文读取失败，未参与基线计算");

  let anchors = [];
  if (baseline) {
    try {
      const pkg = await buildStyleAnchorPackage(root, safeBook, baselineChapters, exec, baselineChapters);
      anchors = Array.isArray(pkg?.anchors) ? pkg.anchors : [];
    } catch (e) {
      if (isAbort(e)) throw e; // v5.0.0：取消上抛（锚段要逐章读正文，是取消最常打到的位置）
      anchors = [];
    } // 锚段失败不影响判定
  }

  items.push(...collectMetricItems(judge, baseline, tol, index, anchors, notes));

  // ② 设定表相关（禁用词 / 语用不符）——无设定表整类跳过（不做默认词表兜底，避免误报）
  let settings = null;
  let settingsFailed = false;
  try {
    settings = await readSettings(root, safeBook, { strict: true });
  } catch (e) {
    if (isAbort(e)) throw e;
    settingsFailed = true;
    notes.push("设定表读取失败，禁用词与语用检查已跳过：" + String(e?.message ?? e).slice(0, 120));
    skipScope("banned", "设定表读取失败");
    skipScope("pragmatic", "设定表读取失败");
  }
  // v6.4.0（P0-4 补齐）：词源改由 core.resolveStyleRule **单点裁决**。
  //
  // 此前这里（worldviewRules + collectBannedItems 自带一套取值逻辑）是**第三个独立词源**，
  // 而且**没有默认表兜底**——独立验证子代理实测：同一本只登记 basis 的欧式书，
  // 开写包注入 69 个禁词、novel_continuity_check 报出「掌柜」，
  // 而**改稿台**却写「未登记 worldview 禁用词表，禁用词检查已跳过」且一条禁词都不报。
  // 也就是说：用户写完一章调「改稿台」时，中式禁词这条防线是**缺的**——而这正是最该拦住它的场合。
  //
  // 适配方式：把 resolveStyleRule 的裁决结果包成两个下游函数认识的形状，不动它们的内部实现；
  // 语用规范取**合并全部条目**的结果（旧版只取单条，后登记的会遮蔽先登记的）。
  //
  // v7.3.3 修（#2）：settingsFailed 时必须**整类跳过**，不能再调 resolveStyleRule。
  // 旧实现在设定表读失败后仍把 `settings = null` 传下去，而 resolveStyleRule(null) 会回落到
  // 默认文化基准（非空词表，例如欧式表的「掌柜」），于是 bannedEntry/speechEntry 非空：
  // collectBannedItems 照样跑 → markScope("banned") 把上面 skipScope 刚登记的 banned 从 skippedScopes
  // 里**移除**。结果 summary 的 notes 说「已跳过」、检查域却算「查过了」，还产出可能误报的待办
  // （基准是猜出来的，不是这本书登记的）。现在直接不建这两个 entry、不调 markScope、不产生 items，
  // 只保留「已跳过」披露；unavailableTypes 仍在末尾登记这两类供 verify 判定「无法复测」。
  const styleRule = settingsFailed ? null : resolveStyleRule(settings, [index.text ?? index.rawLines.join("\n")], { root, book: safeBook });
  const bannedEntry = styleRule && styleRule.bannedWords.length > 0
    ? { name: styleRule.cultureName, bannedWords: styleRule.bannedWords, recommended: styleRule.recommended }
    : null;
  const speechEntry = styleRule && styleRule.speechStyle
    ? { name: styleRule.speechCultureName, speechStyle: styleRule.speechStyle }
    : null;
  // v6.5.0：字面类（禁用词 / 客套禁词）被**邻接守卫整词挡掉**的词要披露——
  // 「少报了几个词」不能是静默行为（同本文件「跳过必须双向披露」的纪律，也与审计的 guardNote 同口径）。
  const literalStat = { guardedWords: [] };
  if (bannedEntry) {
    items.push(...collectBannedItems(bannedEntry, index, literalStat));
    markScope("banned");
  } else if (!settingsFailed) {
    // 词表为空 = 这一类**没检查**，不是「检查过、没问题」。
    // v6.4.0：文案跟随实际生效的基准（旧版一律说"未登记 worldview"，而空表也可能来自
    // 「显式登记 bannedWords: []」或「现代都市基准无文化禁用词」）。
    notes.push("当前文化基准「" + styleRule.cultureName + "」的禁用词表为空，禁用词检查已跳过");
    skipScope("banned", "禁用词表为空");
  }
  if (speechEntry) {
    items.push(...collectPragmaticItems(speechEntry, index, literalStat));
    markScope("pragmatic");
  } else if (!settingsFailed) {
    notes.push("未登记 worldview.speechStyle，语用检查已跳过");
    skipScope("pragmatic", "未登记 worldview.speechStyle");
  }
  // v6.5.0：逐词静音（worldview.allowWords）也在这一层披露——静音是用户主动登记的行为，
  // 但"这次为什么没报那个词"必须能在 summary 里找到答案（否则会与"漏报"混为一谈）。
  // muted 是**真的从词表里滤掉**的词数（登记了但本就不在表里的词不计入），豁免表原样列出供核对。
  // v7.3.3 修（#2）：styleRule 在 settingsFailed 时为 null（见上），这里同步兜空。
  const mutedCount = styleRule ? Number(styleRule.sources?.muted ?? 0) : 0;
  const allowList = styleRule && Array.isArray(styleRule.allowedWords) ? styleRule.allowedWords : [];
  if (mutedCount > 0) {
    notes.push("已按本书用词豁免（worldview.allowWords）静音 " + mutedCount + " 个词；豁免表：" +
      allowList.slice(0, 8).join("、") + (allowList.length > 8 ? " 等 " + allowList.length + " 个" : ""));
  }
  if (literalStat.guardedWords.length > 0) {
    const show = literalStat.guardedWords.slice(0, 8).map((g) => "「" + g.word + "」(×" + g.guarded + ")").join("、");
    notes.push("有 " + literalStat.guardedWords.length + " 个词的全部命中经邻接守卫判为相邻巧合（" + show +
      (literalStat.guardedWords.length > 8 ? " 等" : "") + "），未产生待办");
  }

  if (styleRule?.pack) {
    notes.push("生效题材包：" + styleRule.pack.name + "（" + styleRule.pack.id + "，来源：" + styleRule.pack.source + "）");
  }
  // ③ 情感过直（纯文本判定，不依赖设定表——只要正文读得到就真的判过）
  items.push(...collectEmotionItems(index));
  markScope("emotion");

  // ④ 衔接缺失（上一章 → 本章）
  const bridge = await collectBridgeItems(root, safeBook, chapters, target, index, exec);
  items.push(...bridge.items);
  if (bridge.checked) markScope("bridge");
  else {
    notes.push("衔接检查已跳过：" + bridge.reason);
    skipScope("bridge", bridge.reason);
  }

  // ⑤ 伏笔未回收
  const plotThreshold = Number.isInteger(o?.plotStaleChapters) && o.plotStaleChapters > 0 ? o.plotStaleChapters : PLOT_STALE_CHAPTERS;
  const plot = await collectPlotItems(root, safeBook, target, o);
  items.push(...plot.items);
  if (plot.checked) {
    markScope("plot");
    // v6.3.0（#51）：只有**真的检查过**才允许宣称「无超过 N 章未回收的伏笔」。
    if (plot.items.length === 0) notes.push("无超过 " + plotThreshold + " 章未回收的伏笔");
  } else {
    notes.push("伏笔检查已跳过：" + plot.reason);
    skipScope("plot", plot.reason);
  }

  // ⑤b v7.0.0（v2.1 模块 5）：网文 / AI 高频套话——审计侧**全量**扫描并给行号。
  // 生成侧（开写包）只给"类别模式描述"，绝不罗列原文：把套话原文逐字写进提示词，
  // 等于把那串 token 放进上下文，可能反过来提高它被写出来的概率（负样本诱发）。
  try {
    const chapterText = index.text ?? index.rawLines.join("\n");
    let slopState = o?.featState && typeof o.featState === "object" ? o.featState : null;
    if (!slopState) {
      try {
        slopState = await readSentenceState();
      } catch (e) {
        if (isAbort(e)) throw e;
        slopState = null;
      }
    }
    // v8.2.0（#22）：统一走 core.readBookCreationProfile 读取按书创作设定（settings 优先、兼容旧 state 回退）
    const slopBookProfile = await readBookCreationProfile(root, safeBook, {
      fallbackGlobal: true,
      state: slopState,
      ...(book !== safeBook ? { rawBook: book } : {})
    });
    const slop = scanSlop(chapterText, buildSlopExemptions(baselineChapters, {
      settings,
      genre: slopBookProfile ?? (typeof slopState?.creationProfile === "string" ? slopState.creationProfile : null),
      extraMuteCategories: styleRule?.pack?.slopMuteCategories
    }));
    const byCategory = new Map();
    for (const hit of slop.hits || []) {
      if (!byCategory.has(hit.category)) byCategory.set(hit.category, []);
      byCategory.get(hit.category).push(hit);
    }
    for (const [category, hits] of byCategory) {
      const lines = hits.map((h) => h.line).filter((n) => Number.isInteger(n) && n > 0);
      if (lines.length === 0) continue;
      const lineStart = Math.min(...lines);
      const lineEnd = Math.max(...lines);
      const where = lineStart === lineEnd ? "第 " + lineStart + " 行" : "第 " + lineStart + "-" + lineEnd + " 行";
      items.push(makeItem(
        "AI套话",
        category,
        { lineStart, lineEnd, excerpt: String(hits[0].text ?? "").slice(0, 80) },
        // v7.0.0 修正（缺陷 #22）：把**类别**写进 current（落盘后仍可读回），供 issueIdentity 生成稳定指纹。
        // 旧指纹用 hits[0].text（第一处命中原文）：作者改掉第一处，新清单里 hits[0] 换成后面那处 →
        // 同一类套话被拆成「旧项已解决 + 新项新检出」，待办连续性直接断掉。
        // 类别键必须放在最前、用固定格式，issueIdentity 用 /^类别：([a-z_]+)/ 取回。
        "类别：" + category + "（" + (SLOP_CATEGORIES[category] ?? category) + "）｜命中 " + hits.length + " 处（位置：" + where + "）",
        "0 处",
        "这类句式是网文与 AI 写作的高频陈词，读者一眼出戏（原著作者真惯用的词条已在生成侧豁免，这里只列旁白里的）",
        2 + Math.min(3, hits.length),
        1,
        String(hits[0].hint ?? "") + "。只改这几处，不要整章重写"
      ));
    }
    if (byCategory.size === 0) notes.push("未检出网文 / AI 高频套话");
    markScope("slop");
  } catch (e) {
    // v7.3.1 修（#33）：本文件头 L22 的硬规则是「任何 catch 降级分支都要先放行 AbortError」。
    // 这一处是漏网的：当前 scanSlop/buildSlopExemptions 是同步纯函数、取消暂不可达，属一致性缺口；
    // 路径一旦异步化（例如豁免表改成按章读盘），不先放行就会把"用户取消"伪装成"套话扫描失败，已跳过"。
    if (isAbort(e)) throw e;
    notes.push("套话扫描已跳过：" + String(e?.message ?? e).slice(0, 100));
    skipScope("slop", "套话扫描失败");
  }

  // ⑤b2 v8.3.0：句式同构与密集并列（纯规则、零 IO、对白静音、按书文风豁免）
  const skippedCadenceKinds = [];
  try {
    const chapterText = index.text ?? index.rawLines.join("\n");
    const res = scanCadenceMonotony(chapterText);
    let exemptTriple = false;
    let exemptEnum = false;
    if (Array.isArray(baselineChapters) && baselineChapters.length >= 2) {
      let baseTriples = 0;
      let baseEnums = 0;
      for (const ch of baselineChapters) {
        const bRes = scanCadenceMonotony(ch?.text ?? "");
        baseTriples += bRes.triples.length;
        baseEnums += bRes.denseEnums.length;
      }
      if (baseTriples / baselineChapters.length >= 1.0) exemptTriple = true;
      if (baseEnums / baselineChapters.length >= 2.0) exemptEnum = true;
    }
    if (exemptTriple && res.triples.length >= 1) {
      const reason = "本书基线章常写连排同构句式，句式同构检查已按作者文风豁免";
      notes.push(reason);
      skippedCadenceKinds.push({ kind: "cadence_triple", reason });
    }
    if (exemptEnum && res.denseEnums.length >= 2) {
      const reason = "本书基线章常写顿号并列铺陈，密集并列检查已按作者文风豁免";
      notes.push(reason);
      skippedCadenceKinds.push({ kind: "cadence_enum", reason });
    }
    if (!exemptTriple && res.triples.length >= 1) {
      const first = res.triples[0];
      const last = res.triples[res.triples.length - 1];
      const lineSet = new Set();
      for (const t of res.triples) {
        if (Number.isInteger(t.lineStart) && Number.isInteger(t.lineEnd) && t.lineStart > 0 && t.lineEnd >= t.lineStart) {
          for (let ln = t.lineStart; ln <= t.lineEnd; ln += 1) lineSet.add(ln);
        }
      }
      const lineStart = Math.min(...res.triples.map((t) => t.lineStart));
      const lineEnd = Math.max(...res.triples.map((t) => t.lineEnd));
      const where = formatLineRanges(mergeLineRanges([...lineSet])) ||
        (first.lineStart === last.lineEnd ? "第 " + first.lineStart + " 行" : "第 " + first.lineStart + "-" + last.lineEnd + " 行");
      items.push(makeItem(
        "句式单调",
        "cadence_triple",
        { lineStart, lineEnd, excerpt: first.excerpt },
        "类型：cadence_triple｜连续三句高度同构 " + res.triples.length + " 处（位置：" + where + "）",
        "打散其中一句的句法骨架",
        "",
        res.triples.length >= 2 ? 3 : 2,
        2,
        "连续三句骨架雷同：打散其中一句（合并、拆短或换主语起手），保留原文事实与限定词，不要整段重写。若属刻意修辞/排比可标 skip 保留。"
      ));
    }
    if (!exemptEnum && res.denseEnums.length >= 2) {
      const first = res.denseEnums[0];
      const lines = [...new Set(res.denseEnums.map((e) => e.line).filter((n) => Number.isInteger(n) && n > 0))];
      const minLine = Math.min(...lines);
      const maxLine = Math.max(...lines);
      const where = formatLineRanges(mergeLineRanges(lines)) ||
        (minLine === maxLine ? "第 " + minLine + " 行" : "第 " + minLine + "-" + maxLine + " 行");
      items.push(makeItem(
        "句式单调",
        "cadence_enum",
        { lineStart: minLine, lineEnd: maxLine, excerpt: first.clause },
        "类型：cadence_enum｜单分句顿号密集并列（≥4项）" + res.denseEnums.length + " 处（位置：" + where + "）",
        "压到 1 处以内，避免连排罗列",
        "",
        res.denseEnums.length >= 4 ? 3 : 2,
        2,
        "多处单分句连续顿号并列（≥4项）：能收拢就收拢，需保留时拆出其中一项换动作承接。物品清单或刻意铺陈可标 skip 保留。"
      ));
    }
    markScope("cadence");
  } catch (e) {
    if (isAbort(e)) throw e;
    notes.push("句式同构检测已跳过：" + String(e?.message ?? e).slice(0, 100));
    skipScope("cadence", "句式同构检测失败");
  }

  // ⑤c v7.0.0（v2.1 Phase 2）：向量审计——**只在改稿台跑**。
  // 单块 150 字嵌入约 47ms（万字章 3~5 秒），放进 brief / new_chapter / 常规 style_check 会拖垮高频路径；
  // 这里还是"用户主动改稿"的场景，多几秒可接受。开关关掉或引擎不可用时明确跳过并披露。
  let skippedOutlineClauses = [];
  try {
    const st = await readSentenceState();
    const chapterText = index.text ?? index.rawLines.join("\n");
    const chapterNo = target && typeof target.number === "number" ? target.number : parseChapterNumber(target?.file);
    if (!semanticFeatureEnabled(st)) {
      // 两个域都要标：总闸关掉时它们是一起没跑，不能让 verify 误以为"跑过且已解决"
      skipScope("vector_loop", "语义嵌入功能已关闭");
      skipScope("vector_outline", "语义嵌入功能已关闭");
      notes.push("向量审计已跳过：语义嵌入功能已关闭（features.semanticEmbedding）");
    } else {
      // v8.2.0（#69）：verifyFixPlan（persist === false）只读复测时透传 readOnly: true，绝不创建或写入 cache.sqlite
      const vectorOpts = root ? { root, readOnly: persist === false } : undefined;
      const loopRes = await detectSemanticLoop(chapterText, vectorOpts);
      if (!loopRes.checked) {
        skipScope("vector_loop", loopRes.reason || "向量审计不可用");
        notes.push("原地打转检测已跳过：" + (loopRes.reason || "不可用"));
      } else {
        for (const loop of loopRes.loops) {
          items.push(makeItem(
            "原地打转",
            "loop-" + loop.fromBlock,
            { lineStart: loop.lineFrom, lineEnd: loop.lineTo, excerpt: loop.excerpt },
            "第 " + loop.fromBlock + "-" + loop.toBlock + " 块语义高度雷同（余弦 " + loop.sim + "，章内 z=" + loop.z + "，新词占比 " + loop.novelty + "）",
            "同一处境不要连写三遍：合并，或让其中一段真的发生推进",
            "",
            3,
            3,
            "把这几段并成一段，或让其中一段发生实际变化（有人进来 / 决定改变 / 信息被揭示）。只改这一处，不要整章重写"
          ));
        }
        if (loopRes.loops.length === 0) notes.push("未检出语义原地打转");
        markScope("vector_loop");
      }
      const outlineRes = await readOutlineDirection(root, safeBook, chapterNo, exec);
      if (outlineRes.error !== "") {
        // v8.2.0（#67）：非 ENOENT 读取失败单独进 skipScope，不谎报「未找到大纲方向行」
        skipScope("vector_outline", outlineRes.error);
        notes.push("大纲兑现核对已跳过：" + outlineRes.error);
      } else if (outlineRes.direction !== "") {
        const fulfil = await checkOutlineFulfillment(outlineRes.direction, chapterText, vectorOpts);
        if (!fulfil.checked) {
          skipScope("vector_outline", fulfil.reason || "不可用");
          notes.push("大纲兑现核对已跳过：" + (fulfil.reason || "不可用"));
        } else {
          for (const miss of fulfil.unfulfilled) {
            items.push(makeItem(
              "大纲漏写",
              "miss-" + createHash("sha1").update(miss.clause).digest("hex").slice(0, 8),
              // v7.0.0 修正（缺陷 #23）：全章属性用**固定 0/0**，不再绑 `rawLines.length`。
              // 旧版 lineEnd = 全章行数 → 作者增删一个空行，id 里的 Hash 就变，复测对不上同一子句。
              // 0/0 是本文件对「跨章/全章层面」的统一约定（伏笔未回收、衔接整体、指标全章同类），
              // 相应地 excerpt 必须为空、hint 必须写明「全章层面」（见 test/e2e-test.mjs 的 0/0 契约）；
              // 子句原文仍由 current 携带，并用于 issueIdentity 的兜底指纹。
              { lineStart: 0, lineEnd: 0, excerpt: "" },
              "大纲节点「" + miss.clause.slice(0, 20) + "」未检出对应段落（最高相似度 " + miss.bestSim + "）",
              "让这条大纲有落点",
              "",
              4,
              3,
              "**全章层面**：先确认是不是真的漏写：确属漏写就补一段把它落地；确属大纲过时就回去改大纲。不要为了迎合这条去硬塞"
            ));
          }
          // v7.0.0 修正（缺陷 #7）：查询向量推理失败的子句**没有判定**，既不能报漏写、也不能说"已兑现"。
          // v8.2.0（#23）：记录未判定的子句给 verifyFixPlan，复测时匹配到的旧「大纲漏写」项按无法复测处理（pending），绝不误判 resolved。
          const skippedClauses = Array.isArray(fulfil.skipped) ? fulfil.skipped : [];
          skippedOutlineClauses = skippedClauses
            .filter((s) => s && typeof s.clause === "string" && s.clause.trim() !== "")
            .map((s) => ({
              clause: s.clause,
              id: makeItemId("大纲漏写", "miss-" + createHash("sha1").update(s.clause).digest("hex").slice(0, 8), 0, 0),
              identity: "outline:" + s.clause.slice(0, 20),
              reason: String(s.reason ?? "查询向量推理失败")
            }));
          if (skippedClauses.length > 0) {
            notes.push("有 " + skippedClauses.length + " 条大纲子句因查询向量推理失败未判定（**不计入大纲漏写**）：" +
              skippedClauses.slice(0, 3).map((s) => "「" + String(s.clause).slice(0, 16) + "」").join("、") +
              (skippedClauses.length > 3 ? " 等" : ""));
          }
          if (fulfil.unfulfilled.length === 0 && skippedClauses.length === 0) notes.push("大纲节点均已兑现（" + fulfil.clauses + " 条）");
          markScope("vector_outline");
        }
      } else {
        // v7.0.0 修正（缺陷 #21）：没有方向行 = 大纲兑现这一域**本次没查**。
        // 旧版这里是空的：verify 找不到尚未解决的旧「大纲漏写」项、又没登记跳过，
        // 就把历史上的漏写判定直接改成 resolved（假绿）。没跑 ≠ 已解决。
        skipScope("vector_outline", "未找到本章大纲方向行");
      }
    }
  } catch (e) {
    if (isAbort(e)) throw e;
    notes.push("向量审计已跳过：" + String(e?.message ?? e).slice(0, 100));
    skipScope("vector_loop", "向量审计失败");
    skipScope("vector_outline", "向量审计失败");
  }

  // ⑥ 排序 + 截断
  const maxItems = Number.isInteger(o?.maxItems) && o.maxItems > 0 ? o.maxItems : DEFAULT_MAX_ITEMS;
  const sorted = sortItems(items);
  const kept = sorted.slice(0, maxItems);
  if (sorted.length > kept.length) notes.push("待办超过 " + maxItems + " 条，已按严重度从高到低截断 " + (sorted.length - kept.length) + " 条（清单上限固定，先处理保留下来的高优先级项）");

  // ⑦ 摘要（v8.2.0 #68：人工 done/skip 状态保留与 preservedCount 统计统一移至下方 withFileTx 锁内，避免并发读旧态并支持行号变动兜底）
  const counts = new Map();
  for (const it of kept) counts.set(it.type, (counts.get(it.type) || 0) + 1);
  const countText = [...counts.entries()].map(([t, n]) => t + " ×" + n).join("、");
  // v6.3.0（#53）：基线规模统一用「真正参与计算的章数」；本章过短时也要如实说明「基线在、只是本章没判」，
  // 不能一律显示「无基线」把「基线存在」这件事一起抹掉。
  // v6.5.5：范围文案随「按全书 / 按部分」变化——此前这里硬编码「全书除本章外的 N 章」，
  // 用户把基线改成"按部分"之后那句话就是假的（读取方与模型都会据此误判基线是什么）。
  // 注意仍用 baselineMeasured（**真正参与计算**的章数）而不是选中数：选中 12 章但 2 章正文过短时，
  // 实际只有 10 章进了 μ/σ，如实说 10 章才与判定口径一致。
  //
  // 独立复核代理指出两处披露缺口（已补）：
  //  ① 全部失效回退后 mode 变回 all，旧文案就只剩「全书除本章外的 N 章」——**用户看不出发生过回退**；
  //  ② 部分失效时也不说有几章没生效。两处都补进文案（与 core 的 scope 文案同结构）。
  // v6.5.5：回退**原因**由裁决点给出（`reason`），不再一律写「自定义选择已失效」——
  // 另一种原因是"选中的只有本章自身"，旧文案在那条路径上是**错话**（文档复核指出）。
  const fallbackWhy = diskScopeInfo.fellBack
    ? (diskScopeInfo.reason === "only-target"
      ? "选中的章只有本章自身，不能作为自己的基线"
      : "自定义选择已失效")
    : diskScopeInfo.missing > 0
      ? "自定义选中章均无法测量（已失效、读取失败或不足 " + MIN_PARA_CHARS + " 字）"
      : "自定义选中章均不足 " + MIN_PARA_CHARS + " 字或无法读取";
  const scopeText = (n) => baselineScopeInfo.mode === "custom"
    ? "自定义基线：可测 " + n + " 章（选中 " + baselineScopeInfo.selected + " 章" +
      (diskScopeInfo.missing > 0 ? "，其中 " + diskScopeInfo.missing + " 章已失效" : "") + "）"
    : "全书除本章外的 " + n + " 章" +
      (baselineScopeInfo.fellBack ? "（" + fallbackWhy + "，已回退全书）" : "");
  const baselineScope = baseline
    ? scopeText(baselineMeasured)
    : tooShort
      ? (baselineMeasured >= MIN_BASELINE_CHAPTERS
        ? scopeText(baselineMeasured) + "（本章正文过短，指标类未判定）"
        : "无基线（本章正文过短，指标类未判定）")
      : baselineMeasured === 0
        ? "无基线"
        : "基线不足（可测量基线仅 " + baselineMeasured + " 章，至少需要 " + MIN_BASELINE_CHAPTERS + " 章）";
  // v6.3.0（#48 同族）：0 项待办时若还有检查没执行，summary 必须点明——否则「未发现需要处理的项」
  // 读起来就是一句全绿结论，而实际有几类根本没查。
  const skippedNote = skippedScopes.length > 0 ? "（注意：本次有 " + skippedScopes.length + " 类检查未执行，见备注）" : "";
  const sceneNote = sceneBand ? "场景带：" + sceneBand.label + "（" + sceneBand.note + "）。" : "";
  const buildSummary = (preserved) => (kept.length === 0
    ? "改稿台：未发现需要处理的项（0 项待办）" + skippedNote + "。基线：" + baselineScope + "。"
    : "改稿台：共 " + kept.length + " 项待办（严重度降序 → 难度升序）。" + countText + "。基线：" + baselineScope + "。"
      + (preserved > 0 ? "其中 " + preserved + " 项此前已人工标记 done/skip（状态已保留）。" : ""))
    + sceneNote
    + (notes.length > 0 ? " 备注：" + notes.join("；") + "。" : "");
  let preservedCount = 0;
  let summary = buildSummary(preservedCount);

  const result = {
    book: safeBook,
    chapter: chapterMeta,
    items: kept,
    detectedItems: sorted,
    unavailableTypes: settingsFailed ? ["禁用词", "语用不符"] : [],
    checkedScopes: [...checkedScopes],
    skippedScopes,
    skippedOutlineClauses,
    skippedCadenceKinds,
    summary,
    planFile,
    notes,
    baselineScope,
    // v6.5.5：档位与文案一起返回（读取方可据此判断"是不是用户选了部分章"，
    // 而不用去解析 scope 文案的字符串形态）
    baselineMode: baselineScopeInfo.mode,
    ...(sceneBand ? { sceneBand } : {})
  };

  // ⑧ 落盘（保留人工 done/skip 状态；withFileTx + atomicWriteJson 保证并发安全）
  if (persist !== false) {
    try {
      await mkdir(dirname(planFile), { recursive: true });
      await withFileTx(planFile, async () => {
        const prev = await readPlanFile(planFile);
        const prevItems = prev?.items ?? [];
        const prevById = new Map(prevItems.map((it) => [it.id, it]));
        const matchedOld = new Array(kept.length).fill(null);
        const usedOldIds = new Set();
        // 第一轮：精确 id 匹配优先
        for (let i = 0; i < kept.length; i += 1) {
          const old = prevById.get(kept[i].id);
          if (old && !usedOldIds.has(old.id)) {
            matchedOld[i] = old;
            usedOldIds.add(old.id);
          }
        }
        // 第二轮（v8.2.0 #68）：行号变动导致 id 漂移时，按 type + issueIdentity 兜底保留人工 done/skip
        for (let i = 0; i < kept.length; i += 1) {
          if (matchedOld[i]) continue;
          const it = kept[i];
          const identity = issueIdentity(it);
          if (identity === "") continue;
          const old = prevItems.find((o) =>
            !usedOldIds.has(o.id) &&
            (o.state === "done" || o.state === "skip") &&
            o.type === it.type &&
            issueIdentity(o) === identity
          );
          if (old) {
            matchedOld[i] = old;
            usedOldIds.add(old.id);
          }
        }
        let inLockPreserved = 0;
        const records = kept.map((it, i) => {
          const old = matchedOld[i];
          const state = old && (old.state === "done" || old.state === "skip") ? old.state : "open";
          if (state !== "open") inLockPreserved += 1;
          return { ...it, state, stateAt: state === "open" ? null : (old?.stateAt ?? null) };
        });
        preservedCount = inLockPreserved;
        summary = buildSummary(preservedCount);
        result.summary = summary;
        await atomicWriteJson(planFile, {
          tool: "novel_fix_plan",
          version: PLUGIN_VERSION,
          book: safeBook,
          chapter: chapterMeta,
          chapterKey,
          generatedAt: new Date().toISOString(),
          baselineScope,
          summary,
          notes,
          // v6.3.0（缺陷清单 #49）：落盘文件只存被上限截断后的 items，verify 却拿未截断的 detectedItems 配对，
          // 于是被截断掉的尾部每次 verify 都被重新标成「新检出」（正文一字未改也恒为 N 项）。
          // 把「本次检出过的全部 id」一并落盘，verify 据此把这类条目视为已知、不计入 new。
          detectedIds: sorted.map((it) => it.id),
          items: records
        });
      });
    } catch (e) {
      const why = String(e?.message ?? e).slice(0, 120);
      notes.push("清单落盘失败：" + why + "（本次结果仅内存返回）");
      // v5.0.0 修正：落盘失败必须透出到 summary。summary 在上面（落盘之前）就已拼好，而 buildFixPlan
      // 只返回 book/chapter/items/summary/planFile —— 失败原因只进 notes 会被整条丢弃，
      // 调用方拿到的是「成功 + 一个并不存在的 planFile 路径」，要到后续 mark/verify 才暴露。
      result.summary = result.summary + "（注意：清单落盘失败，" + why + "；planFile 指向的文件不存在，verify/mark 将无法使用）";
    }
  }
  return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// v5.0.0 对外 API
// ─────────────────────────────────────────────────────────────────────────────

/**
 * v5.0.0：生成/刷新改稿清单。
 * @param {string} root 章节库根目录
 * @param {string} book 书名
 * @param {string} chapterArg 章节（章号/文件名/标题）
 * @param {object} [opts] { tolerance, maxItems, plotStaleChapters }
 * @param {object} [exec] 宿主执行上下文（转发 signal / cwd）
 * @returns {Promise<{book:string, chapter:{file:string,number:number|null,title:string}, items:Array, summary:string, planFile:string}>}
 */
export async function buildFixPlan(root, book, chapterArg, opts, exec) {
  const r = await computeFixPlan(root, book, chapterArg, opts, exec, true);
  // v6.5.5 修正：补 baselineScope / baselineMode——独立复核代理指出这两个键只落在内部 result 上，
  // 被这个只挑 5 个键的包装层丢掉，于是 schema 里声明的 baselineScope 从不产出（死字段），
  // 范围信息只能从 summary 那句「基线：…」里间接读到。显式字段对读取方（与模型）都更可靠。
  return {
    book: r.book,
    chapter: r.chapter,
    items: r.items,
    summary: r.summary,
    planFile: r.planFile,
    baselineScope: r.baselineScope,
    baselineMode: r.baselineMode,
    ...(r.sceneBand ? { sceneBand: r.sceneBand } : {})
  };
}

function issueIdentity(item) {
  const current = String(item?.current ?? "");
  const excerpt = String(item?.locate?.excerpt ?? "").trim();
  if (item?.type === "禁用词") {
    const word = /^命中「([^」]+)」/.exec(current)?.[1];
    return word ? "word:" + word : "";
  }
  if (item?.type === "语用不符") {
    // v8.2.0（#66）：仪式禁式按稳定模式串作指纹，避免修掉首处命中后因 sample 变化被拆成 resolved + new
    const ritualPattern = /^仪式禁式「.*?」（模式 \/(.+?)\/）\d+\s*处（位置：/.exec(current)?.[1];
    if (ritualPattern) return "仪式禁式:pattern:" + ritualPattern;
    const ritualReject = /^仪式禁式模式 \/(.+)\/ 未生效$/.exec(current)?.[1];
    if (ritualReject) return "仪式禁式模式:" + ritualReject;
    const match = /^(客套禁词|仪式禁式|称谓)「([^」]+)」/.exec(current);
    return match ? match[1] + ":" + match[2] : "";
  }
  const metric = /^([a-zA-Z]+)\s/.exec(current)?.[1];
  if (metric && Object.hasOwn(METRIC_DIRECTION, metric)) {
    const direction = String(item.hint ?? "").includes(METRIC_DIRECTION[metric].high) ? "high"
      : String(item.hint ?? "").includes(METRIC_DIRECTION[metric].low) ? "low" : "";
    return direction ? metric + ":" + direction + ":" + excerpt : "";
  }
  if (item?.type === "情感过直" && excerpt) return "emotion:" + excerpt;
  // v7.0.0 修正（缺陷 #22）：套话身份指纹必须基于**类别**，不能基于第一处命中原文。
  // 套话待办是按 category 归并的（一类一条），原文片段只是该类的代表；改掉第一处后片段会变成后面那处，
  // 用片段做指纹就会「旧项 resolved + 新项 new」。类别由 current 的固定前缀「类别：<key>」带回。
  if (item?.type === "AI套话") {
    const category = /^类别：([A-Za-z0-9_]+)/.exec(current)?.[1];
    return category ? "slop:" + category : "";
  }
  if (item?.type === "句式单调") {
    const kind = /^类型：([A-Za-z0-9_]+)/.exec(current)?.[1];
    return kind ? "cadence:" + kind : "";
  }
  // v7.0.0 修正（缺陷 #24）：`伏笔未回收` 此前**没有分支**，恒返回 "" → 第二轮兜底匹配永远配不上，
  // 旧清单项只要 id 变了（旧格式清单 / 条目标识变更）就直接被判 resolved。
  // 伏笔条目 id 不在公开字段里，优先从 current 的 `#xxx` 取；取不到时才用清单项自身的稳定 id
  // （它由 `plot:<伏笔条目 id>` + 0/0 定位派生）；两者都没有就返回 ""（不编造指纹）。
  if (item?.type === "伏笔未回收") {
    const plotId = /#([^\s（(，,]+)/.exec(current)?.[1];
    if (plotId) return "plot:" + plotId;
    return typeof item.id === "string" && item.id !== "" ? "plot:" + item.id : "";
  }
  // 大纲漏写是全章层面（locate 固定 0/0 → excerpt 为空），子句原文在 current 里：
  // 用「大纲节点「…」」做指纹，行号怎么变都认作同一条子句（#23 的 id 里已含子句哈希，这里是兜底）。
  if (item?.type === "大纲漏写") {
    const clause = /^大纲节点「([^」]+)」/.exec(current)?.[1];
    if (clause) return "outline:" + clause;
    return excerpt ? "v7:大纲漏写:" + excerpt : "";
  }
  // v7.0.0 修正（审查指出）：原地打转此前没有身份指纹，恒返回 ""，
  // 于是作者在章首多敲一个回车导致全文行号整体 +1 后，verify 会把同一问题判成
  // 「旧行号已解决 + 新行号新引入」——清单莫名其妙地同时出现 resolved 和 new。
  // 用**内容片段**做指纹（而不是行号）：行号变了、内容没变 → 仍然认作同一项。
  if (item?.type === "原地打转") {
    return excerpt ? "v7:" + item.type + ":" + excerpt : "";
  }
  if (item?.type === "衔接缺失" && excerpt) return "bridge:" + current + ":" + excerpt;
  return "";
}

/**
 * v5.0.0：对当前正文重算，并与上次落盘的清单逐项比对。
 * 匹配分两轮：① id 精确命中；② 仅对能从公开字段确认同一问题的条目兜底匹配。
 * 状态口径：resolved=该问题在当前正文中查不到了；pending=仍在；new=本次新检出。
 * 人工标记（done/skip）不改变判定，只写进 detail，避免"标了完成但问题还在"被静默吞掉。
 *
 * v6.3.0（缺陷清单 #48，高危）：旧实现把 `nowItems = []` 一律读成「检不出来了」，于是所有对不上的旧项
 * 都落进 resolved——而四条早退路径（目录读不到 / 无章节 / 章号重号 / 找不到目标章）返回的 items 恒为 []，
 * 正常路径里「正文过短」「基线不足」「设定表读不到」也不产指标类项。实测：plan 出 2 项 → 删掉该章文件 →
 * verify 输出「已解决 2 项 / 仍待处理 0 项」，与文件头「不误报是硬要求」直接相反。
 * 现在按**检查域**判定：某一域本次被跳过（或根本没跑）时，属于该域的旧项一律**不下结论**——
 * 状态保留 pending，detail 写明「无法复测」及原因，summary 单独披露且明确「不计入已解决」。
 *
 * 第四态说明：之所以复用 pending 而不是新增 unverified，是因为 novel_fix_plan 的 output schema
 * （lib/index.js 里 checked[].status 的 enum，且顶层与 checked[] 都是 additionalProperties:false）
 * 会拒收新枚举值，而 test/e2e-test.mjs 也把「落盘清单项只能是 resolved/pending」写成了断言；
 * 本文件内「无法复测 → pending + detail」本就是设定表失败分支既有的口径（core-regression-test 已锁定）。
 */
export async function verifyFixPlan(root, book, chapterArg, opts, exec) {
  // v5.0.0 修正：先算再读。computeFixPlan 返回的 planFile 用的是**已解析章文件**归一后的名字
  // （见 computeFixPlan 内注释），所以这里必须以它的返回值为准，否则
  // verify(chapter="码头等船") 会去读 plan(chapter="1") 没写过的那份文件，误报"尚未生成清单"。
  // v8.2.0（#22）：透传原始 book（与 buildFixPlan 同口径），供按书创作设定以 rawBook 兜底读取。
  const fresh = await computeFixPlan(root, book, chapterArg, opts, exec, false);
  const planFile = fresh.planFile;
  const saved = await readPlanFile(planFile);
  const oldItems = saved?.items ?? [];
  const nowItems = fresh.detectedItems ?? fresh.items ?? [];
  const unavailableTypes = new Set(fresh.unavailableTypes ?? []);
  const skippedScopes = Array.isArray(fresh.skippedScopes) ? fresh.skippedScopes : [];
  const skippedOutlineClauses = Array.isArray(fresh.skippedOutlineClauses) ? fresh.skippedOutlineClauses : [];
  const skippedCadenceKinds = Array.isArray(fresh.skippedCadenceKinds) ? fresh.skippedCadenceKinds : [];
  // v6.3.0（#48）：本次是否**一项检查都没做**（早退路径）。此时任何旧项都不能判成 resolved。
  const nothingChecked = (fresh.checkedScopes ?? []).length === 0;
  // detail 用短原因（取第一个跳过域的 reason），summary 用完整说明（fresh.summary 已讲清是哪种早退）。
  const shortWhy = String(skippedScopes[0]?.reason ?? "").trim();
  const fullWhy = String(fresh.summary ?? "").replace(/\s+/g, " ").trim();
  // v6.3.0（#49）：上次「检出过但被上限截断、没进清单」的 id —— 它们不是新检出。
  const prevDetectedIds = new Set(Array.isArray(saved?.detectedIds) ? saved.detectedIds : []);
  const nowById = new Map(nowItems.map((it) => [it.id, it]));
  const usedNow = new Set();
  const checked = [];
  // v6.3.0（#48）：无法复测的项单独计数——它们计在 pending 里，但不是「问题仍存在」，必须分开说。
  const unverifiedLabels = new Set();
  let unverifiable = 0;
  const markUnverifiable = (item) => {
    unverifiable += 1;
    const key = TYPE_SCOPE[item?.type];
    unverifiedLabels.add(nothingChecked ? "全部检查" : (CHECK_SCOPES[key] || String(item?.type ?? "未知类型")));
  };

  // 第一轮：id 精确命中
  const unmatchedOld = [];
  for (const o of oldItems) {
    if (nowById.has(o.id)) {
      usedNow.add(o.id);
      // v5.0.0 修正：人工标记必须在这里也显示。正文没动时 id 必然精确命中，第二轮（按 type 兜底）
      // 根本不会走到——旧实现只在第二轮拼 mark，于是"标了 done 但问题还在"在复测里看不出被标过。
      const marked = o.state === "done" || o.state === "skip" ? "（人工标记 " + o.state + "）" : "";
      checked.push({ id: o.id, type: o.type, status: "pending", detail: "问题仍存在：" + nowById.get(o.id).current + marked });
    } else {
      unmatchedOld.push(o);
    }
  }
  // 第二轮：仅对能从公开字段确认同一问题的条目兜底，避免同类新问题吞掉旧问题。
  for (const o of unmatchedOld) {
    const mark = o.state === "done" || o.state === "skip" ? "（人工标记 " + o.state + "）" : "";
    // ① 本次一项检查都没做（早退路径）→ 不下任何结论
    if (nothingChecked) {
      markUnverifiable(o);
      checked.push({
        id: o.id,
        type: o.type,
        status: "pending",
        detail: "本次复测未执行任何检查（" + (shortWhy || "见 summary") + "），无法判定该项是否已解决——状态保留为待处理，不能算已解决" + mark
      });
      continue;
    }
    // ② 设定表读取失败（既有口径，保留原文案）
    if (unavailableTypes.has(o.type)) {
      markUnverifiable(o);
      checked.push({
        id: o.id,
        type: o.type,
        status: "pending",
        detail: "设定表本次读取失败，无法复测该项；暂保留待处理状态，不能判定问题仍存在或已解决" + mark
      });
      continue;
    }
    // ③ 该条目所属的检查域本次被跳过（正文过短 / 无基线 / 未登记词表 / 章号解析不出 / 衔接检查失败…）
    const scopeKey = TYPE_SCOPE[o.type];
    const skip = scopeKey ? skippedScopes.find((s) => s.key === scopeKey) : null;
    if (skip) {
      markUnverifiable(o);
      checked.push({
        id: o.id,
        type: o.type,
        status: "pending",
        detail: "本次无法复测（" + skip.reason + "），不能判定该项是否已解决——状态保留为待处理，不计入已解决" + mark
      });
      continue;
    }
    // ③b v8.2.0（#23）：大纲兑现域整体跑通但该条子句因查询向量推理失败未判定时，同样按无法复测处理（pending）
    if (o.type === "大纲漏写" && skippedOutlineClauses.length > 0) {
      const oid = issueIdentity(o);
      const oExcerpt = String(o?.locate?.excerpt ?? "").trim();
      const skippedClause = skippedOutlineClauses.find((sc) =>
        sc.id === o.id ||
        (oid !== "" && oid === sc.identity) ||
        ((oid === "" || oid.startsWith("v7:大纲漏写:")) && oExcerpt !== "" && (sc.clause === oExcerpt || sc.clause.slice(0, 20) === oExcerpt.slice(0, 20)))
      );
      if (skippedClause) {
        markUnverifiable(o);
        checked.push({
          id: o.id,
          type: o.type,
          status: "pending",
          detail: "本次无法复测（大纲子句查询向量推理失败：" + skippedClause.reason + "），不能判定该项是否已解决——状态保留为待处理，不计入已解决" + mark
        });
        continue;
      }
    }
    // ③c v8.3.0（#33）：句式同构/密集并列按作者文风豁免时未复测正文，保留 pending 不误判 resolved
    if (o.type === "句式单调" && skippedCadenceKinds.length > 0) {
      const oid = issueIdentity(o);
      const skippedKind = skippedCadenceKinds.find((sc) => oid === "cadence:" + sc.kind);
      if (skippedKind) {
        markUnverifiable(o);
        checked.push({
          id: o.id,
          type: o.type,
          status: "pending",
          detail: "本次已按作者文风豁免（" + skippedKind.reason + "），未复测正文——状态保留为待处理，不计入已解决" + mark
        });
        continue;
      }
    }
    const cand = nowItems.find((n) =>
      !usedNow.has(n.id) &&
      n.type === o.type &&
      issueIdentity(n) !== "" && issueIdentity(n) === issueIdentity(o)
    );
    if (cand) {
      usedNow.add(cand.id);
      checked.push({
        id: o.id,
        type: o.type,
        status: "pending",
        detail: "问题仍存在（位置/数值已变化 → 现为第 " + (cand.locate?.lineStart ?? 0) + " 行：" + cand.current + "）" + mark
      });
    } else {
      checked.push({
        id: o.id,
        type: o.type,
        status: "resolved",
        detail: "当前正文中已检不出该问题（已修复或该处文本已改动）" + mark
      });
    }
  }
  // 第三轮：本次新增（#49：上次检出过、只是被清单上限截断的条目不算「新」）
  let beyondLimit = 0;
  for (const n of nowItems) {
    if (usedNow.has(n.id)) continue;
    if (prevDetectedIds.has(n.id)) { beyondLimit += 1; continue; }
    checked.push({ id: n.id, type: n.type, status: "new", detail: "本次新检出：" + n.current });
  }

  const resolved = checked.filter((c) => c.status === "resolved").length;
  const pending = checked.filter((c) => c.status === "pending").length;
  const added = checked.filter((c) => c.status === "new").length;
  const parts = [];
  if (nothingChecked) {
    // v6.3.0（#48）：这一支绝不能说成「已解决 0 项」——那是另一种假绿。
    parts.push("复测未能执行：本次一项检查都没做（" + (fullWhy || "原因见上") + "）"
      + (oldItems.length > 0 ? "。清单里的 " + oldItems.length + " 项均未复测——既不能算已解决，也不能算仍存在" : "")
      + (saved === null ? "。另外：未找到已落盘的改稿清单（" + planFile + "），请先调用 buildFixPlan 生成清单" : "") + "。");
  } else if (saved === null) {
    parts.push("未找到已落盘的改稿清单（" + planFile + "）——本次按当前正文现算：" + pending + " 项待办、" + added + " 项新检出。请先调用 buildFixPlan 生成清单。");
  } else {
    let line = "复测结果：已解决 " + resolved + " 项 / 仍待处理 " + pending + " 项 / 新检出 " + added + " 项。";
    if (unverifiable > 0) {
      line += "其中 " + unverifiable + " 项本次无法复测（" + [...unverifiedLabels].join("、") + "）——未做判定，**不计入已解决**，详情见各项 detail。";
    }
    if (beyondLimit > 0) {
      line += "另有 " + beyondLimit + " 项本次仍有检出、但上次就因清单上限未入清单，按「非新检出」处理（清单上限固定，请先清理既有高优待办或分批复测）。";
    }
    parts.push(line);
  }
  if (fresh.sceneBand) parts.push("场景带：" + fresh.sceneBand.label + "（" + fresh.sceneBand.note + "）。");
  const settingsNote = fresh.notes?.find((note) => note.startsWith("设定表读取失败"));
  if (settingsNote) parts.push("备注：" + settingsNote + "。");
  // v6.3.0（#48 附注 / #53）：其余降级说明也要透出——例如「基线章读不到」直接解释了
  // 为什么这一轮复测可能判不出东西，只留在 plan 的 summary 里等于没说。
  const degradedNote = fresh.notes?.find((note) => note.includes("基线正文读取失败"));
  if (degradedNote) parts.push("备注：" + degradedNote + "。");
  const cadenceExemptNotes = Array.isArray(fresh.notes)
    ? fresh.notes.filter((note) => note.includes("已按作者文风豁免"))
    : [];
  for (const cadenceNote of cadenceExemptNotes) parts.push("备注：" + cadenceNote + "。");
  const summary = parts.join(" ");

  return { book: fresh.book, chapter: saved?.chapter ?? fresh.chapter, checked, ...(fresh.sceneBand ? { sceneBand: fresh.sceneBand } : {}), summary };
}

/**
 * v5.0.0：人工标记单项状态（done=已改 / skip=跳过不改），写回清单文件。
 * @returns {Promise<{ok:boolean, item:object}>}
 */
export async function markFixItem(root, book, chapterArg, itemId, state) {
  if (state !== "done" && state !== "skip") {
    throw new Error('markFixItem 的 state 只能是 "done"（已改）或 "skip"（跳过不改），收到：' + String(state));
  }
  if (typeof itemId !== "string" || itemId.trim() === "") {
    throw new Error("markFixItem 的 itemId 不能为空（可用 buildFixPlan/verifyFixPlan 返回的 id）");
  }
  const safeBook = sanitizeSegment(book, "book");
  // v5.0.0 修正：与 buildFixPlan 同口径——把 chapterArg 解析成具体章文件后再归一，
  // 否则用"章标题"标记、用"章号"生成的清单会互相看不见。
  let chapterKey = chapterKeyOf(chapterArg);
  try {
    const chapters = await scanChapters(bookDir(root, safeBook));
    const t = findChapter(chapters, chapterArg);
    if (t && typeof t.file === "string" && t.file !== "") chapterKey = chapterKeyOf(t.file);
  } catch {
    // 目录读不到 / 章号重号：回退到归一化原参数（下面读不到清单会给出明确报错）
  }
  const planFile = planFilePath(root, safeBook, chapterKey);
  const id = itemId.trim();
  let savedItem = null;
  await withFileTx(planFile, async () => {
    const plan = await readPlanFile(planFile);
    if (!plan) {
      throw new Error("尚未生成改稿清单（" + planFile + "）——请先调用 buildFixPlan，再标记条目状态。");
    }
    const idx = plan.items.findIndex((it) => it && it.id === id);
    if (idx < 0) {
      throw new Error("改稿清单中找不到 itemId=\"" + id + "\"（清单共 " + plan.items.length + " 项，可能已重新生成）——请重新 buildFixPlan 后再标记。");
    }
    const at = new Date().toISOString();
    plan.items[idx] = { ...plan.items[idx], state, stateAt: at };
    plan.updatedAt = at;
    await atomicWriteJson(planFile, plan);
    savedItem = plan.items[idx];
  });
  return { ok: true, item: savedItem };
}


