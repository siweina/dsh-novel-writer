/**
 * dsh-novel-writer — lib/tools/style.js（句式分析、风格自检、风格画像与改稿台工具）
 */

import { mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { analyzeText, CATEGORY_LABELS, CATEGORY_ORDER, fingerprintSimilarity, styleDiffs } from "../analysis.js";
import { computeBaselineFromPerChapter, computeSceneBaselines, enrichPerChapterScenes, judgeAgainstBaseline, measureStyleMetrics, METRIC_LABELS, METRIC_ORDER, MIN_SCENE_BAND_CHAPTERS, selectSceneBaseline } from "../style-metrics.js";
import { compareExplicitness, measureExplicitness } from "../explicit.js";
import { buildFixPlan, verifyFixPlan, markFixItem } from "../fixplan.js";
import { buildAuditBrief, runAuditContracts, verifyAuditClaims } from "../audit.js";
import { buildSlopExemptions, scanSlop, SLOP_CATEGORIES, topSlopCategories } from "../lexicons/slop.js";
import * as embedding from "../embedding.js";
import { logEvent } from "../log.js";
import { assert, assertToolEnabled, atomicWriteJson, bookAnalysisCached, bookDir, buildStyleAnchorPackage, buildTolerance, CACHE_VERSION, cleanOutput, effectiveSentenceAnalysis, findChapter, isAbort, metricChaptersCached, noteRoot, novelDataDir, optionalInt, optionalString, readBookAllText, readBookCreationProfile, readSentenceState, readSettings, readTextFile, requiredString, resolveBaselineScope, resolveRoot, resolveStyleRule, sanitizeSegment, scanChapters, semanticFeatureEnabled } from "../core.js";
import { choice, dropNullDeep, pruneAnalysisReports, registerDispatchedTool, requireArgs } from "./shared.js";
import { renderContinuityCheck, runContinuityCheck } from "./continuity.js";

function registerNovelSentenceAnalysis(ctx, config) {
  ctx.tools.register({
    name: "_sentence_analysis",
    description: "客观句式分析：九类句式、转移模板、句长节奏、段落结构、风格指纹与细节密度。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        book: { type: "string" },
        chapter: { type: "string" },
        maxSentences: { type: "integer" },
        fresh: { type: "boolean" },
        brief: { type: "boolean" },
        root: { type: "string" }
      }
    },
    output: {
      schema: { type: "object", additionalProperties: true },
      render(_args, value) {
        const lines = ["<path>novels/" + value.book + "</path>", "<type>novel-style-analysis</type>", "<content>"];
        if (value.enabled === false) {
          lines.push(value.message || "句式模式分析当前已关闭；可用 novel_system(action=\"config\") 设置 enabled=true。");
        } else if (value.brief) lines.push(value.brief);
        else {
          const avg = value.lengths?.avg ?? value.avgSentenceLen ?? "-";
          const med = value.lengths?.median ?? "-";
          lines.push("范围：" + value.scope + "｜句子 " + (value.totalSentences ?? 0) + "｜平均句长 " + avg + "｜中位句长 " + med);
          lines.push("句式：" + (value.categories || []).map((c) => c.label + " " + c.count).join(" / "));
          lines.push("指纹：" + (value.fingerprint ?? ""));
          if (value.guidance) lines.push(value.guidance);
        }
        lines.push("</content>");
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_style");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const chapterArg = optionalString(args, "chapter");
      const maxSentences = optionalInt(args, "maxSentences", 100, 100000, 20000);
      const fresh = args?.fresh === true;
      const root = resolveRoot(config, args, exec);
      const state = await readSentenceState();
      const effective = effectiveSentenceAnalysis(config, state);
      const dir = bookDir(root, book);
      const chapters = await scanChapters(dir);
      assert(chapters.length > 0, `作品 "${book}" 下没有章节文件`);
      const selected = chapterArg === void 0 ? chapters : [findChapter(chapters, chapterArg)];
      assert(selected[0] !== void 0, `在作品 "${book}" 中找不到章节 "${chapterArg}"`);
      const scope = chapterArg === void 0 ? `全书 ${chapters.length} 章` : selected[0].file;
      if (!effective.enabled) {
        return { book, scope, enabled: false, totalChars: 0, totalSentences: 0, message: "句式模式分析当前已关闭；可用 novel_system(action=\"config\") 设置 enabled=true。" };
      }
      const chapterTexts = [];
      let text = "";
      for (const chapter of selected) {
        const part = await readTextFile(join(dir, chapter.file), exec);
        text += part.endsWith("\n") ? part : part + "\n";
        if (chapterArg === void 0) chapterTexts.push({ chapter: chapter.file, text: part });
      }
      const cacheDir = join(novelDataDir(root), "analysis");
      const cacheKey = createHash("sha1").update(book + "|" + scope + "|" + text + "|" + maxSentences).digest("hex").slice(0, 20);
      const reportFile = join(cacheDir, book + "-" + cacheKey + ".json");
      let result = null;
      let cache = "miss";
      if (!fresh) {
        try {
          const cached = JSON.parse(await readFile(reportFile, "utf8"));
          if (cached?.ver === CACHE_VERSION && cached?.lengths) { result = cached; cache = "hit"; }
        } catch { /* 缓存缺失或损坏：重算 */ }
      }
      if (!result) {
        const analysis = analyzeText(text, { maxSentences });
        const categories = CATEGORY_ORDER.map((type) => ({
          type,
          label: CATEGORY_LABELS[type],
          count: Math.round((analysis.ratios?.[type] ?? 0) * analysis.totalSentences),
          ratio: analysis.ratios?.[type] ?? 0
        }));
        result = {
          book, scope, enabled: true, autoAnalyze: effective.autoAnalyze,
          totalChars: analysis.totalChars ?? text.length,
          totalSentences: analysis.totalSentences,
          totalBlocks: analysis.totalBlocks,
          categories,
          lengths: analysis.sentenceLenStats,
          avgSentenceLen: analysis.avgSentenceLen,
          style: {
            dialogueRatio: analysis.dialogueRatio,
            shortSentenceRatio: analysis.sentenceLenStats?.shortRatio,
            longSentenceRatio: analysis.sentenceLenStats?.longRatio,
            avgSentenceLength: analysis.avgSentenceLen
          },
          sequence: analysis.sequence,
          fingerprint: analysis.fingerprint,
          density: analysis.density,
          caliber: analysis.caliber
        };
        try {
          await mkdir(cacheDir, { recursive: true });
          await atomicWriteJson(reportFile, { ...result, cachedAt: new Date().toISOString(), ver: CACHE_VERSION });
          await pruneAnalysisReports(cacheDir, book, "sentence");
        } catch { logEvent("cache", { book, file: reportFile, level: "warn", detail: "句式分析缓存写入失败（本次结果仍可用）" }); }
      }
      const lengths = result.lengths ?? {};
      const brief = args?.brief === true
        ? `${scope}：${result.totalSentences} 句，平均 ${lengths.avg ?? "-"} 字，中位 ${lengths.median ?? "-"} 字；短句 ${Math.round((lengths.shortRatio ?? 0) * 100)}%，长句 ${Math.round((lengths.longRatio ?? 0) * 100)}%。`
        : void 0;
      const { ver: _ver, cachedAt, ...clean } = result;
      return cleanOutput({ ...clean, book, scope, cache, reportFile, cachedAt: cachedAt ?? new Date().toISOString(), ...(brief ? { brief } : {}) });
    }
  });
}

