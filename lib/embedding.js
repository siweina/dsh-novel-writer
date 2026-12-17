/**
 * v2.0.0 本地语义嵌入引擎（embedding.js）——WASM 直连版（终极安全方案）
 * - 使用 onnxruntime-web（WASM 后端）在宿主进程内推理：内存安全，不可能 segfault/杀进程；
 * - 无子进程、无原生 .node 绑定（避免宿主 ABI 冲突）；
 * - 懒加载 + 自动降级：模型加载失败自动回退纯规则。
 */
import path from "node:path";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
// v6.6.0：事件日志（log.js 无依赖、不 import 本文件，故不会形成循环导入）
import { logEvent } from "./log.js";
import { libraryDbPath, readEmbeddingIndex, writeEmbeddingIndex } from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
// v2.6.0 审查修复：zstd 条件获取，不可用时索引缓存回退纯 JSON（插件照常加载，不崩）
// v3.9.1 注释修正：Node 实际在 v23.8.0 才引入 zlib 的 zstd（并非 22.3）；22.3–23.7 及更旧版本自动回退纯 JSON 是安全设计
let zstdCompressSync = null;
let zstdDecompressSync = null;
try {
  const zlib = require("node:zlib");
  if (typeof zlib.zstdCompressSync === "function") {
    zstdCompressSync = zlib.zstdCompressSync;
    zstdDecompressSync = zlib.zstdDecompressSync;
  }
} catch { /* 旧 Node：回退纯 JSON 缓存 */ }
const MODEL_DIR = path.join(__dirname, "models");
const MODEL_NAME = "bge-small-zh-v1.5"; // v3.5.0 #55：索引缓存模型标识（换模型旧缓存作废）
const EMBED_DIM = 512; // v9.0.0：保留模型完整 512 维；旧 128 维缓存由 dim 校验自动失效
// v6.2.1（清单 #41）：BERT 输入的 [SEP]=102（tokenizer.json 的固定词表编号，见 lib/models/tokenizer.json.gz
// 实测 "他推开门。" → [101,800,2972,2458,7305,511,102]）。切 token 时必须给 [SEP] 留位。
const SEP_TOKEN_ID = 102;
const EMBEDDING_CACHE_ROOT = ".novel-writer";

let enginePromise = null;
let engine = { available: false, error: null, tokenizer: null, session: null, ort: null, failedAt: null };
// v4.0.0：缓存链路最近一次失败原因（status() 输出，用于诊断"每次都提示重建 / 索引写不进盘"）
let lastCacheError = null;
// v4.0.0：失败冷却时长（原为 isAvailable 内联字面量 30*1000，现下沉到 initEngine 供所有入口共享）
const ENGINE_RETRY_COOLDOWN_MS = 30 * 1000;
// v8.2.0（#3）：单线程 WASM InferenceSession 的串行推理队列——防止并发 session.run 交错 stackSave/stackRestore
let inferChain = Promise.resolve();
function serializeInfer(fn) {
  const next = inferChain.then(() => fn());
  inferChain = next.catch(() => {});
  return next;
}

/** 模型文件是否随包存在（纯文件探测）。 */
function modelPresent() {
  // v2.0.0 瘦身版：quantized 优先（fp32 已移除）
  // v4.0.0 修正：initEngine 硬依赖 tokenizer_config.json（读取处无 try 包裹），旧版不探测它——
  // 缺该文件时 status().modelPresent 仍为 true、isAvailable 走完整加载才失败，用户按报错提示查模型文件查不出真因
  return (
    (fs.existsSync(path.join(MODEL_DIR, "onnx", "model_quantized.onnx")) || fs.existsSync(path.join(MODEL_DIR, "onnx", "model.onnx"))) &&
    (fs.existsSync(path.join(MODEL_DIR, "tokenizer.json")) || fs.existsSync(path.join(MODEL_DIR, "tokenizer.json.gz"))) &&
    fs.existsSync(path.join(MODEL_DIR, "tokenizer_config.json"))
  );
}

