/**
 * lib/diagnose.js —— v6.6.0 的**诊断报告**：把日志与当前状态讲成人话。
 *
 * 为什么单独一个模块：`lib/log.js` 只负责"如实、脱敏地记下来"，而**作者不会去看 .jsonl**。
 * 真正的消费者是替他操作的 AI（经 `novel_system(action=\"diagnose\")` 工具）与维护者（收到用户附上的诊断包）。
 * 这个模块的职责就是把原始事件**聚合成结论**：发生了什么、有几次、最可能的原因、下一步做什么。
 *
 * 输出分两半：
 * - `report`：给人/模型读的中文报告（渲染用）
 * - 结构化字段：`root` / `dataDir` / `calls` / `issues` / `checklist`（读取方按需取用）
 *
 * **隐私**：本模块所有对外内容都走 `readLogEvents({ forShare: true })`——
 * 自由文本（note/detail/suggestion）在分享层已被整体剔除，所以报告里**不会有正文**
 * （也正因此，报告里不会出现原始错误消息文本；需要原文时看本地日志文件）。
 *
 * ============ v6.6.0 增强：四个体检维度（本次改动） ============
 *
 * 旧版只讲"日志里发生了什么"（工具调用/失败/降级）。但作者最常问的两句是
 * 「**语义检索好像不好用**」与「**某个功能好像没生效**」，而这两句的根因都不在日志里：
 * 前者是模型文件缺失/引擎初始化失败（**此前没有任何地方说**），后者是用户自己把开关关了
 * （工具只会回一句「已关闭」，不会告诉他是谁关的）。本次补齐：
 *   1. 语义引擎体检（`embedding.status()`，**不触发加载**）；
 *   2. 状态快照（`readSentenceStateSync()`：被关的工具/功能 + 总开关 + 容差）；
 *   3. 数据目录损坏检测（JSON 能否解析 / 0 字节 / 体积异常，**只读元数据**）；
 *   4. 按书的章节体检（书数/章数/总字数/命名异常/过短章，**只统计不读正文**）。
 *
 * ## ⚠️ 隐私红线（改这个文件之前先读这一条）
 *
 * 本模块的输出**会离开本机**：`novel_system(action=\"diagnose\")` 的报告会被 AI 转述，面板可以导出诊断包，
 * 用户会把它贴进 issue。所以返回值与报告里**只允许出现元数据**：
 * 工具名 / 书名 / 章名 / 状态 / 计数 / 耗时 / 路径 / 字节数 / 固定枚举标签 / 错误 code。
 *
 * **绝不允许**出现：章节正文、章节标题行之外的任何正文派生文本（摘要、词条、伏笔描述、
 * 设定文本、锚段、骨架），以及——**任何原始异常消息**。
 *
 * 最后一条最容易踩：`JSON.parse` 的报错**会把文件内容片段带进 message**
 * （Node 的 `Unexpected token 'x', "…" is not valid JSON` 会回显约 10 个字），
 * 而 `.novel-writer/` 下的 `summaries/`、`plots/`、`settings/` 正是**由正文派生**的。
 * 语义引擎的原始异常同样可能带绝对路径与系统信息。
 * 因此本文件里**所有错误一律归类成固定 code**（`classifyEngineError` /
 * `classifyCacheError` / 「无法解析为合法 JSON」），只输出 code 与中文短标签，永不输出原文。
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, extname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import {
  novelDataDir, resolveRoot, readSentenceStateSync, ALL_TOOLS, toolEnabled,
  // v6.6.0：与**面板共用同一个书库根裁决点**（原来诊断自己按 cwd 猜，导致报告里的"书库根"
  // 与面板/工具实际用的不是同一个 —— 见 buildDiagnosis 里的修正说明）
  resolveUiRootInfo,
  featureEnabled, FEATURE_DEFAULTS, effectiveSentenceAnalysis, clampStyleTolerance,
  stateFilePath, novelsDir, bookDir, scanChapters, readTextFile, listBookNames, isAbort,
  isValidPackId, PACK_MAX_BYTES, validatePattern
} from "./core.js";
// v7.3.1 修（#49）：这里只导入本文件**自己用**的符号——旧版还对外 `export { LOG_KINDS }`，
// 但 diagnose 的导入方只取 buildDiagnosis/formatDiagnosis/buildChecklist/classifyCacheError，
// LOG_KINDS 的消费方（log-test）直接从 log.js 取，那条再导出没有任何消费者。
import { readLogEvents, logStats, LOG_KINDS, LOG_MAX_BYTES, LOG_KEEP_FILES } from "./log.js";
import * as embedding from "./embedding.js";
import { inspectLibraryDb } from "./db.js";
import { DIAGNOSE_DATA_SUBDIRS } from "./manifest.js";

/**
 * zstd 解压函数**条件获取**（与 embedding.js 同一写法与同一理由）：
 * `zlib.zstdDecompressSync` 是 Node ≥ 23.8 才有的，写成具名 import 会让旧 Node 在**链接期**
 * 直接崩（整个插件加载失败），所以只能在运行期探测。旧 Node 上压缩接口本来就是 null，
 * 于是那些缓存文件无法解压校验——此时只按魔数认定"这是压缩缓存"，**不判损坏**（宁可漏报不误报）。
 */
let zstdDecompressSync = null;
try { if (typeof zlib?.zstdDecompressSync === "function") zstdDecompressSync = zlib.zstdDecompressSync; } catch { /* 旧 Node：不校验压缩缓存 */ }

// ============ v6.6.0 增强：体检用的常量 ============

/** 插件数据目录下**应当存在**的 11 个子目录（v7.5.0 新增 packs；单一事实源见 lib/manifest.js）（novelDataDir(root) 的下一层） */
// v7.3.0：drafts（实时聊天写作的草稿镜像）也要统计——否则半成品堆了多少、多大，诊断里看不到
const DATA_SUBDIRS = DIAGNOSE_DATA_SUBDIRS;
/** 各类清单在返回体/报告里最多列几条（一个坏掉的库不该把报告撑爆） */
const MAX_LIST = 12;
/** 「章节过短」阈值：<40 字的章（含只有标题的空壳章）会把六维基线与风格指纹拉偏 */
const SHORT_CHAPTER_CHARS = 40;
/** 单个 JSON 文件的解析上限：超过就只报体积、不整读（避免为一次诊断把 MB 级缓存读进内存） */
const MAX_PARSE_BYTES = 8 * 1024 * 1024;
/**
 * zstd 压缩体的解压上限（压缩后的大小）。
 *
 * ⚠️ 这条是**踩过坑才加的**：`.novel-writer/embedding/*.json` **不是文本 JSON**——
 * 索引缓存（embedding.js `saveIndex`）在 Node ≥ 23.8 上是
 * **zstd 压缩后直接落盘、扩展名仍叫 .json**。第一版检测器只做 `JSON.parse(readFileSync)`，
 * 于是在真实书库上把 15 个**健康**的缓存全报成「损坏」——正是这类"报告说坏了、其实没坏"
 * 最伤信任。现在按 zstd 魔数识别、按需解压再判，纯文本才走 JSON.parse。
 */
const MAX_DECOMPRESS_BYTES = 2 * 1024 * 1024;
/** zstd 帧魔数（`28 b5 2f fd`）：与其解析"是不是 JSON"，不如先判"是不是压缩体" */
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];
/** 压缩缓存不可解压时的**固定**原因标签（同隐私红线：绝不带原始 message） */
const LABEL_BROKEN_JSON = "无法解析为合法 JSON";
const LABEL_ZSTD_BROKEN = "zstd 缓存解压失败（写入被打断或文件被改坏）";
const LABEL_ZSTD_NOT_JSON = "zstd 解压后不是合法 JSON";
const LABEL_PACK_ESCAPE = "题材包路径越界（拒绝符号链接逃逸）";
const LABEL_PACK_BROKEN_LINK = "题材包路径无效或悬空符号链接";
const LABEL_PACK_TOO_LARGE = "题材包超过 256 KB 体积上限";
const LABEL_PACK_INVALID_SCHEMA = "题材包结构非法（根节点必须是 JSON 对象）";
const LABEL_PACK_INVALID_ID = "题材包 ID 非法";
/** 章节字数统计的读取预算：超过就标记 partial（诊断必须便宜，绝不为它把整库读一遍） */
const SCAN_MAX_FILES = 2000;
const SCAN_MAX_CHARS = 8 * 1024 * 1024;
const MAX_BOOKS_LISTED = 40;

/**
 * 语义引擎失败的**归类表**（只出 code 与短标签，绝不出原始异常文本——见文件头隐私红线）。
 * 分类不是诊断的装饰：它决定给用户哪一条修法（缺文件 / 缺依赖 / WASM 起不来）。
 */
const ENGINE_ERROR_LABELS = Object.freeze({
  "runtime-missing": "运行时依赖没能加载（onnxruntime-web 或 @huggingface/tokenizers 未解析到）",
  "model-missing": "模型文件缺失（lib/models/ 下的 onnx 模型或 tokenizer）",
  "wasm-failed": "WASM 会话创建或推理失败",
  "unknown": "原因未能归类（原始文本按隐私设计不入报告）"
});
/** 索引缓存读写失败的归类表（同一套理由：原文可能是 "ENOSPC: no space left on device, write" 这种含路径的系统文本） */
const CACHE_ERROR_LABELS = Object.freeze({
  "no-space": "磁盘空间不足（ENOSPC）",
  "denied": "权限不足或被拒绝（EACCES/EPERM）",
  "locked": "文件被占用或重命名失败（缓存写不进去）",
  "corrupt": "缓存内容损坏或维度不符（会触发全量重建）",
  "unknown": "原因未能归类（原始文本按隐私设计不入报告）"
});

/** 把引擎原始异常归类成固定 code（空/无错误 → ""）。判定顺序有意义：先"依赖没装"再"文件没找到"。 */
function classifyEngineError(raw) {
  if (raw === void 0 || raw === null || String(raw).trim() === "") return "";
  const s = String(raw).toLowerCase();
  if (/cannot find (module|package)|err_module_not_found|could not resolve|not found in the package/.test(s)) return "runtime-missing";
  if (/enoent|no such file|not a valid file/.test(s)) return "model-missing";
  if (/onnxruntime|wasm|webassembly|inference|tensor|session|out of range|memory/.test(s)) return "wasm-failed";
  return "unknown";
}

/** 把缓存链路的原始异常归类成固定 code（空/无错误 → ""）。同样只看原文的**模式**，不外传原文。 */
export function classifyCacheError(raw) {
  if (raw === void 0 || raw === null || String(raw).trim() === "") return "";
  const s = String(raw).toLowerCase();
  if (/enospc|no space left/.test(s)) return "no-space";
  if (/eacces|eperm|denied|read-only|readonly/.test(s)) return "denied";
  if (/ebusy|locked|being used|occupied|rename/.test(s)) return "locked";
  // v7.0.0 修正（审查缺陷 #58）：JSON 缓存损坏在 Node 里抛的是
  // `SyntaxError: Unexpected token '}', "…" is not valid JSON` —— 旧正则没覆盖，
  // 一律落进 unknown，等于"缓存坏了"与"原因不明"在报告里长得一样（修法完全不同）。
  // `syntaxerror|unexpected token|json` 与文件解析失败的归类口径保持一致：内容损坏 = corrupt。
  if (/syntaxerror|unexpected token|invalid json|json parse|not valid json/.test(s)) return "corrupt";
  if (/dim|vector|向量|corrupt|损坏|length mismatch/.test(s)) return "corrupt";
  return "unknown";
}

/** 判定"这个路径像不像书库根"：结构与 core.looksLikeLibraryRoot 同口径（有 novels/ 或 .novel-writer/） */
function looksLikeRoot(path) {
  try {
    return existsSync(join(path, "novels")) || existsSync(join(path, ".novel-writer"));
  } catch {
    return false;
  }
}