function registerNovelStyleCheck(ctx, config) {
  ctx.tools.register({
    name: "_style_check",
    description: "风格自检：对比单章与全书指纹输出偏差（改稿用 fix_plan，全书画像用 style_report）。",
    parameters: {
      type: "object",
      properties: {
        book: { type: "string", description: "书名" },
        chapter: { type: "string", description: "章节" },
        root: { type: "string", description: "书库根" }
      },
      required: ["book", "chapter"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          chapter: { type: "string" },
          baselineScope: { type: "string" },
          // v6.5.5：基线范围档位（"all" = 按全书，"custom" = 按用户选中的部分章）。
          // 必须登记进 schema：本输出 additionalProperties:false，多返回一个字段会被严格校验的宿主整条拒收。
          baselineMode: { type: "string", enum: ["all", "custom"] },
          similarity: { type: "number" },
          verdict: { type: "string", enum: ["high", "medium", "low"] },
          diffs: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                dimension: { type: "string" },
                diff: { type: "number" },
                note: { type: "string" }
              },
              required: ["dimension", "diff", "note"]
            }
          },
          chapterFingerprint: { type: "string" },
          baselineFingerprint: { type: "string" },
          advice: { type: "string" },
          semantic: { type: "object", additionalProperties: true },
          // v3.0.0：文笔六维基线对照（enabled=false 时仅 note）
          metric: { type: "object", additionalProperties: true },
          // v3.8.0：跑偏时附原著锚段（对照修正用）
          fixAnchors: { type: "array", items: { type: "object", additionalProperties: false, properties: { label: { type: "string" }, text: { type: "string" } }, required: ["label", "text"] } },
          // v6.9.0：非净化模式的直白度对照（未开启时该键不存在）
          explicitness: { type: "object", additionalProperties: true, description: "{ chapter:{chars,total,per1000,dialogueRatio}, baseline:{...}, ratio, verdict, items:[{id,label,count,samples[]}], note }——只在非净化模式开启时输出" },
          // v7.0.0：陈词套话扫描（与改稿台同源，含参照集高频词与题材豁免；0 命中时省略）
          slop: { type: "object", additionalProperties: true, description: "v7.0.0 陈词套话扫描（与改稿台同源，含参照集高频词与题材豁免）：{ total, densityPer1000, topCategories[], byCategory }；0 命中时省略" }
        },
        required: ["book", "chapter", "baselineScope", "similarity", "verdict", "diffs", "chapterFingerprint", "baselineFingerprint", "advice", "semantic"]
      },
      render: (_args, value) => {
        const verdictLabel = value.verdict === "high" ? "高度一致" : value.verdict === "medium" ? "大体一致" : "偏离明显";
        const lines = [`<path>novels/${value.book}</path>`, "<type>novel-style-check</type>", "<content>", ""];
        lines.push(`检查章节: ${value.chapter}`);
        lines.push(`对比基线: ${value.baselineScope}`);
        lines.push(`风格相似度: ${(value.similarity * 100).toFixed(1)}% (${verdictLabel})`);
        if (value.diffs.length === 0) {
          lines.push("偏差: 无明显偏差");
        } else {
          lines.push("偏差清单:");
          for (const d of value.diffs) lines.push(`  - ${d.dimension}: ${d.note} (${d.diff > 0 ? "+" : ""}${d.diff})`);
        }
        if (value.semantic && value.semantic.note) lines.push(`语义对比: ${value.semantic.note}` + (typeof value.semantic.similarity === "number" ? `（${(value.semantic.similarity * 100).toFixed(1)}%）` : ""));
        if (value.semantic?.toneDrift) {
          const drift = value.semantic.toneDrift;
          lines.push("同书语义气质云：" + (drift.note || drift.summary || ("漂移 z=" + (drift.z ?? drift.robustZ ?? "?"))));
        }
        if (Array.isArray(value.fixAnchors) && value.fixAnchors.length > 0) {
          // v5.1.0（降本）：抬头从"逐句对比…只修跑偏部分"改为条件式——只有确实跑偏时才用锚段对照，
          // 且明确"改那几处"，避免模型把正常波动也当成必须修的偏差。
          lines.push("", "【对照参考·原著锚段】若确实跑偏（偏离明显或读起来别扭），可对照这几段原著的写法只调整那几处，不要整章重写：");
          for (const a of value.fixAnchors) lines.push("  [" + a.label + "] " + a.text);
        }
        lines.push(`本章指纹: ${value.chapterFingerprint}`);
        lines.push(`基线指纹: ${value.baselineFingerprint}`);
        // v3.0.0：文笔六维基线对照
        if (value.metric && value.metric.enabled) {
          const sb = value.metric.sceneBand;
          const baseHint = sb && sb.usedSceneBand ? "同类场景带基线" : "全书其他章基线";
          lines.push("", `文笔六维对照（μ=${baseHint}，±%为相对偏差）：`);
          if (sb) {
            lines.push(`  场景带识别：${sb.label}（${sb.note}）`);
          }
          for (const v of value.metric.verdicts || []) {
            const mark = v.status === "out" ? "⚠ 出带" : v.status === "warn" ? "△ 提醒" : "✓ 在带";
            // v4.3.0：μ=0 的维度按绝对尺度判定（devPct 为 null），单独表述，不打印 "null%"
            const devText = v.devPct === null || v.devPct === void 0
              ? "基线为 0，按绝对尺度判定"
              : (v.devPct > 0 ? "+" : "") + v.devPct + "%";
            lines.push(`  ${v.label}: 本章 ${v.value} vs 基线 ${v.mu}（${devText}，${mark}）`);
          }
          // v5.1.0（防僵化）：删掉句尾「——请对照基线修正后再续写」——它与同一份输出里的建议段自相矛盾
          // （建议段说"轻微出带属正常波动，不必逐项消除"）；模型会听更早、更硬的那半句，于是反复打磨。
          if (value.metric.outCount > 0) lines.push("  ⚠ " + value.metric.summary);
          // v4.3.0：即使没有出带维度，也要披露"因基线为 0 未做相对判定"的维度（旧版一律不打印）
          else if ((value.metric.skippedDims || []).length > 0) lines.push("  · " + value.metric.summary);
        } else if (value.metric && !value.metric.enabled) {
          lines.push("", "文笔六维对照: " + (value.metric.note || "不可用"));
        }
        // v6.9.0：非净化模式的直白度对照
        if (value.explicitness) {
          const ex = value.explicitness;
          lines.push("", "直白度对照（非净化模式，启发式：只数「把场面绕过去」的写法，不是质量评分）：");
          lines.push(`  本章 ${ex.chapter.per1000} 处/千字 vs 原著 ${ex.baseline.per1000} 处/千字 · 对话段落占比 ${Math.round(ex.chapter.dialogueRatio * 100)}% vs ${Math.round(ex.baseline.dialogueRatio * 100)}%`);
          for (const it of (ex.items || []).slice(0, 4)) {
            const sample = Array.isArray(it.samples) && it.samples.length > 0 ? "：" + it.samples[0] : "";
            lines.push(`  · ${it.label} × ${it.count}${sample}`);
          }
          lines.push("  " + ex.note);
        }
        if (value.slop && value.slop.total > 0) {
          const catText = (value.slop.topCategories || []).map((c) => SLOP_CATEGORIES[c] || c).join("、");
          lines.push("", `陈词套话扫描：命中 ${value.slop.total} 处（${value.slop.densityPer1000} 处/千字${catText ? "，主要为：" + catText : ""}）——如需逐行定位可运行 novel_review(action="plan")`);
        }
        lines.push("", "【建议】");
        lines.push(value.advice);
        lines.push("", "</content>");
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_review");
      const rawBook = requiredString(args, "book");
      const book = sanitizeSegment(rawBook, "book");
      const chapterArg = requiredString(args, "chapter");
      const root = resolveRoot(config, args, exec);
      const dir = bookDir(root, book);
      const state = await readSentenceState();
      const effective = effectiveSentenceAnalysis(config, state);
      assert(effective.enabled, "写作助手功能（句式模式分析）当前已关闭，可在侧边栏「写作助手功能」面板开启后再做风格自检。");
      const chapters = await scanChapters(dir);
      assert(chapters.length > 1, `book "${book}" 只有 ${chapters.length} 章，无法做风格对比（至少需要 2 章）`);
      const target = findChapter(chapters, chapterArg);
      assert(target !== void 0, `在作品 "${book}" 中找不到章节 "${chapterArg}"`);
      // v6.5.5：基线范围走**单一裁决点**——按全书（默认，等于旧行为）或按用户选中的部分章。
      // v7.4.0 修（#10）：先对全书候选章（排除目标章）调用 metricChaptersCached 得到 >=40 字可测量章节池，
      // 再传入 resolveBaselineScope 裁决范围与全书回退；这样自定义基线仅选中 <40 字短章时也能正确回退到其余可测长章。
      let baselineScopeOut = await resolveBaselineScope(root, book, chapters, target.file, exec);
      const targetText = await readTextFile(join(dir, target.file), exec);
      const allTexts = [];
      for (const ch of chapters) {
        allTexts.push({
          file: ch.file,
          text: ch.file === target.file ? targetText : await readTextFile(join(dir, ch.file), exec)
        });
      }
      const textByFile = new Map(allTexts.map((c) => [c.file, c.text]));
      let allPerCh = null;
      let metricErr = null;
      try {
        allPerCh = await metricChaptersCached(root, book, allTexts);
        const measurableCandidates = allPerCh.filter((pc) => pc.file !== target.file);
        const measuredScope = await resolveBaselineScope(root, book, measurableCandidates, target.file, exec);
        // 守卫 items.length > 0：全书其余章均不足 40 字时保留章池口径（"基线章节不足"另有说明，避免写出 0 章回退文案）
        if (measuredScope.items.length > 0) baselineScopeOut = measuredScope;
      } catch (e) {
        if (isAbort(e)) throw e;
        metricErr = e;
      }
      const others = baselineScopeOut.items;
      // v3.0.0：收集其他章逐章文本（六维基线带按章测 μ/σ）
      const baselineChapters = others.map((ch) => ({ file: ch.file, text: textByFile.get(ch.file) ?? "" }));
      let baselineText = "";
      for (const bc of baselineChapters) {
        // v6.2.0 修正（旧清单第 11 条）：同 text += 拼接口径，章间补换行（章末无换行时两章会粘成一句）
        baselineText += bc.text.endsWith("\n") ? bc.text : bc.text + "\n";
      }
      // v2.6.0：基线（全书除本章）分析复用缓存，大书避免重复 analyzeText
      // v4.0.0 修正：缓存文件名不再含目标章名——旧版每检查一章就在 analysis/ 留一个近似全书大小的
      // JSON（<书>__base_第NN章.md-full.json），永不清理且几乎只被同一章重复命中；改为每书一个文件，
      // 靠内容哈希 th 失效（baselineText 变了自然 miss 重算）
      const baseline = (await bookAnalysisCached(root, book + "__base", baselineText, null)).analysis;
      const chapter = analyzeText(targetText, {});
      const similarity = fingerprintSimilarity(baseline, chapter);
      // v3.8.0：偏差时附原著锚段（对照修正用，不整章重写）
      let fixAnchors = [];
      try {
        const pkgA = await buildStyleAnchorPackage(root, book, others, exec, baselineChapters); // 复用已读基线章文本
        // v4.0.0 修正：跨桶轮转取锚段——pick 顺序是 对话×2→心理×1→描写×2，旧版 slice(0,2)
        // 恒取到两条"对话"锚，心理/描写锚永远进不了 fixAnchors（跑偏维度无从对照）
        const byLabel = new Map();
        for (const a of pkgA.anchors) if (!byLabel.has(a.label)) byLabel.set(a.label, a);
        fixAnchors = [...byLabel.values()].slice(0, 3);
        if (fixAnchors.length < 3) {
          for (const a of pkgA.anchors) {
            if (fixAnchors.length >= 3) break;
            if (!fixAnchors.includes(a)) fixAnchors.push(a);
          }
        }
      } catch {
        // v6.6.0：锚段是"照着原著改"的唯一参照物，失败即无参照，而判定文案照常输出（看不出少东西）。
        // 注意：buildStyleAnchorPackage 内部失败已自行吞掉并返回空锚包，能抛到这里的基本是**契约错误**
        //（如漏传预读文本）——正是该函数头注释里说"不能被吞掉、否则又退化成静默失败"的那种。
        logEvent("silent_skip", { book, chapter: args?.chapter, level: "warn", detail: "原著锚段不可用（风格偏差时没有对照锚段）；若为契约错误请查该函数的 preloadedText 传参" });
      }
      const diffs = styleDiffs(baseline, chapter);
      const verdict = similarity >= 0.9 ? "high" : similarity >= 0.75 ? "medium" : "low";
      // v6.9.0：非净化模式——本章 vs 原著基线的"直白度"对照。
      // 只在开关打开时计算（纯规则，不调模型、不写盘）；它回答的正是"开了到底有没有变"。
      // 注意用 undefined 而不是 null：cleanOutput 只丢 undefined，null 会被当成一个"值"发给宿主。
      let explicitness;
      if (state?.features?.rawWriting === true) {
        try {
          explicitness = compareExplicitness(measureExplicitness(targetText), measureExplicitness(baselineText));
        } catch (e) {
          logEvent("silent_skip", { book, chapter: args?.chapter, level: "warn", detail: "直白度对照计算失败（本次不输出该区块）：" + String(e?.message ?? e).slice(0, 80) });
        }
      }
      let slop;
      try {
        const settings = await readSettings(root, book);
        // v8.2.0（#97）：统一走 readBookCreationProfile 读取按书本地 settings/<book>.json > legacy > 全局回退
        const bookCreation = await readBookCreationProfile(root, book, {
          state,
          fallbackGlobal: true,
          ...(rawBook && rawBook !== book ? { rawBook } : {})
        });
        const styleRuleForSlop = resolveStyleRule(settings, baselineChapters, { root, book });
        const slopRes = scanSlop(targetText, buildSlopExemptions(baselineChapters, {
          settings,
          genre: bookCreation ?? void 0,
          extraMuteCategories: styleRuleForSlop?.pack?.slopMuteCategories
        }));
        if (slopRes.total > 0) {
          slop = { total: slopRes.total, densityPer1000: slopRes.densityPer1000, topCategories: topSlopCategories(slopRes.hits, 3), byCategory: slopRes.byCategory };
        }
      } catch { /* 套话扫描失败不影响主流程 */ }
      let advice = "";
      if (diffs.length === 0) {
        advice = "本章与全书风格高度一致，可以放心续写。";
      } else {
        // v3.7.0 ⑦：方向全映射（原只认"偏高"，"偏长/偏低/偏短"一律输出"略少"）
      const noteMap = { "偏高": "略多", "偏低": "略少", "偏长": "略长", "偏短": "略短" };
      // v3.8.0：跑偏不整章重写——对照 fixAnchors（原著锚段）逐句修正跑偏维度
      advice = "续写风格偏差：" + diffs.slice(0, 4).map((d) => d.dimension + (noteMap[d.note] || d.note)).join("、") + "。**先判断这是不是有意为之**：章节类型不同（抒情段 / 动作段 / 对话段）本来就会偏离全书均值——确属风格选择就保留；确实跑偏时，可对照 fixAnchors 中的原著锚段只调整那几处（句式/修饰/节奏），不要整章重写，也不要为对齐数字改文。";
      }
      // v2.0.0：语义级风格对比（本地 embedding，可选增强；开关开且模型可用时生效）
      let semantic = null;
      let indexSaveFailed = false; // v4.0.0：索引缓存写失败标记（catch 外也要可读）
      // v4.0.0 修正：复用上方已读的 state（同一次调用里两次 readSentenceState 可能取到不同快照）
      if (semanticFeatureEnabled(state, "semanticStyle") && (await embedding.isAvailable())) {
        try {
          const allTexts = [targetText, baselineText];
          const allChunks = [];
          for (let i = 0; i < allTexts.length; i += 1) {
            if (!allTexts[i]) continue;
            for (const p of embedding.chunkText(allTexts[i], { chapter: i === 0 ? target.file : "基线" })) allChunks.push({ ...p, id: String(i) + "|" + p.id });
          }
          // v8.2.0（#131）：缓存键使用规范化的 target.file（避免同一章按不同写法反复建缓存）
          const styleCacheKey = book + "__style_" + String(target.file).replace(/[\\/:*?"<>|]/g, "_");
          // v2.5.0 修复轮 4：内容指纹失效重建——章节更新后旧缓存不再命中，避免语义对比静默失效（不靠版本号）
          // v2.6.0：增量构建——指纹变化时只对新/变化的段落做推理，其余复用旧向量
          const { items: cachedIndex, fp: cachedFp } = embedding.loadIndexMeta(root, styleCacheKey);
          const indexFp = embedding.fingerprint(allChunks);
          let index = cachedIndex;
          if (!index || index.length === 0 || cachedFp !== indexFp) {
            index = await embedding.buildIndexIncremental(allChunks, cachedIndex);
            // v4.0.0 / v8.2.0（#131）：空索引跳过写盘不算失败，仅非空索引写失败时置位告警
            indexSaveFailed = index.length > 0 && embedding.saveIndex(root, styleCacheKey, index) === false;
          }
          // 目标章段落向量 vs 其他章段落向量，平均余弦作为语义风格相似度
          // v4.0.0 修正：index 与 allChunks 同源（id 带 "0|"/"1|" 前缀），直接用前缀分类，
          // 去掉 targetChunks/baseChunks 的 some 二重过滤（大书上万段时是 10^8 级比较）
          const targetVecs = index.filter((it) => it.id.startsWith("0|"));
          const baseVecs = index.filter((it) => !it.id.startsWith("0|"));
          if (targetVecs.length > 0 && baseVecs.length > 0) {
            let sum = 0, count = 0;
            // v3.9.5 修正：基准向量等距抽样（旧实现 slice(0,20) 只覆盖全书开头约 20 段，大书结果偏置）
            const baseSample = baseVecs.length <= 20 ? baseVecs : (function () {
              const out = [];
              const step = (baseVecs.length - 1) / 19;
              for (let si = 0; si < 20; si += 1) out.push(baseVecs[Math.round(si * step)]);
              return out;
            })();
            for (const tv of targetVecs) {
              for (const bv of baseSample) { sum += embedding.cosine(tv.vec, bv.vec); count += 1; }
            }
            const semSim = count > 0 ? sum / count : 0;
            let toneDrift;
            try {
              const vectorAudit = await import("../vector-audit.js");
              if (typeof vectorAudit.auditChapterToneDrift === "function") {
                toneDrift = await vectorAudit.auditChapterToneDrift(targetText, baseVecs, { root, book });
              }
            } catch (error) {
              logEvent("engine", { book, chapter: target.file, level: "warn", detail: "同书语义气质云漂移审计不可用（本次保留平均余弦结果）" });
            }
            semantic = {
              similarity: Math.round(semSim * 1000) / 1000,
              note: semSim >= 0.55 ? "语义风格高度一致" : semSim >= 0.45 ? "语义风格中等一致" : "语义风格存在差异，注意写法口吻",
              enabled: true,
              ...(toneDrift ? { toneDrift } : {})
            };
          } else {
            // v2.0.0 修复：样本不足时也返回对象（schema 要求 semantic 为 object）
            semantic = { enabled: false, note: "语义对比样本不足（目标章或基准章为空）" };
          }
        } catch (e) { semantic = { enabled: false, note: "语义对比失败：" + String(e).slice(0, 80) }; }
        // v4.0.0：索引缓存写入失败不再静默——在语义备注里追加一次提示（下次调用会重建，不阻塞本次结果）
        if (indexSaveFailed && semantic) semantic.note = (semantic.note || "") + "（语义索引缓存写入失败，下次会重建）";
      } else {
        semantic = { enabled: false, note: "语义增强未启用（纯规则模式）" };
      }
      // v3.0.0：文笔六维基线对照（新章 vs 其他章 μ/σ，支持用户容差）
      let metric = null;
      if (metricErr) {
        metric = { enabled: false, note: "六维测量失败：" + String(metricErr).slice(0, 80) };
      } else {
        try {
          const otherFiles = new Set(others.map((ch) => ch.file));
          const excluding = (allPerCh ?? []).filter((pc) => pc.file !== target.file && otherFiles.has(pc.file));
          if (excluding.length > 0) {
            const enrichedExcluding = enrichPerChapterScenes(excluding, textByFile);
            const targetMetrics = measureStyleMetrics(targetText).metrics;
            const scenePick = selectSceneBaseline({ text: targetText, metrics: targetMetrics }, enrichedExcluding);
            // v6.2.0 修正（旧清单第 12 条）：容差改调 core.buildTolerance——**全插件唯一实现**
            // （fixplan.js / brief.js 均调用，含 sampleCount<3 时 max(recTol,25%) 的小样本下限，
            // 并承接侧边栏 styleTolerance）。旧版用「含本章的全书基线」的 recTol 自算且无下限，
            // 同一章会出现「style_check 出带 / fix_plan 0 项待办」的互相矛盾结论。
            const tol = buildTolerance(scenePick.baseline, scenePick.items.length, null, state.styleTolerance);
            const judge = judgeAgainstBaseline(targetMetrics, scenePick.baseline, tol);
            metric = {
              enabled: true,
              baseline: scenePick.baseline,
              metrics: targetMetrics,
              verdicts: judge.verdicts,
              outCount: judge.outCount,
              skippedDims: judge.skippedDims,
              summary: judge.summary,
              sceneBand: {
                band: scenePick.band,
                label: scenePick.label,
                dialogueRatio: scenePick.dialogueRatio,
                ...(typeof scenePick.conflictDensity === "number" ? { conflictDensity: scenePick.conflictDensity } : {}),
                usedSceneBand: scenePick.usedSceneBand,
                peerCount: scenePick.peerCount,
                chapterCount: scenePick.chapterCount,
                note: scenePick.note
              }
            };
          } else metric = { enabled: false, note: "基线章节不足（至少需要 1 个其他章节）" };
        } catch (e) { metric = { enabled: false, note: "六维测量失败：" + String(e).slice(0, 80) }; }
      }
      // v4.0.0 修正：advice 与六维判定统一口径——旧版 advice 在六维算完之前定稿，
      // 指纹无偏差但六维出带时同一份输出既说"可以放心续写"又标"⚠ 需修正"，模型很可能采纳前者
      if (metric && metric.enabled && metric.outCount > 0) {
        const outDims = (metric.verdicts || []).filter((v) => v.status === "out").map((v) => v.label).slice(0, 4).join("/");
        const dimNote = metric.summary + (outDims ? "（" + outDims + "）" : "");
        advice = diffs.length === 0
          ? "句式指纹与全书高度一致；六维层面：" + dimNote + "——**单一维度出带属正常波动**（带宽 = 作者自身波动的 1.5σ），只有偏离达到 2 倍容差以上、或那一处读起来确实别扭时才需要调整，不要为对齐数字改写文本。"
          : advice + "另（六维）：" + dimNote + "——同上，轻微出带属正常波动，不必逐项消除。";
      }
      return cleanOutput({
        book,
        chapter: target.file,
        // v6.5.5：文案由单一裁决点给出（按全书 / 自定义 N 章），不再在这里手拼。
        // 旧版此处硬编码"全书除本章外的 N 章"——用户改成"按部分"后那句话就变成假话了。
        baselineScope: baselineScopeOut.scope,
        baselineMode: baselineScopeOut.mode,
        similarity,
        verdict,
        diffs,
        semantic,
        metric,
        // v6.9.0：非净化模式下的直白度对照（关闭时为 undefined → cleanOutput 丢弃该键）
        explicitness,
        slop,
        chapterFingerprint: chapter.fingerprint,
        baselineFingerprint: baseline.fingerprint,
        fixAnchors,
        advice
      });
    }
  });
}

