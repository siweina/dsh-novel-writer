/**
 * dsh-novel-writer — lib/tools/story.js（设定表、章节摘要、伏笔表与语义检索工具）
 */

import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { CULTURE_MARKERS, SPEECH_STYLE_RULES } from "../lexicons/markers.js";
import { buildStoryGraph } from "../graph.js";
import * as embedding from "../embedding.js";
import { logEvent } from "../log.js";
import { assert, assertToolEnabled, atomicWriteJson, auditLexicon, bookDir, cleanOutput, cleanSummaryEntry, createOutlineTool, detectCulture, detectGenre, detectTheme, extractKeywords, featureEnabled, findChapter, GLOBAL_LEXICON_BOOK, groupLexiconByKind, hintCulture, isAbort, isValidPackId, LEXICON_KINDS, lexiconEntryLine, lexiconFile, listPacks, loadPack, mergeLexiconEntries, normalizeChapterKey, normalizeLexiconEntry, normalizeLexiconList, normalizePlotEntry, normalizeSettingEntry, normalizeSettingList, noteRoot, optionalInt, optionalString, parseChapterNumber, parseLexiconLine, plotKeywords, plotsFile, readBookAllText, readLexicon, readLexiconFile, readPlots, readSentenceState, readSettings, readSummaries, readTextFile, requiredString, resolvePackForBook, resolveRoot, sanitizeSegment, scanChapters, semanticFeatureEnabled, settingsFile, summariesFile, validatePattern, withFileTx, writeLexicon, writePlots, writeSettings } from "../core.js";
import { choice, dropNullDeep, registerDispatchedTool, requireArgs } from "./shared.js";

function registerNovelOutline(ctx, config) {
  ctx.tools.register(createOutlineTool(config));
}

/** v6.2.0：必用词表的文本渲染（工具输出）。 */
function formatLexicon(value) {
  const out = ["<type>novel-lexicon</type>", "<content>", value.message ?? ""];
  const files = value.files ?? {};
  const paths = [files.book, files.global].filter(Boolean);
  if (paths.length > 0) out.push("", "文件：" + paths.join("　"));
  if (value.counts) out.push("词条数：本书 " + (value.counts.book ?? 0) + " / 全局 " + (value.counts.global ?? 0) + " / 生效 " + (value.counts.effective ?? 0));
  // v6.2.0 修正（增量清单第 10 条）：合并层没有「那一层」——分列各层开关（与路由侧 bookEnabled/globalEnabled 同口径）；
  // audit 的同一个键装的其实是插件级「必用词优先」开关，改为独立键名，文案不再统一打成「本层开关」。
  if (value.layers) out.push("各层开关：本书 " + (value.layers.book ? "开" : "关") + " / 全局 " + (value.layers.global ? "开" : "关"));
  if (value.lexiconFirst !== void 0) out.push("「必用词优先」插件级开关：" + (value.lexiconFirst ? "开" : "关"));
  else if (value.enabled !== void 0) out.push("本层开关：" + (value.enabled ? "开" : "关"));
  if (Array.isArray(value.entries) && value.entries.length > 0) {
    out.push("", "【词条】");
    for (const group of groupLexiconByKind(value.entries)) {
      out.push("〔" + group.kind + "〕");
      for (const e of group.entries) out.push("  - " + lexiconEntryLine(e));
    }
  }
  // v6.2.1：损坏层必须显式告知（否则用户以为"这层是空表"）
  if (value.corrupt === true) {
    out.push("", "⚠ 词表文件无法读取或内容不是合法 JSON（本次按空表处理）：");
    for (const f of Array.isArray(value.corruptFiles) ? value.corruptFiles : []) {
      out.push("  - " + (f.file || "（未知路径）") + (f.error ? "（" + f.error + "）" : ""));
    }
    out.push("  " + CORRUPT_WRITE_HINT.replace(/^；/, ""));
  }
  if (Array.isArray(value.added) && value.added.length > 0) out.push("", "新增 " + value.added.length + " 条：" + value.added.slice(0, 30).join("、") + (value.added.length > 30 ? " …" : ""));
  if (Array.isArray(value.updated) && value.updated.length > 0) out.push("更新 " + value.updated.length + " 条：" + value.updated.slice(0, 30).join("、"));
  if (Array.isArray(value.skipped) && value.skipped.length > 0) out.push("跳过（已存在，未覆盖）" + value.skipped.length + " 条：" + value.skipped.slice(0, 30).join("、"));
  if (Array.isArray(value.removed) && value.removed.length > 0) out.push("删除 " + value.removed.length + " 条：" + value.removed.slice(0, 30).join("、"));
  if (Array.isArray(value.candidates) && value.candidates.length > 0) {
    out.push("", "【候选词】（来自本书正文高频词，exists=已在词表中）");
    for (const c of value.candidates) out.push("  - " + c.term + " ×" + c.count + (c.exists ? "（已登记）" : ""));
  }
  if (value.audit) {
    const a = value.audit;
    out.push("", "【用词审计】" + (a.scopeText ? a.scopeText + "：" : "") + "必用词 " + a.total + " 条，命中 " + a.coveredCount + " 条（覆盖率 " + a.coverage + "%）");
    // v6.2.0 修正（增量清单第 9 条）：全书模式的行号带章名（逐章审计的行号 = 该章文件内的真实行号）
    const lineLabel = (x) => (x.firstChapter ? x.firstChapter + " L" : "L") + x.firstLine;
    if (a.covered.length > 0) out.push("  已用：" + a.covered.slice(0, 20).map((x) => x.term + "×" + x.count + "(首见 " + lineLabel(x) + ")").join("、"));
    if (a.missing.length > 0) out.push("  **未使用**：" + a.missing.map((x) => x.term + (x.priority === "high" ? "★" : "")).join("、"));
    if (a.avoidHits.length > 0) {
      out.push("  **通用词顶替**（该处本该用必用词）：");
      for (const hit of a.avoidHits.slice(0, 15)) out.push("    - " + (hit.chapter ? hit.chapter + " " : "") + "L" + hit.line + " 「" + hit.word + "」→ 应写成「" + hit.term + "」：" + hit.snippet);
    } else if (a.missing.length === 0 && a.total > 0) {
      out.push("  未发现通用词顶替，且必用词全部命中 ✓");
    }
    // v6.4.0（P1-2）：结论旁边写清边界——否则「覆盖率 100% / 全部命中 ✓」会被读成「这章用词没问题」
    out.push("  " + LEXICON_AUDIT_SCOPE_NOTE);
  }
  out.push("</content>");
  return out.join("\n");
}

/**
 * v6.2.1：把「词表文件损坏」透传到工具返回体。
 *
 * core.readLexiconFile / readLexicon 已把「读不出内容」拆成 missing（ENOENT）与 corrupt（JSON 解析失败）：
 * 损坏时它们返回 corrupt:true（+ corruptError / corruptFiles）与一张空表。工具侧若不透传，用户看到的就是
 * 「尚不存在 / 空表」，不知道文件其实坏了、也不知道写操作已被拒。source 可以是两者的返回值。
 */
function corruptFields(source, fileFallback) {
  if (source?.corrupt !== true) return {};
  const files = Array.isArray(source.corruptFiles) && source.corruptFiles.length > 0
    ? source.corruptFiles
    : [{ file: fileFallback ?? source.file ?? "", error: source.corruptError ?? "读取或解析失败" }];
  return { corrupt: true, corruptFiles: files };
}

/** v6.2.1：损坏层的写操作提示（工具侧参数名 force，路由侧为 overwrite）。 */
const CORRUPT_WRITE_HINT = "；写操作默认被拒以免覆盖原条目——确认要丢弃其内容时，请先备份该文件，再用 force=true 重写（HTTP 路由侧为 overwrite:true）";

/**
 * v6.4.0（P1-2）：`novel_lexicon action=audit` 的**职责边界**文案（单一事实源，message 与渲染层共用）。
 *
 * 为什么必须写在审计结论旁边：audit 只审「必用词表」的覆盖率与通用替身词，与世界观禁用词（禁词/语用规范）
 * 完全没有关系。旧版把「覆盖率 100%」当结论抛给用户，用户自然会读成「这章用词没问题」——
 * 而「掌柜」「多谢提点」这类禁词命中根本不在审计范围内，属于典型的假安心。
 * 边界只有写在结论旁边才有用，不能只放在 description 里。
 */
const LEXICON_AUDIT_SCOPE_NOTE = "注意：本审计只覆盖必用词表（覆盖率与通用替身词），不含世界观禁用词（novel_bible(section=\"settings\", category=\"worldview\") 的 bannedWords / speechStyle）——查禁用词请用 novel_review(action=\"continuity\")：不带 chapter 审全书，带 chapter 只审该章。";

/**
 * v6.2.0 修正（增量清单第 7 条）：词表五个写 action 的「读—改—写」整体事务化。
 *
 * `writeLexicon` 只保证写入本身串行（atomicWriteJson），读与写之间没有互斥：同进程两个 add 并发时
 * 双方都基于同一旧快照合并，后写者整体覆盖前者（丢更新）。这里按「涉及层的词表文件」加锁——
 * 键与 `writeLexicon` 落盘文件同源（lexiconFile），并按键名排序后依次加锁，避免多把锁的死锁。
 * 注：HTTP 路由侧（core.js 的 `/lexicon` POST）仍只走 atomicWriteJson，要与工具侧互斥需它同样改用本函数。
 */
async function withLexiconTx(root, books, fn) {
  const keys = [...new Set(books.map((b) => lexiconFile(root, b)))].sort();
  const run = (i) => (i >= keys.length ? fn() : withFileTx(keys[i], () => run(i + 1)));
  return await run(0);
}

/**
 * v6.2.0 修正（增量清单第 9 条）：全书审计的逐章合并。
 *
 * 旧实现把各章首尾拼成一份文本再取行号，报出的 Lx 既不是任何文件的真实行号、也不带章名
 * （同一字段口径随 chapter 取值而变）。这里改为逐章审计后合并：行号是该章文件内的真实行号，
 * covered 附 firstChapter（首个命中它的章）、avoidHits 附 chapter；覆盖率口径与单章模式一致
 * （命中的词条数 / 词表条数）。
 */
function mergeChapterAudits(parts) {
  const coveredMap = new Map();
  const missingMap = new Map();
  const avoidHits = [];
  let total = 0;
  for (const part of parts) {
    const a = part.audit;
    total = Math.max(total, a.total);
    for (const c of a.covered) {
      const prev = coveredMap.get(c.term);
      if (prev) prev.count += c.count;
      else coveredMap.set(c.term, { ...c, firstChapter: part.label });
    }
    for (const m of a.missing) if (!missingMap.has(m.term)) missingMap.set(m.term, m);
    for (const h of a.avoidHits) avoidHits.push({ ...h, chapter: part.label });
  }
  const covered = [...coveredMap.values()];
  // 任一章命中即算命中（missing 逐章各算一份，这里剔除已在别章命中的）
  const missing = [...missingMap.values()].filter((m) => !coveredMap.has(m.term));
  return {
    total,
    coveredCount: covered.length,
    missingCount: missing.length,
    coverage: total > 0 ? Math.round((covered.length / total) * 1000) / 10 : 100,
    covered,
    missing,
    avoidHits
  };
}

/**
 * v6.2.0：必用词表（lexicon）——把「某场景必须使用的专有名词 / 作者习惯用词」登记成表。
 *
 * 与世界观 bannedWords 的分工：worldview 管"不要写什么"（禁词，为文化基准一致），
 * 本表管"必须写什么"（优先词，为模仿作者的用词习惯）。两者互补，不重复。
 *
 * 三层生效链：① 开写包（novel_chapter_brief）把它作为硬清单注入 → ② 系统提示词纪律 →
 * ③ 成稿 audit 扫覆盖率与"通用替身词"顶替位置，把"AI 退回通用说法"这件事变成可定位的行号。
 * 边界：只读写词表 + 只读审计，**不改正文、不生成文本**（生成是宿主模型的事）。
 */