/**
 * 数据目录体检：**只读元数据**——体积/文件数、每个 JSON 文件能否解析、0 字节、体积异常。
 *
 * ⚠️ 隐私红线（见文件头）：本函数只碰 `.novel-writer/` 下的**缓存/设定文件**，读到的内容
 * **只用于 JSON.parse 判定**，绝不进入返回值；也绝不去读 `novels/` 下的章节正文（那是
 * `inspectLibrary` 的事）。解析失败时**连原始异常文本都不记**——理由见文件头（JSON.parse
 * 的报错会回显文件内容片段，而 summaries/plots 是正文派生的）。
 *
 * 判定口径与 core.js 的词表守卫保持一致：文件**存在但解析不了**才是"损坏"（corrupt），
 * 文件不存在是另一回事（这里是 `missingSubdirs` / 0 字节）。
 */
function inspectDataDir(root) {
  const dir = novelDataDir(root);
  const out = {
    path: dir, exists: existsSync(dir), bytes: 0, files: 0, subdirs: [],
    expectedSubdirs: DATA_SUBDIRS.length, presentSubdirs: 0, missingSubdirs: [],
    checkedJson: 0, nonJsonFiles: 0, compressedJson: 0, compressedSkipped: 0,
    unreadableTotal: 0,
    corruptTotal: 0, emptyTotal: 0, oversizedTotal: 0, packWarningTotal: 0,
    corruptFiles: [], emptyFiles: [], oversizedFiles: [], unreadableFiles: [], packWarnings: []
  };
  if (!out.exists) { out.missingSubdirs = DATA_SUBDIRS.slice(); return out; }
  const recordUnreadable = (full, rel, subdir, bytes = 0) => {
    out.unreadableTotal += 1;
    if (out.unreadableFiles.length < MAX_LIST) out.unreadableFiles.push({ file: full, rel, subdir, bytes });
  };
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    recordUnreadable(dir, ".", ".", 0);
    out.missingSubdirs = DATA_SUBDIRS.slice();
    return out;
  }
  const dirNames = [];
  const looseFiles = [];
  for (const e of entries) {
    if (e.isDirectory()) dirNames.push(e.name);
    else if (e.isFile()) looseFiles.push(e.name);   // 数据目录根下的散落文件（正常应为空，故也扫一眼）
  }
  out.presentSubdirs = DATA_SUBDIRS.filter((n) => dirNames.includes(n)).length;
  out.missingSubdirs = DATA_SUBDIRS.filter((n) => !dirNames.includes(n));
  // `only` 用于"根目录下的散落文件"这一桶：只扫那几个名字，不再 readdir（已经在上面读过了）
  const buckets = dirNames.map((name) => ({ name, path: join(dir, name) }));
  if (looseFiles.length > 0) buckets.push({ name: ".", path: dir, only: looseFiles });
  const recordCorrupt = (full, rel, subdir, bytes, label) => {
    out.corruptTotal += 1;
    if (out.corruptFiles.length < MAX_LIST) out.corruptFiles.push({ file: full, rel, subdir, bytes, error: label });
  };
  const MAX_DATA_READ_BYTES = 32 * 1024 * 1024;
  const SQLITE_WAL_SIDECARS = new Set(["cache.sqlite-wal", "cache.sqlite-shm", "cache.sqlite-journal"]);
  let totalReadBytes = 0;
  let draftSubdirFiles = 0;
  const inspectFile = (full, rel, subdir, row, st) => {
    row.bytes += st.size; row.files += 1;
    out.bytes += st.size; out.files += 1;
    if (st.size === 0) {
      if (subdir === "." && SQLITE_WAL_SIDECARS.has(rel)) {
        // SQLite WAL/SHM 在检查点与关闭后合法归零，不算写入中断的 0 字节损坏文件
        out.nonJsonFiles += 1;
        return;
      }
      // 0 字节 = 写入被打断/被外部程序清空；读它的调用方一律会当成"空表"，所以单独一类
      out.emptyTotal += 1;
      if (out.emptyFiles.length < MAX_LIST) out.emptyFiles.push({ file: full, rel, subdir, bytes: 0 });
      return;
    }
    if (extname(rel).toLowerCase() !== ".json") { out.nonJsonFiles += 1; return; }
    if (subdir === "packs" && st.size > PACK_MAX_BYTES) {
      recordCorrupt(full, rel, subdir, st.size, LABEL_PACK_TOO_LARGE);
      return;
    }
    if (st.size > MAX_PARSE_BYTES) {
      out.oversizedTotal += 1;
      if (out.oversizedFiles.length < MAX_LIST) out.oversizedFiles.push({ file: full, rel, subdir, bytes: st.size });
      return;                                   // 大文件只报体积，不整读
    }
    if (totalReadBytes + st.size > MAX_DATA_READ_BYTES) return;
    let buf;
    try { buf = readFileSync(full); } catch {
      recordUnreadable(full, rel, subdir, st.size);
      return;
    }
    totalReadBytes += buf.length;
    const isZstd = buf.length >= 4 && buf[0] === ZSTD_MAGIC[0] && buf[1] === ZSTD_MAGIC[1] && buf[2] === ZSTD_MAGIC[2] && buf[3] === ZSTD_MAGIC[3];
    if (isZstd) {
      // 压缩缓存（embedding/*.json、*__style*.json）：**先按魔数认出它**，再决定要不要解压判定。
      // 不这么做就会把健康的缓存全报成"损坏"（见 MAX_DECOMPRESS_BYTES 的注释）。
      out.compressedJson += 1;
      if (zstdDecompressSync === null || st.size > MAX_DECOMPRESS_BYTES) { out.compressedSkipped += 1; return; }
      let text = null;
      try {
        text = zstdDecompressSync(buf, { maxOutputLength: MAX_PARSE_BYTES }).toString("utf8");
      } catch (e) {
        // 解压后超过 8 MB：不判损坏（那是"缓存很大"，不是"缓存坏了"）
        if (e?.code === "ERR_BUFFER_TOO_LARGE") { out.compressedSkipped += 1; return; }
        recordCorrupt(full, rel, subdir, st.size, LABEL_ZSTD_BROKEN);
        return;
      }
      try { JSON.parse(text); } catch { recordCorrupt(full, rel, subdir, st.size, LABEL_ZSTD_NOT_JSON); }
      return;
    }
    out.checkedJson += 1;
    let parsed;
    try {
      parsed = JSON.parse(buf.toString("utf8")); // 只判可解析性（与 packs 顶层结构），结果立刻丢弃
    } catch {
      recordCorrupt(full, rel, subdir, st.size, LABEL_BROKEN_JSON);
      return;
    }
    if (subdir === "packs") {
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        recordCorrupt(full, rel, subdir, st.size, LABEL_PACK_INVALID_SCHEMA);
        return;
      }
      if (parsed.id !== void 0 && (typeof parsed.id !== "string" || !isValidPackId(parsed.id.trim()))) {
        recordCorrupt(full, rel, subdir, st.size, LABEL_PACK_INVALID_ID);
        return;
      }
      const rawPatterns = parsed.speechStyle?.ritualBadPatterns;
      if (Array.isArray(rawPatterns) && rawPatterns.length > 0) {
        let rejectedCount = 0;
        const codeSet = new Set();
        for (const item of rawPatterns) {
          if (typeof item !== "string") {
            rejectedCount += 1;
            codeSet.add("NON_STRING");
            continue;
          }
          const v = validatePattern(item);
          if (!v.ok) {
            rejectedCount += 1;
            codeSet.add(v.code || "INVALID");
          }
        }
        if (rejectedCount > 0) {
          out.packWarningTotal += rejectedCount;
          if (out.packWarnings.length < MAX_LIST) {
            out.packWarnings.push({ file: full, rel, rejectedCount, codes: [...codeSet] });
          }
        }
      }
    }
  };
  for (const bucket of buckets) {
    const row = { name: bucket.name, bytes: 0, files: 0 };
    let names = bucket.only;
    if (names === void 0) {
      try {
        names = readdirSync(bucket.path);
      } catch {
        recordUnreadable(bucket.path, bucket.name + "/", bucket.name, 0);
        names = [];
      }
    }
    let packsCanonical = "";
    if (bucket.name === "packs") {
      try { packsCanonical = realpathSync(bucket.path); } catch { packsCanonical = ""; }
    }
    const normPath = (p) => (process.platform === "win32" ? p.toLowerCase() : p);
    for (const f of names) {
      const full = join(bucket.path, f);
      if (bucket.name === "packs" && extname(f).toLowerCase() === ".json" && packsCanonical !== "") {
        let realFull = "";
        try {
          realFull = realpathSync(full);
        } catch {
          recordCorrupt(full, "packs/" + f, "packs", 0, LABEL_PACK_BROKEN_LINK);
          continue;
        }
        const prefix = packsCanonical.endsWith(sep) ? packsCanonical : packsCanonical + sep;
        if (!normPath(realFull).startsWith(normPath(prefix))) {
          recordCorrupt(full, "packs/" + f, "packs", 0, LABEL_PACK_ESCAPE);
          continue;
        }
      }
      let st;
      try { st = statSync(full); } catch { continue; }
      if (st.isFile()) {
        const rel = (bucket.name === "." ? "" : bucket.name + "/") + f;
        inspectFile(full, rel, bucket.name, row, st);
        continue;
      }
      // v7.4.0 修（#24）：drafts 按书存成一级子目录（.novel-writer/drafts/<book>/），
      // 向下遍历一层将其中的草稿镜像与 *__state.json 计入体积/文件数与损坏检查（受读取预算控制）。
      if (bucket.name === "drafts" && st.isDirectory() && draftSubdirFiles < SCAN_MAX_FILES) {
        let subNames;
        try {
          subNames = readdirSync(full);
        } catch {
          recordUnreadable(full, bucket.name + "/" + f + "/", bucket.name, 0);
          continue;
        }
        for (const sf of subNames) {
          if (draftSubdirFiles >= SCAN_MAX_FILES) break;
          draftSubdirFiles += 1;
          const subFull = join(full, sf);
          let subSt;
          try { subSt = statSync(subFull); } catch { continue; }
          if (!subSt.isFile()) continue;
          inspectFile(subFull, bucket.name + "/" + f + "/" + sf, bucket.name, row, subSt);
        }
      }
    }
    if (row.files > 0 || bucket.name !== ".") out.subdirs.push(row);
  }
  out.subdirs.sort((a, b) => b.bytes - a.bytes);
  return out;
}

/**
 * 语义引擎体检——**只做状态探测，不触发模型加载**。
 *
 * 用 `embedding.status()`：它是纯探测（existsSync 模型文件 + 读进程内存里的引擎状态），
 * 不会把 WASM 会话拉起来。诊断必须便宜且无副作用（不预热模型、不写缓存、不占内存）。
 *
 * 三件事必须讲清楚，否则报告会误导人：
 *   ① `loaded:false` **不等于坏**——模型是首次真正用到时才惰性加载的；
 *   ② 只有 `modelPresent:false` 或 `errorCode` 非空才是确定的问题；
 *   ③ `error` 是**进程内**上一次初始化失败的结果，重启宿主后会丢——所以另外统计日志里
 *      历史 `kind==="engine"` 事件（跨进程证据）。
 */