function registerNovelStyleReport(ctx, config) {
  ctx.tools.register({
    name: "_style_report",
    description: "全书文风画像：Median+MAD 六维基线、场景分带、客观句长节奏与原著锚段；可选回传 AI 判断。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        book: { type: "string" },
        root: { type: "string" },
        brief: { type: "boolean" },
        aiJudgment: { type: "string" }
      }
    },
    output: {
      schema: { type: "object", additionalProperties: true },
      render(_args, value) {
        const lines = [value.report || ""];
        if (Array.isArray(value.anchors) && value.anchors.length > 0) {
          lines.push("", "【风格锚·原著段落】");
          for (const anchor of value.anchors) lines.push("  [" + anchor.label + "] " + anchor.text);
        }
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_style");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const root = resolveRoot(config, args, exec);
      const briefMode = args?.brief === true;
      const { text, texts } = await readBookAllText(root, book, exec, { withTexts: true });
      const state = await readSentenceState();
      const rawScope = await resolveBaselineScope(root, book, texts, "", exec);
      const allPerChapter = await metricChaptersCached(root, book, texts);
      const measuredScope = await resolveBaselineScope(root, book, allPerChapter, "", exec);
      const scope = measuredScope.items.length > 0 ? measuredScope : rawScope;
      const baseline = computeBaselineFromPerChapter(measuredScope.items);
      const sceneBaselines = briefMode ? void 0 : computeSceneBaselines(enrichPerChapterScenes(measuredScope.items, texts));
      const anchorPackage = await buildStyleAnchorPackage(root, book, texts, exec, text);
      const analysisCache = await bookAnalysisCached(root, book, text, state);
      const analysis = analysisCache.analysis;
      const chars = text.replace(/\s/g, "").length;
      const rhythm = {
        avg: analysis.avgSentenceLen ?? analysis.sentenceLenStats?.avg,
        median: analysis.sentenceLenStats?.median,
        shortRatio: analysis.sentenceLenStats?.shortRatio,
        mediumRatio: analysis.sentenceLenStats?.mediumRatio,
        longRatio: analysis.sentenceLenStats?.longRatio,
        dialogueRatio: analysis.dialogueRatio ?? analysis.ratios?.dialogue,
        psychologyRatio: analysis.ratios?.psychology,
        environmentRatio: analysis.ratios?.environment,
        questionRatio: analysis.ratios?.question,
        exclamationRatio: analysis.ratios?.exclamation
      };
      const dims = METRIC_ORDER.filter((key) => baseline[key] && typeof baseline[key].median === "number");
      const briefText = "取样范围：" + scope.scope + "；全书 " + chars + " 字；" + dims.map((key) => METRIC_LABELS[key] + " 中位=" + baseline[key].median + " MAD=" + baseline[key].mad).join("；")
        + "；平均句长 " + (rhythm.avg ?? "-") + "，中位句长 " + (rhythm.median ?? "-") + "。";
      const lines = [
        "【风格画像】《" + book + "》",
        "取样范围：" + scope.scope,
        "",
        "一、Median+MAD 六维基线"
      ];
      for (const key of METRIC_ORDER) {
        const item = baseline[key];
        if (!item || typeof item.median !== "number") continue;
        lines.push("  " + METRIC_LABELS[key] + "：中位 " + item.median + "｜MAD " + item.mad + "｜尺度 " + item.scaleUsed + "｜模式 " + item.basisMode);
      }
      lines.push("", "二、场景分带");
      if (sceneBaselines && Array.isArray(sceneBaselines.availableBands) && sceneBaselines.availableBands.length > 0) {
        for (const bandKey of sceneBaselines.availableBands) {
          const band = sceneBaselines.bands?.[bandKey];
          if (!band?.baseline) continue;
          lines.push("  " + band.label + "（" + band.chapterCount + " 章）：动作 " + band.baseline.actionDensity.median + "｜句法 " + band.baseline.complexity.median + "｜修饰 " + band.baseline.modifierDensity.median);
        }
      } else lines.push("  （有效场景带不足，未分带）");
      lines.push("", "三、客观句长节奏");
      lines.push("  平均 " + (rhythm.avg ?? "-") + " 字｜中位 " + (rhythm.median ?? "-") + " 字｜短句 " + Math.round((rhythm.shortRatio ?? 0) * 100) + "%｜长句 " + Math.round((rhythm.longRatio ?? 0) * 100) + "%");
      lines.push("  对话段比 " + Math.round((rhythm.dialogueRatio ?? 0) * 100) + "%｜心理段比 " + Math.round((rhythm.psychologyRatio ?? 0) * 100) + "%｜环境段比 " + Math.round((rhythm.environmentRatio ?? 0) * 100) + "%");
      lines.push("", "四、使用边界", "  数字只用于事后校验；先判断场景与叙事意图，不为对齐中位数改文。锚段用于校准语感，不是造句模板。");
      const report = briefMode ? "【风格画像·精简】《" + book + "》\n" + briefText : lines.join("\n");
      const judgment = typeof args?.aiJudgment === "string" ? args.aiJudgment.trim() : "";
      let saved = void 0;
      if (judgment !== "") {
        try {
          const reportDir = join(root, ".novel-writer", "style-reports");
          await mkdir(reportDir, { recursive: true });
          const savedAt = new Date().toISOString();
          await atomicWriteJson(join(reportDir, book + ".json"), {
            book, savedAt, chars, judgment, fingerprint: analysis.fingerprint,
            baseline, sceneBaselines: sceneBaselines ?? null, anchors: anchorPackage.anchors
          });
          saved = { savedAt };
          await noteRoot(root);
        } catch (error) { saved = { error: String(error).slice(0, 120) }; }
      }
      return cleanOutput({
        book, chars, report,
        brief: briefMode ? briefText : void 0,
        baseline,
        baselineChapterCount: measuredScope.items.length,
        baselineScope: scope.scope,
        baselineMode: scope.mode,
        sceneBaselines,
        rhythm,
        fingerprint: analysis.fingerprint,
        anchors: briefMode ? void 0 : anchorPackage.anchors,
        ...(judgment ? { saved, savedJudgment: judgment } : {}),
        message: judgment ? (saved?.error ? "画像已生成，但 AI 判断保存失败" : "画像已生成，AI 判断已保存") : "画像已生成（仅测量数据，判断可由 AI 回传）"
      });
    }
  });
}