function registerNovelLexicon(ctx, config) {
  ctx.tools.register({
    name: "_lexicon",
    description: "必用词表：管理专名与惯用词（书级覆盖 _global），优先用表内词。lexiconFirst 默认开，注入开写包。audit 只审必用词与替身，不含世界观禁用词（查禁词用 novel_review(action=\"continuity\")）。",
    parameters: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "add", "update", "delete", "import", "scan", "audit", "export", "toggle"], description: "操作" },
        book: { type: "string", description: "书名(global可省)" },
        scope: { type: "string", enum: ["book", "global", "all"], description: "层(写book/list all)" },
        terms: { type: "array", items: { type: "string" }, description: "add/delete词数组(词|类型|场景|替身|备注)" },
        text: { type: "string", description: "import/add文本(#注释)" },
        term: { type: "string", description: "目标词" },
        newTerm: { type: "string", description: "新词名" },
        kind: { type: "string", description: `类型(${LEXICON_KINDS.join("/")}/自定)` },
        scene: { type: "string", description: "适用场景" },
        note: { type: "string", description: "备注" },
        avoid: { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }], description: "替身词" },
        aliases: { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }], description: "等价词" },
        priority: { type: "string", enum: ["high", "normal"], description: "优先级" },
        enabled: { type: "boolean", description: "层/条启停" },
        force: { type: "boolean", description: "损坏时强覆盖" },
        overwrite: { type: "boolean", description: "覆盖同名(默认true)" },
        replace: { type: "boolean", description: "import整层替换" },
        all: { type: "boolean", description: "delete清空(须true)" },
        chapter: { type: "string", description: "audit章(all/省末章)" },
        query: { type: "string", description: "过滤词" },
        limit: { type: "integer", description: "条数上限" },
        offset: { type: "integer", description: "偏移" },
        root: { type: "string", description: "书库根" }
      },
      required: ["action"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          action: { type: "string" },
          message: { type: "string" },
          counts: { type: "object", additionalProperties: true, description: "{ book, global, effective }" },
          enabled: { type: "boolean", description: "被操作那一层的开关状态。" },
          // v6.2.0 修正（增量清单第 10 条）：合并层没有「那一层」——分列两层开关；audit 的插件级开关独立成键
          layers: { type: "object", additionalProperties: true, description: "list（合并两层）时的各层开关：{ book, global }；单层查询与写操作不返回。" },
          lexiconFirst: { type: "boolean", description: "audit 专用：插件级「必用词优先」开关（lexiconFirst）当前状态。" },
          // v6.2.1：词表文件损坏（不是合法 JSON）时显式告知——避免用户把「读不出来」当成「这层是空的」
          corrupt: { type: "boolean", description: "是否有词表文件损坏（JSON 解析失败）。损坏层按空表处理，且写操作默认拒写（需 force=true / overwrite=true 才允许覆盖）。" },
          corruptFiles: { type: "array", items: { type: "object", additionalProperties: false, properties: { file: { type: "string" }, error: { type: "string" } }, required: ["file"] }, description: "损坏的文件与原因 [{ file, error }]，仅在 corrupt=true 时返回。" },
          files: { type: "object", additionalProperties: true, description: "{ book?, global? } 词表文件绝对路径。" },
          entries: { type: "array", items: { type: "object", additionalProperties: true }, description: "词条列表 [{ term, kind?, scene?, note?, avoid?, aliases?, priority?, enabled?, scope? }]" },
          added: { type: "array", items: { type: "string" } },
          updated: { type: "array", items: { type: "string" } },
          skipped: { type: "array", items: { type: "string" } },
          removed: { type: "array", items: { type: "string" } },
          candidates: { type: "array", items: { type: "object", additionalProperties: false, properties: { term: { type: "string" }, count: { type: "integer" }, exists: { type: "boolean" } }, required: ["term"] }, description: "scan 的候选词 [{ term, count, exists }]" },
          audit: { type: "object", additionalProperties: true, description: "audit 结果 { total, coveredCount, missingCount, coverage, covered[], missing[], avoidHits[] }。**只覆盖必用词表，不含世界观禁用词**（禁用词用 novel_review(action=\"continuity\")）" }
        },
        required: ["action", "message"]
      },
      render: (_args, value) => [{ type: "text", text: formatLexicon(value) }]
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_bible");
      const action = requiredString(args, "action");
      const root = resolveRoot(config, args, exec);
      const scopeArg = optionalString(args, "scope");
      const scope = scopeArg === "global" ? "global" : scopeArg === "all" ? "all" : "book";
      const bookArg = optionalString(args, "book");
      // v7.3.1 修（#23）：optionalString 已经 trim、空白串返回 undefined，故后半 `bookArg.trim() !== ""` 恒真，删掉。
      const book = bookArg !== void 0 ? sanitizeSegment(bookArg, "book") : "";
      const shared = {};
      for (const key of ["kind", "scene", "note", "priority"]) {
        const value = optionalString(args, key);
        if (value !== void 0 && value.trim() !== "") shared[key] = value.trim();
      }
      for (const key of ["avoid", "aliases"]) {
        if (Array.isArray(args?.[key])) shared[key] = args[key].map(String);
        else if (typeof args?.[key] === "string") {
          shared[key] = args[key].split(/[,，、\s]+/).map((s) => s.trim()).filter(Boolean);
        }
      }
      const layerBook = (layer) => (layer === "global" ? GLOBAL_LEXICON_BOOK : book);
      const requireBook = () => {
        assert(book !== "", "缺少 book 参数（只有 scope=global 的操作可以省略书名）");
        assert(book !== GLOBAL_LEXICON_BOOK, `书名不能与全局词表保留名「${GLOBAL_LEXICON_BOOK}」冲突；操作全局词表请传 scope="global"`);
        return book;
      };
      // 把 mixed 输入（字符串/行文本/对象）统一成词条数组
      const collectIncoming = () => {
        const incoming = [];
        if (Array.isArray(args?.terms)) {
          for (const raw of args.terms) {
            if (raw === null || raw === void 0) continue;
            if (typeof raw === "string") {
              // v6.2.0 修正（增量清单第 21 条）：`#` 注释行的口径原来只写在 text 参数上——
              // parseLexiconLine 对注释行返回 null，这里却被 `?? { term: raw }` 兜底成字面词条
              // （「#这是注释吗」会被登记并在开写包里当硬清单注入）。两个参数统一跳过注释行。
              const parsed = parseLexiconLine(raw);
              if (parsed === null) continue;
              incoming.push({ ...shared, ...parsed });
            } else incoming.push({ ...shared, ...raw });
          }
        }
        if (typeof args?.text === "string") {
          for (const line of args.text.split(/\r?\n/)) {
            const parsed = parseLexiconLine(line);
            if (parsed !== null) incoming.push({ ...shared, ...parsed });
          }
        }
        return normalizeLexiconList(incoming);
      };

      if (action === "list") {
        const limit = optionalInt(args, "limit", 1, 1000, 200);
        const offset = optionalInt(args, "offset", 0, Number.MAX_SAFE_INTEGER, 0);
        // list 的默认作用层是 all（合并两层）——未给书名时退化为只读全局层，不报错
        const listScope = scopeArg === "global" ? "global" : scopeArg === "book" ? "book" : "all";
        let entries = [];
        let counts = { book: 0, global: 0, effective: 0 };
        let files = {};
        let enabled = true;
        let layers = null;
        let corruptInfo = {};
        if (listScope === "global" || (listScope === "all" && book === "")) {
          const f = await readLexiconFile(root, GLOBAL_LEXICON_BOOK);
          entries = f.entries.map((e) => ({ ...e, scope: "global" }));
          counts = { book: 0, global: f.entries.length, effective: f.entries.length };
          files = { global: f.file };
          enabled = f.enabled;
          corruptInfo = corruptFields(f, f.file);
        } else if (listScope === "book") {
          const f = await readLexiconFile(root, requireBook());
          entries = f.entries.map((e) => ({ ...e, scope: "book" }));
          counts = { book: f.entries.length, global: 0, effective: f.entries.length };
          files = { book: f.file };
          enabled = f.enabled;
          corruptInfo = corruptFields(f, f.file);
        } else {
          const lex = await readLexicon(root, book);
          entries = lex.entries;
          counts = lex.counts;
          files = lex.files;
          // v6.2.0 修正（增量清单第 10 条）：合并层没有「那一层」的开关——旧版这里恒回 enabled:true，
          // 两层都关掉时仍渲染「本层开关：开」。改为分列各层（与路由侧 bookEnabled/globalEnabled 同口径）。
          layers = { book: lex.book.enabled, global: lex.global.enabled };
          // v6.2.1：损坏层上浮（core 已给 corrupt/corruptFiles）
          corruptInfo = corruptFields(lex);
        }
        const query = (optionalString(args, "query") ?? "").trim();
        if (query !== "") {
          entries = entries.filter((e) => [e.term, e.kind, e.scene, e.note].some((v) => typeof v === "string" && v.includes(query)) || (Array.isArray(e.avoid) && e.avoid.some((w) => w.includes(query))));
        }
        const total = entries.length;
        const page = entries.slice(offset, offset + limit);
        // v6.2.0 修正（增量清单第 20 条）：offset 越界时 page 为空而 total>page.length 仍成立，
        // 旧文案会给出倒序区间「第 100–99 条」；同时点明 counts 是层内总量（不随 query 过滤变化）。
        const pageNote = page.length === 0 && total > 0
          ? `（offset=${offset} 超出范围，本次未返回词条）`
          : total > page.length
            ? `（本次返回第 ${offset + 1}–${offset + page.length} 条）`
            : "";
        const queryNote = query !== "" ? `（已按 query 过滤；counts 为未过滤的层内/两层总量）` : "";
        // v6.2.1：损坏层不能被读成「这层是空的」
        const corruptNote = corruptInfo.corrupt === true ? "（注意：有词表文件损坏，本次按空表处理——详见 corruptFiles）" : "";
        return {
          action,
          message: `词表共 ${total} 条${pageNote}。${queryNote}${corruptNote}`,
          entries: page,
          counts,
          files,
          ...(layers === null ? { enabled } : { layers }),
          ...corruptInfo
        };
      }

      if (action === "add" || action === "import") {
        const target = scope === "global" ? GLOBAL_LEXICON_BOOK : requireBook();
        const incoming = collectIncoming();
        assert(incoming.length > 0, "没有可登记的词条：请传 terms 数组或 text 批量文本（每行一条）");
        // v6.2.0 修正（增量清单第 7 条）：读—改—写整体进 withFileTx（键与 writeLexicon 落盘文件同源）
        return await withLexiconTx(root, [target], async () => {
          const current = await readLexiconFile(root, target);
          const base = action === "import" && args?.replace === true ? [] : current.entries;
          const merged = mergeLexiconEntries(base, incoming, { overwrite: args?.overwrite !== false });
          // v6.2.1：损坏层默认拒写（core.writeLexicon 的守卫）；仅"已损坏"时 overwrite=true 才等价于确认丢弃
          const force = args?.force === true || (current.corrupt === true && args?.overwrite === true);
          const written = await writeLexicon(root, target, { entries: merged.entries, enabled: current.enabled, force });
          const own = await readLexicon(root, target === GLOBAL_LEXICON_BOOK ? "" : book);
          return {
            action,
            message: `${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书《" + book + "》"}：新增 ${merged.added.length} 条、更新 ${merged.updated.length} 条${merged.skipped.length > 0 ? "、跳过 " + merged.skipped.length + " 条（同名且 overwrite=false）" : ""}；该层现有 ${written.count} 条。启用后开写包会自动注入（开关：必用词优先，默认开）。`,
            added: merged.added,
            updated: merged.updated,
            skipped: merged.skipped,
            entries: normalizeLexiconList(written.entries).map((e) => ({ ...e, scope: target === GLOBAL_LEXICON_BOOK ? "global" : "book" })).slice(0, 50),
            counts: own.counts,
            files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: written.file },
            enabled: written.enabled,
            ...corruptFields(own)
          };
        });
      }

      if (action === "update") {
        const term = requiredString(args, "term");
        const layers = scope === "global" ? ["global"] : scope === "all" ? ["book", "global"] : ["book"];
        if (layers.includes("book")) requireBook();
        // v6.2.0 修正（增量清单第 7 条）：改名/改字段的读—改—写进 withFileTx；
        // scope=all 会锁住两层词表文件（withLexiconTx 内按键名排序加锁，不会与单层操作死锁）
        return await withLexiconTx(root, layers.map(layerBook), async () => {
          const force = args?.force === true || args?.overwrite === true;
          let hit = null;
          for (const layer of layers) {
            const f = await readLexiconFile(root, layerBook(layer));
            // v7.4.0（#50）：损坏层未传 force/overwrite 时先走 writeLexicon 统一抛出 ENOVELWRITEFAIL 并保留原文件，
            // 避免在空 entries 上直接报「找不到词条」而吞掉损坏事实。
            if (f.corrupt === true && !force) {
              await writeLexicon(root, layerBook(layer), { entries: f.entries, enabled: f.enabled, force: false });
            }
            const index = f.entries.findIndex((e) => e.term === term);
            if (index >= 0) { hit = { layer, file: f, index }; break; }
          }
          assert(hit !== null, `词表中找不到词条「${term}」（用 action=list 查看现有词条）`);
          const patch = { ...shared };
          for (const key of ["kind", "scene", "note"]) {
            if (typeof args?.[key] === "string" && args[key].trim() === "") patch[key] = "";
          }
          if (args?.priority !== void 0) {
            const p = String(args.priority ?? "").trim();
            assert(p === "high" || p === "normal" || p === "", `novel_bible(section="lexicon") update 的 priority 必须是 "high"、"normal" 或空串（收到：${String(args.priority)}）`);
            patch.priority = p === "high" ? "high" : "";
          }
          if (args?.newTerm !== void 0) {
            patch.term = String(args.newTerm ?? "").trim();
          }
          if (typeof args?.enabled === "boolean") patch.enabled = args.enabled;
          assert(Object.keys(patch).length > 0, "novel_bible(section=\"lexicon\") update 至少需要提供一个要修改的字段（如 newTerm / kind / scene / note / avoid / aliases / priority / enabled）");
          const list = hit.file.entries.slice();
          // v6.2.0 修正（增量清单第 6 条）：改名先查同层是否已有同名条目——落盘时 normalizeLexiconList
          // 对同名条目按「后写覆盖前写」合并，旧版会让改名条目被原同名条目整体覆盖（字段全丢且无冲突告警）。
          let replaced = "";
          if (patch.term !== void 0 && patch.term !== term) {
            const clash = list.findIndex((e, i) => i !== hit.index && e.term === patch.term);
            if (clash !== -1) {
              assert(args?.overwrite === true, `该层已有词条「${patch.term}」：直接改名会与它合并、丢掉「${term}」的既有字段（aliases/priority/enabled 等）。请换一个名字，或显式传 overwrite=true 用「${term}」覆盖「${patch.term}」。`);
              replaced = patch.term;
              list.splice(clash, 1);
              if (clash < hit.index) hit.index -= 1; // 删除点在本条之前：索引左移，仍指向原条目
            }
          }
          // v7.3.3 修（#4）：规范化（term 为空/超过 60 字时返回 null）被拒就是**整体失败**，
          // 不能再 `?? list[hit.index]` 静默回退；否则后续仍报「已更新」+ updated:[超长名]，
          // 且 enabled:false 会在回退之后无条件执行——用户看到"成功"，名字没改，条目却被暗地停用。
          const nextEntry = normalizeLexiconEntry({ ...list[hit.index], ...patch });
          assert(nextEntry !== null, "更新后的词条未通过规范化（term 为空或超过 60 字）：本次修改全部未写入，词条保持原样。请把 newTerm 控制在 60 字以内");
          list[hit.index] = nextEntry;
          // v6.2.1：损坏层默认拒写（仅明确 force / overwrite 才允许覆盖）
          const written = await writeLexicon(root, layerBook(hit.layer), { entries: list, enabled: hit.file.enabled, force });
          const own = await readLexicon(root, scope === "global" ? "" : book);
          return {
            action,
            message: `已更新${hit.layer === "global" ? "全局层" : "本书"}词条「${term}」${patch.term ? " → 「" + patch.term + "」" : ""}${replaced ? "（原「" + replaced + "」已被覆盖）" : ""}；该层现有 ${written.count} 条。`,
            updated: [patch.term ?? term],
            entries: normalizeLexiconList(written.entries).map((e) => ({ ...e, scope: hit.layer })).slice(0, 50),
            counts: own.counts,
            files: { [hit.layer]: written.file },
            enabled: written.enabled,
            ...corruptFields(own)
          };
        });
      }

      if (action === "delete") {
        const target = scope === "global" ? GLOBAL_LEXICON_BOOK : requireBook();
        const wanted = new Set();
        if (typeof args?.term === "string" && args.term.trim() !== "") wanted.add(args.term.trim());
        for (const t of Array.isArray(args?.terms) ? args.terms : []) if (String(t).trim() !== "") wanted.add(String(t).trim());
        const clearAll = args?.all === true;
        assert(clearAll || wanted.size > 0, "delete 需要 terms（或 term）指定词条；要整层清空请显式传 all=true");
        // v6.2.0 修正（增量清单第 7 条）：读—改—写进 withFileTx
        return await withLexiconTx(root, [target], async () => {
          const current = await readLexiconFile(root, target);
          // v6.2.1 / v7.4.0（#50）：损坏层未传 force/overwrite 时统一抛出 ENOVELWRITEFAIL；
          // all=true && force=true 时允许直接写入空表重建，跳过空 entries 的「不在词表中」断言。
          const force = args?.force === true || args?.overwrite === true;
          if (current.corrupt === true) {
            if (!(clearAll && force)) {
              await writeLexicon(root, target, { entries: current.entries, enabled: current.enabled, force: false });
            }
            const written = await writeLexicon(root, target, { entries: [], enabled: current.enabled, force: true });
            const own = await readLexicon(root, target === GLOBAL_LEXICON_BOOK ? "" : book);
            return {
              action,
              message: `已强制清空损坏的${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书"}词表并重建空表（原损坏内容已丢弃）。`,
              removed: [],
              counts: own.counts,
              files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: written.file },
              enabled: written.enabled,
              ...corruptFields(own)
            };
          }
          if (clearAll && current.entries.length === 0) {
            const own = await readLexicon(root, target === GLOBAL_LEXICON_BOOK ? "" : book);
            return {
              action,
              message: `${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书"}词表本就为空（0 条），无需清空。`,
              removed: [],
              counts: own.counts,
              files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: current.file },
              enabled: current.enabled,
              ...corruptFields(own)
            };
          }
          const removed = [];
          const kept = current.entries.filter((e) => {
            if (clearAll || wanted.has(e.term)) { removed.push(e.term); return false; }
            return true;
          });
          assert(removed.length > 0, `这些词条不在${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书"}词表中：` + [...wanted].join("、"));
          const written = await writeLexicon(root, target, { entries: kept, enabled: current.enabled, force });
          const own = await readLexicon(root, target === GLOBAL_LEXICON_BOOK ? "" : book);
          return {
            action,
            message: `已从${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书"}删除 ${removed.length} 条；该层现有 ${written.count} 条。`,
            removed,
            counts: own.counts,
            files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: written.file },
            enabled: written.enabled,
            ...corruptFields(own)
          };
        });
      }

      if (action === "scan") {
        requireBook();
        const limit = optionalInt(args, "limit", 1, 400, 60);
        const { text } = await readBookAllText(root, book, exec);
        const lex = await readLexicon(root, book);
        const existing = new Set(lex.entries.map((e) => e.term));
        const candidates = extractKeywords(text, 400).map((k) => ({ term: k.word, count: k.count, exists: existing.has(k.word) })).slice(0, limit);
        const fresh = candidates.filter((c) => !c.exists).length;
        const corruptNote = lex.corrupt === true ? "（注意：有词表文件损坏，已登记状态可能不完整——详见 corruptFiles）" : "";
        return {
          action,
          message: `《${book}》正文高频词候选 ${candidates.length} 条（其中 ${fresh} 条尚未登记）。挑要模仿的词条，用 action=add（terms 数组，可批量）登记；专名建议 kind=专名 并补 avoid 通用替身词。${corruptNote}`,
          candidates,
          counts: lex.counts,
          ...corruptFields(lex)
        };
      }

      if (action === "audit") {
        requireBook();
        const chapterArg = optionalString(args, "chapter");
        const dir = bookDir(root, book);
        const lex = await readLexicon(root, book);
        const state = await readSentenceState();
        const lexiconOn = featureEnabled(state, "lexiconFirst");
        let text = "";
        let scopeText = "";
        let audit = null;
        if (chapterArg === "all" || chapterArg === "全书") {
          const chapters = await scanChapters(dir);
          // v6.2.0 修正（增量清单第 8 条）：旧版 all 分支不校验章节数，在有目录但无章节的书上给出
          // 「必用词 1 条 → 命中 0 条（覆盖率 0%）」这种伪审计结论，而单章分支会报错；这里与单章分支同口径断言。
          assert(chapters.length > 0, `作品「${book}」没有章节文件`);
          scopeText = "全书 " + chapters.length + " 章";
          // v6.2.0 修正（增量清单第 9 条）：逐章审计再合并——旧版把各章首尾拼成一份文本后取行号，
          // 报出的 Lx 既不是任何文件的真实行号、也没有章名（同一字段口径随 chapter 取值而变）。
          const parts = [];
          for (const chapter of chapters) {
            const chapterText = await readTextFile(join(dir, chapter.file), exec);
            parts.push({ label: "第" + (chapter.number ?? "?") + "章", audit: auditLexicon(lex.entries, chapterText, "") });
          }
          audit = mergeChapterAudits(parts);
        } else {
          const chapters = await scanChapters(dir);
          assert(chapters.length > 0, `作品「${book}」没有章节文件`);
          const target = chapterArg !== void 0 && chapterArg.trim() !== "" ? findChapter(chapters, chapterArg) : chapters[chapters.length - 1];
          assert(target !== void 0, `在作品「${book}」中找不到章节「${chapterArg}」（可用 novel_library(action="chapters") 查看章节列表）`);
          text = await readTextFile(join(dir, target.file), exec);
          scopeText = "第 " + (target.number ?? "?") + " 章《" + (target.title || target.file) + "》";
          audit = auditLexicon(lex.entries, text, "");
        }
        // v6.4.0（P1-2）：审计结论必须自带职责边界（旧版只报覆盖率，用户会读成"这章用词没问题"）
        const summary = audit.total === 0
          ? "词表为空：先用 action=add 登记必用词，再来审计。" + LEXICON_AUDIT_SCOPE_NOTE
          : `必用词 ${audit.total} 条 → 命中 ${audit.coveredCount} 条（覆盖率 ${audit.coverage}%），未使用 ${audit.missingCount} 条，通用词顶替 ${audit.avoidHits.length} 处。` +
            (audit.avoidHits.length > 0 ? "顶替处即「本该用必用词却写成通用说法」的位置，按行号逐处改。" : "") +
            (lexiconOn ? "" : "（注意：「必用词优先」开关当前是关闭状态，本次只是审计未生效的词表。）") +
            "审计为只读，不改正文。" + LEXICON_AUDIT_SCOPE_NOTE;
        return {
          action,
          message: `${scopeText}：${summary}`,
          audit: { scopeText, ...audit },
          counts: lex.counts,
          files: lex.files,
          // v6.2.0 修正（增量清单第 10 条）：这个键装的从来不是「被操作那一层的开关」，而是插件级
          // 「必用词优先」开关——换成独立键名，渲染层不再统一打成「本层开关」（语义串味）。
          lexiconFirst: lexiconOn,
          // v6.2.1：损坏层会让覆盖率失真（读到的是空表），必须一并告知
          ...corruptFields(lex)
        };
      }

      if (action === "export") {
        const target = scope === "global" ? GLOBAL_LEXICON_BOOK : requireBook();
        const f = await readLexiconFile(root, target);
        return {
          action,
          // v6.2.1：损坏时不能说「尚不存在」——exists 为 true 而内容是坏的，交给 corruptFiles 说明
          message: `${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书《" + book + "》"}词表导出：${f.entries.length} 条` +
            (f.exists ? "" : "（该层文件尚不存在，以下为空表）") +
            (f.corrupt === true ? "（该层文件损坏，本次按空表导出）" : ""),
          entries: f.entries.map((e) => ({ ...e, scope: target === GLOBAL_LEXICON_BOOK ? "global" : "book" })),
          counts: { book: target === GLOBAL_LEXICON_BOOK ? 0 : f.entries.length, global: target === GLOBAL_LEXICON_BOOK ? f.entries.length : 0, effective: f.entries.length },
          files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: f.file },
          enabled: f.enabled,
          ...corruptFields(f, f.file)
        };
      }

      if (action === "toggle") {
        const target = scope === "global" ? GLOBAL_LEXICON_BOOK : requireBook();
        assert(typeof args?.enabled === "boolean", "toggle 需要 enabled=true/false");
        // v6.2.0 修正（增量清单第 7 条）：读—改—写进 withFileTx
        return await withLexiconTx(root, [target], async () => {
          const f = await readLexiconFile(root, target);
          // v6.2.1：损坏层默认拒写（toggle 的确认参数就是 force / overwrite）
          const force = args?.force === true || (f.corrupt === true && args?.overwrite === true);
          const written = await writeLexicon(root, target, { entries: f.entries, enabled: args.enabled, force });
          const own = await readLexicon(root, target === GLOBAL_LEXICON_BOOK ? "" : book);
          const state = await readSentenceState();
          return {
            action,
            message: `${target === GLOBAL_LEXICON_BOOK ? "全局层" : "本书"}词表已${args.enabled ? "开启" : "关闭"}（${written.count} 条）。` +
              `整插件级的功能开关是「必用词优先」lexiconFirst（当前${featureEnabled(state, "lexiconFirst") ? "开" : "关"}），用 novel_system(action="config") 的 features:{lexiconFirst:true/false} 或侧边栏开关。`,
            counts: own.counts,
            files: { [target === GLOBAL_LEXICON_BOOK ? "global" : "book"]: written.file },
            enabled: written.enabled,
            ...corruptFields(own)
          };
        });
      }

      throw new Error("未知 action：" + action + "（可用：list/add/update/delete/import/scan/audit/export/toggle）");
    }
  });
}