function inspectEngine(events) {
  const out = {
    modelDir: join(dirname(fileURLToPath(import.meta.url)), "models"),
    model: String(embedding.MODEL_NAME ?? ""),
    modelPresent: null, loaded: false,
    errorCode: "", errorLabel: "", lastCacheErrorCode: "", lastCacheErrorLabel: "",
    // v7.0.0 修正（审查缺陷 #56）：system = 不带 book 的系统级事件条数。
    // engine 事件本来就是系统级的（没有书名），按书诊断时必须保留——否则"按书看"永远看不到模型故障。
    events: { count: 0, system: 0, codes: [] }
  };
  let st = null;
  try { st = typeof embedding.status === "function" ? embedding.status() : null; } catch { st = null; }   // 探测失败不该让诊断失败
  if (st !== null && typeof st === "object") {
    out.modelPresent = st.modelPresent === true;
    out.loaded = st.loaded === true;
    out.errorCode = classifyEngineError(st.error);
    out.lastCacheErrorCode = classifyCacheError(st.lastCacheError);
  }
  out.errorLabel = out.errorCode === "" ? "" : ENGINE_ERROR_LABELS[out.errorCode];
  out.lastCacheErrorLabel = out.lastCacheErrorCode === "" ? "" : CACHE_ERROR_LABELS[out.lastCacheErrorCode];
  const codes = new Map();
  for (const ev of events) {
    if (ev.kind !== "engine") continue;
    out.events.count += 1;
    if (!ev.book) out.events.system += 1;
    const code = String(ev.code ?? "(无 code)");
    codes.set(code, (codes.get(code) ?? 0) + 1);
  }
  out.events.codes = [...codes.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count).slice(0, 6);
  return out;
}

/**
 * **只返回字数**——正文绝不出这个函数（隐私红线的实现手段之一：返回值是 number，没有别的东西可泄漏）。
 * 用 `readTextFile`（core 的统一解码口径）而不是字节数：GBK/UTF-16 章节按 size 估算会偏大。
 */
async function countChapterChars(file, exec = null) {
  const text = await readTextFile(file, exec);
  return typeof text === "string" ? text.length : 0;
}

/**
 * 按书的章节体检。**只统计，不读正文内容**：
 *   · 书数/章数/文件名来自 `listBookNames` + `scanChapters`（只 readdir + 解析文件名）；
 *   · 字数由 `countChapterChars` 给出（只回一个数字）；
 *   · 返回值里**只有**书名、文件名、章数、字数、计数——不含任何正文/标题文本。
 *
 * 为什么要这一节：`<40 字` 的章与"解析不出章号"的文件在 `novel_library(action=\"chapters\")` 里都只表现为
 * "有一章"，但它们会（前者）把六维基线与风格指纹拉偏、（后者）让章序排到末尾且无法被
 * 章号定位——两类问题在别处都看不出来。
 */
async function inspectLibrary(root, exec = null) {
  const out = {
    path: novelsDir(root), bookCount: 0, chapterCount: 0, chars: 0,
    books: [], badNameTotal: 0, shortTotal: 0, unreadableTotal: 0,
    emptyBookCount: 0, unreadableBookCount: 0,
    badNames: [], shortChapters: [], unreadableFiles: [],
    partial: false, scannedFiles: 0,
    // v7.0.0 修正（审查缺陷 #26）：`listBookNames` 把"读不动"吞成 `[]`（只留一条 silent_skip 日志），
    // 于是体检清单分不清「库里本来没书」与「作品清单读取失败」。这里单独探一次：
    // 只有在**读出来是空**时才多读一次目录（成功路径零额外 IO）。
    listFailed: false
  };
  let names = [];
  try {
    names = await listBookNames(root);
  } catch {
    names = [];
    out.listFailed = true;
  }
  if (names.length === 0) {
    try {
      readdirSync(novelsDir(root));
    } catch (e) {
      if (e?.code !== "ENOENT") out.listFailed = true;   // 目录不存在属"没书"；EACCES/EISDIR 等才是读失败
    }
  }
  out.bookCount = names.length;
  for (const name of names) {
    const dir = bookDir(root, name);
    const row = { name, chapters: 0, chars: 0, badNames: 0, shortChapters: 0, unreadable: 0 };
    let chapters = [];
    try {
      chapters = await scanChapters(dir);
    } catch {
      out.unreadableBookCount += 1;   // 目录存在（listBookNames 列出来的）却读不动：权限/占用
      out.books.push(row);
      continue;
    }
    row.chapters = chapters.length;
    if (chapters.length === 0) out.emptyBookCount += 1;
    for (const ch of chapters) {
      if (!Number.isFinite(ch.number)) {
        row.badNames += 1; out.badNameTotal += 1;
        if (out.badNames.length < MAX_LIST) out.badNames.push({ book: name, file: ch.file });
      }
      if (out.scannedFiles >= SCAN_MAX_FILES || out.chars >= SCAN_MAX_CHARS) { out.partial = true; continue; }
      out.scannedFiles += 1;
      try {
        const n = await countChapterChars(join(dir, ch.file), exec);
        row.chars += n; out.chars += n;
        if (n < SHORT_CHAPTER_CHARS) {
          row.shortChapters += 1; out.shortTotal += 1;
          if (out.shortChapters.length < MAX_LIST) out.shortChapters.push({ book: name, file: ch.file, chars: n });
        }
      } catch (e) {
        if (isAbort(e)) throw e;
        row.unreadable += 1; out.unreadableTotal += 1;
        if (out.unreadableFiles.length < MAX_LIST) out.unreadableFiles.push({ book: name, file: ch.file });
      }
    }
    out.chapterCount += chapters.length;
    out.books.push(row);
  }
  out.books.sort((a, b) => b.chars - a.chars);
  return out;
}

/**
 * 开关与状态快照。
 *
 * 为什么这是本次增强里**最值钱**的一条：工具被关掉时，AI 只会收到一句「当前已在 UI 中关闭」，
 * 而**用户往往不记得是自己关的**——于是反复重试、以为插件坏了。这里把"哪些工具关了、
 * 哪些功能关了、总开关在哪一档"直接列出来，一句话就能对上。
 *
 * 已知口径差异（如实记下）：`readSentenceStateSync()` 在**无状态文件/解析失败**时返回
 * `{}`——**既没有 exists 也没有 enabled**（异步版 `readSentenceState()`
 * 有 exists）。所以这里自己补 `exists`（existsSync），并把"缺省 = 开启"的语义显式写出，
 * 避免把"读不到"误报成"关着"。
 */
function inspectSwitches(config) {
  const file = stateFilePath();
  const out = {
    // v7.0.0 修正（审查缺陷 #26）：`exists` 只说明文件在那，`readable` 说明**内容真的读得动**。
    // 旧版把损坏的 state.json 也讲成"已读 state.json"（开关全打勾），异常被吞掉。
    stateFile: { path: file, exists: false, readable: true },
    master: { enabled: true, autoAnalyze: true, source: "默认值（无 state.json）" },
    prompt: { fallbackPromptHint: false },
    tools: { registered: ALL_TOOLS.length, enabled: ALL_TOOLS.length, disabled: [] },
    // v7.0.0 修正（审查缺陷 #57）：`disabled` 只收「默认开启、被用户关了」的项；
    // 按设计默认关闭的（rawWriting）归 `optionalOff`——它不该被诊断报成异常。
    features: { effective: {}, disabled: [], optionalOff: [] },
    styleTolerance: {},
    lastRoot: ""
  };
  try { out.stateFile.exists = existsSync(file); } catch { /* 路径不可判定：按不存在处理 */ }
  let state = null;
  try { state = readSentenceStateSync(); } catch { state = null; }   // 读不到就按"全部启用"计，诊断不该因状态读失败而失败
  // readSentenceStateSync 损坏时标 corrupt=true（旧实现返 {}），显式判断 readable
  out.stateFile.readable = out.stateFile.exists
    ? state !== null && typeof state === "object" && state.corrupt !== true && state.exists !== false && typeof state.enabled === "boolean"
    : true;
  // v7.4.0 修（#25）：state.json 存在但损坏时，不再把默认回退的 state 当作已生效的 state.json 覆盖 config。
  const stateObj = state !== null && typeof state === "object" ? state : {};
  const stateUsable = out.stateFile.exists && out.stateFile.readable;
  const effectiveState = stateUsable ? stateObj : {};
  const withExists = { ...effectiveState, exists: stateUsable };
  try {
    // 总开关走 core 的**单一裁决点**（config → state → 默认），不在这里重写一遍判断
    const eff = effectiveSentenceAnalysis(config, withExists);
    out.master = {
      enabled: eff.enabled !== false,
      autoAnalyze: eff.autoAnalyze !== false,
      source: !out.stateFile.exists
        ? "config / 默认值（无 state.json）"
        : out.stateFile.readable
          ? "state.json"
          : "state.json 损坏（已回退 config / 默认值）"
    };
  } catch { /* 裁决失败就保留"开启"默认 */ }
  out.prompt = { fallbackPromptHint: effectiveState.features?.fallbackPromptHint === true };
  for (const name of ALL_TOOLS) {
    let on = true;
    try { on = toolEnabled(withExists, name) !== false; } catch { on = true; }
    if (!on) out.tools.disabled.push(name);
  }
  out.tools.enabled = ALL_TOOLS.length - out.tools.disabled.length;
  // 功能开关：仅检查当前声明项；旧状态里的退役字段安静忽略。
  const declared = Object.keys(FEATURE_DEFAULTS);
  for (const name of declared) {
    let on = true;
    try { on = featureEnabled(withExists, name) !== false; } catch { on = true; }
    out.features.effective[name] = on;
    if (!on) {
      // v7.0.0（#57）：默认值为 false 的功能（rawWriting）本来就该是关的 —— 归"可选未开启"，
      // 不进 disabled（否则诊断会说"功能开关处于关闭"并建议去打开它）。
      // 未知键（用户自加）按"默认开"处理，与 core.featureEnabled 的 `FEATURE_DEFAULTS[name] !== false` 同口径。
      if (FEATURE_DEFAULTS[name] !== false) out.features.disabled.push(name);
      else out.features.optionalOff.push(name);
    }
  }
  // 容差：用 core 的 clampStyleTolerance 走同一套钳制，避免把用户手改的脏值原样带出来
  try { out.styleTolerance = clampStyleTolerance(effectiveState.styleTolerance ?? null); } catch { out.styleTolerance = {}; }
  out.lastRoot = typeof effectiveState.lastRoot === "string" ? effectiveState.lastRoot : "";
  return out;
}

/**
 * 从分享层事件里聚合出"发生了什么"。
 * 注意：事件已被剔除自由文本，所以这里只会看到 status/code/tool/kind/book 等结构性字段。
 */