/**
 * v5.0.0：改稿台——把风格诊断从「数据」变成「按优先级排好的待办」，并支持改完复测。
 *
 * 与 novel_style_check 的分工：style_check 给判定与偏差清单（数据），本工具给行动（清单 + 复测三态）。
 * **边界**：hint 只给改写方向，绝不生成改写后的正文——生成是宿主模型的事。
 */
function registerNovelFixPlan(ctx, config) {
  ctx.tools.register({
    name: "_fix_plan",
    description: "改稿台(不生成正文)：plan待办/verify复测/mark标记/audit严格对账/audit_brief独立审计/audit_verify复核claims。",
    parameters: {
      type: "object",
      properties: {
        book: { type: "string", description: "书名" },
        chapter: { type: "string", description: "章节" },
        action: { type: "string", enum: ["plan", "verify", "mark", "audit", "audit_brief", "audit_verify"], description: "操作(默认plan)" },
        itemId: { type: "string", description: "待办id" },
        state: { type: "string", enum: ["done", "skip"], description: "状态" },
        claims: {
          type: "array",
          description: "audit_verify声明数组(逐条校验原文)",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              contract: { type: "string", description: "契约id(lexicon/banned/slop/loop/outline/ending/bare_dialogue/plot)" },
              line: { type: "number", description: "1-based行号" },
              text: { type: "string", description: "原文子串" },
              why: { type: "string", description: "原因(≤40字)" }
            },
            required: ["contract", "line", "text"]
          }
        },
        root: { type: "string", description: "书库根" }
      },
      required: ["book", "chapter"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          action: { type: "string" },
          chapter: { type: "object", additionalProperties: true, description: "{ file, number, title }" },
          items: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                type: { type: "string" },
                locate: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    lineStart: { type: "number" },
                    lineEnd: { type: "number" },
                    excerpt: { type: "string" }
                  },
                  required: ["lineStart", "lineEnd", "excerpt"]
                },
                current: { type: "string" },
                target: { type: "string" },
                anchor: { type: "string" },
                severity: { type: "number" },
                effort: { type: "number" },
                hint: { type: "string" }
              },
              required: ["id", "type", "locate", "current", "target", "anchor", "severity", "effort", "hint"]
            }
          },
          checked: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                type: { type: "string" },
                status: { type: "string", enum: ["resolved", "pending", "new"] },
                detail: { type: "string" }
              },
              required: ["id", "type", "status", "detail"]
            }
          },
          planFile: { type: "string" },
          // v6.5.5：基线范围披露。**必须登记**——本输出 additionalProperties:false，
          // 而 buildFixPlan 现在会返回这两个键（此前它们只落在内部 result 上、从不产出，也没有声明）。
          baselineScope: { type: "string", description: "风格判定的取样范围：按全书 = 「全书除本章外的 N 章」；按部分 = 「自定义基线：可测 N 章（选中 M 章…）」；选择全部失效回退时文案里会注明" },
          baselineMode: { type: "string", enum: ["all", "custom"] },
          sceneBand: { type: "object", additionalProperties: true },
          // v7.2.0 对抗性审计三件套。**必须登记**：本输出 additionalProperties:false，
          // 未登记的键会让宿主整条拒收（这正是我们审查里反复踩到的坑）。
          auditReport: {
            type: "object",
            additionalProperties: false,
            properties: {
              file: { type: "string" },
              chapterNumber: { type: "number" },
              lines: { type: "number" },
              contracts: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: { id: { type: "string" }, label: { type: "string" }, ran: { type: "boolean" }, reason: { type: "string" } },
                  required: ["id", "label", "ran"]
                }
              },
              violations: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    contract: { type: "string" },
                    severity: { type: "number" },
                    title: { type: "string" },
                    line: { type: "number" },
                    text: { type: "string" },
                    detail: { type: "string" }
                  },
                  required: ["contract", "severity", "title", "line", "text", "detail"]
                }
              },
              summary: { type: "string" }
            },
            required: ["file", "lines", "contracts", "violations", "summary"]
          },
          auditBrief: {
            type: "object",
            additionalProperties: false,
            properties: {
              brief: { type: "string", description: "给独立 AI 的审计任务书（Markdown，末尾附正文）" },
              allowedContracts: { type: "array", items: { type: "string" } },
              protocol: { type: "object", additionalProperties: true, description: "机器可读的取证协议（契约清单、字段约束、复核规则）" }
            },
            required: ["brief", "allowedContracts"]
          },
          auditVerify: {
            type: "object",
            additionalProperties: false,
            properties: {
              total: { type: "number" },
              score: { type: "number", description: "可信证据占比（accepted+corrected）/total×100" },
              accepted: { type: "array", items: { type: "object", additionalProperties: true } },
              corrected: { type: "array", items: { type: "object", additionalProperties: true } },
              rejected: { type: "array", items: { type: "object", additionalProperties: true } },
              reason: { type: "string" }
            },
            required: ["total", "score", "accepted", "corrected", "rejected"]
          },
          ok: { type: "boolean" },
          item: { type: "object", additionalProperties: true },
          summary: { type: "string" }
        },
        required: ["book", "action", "summary"]
      },
      render: (_args, value) => {
        const out = [`<path>novels/${value.book}</path>`, "<type>novel-fix-plan</type>", "<content>", "", value.summary];
        // ── v7.2.0 对抗性审计：三条动作各自渲染。**都不给改写建议**，只给事实与证据。
        if (value.auditReport) {
          const r = value.auditReport;
          const skipped = (r.contracts || []).filter((c) => c.ran !== true);
          if (Array.isArray(r.violations) && r.violations.length > 0) {
            out.push("", `对账明细（${r.file}，共 ${r.lines} 行）——只列**能举证**的违约，不评价文笔：`);
            for (const v of r.violations) {
              const flags = v.severity >= 4 ? "硬违约" : "待确认";
              const loc = v.line > 0 ? `第 ${v.line} 行` : "全章层面";
              out.push(`  - [${v.contract}] ${v.title}（${loc}，严重度 ${v.severity}，${flags}）`);
              if (v.text) out.push(`      原文：${v.text}`);
              if (v.detail) out.push(`      依据：${v.detail}`);
            }
          } else {
            out.push("", "对账明细：没有发现**能举证**的违约。（不等于「文笔没问题」——只说明这几类契约没查出硬违约。）");
          }
          if (skipped.length > 0) {
            out.push("", "未跑的契约（**不是「查过没问题」**）：");
            for (const c of skipped) out.push(`  - ${c.label || c.id}：${c.reason || "不可用"}`);
          }
          out.push("", "说明：审计只报能举证的违约，不改正文、不评价文笔；「硬违约」与「待确认」的区别是后者可能是你有意为之（例如临时改了大纲）。");
          out.push("", "</content>");
          // v7.3.1 修（#12）：render 必须返回 content 数组——字符串进 session log 后，下一轮请求会在
          // dsh-llm-deepseek 里抛 TypeError（正常分支见下方 `return [{ type: "text", text: out.join("\\n") }]`）。
          return [{ type: "text", text: out.join("\n") }];
        }
        if (value.auditBrief) {
          out.push("", "【独立审计任务书】把下面**整段**交给一个没有写作上下文的 AI；它返回的 claims 用 action=audit_verify 复核。");
          out.push("", "--- 任务书开始 ---", value.auditBrief.brief || "", "--- 任务书结束 ---");
          out.push("", `允许的契约：${(value.auditBrief.allowedContracts || []).join(" / ")}`);
          out.push("", "</content>");
          // v7.3.1 修（#12）：同 audit 分支——返回 content 数组，不能返回裸字符串（宿主下一轮请求会崩）。
          return [{ type: "text", text: out.join("\n") }];
        }
        if (value.auditVerify) {
          const v = value.auditVerify;
          out.push("", `【证据复核】${v.total} 条声明 → 可信 ${(v.accepted || []).length + (v.corrected || []).length} 条（其中 ${(v.corrected || []).length} 条行号已修正），判废 ${(v.rejected || []).length} 条；可信度 ${v.score}%。`);
          if ((v.accepted || []).length > 0) {
            out.push("", "  ✅ 采纳：");
            for (const c of v.accepted) out.push(`    [${c.contract}] 第 ${c.line} 行：${c.text}`);
          }
          if ((v.corrected || []).length > 0) {
            out.push("", "  ✎ 行号已修正（原文确实在文中，只是行号报错）：");
            for (const c of v.corrected) out.push(`    [${c.contract}] 声明第 ${c.line} 行 → 实际第 ${c.foundLine} 行：${c.text}`);
          }
          if ((v.rejected || []).length > 0) {
            out.push("", "  ✗ 判废（**疑似编造证据**，不要采信）：");
            for (const c of v.rejected) out.push(`    [${c.contract}] 第 ${c.line} 行「${c.text || ""}」——${c.reason}`);
          }
          if (v.total === 0) out.push("", "（没有待复核的声明：audit_verify 需要 claims 数组，格式见 audit_brief 的取证协议。）");
          out.push("", "</content>");
          // v7.3.1 修（#12）：同 audit 分支——返回 content 数组，不能返回裸字符串（宿主下一轮请求会崩）。
          return [{ type: "text", text: out.join("\n") }];
        }
        if (Array.isArray(value.items) && value.items.length > 0) {
          out.push("", `待办 ${value.items.length} 条（按 严重度 → 难度 → 行号 排序）：`);
          // v5.0.0（降本）：明示"分批 + 单次复测"——旧版没有这句，模型会逐条改 + 逐条 mark + 反复 verify，
          // 实测一次改稿 30+ 次调用（每次重发整章），这也是"改稿比单写还贵"的直接原因。
          out.push("  处理建议：**分批改**（同一段落/同一类型的多条合并成一次修改），一轮处理最严重的 3~5 条即可；不必逐条 mark，改完最多 verify 一次。指标类（抽象度/留白/不确定性/情感过直/句式单调）先判断再动手：抒情、心理、留白段属正常写法，读起来不别扭就保留。只改命中处并保持信息守恒（保留原文事实与限定词，不顺手润色相邻句）。");
          for (const it of value.items) {
            const loc = it.locate.lineStart > 0 ? `第 ${it.locate.lineStart}${it.locate.lineEnd !== it.locate.lineStart ? "-" + it.locate.lineEnd : ""} 行` : "全章层面";
            // v5.0.0 修正：把 itemId 渲染出来。此前 mark 需要的 id 只存在于返回体/落盘文件里，
            // 模型要 mark 必须先自己去读 planFile 才能拿到 id——清单里直接给，少一步往返。
            out.push(`  - [${it.type}] 严重度 ${it.severity} / 难度 ${it.effort}（${loc}）`);
            if (it.id) out.push(`      id：${it.id}`);
            if (it.current) out.push(`      现状：${it.current}${it.target ? "　目标：" + it.target : ""}`);
            if (it.locate.excerpt) out.push(`      原句：${it.locate.excerpt}`);
            out.push(`      方向：${it.hint}`);
            if (it.anchor) out.push(`      锚段：${it.anchor}`);
          }
        }
        if (Array.isArray(value.checked) && value.checked.length > 0) {
          out.push("", "复测：");
          for (const c of value.checked) out.push(`  - [${c.status}] ${c.type}：${c.detail}`);
        }
        if (value.item) out.push("", `已标记 ${value.item.id ?? ""} → ${value.item.state ?? ""}`);
        if (value.planFile) out.push("", "清单文件：" + value.planFile);
        out.push("", "提示：hint 只是改写方向，正文由你（宿主模型）来写。", "</content>");
        return [{ type: "text", text: out.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_review");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const chapterArg = requiredString(args, "chapter");
      const action = ["plan", "verify", "mark", "audit", "audit_brief", "audit_verify"].includes(args?.action) ? args.action : "plan";
      const root = resolveRoot(config, args, exec);
      // ── v7.2.0 对抗性审计：三条动作都**不依赖六维引擎**（对账是对契约，不是对文风），
      // 也就不该被「写作助手总开关」挡住——总开关关着时仍能对账，这是它的价值之一。
      if (action === "audit" || action === "audit_brief" || action === "audit_verify") {
        const chapters = await scanChapters(bookDir(root, book));
        if (chapters.length === 0) throw new Error("书库中没有《" + book + "》的章节文件（可用 novel_library(action=\"books\") 确认书名）");
        const target = findChapter(chapters, chapterArg);
        if (!target) throw new Error("找不到章节：" + chapterArg + "（可用 novel_library(action=\"chapters\") 查看清单）");
        const chapterPath = join(bookDir(root, book), target.file);
        const chapterText = await readTextFile(chapterPath, exec);
        const chapter = { file: target.file, number: target.number, title: target.title };
        if (action === "audit") {
          // v7.2.0：把「语义增强」开关透传下去——关掉它时审计也必须跳过 loop/outline，
          // 不能绕过用户设置去跑本地嵌入推理（与改稿台 plan/verify 同口径）。
          const auditState = await readSentenceState();
          const r = await runAuditContracts({ root, book, chapterFile: target.file, text: chapterText, exec, options: { semanticEnabled: semanticFeatureEnabled(auditState) } });
          return dropNullDeep({ book, action, chapter, summary: r.summary, auditReport: r, ok: true });
        }
        if (action === "audit_brief") {
          const b = buildAuditBrief({ book, file: target.file, chapterNumber: target.number, chapterText });
          return dropNullDeep({
            book,
            action,
            chapter,
            summary: "审计任务书已生成。请交给一个**没有写作上下文的** AI 执行，把它返回的 claims 原样传给 action=audit_verify 复核（编造的行号/原文会被判废）。",
            auditBrief: b,
            ok: true
          });
        }
        const claims = Array.isArray(args?.claims) ? args.claims : [];
        const v = verifyAuditClaims({ claims, text: chapterText });
        const summary = v.total === 0
          ? "没有待复核的声明（audit_verify 需要 claims 数组，格式见 audit_brief 的取证协议）"
          : "证据复核：" + v.total + " 条声明，可信 " + (v.accepted.length + v.corrected.length) + " 条"
            + (v.corrected.length > 0 ? "（其中 " + v.corrected.length + " 条行号已修正）" : "")
            + "，判废 " + v.rejected.length + " 条（疑似编造证据）；可信度 " + v.score + "%";
        return dropNullDeep({ book, action, chapter, summary, auditVerify: v, ok: true });
      }
      // mark 只写落盘清单、不动正文，也不依赖六维引擎；plan/verify 依赖引擎，门禁与 novel_style_check 对齐
      if (action === "mark") {
        const itemId = requiredString(args, "itemId");
        const itemState = ["done", "skip"].includes(args?.state) ? args.state : void 0;
        // v5.0.0 修正：区分"没传"与"传了非法值"——旧文案在传了非法值时也说"需要 state 参数"，容易误判。
        assert(itemState !== void 0, args?.state === void 0
          ? 'novel_review(action="mark") 缺少 state 参数：只能是 "done"（已改）或 "skip"（跳过不改）'
          : 'novel_review(action="mark") 的 state 只能是 "done"（已改）或 "skip"（跳过不改），收到：' + JSON.stringify(args.state));
        const r = await markFixItem(root, book, chapterArg, itemId, itemState);
        return dropNullDeep({ book, action, summary: `已把待办 ${itemId} 标记为 ${itemState}（正文与判定不受影响，只记录处置状态）`, ok: r.ok, item: r.item });
      }
      const state = await readSentenceState();
      const effective = effectiveSentenceAnalysis(config, state);
      assert(effective.enabled, "写作助手功能（句式模式分析）当前已关闭，可在侧边栏「写作助手功能」面板开启后再用改稿台。");
      if (action === "verify") {
        const r = await verifyFixPlan(root, book, chapterArg, {}, exec);
        return dropNullDeep({ ...r, action });
      }
      const r = await buildFixPlan(root, book, chapterArg, {}, exec);
      return dropNullDeep({ ...r, action });
    }
  });
}