/**
 * v7.3.3 修（#28）：登记/更新语用规范时，仪式正则也要过 `validatePattern`。
 * 旧版只有扫描（continuity_check）与 fixplan 校验，register 路径直接收下非法模式——
 * 用户以为登记成功了，直到真正扫描才炸（或卡死）。这里与扫描侧同一判据：reject 即拒绝登记并明确报错。
 */
function assertRitualPatternsValid(speechStyle) {
  if (!speechStyle || !Array.isArray(speechStyle.ritualBadPatterns)) return;
  // v7.3.3（#28）：登记阶段只拦「**扫起来会卡死或根本跑不了**」的模式，放行「只是误报风险大」的模式。
  //
  // 为什么要按 `code` 分而不是按 `level === "reject"` 一刀切：validatePattern 的 reject 是**扫描语境**下的
  // 语义（「这条模式不参与扫描」），不等于「不许登记」。两类典型：
  //   · `(a+)+` / `a*a*a*` → code "redos"：嵌套量词/多项式回溯，扫一章能跑到几十秒，**必须登记时就拦**；
  //   · `上.*香`           → code "wildcard"：会跨句误报，但**用户的既定契约是「登记照收、扫描时列为
  //                          『未生效候选』并说明原因」**（`false-positive-test.mjs` 正是先登记成功、再断言
  //                          扫描报「未生效」）。在这里拒绝登记会把这条既有能力直接砍掉，也会让存量
  //                          settings.json 里这类模式在下次 update 时突然报错。
  for (let i = 0; i < speechStyle.ritualBadPatterns.length; i += 1) {
    const pattern = speechStyle.ritualBadPatterns[i];
    const verdict = validatePattern(pattern);
    // v8.2.0（#96）：仅拦截 level==="reject"（syntax / empty / too-long / exec-throws / redos），
    // 放行 level==="warn"（如 ^上香$ / 上{1,}香）与 wildcard（扫描侧披露），与 continuity.js / fixplan.js 对齐
    if (verdict.ok || verdict.level !== "reject" || verdict.code === "wildcard") continue;
    assert(false, "speechStyle.ritualBadPatterns[" + i + "] 无法用于扫描：/" + String(pattern) + "/ — " + verdict.reason
      + (verdict.suggestion ? "。建议：" + verdict.suggestion : ""));
  }
}
function registerNovelSettings(ctx, config) {
  ctx.tools.register({
    name: "_settings",
    description: "五表设定管理（character/location/item/timeline/worldview）。",
    parameters: {
      type: "object",
      properties: {
        book: { type: "string", description: "书名" },
        category: { type: "string", enum: ["character", "location", "item", "timeline", "worldview"], description: "表类别(detect固定worldview)" },
        action: { type: "string", enum: ["list", "add", "update", "delete", "scan", "detect", "packs"], description: "操作(scan提候选/detect判基准/packs列题材包)" },
        name: { type: "string", description: "条目名(timeline用day)" },
        description: { type: "string", description: "描述" },
        traits: { type: "string", description: "性格外貌" },
        relationships: { type: "string", description: "关系" },
        alias: { type: "array", items: { type: "string" }, description: "别名" },
        firstSeen: { type: "string", description: "首现章" },
        owner: { type: "string", description: "持有者" },
        status: { type: "string", description: "状态" },
        lastSeen: { type: "string", description: "近现章" },
        day: { type: "string", description: "timeline时间点(改名传name+day)" },
        event: { type: "string", description: "事件" },
        chapter: { type: "string", description: "章节" },
        notes: { type: "string", description: "备注" },
        basis: { type: "string", description: "文化基准" },
        pack: { type: "string", description: "题材包ID(worldview)" },
        ritual: { type: "string", description: "仪式规范" },
        speechStyle: { type: "object", additionalProperties: true, description: "语用JSON(title/honorBad/ritualBadPatterns/tone)" },
        bannedWords: { type: "array", items: { type: "string" }, description: "禁用词" },
        allowWords: { type: "array", items: { type: "string" }, description: "本书豁免词(仅限本书)" },
        recommended: { type: "object", additionalProperties: true, description: "替代词映射" },
        root: { type: "string", description: "书库根" }
      },
      required: ["book"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          category: { type: "string" },
          action: { type: "string" },
          characters: { type: "array", items: { type: "object", additionalProperties: true } },
          locations: { type: "array", items: { type: "object", additionalProperties: true } },
          items: { type: "array", items: { type: "object", additionalProperties: true } },
          timeline: { type: "array", items: { type: "object", additionalProperties: true } },
          worldview: { type: "array", items: { type: "object", additionalProperties: true } },
          culture: { type: "string" },
          confidence: { type: "number" },
          scores: { type: "object", additionalProperties: true },
          evidence: { type: "object", additionalProperties: true },
          total: { type: "integer" },
          genre: { type: "object", additionalProperties: true },
          theme: { type: "object", additionalProperties: true },
          candidates: { type: "array", items: { type: "string" } },
          packs: { type: "array", items: { type: "object", additionalProperties: true } },
          activePack: { type: "object", additionalProperties: true },
          warnings: { type: "array", items: { type: "object", additionalProperties: true } },
          message: { type: "string" }
        },
        required: ["book", "category", "action"]
      },
      render: (_args, value) => {
        const lines = [`<path>novels/${value.book}</path>`, "<type>novel-settings</type>", "<content>", ""];
        if (value.message) lines.push(value.message);
        if (value.action === "packs" || Array.isArray(value.packs)) {
          const packs = Array.isArray(value.packs) ? value.packs : [];
          if (value.activePack && value.activePack.id) {
            lines.push(`当前激活题材包：${value.activePack.name || value.activePack.id}（id: ${value.activePack.id}，来源: ${value.activePack.source || "unknown"}，文化基准: ${value.activePack.baseCulture || "未指定"}）`);
          } else {
            lines.push("当前激活题材包：无（使用设定表或默认基准）");
          }
          lines.push("", `可用题材包（${packs.length} 套）：`);
          for (const p of packs) {
            const aliases = Array.isArray(p.aliases) && p.aliases.length > 0 ? ` | 别名: ${p.aliases.slice(0, 6).join("/")}` : "";
            const bannedCount = Array.isArray(p.bannedWords) ? p.bannedWords.length : 0;
            const allowCount = Array.isArray(p.allowWords) ? p.allowWords.length : 0;
            const muteCats = Array.isArray(p.slopMuteCategories) && p.slopMuteCategories.length > 0 ? ` | 豁免套话类: ${p.slopMuteCategories.join(",")}` : "";
            const rejNote = Array.isArray(p.rejectedPatterns) && p.rejectedPatterns.length > 0 ? ` | 已剔除正则=${p.rejectedPatterns.length}` : "";
            const activeMark = value.activePack && value.activePack.id === p.id ? " ★当前生效" : "";
            lines.push(`  - [${p.source === "custom" ? "自定义" : "内置"}] ${p.id}（${p.name}）${activeMark}：基准=${p.baseCulture || "-"} | 禁词=${bannedCount} | 豁免=${allowCount}${muteCats}${rejNote}${aliases}${p.description ? " — " + p.description : ""}`);
          }
          if (Array.isArray(value.warnings) && value.warnings.length > 0) {
            lines.push("", `规则告警（${value.warnings.length} 条）：`);
            for (const w of value.warnings) lines.push(`  - [${w.id || w.file}] ${w.reason}`);
          }
          lines.push("", "</content>");
          return [{ type: "text", text: lines.join("\n") }];
        }
        const categoryLabel = { character: "人物卡", location: "地点卡", item: "道具清单", timeline: "时间线", worldview: "世界观/用语规范" }[value.category] ?? value.category;
        // v4.0.0 修正：按 category 取对应表（旧版 ?? 链因 list/scan 恒返回全部五张表而永不前进）
        const listKeyOf = { character: "characters", location: "locations", item: "items", timeline: "timeline", worldview: "worldview" }[value.category];
        const list = (listKeyOf && Array.isArray(value[listKeyOf]) ? value[listKeyOf] : null) ?? value.characters ?? value.locations ?? value.items ?? value.timeline ?? value.worldview ?? [];
        lines.push(`${categoryLabel}（${list.length} 条）：`);
        for (const e of list) {
          // v3.7.0 ⑧：无 day 不拼接 "undefined"
          const dayPart = e.day ? e.day + (e.event ? " " + e.event : "") : (e.event || "");
          const extra = [e.traits, e.description, e.relationships, e.owner, e.status, e.lastSeen, dayPart, e.basis, e.pack ? "题材包:" + e.pack : "", e.ritual, Array.isArray(e.bannedWords) ? "禁用词:" + e.bannedWords.join("/") : "", e.recommended ? "替代:" + Object.entries(e.recommended).map(([k, v]) => k + "→" + v).join("/") : ""].filter(Boolean).join(" | ");
          lines.push(`  - ${e.name}${extra ? "：" + extra : ""}${e.chapter ? "（" + e.chapter + "）" : ""}`);
        }
        if (value.culture && value.evidence) {
          const cultureDisplay = value.message ?? (value.culture === "mixed" ? "东西方混合" : (CULTURE_MARKERS[value.culture]?.label ?? value.culture));
          lines.push(`判断结果：${cultureDisplay}（西${value.scores?.western ?? 0} / 东${value.scores?.eastern ?? 0} / 现${value.scores?.modern ?? 0}）`);
          lines.push("证据：" + (value.evidence.western ?? []).slice(0, 5).join(" ") + " | " + (value.evidence.eastern ?? []).slice(0, 5).join(" ") + " | " + (value.evidence.modern ?? []).slice(0, 5).join(" "));
        }
        if (Array.isArray(value.candidates) && value.candidates.length > 0) {
          lines.push("", "扫描候选（供登记）：");
          for (const cand of value.candidates) lines.push("  ? " + cand);
        }
        lines.push("", "</content>");
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_bible");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const isDetect = args?.action === "detect";
      const isPacks = args?.action === "packs";
      const category = (isDetect || isPacks) ? "worldview" : ["character", "location", "item", "timeline", "worldview"].includes(args?.category) ? args.category : "character";
      const action = ["add", "update", "delete", "scan", "detect", "packs"].includes(args?.action) ? args.action : "list";
      const root = resolveRoot(config, args, exec);
      // v3.9.5 修正：读-改-写事务化——并发 add/update/delete/scan 不再基于同一旧快照互相整表覆盖（丢更新）
      const settingsDataFile = settingsFile(root, book);
      // v6.2.0 修正（旧清单第 23 条）：事务体抽成函数，scan/detect/packs（纯读）在下方绕开写事务
      const runSettingsBody = async function () {
      const data = await readSettings(root, book);
      let message = "";
      const categoryLabel = { character: "人物卡", location: "地点卡", item: "道具清单", timeline: "时间线", worldview: "世界观/用语规范" }[category] ?? category;
      const listKey = { character: "characters", location: "locations", item: "items", timeline: "timeline", worldview: "worldview" }[category];
      const list = data[listKey];
      if (action === "packs") {
        const listed = listPacks(root);
        const reversedWorldview = (Array.isArray(data.worldview) ? data.worldview : []).filter((e) => e && typeof e === "object").slice().reverse();
        const packEntry = reversedWorldview.find((e) => typeof e.pack === "string" && e.pack.trim() !== "");
        const active = resolvePackForBook({ packId: packEntry ? packEntry.pack.trim() : "", book, root });
        const activePack = active ? {
          id: active.id,
          name: active.name,
          source: active.source,
          baseCulture: active.baseCulture,
          slopMuteCategories: Array.isArray(active.slopMuteCategories) ? active.slopMuteCategories.slice() : []
        } : null;
        const errNote = listed.errors.length > 0 ? `（另有 ${listed.errors.length} 个自定义包解析跳过）` : "";
        const warnNote = listed.warnings.length > 0 ? `（另有 ${listed.warnings.length} 条规则告警，含被剔除正则或继承截断）` : "";
        const activeNote = activePack ? `；当前激活：${activePack.name}（${activePack.id}）` : "；当前未激活题材包";
        return {
          book,
          category: "worldview",
          action: "packs",
          packs: listed.packs,
          ...(activePack ? { activePack } : {}),
          ...(listed.warnings.length > 0 ? { warnings: listed.warnings } : {}),
          message: `共 ${listed.packs.length} 套可用题材包${activeNote}${errNote}${warnNote}`
        };
      } else if (action === "add") {
        const name = optionalString(args, "name") ?? optionalString(args, "day");
        assert(name !== void 0, "novel_bible(section=\"settings\", action=\"add\") 需要 name（timeline 用 day）参数");
        const entry = { name };
        // v3.7.0 ⑤ / v8.2.0（#132）：timeline 显式传 day 时优先保留，缺省时回退 name
        if (category === "timeline") entry.day = optionalString(args, "day") ?? name;
        for (const key of ["description", "traits", "relationships", "firstSeen", "owner", "status", "lastSeen", "event", "chapter", "notes", "basis", "ritual"]) {
          if (args?.[key] !== void 0) entry[key] = String(args[key]);
        }
        if (Array.isArray(args?.alias)) entry.alias = args.alias.map(String);
        if (Array.isArray(args?.bannedWords)) entry.bannedWords = args.bannedWords.map(String);
        if (args?.recommended !== void 0 && args.recommended !== null && typeof args?.recommended === "object") entry.recommended = { ...args.recommended };
        let packNote = "";
        if (category === "worldview") {
          if (args?.pack !== void 0) {
            assert(typeof args.pack === "string", "novel_bible(section=\"settings\", action=\"add\") 的 pack 必须是字符串");
            const packVal = args.pack.trim();
            if (packVal !== "") {
              assert(isValidPackId(packVal), "题材包 ID「" + packVal.slice(0, 40) + "」含非法字符（仅允许 1~64 位字母数字下划线连字符或中文，禁止 / \\ .. 与控制字符）");
              const matched = loadPack(packVal, root);
              entry.pack = packVal;
              packNote = matched
                ? `（已匹配题材包：${matched.name}[${matched.id}]）`
                : `（提示：未在内置或书库 packs 目录匹配到「${packVal}」，已保留设定待后续配置）`;
            }
          }
          // v6.5.0：本书用词豁免（allowWords）——「这个词在本书里是对的」的登记入口。
          // 过滤逻辑本身在 core.resolveStyleRule（单一裁决点，开写包/审计/改稿台共用），
          // 这里**只负责收下并净化输入**，不做任何过滤判定。
          // 净化不可省：这个字段会原样进静音集合，脏数据（null/数字/空白/超长/重复）会让
          // 静音表变成噪声——例如重复词会让 sources.muted 的计数虚高，用户读到的"静音了几个词"就是假的。
          if (args?.allowWords !== void 0) {
            const seenAllow = new Set();
            const allowList = [];
            for (const item of Array.isArray(args.allowWords) ? args.allowWords : []) {
              const w = String(item ?? "").trim().slice(0, 40);
              if (w === "" || seenAllow.has(w)) continue;
              seenAllow.add(w);
              allowList.push(w);
              if (allowList.length >= 200) break; // 上限：豁免表是给人看的，不该无限长
            }
            if (allowList.length > 0) entry.allowWords = allowList;
          }
          // v4.0.0 修正：补 null 判断（typeof null === "object" 时旧版会写入空 speechStyle，
          // 反而跳过下方按 basis 自动推导语用规范的分支）
          if (args?.speechStyle !== void 0 && args.speechStyle !== null && typeof args?.speechStyle === "object") {
            // 显式传入的 speechStyle 优先
            entry.speechStyle = { ...args.speechStyle };
            // v7.3.3 修（#28）：用户登记的正则当场校验（非法立即报错，不再等到扫描才炸）
            assertRitualPatternsValid(entry.speechStyle);
          } else {
            // v3.9.5 修正：自动语用规范改为“单一判定、一次赋值”。旧实现是两块独立逻辑：
            // 先按裸“中/东”正则把“中世纪”误判为 eastern 写入 speechStyle+ritual，
            // 第二块又按“欧/教堂”覆盖为 western，而 ritual 已写入 eastern 值 → 两字段来源分裂。
            const basisText = String(args?.basis ?? "");
            // v6.4.0（P0-4）：判据抽到 core.hintCulture —— 与 resolveStyleRule 决定「用哪张默认表」
            // 用的是**同一套**判据。此前这里是内联的三个正则，与审计侧各判一次，两边可能给出
            // 不同文化基准（登记时说西方、审计时按正文判成东方），词表方向就会反过来。
            const detected = hintCulture(basisText);
            if (detected.culture === "eastern") {
              entry.speechStyle = {
                title: SPEECH_STYLE_RULES.eastern.titleGuideline,
                honorBad: SPEECH_STYLE_RULES.eastern.honorBad,
                honorGood: { ...SPEECH_STYLE_RULES.eastern.honorGood },
                ritualBadPatterns: SPEECH_STYLE_RULES.eastern.ritualBadPatterns.map((x) => x.source),
                ritualGoodNote: SPEECH_STYLE_RULES.eastern.ritualGoodNote,
                tone: SPEECH_STYLE_RULES.eastern.toneGuideline
              };
              if (!entry.ritual) entry.ritual = SPEECH_STYLE_RULES.eastern.ritualGoodNote;
            } else if (detected.culture === "western") {
              entry.speechStyle = {
                title: SPEECH_STYLE_RULES.western.titleGuideline,
                honorBad: SPEECH_STYLE_RULES.western.honorBad,
                honorGood: { ...SPEECH_STYLE_RULES.western.honorGood },
                ritualBadPatterns: SPEECH_STYLE_RULES.western.ritualBadPatterns.map((x) => x.source),
                ritualGoodNote: SPEECH_STYLE_RULES.western.ritualGoodNote,
                tone: SPEECH_STYLE_RULES.western.toneGuideline
              };
              if (!entry.ritual) entry.ritual = SPEECH_STYLE_RULES.western.ritualGoodNote;
            }
          }
        }
        list.push(entry);
        message = `已登记 ${categoryLabel}：${name}${packNote}`;
        await writeSettings(root, book, data);
        // v1.0.2：add 返回单条
        const result = { book, category, action, message };
        result[listKey] = [normalizeSettingEntry(entry)];
        return result;
      } else if (action === "update" || action === "delete") {
        const name = optionalString(args, "name") ?? optionalString(args, "day");
        assert(name !== void 0, `novel_bible(section="settings", action="${action}") 需要 name（timeline 用 day）参数`);
        // v3.5.0 M10：timeline 条目 name=day 值——update 按新 day 传时双查（name 或 day 字段）
        // v4.0.0 修正：脏条目（null/标量）守卫——旧版 e.name 在坏数据上直接 TypeError 打挂整个工具
        const index = list.findIndex((e) => e && typeof e === "object" && (e.name === name || (category === "timeline" && e.day === name)));
        assert(index !== -1, category === "timeline"
          ? `${categoryLabel}中不存在「${name}」。timeline 的定位标识是登记时的 day（add 时与 name 同值）：update/delete 请传 name=旧标识；改名时同时传 name=旧标识 与 day=新标识。`
          : `${categoryLabel}中不存在「${name}」`);
        if (action === "delete") {
          list.splice(index, 1);
          message = `已删除 ${categoryLabel}：${name}`;
        } else {
          const oldDay = category === "timeline" ? list[index].day : void 0; // v3.9.0：改名同步前记录旧 day
          for (const key of ["description", "traits", "relationships", "firstSeen", "owner", "status", "lastSeen", "event", "chapter", "notes", "basis", "ritual"]) {
            if (args?.[key] !== void 0) list[index][key] = String(args[key]);
          }
          // v3.9.0 / v7.4.0（#14）：timeline 的 day 变更时先 .trim() 并校验非空，再同步 name
          if (category === "timeline" && args?.day !== void 0) {
            const nextDay = String(args.day ?? "").trim();
            assert(nextDay !== "", "novel_bible(section=\"settings\", action=\"update\") 的 day 不能为空");
            list[index].day = nextDay;
            if (list[index].name === oldDay || !list[index].name) {
              list[index].name = nextDay;
            }
          }
          // v3.5.0 #13：speechStyle 对象字段（update 也要支持）
          if (args?.speechStyle !== void 0 && args.speechStyle !== null && typeof args.speechStyle === "object") {
            list[index].speechStyle = { ...(list[index].speechStyle ?? {}), ...args.speechStyle };
            // v7.3.3 修（#28）：update 同样在写入前校验仪式正则（与 add / 扫描侧同一判据）
            assertRitualPatternsValid(list[index].speechStyle);
          }
          if (Array.isArray(args?.alias)) list[index].alias = args.alias.map(String);
          if (Array.isArray(args?.bannedWords)) list[index].bannedWords = args.bannedWords.map(String);
          // v6.5.0：逐词静音也要能原地改（否则用户想取消某词豁免只能删掉整条重加）。
          // 与 add 分支同一套净化口径：数组 / String / trim / 去空 / 去重 / 单项限长 40 / 最多 200 条。
          if (Array.isArray(args?.allowWords)) {
            const seen = new Set();
            const cleaned = [];
            for (const raw of args.allowWords) {
              const w = String(raw ?? "").trim().slice(0, 40);
              if (w === "" || seen.has(w)) continue;
              seen.add(w);
              cleaned.push(w);
              if (cleaned.length >= 200) break;
            }
            list[index].allowWords = cleaned;
          }
          if (args?.recommended !== void 0 && args.recommended !== null && typeof args?.recommended === "object") list[index].recommended = { ...args.recommended };
          let updatePackNote = "";
          if (category === "worldview" && args?.pack !== void 0) {
            assert(typeof args.pack === "string", "novel_bible(section=\"settings\", action=\"update\") 的 pack 必须是字符串");
            const packVal = args.pack.trim();
            if (packVal === "") {
              delete list[index].pack;
              updatePackNote = "（已清除题材包绑定）";
            } else {
              assert(isValidPackId(packVal), "题材包 ID「" + packVal.slice(0, 40) + "」含非法字符（仅允许 1~64 位字母数字下划线连字符或中文，禁止 / \\ .. 与控制字符）");
              const matched = loadPack(packVal, root);
              list[index].pack = packVal;
              updatePackNote = matched
                ? `（已匹配题材包：${matched.name}[${matched.id}]）`
                : `（提示：未在内置或书库 packs 目录匹配到「${packVal}」，已保留设定待后续配置）`;
            }
          }
          message = `已更新 ${categoryLabel}：${name}${updatePackNote}`;
        }
        await writeSettings(root, book, data);
        // v1.0.2：update 返回单条
        if (action === "update") {
          // v3.9.0：改名后 lastSettingName 可能已失效（name 跟随 day 变更）——直接用索引取
          const updated = list[index];
          const result = { book, category, action, message };
          // v6.2.0 修正（旧清单第 16 条）：这里原是三元的 `updated ? [...] : []`——上方已 assert(index !== -1)、
          // 且查找谓词保证元素是非空对象，故 `[]` 分支恒不可达，删掉死分支。
          result[listKey] = [normalizeSettingEntry(updated)];
          return result;
        }
      } else if (action === "scan") {
        // v3.9.5 修正：scan 真正按 category 分派候选（旧实现注释承诺“道具含 owner”扫描，实际任何类别都只返回人物候选）
        const dir = bookDir(root, book);
        const chapters = await scanChapters(dir);
        let text = "";
        // v7.3.1 修（#15）：逐章拼接必须补分隔符——章末无换行时相邻章会粘成一个词，
        // 扫描出正文里并不存在的人名/地点候选（口径与本文件 :1055 / :1434 一致）。
        for (const chapter of chapters) {
          const chapterText = await readTextFile(join(dir, chapter.file), exec);
          text += chapterText.endsWith("\n") ? chapterText : chapterText + "\n";
        }
        const known = new Set(normalizeSettingList(list).map((e) => e.name));
        const pick = (cands) => cands.filter(([n, count]) => count >= 2 && !known.has(n)).map(([n, count]) => n + "（" + count + "次）").slice(0, 15);
        let candidates = [];
        let kindLabel = "人物候选";
        if (category === "character") {
          const nameCounts = new Map();
          // v4.0.0 修正：量词改懒惰（"琉璃说道" 不再被吃成"琉璃说"）
          for (const m of text.matchAll(/([\u4e00-\u9fff]{2,3}?)(?:说|道|问|喊|叫|笑|叹|点头|摇头)/g)) {
            const n = m[1];
            // v3.5.0 #23：伪人名过滤（与 novel_keywords 一致）——代词/功能词开头的不是名字
            if (/^[他她我你它又再还这那谁]./.test(n)) continue;
            if (!["那个", "这个", "什么", "怎么", "自己", "她们", "他们", "你们", "我们"].includes(n)) {
              nameCounts.set(n, (nameCounts.get(n) ?? 0) + 1);
            }
          }
          candidates = pick([...nameCounts.entries()]);
        } else if (category === "location") {
          const locCounts = new Map();
          for (const m of text.matchAll(/(?:回到|来到|走进|离开|路过|奔向|赶赴|躲进|藏进|出了|进了)([\u4e00-\u9fff]{2,5})(?=[的里中前后处。，,！？!?]|$)/g)) {
            const n = m[1];
            if (!/^(自己|他们|她们|我们|你们|这个|那个|什么)/.test(n)) locCounts.set(n, (locCounts.get(n) ?? 0) + 1);
          }
          candidates = pick([...locCounts.entries()]);
          kindLabel = "地点候选";
        } else if (category === "item") {
          const itemCounts = new Map();
          // v6.2.0 修正（旧清单第 18 条）：补右边界断言，与地点分支同口径——
          // 旧版无右边界会抓到句子碎片（"一顶帽子被风吹走了" → 候选「帽子被风吹走」）。
          for (const m of text.matchAll(/(?:一把|一柄|一顶|一枚|一件|一块|一条|一盏|一封|一叠|几件|抓起|拿起|握紧|掏出|收好|放下)([\u4e00-\u9fff]{2,6})(?=[的里中前后处。，,！？!?]|$)/g)) {
            const n = m[1];
            if (!/^(自己|他们|她们|我们|你们|这个|那个|什么|一点)/.test(n)) itemCounts.set(n, (itemCounts.get(n) ?? 0) + 1);
          }
          candidates = pick([...itemCounts.entries()]);
          kindLabel = "道具候选";
        } else {
          // timeline/worldview 不适用“正文高频词”式扫描：时间线建议用 add 登记（day 作标识），世界观用 detect
          candidates = [];
          kindLabel = category === "timeline" ? "时间线候选（建议用 add 登记时间点）" : "世界观候选（建议用 detect 自动判断）";
        }
        message = `扫描全书，提取 ${candidates.length} 个${kindLabel}`;
        const result = { book, category, action, candidates, message };
        result.characters = normalizeSettingList(data.characters);
        result.locations = normalizeSettingList(data.locations);
        result.items = normalizeSettingList(data.items);
        result.timeline = normalizeSettingList(data.timeline);
        result.worldview = normalizeSettingList(data.worldview);
        return result;
      } else if (action === "detect") {
        const dir = bookDir(root, book);
        const chapters = await scanChapters(dir);
        let text = "";
        // v7.3.1（#15 同类，清单漏报）：逐章拼接必须补分隔符——章末没有换行时，
        // 上一章的末字会和下一章的首字粘成词，detect 会据此产出正文里根本不存在的候选。
        for (const chapter of chapters) {
          const part = await readTextFile(join(dir, chapter.file), exec);
          text += part.endsWith("\n") ? part : part + "\n";
        }
        const detection = detectCulture(text);
        const result = { book, category: "worldview", action, ...detection };
        // v1.5.0：题材/流派检测受功能开关控制（关=只输出文化基准）
        const featState = await readSentenceState();
        let genreNote = "";
        let themeNote = "";
        if (featureEnabled(featState, "genreTheme")) {
          const genre = detectGenre(text);
          const theme = detectTheme(text);
          result.genre = genre;
          result.theme = theme;
          genreNote = genre.dominant ? "｜流派：" + genre.dominant : "";
          themeNote = theme.dominant ? "｜题材：" + theme.dominant + (theme.secondary ? "/" + theme.secondary : "") : "";
        }
        result.worldview = normalizeSettingList(data.worldview);
        const cultureLabel = detection.culture === "mixed"
          ? "东西方混合"
          : (CULTURE_MARKERS[detection.culture]?.label ?? "无法判断（词表未命中）");
        result.message = `自动判断：${cultureLabel}（置信度 ${Math.round(detection.confidence * 100)}%）${genreNote}${themeNote}`;
        return result;
      }
      // v3.7.0 ⑨：total 在 list（默认）返回块——schema 契约（上轮误加进 scan 分支）
      const result = { book, category, action };
      // v6.2.0 修正（旧清单第 22 条）：total 原用未过滤的原始数组长度（readSettings 只保证外层是数组，
      // 不过滤数组内的 null/1），与同一次返回的条目数不一致（实测 characters:[null,{...}] → total=2 但只输出 1 条）。
      const normalized = {
        characters: normalizeSettingList(data.characters),
        locations: normalizeSettingList(data.locations),
        items: normalizeSettingList(data.items),
        timeline: normalizeSettingList(data.timeline),
        worldview: normalizeSettingList(data.worldview)
      };
      result.total = Object.values(normalized).reduce((n, list2) => n + list2.length, 0);
      Object.assign(result, normalized);
      if (message) result.message = message;
      return result;
      };
      // v7.4.0（#54）/ v8.2.0（#99）：list / scan / detect / packs 均属纯只读操作，不写盘、不创建 .lock 文件。
      return (action === "list" || action === "scan" || action === "detect" || action === "packs")
        ? await runSettingsBody()
        : await withFileTx(settingsDataFile, runSettingsBody);
    }
  });
}