function aggregate(events, bookFilter = "") {
  const calls = { total: 0, ok: 0, degraded: 0, failed: 0 };
  const byTool = new Map();
  // v6.6.0 增强：byKind 从"计数"升级为"计数 + 该类型下的 code 分布"。
  // 为什么需要：`silent_skip` / `cache` / `engine` 这几类的**代码**才是可行动信息，
  // 光知道"有 12 次 cache 事件"没法修；知道"12 次都是同一个 code"就能定位到具体文件。
  const byKind = new Map();
  const byCode = new Map();
  // v6.6.0：**按「工具 + 书名」聚合失败/降级**。
  // 为什么需要它：插件里大量用法错误是 `assert` 抛的普通 Error（**没有 code**），
  // 而这一类正是"使用者的操作错误"（书名写错、章号不存在…）。按书分组后，
  // 「同一本书同一个工具错了 5 次」这种**模式**才看得出来——而这正是单次调用的友好报错给不了的。
  // 书名在字段白名单里（可安全分享），所以这个分组在分享层依然可用。
  const problems = new Map();
  const recordProblem = (name, ev) => {
    if (ev.status !== "failed" && ev.status !== "degraded") return;
    const evBook = String(ev.book ?? "");
    const key = name + "\u0000" + evBook;
    const p = problems.get(key) ?? { tool: name, book: evBook, failed: 0, degraded: 0, codes: new Set(), chapters: new Set() };
    if (ev.status === "failed") p.failed += 1; else p.degraded += 1;
    if (ev.code) p.codes.add(String(ev.code));
    if (ev.chapter) p.chapters.add(String(ev.chapter));
    problems.set(key, p);
  };
  for (const ev of events) {
    if (ev.kind === "tool_call" && bookFilter && ev.book !== bookFilter) {
      // v7.4.0 修（#57）：按书诊断时，不带 book 的全局调用（如 novel_library(action=\"books\")）不计入本书 calls/byTool/byKind，
      // 避免把无关调用算进本书统计并抑制「窗口内没有与《…》相关的调用记录」提示；
      // 系统级失败/降级（!ev.book）仍保留进 problems（标注 system: true），避免掩盖系统故障。
      if (!ev.book) recordProblem(String(ev.tool ?? "?"), ev);
      continue;
    }
    const k = byKind.get(ev.kind) ?? { count: 0, codes: new Map() };
    k.count += 1;
    if (ev.code) k.codes.set(String(ev.code), (k.codes.get(String(ev.code)) ?? 0) + 1);
    byKind.set(ev.kind, k);
    if (ev.kind !== "tool_call") continue;
    calls.total += 1;
    if (ev.status === "failed") calls.failed += 1;
    else if (ev.status === "degraded") calls.degraded += 1;
    else calls.ok += 1;
    const name = String(ev.tool ?? "?");
    const row = byTool.get(name) ?? { tool: name, total: 0, ok: 0, degraded: 0, failed: 0, msTotal: 0, msCount: 0 };
    row.total += 1;
    if (ev.status === "failed") row.failed += 1;
    else if (ev.status === "degraded") row.degraded += 1;
    else row.ok += 1;
    if (Number.isFinite(ev.ms)) { row.msTotal += ev.ms; row.msCount += 1; }
    byTool.set(name, row);
    if (ev.code) byCode.set(ev.code, (byCode.get(ev.code) ?? 0) + 1);
    recordProblem(name, ev);
  }
  return {
    calls,
    byTool: [...byTool.values()]
      .map((r) => {
        const { msCount, ...rest } = r;                       // msCount 只是中间量，不外传
        return { ...rest, msAvg: msCount > 0 ? Math.round(r.msTotal / msCount) : 0 };
      })
      .sort((a, b) => b.total - a.total).slice(0, 12),
    byKind: [...byKind.entries()]
      .map(([kind, v]) => ({ kind, count: v.count, codes: [...v.codes.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count).slice(0, 4) }))
      .sort((a, b) => b.count - a.count),
    topCodes: [...byCode.entries()].map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count).slice(0, 8),
    problems: [...problems.values()]
      // v7.0.0（#56）：不带书名的失败/降级调用是**系统级**的（如 novel_library(action=\"books\")、面板探针），
      // 按书诊断时也要保留，并在报告里明确标注——否则会被误读成"这本书的问题"。
      .map((p) => ({ tool: p.tool, book: p.book, system: p.book === "", failed: p.failed, degraded: p.degraded, codes: [...p.codes].slice(0, 4), chapters: [...p.chapters].slice(0, 4) }))
      .sort((a, b) => (b.failed + b.degraded) - (a.failed + a.degraded))
      .slice(0, 10)
  };
}

/**
 * 由聚合结果推出"问题清单 + 建议"。每条都有级别、依据（计数）、以及**可执行动作**。
 *
 * 写作要求（沿用既有风格，别退化）：`suggestion` 必须是一句"照着做就行"的动作
 * （点哪个开关、跑哪个工具、删/改哪个文件），不能是"建议检查一下环境"这种空话。
 * 结构要求：**只能有 level/title/detail/suggestion 四个键**——`novel_system(action=\"diagnose\")` 的
 * output schema 里 issues[] 元素是 additionalProperties:false，多一个键就会被宿主拒收。
 */