/** v9.0.0：质检与改稿台。 */
function registerNovelReview(ctx, config) {
  registerDispatchedTool(ctx, config, {
    name: "novel_review",
    description: "质检与改稿台：改稿待办、复测、标记、风格自检、连贯性审计，以及严格对账/独立审计/证据复核。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        action: { type: "string", enum: ["plan", "verify", "mark", "check", "continuity", "audit", "audit_brief", "audit_verify"] },
        book: { type: "string" },
        chapter: { type: "string" },
        root: { type: "string" },
        outline: { type: "boolean" },
        ooc: { type: "boolean" },
        itemId: { type: "string" },
        state: { type: "string", enum: ["done", "skip"] },
        claims: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: false,
            properties: {
              contract: { type: "string" },
              line: { type: "number" },
              text: { type: "string" },
              why: { type: "string" }
            },
            required: ["contract", "line", "text"]
          }
        }
      }
    },
    types: {
      book: "string", chapter: "string", root: "string", outline: "boolean", ooc: "boolean",
      itemId: "string", state: "string", claims: "array"
    },
    registrars: [registerNovelFixPlan, registerNovelStyleCheck],
    routes: {
      continuity: {
        output: { render: (_args, value) => renderContinuityCheck(value) },
        execute: (args, exec) => runContinuityCheck(args, exec, config)
      }
    },
    select: (args) => {
      const action = choice(args, "action", ["plan", "verify", "mark", "check", "continuity", "audit", "audit_brief", "audit_verify"], "plan", "novel_review");
      if (action === "check") return "_style_check";
      if (action === "continuity") return "continuity";
      return "_fix_plan";
    },
    validate(args) {
      const action = args.action ?? "plan";
      requireArgs(args, ["book"], "novel_review");
      if (action !== "continuity") requireArgs(args, ["chapter"], "novel_review");
      if (action === "mark") {
        requireArgs(args, ["itemId", "state"], "novel_review");
        choice(args, "state", ["done", "skip"], void 0, "novel_review");
      }
      if (action === "audit_verify") requireArgs(args, ["claims"], "novel_review");
      if (action === "continuity") {
        const modes = [args.chapter !== void 0 && String(args.chapter).trim() !== "", args.outline === true, args.ooc === true].filter(Boolean).length;
        assert(modes <= 1, "novel_review(action=continuity) 的 chapter / outline / ooc 三种模式互斥：一次只能传一种");
      }
    },
    forward(args) {
      const action = args.action ?? "plan";
      if (action === "continuity" || action === "check") {
        const { action: _action, itemId: _itemId, state: _state, claims: _claims, ...rest } = args;
        return rest;
      }
      return args;
    }
  });
}