function registerNovelSummary(ctx, config) {
  ctx.tools.register({
    name: "_summary",
    description: "章节摘要管理。",
    parameters: {
      type: "object",
      properties: {
        book: { type: "string", description: "书名" },
        action: { type: "string", enum: ["list", "get", "add", "update", "delete"], description: "操作(默认list)" },
        chapter: { type: "string", description: "章节" },
        summary: { type: "string", description: "摘要(200-500字)" },
        keyEvents: { type: "array", items: { type: "string" }, description: "关键事件" },
        keySettings: { type: "array", items: { type: "string" }, description: "关键设定" },
        root: { type: "string", description: "书库根" }
      },
      required: ["book"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          action: { type: "string" },
          summaries: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                chapter: { type: "string" },
                summary: { type: "string" },
                keyEvents: { type: "array", items: { type: "string" } },
                keySettings: { type: "array", items: { type: "string" } },
                updatedAt: { type: "string" }
              },
              required: ["chapter", "summary"]
            }
          },
          message: { type: "string" }
        },
        required: ["book", "action", "summaries"]
      },
      render: (_args, value) => {
        const lines = [`<path>novels/${value.book}</path>`, "<type>novel-summary</type>", "<content>", ""];
        if (value.message) lines.push(value.message);
        for (const s of value.summaries) {
          lines.push(`【${s.chapter}】`);
          lines.push(s.summary);
          if (Array.isArray(s.keyEvents) && s.keyEvents.length > 0) lines.push("关键事件：" + s.keyEvents.join("；"));
          if (Array.isArray(s.keySettings) && s.keySettings.length > 0) lines.push("关键设定：" + s.keySettings.join("；"));
          lines.push("");
        }
        lines.push("</content>");
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_bible");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const action = ["get", "add", "update", "delete"].includes(args?.action) ? args.action : "list";
      const root = resolveRoot(config, args, exec);
      // v3.9.5 修正：读-改-写事务化——并发 add/update/delete 不再基于同一旧快照互相整表覆盖（丢更新）
      const summaryDataFile = summariesFile(root, book);
      const runSummaryBody = async function () {
      // v4.3.0：读盘后立即套用 cleanSummaryEntry 白名单（与 list/get 同口径）——旧版把磁盘原文直接交给
      // findIndex(s => s.chapter)/sort(a.chapter)，脏条目（null/字符串）会抛 TypeError 让整次调用失败；
      // settings/plots 早有 normalizeSettingList/normalizePlotEntry 守卫，summary 一直缺
      const summaries = (await readSummaries(root, book)).map(cleanSummaryEntry).filter(Boolean);
      let message = "";
      if (action !== "list") {
        const chapterArg = optionalString(args, "chapter");
        assert(chapterArg !== void 0, `novel_bible(section="summary", action="${action}") 需要 chapter 参数`);
        // v6.2.0 修正（旧清单第 20 条）：槽位统一为 findChapter 解析出的规范章号。
        // 旧版只对参数做 normalizeChapterKey，而**标题不参与归一**：按标题 add chapter="初遇" 存下的键是「初遇」，
        // 之后用「第01章」或「第01章 初遇.md」查同一章都查不到（无报错、无 message），换个别名再 add 还会
        // push 出第二个槽位——同一章两条摘要。这里对「参数」与「已存条目键」都做一次规范解析后比较。
        const chapters = await scanChapters(bookDir(root, book)).catch((e) => {
          // v6.6.0：扫不到章节 → 摘要章号按参数自身的归一键匹配；与「这本书还没有章节」在结果上一样。
          // 注意 cause：scanChapters 把 ENOENT 包成友好错误（code 落在 cause 上），只看 e.code
          // 会把最常见的「书目录还不存在」记成故障 ✗（探针实测的假阳性）
          if (e?.code !== "ENOENT" && e?.cause?.code !== "ENOENT") {
            logEvent("silent_skip", { book, level: "warn", detail: "章节扫描失败（摘要章号按参数归一键匹配）：" + String(e?.message ?? e) });
          }
          return [];
        });
        const canonKey = (value) => {
          try {
            const hit = findChapter(chapters, value);
            if (hit) return normalizeChapterKey(hit.number !== void 0 ? "第" + hit.number + "章" : hit.file);
          } catch { /* 同名多文件等歧义：退回参数自身的归一键 */ }
          return normalizeChapterKey(value);
        };
        const chapterKey = canonKey(chapterArg);
        let index = summaries.findIndex((s) => canonKey(s.chapter) === chapterKey);
        if (index === -1) {
          // 兜底：章节文件不可解析（尚未建章）时仍按旧口径的归一键比较
          const normArg = normalizeChapterKey(chapterArg);
          index = summaries.findIndex((s) => normalizeChapterKey(s.chapter) === normArg);
        }
        if (action === "get") {
          // v4.0.0 修正：get 与 list 共用白名单清洗（旧版透传磁盘原文，脏键会让宿主拒绝整次调用）
          const found = index !== -1 ? [summaries[index]] : [];
          return { book, action, summaries: found.map(cleanSummaryEntry).filter(Boolean) };
        }
        if (action === "delete") {
          // v3.9.5 修正：不存在时不再假报“已删除”并空写盘
          assert(index !== -1, `尚未保存 ${chapterArg} 的摘要，无需删除`);
          summaries.splice(index, 1);
          message = `已删除 ${chapterArg} 的摘要`;
        } else {
          const summary = optionalString(args, "summary");
          assert(summary !== void 0, `novel_bible(section="summary", action="${action}") 需要 summary 参数`);
          const entry = {
            chapter: chapterKey, // v6.2.0：存规范章号（2/第2章/第02章.md/标题 都归一到同一槽位）
            summary,
            keyEvents: Array.isArray(args?.keyEvents) ? args.keyEvents.map(String) : void 0,
            keySettings: Array.isArray(args?.keySettings) ? args.keySettings.map(String) : void 0,
            updatedAt: new Date().toISOString() // v4.0.0 修正：只在真正写入时取时间戳（旧版 list/get/delete 路径也算了但没用）
          };
          if (index !== -1) summaries[index] = entry;
          else summaries.push(entry);
          message = `已保存 ${chapterArg} 的摘要`;
        }
        await mkdir(dirname(summariesFile(root, book)), { recursive: true });
        await atomicWriteJson(summariesFile(root, book), { book, summaries });
        await noteRoot(root); // v3.9.0：summary 写操作记录书库根
        // v1.0.2：add/update 返回单条确认（不再返回全量列表）
        if (action === "add" || action === "update") {
          // v4.0.0 修正：复用 cleanSummaryEntry（与 get/list 同一套白名单）
          const single = cleanSummaryEntry(summaries[index !== -1 ? index : summaries.length - 1]);
          return { book, action, message, summaries: single ? [single] : [] };
        }
      }
      // v3.5.0 #30：按章号数值排序
      // v7.0.1 修正（审查 #53）：无章号条目的兜底值由硬编码 999 改为 Number.MAX_SAFE_INTEGER——
      // 旧值会把「番外/序章」这类无章号摘要夹在第 999 章与第 1000 章之间（千章以上长篇排序错乱）。
      summaries.sort((a, b) => (parseChapterNumber(a.chapter) ?? Number.MAX_SAFE_INTEGER) - (parseChapterNumber(b.chapter) ?? Number.MAX_SAFE_INTEGER) || String(a.chapter).localeCompare(String(b.chapter)));
      const clean = summaries.map(cleanSummaryEntry).filter(Boolean);
      return { book, action, summaries: clean, ...message ? { message } : {} };
      };
      // v8.2.0（#99）：list / get 属纯只读操作，不进入 withFileTx，不创建/删除 .lock 文件
      return (action === "list" || action === "get")
        ? await runSummaryBody()
        : await withFileTx(summaryDataFile, runSummaryBody);
    }
  });
}