function deriveIssues(ctx) {
  const issues = [];
  const { root, rootLooksOk, dataDir, calls, stats, book, switches, engine, library } = ctx;
  // 反复失败的模式（这是日志最有价值的产出：单次调用看不见的规律）
  const repeated = (ctx.aggregate?.problems ?? []).filter((p) => (!book || p.book === book) && (p.failed >= 2 || (p.failed + p.degraded) >= 3));
  if (repeated.length > 0) {
    const top = repeated[0];
    issues.push({
      level: "warn",
      title: "同一工具在同一本书上反复出问题：" + top.tool + (top.book ? "（《" + top.book + "》）" : "") +
        " 失败 " + top.failed + " 次" + (top.degraded ? "、降级 " + top.degraded + " 次" : ""),
      detail: "这类重复几乎总是指向一个用法/环境问题（书名写法、章号不存在、书库根不对、缺必要前置数据），而不是偶发抖动。" +
        (top.chapters.length > 0 ? "涉及章节：" + top.chapters.join("、") + "。" : ""),
      suggestion: "先看失败时工具返回的那句提示（自由文本没有写进日志，避免正文外泄）；" +
        "若提示是「找不到作品/章节」，核对书名与章号是否与 novel_library(action=\"books\") / novel_library(action=\"chapters\") 输出完全一致（注意首尾空格）。"
    });
  }
  if (!rootLooksOk) {
    issues.push({
      level: "error",
      title: "书库根可能不对",
      detail: "解析出的根目录下既没有 novels/ 也没有 .novel-writer/：面板会列不出书、工具会报「未找到作品目录」。",
      suggestion: "根必须是 novels 的父目录（填成 novels 目录本身会去找 novels/novels）。修法：在正确目录下做一次写操作（如 novel_library(action=\"import\") / novel_write）以刷新记录，或在 profile 里显式配置 config.root。"
    });
  }
  if (calls.failed > 0) {
    issues.push({
      level: "warn",
      title: "近期有工具调用失败：" + calls.failed + " 次",
      detail: "失败原因的类型计数见 topCodes（自由文本已剔除，原文请看本地日志文件）。",
      suggestion: "先看 topCodes 里出现最多的那个 code——同一 code 反复出现通常指向一个固定的用法问题（例如书名/章号写法不对）。"
    });
  }
  if (calls.degraded > 0) {
    issues.push({
      level: "info",
      title: "近期有降级调用：" + calls.degraded + " 次",
      detail: "降级意味着工具返回了 degraded 说明（某些检查被跳过），结果仍然可用但不完整。",
      suggestion: "用 novel_system(action=\"diagnose\", diagnoseAction=\"events\") 看具体是哪些工具、哪一类降级；常见原因是设定表/钩子记录未初始化或章节过短。"
    });
  }
  if (!dataDir.exists) {
    issues.push({
      level: "info",
      title: "还没有插件数据目录",
      detail: "尚未产生缓存/设定/词表等数据（首次使用属正常）。",
      suggestion: "无需处理；若你确实用过分析类工具，说明写入被拒（检查目录权限）。"
    });
  }
  // v7.3.1 修（#46）：两处一起改。
  //   ① 单位换算：旧版 `Math.round((512 * 3) / 1024)`——512 已经是 KB（LOG_MAX_BYTES = 512 * 1024），
  //      再除 1024 得到 2，于是报告显示「上限 2 KB」，与实际相差三个数量级。
  //   ② 前提自洽：触发阈值是 300 KB，而单文件轮转上限是 512 KB，合计上限是
  //      (1 + LOG_KEEP_FILES) × 512 KB = 2 MB——300 KB 离上限还差得远，"接近轮转上限"这个前提不成立。
  //      改为按**合计上限的 75%** 触发（日志合计 = 当前文件 + 全部轮转文件，见 log.js 的 logStats），
  //      文案直接给出两个真实数字，用户不必自己换算。
  const logTotalCap = LOG_MAX_BYTES * (1 + LOG_KEEP_FILES);
  if (stats.exists && stats.bytes > logTotalCap * 0.75) {
    issues.push({
      level: "info",
      title: "事件日志接近轮转上限",
      detail: "当前日志合计约 " + Math.round(stats.bytes / 1024) + " KB（上限：单文件 " + Math.round(LOG_MAX_BYTES / 1024) +
        " KB × 最多 " + (1 + LOG_KEEP_FILES) + " 个文件 ≈ " + Math.round(logTotalCap / 1024) + " KB）。",
      suggestion: "一般无需处理（会自动轮转并删除最旧）；想清理可用 novel_system(action=\"diagnose\", diagnoseAction=\"clear\")。"
    });
  }
  if (book) {
    const rows = ctx.aggregate.byTool.filter((r) => r.total > 0);
    if (rows.length === 0) {
      issues.push({
        level: "info",
        title: "窗口内没有与《" + book + "》相关的调用记录",
        detail: "可能是窗口设得太短，或该书确实近期没被操作过。",
        suggestion: "把 days 调大（如 30）再试。"
      });
    }
  }
  // ============ v6.6.0 增强：四个体检维度对应的问题与建议 ============
  // ---- ① 语义引擎（"语义检索好像不好用"的根因，此前没有任何地方说） ----
  const eng = engine ?? {};
  const engineEvents = eng.events?.count ?? 0;
  if (switches && switches.features?.effective?.semanticEmbedding === false) {
    issues.push({
      level: "info",
      title: "本地语义功能已在配置里整体关闭（features.semanticEmbedding=false）",
      detail: "它是语义检索 / 语义风格 / 同书语义气质云的总门控：关掉它，这三个子功能即使各自开着也不生效，且不会报错。",
      suggestion: "要恢复：novel_system(action=\"config\", configAction=\"set\") features={\"semanticEmbedding\":true}（或在侧边栏「写作助手功能」里打开「本地语义」）。"
    });
  } else if (eng.modelPresent === false) {
    issues.push({
      level: "warn",
      title: "本地语义引擎的模型文件不在位",
      detail: "模型随包分发在插件的 lib/models/ 下（onnx 模型 + tokenizer）。文件缺失时语义检索/语义风格/同书语义气质云一律静默回退纯规则，表现为“功能好像不好用”却不报错。",
      suggestion: "重新安装或覆盖升级插件包（包体不完整是最常见原因），确认 " + (eng.modelDir ?? "lib/models") + " 下同时存在 onnx/model_quantized.onnx（或 model.onnx）、tokenizer.json（或 tokenizer.json.gz）、tokenizer_config.json 三个文件。"
    });
  } else if (eng.errorCode) {
    issues.push({
      level: "warn",
      title: "语义引擎初始化失败（已回退纯规则）：" + eng.errorCode,
      detail: "分类：" + (eng.errorLabel ?? eng.errorCode) + "。原始异常文本按隐私设计不写入报告。注意本次报告不触发模型加载，所以这里看到的是本进程上一次尝试的结果，也可能是历史事件。",
      suggestion: "先跑一次 novel_search（任意 query）复现；仍失败按分类修：runtime-missing → 重装依赖/插件（onnxruntime-web 或 @huggingface/tokenizers 没装全）；model-missing → 补齐 lib/models/ 下的模型与 tokenizer；wasm-failed → 换用受支持的 Node/宿主版本后重启宿主再试。"
    });
  }
  if (eng.lastCacheErrorCode) {
    issues.push({
      level: "info",
      title: "语义索引缓存最近读写失败过：" + eng.lastCacheErrorCode,
      detail: "分类：" + (eng.lastCacheErrorLabel ?? eng.lastCacheErrorCode) + "。缓存写不进去不会让功能报错，只会让每次调用都重建索引（明显变慢）。",
      suggestion: "按分类修：no-space → 清理磁盘空间；denied → 给 " + (dataDir.path ?? ".novel-writer") + "/embedding 目录写权限（或去掉只读属性）；locked → 关掉占用该文件的程序后重跑一次 novel_style(action=\"analyze\") 重建缓存；corrupt → 删除该目录下对应书的缓存文件让插件重建。"
    });
  }
  if (engineEvents > 0) {
    const codes = (eng.events?.codes ?? []).map((c) => c.code + "×" + c.count).join("　");
    issues.push({
      level: "info",
      title: "日志里有 " + engineEvents + " 条语义引擎事件",
      detail: "这些是跨进程留下的证据（引擎状态本身在进程内存里，重启宿主就丢了）。code：" + codes,
      suggestion: "用 novel_system(action=\"diagnose\", diagnoseAction=\"events\") 配合 days 调大，看这些事件集中在哪个时间点；若与“语义检索没结果”同时发生，按上面的引擎分类处理。"
    });
  }
  // ---- ② 开关快照（工具被关掉时 AI 只收到「已关闭」，用户不知道是自己关的） ----
  const disabledTools = switches?.tools?.disabled ?? [];
  if (disabledTools.length > 0) {
    issues.push({
      level: "warn",
      title: "有 " + disabledTools.length + " 个工具已在配置里被关闭",
      detail: "被关的工具调用时会直接报「当前已在 UI 中关闭」（不是报错、更不是坏了）——如果你不记得关过，就是这里。关闭项：" + disabledTools.join("、"),
      suggestion: "要恢复：novel_system(action=\"config\", configAction=\"set\") tools={\"" + disabledTools[0] + "\":true}（其余同理），或在侧边栏「写作助手功能」面板里打开对应开关。"
    });
  }
  const disabledFeatures = switches?.features?.disabled ?? [];
  if (disabledFeatures.length > 0) {
    const onlyEmbedding = disabledFeatures.length === 1 && disabledFeatures[0] === "semanticEmbedding";
    if (!onlyEmbedding || eng.modelPresent !== false) {
      issues.push({
        level: "info",
        title: "有 " + disabledFeatures.length + " 个功能开关处于关闭",
        detail: "关闭项：" + disabledFeatures.join("、") + "。功能关闭是静默的：结果里少一块内容，但工具不会报错。",
        suggestion: "novel_system(action=\"config\", configAction=\"set\") features={\"" + disabledFeatures[0] + "\":true} 打开（或在侧边栏面板里切回），然后用对应工具重跑一次确认回来了。"
      });
    }
  }
  if (switches && switches.master?.enabled === false) {
    issues.push({
      level: "warn",
      title: "「写作助手」总开关（enabled）处于关闭状态",
      detail: "来源：" + (switches.master?.source ?? "?") + "。它会让句式和风格类分析整体短路：novel_review(action=\"check\") 与 novel_review(action=\"plan\") 直接报「当前已关闭」，novel_style(action=\"analyze\") 返回 enabled:false 且不产出结果。",
      suggestion: "novel_system(action=\"config\", configAction=\"set\") enabled=true 打开；若你是用 profile 的 config.sentenceAnalysis.enabled=false 关的，那里也要一起改回来（state.json 存在时以 state.json 为准）。"
    });
  }
  if (switches && switches.stateFile?.exists === false) {
    issues.push({
      level: "info",
      title: "还没有状态文件（所有开关都是默认值）",
      detail: "状态文件：" + (switches.stateFile?.path ?? "?") + "。没有它时插件走默认值（句式分析开、自动分析开、语义全开），并非异常。",
      suggestion: "无需处理。若你以前设置过开关却看到这里为空，说明设置写到了别的 DSH_HOME/用户目录下——检查该路径是否存在、是否可写。"
    });
  } else if (switches && switches.stateFile?.exists === true && switches.stateFile?.readable === false) {
    issues.push({
      level: "warn",
      title: "状态文件损坏或不可读（state.json 已回退默认值）",
      detail: "状态文件：" + (switches.stateFile?.path ?? "?") + " 存在但无法解析为合法 JSON（或读取失败），所有开关已回退 config / 默认值——报告里的「关闭项」不可信。",
      suggestion: "先备份再修复或删除 " + (switches.stateFile?.path ?? "state.json") + "，再通过 novel_system(action=\"config\") 或侧边栏重新保存开关。"
    });
  }
  if (root?.lastRoot && root.lastRootLooksLikeLibraryRoot === false) {
    issues.push({
      level: "warn",
      title: "记录里的书库根（lastRoot）已失效",
      detail: "lastRoot 指向 " + root.lastRoot + "，那里既没有 novels/ 也没有 .novel-writer/。面板不会采用它（会被跳过），但每次解析根都会白跑一次。",
      suggestion: "在正确的书库根目录下做一次写操作（如 novel_write / novel_library(action=\"import\")）刷新 lastRoot，或在 profile 的 cordis.patch.yml 里给 config.root 硬钉一个根。"
    });
  }
  // ---- ③ 数据目录损坏 ----
  if (dataDir.corruptTotal > 0) {
    const rows = (dataDir.corruptFiles ?? []).map((f) => f.rel + "：" + f.error).join("；");
    issues.push({
      level: "error",
      title: "插件数据目录里有 " + dataDir.corruptTotal + " 个文件读不出内容（已损坏）",
      detail: "损坏文件（调用方读到的是空表，且词表类写操作会被拒绝以防清空原条目）：" + rows + (dataDir.corruptTotal > (dataDir.corruptFiles?.length ?? 0) ? " 等" : "") + "。判定口径与 core.js 的词表守卫一致：文件存在但读不出内容 = 损坏。原始异常文本按隐私设计不写入报告。",
      suggestion: "先备份 " + (dataDir.path ?? ".novel-writer") + "，再删除（或改名）上面列出的文件让插件重建；lexicon 层的损坏文件可用 novel_bible(section=\"lexicon\", action=\"import\", force=true) 覆盖重建（会丢弃原条目）；embedding 层的压缩缓存删掉只会让下次分析重建索引（慢一次，无损）。"
    });
  }
  if (dataDir.unreadableTotal > 0) {
    issues.push({
      level: "warn",
      title: "插件数据目录里有 " + dataDir.unreadableTotal + " 个文件读不出来（权限/占用）",
      detail: "读不出与「本来就没有」在调用方表现完全一样（都是空表），所以这类失败最容易无声无息：" + (dataDir.unreadableFiles ?? []).map((f) => f.rel).join("、"),
      suggestion: "检查文件权限（去只读属性）与占用情况（退出网盘同步/编辑器后重试）；确认 " + (dataDir.path ?? ".novel-writer") + " 在磁盘上可读写。"
    });
  }
  if (dataDir.emptyTotal > 0) {
    const rows = (dataDir.emptyFiles ?? []).map((f) => f.rel).join("、");
    issues.push({
      level: "warn",
      title: "插件数据目录里有 " + dataDir.emptyTotal + " 个 0 字节文件",
      detail: "0 字节通常意味着上一次写入中途被打断（进程被杀、磁盘满、跨设备 rename 失败）。调用方读它一律会当成“空表”，与真的没有数据无法区分。文件：" + rows,
      suggestion: "直接删除这些文件，让对应功能重新生成（缓存类无损；若是 settings/plots/summaries 下的，删了就丢该书的设定/伏笔/摘要，请先确认能否重建）。"
    });
  }
  if ((dataDir.packWarningTotal ?? 0) > 0) {
    const listedCount = (dataDir.packWarnings ?? []).reduce((sum, w) => sum + (Number(w.rejectedCount) || 0), 0);
    const rows = (dataDir.packWarnings ?? []).map((w) => w.rel + "（" + w.rejectedCount + " 条：" + (w.codes ?? []).join("/") + "）").join("；");
    issues.push({
      level: "warn",
      title: "题材规则包里有 " + dataDir.packWarningTotal + " 条仪式正则未通过安全校验（已自动剔除）",
      detail: "这些规则在加载时已被剔除，不会参与仪式扫描（原始模式文本按隐私设计不写入报告）：" + rows + (listedCount < dataDir.packWarningTotal ? " 等" : ""),
      suggestion: "调 novel_bible(section=\"settings\", action=\"packs\") 查看被剔除详情与告警，再修正 " + (dataDir.path ?? ".novel-writer") + "/packs/*.json 中的 ritualBadPatterns。"
    });
  }
  if (dataDir.oversizedTotal > 0) {
    const rows = (dataDir.oversizedFiles ?? []).map((f) => f.rel + "（" + Math.round(f.bytes / 1024) + " KB）").join("、");
    issues.push({
      level: "info",
      title: "插件数据目录里有 " + dataDir.oversizedTotal + " 个超大文件（≥ 8 MB）",
      detail: "本次只记录了体积、没有整读它们（避免为一次诊断把 MB 级缓存读进内存）：" + rows,
      suggestion: "一般可忽略（embedding 索引会随书变长）；若它明显拖慢分析，删除该文件让插件重建即可（重建需要重新推理，会慢一次）。"
    });
  }
  // ---- ④ 按书的章节体检 ----
  if (library) {
    if (library.listFailed === true) {
      issues.push({
        level: "warn",
        title: "作品清单读取失败（无法列出 novels/ 目录）",
        detail: "书目目录 `" + (library.path ?? "") + "` 存在但无法读取（权限不足、被占用或路径不是目录），作品列表只能按空处理——面板会显示一本书都没有。",
        suggestion: "检查该路径权限、占用情况或是否被同名文件占位，修复后重试（不要误以为书库被清空）。"
      });
    } else if (library.bookCount === 0) {
      issues.push({
        level: "warn",
        title: "novels/ 下没有作品目录",
        // v6.6.0 修正：这里原先写「书库根 <path>」✗ —— `library.path` 其实是**书目目录**
        //（书库根下的 novels/），把它叫"书库根"会让用户去改错地方（面板截图里就是这么误导的）。
        // v6.6.0 修正二：原来还无条件断言该目录「存在」✗ —— 而根解析错时它根本不存在（用户截图里
        // 「C:\…\desktop\novels 存在」就是假的）。改为**只陈述"里面没有书目录"**这个可确证的事实。
        detail: "书目目录 `" + (library.path ?? "") + "`（书库根下的 novels/）里没有书目录——面板会显示一本书都没有。",
        suggestion: "用 novel_library(action=\"import\") 把稿件导入（会自动建 novels/<书名>/），或手工在该目录下建书目录再放章节文件。"
      });
    } else if (library.emptyBookCount > 0) {
      const names = (library.books ?? []).filter((b) => b.chapters === 0).map((b) => b.name).join("、");
      issues.push({
        level: "info",
        title: "有 " + library.emptyBookCount + " 个作品目录里没有章节文件",
        detail: "空书目录在 novel_library(action=\"books\") 里会照常列出来，但打开后没有任何章节。" + (names ? "涉及：" + names : ""),
        suggestion: "把章节文件（.md/.markdown/.txt）放进对应目录，或删掉这个空目录；若你刚导入过，确认导入时选对了源文件夹。"
      });
    }
    if (library.badNameTotal > 0) {
      const rows = (library.badNames ?? []).map((b) => b.book + "/" + b.file).join("、");
      issues.push({
        level: "warn",
        title: "有 " + library.badNameTotal + " 个章节文件名解析不出章号",
        detail: "解析不出章号的章节会被排到书末、且无法用章号定位（novel_library(action=\"read\", chapter=3) 读不到它）。文件：" + rows,
        suggestion: "把文件名改成「第01章 标题.md」这类格式（章/回/话/节 均可，支持“第01章”“01-标题”“书名-01-标题”）；或用 novel_library(action=\"import\") 重新导入这批文件，它会自动按章号改名并避让重号。"
      });
    }
    if (library.shortTotal > 0) {
      const rows = (library.shortChapters ?? []).map((b) => b.book + "/" + b.file + "（" + b.chars + " 字）").join("、");
      issues.push({
        level: "info",
        title: "有 " + library.shortTotal + " 个章节过短（< " + SHORT_CHAPTER_CHARS + " 字）",
        detail: "过短的章（空壳章、只有标题的占位章）会把六维基线与风格指纹拉偏，让后续的风格自检/开写包结论偏保守。文件：" + rows,
        suggestion: "补齐正文；若那是占位或草稿，把它移出 novels/<书名>/ 目录（六维基线只统计该书目录下的章节文件），或先写完再跑风格分析。"
      });
    }
    if (library.unreadableTotal > 0 || library.unreadableBookCount > 0) {
      const rows = (library.unreadableFiles ?? []).map((b) => b.book + "/" + b.file).join("、");
      issues.push({
        level: "warn",
        title: "有 " + (library.unreadableTotal + library.unreadableBookCount) + " 处章节/书目录读不出来",
        detail: "读不出的文件会被各工具静默跳过（字数少算、分析少一章）：" + (rows || "（书目录不可读：" + library.unreadableBookCount + " 个）"),
        suggestion: "检查这些文件的编码（支持 UTF-8/GBK/UTF-16）与文件权限：把编码统一存成 UTF-8，并确认文件没有被别的程序独占（Windows 下常见于网盘同步中）。"
      });
    }
    if (library.partial) {
      issues.push({
        level: "info",
        title: "章节字数统计未覆盖全部章节（读取预算用尽）",
        detail: "本次只读了 " + library.scannedFiles + " 个章节文件就停下了（上限 " + SCAN_MAX_FILES + " 个 / " + Math.round(SCAN_MAX_CHARS / 1024 / 1024) + " MB），书库太大时避免为一次诊断把整库读一遍。",
        suggestion: "无需处理；报告里的“总字数”按已读部分计，看单本字数请用 novel_library(action=\"chapters\")（它逐章给出准确字数）。"
      });
    }
  }
  if (issues.length === 0) {
    issues.push({ level: "info", title: "未发现异常", detail: "窗口内的调用都正常完成，书库根、数据目录、语义引擎与各开关都没发现问题。", suggestion: "无需处理。" });
  }
  // 展示顺序按级别排（error → warn → info）：报告的第一屏应当是最该动手的那几条。
  // 同级保持原有先后（Array.prototype.sort 在 Node 里稳定）。
  const rank = { error: 0, warn: 1, info: 2 };
  return issues.sort((a, b) => (rank[a.level] ?? 3) - (rank[b.level] ?? 3));
}