/** 懒加载模型（单例，WASM 推理）。 */
function initEngine() {
  // v4.0.0 修正：冷却判断下沉到 initEngine——embed/embedMany/search 都只走这里，
  // 旧版唯一解锁点在 isAvailable()，直接调 embed 的入口首次失败后永不恢复
  if (enginePromise && engine.failedAt && Date.now() - engine.failedAt > ENGINE_RETRY_COOLDOWN_MS) {
    enginePromise = null;
    engine.failedAt = null;
  }
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    try {
      const [tokMod, ort] = await Promise.all([
        import("@huggingface/tokenizers"),
        import("onnxruntime-web")
      ]);
      // v2.0.0 修复：wasm 目录用 require.resolve 动态定位（npm 安装时 onnxruntime-web 可能被 hoist 到顶层 node_modules）
      const ortMain = require.resolve("onnxruntime-web", { paths: [__dirname] });
      const dist = path.dirname(ortMain);
      // v4.0.0 修正：旧版把它同时存进 engine.wasmPaths（全项目只写不读），去掉该字段，直接用局部值
      ort.env.wasm.wasmPaths = pathToFileURL(dist + path.sep).href;
      ort.env.wasm.numThreads = 1;
      // v2.0.0 瘦身版：官方轻量 @huggingface/tokenizers（WASM，294KB，零依赖）替代 transformers.js
      // v4.0.1：tokenizer.json 以 gzip 随包分发（原文件 439KB 超出商店单文件上限），加载时解压
      const tjPath = path.join(MODEL_DIR, "tokenizer.json");
      const tj = JSON.parse(fs.existsSync(tjPath) ? fs.readFileSync(tjPath, "utf8") : gunzipSync(fs.readFileSync(tjPath + ".gz")).toString("utf8"));
      const tc = JSON.parse(fs.readFileSync(path.join(MODEL_DIR, "tokenizer_config.json"), "utf8"));
      const tokenizer = new tokMod.Tokenizer(tj, tc);
      const modelFile = fs.existsSync(path.join(MODEL_DIR, "onnx", "model_quantized.onnx")) ? "model_quantized.onnx" : "model.onnx";
      const session = await ort.InferenceSession.create(path.join(MODEL_DIR, "onnx", modelFile), { executionProviders: ["wasm"] });
      engine.tokenizer = tokenizer;
      engine.session = session;
      engine.ort = ort;
      engine.available = true;
      engine.error = null;
      engine.failedAt = null;
    } catch (e) {
      engine.available = false;
      engine.error = String(e).slice(0, 300);
      // v6.6.0：引擎加载失败是"语义功能整体不可用"的根因（模型缺失/WASM 初始化失败/内存不足）。
      // status().error 只在面板里一闪而过，跨会话无从查证——这里留一条可累计的证据。
      logEvent("engine", { level: "warn", detail: "语义引擎初始化失败（本进程内语义功能不可用）：" + (e?.message ?? e) });
      // v3.9.1：失败粘性修复——记录失败时刻，isAvailable() 冷却 30s 后自动重试
      engine.failedAt = Date.now();
    }
    return engine;
  })();
  return enginePromise;
}

/** 状态探测（不触发加载）。 */
function status() {
  // v4.0.0：附带 lastCacheError（索引读写最近一次失败原因，无失败为 null）；既有字段不变
  return { modelPresent: modelPresent(), loaded: engine.available, error: engine.error, lastCacheError };
}

/** 可用性（懒加载后返回；失败不抛）。失败不是永久态：冷却 30s 后允许一次重载尝试。 */
async function isAvailable() {
  if (!modelPresent()) return false;
  // v4.0.0 修正：冷却/重试逻辑已下沉到 initEngine（所有入口共享），此处只保留 modelPresent 门控
  await initEngine();
  return engine.available;
}