function registerNovelPlotCore(ctx, config) {
  ctx.tools.register({
    name: "novel_plot",
    description: "伏笔/剧情线表（open/done）。",
    parameters: {
      type: "object",
      properties: {
        book: { type: "string", description: "书名" },
        action: { type: "string", enum: ["list", "add", "update", "done", "delete", "scan", "graph"], description: "操作(graph为只读跨章结构视图)" },
        id: { type: "string", description: "伏笔id" },
        content: { type: "string", description: "内容" },
        chapter: { type: "string", description: "章节" },
        note: { type: "string", description: "备注" },
        type: { type: "string", enum: ["剧情", "设定", "道具", "人物", "其他"], description: "类型" },
        priority: { type: "string", enum: ["high", "medium", "low"], description: "优先级" },
        relatedCharacters: { type: "array", items: { type: "string" }, description: "人物" },
        locations: { type: "array", items: { type: "string" }, description: "地点" },
        payoffCondition: { type: "string", description: "回收条件" },
        // v7.1.0 修正（审查 #20）：此前只有 action="done" 能把状态置为 done，**没有任何入口把它改回 open**
        // （update 的字段白名单不含 status，也没有 reopen 动作）——误标一次就只能手改 JSON。
        status: { type: "string", enum: ["open", "done"], description: "状态(回收优先done)" },
        // v5.0.0：结构视图可调"连续缺席几章算异常"（默认 5）
        absenceThreshold: { type: "integer", description: "graph缺席阈值(默认5)" },
        root: { type: "string", description: "书库根" }
      },
      required: ["book"],
      additionalProperties: false
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          action: { type: "string" },
          entries: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                content: { type: "string" },
                chapter: { type: "string" },
                note: { type: "string" },
                type: { type: "string" },
                priority: { type: "string" },
                relatedCharacters: { type: "array", items: { type: "string" } },
                locations: { type: "array", items: { type: "string" } },
                payoffCondition: { type: "string" },
                mentionedIn: { type: "array", items: { type: "string" } },
                lastMentioned: { type: "string" },
                status: { type: "string", enum: ["open", "done"] },
                createdAt: { type: "string" },
                updatedAt: { type: "string" }
              },
              required: ["id", "content", "status"]
            }
          },
          message: { type: "string" },
          // v5.0.0：action="graph" 的结构视图字段（与伏笔列表共享同一 schema，故全部可选）。
          // 注意 required 仍是 ["book","action","entries"]——graph 分支会带一个空 entries 以满足它，
          // 这样不必为了一个 action 放松契约检查（放松会让另外 6 个 action 少一层断言）。
          totalChapters: { type: "integer" },
          plotLifecycle: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                content: { type: "string" },
                priority: { type: "string" },
                type: { type: "string" },
                firstChapter: { type: "number" },
                distance: { type: "number" },
                status: { type: "string", enum: ["open", "done"] }
              },
              required: ["id", "content", "status"]
            }
          },
          characterMatrix: {
            type: "object",
            additionalProperties: false,
            properties: {
              characters: { type: "array", items: { type: "string" } },
              rows: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    chapter: { type: "string" },
                    number: { type: "number" },
                    present: { type: "array", items: { type: "string" } }
                  },
                  required: ["chapter", "number", "present"]
                }
              },
              absences: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    name: { type: "string" },
                    from: { type: "number" },
                    to: { type: "number" },
                    length: { type: "number" }
                  },
                  required: ["name", "from", "to", "length"]
                }
              }
            },
            required: ["characters", "rows", "absences"]
          },
          threadActivity: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                thread: { type: "string" },
                chapters: { type: "array", items: { type: "number" } },
                length: { type: "number" },
                gap: { type: "number" }
              },
              required: ["thread", "chapters", "length", "gap"]
            }
          },
          timelineOrder: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                day: { type: "string" },
                event: { type: "string" },
                chapter: { type: "string" },
                // v5.0.0 修正：number **不在 required 里**。时间线条目可能只登记了
                // 「第 3 天 / 某个事件」而 chapter 写的是无法解析的文本，此时 graph.js
                // 会省略 number 键（契约里"未知值"是省略而非 null）。列为必填会让
                // 这类完全合法的设定表触发宿主契约校验失败。
                number: { type: "number" },
                issue: { type: "string" }
              },
              required: ["day", "event", "chapter", "issue"]
            }
          },
          planVsActual: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                number: { type: "number" },
                direction: { type: "string" },
                overlap: { type: "number" },
                keywords: { type: "array", items: { type: "string" } }
              },
              required: ["number", "direction", "overlap", "keywords"]
            }
          },
          summary: { type: "string" },
          degraded: { type: "array", items: { type: "string" } }
        },
        required: ["book", "action", "entries"]
      },
      render: (_args, value) => {
        const lines = [`<path>novels/${value.book}</path>`, "<type>novel-plot</type>", "<content>", ""];
        // v5.0.0：结构视图分支——必须在下方的 value.entries.filter 之前返回（graph 响应不带 entries）
        if (value.action === "graph") {
          const out = [`<path>novels/${value.book}</path>`, "<type>novel-plot-graph</type>", "<content>", "", value.summary];
          const life = Array.isArray(value.plotLifecycle) ? value.plotLifecycle : [];
          if (life.length > 0) {
            out.push("", "未回收伏笔（埋设章 → 已过章数）：");
            for (const p of life) out.push(`  - [${p.id}] ${p.content}（第 ${p.firstChapter ?? "?"} 章埋下，已过 ${p.distance ?? "?"} 章）`);
          }
          const matrix = value.characterMatrix ?? {};
          if (Array.isArray(matrix.absences) && matrix.absences.length > 0) {
            out.push("", "连续缺席：");
            for (const a of matrix.absences) out.push(`  - ${a.name}：第 ${a.from}–${a.to} 章（${a.length} 章未出场）`);
          }
          if (Array.isArray(value.threadActivity) && value.threadActivity.length > 0) {
            out.push("", "剧情线：");
            for (const t of value.threadActivity) out.push(`  - ${t.thread}：活跃章 ${t.chapters.join("、") || "（正文无线索）"}｜跨度 ${t.length}｜最大空档 ${t.gap}`);
          }
          const bad = (Array.isArray(value.timelineOrder) ? value.timelineOrder : []).filter((t) => t.issue);
          if (bad.length > 0) {
            out.push("", "时间线顺序问题：");
            for (const t of bad) out.push(`  - ${t.day}（章 ${t.chapter}）：${t.issue}`);
          }
          if (Array.isArray(value.planVsActual) && value.planVsActual.length > 0) {
            out.push("", "大纲 vs 正文：");
            for (const r of value.planVsActual) out.push(`  - 第 ${r.number} 章 重合率 ${r.overlap}：${r.direction}`);
          }
          if (Array.isArray(value.degraded) && value.degraded.length > 0) {
            out.push("", "降级/提示：");
            for (const d of value.degraded) out.push("  - " + d);
          }
          out.push("", "</content>");
          return [{ type: "text", text: out.join("\n") }];
        }
        if (value.message) lines.push(value.message);
        const open = value.entries.filter((e) => e.status === "open");
        const done = value.entries.filter((e) => e.status === "done");
        lines.push(`未回收伏笔 ${open.length} 条：`);
        if (open.length === 0) lines.push("  （无）");
        for (const e of open) {
          const tags = [e.type, e.priority, e.chapter ? "出自 " + e.chapter : "", e.payoffCondition ? "回收:" + e.payoffCondition : "", e.lastMentioned ? "最近提及:" + e.lastMentioned : ""].filter(Boolean).join(" | ");
          lines.push(`  - [${e.id}] ${e.content}${tags ? "（" + tags + "）" : ""}${e.note ? "｜" + e.note : ""}`);
        }
        if (done.length > 0) {
          lines.push(`已回收 ${done.length} 条：`);
          for (const e of done) lines.push(`  - [${e.id}] ${e.content}`);
        }
        lines.push("", "</content>");
        return [{ type: "text", text: lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_plot");
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const action = ["add", "update", "done", "delete", "scan", "graph"].includes(args?.action) ? args.action : "list";
      const root = resolveRoot(config, args, exec);
      // v5.0.0：结构视图走**只读早返回**——必须留在 withFileTx 写事务与 readPlots（带 v0.8.0 旧位置迁移写盘）
      // 之外，否则"只读"承诺会被打破（graph.js 内部实现了不写盘的伏笔读取）。
      if (action === "graph") {
        const graph = await buildStoryGraph(root, book, { absenceThreshold: args?.absenceThreshold }, exec);
        // entries: [] 只为满足共享 schema 的 required（不放松它，避免削弱另外 6 个 action 的契约断言）；
        // dropNullDeep 丢弃 null 值——宿主 schema 不支持 type 数组，null 会被判成违反输出契约。
        return { ...dropNullDeep(graph), entries: [], action: "graph" };
      }
      // v3.9.5 修正：读-改-写事务化——并发 add/update/done/delete 不再基于同一旧快照互相整表覆盖（丢更新）
      const plotDataFile = plotsFile(root, book);
      const runPlotBody = async function () {
      // v6.2.0 修正（旧清单第 21 条）：list 承诺「只读不写盘」，但 readPlots 在新位置缺失而旧位置存在时
      // 会 mkdir + writeFile 迁移——只有传 {readOnly:true} 才跳过（fixplan.js:692 传了、graph.js 自写只读版，
      // 三个调用点里只有 list 漏了）。这里给 list 路径补上，让「只读」承诺成立。
      let entries = await readPlots(root, book, action === "list" ? { readOnly: true } : void 0);
      let lastPlotId = void 0; // v1.0.2：add/update 单条返回用
      const now = new Date().toISOString();
      let message = "";
      if (action === "add") {
        const content = optionalString(args, "content");
        assert(content !== void 0, "novel_plot add 需要 content 参数");
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        const entry = {
          id,
          content,
          chapter: optionalString(args, "chapter"),
          note: optionalString(args, "note"),
          type: ["剧情", "设定", "道具", "人物", "其他"].includes(args?.type) ? args.type : void 0,
          priority: ["high", "medium", "low"].includes(args?.priority) ? args.priority : void 0,
          relatedCharacters: Array.isArray(args?.relatedCharacters) ? args.relatedCharacters.map(String) : void 0,
          locations: Array.isArray(args?.locations) ? args.locations.map(String) : void 0,
          payoffCondition: optionalString(args, "payoffCondition"),
          status: "open",
          createdAt: now,
          updatedAt: now
        };
        entries.push(entry);
        lastPlotId = id;
        message = `已登记伏笔 #${id}`;
      } else if (action === "scan") {
        // v0.8.0：扫描章节文本，更新 open 伏笔的提及章节
        const scanChapter = optionalString(args, "chapter");
        const dir = bookDir(root, book);
        const chapters = await scanChapters(dir);
        assert(chapters.length > 0, `作品 "${book}" 下没有章节文件`);
        const targets = scanChapter !== void 0 ? [findChapter(chapters, scanChapter)] : chapters;
        assert(targets[0] !== void 0, `找不到章节 "${scanChapter}"`);
        let mentioned = 0;
        // v4.0.0 修正：plotKeywords 只依赖伏笔内容，进章循环前预计算一次——
        // 旧版放在"章 × 条目"双层循环内层，重算 章数 × open 条数 次；同时过滤脏条目（null/标量）
        const kwById = new Map();
        for (const entry of entries) {
          if (!entry || typeof entry !== "object" || entry.status === "done") continue;
          kwById.set(entry, plotKeywords(String(entry.content ?? "")));
        }
        for (const chapter of targets) {
          const chapterText = await readTextFile(join(dir, chapter.file), exec);
          for (const entry of entries) {
            if (!entry || typeof entry !== "object" || entry.status === "done") continue;
            const keywords = kwById.get(entry) || [];
            if (keywords.length > 0 && keywords.some((k) => chapterText.includes(k))) {
              const mentionedIn = Array.isArray(entry.mentionedIn) ? entry.mentionedIn : [];
              if (!mentionedIn.includes(chapter.file)) {
                entry.mentionedIn = mentionedIn.concat(chapter.file);
                // v8.2.0（#101）：按章号比较，只前进不倒退（扫描旧章不覆盖更新章节的 lastMentioned）
                const newNum = parseChapterNumber(chapter.file);
                const prevNum = entry.lastMentioned ? parseChapterNumber(String(entry.lastMentioned)) : void 0;
                if (!entry.lastMentioned || prevNum === void 0 || (newNum !== void 0 && newNum >= prevNum)) {
                  entry.lastMentioned = chapter.file;
                }
                entry.updatedAt = now;
                mentioned += 1;
              }
            }
          }
        }
        message = `扫描 ${targets.length} 章，更新 ${mentioned} 条伏笔的提及记录`;
      } else if (action === "update" || action === "done" || action === "delete") {
        const id = optionalString(args, "id");
        assert(id !== void 0, `novel_plot ${action} 需要 id 参数`);
        lastPlotId = id;
        // v4.0.0 修正：脏条目守卫——旧版 e.id 在坏数据（null/字符串元素）上抛 TypeError 打挂整个工具
        const index = entries.findIndex((e) => e && typeof e === "object" && e.id === id);
        assert(index !== -1, `伏笔 #${id} 不存在（可用 novel_plot 查看列表）`);
        if (action === "delete") {
          entries.splice(index, 1);
          message = `已删除伏笔 #${id}`;
        } else if (action === "done") {
          entries[index].status = "done";
          entries[index].updatedAt = now;
          message = `已标记伏笔 #${id} 为已回收`;
        } else {
          if (args?.content !== void 0) {
            const nextContent = String(args.content ?? "").trim();
            assert(nextContent !== "", "novel_plot update 的 content 不能为空");
            entries[index].content = nextContent;
          }
          if (args?.note !== void 0) entries[index].note = String(args.note);
          if (args?.chapter !== void 0) entries[index].chapter = String(args.chapter);
          if (["剧情", "设定", "道具", "人物", "其他"].includes(args?.type)) entries[index].type = args.type;
          if (["high", "medium", "low"].includes(args?.priority)) entries[index].priority = args.priority;
          if (Array.isArray(args?.relatedCharacters)) entries[index].relatedCharacters = args.relatedCharacters.map(String);
          if (Array.isArray(args?.locations)) entries[index].locations = args.locations.map(String);
          if (args?.payoffCondition !== void 0) entries[index].payoffCondition = String(args.payoffCondition);
          // v7.1.0（审查 #20）：状态可逆。此前只有 done 单向，误标就只能手改 JSON。
          if (args?.status === "open" || args?.status === "done") {
            entries[index].status = args.status;
            message = `已更新伏笔 #${id}（状态 → ${args.status === "open" ? "待回收" : "已回收"}）`;
          } else {
            message = `已更新伏笔 #${id}`;
          }
          entries[index].updatedAt = now;
        }
      }
      // v3.5.0 M8：list（只读）不写盘——读操作不做多余 I/O、只读挂载不失败
      if (action !== "list") {
        await writePlots(root, book, entries);
        // v6.3.0：改走 noteRoot（同一处落盘），使「调用方显式传入的 root 不写 lastRoot」的守卫在这里也生效
        try { await noteRoot(root); } catch { /* 记录失败不影响伏笔功能 */ }
      }
            // v3.5.0 #17：旧/手改数据缺 createdAt 兜底（undefined.localeCompare 会 TypeError）
      // v3.5.0 #17：先清洗（过滤脏条目/补默认值）再排序——排序不再碰 null
      const cleanEntries = entries.map(normalizePlotEntry).filter(Boolean);
      cleanEntries.sort((a, b) => (a.status === b.status ? String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")) : a.status === "open" ? -1 : 1));
      entries = cleanEntries;
      // v1.0.2：add/update 返回单条确认
      if (action === "add" || action === "update") {
        const target = entries.find((e) => e.id === lastPlotId);
        return { book, action, entries: target ? [normalizePlotEntry(target)] : [], ...message ? { message } : {} };
      }
      return { book, action, entries: entries.map(normalizePlotEntry).filter(Boolean), ...message ? { message } : {} };
      };
      // v8.2.0（#99）：list 属纯只读操作，不进入 withFileTx，不创建/删除 .lock 文件
      return action === "list"
        ? await runPlotBody()
        : await withFileTx(plotDataFile, runPlotBody);
    }
  });
}

function registerNovelSearchCore(ctx, config) {
  ctx.tools.register({
    name: "_search",
    description: "本地语义检索(0 token)：自然语言搜相关段落。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        book: { type: "string", description: "书名" },
        query: { type: "string", description: "语义描述" },
        top: { type: "integer", description: "条数(默认5,上限10)" },
        root: { type: "string", description: "书库根" }
      },
      required: ["book", "query"]
    },
    output: {
      schema: {
        type: "object",
        additionalProperties: false,
        properties: {
          book: { type: "string" },
          query: { type: "string" },
          available: { type: "boolean" },
          cache: { type: "string", enum: ["hit", "built"] },
          indexSize: { type: "integer" },
          results: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: {
                id: { type: "string" },
                chapter: { type: "string" },
                text: { type: "string" },
                score: { type: "number" }
              },
              required: ["id", "chapter", "text", "score"]
            }
          },
          message: { type: "string" }
        },
        required: ["book", "query", "available", "results", "message"]
      },
      render: (_args, value) => {
        // v2.0.0 修复：DSH 要求 render 返回 content 数组（[{type:"text",text}]），字符串会导致 commit 崩溃
        const head = `《${value.book}》语义检索「${value.query}」`;
        if (!value.available) return [{ type: "text", text: head + "（不可用）\n" + (value.message ?? "") }];
        const lines = value.results.map((r) => `- [${r.score}] ${r.chapter}: ${r.text}`);
        return [{ type: "text", text: head + `（命中 ${value.results.length} 段，索引 ${value.indexSize} 段）\n` + lines.join("\n") }];
      }
    },
    async execute(args, exec) {
      await assertToolEnabled(config, "novel_search");
      // v3.9.5 / v8.2.0（#100）：参数校验与 book 清洗全部移到 try 外——空参/非法书名直接抛出，
      // 且 loadIndexMeta / saveIndex 与 bookDir 共用同一份清洗后的 book 标识
      const book = sanitizeSegment(requiredString(args, "book"), "book");
      const query = requiredString(args, "query");
      const top = Math.min(Math.max(Number(args?.top) || 5, 1), 10);
      const root = resolveRoot(config, args, exec);
      try {
      const state = await readSentenceState();
      if (!semanticFeatureEnabled(state, "semanticSearch")) {
        return { book, query, available: false, results: [], message: "「语义检索」已关闭：请在侧边栏「写作助手功能」→ 小模型页开启，或用 novel_system(action=\"config\") 设置 features:{semanticSearch:true}（注意传在 features 里，顶层 semanticSearch 会被忽略）。" };
      }
      const ready = await embedding.isAvailable();
      if (!ready) {
        return { book, query, available: false, results: [], message: "语义引擎不可用：" + (embedding.engine?.error ?? "模型加载失败") + "。插件已回退纯规则模式，不影响其他功能。 【解决：确认 lib/models/ 含 bge-small-zh 模型文件；首次使用需自动加载，稍后重试】" };
      }
      const dir = bookDir(root, book);
      const chapters = await scanChapters(dir);
      const chunks = [];
      for (const chapter of chapters) {
        const text = await readTextFile(join(dir, chapter.file), exec);
        // 章节标记直接用文件名，检索结果按章归因。
        for (const p of embedding.chunkText(text, { chapter: chapter.file })) chunks.push({ ...p, id: chapter.file + "|" + p.id, chapter: chapter.file });
      }
      // v2.5.0 修复轮 4：内容指纹失效重建——章节更新后旧缓存不再命中（不靠版本号）
      // v2.6.0：增量构建——指纹变化时只对新/变化的段落做推理，其余复用旧向量
      const { items: cachedIndex, fp: cachedFp } = embedding.loadIndexMeta(root, book);
      const indexFp = embedding.fingerprint(chunks);
      let index = cachedIndex;
      let cache = "hit";
      let indexSaveFailed = false;
      if (!index || index.length === 0 || cachedFp !== indexFp) {
        index = await embedding.buildIndexIncremental(chunks, cachedIndex);
        cache = "built";
        // v4.0.0：saveIndex 失败返回 false（不再静默丢弃；第 4 个参数已废弃，由 embedding 内部重算指纹）
        // v7.4.0（#47）：空索引（index.length === 0）时 saveIndex 主动返回 false 跳过写盘，不算写失败
        indexSaveFailed = index.length > 0 && embedding.saveIndex(root, book, index) === false;
      }
      const results = await embedding.search(query, index, top);
      // v4.0.0 修正：部分段落推理失败时不再谎报"全部成功"——报出实际段数，下次增量自动补齐
      const partialNote = index.length < chunks.length ? "（部分段落失败，下次自动补齐 " + index.length + "/" + chunks.length + "）" : "";
      const baseMsg = index.length === 0
        ? "本书暂无可索引文本段落"
        : (cache === "hit" ? "使用本地语义索引（缓存）" : "首次建索引完成，已缓存");
      // v4.0.0 修正：cosine 可能产出 -0，宿主会拒绝，统一过 cleanOutput
      return cleanOutput({
        book, query, available: true, cache, indexSize: index.length,
        results: results.map((r) => ({ id: r.id, chapter: r.chapter || String(r.id).split("|")[0] || "全书", text: String(r.text || "").replace(/\r/g, "").slice(0, 200), score: Math.round(r.score * 10000) / 10000 })),
        // v3.6.0：清洗 \r（CR 分行文本摘要不出现乱码）
        message: baseMsg + partialNote + (indexSaveFailed ? "；索引缓存写入失败（下次会重建）" : "")
      });
      } catch (e) {
        // v7.3.1 修（#19）：取消不是「引擎不可用」——先放行 AbortError，否则用户中止会被伪装成
        // available:false 的成功返回（违背全插件「isAbort 一律上抛」的判据）。
        if (isAbort(e)) throw e;
        // v2.0.0 终极防御：任何异常只返回错误信息，绝不裸抛（防杀宿主）
        return { book, query, available: false, results: [], message: "语义检索安全降级：" + String(e).slice(0, 120) + "（不影响其他工具）" };
      }
    }
  });
}