/**
 * 体检清单（本次覆盖与未覆盖）。
 *
 * v7.0.0 修正（审查缺陷 #26）：旧版把「书库内容 / 数据目录 / 语义引擎 / 开关快照」四项的
 * `state` 硬编码成 `"checked"`——模型文件缺失、词表损坏、state.json 读不动时，清单依然
 * 逐项打勾显示正常，这正是"报告说正常、其实有问题"最伤信任的形态。
 * 现在每一项都按**物理检查的真实结果**给 state：
 *   · checked = 真的查过且没发现异常；
 *   · warn    = 查到了确定的异常（与 issues 里的条目同源，不另算一套）；
 *   · skipped = 没跑（目录不存在）；
 *   · off     = 本工具不覆盖（正文 / 压测）。
 *
 * 纯函数导出，便于测试直接构造"模型文件缺失"这类无法在测试环境里物理伪造的状态。
 *
 * @param {object} ctx { action, days, rootLooksOk, dataDir, engine, switches, library }
 * @returns {Array<{item:string, state:string, note:string}>}
 */
export function buildChecklist(ctx) {
  const action = String(ctx?.action ?? "report");
  const days = Number.isFinite(ctx?.days) ? ctx.days : 7;
  const rootLooksOk = ctx?.rootLooksOk === true;
  const dataDir = ctx?.dataDir ?? {};
  const engine = ctx?.engine ?? {};
  const switches = ctx?.switches ?? {};
  const library = ctx?.library ?? {};

  // ---- ① 书库根（原本就是动态的） ----
  const rootItem = {
    item: "书库根与目录结构",
    state: rootLooksOk ? "checked" : "warn",
    note: rootLooksOk ? "根下存在 novels/ 或 .novel-writer/" : "根下既无 novels/ 也无 .novel-writer/"
  };

  // ---- ② 书库内容体检（#26：读取失败必须 warn） ----
  const libraryWarn = library.listFailed === true
    || (Number(library.unreadableBookCount) || 0) > 0
    || (Number(library.unreadableTotal) || 0) > 0;
  let libraryNote = "只统计书数、章数、字数、命名异常与过短章（共 " + (Number(library.chapterCount) || 0) + " 章）；不读正文内容，读文件只取 length"
    + (library.partial ? "；本次读取预算用尽，部分章节字数未计" : "");
  if (library.listFailed) libraryNote += "；⚠ 作品清单读取失败（作品列表按空处理，panel 会显示一本书都没有）";
  if ((Number(library.unreadableBookCount) || 0) > 0) libraryNote += "；⚠ " + library.unreadableBookCount + " 个书目录读不动";
  if ((Number(library.unreadableTotal) || 0) > 0) libraryNote += "；⚠ " + library.unreadableTotal + " 个章节读不出（字数少算、分析少一章）";
  const libraryItem = { item: "书库内容体检（书数/章数/字数/命名）", state: libraryWarn ? "warn" : "checked", note: libraryNote };

  // ---- ③ 数据目录体检（#26：损坏/读不出/0 字节必须 warn；目录不存在 = skipped） ----
  const dataWarn = dataDir.exists === true && (
    (Number(dataDir.corruptTotal) || 0) > 0
    || (Number(dataDir.unreadableTotal) || 0) > 0
    || (Number(dataDir.emptyTotal) || 0) > 0
    || (Number(dataDir.packWarningTotal) || 0) > 0
  );
  let dataNote = dataDir.exists
    ? "体积/文件数 + JSON 可解析性（含 zstd 压缩缓存解压校验）+ 0 字节/超大文件；只读元数据，不读正文"
    : "目录不存在";
  if (dataWarn) {
    const parts = [];
    if ((Number(dataDir.corruptTotal) || 0) > 0) parts.push("损坏 " + dataDir.corruptTotal + " 个（存在但读不出）");
    if ((Number(dataDir.unreadableTotal) || 0) > 0) parts.push("读不出 " + dataDir.unreadableTotal + " 个（权限/占用）");
    if ((Number(dataDir.emptyTotal) || 0) > 0) parts.push("0 字节 " + dataDir.emptyTotal + " 个（写入被打断）");
    if ((Number(dataDir.packWarningTotal) || 0) > 0) parts.push("题材包被拒正则 " + dataDir.packWarningTotal + " 条（已自动剔除）");
    dataNote += "；⚠ " + parts.join("、");
  }
  const dataItem = {
    item: "插件数据目录体检",
    state: dataDir.exists ? (dataWarn ? "warn" : "checked") : "skipped",
    note: dataNote
  };

  // ---- ④ 语义引擎（#26：模型缺失 / 初始化失败必须 warn） ----
  const semanticOff = switches?.features?.effective?.semanticEmbedding === false;
  const engineWarn = engine.modelPresent === false
    || (typeof engine.errorCode === "string" && engine.errorCode !== "");
  let engineNote = "只做状态探测（模型文件是否在位、进程中是否已加载、上次错误归类）——不触发模型加载，所以“未加载”不等于坏";
  if (semanticOff) engineNote += "；本地语义总开关已关（features.semanticEmbedding=false，子功能全部不生效）";
  if (engine.modelPresent === false) {
    engineNote += "；⚠ 模型文件不在位（" + (engine.modelDir ?? "lib/models") + "）：语义检索/语义风格/同书语义气质云会静默回退纯规则";
  } else if (typeof engine.errorCode === "string" && engine.errorCode !== "") {
    engineNote += "；⚠ 上次初始化失败：" + engine.errorCode + "（" + (engine.errorLabel || engine.errorCode) + "），已回退纯规则";
  } else if (engine.modelPresent === null || engine.modelPresent === void 0) {
    engineNote += "；模型状态未取到（探测失败，不代表模型缺失）";
  }
  const engineItem = { item: "语义引擎（本地 embedding）", state: engineWarn ? "warn" : "checked", note: engineNote };

  // ---- ⑤ 开关与状态快照（#26：state.json 存在却读不动必须 warn；不存在是常态） ----
  const stateExists = switches?.stateFile?.exists === true;
  const stateReadable = switches?.stateFile?.readable !== false;
  const switchWarn = stateExists && !stateReadable;
  const switchNote = !stateExists
    ? "无 state.json，全部走默认值（首次使用属正常，不是异常）"
    : stateReadable
      ? "已读 state.json：被关的工具/功能、总开关、风格容差"
      : "⚠ state.json 存在但读不动（损坏/不可读），所有开关已回退默认值——报告里的「关闭项」不可信，先修复该文件";
  const switchItem = { item: "开关与状态快照", state: switchWarn ? "warn" : "checked", note: switchNote };

  return [
    rootItem,
    libraryItem,
    dataItem,
    engineItem,
    switchItem,
    // v7.3.4 修（#15）：这句此前**无条件**写「读数上限 2000 条」，而 `action === "events"` 时实际只读
    // 200 条（见下方 readLogEvents 的 limit）—— 文案与实现相反，用户会以为**明细**也覆盖了 2000 条。
    // 现在按 action 如实给：聚合/报告口径 2000，明细口径 200。
    { item: "近 " + days + " 天事件聚合", state: "checked", note: action === "events"
      ? "按工具/类型/code 聚合，自由文本已在分享层剔除；本次是「明细」视图，读数上限 200 条（事件更多时明细只覆盖最近 200 条）"
      : "按工具/类型/code 聚合，自由文本已在分享层剔除；读数上限 2000 条（事件更多时计数只覆盖最近 2000 条）" },
    { item: "事件原文", state: action === "events" ? "checked" : "off", note: "action=events 才返回明细（仍为分享层，无自由文本）" },
    { item: "章节内容 / 正文", state: "off", note: "本工具不读正文、也不把正文写进任何离开本机的内容；但别读成「本机日志里绝不含正文」——本机日志的自由文本至多保留一句（≤160 字），见 lib/log.js 文件头" },
    { item: "并发与性能画像", state: "off", note: "本工具不做压测；只给已记录到的耗时合计（byTool[].msTotal / msAvg）" }
  ];
}

/**
 * 生成诊断数据（结构化）。`forShare` 语义见 log.js：本函数的输出**总是**基于分享层事件，
 * 因此可以被安全地转述、贴进 issue。
 *
 * @param {object} config 插件配置（用于 root 解析）
 * @param {{book?:string, days?:number, action?:string}} args 工具参数
 * @param {object} exec
 */