/** v9.0.0：文风画像与客观句式分析。 */
function registerNovelStyle(ctx, config) {
  registerDispatchedTool(ctx, config, {
    name: "novel_style",
    description: "文风画像：profile 生成六维稳健基线/场景分带/句长节奏；analyze 输出客观句式分布、指纹与密度。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        action: { type: "string", enum: ["profile", "analyze"] },
        book: { type: "string" },
        chapter: { type: "string" },
        root: { type: "string" },
        maxSentences: { type: "integer" },
        fresh: { type: "boolean" },
        brief: { type: "boolean" },
        aiJudgment: { type: "string" }
      }
    },
    types: {
      book: "string", chapter: "string", root: "string", maxSentences: "integer",
      fresh: "boolean", brief: "boolean", aiJudgment: "string"
    },
    registrars: [registerNovelStyleReport, registerNovelSentenceAnalysis],
    select: (args) => {
      const action = choice(args, "action", ["profile", "analyze"], "profile", "novel_style");
      return action === "analyze" ? "_sentence_analysis" : "_style_report";
    },
    validate(args) {
      requireArgs(args, ["book"], "novel_style");
    },
    forward(args, route) {
      if (route === "_style_report") {
        const { action: _action, chapter: _chapter, maxSentences: _maxSentences, fresh: _fresh, ...rest } = args;
        return rest;
      }
      const { action: _action, aiJudgment: _aiJudgment, ...rest } = args;
      return rest;
    }
  });
}

export {
  registerNovelReview,
  registerNovelStyle
};