/** v9.0.0：创作资料库（设定/大纲/词表/摘要四个 section）。 */
function registerNovelBible(ctx, config) {
  const sectionActions = {
    settings: ["list", "add", "update", "delete", "scan", "detect", "packs"],
    outline: ["init", "read", "bible", "character", "chapter", "hook", "status"],
    lexicon: ["list", "add", "update", "delete", "import", "scan", "audit", "export", "toggle"],
    summary: ["list", "get", "add", "update", "delete"]
  };
  registerDispatchedTool(ctx, config, {
    name: "novel_bible",
    description: "创作资料库：settings 设定、outline 大纲与人物、lexicon 必用词表、summary 章节摘要。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        section: { type: "string", enum: ["settings", "outline", "lexicon", "summary"] },
        action: { type: "string", enum: ["list", "add", "update", "delete", "scan", "detect", "packs", "init", "read", "bible", "character", "chapter", "hook", "status", "import", "audit", "export", "toggle", "get"] },
        root: { type: "string" },
        book: { type: "string" },
        category: { type: "string", enum: ["character", "location", "item", "timeline", "worldview"] },
        name: { type: "string" },
        description: { type: "string" },
        traits: { type: "string" },
        relationships: { type: "string" },
        alias: { type: "array", items: { type: "string" } },
        firstSeen: { type: "string" },
        owner: { type: "string" },
        status: { type: "string" },
        lastSeen: { type: "string" },
        day: { type: "string" },
        event: { type: "string" },
        chapter: { type: "string" },
        notes: { type: "string" },
        basis: { type: "string" },
        pack: { type: "string" },
        ritual: { type: "string" },
        speechStyle: { type: "object", additionalProperties: true },
        bannedWords: { type: "array", items: { type: "string" } },
        allowWords: { type: "array", items: { type: "string" } },
        recommended: { type: "object", additionalProperties: true },
        file: { type: "string" },
        content: { type: "string" },
        role: { type: "string", enum: ["main", "minor"] },
        number: { type: "number" },
        title: { type: "string" },
        body: { type: "string" },
        scope: { type: "string", enum: ["book", "global", "all"] },
        terms: { type: "array", items: { type: "string" } },
        text: { type: "string" },
        term: { type: "string" },
        newTerm: { type: "string" },
        kind: { type: "string" },
        scene: { type: "string" },
        note: { type: "string" },
        avoid: { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }] },
        aliases: { oneOf: [{ type: "array", items: { type: "string" } }, { type: "string" }] },
        priority: { type: "string", enum: ["high", "normal"] },
        enabled: { type: "boolean" },
        force: { type: "boolean" },
        overwrite: { type: "boolean" },
        replace: { type: "boolean" },
        all: { type: "boolean" },
        query: { type: "string" },
        limit: { type: "integer" },
        offset: { type: "integer" },
        summary: { type: "string" },
        keyEvents: { type: "array", items: { type: "string" } },
        keySettings: { type: "array", items: { type: "string" } }
      }
    },
    types: {
      root: "string", book: "string", category: "string", name: "string", description: "string",
      traits: "string", relationships: "string", alias: "array", firstSeen: "string", owner: "string",
      status: "string", lastSeen: "string", day: "string", event: "string", chapter: "string", notes: "string",
      basis: "string", pack: "string", ritual: "string", speechStyle: "object", bannedWords: "array",
      allowWords: "array", recommended: "object", file: "string", content: "string", role: "string",
      number: "number", title: "string", body: "string", scope: "string", terms: "array", text: "string",
      term: "string", newTerm: "string", kind: "string", scene: "string", note: "string",
      avoid: ["array", "string"], aliases: ["array", "string"], priority: "string", enabled: "boolean",
      force: "boolean", overwrite: "boolean", replace: "boolean", all: "boolean", query: "string",
      limit: "integer", offset: "integer", summary: "string", keyEvents: "array", keySettings: "array"
    },
    registrars: [registerNovelSettings, registerNovelOutline, registerNovelLexicon, registerNovelSummary],
    select: (args) => {
      const section = choice(args, "section", ["settings", "outline", "lexicon", "summary"], "settings", "novel_bible");
      return { settings: "_settings", outline: "_outline", lexicon: "_lexicon", summary: "_summary" }[section];
    },
    validate(args, route) {
      const section = args.section ?? "settings";
      const fallback = section === "outline" ? "read" : "list";
      const action = choice(args, "action", sectionActions[section], fallback, "novel_bible");
      const globalLexiconList = section === "lexicon" && action === "list" && args.scope === "global";
      if (!globalLexiconList) requireArgs(args, ["book"], "novel_bible");
      if (section === "settings" && ["add", "update", "delete"].includes(action)) {
        assert(args.name !== void 0 || args.day !== void 0, "novel_bible(section=settings) 的 add/update/delete 需要 name（timeline 可用 day）");
      }
      if (section === "outline" && action === "read") choice(args, "file", ["bible", "characters-main", "characters-minor", "outline", "hooks", "status"], "status", "novel_bible");
      if (section === "lexicon" && action === "update") requireArgs(args, ["term"], "novel_bible");
      if (section === "summary" && action !== "list") requireArgs(args, ["chapter"], "novel_bible");
      if (section === "summary" && ["add", "update"].includes(action)) requireArgs(args, ["summary"], "novel_bible");
      if (route === "_outline" && ["bible", "status"].includes(action)) requireArgs(args, ["content"], "novel_bible");
      if (route === "_outline" && action === "character") requireArgs(args, ["name"], "novel_bible");
      if (route === "_outline" && ["chapter", "hook"].includes(action)) requireArgs(args, ["number"], "novel_bible");
    },
    forward(args) {
      const { section, ...rest } = args;
      const fallback = section === "outline" ? "read" : "list";
      return { ...rest, action: args.action ?? fallback };
    }
  });
}