export async function buildDiagnosis(config, args = {}, exec = null) {
  const days = Number.isFinite(args.days) && args.days > 0 ? Math.min(90, Math.trunc(args.days)) : 7;
  const book = typeof args.book === "string" && args.book.trim() !== "" ? args.book.trim() : "";
  const action = typeof args.action === "string" && args.action !== "" ? args.action : "report";

  // v6.6.0 修正（**我自己写出的口径分叉，被用户的面板截图抓出**）：
  //
  // 原来这里直接调 `resolveRoot(config, args, exec)`。它按 `args.root → config.root → sessionCwd(exec)` 解析，
  // 而**从不读 `lastRoot`** ✗。诊断路由调用时 `exec = null` → `sessionCwd(null)` 给出**进程的 cwd**，
  // 于是桌面端（cwd = `…\.dsh\profiles\desktop`）的报告会说「书库根可能不对」✗，
  // 而**面板与工具实际用的是 `lastRoot`（= F:\doment，完全正常）** ✗✗
  // —— 同一个插件里两个裁决点，报告与用户看到的东西对不上。这正是本仓库一路在别处严防的口径分叉。
  //
  // 现在与**面板共用同一个裁决点** `resolveUiRootInfo`（它按 `config.root → lastRoot → cwd` 解析，
  // 并会对"不像书库根的根"给出 warning）。显式传入的 `root` 仍然最优先（那是调用方明确要求的）。
  let root;
  let rootSource;
  const explicitRoot = typeof args.root === "string" && args.root.trim() !== "" ? args.root.trim() : "";
  const configuredRoot = typeof config?.root === "string" && config.root.trim() !== "" ? config.root.trim() : "";
  if (explicitRoot !== "") {
    root = explicitRoot;
    rootSource = "调用参数 root";
  } else if (configuredRoot !== "") {
    root = configuredRoot;
    rootSource = "插件配置 config.root";
  } else {
    let info = { root: "", source: "" };
    try { info = resolveUiRootInfo(config, readSentenceStateSync()) ?? info; } catch { /* 状态读不到就走下面的兜底 */ }
    if (typeof info.root === "string" && info.root !== "") {
      root = info.root;
      rootSource = info.source === "lastRoot" ? "lastRoot（宿主记住的书库根）"
        : info.source === "cwd" ? "cwd（会话工作目录兜底）"
        : String(info.source || "未知");
    } else {
      root = resolveRoot(config, args, exec);
      rootSource = "cwd（当前工作目录兜底）";
    }
  }
  const rootLooksOk = looksLikeRoot(root);

  const dataDir = inspectDataDir(root);
  let sqliteCache = null;
  try {
    if (typeof root === "string" && root.trim() !== "") {
      sqliteCache = inspectLibraryDb(root);
    }
  } catch {
    sqliteCache = null;
  }
  const switches = inspectSwitches(config);
  const stats = logStats();
  // v7.0.0 修正（审查缺陷 #56）：按书诊断时**不能**把 book 交给 readLogEvents——
  // 它用 `ev.book !== opts.book` 过滤，会把**不带 book 的系统级事件**（engine 类）整条丢掉，
  // 于是"按书看"永远发现不了模型/WASM 故障。这里先读（时间窗口内）全量，再在本地筛：
  //   · 带 book 的事件：只留本书的；
  //   · 不带 book 的事件：系统级（engine/cache/root_resolve… 以及不带书名的工具调用），保留。
  // 取舍：旧版是"先按书筛、再截 2000 条"，新版是"先截 2000 条、再筛"——窗口内事件超 2000 条时，
  // 本书事件可能被更早的系统级事件挤出；7 天窗口内达到这个量级属于日志本身过密，报告里的
  // 读数上限说明（checklist）已覆盖这一口径。
  const allEvents = await readLogEvents({ days, limit: action === "events" ? 200 : 2000, forShare: true });
  const events = book ? allEvents.filter((ev) => !ev.book || ev.book === book) : allEvents;
  const agg = aggregate(events, book);
  const engine = inspectEngine(events);
  // 章节体检**总是**做（报告里固定有这一节）：它只 readdir + 读文件取 .length，
  // 且有 SCAN_MAX_* 读取预算兜底，不会为一次诊断把整库读一遍。
  const library = await inspectLibrary(root, exec);
  const lastRoot = switches.lastRoot;
  const rootOut = {
    path: root, source: rootSource, looksLikeLibraryRoot: rootLooksOk,
    // v6.6.0：lastRoot 是"上一次写操作记住的根"，它失效时面板会静默跳过它——必须点名
    lastRoot, lastRootLooksLikeLibraryRoot: lastRoot === "" ? null : looksLikeRoot(lastRoot),
    // 以下都是**书库内容体检**的统计值（书数/章数/字数/命名异常/过短章）——不含任何正文
    booksPath: library.path,
    listFailed: library.listFailed === true,
    bookCount: library.bookCount, chapterCount: library.chapterCount, chars: library.chars,
    books: library.books.slice(0, MAX_BOOKS_LISTED), booksListed: Math.min(library.books.length, MAX_BOOKS_LISTED),
    emptyBookCount: library.emptyBookCount, unreadableBookCount: library.unreadableBookCount,
    badNameTotal: library.badNameTotal, shortTotal: library.shortTotal, unreadableTotal: library.unreadableTotal,
    badNames: library.badNames, shortChapters: library.shortChapters, unreadableFiles: library.unreadableFiles,
    scanPartial: library.partial, scannedFiles: library.scannedFiles
  };
  const issues = deriveIssues({ root: rootOut, rootLooksOk, dataDir, calls: agg.calls, stats, book, aggregate: agg, switches, engine, library });

  // v7.0.0 修正（审查缺陷 #26）：清单状态不再硬编码 —— 统一由 buildChecklist 按真实体检结果裁决。
  const checklist = buildChecklist({ action, days, rootLooksOk, dataDir, engine, switches, library });

  const result = {
    action,
    days,
    root: rootOut,
    dataDir: {
      path: dataDir.path, exists: dataDir.exists, bytes: dataDir.bytes, files: dataDir.files, subdirs: dataDir.subdirs.slice(0, 12),
      // v6.6.0：损坏检测。判定口径与 core.js 的 corrupt/corruptFiles 对齐：**文件存在但解析不了 = 损坏**；
      // 文件不存在是另一回事（missingSubdirs）。只读元数据，绝不读章节正文（这里也读不到）。
      expectedSubdirs: dataDir.expectedSubdirs, presentSubdirs: dataDir.presentSubdirs, missingSubdirs: dataDir.missingSubdirs,
      checkedJson: dataDir.checkedJson, nonJsonFiles: dataDir.nonJsonFiles,
      compressedJson: dataDir.compressedJson, compressedSkipped: dataDir.compressedSkipped,
      unreadableTotal: dataDir.unreadableTotal, unreadableFiles: dataDir.unreadableFiles,
      corruptTotal: dataDir.corruptTotal, emptyTotal: dataDir.emptyTotal, oversizedTotal: dataDir.oversizedTotal,
      corruptFiles: dataDir.corruptFiles, emptyFiles: dataDir.emptyFiles, oversizedFiles: dataDir.oversizedFiles,
      packWarningTotal: dataDir.packWarningTotal, packWarnings: dataDir.packWarnings,
      ...(sqliteCache ? { sqliteCache } : {})
    },
    // `selfCallExcluded` 是一个**契约声明**，不是修饰：本函数的日志读数（events/calls/byTool/logStats）
    // 都是在**本次诊断调用自身那条审计记录落盘之前**取的——审计包装要等 execute 返回后才写。
    // 所以"与磁盘现算比对"的一方必须同样在调用**之前**读盘，或把 novel_system(action=\"diagnose\") 那条减掉；
    // 否则会差出恰好一条事件的字节数/计数（实测差 196 字节），看起来像 bug 其实是口径。
    log: { dir: stats.dir, bytes: stats.bytes, files: stats.files.length, kinds: LOG_KINDS.length, exists: stats.exists, selfCallExcluded: true },
    calls: agg.calls,
    byTool: agg.byTool,
    byKind: agg.byKind,
    topCodes: agg.topCodes,
    problems: agg.problems,
    issues,
    checklist,
    // v6.6.0：tools 从"两个计数"扩成"能力 + 开关快照"（schema 里 tools 是 additionalProperties:true，
    // 所以这些字段都在已声明的对象里，没有新增顶层键）
    tools: {
      registered: switches.tools.registered,
      enabled: switches.tools.enabled,
      disabled: switches.tools.disabled, disabledCount: switches.tools.disabled.length,
      features: switches.features.effective,
      disabledFeatures: switches.features.disabled,
      // v7.0.0（#57）：按设计默认关闭、当前也确实没开的功能（rawWriting）。
      // 它们是"可选未开启"，不是异常——报告单独展示，不进 issues。
      optionalOffFeatures: switches.features.optionalOff,
      master: switches.master, prompt: switches.prompt, styleTolerance: switches.styleTolerance,
      stateFile: switches.stateFile,
      engine
    }
  };
  if (book) result.book = book;
  if (action === "events") result.events = events.slice(0, 200);
  return result;
}

/**
 * 把诊断数据渲染成中文报告（`novel_system(action=\"diagnose\")` 的 render 与面板都用它）。
 *
 * 两条渲染约定：
 *   ① **首行格式不变**（`【诊断报告】生成于 <ISO>`）——面板与文档都引用它；
 *   ② 小节号由 `section()` **动态分配**，所以"有没有 events 明细"不会让后面的小节号错位。
 * 报告里只出现元数据：书名/文件名（章名）/状态/计数/字节数/路径/code/固定标签——绝无正文。
 */