/** 嵌入单段文本 → 512 维归一化向量。 */
async function embed(text) {
  const s = await initEngine();
  if (!s.available) return null;
  // v2.5.0 修复轮 6：空/纯空白输入防护（空输入会产生无意义向量）
  const raw = String(text ?? "");
  if (raw.trim() === "") return null;
  const enc = s.tokenizer.encode(raw.slice(0, 4000));
  // v2.5.0 修复轮 6：token 级截断（bge 上限 512 token）——字符截断下 4000 个中文字符≈2000+ token
  // 远超模型上限会导致 OrtRun() 报错（超长 query 首次必现"语义引擎不可用"）
  // v6.2.1 修正（清单 #41）：旧版 slice(0, 512) 对长文本保留 [CLS] 却把末尾的 [SEP] 切掉
  // （实测 4000 字输入 ids 长 4002，切片后末 token=7433 而非 102），送进 ONNX 的是无终止符序列，
  // CLS 池化向量质量受损；可达路径 core.js 的 slice(-600)/slice(0,800) 直调 embed。
  // 现只取前 511 个 token 并把末尾补回 [SEP]（mask 同步置 1），序列长度仍 ≤512。
  const rawIds = Array.from(enc.ids);
  const rawMask = Array.from(enc.attention_mask);
  let ids, mask;
  if (rawIds.length > 512) {
    ids = rawIds.slice(0, 511);
    mask = rawMask.slice(0, 511);
    if (ids[ids.length - 1] !== SEP_TOKEN_ID) { ids.push(SEP_TOKEN_ID); mask.push(1); }
  } else {
    ids = rawIds;
    mask = rawMask;
  }
  const ort = s.ort;
  const iids = new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]);
  const attn = new ort.Tensor("int64", BigInt64Array.from(mask, BigInt), [1, mask.length]);
  const tids = new ort.Tensor("int64", BigInt64Array.from(ids.map(() => 0), BigInt), [1, ids.length]);
  // v8.2.0（#3）：串行化 WASM session.run 并在锁内拷贝 CLS 切片，杜绝单线程 WASM 跨 await 栈交错
  const cls = await serializeInfer(async () => {
    const out = await s.session.run({ input_ids: iids, attention_mask: attn, token_type_ids: tids });
    const dim = out.last_hidden_state.dims[2];
    // v4.0.0 修正：旧版 Array.from(整个 [1,seq,512] 张量) 只为取前 dim 个数——最长 512×512 个元素被物化后立刻丢弃 99.8%（单次约 2MB，建索引时是 GB 级临时分配）
    return Array.from(out.last_hidden_state.data.subarray(0, dim));
  });
  const normalized = normalizeVector(cls);
  return normalized.length === EMBED_DIM ? normalized : null;
}

/** 批量嵌入（顺序执行，避免单线程 WASM 并发栈损坏；失败块整体重试一轮，偶发 WASM 抖动不落永久缺失）。 */
async function embedMany(chunks) {
  const out = new Array(chunks.length);
  const failed = [];
  for (let i = 0; i < chunks.length; i += 1) {
    // v3.5.0 #53：单块容错——一块 embed 抛错（WASM 抖动/超长）不拖垮整本书索引
    try {
      const vec = await embed(chunks[i].text);
      if (vec) {
        out[i] = { id: chunks[i].id, text: chunks[i].text, vec };
      } else {
        // v4.0.0 修正：embed 返回 null 属确定性跳过（空/纯空白文本），不再进重试队列白跑一轮推理
        out[i] = null;
      }
    } catch {
      out[i] = null;
      failed.push(i);
    }
  }
  // v3.9.1：第一轮抛错的块，第二轮再顺序 embed 一次；仍失败才保留 null 由 filter 剔除（v4.0.0：仅重试抛错块）
  for (const i of failed) {
    try {
      const vec = await embed(chunks[i].text);
      out[i] = vec ? { id: chunks[i].id, text: chunks[i].text, vec } : null;
    } catch (e) {
      // v6.6.0：重试轮仍失败 → 该段落永久没有向量，被 filter 静默剔除（索引少一段，检索少一处）。
      // 第一轮的失败不记（设计上会重试一轮），只记这最后一次机会也用掉的那些。
      logEvent("engine", { detail: "段落向量两轮嵌入均失败（该段不会进索引）：" + (e?.message ?? e) });
      out[i] = null;
    }
  }
  return out.filter(Boolean);
}

function isFloatVec(v) {
  return Array.isArray(v) || v instanceof Float32Array;
}