/** v9.0.0：伏笔管理与跨章结构图。 */
function registerNovelPlot(ctx, config) {
  registerDispatchedTool(ctx, config, {
    name: "novel_plot",
    description: "伏笔与结构图：列表、登记、更新、回收、扫描提及；graph 输出跨章生命周期、人物缺席与大纲对照。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        action: { type: "string", enum: ["list", "add", "update", "resolve", "scan", "graph"] },
        root: { type: "string" },
        book: { type: "string" },
        id: { type: "string" },
        content: { type: "string" },
        chapter: { type: "string" },
        note: { type: "string" },
        type: { type: "string", enum: ["剧情", "设定", "道具", "人物", "其他"] },
        priority: { type: "string", enum: ["high", "medium", "low"] },
        relatedCharacters: { type: "array", items: { type: "string" } },
        locations: { type: "array", items: { type: "string" } },
        payoffCondition: { type: "string" },
        status: { type: "string", enum: ["open", "done"] },
        absenceThreshold: { type: "integer" }
      }
    },
    types: {
      root: "string", book: "string", id: "string", content: "string", chapter: "string", note: "string",
      type: "string", priority: "string", relatedCharacters: "array", locations: "array",
      payoffCondition: "string", status: "string", absenceThreshold: "integer"
    },
    registrars: [registerNovelPlotCore],
    select: (args) => {
      choice(args, "action", ["list", "add", "update", "resolve", "scan", "graph"], "list", "novel_plot");
      return "novel_plot";
    },
    validate(args) {
      requireArgs(args, ["book"], "novel_plot");
      const action = args.action ?? "list";
      if (action === "add") requireArgs(args, ["content"], "novel_plot");
      if (action === "update" || action === "resolve") requireArgs(args, ["id"], "novel_plot");
      if (args.absenceThreshold !== void 0) assert(args.absenceThreshold >= 1 && args.absenceThreshold <= 100, "novel_plot absenceThreshold 必须是 1~100 的整数");
    },
    forward(args) {
      const { action, ...rest } = args;
      return { ...rest, action: action === "resolve" ? "done" : (action ?? "list") };
    }
  });
}

/** v9.0.0：本地离线语义检索。 */
function registerNovelSearch(ctx, config) {
  registerDispatchedTool(ctx, config, {
    name: "novel_search",
    description: "本地离线语义检索：按自然语言召回本书最相关段落与原著锚段，不调用外部服务。",
    parameters: {
      type: "object",
      additionalProperties: false,
      properties: {
        book: { type: "string" },
        query: { type: "string" },
        top: { type: "integer" },
        root: { type: "string" }
      }
    },
    types: { book: "string", query: "string", top: "integer", root: "string" },
    registrars: [registerNovelSearchCore],
    select: () => "_search",
    validate(args) {
      requireArgs(args, ["book", "query"], "novel_search");
      if (args.top !== void 0) assert(args.top >= 1 && args.top <= 10, "novel_search top 必须是 1~10 的整数");
    }
  });
}

export {
  registerNovelBible,
  registerNovelPlot,
  registerNovelSearch,
  assertRitualPatternsValid
};