export function formatDiagnosis(value) {
  const lines = [];
  const CN = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"];
  let sec = 0;
  const section = (title) => { lines.push(""); lines.push(CN[sec++] + "、" + title); };
  const pad = (s, n) => String(s ?? "").padEnd(n);
  const kb = (n) => Math.round((n ?? 0) / 1024);

  lines.push("【诊断报告】生成于 " + new Date().toISOString());

  // ---- 一、书库根 ----
  section("书库根");
  lines.push("  " + (value.root?.path ?? "(未知)") + "　来源：" + (value.root?.source ?? "?"));
  lines.push("  " + (value.root?.looksLikeLibraryRoot ? "✓ 结构正常（根下有 novels/ 或 .novel-writer/）" : "✗ 结构不对：根下既没有 novels/ 也没有 .novel-writer/"));
  if (value.root?.lastRoot) {
    lines.push("  lastRoot（上次写操作记住的根）：" + value.root.lastRoot +
      (value.root.lastRootLooksLikeLibraryRoot === false ? "　✗ 已失效（既无 novels/ 也无 .novel-writer/，面板会跳过它）" : "　✓ 可用"));
  }

  // ---- 二、书库内容体检（v6.6.0 新增；只统计，不读正文内容） ----
  section("书库内容体检（只统计，不读正文）");
  const lib = value.root ?? {};
  if (lib.listFailed === true) {
    lines.push("  ✗ 作品清单读取失败" + (lib.booksPath ? "（" + lib.booksPath + "）" : "") + " —— 无法列出 novels/ 目录（权限/占用/非目录），作品列表按空处理。");
  } else if ((lib.bookCount ?? 0) === 0) {
    lines.push("  novels/ 下没有作品目录" + (lib.booksPath ? "（" + lib.booksPath + "）" : "") + " —— 面板会显示一本书都没有。");
  } else {
    lines.push("  作品 " + lib.bookCount + " 部　章节 " + (lib.chapterCount ?? 0) + " 个　合计 " + (lib.chars ?? 0) + " 字" +
      (lib.scanPartial ? "（读取预算用尽，字数按已读的 " + (lib.scannedFiles ?? 0) + " 章计）" : ""));
    for (const b of lib.books ?? []) {
      lines.push("    " + pad(b.name, 18) + String(b.chapters).padStart(4) + " 章　" + String(b.chars).padStart(8) + " 字" +
        (b.badNames ? "　命名异常 " + b.badNames : "") + (b.shortChapters ? "　过短 " + b.shortChapters : "") + (b.unreadable ? "　读不出 " + b.unreadable : ""));
    }
    if ((lib.booksListed ?? 0) < (lib.bookCount ?? 0)) lines.push("    （仅列出字数最多的 " + lib.booksListed + " 部）");
  }
  if ((lib.badNameTotal ?? 0) > 0) {
    lines.push("  △ 解析不出章号的章节 " + lib.badNameTotal + " 个（章序排在书末、无法用章号定位）：");
    for (const b of lib.badNames ?? []) lines.push("      " + b.book + "/" + b.file);
    if (lib.badNameTotal > (lib.badNames?.length ?? 0)) lines.push("      …（仅列前 " + (lib.badNames?.length ?? 0) + " 个）");
  }
  if ((lib.shortTotal ?? 0) > 0) {
    lines.push("  · 过短章节（< " + SHORT_CHAPTER_CHARS + " 字，会拉偏六维基线）" + lib.shortTotal + " 个：");
    for (const b of lib.shortChapters ?? []) lines.push("      " + b.book + "/" + b.file + "（" + b.chars + " 字）");
    if (lib.shortTotal > (lib.shortChapters?.length ?? 0)) lines.push("      …（仅列前 " + (lib.shortChapters?.length ?? 0) + " 个）");
  }
  if ((lib.unreadableTotal ?? 0) > 0 || (lib.unreadableBookCount ?? 0) > 0) {
    lines.push("  △ 读不出来的章节 " + (lib.unreadableTotal ?? 0) + " 个、书目录 " + (lib.unreadableBookCount ?? 0) + " 个（会被各工具静默跳过）：");
    for (const b of lib.unreadableFiles ?? []) lines.push("      " + b.book + "/" + b.file);
  }
  if ((lib.emptyBookCount ?? 0) > 0) lines.push("  · 空书目录（无章节文件）" + lib.emptyBookCount + " 个");

  // ---- 三、插件数据目录（含损坏检测） ----
  section("插件数据目录");
  const dd = value.dataDir ?? {};
  if (dd.exists) {
    lines.push("  " + (dd.path ?? "") + "　合计 " + kb(dd.bytes) + " KB / " + (dd.files ?? 0) + " 个文件");
    for (const s of dd.subdirs ?? []) lines.push("    " + pad(s.name, 16) + kb(s.bytes) + " KB / " + s.files + " 个文件");
    if ((dd.missingSubdirs ?? []).length > 0) lines.push("    （尚未创建的子目录：" + dd.missingSubdirs.join("、") + "——用到时才建，属正常）");
    lines.push("  JSON 可解析性检查：已解析 " + (dd.checkedJson ?? 0) + " 个文本 JSON" +
      ((dd.compressedJson ?? 0) > 0 ? "；zstd 压缩缓存 " + dd.compressedJson + " 个" + ((dd.compressedSkipped ?? 0) > 0 ? "（其中 " + dd.compressedSkipped + " 个未解压校验：旧 Node 无 zstd 接口或压缩体 > 2 MB）" : "（已解压校验）") : "") +
      ((dd.nonJsonFiles ?? 0) > 0 ? "；非 .json 文件 " + dd.nonJsonFiles + " 个未解析" : "") +
      ((dd.oversizedTotal ?? 0) > 0 ? "；超大文件 " + dd.oversizedTotal + " 个只记体积、未整读" : ""));
    if ((dd.corruptTotal ?? 0) > 0) {
      lines.push("  ⚠ 损坏 " + dd.corruptTotal + " 个（文件存在但读不出内容：调用方会当成空表，词表类写操作会被拒绝）：");
      for (const f of dd.corruptFiles ?? []) lines.push("      " + f.rel + "（" + kb(f.bytes) + " KB）　原因：" + f.error);
      if (dd.corruptTotal > (dd.corruptFiles?.length ?? 0)) lines.push("      …（仅列前 " + (dd.corruptFiles?.length ?? 0) + " 个）");
    } else {
      lines.push("  ✓ 未发现损坏的缓存/数据文件");
    }
    if ((dd.unreadableTotal ?? 0) > 0) {
      lines.push("  ⚠ 读不出来的文件 " + dd.unreadableTotal + " 个（权限/占用）：" + (dd.unreadableFiles ?? []).map((f) => f.rel).join("、"));
    }
    if ((dd.emptyTotal ?? 0) > 0) {
      lines.push("  ⚠ 0 字节文件 " + dd.emptyTotal + " 个（写入中途被打断，读到会当成空表）：");
      for (const f of dd.emptyFiles ?? []) lines.push("      " + f.rel);
    }
    if ((dd.oversizedTotal ?? 0) > 0) {
      lines.push("  · 超大文件（≥ 8 MB）" + dd.oversizedTotal + " 个：" + (dd.oversizedFiles ?? []).map((f) => f.rel + "（" + kb(f.bytes) + " KB）").join("、"));
    }
    if ((dd.packWarningTotal ?? 0) > 0) {
      lines.push("  ⚠ 题材包被拒仪式正则 " + dd.packWarningTotal + " 个（加载时已自动剔除）：" + (dd.packWarnings ?? []).map((w) => w.rel + "（" + w.rejectedCount + "条:" + (w.codes ?? []).join("/") + "）").join("、"));
    }
    if (dd.sqliteCache?.exists) {
      const sc = dd.sqliteCache;
      const cnt = sc.counts ?? {};
      if (sc.schemaVersion !== null && sc.schemaVersion !== void 0) {
        lines.push("  SQLite 缓存：cache.sqlite（" + kb(sc.sizeBytes) + " KB，schema v" + sc.schemaVersion +
          "，journal=" + (sc.journalMode ?? "?") + "，逐章 " + (cnt.chapterMetrics ?? 0) +
          " / 分析 " + (cnt.analysisCache ?? 0) + " / 嵌入书 " + (cnt.embeddingBooks ?? 0) +
          " / 嵌入块 " + (cnt.embeddingChunks ?? 0) + " / 审计向量 " + (cnt.auditVectors ?? 0) + "）");
      } else {
        lines.push("  SQLite 缓存：cache.sqlite（" + kb(sc.sizeBytes) + " KB，schema 不可读或损坏，下次写入时将自动重建）");
      }
    }
  } else {
    lines.push("  （不存在）" + (dd.path ?? ""));
  }

  // ---- 四、语义引擎（v6.6.0 新增） ----
  section("语义引擎（本地 embedding，惰性加载）");
  const eng = value.tools?.engine ?? {};
  const semanticOn = value.tools?.features?.semanticEmbedding !== false;
  lines.push("  开关：本地语义总开关 " + (semanticOn ? "开" : "关（features.semanticEmbedding=false：语义检索/语义风格/同书语义气质云全部不生效）"));
  lines.push("  模型：" + (eng.model ? eng.model + "　" : "") +
    (eng.modelPresent === false ? "✗ 文件不在位（" + (eng.modelDir ?? "lib/models") + "）" : eng.modelPresent === true ? "✓ 文件在位" : "？ 状态未取到"));
  lines.push("  运行时：" + (eng.loaded ? "✓ 本进程已加载" : "· 本进程尚未加载（首次真正用到时才惰性加载，不代表坏）"));
  if (eng.errorCode) lines.push("  ✗ 上次初始化失败：" + eng.errorCode + "（" + eng.errorLabel + "）——已回退纯规则，期间无报错");
  if (eng.lastCacheErrorCode) lines.push("  · 索引缓存上次读写失败：" + eng.lastCacheErrorCode + "（" + eng.lastCacheErrorLabel + "）——缓存写不进去只会让每次调用都重建索引");
  lines.push("  日志里的 engine 类事件：" + (eng.events?.count ?? 0) + " 条" +
    ((eng.events?.codes ?? []).length > 0 ? "（" + eng.events.codes.map((c) => c.code + "×" + c.count).join("　") + "）" : "") +
    // v7.0.0（#56）：engine 事件不带书名（系统级），按书诊断时也照样统计——这里把口径写明。
    ((eng.events?.system ?? 0) > 0 ? "　系统级 " + eng.events.system + " 条（不带书名，按书诊断时也统计）" : ""));

  // ---- 五、开关与状态（v6.6.0 新增） ----
  section("开关与状态");
  const sw = value.tools ?? {};
  lines.push("  状态文件：" + (sw.stateFile?.path ?? "?") + (sw.stateFile?.exists ? (sw.stateFile?.readable === false ? "　⚠ 存在但读不动（开关已回退默认值）" : "　✓ 存在") : "　（不存在：全部走默认值）"));
  const lg = value.log ?? {};
  lines.push("  事件日志：" + (lg.exists ? (lg.dir ?? "?") + "　" + (lg.files ?? 0) + " 个文件 / " + kb(lg.bytes) + " KB" : "尚未产生（" + (lg.dir ?? "?") + "）") +
    "（读数不含本次诊断调用自身那条审计记录）");
  lines.push("  工具：" + (sw.registered ?? 0) + " 个注册 / " + (sw.enabled ?? 0) + " 个启用" +
    ((sw.disabledCount ?? 0) > 0 ? "　⚠ 已关闭 " + sw.disabledCount + " 个：" + (sw.disabled ?? []).join("、") : ""));
  const offFeatures = sw.disabledFeatures ?? [];
  lines.push("  功能开关：" + (offFeatures.length > 0 ? "⚠ 已关闭 " + offFeatures.length + " 个：" + offFeatures.join("、") : "默认开启项全部开启"));
  // v7.0.0（#57）：默认关闭的功能不是异常——单独一行「可选未开启」，不给"去打开"的建议。
  const optionalOff = sw.optionalOffFeatures ?? [];
  if (optionalOff.length > 0) lines.push("  可选未开启：" + optionalOff.join("、") + "（按设计默认关闭，不算异常；需要时再开）");
  lines.push("  总开关：句式分析 " + (sw.master?.enabled === false ? "关" : "开") + "　自动分析 " + (sw.master?.autoAnalyze === false ? "关" : "开") +
    "　兜底提示 " + (sw.prompt?.fallbackPromptHint ? "开" : "关（主 section 0 token）") +
    "（来源：" + (sw.master?.source ?? "?") + "）");
  const tolKeys = Object.keys(sw.styleTolerance ?? {});
  lines.push("  风格容差：" + (tolKeys.length > 0 ? tolKeys.join("、") + "（共 " + tolKeys.length + " 项自定义）" : "未自定义（用推荐值）"));

  // ---- 六、近期调用 ----
  section("近 " + (value.days ?? 7) + " 天调用");
  const c = value.calls ?? {};
  lines.push("  共 " + (c.total ?? 0) + " 次：正常 " + (c.ok ?? 0) + " / 降级 " + (c.degraded ?? 0) + " / 失败 " + (c.failed ?? 0));
  if ((value.byTool ?? []).length > 0) {
    lines.push("  按工具：");
    for (const r of value.byTool) {
      lines.push("    " + pad(r.tool, 26) + r.total + " 次" + (r.degraded ? "，降级 " + r.degraded : "") + (r.failed ? "，失败 " + r.failed : "") +
        (r.msTotal ? "，合计 " + Math.round(r.msTotal) + " ms" + (r.msAvg ? "（均 " + r.msAvg + " ms）" : "") : ""));
    }
  }
  if ((value.byKind ?? []).length > 0) {
    lines.push("  按类型：" + value.byKind.map((k) => k.kind + "×" + k.count + ((k.codes ?? []).length > 0 ? "(" + k.codes.map((x) => x.code + "×" + x.count).join(",") + ")" : "")).join("　"));
  }
  if ((value.topCodes ?? []).length > 0) lines.push("  高频失败类型：" + value.topCodes.map((k) => (k.code || "(无 code)") + "×" + k.count).join("　"));
  if ((value.problems ?? []).length > 0) {
    lines.push("  反复出问题的组合（工具 × 书名）：");
    for (const p of value.problems) {
      lines.push("    " + pad(p.tool, 26) + (p.book ? "《" + p.book + "》" : (p.system ? "（系统级）" : "(未指定书)")) +
        "　失败 " + p.failed + " / 降级 " + p.degraded +
        (p.chapters && p.chapters.length > 0 ? "　涉及：" + p.chapters.join("、") : ""));
    }
  }

  // ---- 七、问题与建议 ----
  section("问题与建议");
  for (const it of value.issues ?? []) {
    const tag = it.level === "error" ? "⚠ 阻断" : it.level === "warn" ? "△ 注意" : "· 提示";
    lines.push("  " + tag + "｜" + it.title);
    if (it.detail) lines.push("      " + it.detail);
    if (it.suggestion) lines.push("      → " + it.suggestion);
  }

  // ---- 八、事件明细（仅 action=events） ----
  if ((value.events ?? []).length > 0) {
    section("事件明细（分享层：自由文本已剔除）");
    for (const ev of value.events.slice(0, 40)) {
      lines.push("  " + String(ev.ts).slice(11, 19) + "  " + pad(ev.kind, 12) + pad(ev.tool ?? "-", 24) + (ev.status ?? "") + (ev.code ? " " + ev.code : "") + (Number.isFinite(ev.ms) ? " " + ev.ms + "ms" : "") + (ev.book ? "" : "　（系统级）"));
    }
  }

  // ---- 末节：本次覆盖与未覆盖 ----
  section("本次覆盖与未覆盖");
  for (const it of value.checklist ?? []) {
    const mark = it.state === "checked" ? "[已查]" : it.state === "warn" ? "[异常]" : it.state === "off" ? "[未查]" : "[跳过]";
    lines.push("  " + mark + " " + it.item + (it.note ? "：" + it.note : ""));
  }
  lines.push("");
  lines.push("说明：本报告只含元数据（工具名/书名/章号/状态/耗时/计数），不含任何正文——报告走「分享层」，自由文本已整体剔除，可安全贴出。");
  lines.push("注意：本机日志文件（logs/events.jsonl）是另一层：它的自由文本字段（错误消息等）经收敛后至多保留一句（≤160 字），因此本机日志里可能出现被错误消息回显的输入片段；该文件不出本机。报 bug 请用本报告或面板的「复制诊断包」，不要直接附上它。");
  return lines.join("\n");
}