/** 余弦相似度（长度防御，同时兼容 Array 与 Float32Array）。 */
function cosine(a, b) {
  if (!isFloatVec(a) || !isFloatVec(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i += 1) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  if (na === 0 || nb === 0) return 0;
  // v4.0.0 修正：向量含 NaN/Infinity 时 na/nb 也是 NaN（na === 0 为假）→ 旧版返回 NaN 进入 sort 比较器，排序不确定且结果里带 NaN
  if (!Number.isFinite(dot) || !Number.isFinite(na) || !Number.isFinite(nb)) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** 向量 → 索引 Top-k。只返回检索需要的四个字段。 */
function rankIndex(qv, index, k) {
  if (!qv || !Array.isArray(index) || index.length === 0) return [];
  return index
    .filter((item) => isFloatVec(item?.vec) && item.vec.length === qv.length)
    .map((item) => ({ id: item.id, chapter: item.chapter ?? null, text: item.text, score: cosine(qv, item.vec) }))
    .sort((x, y) => y.score - x.score)
    .slice(0, k);
}

/** 语义检索（完整 512 维向量；维度不一致的旧缓存不会参与有效排序）。 */
async function search(query, index, k = 5) {
  const qv = await embed(query);
  if (!qv || !index || index.length === 0) return [];
  return rankIndex(qv, index, k);
}

/** 索引落盘缓存路径（按书）。 */
function cachePath(root, book) {
  const safe = String(book).replace(/[\\/:*?"<>|]/g, "_");
  return path.join(root, EMBEDDING_CACHE_ROOT, "embedding", safe + ".json");
}

/** 内容指纹（sha1，id+text）：章节内容/章节集变化 → 指纹变化 → 索引自动重建（不依赖版本号）。
 * v4.3.0 修复（E9）：字段加长度前缀定界——旧版只用 \u0000/\u0001 分隔，字段自身含分隔符时边界有歧义，
 * fingerprint([{id:"a\u0000b",text:"c"}]) 与 fingerprint([{id:"a",text:"b\u0000c"}]) 得到同一指纹（实测 true）：
 * 分块集合不同却当成"内容未变"，脏命中会复用旧索引/旧 styleproto 段落向量。
 * 长度前缀（UTF-16 码元数）让边界无歧义，分隔符保留仍可读。算法一变，既存索引/风格缓存指纹一次性失效重建，属预期的一次性代价。
 * 注：saveIndex 用同一函数对实际写入条目重算指纹，两侧编码口径逐字节一致（完整索引必然相等）。 */
function fingerprint(chunks) {
  const h = createHash("sha1");
  for (const c of chunks || []) {
    const id = String(c.id);
    const text = String(c.text);
    h.update(id.length + ":" + id);
    h.update("\u0000");
    h.update(text.length + ":" + text);
    h.update("\u0001");
  }
  return h.digest("hex");
}

/** 单段文本哈希（增量索引对比用，短 sha1）。 */
function textHash(text) {
  return createHash("sha1").update(String(text)).digest("hex").slice(0, 16);
}

/** Full-dimensional L2 normalization; wrong-dimensional vectors are rejected. */
function normalizeVector(vec) {
  const raw = Array.isArray(vec) ? vec : (vec instanceof Float32Array ? Array.from(vec) : []);
  if (raw.length !== EMBED_DIM || raw.some((value) => !Number.isFinite(value))) return [];
  let norm = Math.sqrt(raw.reduce((sum, value) => sum + value * value, 0));
  if (!norm || !Number.isFinite(norm)) return [];
  return raw.map((value) => value / norm);
}

// v4.0.0：索引文件进程内读缓存（键 = 路径 + mtimeMs + size）——同一轮工具调用会多次 loadIndexMeta（语义检索/风格对比），
// 旧版每次都 readFileSync + zstd 解压整个索引（大书数十 MB）；saveIndex 写盘后显式失效
let indexReadCache = { key: null, data: null };

function safeEmbeddingBook(book) {
  return String(book).replace(/[\\/:*?"<>|]/g, "_");
}

function decodeChunkTextHash(rawTextHash, chapter, chunkIdx) {
  const fallbackId = (chapter ? chapter + "#" : "") + chunkIdx;
  if (typeof rawTextHash === "string" && rawTextHash.startsWith("[")) {
    try {
      const parsed = JSON.parse(rawTextHash);
      if (Array.isArray(parsed) && parsed.length >= 3) {
        return {
          th: parsed[0] ?? null,
          id: typeof parsed[1] === "string" ? parsed[1] : fallbackId,
          t: typeof parsed[2] === "string" ? parsed[2] : ""
        };
      }
    } catch { /* fallback to raw text_hash */ }
  }
  return { th: rawTextHash ?? null, id: fallbackId, t: "" };
}

function readLegacyIndexFile(p) {
  let st = null;
  // 无缓存属正常路径（首次建索引），不记 lastCacheError
  try { st = fs.statSync(p); } catch { return undefined; }
  const key = p + "|" + st.mtimeMs + "|" + st.size;
  if (indexReadCache.key === key) return indexReadCache.data;
  try {
    const buf = fs.readFileSync(p);
    let data = null;
    if (zstdDecompressSync) {
      try { data = JSON.parse(zstdDecompressSync(buf).toString("utf8")); } catch { /* 非 zstd 旧格式 → 按纯 JSON 读 */ }
    }
    if (data === null) {
      try { data = JSON.parse(buf.toString("utf8")); } catch (e) { lastCacheError = String(e).slice(0, 200); data = null; logEvent("cache", { file: p, level: "warn", detail: "索引缓存内容不是合法 JSON（按无缓存重建）：" + (e?.message ?? e) }); }
    }
    indexReadCache = { key, data };
    return data;
  } catch (e) {
    lastCacheError = String(e).slice(0, 200); // v4.0.0：不再完全静默（status().lastCacheError 可读）
    // v6.6.0：上面已用 statSync 排除"文件不存在"，故此处是读不动（权限/IO/占用）——
    // 表现是每次调用都全量重建索引（很慢），而 lastCacheError 几乎没人会去读。
    logEvent("cache", { file: p, level: "warn", detail: "索引缓存读取失败（按无缓存重建，每次调用都会重算）：" + (e?.message ?? e) });
    return null;
  }
}

/** 读取索引缓存（优先 SQLite `metaOnly` 快速校验与 Float32 BLOB 读取；未命中再回退旧版磁盘缓存）。 */
function readIndexData(root, book) {
  const safeBook = safeEmbeddingBook(book);
  try {
    const metaHit = readEmbeddingIndex(root, safeBook, { metaOnly: true, readOnly: true });
    if (metaHit && metaHit.meta) {
      const m = metaHit.meta;
      if (m.model !== MODEL_NAME || m.dim !== EMBED_DIM) return null;
      const cacheKey = "sqlite|" + libraryDbPath(root) + "|" + safeBook + "|" + m.model + "|" + m.dim + "|" + m.fingerprint + "|" + m.chunk_count + "|" + m.updated_at;
      if (indexReadCache.key === cacheKey) return indexReadCache.data;
      const full = readEmbeddingIndex(root, safeBook, { model: MODEL_NAME, readOnly: true });
      if (full && full.meta && Array.isArray(full.chunks)) {
        const items = full.chunks.map((c) => {
          const decoded = decodeChunkTextHash(c.text_hash, c.chapter, c.chunk_idx);
          return {
            id: decoded.id,
            t: decoded.t,
            th: decoded.th,
            ch: c.chapter ?? null,
            v: c.vec
          };
        });
        const data = { model: full.meta.model, dim: full.meta.dim, fp: full.meta.fingerprint, items };
        indexReadCache = { key: cacheKey, data };
        return data;
      }
      return null;
    }
  } catch (e) {
    lastCacheError = String(e).slice(0, 200);
    logEvent("cache", { level: "warn", detail: "索引缓存读取失败（按无缓存重建，每次调用都会重算）：" + (e?.message ?? e) });
    return null;
  }

  const p = cachePath(root, book);
  const legacyHit = readLegacyIndexFile(p);
  if (legacyHit !== undefined) return legacyHit;
  const embLegacyPath = path.join(root, EMBEDDING_CACHE_ROOT, "embedding", safeBook + ".emb.json");
  const embLegacyHit = readLegacyIndexFile(embLegacyPath);
  return embLegacyHit !== undefined ? embLegacyHit : null;
}

/** 保存索引（v9.0.0：写入 SQLite 512 维 Float32Array BLOB）。正文截断上限 200 字（与检索返回一致）。
 * v4.3.0 注释修正（E10c）：函数签名为 (root, book, index) 三个形参——旧 JSDoc 声称"第四参数 fp 已废弃、调用方多传的实参会被忽略"，
 * 但全项目三处调用（index.js 两处 + core.js 一处）都只传 3 个实参，从未传过 fp（不写行号：并行改动会漂移）。
 * 内容指纹确实不由调用方传入，而是下方按实际写入条目内部重算（见 actualFp）。 */
function saveIndex(root, book, index) {
  try {
    // v6.2.1 修正（清单 #46）：守卫上移到映射**之前**并真正生效——
    // ① 旧版 allHaveText 在 compact 映射之后判定，而映射内已先对 item.text 调 .slice：
    //    实测 saveIndex(root,"bad",[{id:"a",text:null,vec}]) 抛错被 catch → 返回 false、整盘索引不落盘，守卫形同虚设；
    // ② vec 缺失/长度异常的条目旧版会写出 v: []，而 loadIndexMeta 要求每条 v 长度恒为 EMBED_DIM，
    //    于是自己写出的缓存永远读不回来 → 每轮全量重建（正是 364-365 行注释想避免的）。
    // 现改为：文本非字符串或向量长度 != EMBED_DIM 的条目直接剔除，用**实际写入条目**重算指纹。
    const usable = (Array.isArray(index) ? index : []).filter((it) =>
      it && typeof it?.text === "string" && isFloatVec(it.vec)
      && it.vec.length === EMBED_DIM && normalizeVector(it.vec).length === EMBED_DIM
    );
    // 一条可用条目都没有 → 不落盘（旧版会写出空/损坏缓存，调用方还以为保存成功）
    if (usable.length === 0) return false;
    const safeBook = safeEmbeddingBook(book);
    // v4.0.0 修正：落盘用常量而非字面量（否则改 MODEL_NAME 后新写的缓存当场失效）
    // v4.0.0 修正：残缺索引（部分段 embed 失败被 filter 剔除）不再按"全量内容指纹"落盘——改为用实际写入条目重算指纹：
    // 完整时与调用侧 fingerprint(chunks) 逐字节一致（id/text 与顺序均不变），残缺/空索引时必然不同 →
    // 下次调用 cachedFp !== indexFp 成立、走增量补齐（旧版把残缺索引当完整缓存永久复用，缺失段直到全书内容变化都不会被索引）
    // v6.2.1（#46）：usable 已在上面按「text 为字符串 + vec 长度合规」过滤，故指纹一律由**实际写入条目**重算。
    // 未剔除任何条目时与调用侧 fingerprint(chunks) 逐字节一致；剔除过则必然不同 → 下次走增量补齐。
    const actualFp = fingerprint(usable);
    const chunks = usable.map((item, idx) => {
      const vec = normalizeVector(item.vec);
      const th = item.th ?? textHash(item.text);
      const snippet = item.text.slice(0, 200);
      return {
        chunk_idx: idx,
        chapter: String(item.chapter ?? ""),
        offset: Number.isFinite(item.offset) ? Math.trunc(item.offset) : idx,
        text_hash: JSON.stringify([th, String(item.id ?? ""), snippet]),
        vec: vec instanceof Float32Array ? vec : Float32Array.from(vec)
      };
    });
    writeEmbeddingIndex(root, safeBook, { model: MODEL_NAME, dim: EMBED_DIM, fingerprint: actualFp }, chunks);
    indexReadCache = { key: null, data: null }; // v4.0.0：写盘后让读缓存失效（下次 loadIndexMeta 重新读盘）
    return true;
  } catch (e) {
    lastCacheError = String(e).slice(0, 200); // v4.0.0：写盘失败不再完全静默（status().lastCacheError 可读）
    // v6.6.0：索引写不进去 → 下次调用缓存指纹不匹配，全量重建（大书代价高），而工具返回正常
    logEvent("cache", { level: "warn", detail: "语义索引缓存写入失败（下次调用会全量重建）：" + (e?.message ?? e) });
    return false;
  }
}

/** 读取索引缓存 + 内容指纹；model/dim 或任一向量维度不符即失效重建。 */
function loadIndexMeta(root, book) {
  try {
    const data = readIndexData(root, book);
    if (!data) return { items: null, fp: null };
    // v3.5.0 #55：缓存校验 model/dim——换模型/维度变化时旧缓存作废（触发重建），防 cosine 恒 0
    if (data.model !== MODEL_NAME || data.dim !== EMBED_DIM) return { items: null, fp: null };
    if (!Array.isArray(data.items)) return { items: null, fp: null };
    for (const item of data.items) {
      if (!isFloatVec(item?.v) || item.v.length !== EMBED_DIM) return { items: null, fp: null };
    }
    return {
      items: data.items.map((item) => ({ id: item.id, text: item.t, th: item.th ?? null, vec: item.v, chapter: item.ch ?? null })),
      fp: data.fp ?? null
    };
  } catch { return { items: null, fp: null }; }
}

/**
 * v2.6.0 增量构建索引：按段落 id + 文本哈希复用旧向量，只对新/变化的段落做推理。
 * 输出统一 512 维，与缓存/检索维度一致；旧 128 维向量不会复用。
 * @param {Array<{id,text}>} chunks 当前全部段落
 * @param {Array<{id,text,th,vec}>|null} oldItems 旧索引条目（loadIndexMeta 的 items）
 */
async function buildIndexIncremental(chunks, oldItems) {
  const oldById = new Map((oldItems || []).map((it) => [it.id, it]));
  const out = new Array(chunks.length);
  const todo = [];
  for (let i = 0; i < chunks.length; i++) {
    const ch = chunks[i];
    const old = oldById.get(ch.id);
    const th = textHash(ch.text);
    const oldTh = old ? (old.th ?? old.text_hash ?? null) : null;
    if (old && oldTh === th && isFloatVec(old.vec) && old.vec.length === EMBED_DIM) {
      out[i] = { id: ch.id, text: ch.text, th, vec: old.vec, chapter: ch.chapter ?? old.chapter ?? null };
    } else {
      todo.push(i);
    }
  }
  if (todo.length > 0) {
    // v2.6.0 审查修复：embedMany 失败项被 filter 掉会缩短数组——按 id 匹配，杜绝向量错位（张冠李戴）
    const vecs = await embedMany(todo.map((i) => chunks[i]));
    const vecById = new Map(vecs.map((v) => [v.id, v]));
    for (const i of todo) {
      const v = vecById.get(chunks[i].id);
      if (v) {
        const vec = normalizeVector(v.vec);
        if (vec.length !== EMBED_DIM) continue;
        out[i] = {
          id: chunks[i].id,
          text: chunks[i].text,
          th: textHash(chunks[i].text),
          vec,
          chapter: chunks[i].chapter ?? null
        };
      }
    }
  }
  return out.filter(Boolean);
}

/**
 * v7.3.1 修（#60）：标题的**长度上限只此一处**——闸门与返回值截断共用它。
 *
 * 旧版闸门是 40、`stripped.slice(0, 30)` 却按 30 截断：31~40 字且前 30 字相同的两个章节标题
 * 会被归一成同一个 chapter 名，块序列里两章合并成一章（章节归属展示错乱）。
 * 现在闸门与截断同用 40：≤40 字的标题原样保留（不会再有 31~40 字被截掉的通道），
 * 单靠一个常量保证"两处口径不会再各自漂移"。
 * 块 id 的唯一性不依赖这里：id 是 `章名 + "#" + 章内序号`，同名章由 chunkText 的 chapterIndexes 分别计数。
 */
const CHAPTER_TITLE_MAX = 40;
/**
 * 识别章节标题行（返回标题文本或 null）：
 * - 支持 Markdown 前缀（# ～ ######）与首尾空白；
 * - 支持 第1章/第 1 章/第一章/第1节/第一卷/Chapter 1/序章/序言/楔子/引子/尾声/终章/番外；
 * - 整行 ≤ CHAPTER_TITLE_MAX 字才视为标题（正文长句/对话引用不误判，v2.6.0 审查修复保留）。
 */
function extractChapterTitle(line) {
  const t = String(line).trim();
  if (t.length > CHAPTER_TITLE_MAX) return null;
  const stripped = t.replace(/^#{1,6}\s+/, "");
  if (
    /^第[\s　零一二三四五六七八九十百千两０-９\d]{1,8}[\s　]*[章节回卷部]/.test(stripped) ||
    /^Chapter\s+\d+/i.test(stripped) ||
    /^(序章|序言|楔子|引子|尾声|终章|番外)/.test(stripped)
  ) {
    // v3.7.0 ⑪：以句号/问号结尾的正文句（"第二章内容已更新。"）不当标题
    if (/[。！？!?；;，,]$/.test(stripped)) return null;
    return stripped.slice(0, CHAPTER_TITLE_MAX); // 与上面的闸门同一个常量（#60）
  }
  return null;
}

/** 全文 → 语义段落（按空行/150 字切块，带章节标记）。分章调用可传入 { chapter }。 */
function chunkText(text, opts = {}) {
  // v4.0.0 修正：统一剥离 CRLF 的 \r——旧版 \r 进入 chunk 文本并参与 textHash/fingerprint，
  // 同一内容换行风格从 CRLF 变 LF 就会导致整书索引全量失效重建
  // v4.3.0 修正（P1-4）：一并归一 U+2028/U+2029/U+0085——它们同样是行分隔符，旧版既会让
  // 下方 /.{1,150}/g 对"整行只有 U+2028"的超长行返回 null（for...of null 抛 TypeError，
  // 使整书语义检索/风格对比同时降级），又会被静默丢弃导致 chunk 与原文不再逐字一致。
  const raw = String(text ?? "").replace(/\r\n?/g, "\n").replace(/[\u2028\u2029\u0085]/g, "\n");
  const chunks = [];
  const lines = raw.split(/\n/);
  let current = "";
  const chapterContext = typeof opts?.chapter === "string" ? opts.chapter.trim() : "";
  let chapter = chapterContext || "全书";
  // 审查 #27 修正：块 ID 的后半段改为**章内局部序号**，不再用 `chunks.length`。
  // `chunks.length` 是本次切块的累积长度——一次传入含多章标题的整段文本（whole-book 路径）时它就是
  // **全书全局下标**：第 1 章增删一段 → 后面每章每块的 id 全部偏移 → buildIndexIncremental 里
  // `old.th === th` 因 id 对不上而大面积失效 → 没改过的章节被整批重跑 WASM 推理（大书几分钟）。
  // 现在按章名分别计数：每进入一个新 chapter 从 0 开始；同名章再次出现时接着该章自己的序号往下数，
  // 这样既保证 id 唯一（否则两个同名章首块都是 `章名#0`，会共用同一个旧向量），
  // 也不让任何一章的增删去动别的章的 id。
  const chapterIndexes = new Map();
  const nextChapterIndex = (name) => {
    const n = chapterIndexes.get(name) ?? 0;
    chapterIndexes.set(name, n + 1);
    return n;
  };
  const push = (text0) => {
    const t = String(text0).trim();
    // v2.6.0 审查修复：短章节（不足 8 字）不吞掉——章节内有内容即保留；无标题的"全书"模式仍按 8 字过滤噪音
    if (t.length >= 8 || (t.length > 0 && (chapterContext !== "" || chapter !== "全书"))) {
      chunks.push({ id: chapter + "#" + nextChapterIndex(chapter), chapter, text: t });
    }
  };
  const flush = () => { push(current); current = ""; };
  for (const line of lines) {
    // v2.6.0 审查修复：识别章节标题（Markdown/序章类/全角数字/长句防误判）——标题行不进正文、章节切换时切分段落（不跨章）
    const title = extractChapterTitle(line);
    if (title !== null) {
      flush();
      chapter = title;
      continue;
    }
    // v2.6.0 审查修复：单行超长（PDF/网页复制的无换行文本）按 150 字片段切分，避免整行成一段导致 embed 截断
    // v4.3.0 修正（P1-4）：`.` 不匹配 U+2028/U+2029，match 会返回 null → 改为 [\s\S] 并保留兜底，
    // 任何输入都不再让切块抛错（上面的归一化已把它们转成 \n，这里是第二道保险）。
    const pieces = line.length > 150 ? (line.match(/[\s\S]{1,150}/g) || [line]) : [line];
    for (const piece of pieces) {
      current += piece;
      // v4.0.0 修正：旧版「累加后判断」会带着上一行余量（最多 149 字）再加一个 150 字片段才 flush，
      // 实测单块最长 298 字（与"按 150 字切块"口径不符）；改为先切满 150 字再保留余量，块长恒定 ≤150
      while (current.length >= 150) {
        push(current.slice(0, 150));
        current = current.slice(150);
      }
    }
    if (line.trim() === "") flush();
  }
  flush();
  return chunks;
}

// v9.0.0 公共导出：完整 512 维 embedding、检索与索引缓存 API。
export {
  status, isAvailable, embed, embedMany, cosine, search, saveIndex, loadIndexMeta,
  fingerprint, buildIndexIncremental, chunkText, MODEL_NAME, EMBED_DIM, engine
};
