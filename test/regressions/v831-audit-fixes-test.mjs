/**
 * test/v831-audit-fixes-test.mjs —— dsh-novel-writer v8.3.1 审计修复回归测试套件（第 50 套）
 *
 * 覆盖四组修复与边界契约：
 *   - Group 1：底座存储锁、死导出清理 / 保留导出、容器/Smithery/打包与 Sidecar 配置（#1–#6, #12, #16, #17, #21, #22, #37, #42, #43）
 *   - Group 2：领域层大纲空标题、伏笔关键词分段采样、番外与书名尾号、UTF-16LE/GBK 创作设定同步、缺失目录章号避让、规则包去重与异名文件（#7, #13, #18–#20, #23）
 *   - Group 3：工具层与系统路由（报告清理前缀、删书无 keys 报错、导入锁路径与并发防覆盖、词表字段清空与校验顺序、setting day 隔离、中文小数/时间词守卫、MCP 相对 src、metric-caliber POST 回环守卫、Web UI 运行时 error 透传）（#8–#11, #14, #15, #35, #36, #38）
 *   - Group 4：风格度量、句式单调、Vibe SQLite 缓存、淡化词表、FixPlan 豁免保态、对抗审计边界、Slop 构词守卫、诊断页控制器与视图 disabled 门禁（#24–#30, #33, #34, #39–#41）
 *
 * 隔离保证：
 *   - 零顶层 `../lib/*` 静态导入；
 *   - test.before 在动态 import 前把 DSH_NOVEL_WRITER_STATE 与 DSH_HOME 指向 mkdtempSync 隔离目录；
 *   - 全程校验真实 ~/.dsh/dsh-novel-writer 与 ~/.gemini/config 递归 SHA-256 零变动；
 *   - test.after（外加 process exit 兜底）恢复环境变量并彻底清理临时目录。
 */

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  watch,
  writeFileSync
} from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

// ─────────────────────────────────────────────────────────────────────────────
// 真实用户目录 SHA-256 快照与临时隔离夹具（零顶层 lib/* 导入）
// ─────────────────────────────────────────────────────────────────────────────

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = dirname(dirname(__dirname));

const PREV_STATE_ENV = process.env.DSH_NOVEL_WRITER_STATE;
const PREV_HOME_ENV = process.env.DSH_HOME;

const REAL_DSH_DIR = join(homedir(), ".dsh", "dsh-novel-writer");
const REAL_GEMINI_CONFIG_DIR = join(homedir(), ".gemini", "config");

function digestTree(dir) {
  if (!existsSync(dir)) return "absent";
  const entries = [];
  const walk = (base, rel) => {
    let items;
    try {
      items = readdirSync(base, { withFileTypes: true });
    } catch {
      entries.push(rel + ":unreadable");
      return;
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of items) {
      const full = join(base, e.name);
      const sub = rel === "" ? e.name : rel + "/" + e.name;
      if (e.isDirectory()) {
        entries.push(sub + "/");
        walk(full, sub);
      } else if (e.isFile()) {
        try {
          const h = createHash("sha256").update(readFileSync(full)).digest("hex");
          entries.push(sub + ":" + h);
        } catch {
          entries.push(sub + ":unreadable");
        }
      } else {
        try {
          const st = lstatSync(full);
          entries.push(sub + ":other:" + st.size);
        } catch {
          entries.push(sub + ":other");
        }
      }
    }
  };
  walk(dir, "");
  return createHash("sha256").update(entries.join("\n")).digest("hex");
}

const realBefore = {
  dsh: digestTree(REAL_DSH_DIR),
  geminiConfig: digestTree(REAL_GEMINI_CONFIG_DIR)
};

let tempRoot = "";
let tempDshHome = "";
let coreMod;
let stateMod;
let dbMod;
let nodeVerMod;
let manifestMod;
let packsMod;
let styleMetricsMod;
let diagnoseMod;
let vibeMod;
let explicitMod;
let fixplanMod;
let auditMod;
let slopMod;
let webUiMod;
let libraryToolsMod;
let writingToolsMod;
let storyToolsMod;
let continuityToolsMod;
let systemToolsMod;
let sharedToolsMod;

function restoreEnvAndCleanup() {
  if (PREV_STATE_ENV === undefined) delete process.env.DSH_NOVEL_WRITER_STATE;
  else process.env.DSH_NOVEL_WRITER_STATE = PREV_STATE_ENV;
  if (PREV_HOME_ENV === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = PREV_HOME_ENV;
  if (tempRoot && existsSync(tempRoot)) {
    try {
      rmSync(tempRoot, { recursive: true, force: true });
    } catch {
      // 忽略 Windows 句柄延迟释放的二次清理异常
    }
  }
}

process.on("exit", restoreEnvAndCleanup);

test.before(async () => {
  tempRoot = mkdtempSync(join(tmpdir(), "nw-v831-"));
  tempDshHome = join(tempRoot, "dsh-home");
  mkdirSync(tempDshHome, { recursive: true });
  process.env.DSH_HOME = tempDshHome;
  process.env.DSH_NOVEL_WRITER_STATE = join(tempDshHome, "state.json");

  coreMod = await import("../../lib/core.js");
  stateMod = await import("../../lib/core/state.js");
  dbMod = await import("../../lib/db.js");
  nodeVerMod = await import("../../lib/node-version.js");
  manifestMod = await import("../../lib/manifest.js");
  packsMod = await import("../../lib/packs.js");
  styleMetricsMod = await import("../../lib/style-metrics.js");
  diagnoseMod = await import("../../lib/chapter-diagnose.js");
  vibeMod = await import("../../lib/vibe.js");
  explicitMod = await import("../../lib/explicit.js");
  fixplanMod = await import("../../lib/fixplan.js");
  auditMod = await import("../../lib/audit.js");
  slopMod = await import("../../lib/lexicons/slop.js");
  webUiMod = await import("../../lib/web-ui.js");
  libraryToolsMod = await import("../../lib/tools/library.js");
  writingToolsMod = await import("../../lib/tools/writing.js");
  storyToolsMod = await import("../../lib/tools/story.js");
  continuityToolsMod = await import("../../lib/tools/continuity.js");
  systemToolsMod = await import("../../lib/tools/system.js");
  sharedToolsMod = await import("../../lib/tools/shared.js");
});

test.after(() => {
  const realAfter = {
    dsh: digestTree(REAL_DSH_DIR),
    geminiConfig: digestTree(REAL_GEMINI_CONFIG_DIR)
  };
  restoreEnvAndCleanup();
  assert.deepEqual(realAfter, realBefore, "real ~/.dsh/dsh-novel-writer or ~/.gemini/config was modified");
});

// ─────────────────────────────────────────────────────────────────────────────
// 公共测试夹具
// ─────────────────────────────────────────────────────────────────────────────

function makeCaseDir(prefix) {
  return mkdtempSync(join(tempRoot, prefix + "-"));
}

function createToolsForRoot(root) {
  const tools = new Map();
  const ctx = {
    tools: {
      register(def) {
        tools.set(def.name, def);
      }
    }
  };
  const config = { root };
  libraryToolsMod.registerNovelImport(ctx, config);
  libraryToolsMod.registerNovelDeleteBook(ctx, config);
  writingToolsMod.registerNovelLexicon(ctx, config);
  writingToolsMod.registerNovelOutline(ctx, config);
  storyToolsMod.registerNovelSettings(ctx, config);
  storyToolsMod.registerNovelSummary(ctx, config);
  storyToolsMod.registerNovelPlot(ctx, config);
  continuityToolsMod.registerNovelContinuityCheck(ctx, config);
  const exec = { agent: { session: { header: { cwd: root } } } };
  return { tools, exec, config };
}

function readRepo(relPath) {
  return readFileSync(join(REPO_ROOT, relPath), "utf8");
}

function makeHttpMocks({ method = "GET", url = "/", headers = {}, remoteAddress = "127.0.0.1", body } = {}) {
  const req = new PassThrough();
  req.method = method;
  req.url = url;
  req.headers = headers;
  req.socket = { remoteAddress };
  if (body !== undefined) {
    req.end(typeof body === "string" ? body : JSON.stringify(body));
  } else {
    req.end();
  }
  const res = {
    status: 0,
    headers: {},
    body: "",
    writeHead(status, hdrs) {
      this.status = status;
      if (hdrs) Object.assign(this.headers, hdrs);
    },
    setHeader(k, v) {
      this.headers[String(k).toLowerCase()] = v;
    },
    end(chunk) {
      if (chunk !== undefined) this.body += String(chunk);
    }
  };
  return { req, res };
}

function createMockEmbedding(dim = 4, { failChunks = false } = {}) {
  return {
    MODEL_NAME: "mock-v831-model",
    chunkText(text) {
      const s = String(text ?? "").trim();
      return s === "" ? [] : [{ text: s }];
    },
    fingerprint(chunks) {
      return createHash("sha1").update(JSON.stringify(chunks)).digest("hex").slice(0, 12);
    },
    async embed(input) {
      if (failChunks && String(input).includes("测试正文片段")) {
        throw new Error("chunk embed simulated failure");
      }
      const vec = new Array(dim).fill(0);
      vec[0] = 1;
      return vec;
    },
    cosine(a, b) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
      let dot = 0;
      let na = 0;
      let nb = 0;
      for (let i = 0; i < a.length; i += 1) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
      }
      const denom = Math.sqrt(na) * Math.sqrt(nb);
      return denom > 0 ? dot / denom : 0;
    }
  };
}

const TRIPLE_SAME_START = [
  "他站在巷口石阶边，盯着湿漉漉的瓦檐没动。",
  "他提着半旧铜油灯，顺着墙根慢慢往里走去。",
  "他靠在斑驳木门旁，听着屋里茶盏落桌的响声。"
];

const DENSE_ENUM_1 = "长案上堆着青铜香炉、描金漆盒、素面玉圭、铁皮账匣，积满浮尘。";
const DENSE_ENUM_2 = "库房里码着粗麻绳索、旧油纸伞、沉重桐油桶、铁皮灯罩、灰布麻袋，排到屋梁。";

// ═════════════════════════════════════════════════════════════════════════════
// Group 1 — Base Storage, Exports, Packaging & Configs (#1–#6, #42, #43)
// ═════════════════════════════════════════════════════════════════════════════

test("Group 1.1 (#1/#3): withFileTx atomic lock leaves no 0-byte window across parallel/cross-process tx; LOCK_TIMEOUT_MS unexported & LOCK_STALE_MS exported", async () => {
  assert.equal(stateMod.LOCK_STALE_MS, 30_000);
  assert.equal(coreMod.LOCK_STALE_MS, 30_000);
  assert.equal("LOCK_TIMEOUT_MS" in stateMod, false, "LOCK_TIMEOUT_MS must not be exported from lib/core/state.js");
  assert.equal("LOCK_TIMEOUT_MS" in coreMod, false, "LOCK_TIMEOUT_MS must not be exported from lib/core.js");

  const dir = makeCaseDir("tx-lock");
  const target = join(dir, "counter.json");
  const lockPath = target + ".lock";
  writeFileSync(target, JSON.stringify({ count: 0 }), "utf8");

  let observedZeroByte = false;
  let observedValidLocks = 0;
  const checkLockNonZero = () => {
    if (!existsSync(lockPath)) return;
    try {
      const st = statSync(lockPath);
      if (st.size === 0) observedZeroByte = true;
      const raw = readFileSync(lockPath, "utf8");
      if (raw.length === 0) {
        observedZeroByte = true;
      } else {
        const parsed = JSON.parse(raw);
        assert.equal(typeof parsed.pid, "number");
        assert.equal(typeof parsed.ts, "number");
        assert.equal(typeof parsed.nonce, "string");
        observedValidLocks += 1;
      }
    } catch (err) {
      if (err?.code !== "ENOENT") throw err;
    }
  };

  const watcher = watch(dir, (_event, filename) => {
    if (filename === "counter.json.lock") checkLockNonZero();
  });

  try {
    // 并行 8 个同进程事务
    await Promise.all(
      Array.from({ length: 8 }, () =>
        stateMod.withFileTx(target, async () => {
          checkLockNonZero();
          const cur = JSON.parse(await readFile(target, "utf8"));
          await new Promise((r) => setTimeout(r, 8));
          await writeFile(target, JSON.stringify({ count: cur.count + 1 }), "utf8");
        })
      )
    );
    assert.equal(JSON.parse(readFileSync(target, "utf8")).count, 8);
    assert.equal(existsSync(lockPath), false, "lock file must be cleaned up after transactions");

    // 跨进程并发事务（2 个独立 Node 子进程同时竞争同一文件锁）
    const stateFileHref = pathToFileURL(join(REPO_ROOT, "lib", "core", "state.js")).href;
    const workerCode = `
      import { readFileSync, writeFileSync } from "node:fs";
      const { withFileTx } = await import(${JSON.stringify(stateFileHref)});
      const target = process.argv[1];
      for (let i = 0; i < 4; i += 1) {
        await withFileTx(target, async () => {
          const cur = JSON.parse(readFileSync(target, "utf8"));
          await new Promise((r) => setTimeout(r, 5));
          writeFileSync(target, JSON.stringify({ count: cur.count + 1 }), "utf8");
        });
      }
    `;
    const runWorker = () =>
      new Promise((resolveRun, rejectRun) => {
        const child = spawn(process.execPath, ["--input-type=module", "-e", workerCode, target], {
          cwd: REPO_ROOT,
          env: {
            ...process.env,
            DSH_HOME: tempDshHome,
            DSH_NOVEL_WRITER_STATE: join(tempDshHome, "state.json")
          },
          stdio: ["ignore", "pipe", "pipe"]
        });
        let stderr = "";
        child.stderr.on("data", (d) => { stderr += String(d); });
        child.on("error", rejectRun);
        child.on("close", (code) => {
          if (code !== 0) rejectRun(new Error(`worker exited ${code}: ${stderr}`));
          else resolveRun();
        });
      });

    await Promise.all([runWorker(), runWorker()]);
    assert.equal(JSON.parse(readFileSync(target, "utf8")).count, 16);
    assert.equal(existsSync(lockPath), false, "lock file must be cleaned up after cross-process tx");
  } finally {
    watcher.close();
  }

  assert.equal(observedZeroByte, false, "0-byte .lock window must never be observed");
  assert.ok(observedValidLocks >= 8, `expected valid lock payloads observed, got ${observedValidLocks}`);
});

test("Group 1.2 (#4/#5/#12/#16/#17/#21/#22/#37): dead exports absent and intentionally retained exports present", async () => {
  // #4: node-version.js 不导出内部阈值常量
  assert.equal("MIN_NODE_MAJOR" in nodeVerMod, false);
  assert.equal("MIN_NODE_MINOR" in nodeVerMod, false);
  assert.equal("MIN_NODE_VERSION" in nodeVerMod, false);
  assert.equal(typeof nodeVerMod.isNodeVersionSupported, "function");
  assert.equal(nodeVerMod.isNodeVersionSupported("22.13.0"), true);
  assert.equal(nodeVerMod.isNodeVersionSupported("22.12.9"), false);

  // #5: LIBRARY_DATA_SUBDIRS 死导出清除
  assert.equal("LIBRARY_DATA_SUBDIRS" in stateMod, false);
  assert.equal("LIBRARY_DATA_SUBDIRS" in coreMod, false);
  assert.equal(typeof manifestMod.ALL_TOOLS?.length, "number");

  // #12: writing.js 不导出 isLeanWorkflow
  assert.equal("isLeanWorkflow" in writingToolsMod, false);

  // #16: continuity.js 内部辅助不泄漏为导出
  for (const dead of ["collectStyleCandidates", "cultureSourceLabel", "bannedWordsCheckNote", "buildAuditChecklist"]) {
    assert.equal(dead in continuityToolsMod, false, `continuity.js must not export ${dead}`);
  }
  assert.deepEqual(Object.keys(continuityToolsMod), ["registerNovelContinuityCheck"]);

  // #17: story.js 不导出 dropNullDeep，同时保留 assertRitualPatternsValid
  assert.equal("dropNullDeep" in storyToolsMod, false);
  assert.equal(typeof storyToolsMod.assertRitualPatternsValid, "function");
  assert.doesNotThrow(() => storyToolsMod.assertRitualPatternsValid({ ritualBadPatterns: ["上.*香", "点蜡烛"] }));
  assert.throws(() => storyToolsMod.assertRitualPatternsValid({ ritualBadPatterns: ["(a+)+"] }), /无法用于扫描/);

  // #21/#22: core.js 不导出 draftFileFor，保留 readBookCreationProfileSync
  assert.equal("draftFileFor" in coreMod, false);
  assert.equal(typeof coreMod.readBookCreationProfileSync, "function");
  const syncRoot = makeCaseDir("sync-profile");
  await coreMod.writeBookCreationProfile(syncRoot, "测试同步书", { genre: "武侠" });
  assert.deepEqual(coreMod.readBookCreationProfileSync(syncRoot, "测试同步书"), { genre: "武侠" });

  // #37: mcp/server.mjs 不再导入或调用 existsSync
  const mcpServerSrc = readRepo("mcp/server.mjs");
  assert.equal(/\bexistsSync\b/.test(mcpServerSrc), false, "mcp/server.mjs must not reference existsSync");
});

test("Group 1.3 (#2/#6/#42/#43): Dockerfile, smithery.yaml, release/desktop exclude walks, and Antigravity preload comment", () => {
  // #2: Dockerfile 示例书路径为 /novels/novels/示例书
  const dockerfile = readRepo("Dockerfile");
  assert.ok(dockerfile.includes("/novels/novels/示例书"), "Dockerfile must create /novels/novels/示例书");

  // #6: smithery.yaml exampleConfig.root 不再用 /novels，且 commandFunction 忽略纯空白 root
  const smithery = readRepo("smithery.yaml");
  const exMatch = smithery.match(/exampleConfig:\s*\r?\n\s*root:\s*(.+)/);
  assert.ok(exMatch, "smithery.yaml must define exampleConfig.root");
  const exampleRoot = exMatch[1].trim();
  assert.notEqual(exampleRoot, "/novels");
  assert.notEqual(exampleRoot, "");

  const cmdMatch = smithery.match(/commandFunction:\s*\|-\s*\r?\n([\s\S]*?)\r?\n\s*exampleConfig:/);
  assert.ok(cmdMatch, "smithery.yaml must contain commandFunction");
  const cmdFnSrc = cmdMatch[1].replace(/^    /gm, "");
  const commandFn = vm.runInNewContext(`(${cmdFnSrc})`);
  const runCmdFn = (cfg) => JSON.parse(JSON.stringify(commandFn(cfg)));
  assert.deepEqual(runCmdFn({ root: "   \t  ", stateFile: "   " }), {
    command: "npx",
    args: ["-y", "-p", "dsh-novel-writer", "dsh-novel-writer-mcp"],
    env: {}
  });
  assert.deepEqual(runCmdFn({ root: " /my/library " }), {
    command: "npx",
    args: ["-y", "-p", "dsh-novel-writer", "dsh-novel-writer-mcp", "--root", "/my/library"],
    env: {}
  });

  // #42: package-release.mjs 与 install-desktop.mjs 排除 .vs / .vscode / .idea，walk 实测跳过 .vs
  const fakeRepo = makeCaseDir("walk-repo");
  mkdirSync(join(fakeRepo, ".vs"), { recursive: true });
  mkdirSync(join(fakeRepo, ".vscode"), { recursive: true });
  mkdirSync(join(fakeRepo, ".idea"), { recursive: true });
  mkdirSync(join(fakeRepo, "lib", ".vs"), { recursive: true });
  writeFileSync(join(fakeRepo, ".vs", "slnx.sqlite"), "x");
  writeFileSync(join(fakeRepo, ".vscode", "settings.json"), "{}");
  writeFileSync(join(fakeRepo, ".idea", "workspace.xml"), "<x/>");
  writeFileSync(join(fakeRepo, "lib", ".vs", "nested.txt"), "x");
  writeFileSync(join(fakeRepo, "lib", "keep.js"), "export {};\n");

  for (const relScript of ["tools/package-release.mjs", "tools/install-desktop.mjs"]) {
    const src = readRepo(relScript);
    const topMatch = src.match(/const EXCLUDE_TOP = new Set\(\[([^\]]+)\]\);/);
    const anyMatch = src.match(/const EXCLUDE_ANY = new Set\(\[([^\]]+)\]\);/);
    const dirReMatch = src.match(/const EXCLUDE_DIR_RE = (\/[^;]+);/);
    assert.ok(topMatch && anyMatch && dirReMatch, `${relScript} must declare EXCLUDE_TOP / EXCLUDE_ANY / EXCLUDE_DIR_RE`);

    const collectFn = new Function(
      "REPO",
      "readdirSync",
      "statSync",
      "join",
      `
        ${topMatch[0]}
        ${anyMatch[0]}
        ${dirReMatch[0]}
        if (!EXCLUDE_TOP.has(".vs") || !EXCLUDE_TOP.has(".vscode") || !EXCLUDE_TOP.has(".idea")) {
          throw new Error("EXCLUDE_TOP missing IDE dirs");
        }
        if (!EXCLUDE_ANY.has(".vs") || !EXCLUDE_ANY.has(".vscode") || !EXCLUDE_ANY.has(".idea")) {
          throw new Error("EXCLUDE_ANY missing IDE dirs");
        }
        function walk(dir, acc = []) {
          if (EXCLUDE_DIR_RE.test(dir + "\\\\")) return acc;
          for (const e of readdirSync(dir)) {
            if (EXCLUDE_ANY.has(e)) continue;
            const p = join(dir, e);
            if (EXCLUDE_DIR_RE.test(p + "\\\\")) continue;
            const st = statSync(p);
            if (st.isDirectory()) walk(p, acc);
            else acc.push(p);
          }
          return acc;
        }
        const files = [];
        for (const e of readdirSync(REPO)) {
          if (EXCLUDE_TOP.has(e) || EXCLUDE_ANY.has(e)) continue;
          const p = join(REPO, e);
          if (statSync(p).isDirectory()) walk(p, files);
          else files.push(p);
        }
        return { files, excludeTop: [...EXCLUDE_TOP], excludeAny: [...EXCLUDE_ANY] };
      `
    );
    const walked = collectFn(fakeRepo, readdirSync, statSync, join);
    assert.equal(walked.files.length, 1, `${relScript} walk must keep only lib/keep.js`);
    assert.ok(walked.files[0].endsWith(join("lib", "keep.js")));
    assert.equal(walked.files.some((f) => /[\\/]\.(vs|vscode|idea)([\\/]|$)/.test(f)), false);
  }

  // #43: antigravity/sidecars/panel/main.mjs 注释阐明宿主 /preload.js 桥接约定
  const mainMjs = readRepo("antigravity/sidecars/panel/main.mjs");
  assert.match(mainMjs, /\/preload\.js/);
  assert.match(mainMjs, /window\.sidecar|host serves/i);
});

// ═════════════════════════════════════════════════════════════════════════════
// Group 2 — Domain, Outline, Creation Profile, Packs & Chapter Keys (#7, #13, #18–#20, #23)
// ═════════════════════════════════════════════════════════════════════════════

test("Group 2.1 (#7): novel_outline empty heading does not block chapter add, silence unhooked warning, or hijack hook/bridge", async () => {
  const root = makeCaseDir("outline-empty-heading");
  const book = "试探卷";
  const { tools, exec } = createToolsForRoot(root);
  const outlineTool = tools.get("novel_outline");

  await mkdir(join(root, "novels", book), { recursive: true });
  await writeFile(join(root, "novels", book, "第01章.md"), "第01章正文。\n", "utf8");
  await writeFile(join(root, "novels", book, "第02章.md"), "天光大亮，街市喧嚣。\n", "utf8");

  await outlineTool.execute({ book, action: "init", root }, exec);
  const cDir = coreMod.creationDir(root, book);
  const outlineFile = join(cDir, coreMod.CREATION_FILES.outline);
  const hooksFile = join(cDir, coreMod.CREATION_FILES.hooks);

  // 空标题 `## 第01章` 不得阻止 action="chapter" 添加 `- 1 ...`
  await writeFile(outlineFile, "# 剧情大纲\n\n## 第01章\n", "utf8");
  const addCh = await outlineTool.execute({ book, action: "chapter", number: 1, title: "雨夜赴约", root }, exec);
  assert.match(addCh.message, /大纲已补：第 1 章 雨夜赴约/);
  const outlineText = readFileSync(outlineFile, "utf8");
  assert.match(outlineText, /^- 1 雨夜赴约$/m);

  // 钩子文件里仅有空标题 `## 第01章` 时，read 必须仍报「未回填钩子章节：1」
  await writeFile(hooksFile, "# 钩子记录\n\n## 第01章\n", "utf8");
  const readOut = await outlineTool.execute({ book, action: "read", file: "outline", root }, exec);
  assert.match(readOut.content, /未回填钩子章节：1/);

  // 钩子文件里 `## 第01章` 下面跟着 `- 1 ...` 时，detectChapterBridge 与 action="hook" 均跳过空标题直取 `- 1 ...`
  await writeFile(hooksFile, "# 钩子记录\n\n## 第01章\n- 1 客栈账房藏着一枚青铜印信\n", "utf8");
  const bridge = await coreMod.detectChapterBridge(root, book, "第01章.md", "第02章.md", exec);
  assert.ok(bridge.some((c) => c.type === "衔接·钩子未接" && c.detail.includes("客栈账房藏着一枚青铜印信")));

  await outlineTool.execute({ book, action: "hook", number: 1, body: "新钩子：巷口铜锁微震", root }, exec);
  const hooksAfter = readFileSync(hooksFile, "utf8");
  assert.match(hooksAfter, /^## 第01章$/m, "empty heading line should remain intact");
  assert.match(hooksAfter, /^- 1 新钩子：巷口铜锁微震$/m);
  assert.equal(hooksAfter.includes("客栈账房藏着一枚青铜印信"), false);
});

test("Group 2.2 (#13): plotKeywords covers head/middle/tail (2/3/4 chars, <=8 terms) and novel_plot scan hits chapter", async () => {
  const kws = coreMod.plotKeywords("藏经阁残图指向北山宝藏");
  assert.ok(kws.length > 0 && kws.length <= 8, `expected <=8 keywords, got ${kws.length}`);
  assert.ok(kws.some((k) => k.length === 4), "expected 4-char term");
  assert.ok(kws.some((k) => k.length === 3), "expected 3-char term");
  assert.ok(kws.some((k) => k.length === 2), "expected 2-char term");
  assert.ok(kws.some((k) => k.startsWith("藏经")), "expected head term");
  assert.ok(kws.some((k) => k.includes("图指") || k.includes("指向")), "expected middle term");
  assert.ok(kws.some((k) => k.endsWith("宝藏") || k.includes("北山")), "expected tail term");

  const root = makeCaseDir("plot-scan");
  const book = "藏经记";
  await mkdir(join(root, "novels", book), { recursive: true });
  await writeFile(join(root, "novels", book, "第01章.md"), "他在藏经阁发现残图，图中标着北山。\n", "utf8");

  const { tools, exec } = createToolsForRoot(root);
  const plotTool = tools.get("novel_plot");
  await plotTool.execute({ book, action: "add", content: "藏经阁残图指向北山宝藏", chapter: "第01章", root }, exec);
  const scanRes = await plotTool.execute({ book, action: "scan", root }, exec);
  assert.equal(scanRes.entries.length, 1);
  assert.deepEqual(scanRes.entries[0].mentionedIn, ["第01章.md"]);
  assert.equal(scanRes.entries[0].lastMentioned, "第01章.md");
});

test("Group 2.3 (#18): parseChapterNumber / normalizeChapterKey separate 书名-01 vs 番外1, and novel_summary preserves 第01章", async () => {
  assert.equal(coreMod.parseChapterNumber("书名-01"), 1);
  assert.equal(coreMod.normalizeChapterKey("书名-01"), "第01章");
  assert.equal(coreMod.parseChapterNumber("番外1"), void 0);
  assert.equal(coreMod.normalizeChapterKey("番外1"), "番外1");

  const root = makeCaseDir("summary-extra");
  const book = "测试连载";
  await mkdir(join(root, "novels", book), { recursive: true });
  await writeFile(join(root, "novels", book, "第01章.md"), "正文章节内容。\n", "utf8");
  await writeFile(join(root, "novels", book, "番外1.md"), "番外内容。\n", "utf8");

  const { tools, exec } = createToolsForRoot(root);
  const summaryTool = tools.get("novel_summary");
  await summaryTool.execute({ book, action: "add", chapter: "第01章", summary: "第一章主线摘要", root }, exec);
  await summaryTool.execute({ book, action: "add", chapter: "番外1", summary: "番外一独立摘要", root }, exec);

  const listed = await summaryTool.execute({ book, action: "list", root }, exec);
  assert.equal(listed.summaries.length, 2);
  const ch1 = listed.summaries.find((s) => s.chapter === "第01章");
  const extra1 = listed.summaries.find((s) => s.chapter === "番外1");
  assert.equal(ch1?.summary, "第一章主线摘要");
  assert.equal(extra1?.summary, "番外一独立摘要");
});

test("Group 2.4 (#19): syncCreationProfileFiles preserves UTF-16LE and GBK 创作设定.md content without U+FFFD corruption", async () => {
  const root = makeCaseDir("sync-encoding");
  const bookU16 = "编码U16";
  const bookGbk = "编码GBK";
  const dirU16 = coreMod.creationDir(root, bookU16);
  const dirGbk = coreMod.creationDir(root, bookGbk);
  await mkdir(dirU16, { recursive: true });
  await mkdir(dirGbk, { recursive: true });

  const u16Original = "# 创作设定\n\n手写内容：北境钟声与旧石碑。\n";
  writeFileSync(join(dirU16, coreMod.CREATION_FILES.bible), Buffer.from(u16Original, "utf16le"));

  // GBK 编码："# 你好\n\n世界。"
  const gbkBuf = Buffer.from([0x23, 0x20, 0xc4, 0xe3, 0xba, 0xc3, 0x0a, 0x0a, 0xca, 0xc0, 0xbd, 0xe7, 0xa1, 0xa3]);
  writeFileSync(join(dirGbk, coreMod.CREATION_FILES.bible), gbkBuf);

  await coreMod.syncCreationProfileFiles(
    root,
    {
      [bookU16]: { worldview: "风雪边城" },
      [bookGbk]: { worldview: "雾中旧港" }
    },
    {
      [bookU16]: { worldview: "风雪边城" },
      [bookGbk]: { worldview: "雾中旧港" }
    }
  );

  const outU16 = readFileSync(join(dirU16, coreMod.CREATION_FILES.bible), "utf8");
  assert.equal(outU16.includes("\uFFFD"), false, "UTF-16LE bible must have no replacement char");
  assert.ok(outU16.includes("手写内容：北境钟声与旧石碑。"));
  assert.ok(outU16.includes("风雪边城"));

  const outGbk = readFileSync(join(dirGbk, coreMod.CREATION_FILES.bible), "utf8");
  assert.equal(outGbk.includes("\uFFFD"), false, "GBK bible must have no replacement char");
  assert.ok(outGbk.includes("# 你好"));
  assert.ok(outGbk.includes("世界。"));
  assert.ok(outGbk.includes("雾中旧港"));
});

test("Group 2.5 (#20): nextFreeChapterFile returns unmodified name on missing directory (ENOENT)", () => {
  const missingDir = join(tempRoot, "does-not-exist-dir", "book");
  assert.equal(coreMod.nextFreeChapterFile(missingDir, "第01章 初遇.md"), "第01章 初遇.md");
  assert.equal(coreMod.nextFreeChapterFile(missingDir, "01-序幕.md"), "01-序幕.md");
  assert.equal(coreMod.nextFreeChapterFile(missingDir, "番外.md"), "番外.md");
});

test("Group 2.6 (#23): packs.js detects custom duplicate id (firstWins + warning), overrides builtin cleanly, and handles filename !== id.json", async () => {
  const root = makeCaseDir("packs-dup-alias");
  const pDir = packsMod.packsDir(root);
  await mkdir(pDir, { recursive: true });

  // 1) custom-vs-custom 重复 ID：按文件名排序先来者胜出 + 产生告警
  writeFileSync(
    join(pDir, "aaa-first.json"),
    JSON.stringify({ id: "dup-custom", name: "先到自定义包", bannedWords: ["词甲"] }),
    "utf8"
  );
  writeFileSync(
    join(pDir, "bbb-second.json"),
    JSON.stringify({ id: "dup-custom", name: "后到自定义包", bannedWords: ["词乙"] }),
    "utf8"
  );

  // 2) 自定义覆盖内置 ID（如 eastern-xianxia）不误报成自定义内部重复
  writeFileSync(
    join(pDir, "override-xianxia.json"),
    JSON.stringify({ id: "eastern-xianxia", name: "覆写修仙包", baseCulture: "eastern", bannedWords: ["魔杖"] }),
    "utf8"
  );

  // 3) 文件名 !== <id>.json 的自定义包，验证 parsePackInput / saveCustomPack(overwrite) / deleteCustomPack
  writeFileSync(
    join(pDir, "custom-alias-file.json"),
    JSON.stringify({ id: "alias-pack-id", name: "异名旧包", bannedWords: ["旧禁词"] }),
    "utf8"
  );

  packsMod.invalidatePackCache(root);
  const listed = packsMod.listPacks(root);
  const dupWarn = listed.warnings.find((w) => w.id === "dup-custom" && w.file === "bbb-second.json");
  assert.ok(dupWarn, "duplicate custom pack id must emit warning");
  assert.match(dupWarn.reason, /重复的自定义题材包 ID/);
  assert.equal(packsMod.loadPack("dup-custom", root)?.name, "先到自定义包");

  const overridden = packsMod.loadPack("eastern-xianxia", root);
  assert.equal(overridden?.source, "custom");
  assert.equal(overridden?.name, "覆写修仙包");
  assert.equal(listed.warnings.some((w) => w.id === "eastern-xianxia" && /重复/.test(w.reason)), false);

  const parsed = packsMod.parsePackInput({ id: "alias-pack-id", name: "异名新包" }, { root });
  assert.equal(parsed.ok, true);
  assert.equal(parsed.conflict.existsCustom, true, "parsePackInput must detect conflict on non-<id>.json custom file");

  const noOverwrite = await packsMod.saveCustomPack(root, { id: "alias-pack-id", name: "异名新包" }, { overwrite: false });
  assert.equal(noOverwrite.ok, false);
  assert.equal(noOverwrite.status, 409);
  assert.equal(noOverwrite.code, "PACK_EXISTS");

  const overwritten = await packsMod.saveCustomPack(
    root,
    { id: "alias-pack-id", name: "异名新包", bannedWords: ["新禁词"] },
    { overwrite: true }
  );
  assert.equal(overwritten.ok, true);
  assert.equal(overwritten.file.endsWith("custom-alias-file.json"), true);
  assert.equal(existsSync(join(pDir, "alias-pack-id.json")), false);
  assert.equal(packsMod.loadPack("alias-pack-id", root)?.name, "异名新包");

  const deleted = await packsMod.deleteCustomPack(root, "alias-pack-id");
  assert.equal(deleted.ok, true);
  assert.equal(deleted.deleted, "alias-pack-id");
  assert.equal(existsSync(join(pDir, "custom-alias-file.json")), false);
  assert.equal(packsMod.loadPack("alias-pack-id", root), null);
});

// ═════════════════════════════════════════════════════════════════════════════
// Group 3 — Tools Layer & System Routes (#8–#11, #14, #15, #35, #36, #38)
// ═════════════════════════════════════════════════════════════════════════════

test("Group 3.1 (#8): pruneAnalysisReports kind='keywords' deletes only <book>-keywords-<12hex>.json", async () => {
  const dir = makeCaseDir("prune-keywords");
  const book = "长篇";
  const baseSec = 1_700_000_000;

  for (let i = 1; i <= 22; i += 1) {
    const hex = i.toString(16).padStart(12, "0");
    const f = join(dir, `${book}-keywords-${hex}.json`);
    writeFileSync(f, JSON.stringify({ i }), "utf8");
    utimesSync(f, baseSec + i, baseSec + i);
  }
  const decoySamePrefix = join(dir, `${book}-keywords-other-abcdef123456.json`);
  const decoyOtherBook = join(dir, "他书-keywords-abcdef123456.json");
  const decoyFull = join(dir, `${book}-full.json`);
  for (const f of [decoySamePrefix, decoyOtherBook, decoyFull]) {
    writeFileSync(f, "{}", "utf8");
    utimesSync(f, baseSec - 100, baseSec - 100);
  }

  await sharedToolsMod.pruneAnalysisReports(dir, book, "keywords");

  const remaining = readdirSync(dir);
  const kwFiles = remaining.filter((n) => n.startsWith(`${book}-keywords-`) && /^keywords-[0-9a-f]{12}\.json$/.test(n.slice(book.length + 1)));
  assert.equal(kwFiles.length, 20, "must retain exactly 20 newest keyword reports");
  assert.equal(existsSync(join(dir, `${book}-keywords-000000000001.json`)), false);
  assert.equal(existsSync(join(dir, `${book}-keywords-000000000002.json`)), false);
  assert.equal(existsSync(decoySamePrefix), true, "must spare <book>-keywords-other-abcdef123456.json");
  assert.equal(existsSync(decoyOtherBook), true);
  assert.equal(existsSync(decoyFull), true);
});

test("Group 3.2 (#9): novel_delete_book apply without keys on nonexistent book throws 没找到《...》", async () => {
  const root = makeCaseDir("del-missing-book");
  await mkdir(join(root, "novels"), { recursive: true });
  const { tools, exec } = createToolsForRoot(root);
  const delTool = tools.get("novel_delete_book");

  await assert.rejects(
    () => delTool.execute({ action: "apply", book: "根本不存在的书", root }, exec),
    (err) => {
      assert.match(err.message, /没找到《根本不存在的书》/);
      assert.equal(/参数 "keys"/.test(err.message), false);
      return true;
    }
  );
});

test("Group 3.3 (#10): novel_import apply locks in .novel-writer/ (never in novels/<book>/) and concurrent calls never overwrite existing chapters", async () => {
  const root = makeCaseDir("import-lock");
  const book = "并发导入书";
  const destBookDir = join(root, "novels", book);
  const srcA = join(root, "src-a");
  const srcB = join(root, "src-b");
  await mkdir(destBookDir, { recursive: true });
  await mkdir(srcA, { recursive: true });
  await mkdir(srcB, { recursive: true });
  await writeFile(join(destBookDir, "第01章.md"), "既有第1章正文", "utf8");
  await writeFile(join(srcA, "第01章.md"), "导入A正文", "utf8");
  await writeFile(join(srcB, "第01章.md"), "导入B正文", "utf8");

  let lockCreatedInBookDir = false;
  const watcher = watch(destBookDir, (_ev, name) => {
    if (typeof name === "string" && name.endsWith(".lock")) lockCreatedInBookDir = true;
  });

  const { tools, exec } = createToolsForRoot(root);
  const importTool = tools.get("novel_import");
  try {
    const [resA, resB] = await Promise.all([
      importTool.execute({ src: srcA, mode: "apply", book, root }, exec),
      importTool.execute({ src: srcB, mode: "apply", book, root }, exec)
    ]);
    assert.equal(resA.imported.length, 1);
    assert.equal(resB.imported.length, 1);
    assert.notEqual(resA.imported[0].file, "第01章.md");
    assert.notEqual(resB.imported[0].file, "第01章.md");
    assert.notEqual(resA.imported[0].file, resB.imported[0].file);
  } finally {
    watcher.close();
  }

  assert.equal(lockCreatedInBookDir, false, "must never create .lock inside novels/<book>/");
  assert.equal(readFileSync(join(destBookDir, "第01章.md"), "utf8"), "既有第1章正文");
  assert.equal(readdirSync(destBookDir).some((n) => n.endsWith(".lock")), false);
});

test("Group 3.4 (#11): novel_lexicon update clears fields with '', clears priority, rejects blank newTerm & 0-field update, checks missing term first", async () => {
  const root = makeCaseDir("lexicon-update");
  const book = "词表书";
  const { tools, exec } = createToolsForRoot(root);
  const lexTool = tools.get("novel_lexicon");

  await lexTool.execute({
    action: "add",
    book,
    terms: [{ term: "玄铁剑", kind: "道具", scene: "夜战", note: "重兵器", priority: "high" }],
    root
  }, exec);

  // 空串清空 kind/scene/note，"normal" 清空 priority
  const cleared1 = await lexTool.execute({
    action: "update",
    book,
    term: "玄铁剑",
    kind: "",
    scene: "",
    note: "",
    priority: "normal",
    root
  }, exec);
  const entry1 = cleared1.entries.find((e) => e.term === "玄铁剑");
  assert.equal(entry1.kind, void 0);
  assert.equal(entry1.scene, void 0);
  assert.equal(entry1.note, void 0);
  assert.equal(entry1.priority, void 0);

  // priority 设 high 后再用 "" 清空
  await lexTool.execute({ action: "update", book, term: "玄铁剑", priority: "high", root }, exec);
  const cleared2 = await lexTool.execute({ action: "update", book, term: "玄铁剑", priority: "", root }, exec);
  assert.equal(cleared2.entries.find((e) => e.term === "玄铁剑").priority, void 0);

  // 拒绝空白 newTerm
  await assert.rejects(
    () => lexTool.execute({ action: "update", book, term: "玄铁剑", newTerm: "   ", root }, exec),
    /未通过规范化/
  );

  // 拒绝 0 字段更新
  await assert.rejects(
    () => lexTool.execute({ action: "update", book, term: "玄铁剑", root }, exec),
    /至少需要提供一个要修改的字段/
  );

  // 即使 0 字段或空白 newTerm，也必须先检查词条是否存在
  await assert.rejects(
    () => lexTool.execute({ action: "update", book, term: "不存在词条", newTerm: "   ", root }, exec),
    /词表中找不到词条/
  );
  await assert.rejects(
    () => lexTool.execute({ action: "update", book, term: "不存在词条", root }, exec),
    /词表中找不到词条/
  );
});

test("Group 3.5 (#14): novel_settings update ignores day on character, validates and writes day on timeline", async () => {
  const root = makeCaseDir("settings-day");
  const book = "设定书";
  const { tools, exec } = createToolsForRoot(root);
  const settingsTool = tools.get("novel_settings");

  await settingsTool.execute({ book, category: "character", action: "add", name: "林风", traits: "冷静", root }, exec);
  const charUpd = await settingsTool.execute({
    book,
    category: "character",
    action: "update",
    name: "林风",
    day: "   ",
    traits: "沉稳",
    root
  }, exec);
  assert.equal(charUpd.characters[0].traits, "沉稳");
  assert.equal(charUpd.characters[0].day, void 0, "character update must ignore day field");

  await settingsTool.execute({ book, category: "timeline", action: "add", day: "第一日", event: "入城", root }, exec);
  await assert.rejects(
    () => settingsTool.execute({ book, category: "timeline", action: "update", name: "第一日", day: "   ", root }, exec),
    /day 不能为空/
  );
  const tlUpd = await settingsTool.execute({
    book,
    category: "timeline",
    action: "update",
    name: "第一日",
    day: " 第二日 ",
    root
  }, exec);
  assert.equal(tlUpd.timeline[0].day, "第二日");
  assert.equal(tlUpd.timeline[0].name, "第二日");
});

test("Group 3.6 (#15): novel_continuity_check parses 中文小数(三点五万/二点五亿), trims 重点五万->五万, and ignores 一点钟/三点半/一点五", async () => {
  const root = makeCaseDir("continuity-numbers");
  const book = "数字口径书";
  await mkdir(join(root, "novels", book), { recursive: true });
  await writeFile(
    join(root, "novels", book, "第01章.md"),
    "库房里有银票三点五万两，铜钱二点五亿文，重点五万军饷单独造册。\n",
    "utf8"
  );
  await writeFile(
    join(root, "novels", book, "第02章.md"),
    "账本却写着3.5万两银票，2.5亿文铜钱，外加5万军饷；约定一点钟动身、三点半汇合，速度一点五倍。\n",
    "utf8"
  );

  const { tools, exec } = createToolsForRoot(root);
  const continuityTool = tools.get("novel_continuity_check");
  const res = await continuityTool.execute({ book, root }, exec);
  const numCands = res.candidates.filter((c) => c.type === "数字口径").map((c) => c.detail);

  assert.ok(numCands.some((d) => d.includes("「三点五万」") && d.includes("「3.5万」")), "3.5万 must match 三点五万");
  assert.equal(numCands.some((d) => d.includes("「三点五万」") && d.includes("「5万」")), false, "三点五万 must not collide with 「5万」");
  assert.ok(numCands.some((d) => d.includes("「二点五亿」") && d.includes("「2.5亿」")), "2.5亿 must match 二点五亿");
  assert.ok(numCands.some((d) => d.includes("「五万」") && d.includes("「5万」")), "重点五万 must extract 五万 matching 5万");
  assert.equal(numCands.some((d) => d.includes("重点五万")), false, "must not include prefix character 重/点");
  for (const ignored of ["一点钟", "三点半", "一点五"]) {
    assert.equal(numCands.some((d) => d.includes(ignored)), false, `must ignore ${ignored}`);
  }

  // 独立对照：三点五万 vs 5万 不碰撞；仅有时间词与无单位小数 vs 1万/3.5万/1.5万 -> 零数字口径碰撞
  const book2 = "时间忽略书";
  await mkdir(join(root, "novels", book2), { recursive: true });
  await writeFile(join(root, "novels", book2, "第01章.md"), "库房三点五万两；一行人一点钟出发，三点半停脚，步速约一点五。\n", "utf8");
  await writeFile(join(root, "novels", book2, "第02章.md"), "库里拨款5万两；另计1万、1.5万。\n", "utf8");
  const res2 = await continuityTool.execute({ book: book2, root }, exec);
  assert.equal(res2.candidates.filter((c) => c.type === "数字口径").length, 0);
});

test("Group 3.7 (#35/#36/#38): MCP relative src resolves under --root, POST metric-caliber enforces loopback even with allowLanState, startWebUiServer forwards post-listen error", async () => {
  // #35: spawn mcp/server.mjs --root <tmpRoot> --allow-external-src while cwd is elsewhere
  const mcpRoot = makeCaseDir("mcp-root");
  const otherCwd = makeCaseDir("mcp-other-cwd");
  await mkdir(join(mcpRoot, "incoming"), { recursive: true });
  await writeFile(join(mcpRoot, "incoming", "试导入书-第01章.md"), "这是一段用于测试相对路径导入的正文。\n", "utf8");

  const rpcResponses = await new Promise((resolveRun, rejectRun) => {
    const child = spawn(
      process.execPath,
      [join(REPO_ROOT, "mcp", "server.mjs"), "--root", mcpRoot, "--allow-external-src"],
      {
        cwd: otherCwd,
        env: {
          ...process.env,
          DSH_HOME: tempDshHome,
          DSH_NOVEL_WRITER_STATE: join(tempDshHome, "state.json")
        },
        stdio: ["pipe", "pipe", "pipe"]
      }
    );
    const timer = setTimeout(() => {
      child.kill();
      rejectRun(new Error("MCP server timed out"));
    }, 20_000);

    let stdoutBuf = "";
    let stderrBuf = "";
    const parsed = [];
    child.stderr.on("data", (d) => { stderrBuf += String(d); });
    child.stdout.on("data", (d) => {
      stdoutBuf += String(d);
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        parsed.push(JSON.parse(line));
      }
      if (parsed.some((m) => m.id === 2)) {
        child.stdin.end();
      }
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      rejectRun(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        rejectRun(new Error(`MCP server exited ${code}: ${stderrBuf}`));
      } else {
        resolveRun(parsed);
      }
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "v831-test", version: "1.0" } }
      }) + "\n"
    );
    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "novel_import", arguments: { src: "incoming", mode: "scan" } }
      }) + "\n"
    );
  });

  const callRes = rpcResponses.find((m) => m.id === 2);
  assert.ok(callRes && !callRes.error, "tools/call must succeed");
  assert.equal(callRes.result?.isError, void 0);
  const textOut = callRes.result?.content?.[0]?.text ?? "";
  assert.match(textOut, /试导入书/);
  assert.match(textOut, /试导入书-第01章\.md/);

  // #36: POST /api/dsh-novel-writer/metric-caliber with allowLanState:true rejects non-loopback 403 and accepts 127.0.0.1 200
  const uiRoot = makeCaseDir("caliber-lan");
  await mkdir(join(uiRoot, "novels"), { recursive: true });
  const routes = systemToolsMod.buildUiRoutes({ root: uiRoot, allowLanState: true });
  const caliberRoute = routes.find((r) => r.path === "/api/dsh-novel-writer/metric-caliber");
  assert.ok(caliberRoute, "metric-caliber route must exist");

  const lanGet = makeHttpMocks({
    method: "GET",
    url: "/api/dsh-novel-writer/metric-caliber",
    headers: { host: "192.168.1.50:3847" },
    remoteAddress: "192.168.1.50"
  });
  await caliberRoute.handler(lanGet.req, lanGet.res);
  assert.equal(lanGet.res.status, 200, "GET metric-caliber allows LAN when allowLanState=true");

  const lanPost = makeHttpMocks({
    method: "POST",
    url: "/api/dsh-novel-writer/metric-caliber",
    headers: { host: "192.168.1.50:3847", "content-type": "application/json" },
    remoteAddress: "192.168.1.50",
    body: { action: "rebuild" }
  });
  await caliberRoute.handler(lanPost.req, lanPost.res);
  assert.equal(lanPost.res.status, 403, "POST metric-caliber must reject non-loopback IP with 403");

  const localPost = makeHttpMocks({
    method: "POST",
    url: "/api/dsh-novel-writer/metric-caliber",
    headers: { host: "127.0.0.1:3847", "content-type": "application/json" },
    remoteAddress: "127.0.0.1",
    body: { action: "rebuild" }
  });
  await caliberRoute.handler(localPost.req, localPost.res);
  assert.equal(localPost.res.status, 200);
  assert.equal(JSON.parse(localPost.res.body).ok, true);

  // #38: startWebUiServer forwards post-listen error event to onError without crashing
  const forwardedErrors = [];
  const srv = await webUiMod.startWebUiServer({
    root: uiRoot,
    port: 0,
    onError(err) {
      forwardedErrors.push(err);
    }
  });
  try {
    srv.server.emit("error", new Error("post-listen-boom"));
    assert.equal(forwardedErrors.length, 1);
    assert.equal(forwardedErrors[0].message, "post-listen-boom");
  } finally {
    await srv.close();
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// Group 4 — Style Metrics, Cadence, Vibe Cache, Explicit, Fixplan, Audit, Slop & Client UI
// (#24–#30, #33, #34, #39–#41)
// ═════════════════════════════════════════════════════════════════════════════

test("Group 4.1 (#24): measureDialogueRatio handles unclosed quote + narrative, GB/T 15834 multi-para quotes, and hugeUnclosed O(N) < 500ms", () => {
  const unclosedPlusNarration = [
    "“先说一句没闭合的开头",
    "窗外夜雨落个不停，他沿着石阶慢步走回厢房，把潮湿的外袍搭在木架上，又拨亮了桌角那盏铜油灯。",
    "茶壶里的水已经凉透，他重新添了炭块，听着屋檐雨声一滴滴敲在青石板上，思绪顺着白天的账册一条条往下捋。",
    "他说：“走吧。”"
  ].join("\n");
  const ratioLow = styleMetricsMod.measureDialogueRatio(unclosedPlusNarration);
  assert.ok(ratioLow < 0.15, `expected low dialogueRatio when unclosed quote aborts before narration, got ${ratioLow}`);
  assert.equal(styleMetricsMod.classifyChapterScene(unclosedPlusNarration).band, "narrative");

  const gbMultiPara = [
    "“第一段对白只用前引号开头，并不在这里收口，继续往下交代前因。",
    "“第二段对白同样以左引号开头，接着补充方才未说完的缘由。",
    "“第三段对白在末尾才落上右引号，整段多自然段引用正式结束。”"
  ].join("\n");
  const gbRatio = styleMetricsMod.measureDialogueRatio(gbMultiPara);
  assert.ok(gbRatio > 0.85, `GB/T 15834 closed multi-para dialogue should count cleanly, got ${gbRatio}`);

  const gbUnclosed = [
    "“第一段对白只用前引号开头。",
    "“第二段同样一直没有闭合引号。"
  ].join("\n");
  assert.equal(styleMetricsMod.measureDialogueRatio(gbUnclosed), 0);

  const hugeUnclosed = "“" + "夜雨落在石阶上。".repeat(12_000);
  const t0 = performance.now();
  const hugeRatio = styleMetricsMod.measureDialogueRatio(hugeUnclosed);
  const elapsed = performance.now() - t0;
  assert.equal(hugeRatio, 0);
  assert.ok(elapsed < 500, `hugeUnclosed took ${elapsed.toFixed(1)}ms (must be <500ms)`);
});

test("Group 4.2 (#25–#28): scanCadenceMonotony handles ……/；, mid-para unclosed “, line-scoped \", emoji surrogate safety, and \\n\\n vs >=2 blanks/headings/dialogue", () => {
  // #25a: …… 识别为 "ellipsis"，且不与 。 混成三连
  const ellipsisTriple = [
    "他站在巷口石阶边，盯着湿漉漉的瓦檐没动……",
    "他提着半旧铜油灯，顺着墙根慢慢往里走……",
    "他靠在斑驳木门旁，听着屋里茶盏落桌响……"
  ].join("\n");
  assert.equal(diagnoseMod.scanCadenceMonotony(ellipsisTriple).triples.length, 1);

  const mixedEnd = [
    "他站在巷口石阶边，盯着湿漉漉的瓦檐没动。",
    "他提着半旧铜油灯，顺着墙根慢慢往里走。",
    "他靠在斑驳木门旁，听着屋里茶盏落桌响……"
  ].join("\n");
  assert.equal(diagnoseMod.scanCadenceMonotony(mixedEnd).triples.length, 0);

  // #25b: ； 保持句内不切句（每句 1 逗号 + 1 分号，不拆成 6 个短碎片）
  const semiTriple = [
    "他站在巷口石阶边，盯着湿漉漉的瓦檐；风吹冷了檐角。",
    "他提着半旧铜油灯，顺着墙根慢慢往里；雨滴敲着青砖。",
    "他靠在斑驳木门旁，听着屋里茶盏落桌；灯影摇晃不定。"
  ].join("\n");
  assert.equal(diagnoseMod.scanCadenceMonotony(semiTriple).triples.length, 1);

  // #26a: 段中未闭合 “ 仅静音引号之后内容，保留前面旁白三连检测
  const midParaUnclosed = [
    ...TRIPLE_SAME_START,
    "他忽然抬起头低声说道：“这段未闭合的台词里有甲、乙、丙、丁、戊五个字词"
  ].join("\n");
  const midRes = diagnoseMod.scanCadenceMonotony(midParaUnclosed);
  assert.equal(midRes.triples.length, 1, "prior narrative triples must stay active before mid-para unclosed quote");
  assert.equal(midRes.denseEnums.length, 0, "unclosed quote tail must mute denseEnums inside it");

  // #26b: ASCII " 引号仅限单行，不跨行泄漏到下一行旁白
  const asciiLineScoped = [
    '他忽然开口说："这句半角引号没闭合而且有东、南、西、北、中五个方位词',
    ...TRIPLE_SAME_START
  ].join("\n");
  const asciiRes = diagnoseMod.scanCadenceMonotony(asciiLineScoped);
  assert.equal(asciiRes.denseEnums.length, 0, "unclosed line-scoped ASCII quote must mute line 1 enum");
  assert.equal(asciiRes.triples.length, 1, "line-scoped ASCII quote must not leak into lines 2-4");

  // #27: truncateCodePoints 对 emoji 代理对安全，不产生孤立代理码元
  const emoji79 = "长案上摆着" + "物".repeat(30) + "😀" + "青铜香炉、描金漆盒、素面玉圭、铁皮账匣、灰布麻袋，积满屋角。";
  const padClause = "他清点着" + "甲".repeat(75) + "😀" + "乙、丙、丁、戊、己。";
  const emojiRes = diagnoseMod.scanCadenceMonotony(padClause + "\n" + emoji79);
  assert.ok(emojiRes.denseEnums.length >= 1);
  for (const item of emojiRes.denseEnums) {
    assert.ok([...item.clause].length <= 80);
    assert.equal(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(item.clause),
      false,
      "clause must not contain lone surrogates"
    );
  }
  const emojiTripleInput = [
    "他清点着" + "甲".repeat(30) + "😀" + "，盯着长案边铜锁没动。",
    "他提着灯" + "乙".repeat(30) + "😀" + "，顺着墙根往里走去。",
    "他靠在门" + "丙".repeat(30) + "😀" + "，听着茶盏落桌的响声。"
  ].join("\n");
  const emojiTripleRes = diagnoseMod.scanCadenceMonotony(emojiTripleInput);
  assert.equal(emojiTripleRes.triples.length, 1);
  assert.ok([...emojiTripleRes.triples[0].excerpt].length <= 80);
  assert.equal(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(emojiTripleRes.triples[0].excerpt),
    false,
    "triple excerpt must not contain lone surrogates"
  );

  // #28: \n\n 单空行段间跨段三连命中；>=2 空行 / 标题行 / 对白行打断
  assert.equal(diagnoseMod.scanCadenceMonotony(TRIPLE_SAME_START.join("\n\n")).triples.length, 1);
  assert.equal(
    diagnoseMod.scanCadenceMonotony(`${TRIPLE_SAME_START[0]}\n\n\n${TRIPLE_SAME_START[1]}\n${TRIPLE_SAME_START[2]}`).triples.length,
    0
  );
  assert.equal(
    diagnoseMod.scanCadenceMonotony(`${TRIPLE_SAME_START[0]}\n## 小节\n${TRIPLE_SAME_START[1]}\n${TRIPLE_SAME_START[2]}`).triples.length,
    0
  );
  assert.equal(
    diagnoseMod.scanCadenceMonotony(`${TRIPLE_SAME_START[0]}\n“走吧，别耽搁了。”\n${TRIPLE_SAME_START[1]}\n${TRIPLE_SAME_START[2]}`).triples.length,
    0
  );
});

test("Group 4.3 (#29): semanticStyleDistances deletes corrupt SQLite analysis_cache row when !readOnly and keeps DB untouched when readOnly", async () => {
  const root = makeCaseDir("vibe-sqlite-corrupt");
  const book = "缓存损坏书";
  const text = "测试正文片段。";
  const chunks = [{ text }];
  const embGood = createMockEmbedding(4);
  const fp = embGood.fingerprint(chunks);
  const cacheKey = "styleproto:" + book;

  const seedCorrupt = () => {
    dbMod.writeAnalysisCache(root, {
      cache_key: cacheKey,
      kind: "styleproto",
      book,
      fingerprint: fp,
      caliber: "v7.1.0",
      payload: {
        model: "mock-v831-model",
        dim: 2,
        fp,
        bookVecs: [[1, 0]]
      }
    });
  };

  // 1) readOnly=true 时必须保留原损坏行、绝不删改 DB
  seedCorrupt();
  const roOut = await vibeMod.semanticStyleDistances(text, embGood, { root, book, readOnly: true });
  assert.equal(roOut.reason, "ok");
  const afterRo = dbMod.readAnalysisCache(root, cacheKey, { readOnly: true });
  assert.equal(afterRo?.payload?.dim, 2, "readOnly=true must leave corrupt SQLite row untouched");

  // 2) !readOnly 时先删除损坏行（即使段落嵌入失败未能重写，损坏行也已被清除）
  const embFailChunks = createMockEmbedding(4, { failChunks: true });
  const rwFailOut = await vibeMod.semanticStyleDistances(text, embFailChunks, { root, book, readOnly: false });
  assert.equal(rwFailOut.reason, "chunk-embed-failed");
  assert.equal(
    dbMod.readAnalysisCache(root, cacheKey, { readOnly: true }),
    null,
    "!readOnly must delete corrupt analysis_cache row"
  );

  // 3) !readOnly 且嵌入成功时：删旧损坏行并写回合法 dim=4 缓存
  seedCorrupt();
  const rwOkOut = await vibeMod.semanticStyleDistances(text, embGood, { root, book, readOnly: false });
  assert.equal(rwOkOut.reason, "ok");
  const afterRw = dbMod.readAnalysisCache(root, cacheKey, { readOnly: true });
  assert.equal(afterRw?.payload?.dim, 4);
  assert.equal(afterRw?.payload?.bookVecs?.[0]?.length, 4);
});

test("Group 4.4 (#30): explicit.js skipPhrase matches '他略过了这一段。' and ignores normal verbs", () => {
  const hit = explicitMod.measureExplicitness("他略过了这一段。");
  assert.equal(hit.softening.total, 1);
  assert.equal(hit.softening.items[0].id, "skipPhrase");

  const clean = explicitMod.measureExplicitness("她跳过水洼，心跳跳过一拍，目光略过众人。");
  assert.equal(clean.softening.total, 0);
  assert.deepEqual(clean.softening.items, []);
});

test("Group 4.5 (#33/#34): verifyFixPlan preserves pending + exemption note when baseline later exempts cadence; audit brief/verify enforce 1..N range", async () => {
  // #33: verifyFixPlan 在基线后续变化导致 cadence 被豁免时，旧项保持 pending（绝不标 resolved）并附豁免备注
  const root = makeCaseDir("fixplan-cadence-exempt");
  const book = "文风变化书";
  const dir = join(root, "novels", book);
  await mkdir(dir, { recursive: true });

  const cleanBody =
    "夜雨停在三更前。陈默拉开门闩，廊下石阶还湿着，风从院角竹林里吹过来。他拎起竹篮去灶房添了两勺凉水，又顺手把铁壶坐到余烬上，等水汽慢慢顶起壶盖。灶膛里的炭火还带着余温，茶碗边沿已经干透了。\n";
  for (let i = 1; i <= 3; i += 1) {
    await writeFile(join(dir, `第0${i}章.md`), cleanBody, "utf8");
  }
  const targetBody = [
    ...TRIPLE_SAME_START,
    "",
    DENSE_ENUM_1,
    "",
    DENSE_ENUM_2
  ].join("\n");
  await writeFile(join(dir, "第04章.md"), targetBody, "utf8");

  const plan = await fixplanMod.buildFixPlan(root, book, 4);
  const tripleItem = plan.items.find((it) => it.type === "句式单调" && it.current.startsWith("类型：cadence_triple"));
  const enumItem = plan.items.find((it) => it.type === "句式单调" && it.current.startsWith("类型：cadence_enum"));
  assert.ok(tripleItem && enumItem, "initial plan must flag both cadence_triple and cadence_enum");

  // 基线后续更新为本身高频写三连同构 + 顿号并列 → 触发作者文风豁免
  const exemptBase = [
    ...TRIPLE_SAME_START,
    "",
    DENSE_ENUM_1,
    "",
    DENSE_ENUM_2
  ].join("\n");
  for (let i = 1; i <= 3; i += 1) {
    await writeFile(join(dir, `第0${i}章.md`), exemptBase, "utf8");
  }

  const verified = await fixplanMod.verifyFixPlan(root, book, 4);
  const vTriple = verified.checked.find((c) => c.id === tripleItem.id);
  const vEnum = verified.checked.find((c) => c.id === enumItem.id);
  assert.equal(vTriple?.status, "pending");
  assert.equal(vEnum?.status, "pending");
  assert.match(vTriple?.detail ?? "", /已按作者文风豁免/);
  assert.match(vEnum?.detail ?? "", /已按作者文风豁免/);
  assert.match(verified.summary, /句式同构检查已按作者文风豁免/);
  assert.match(verified.summary, /密集并列检查已按作者文风豁免/);

  // #34: buildAuditBrief 说明 1..N 范围，verifyAuditClaims 拒收越界行号 99
  const text3 = "第一行正文。\n第二行正文。\n第三行正文。";
  const built = auditMod.buildAuditBrief({ book: "审计书", file: "第01章.md", chapterNumber: 1, chapterText: text3 });
  assert.match(built.brief, /1\.\.3 范围内的行号错但原文确实在正文里：会自动修正行号/);
  assert.match(built.brief, /行号越界（<1 或 >3）或非整数直接判废/);
  assert.equal(built.protocol.claimFields.line.min, 1);
  assert.equal(built.protocol.claimFields.line.max, 3);

  const verifiedClaims = auditMod.verifyAuditClaims({
    text: text3,
    claims: [{ contract: "plot", line: 99, text: "第一行正文。", why: "行号越界" }]
  });
  assert.equal(verifiedClaims.accepted.length, 0);
  assert.equal(verifiedClaims.corrected.length, 0);
  assert.equal(verifiedClaims.rejected.length, 1);
  assert.equal(verifiedClaims.rejected[0].line, 99);
  assert.match(verifiedClaims.rejected[0].reason, /行号或原文缺失/);
});

test("Group 4.6 (#41): slop ai_ese '当…时' word-formation guards spare 当地村民/适当/当作 and match 当地面/当局势", () => {
  for (const safeLine of [
    "当地村民看到他时，纷纷停下了手里的活计。",
    "他适当放缓语速时，屋里几人都松了口气。",
    "把碎银当作盘缠时，他就已经算好了脚程。"
  ]) {
    const res = slopMod.scanSlop(safeLine);
    assert.equal(res.hits.filter((h) => h.category === "ai_ese").length, 0, `unexpected ai_ese hit on: ${safeLine}`);
  }

  for (const slopLine of [
    "当地面震动时，所有人都握紧了手里的兵器。",
    "当局势恶化时，城门早就提前落下了铁闸。"
  ]) {
    const res = slopMod.scanSlop(slopLine);
    assert.ok(res.hits.some((h) => h.category === "ai_ese"), `expected ai_ese hit on: ${slopLine}`);
  }
});

test("Group 4.7 (#39/#40): client/controller/diagnose.js & client/views/diagnose.js drive draft/audit state transitions, validation, and disabled props", async () => {
  // 校验构建产物与 client/ 源码完全一致
  execFileSync(process.execPath, [join(REPO_ROOT, "tools", "build-client.mjs"), "--check"], {
    cwd: REPO_ROOT,
    stdio: ["ignore", "pipe", "pipe"]
  });

  // 在隔离 vm 上下文中直接加载执行 client 源模块（不污染 globalThis）
  const zhSrc = readRepo("client/i18n/zh.js");
  const enSrc = readRepo("client/i18n/en.js");
  const i18nIndexSrc = readRepo("client/i18n/index.js");
  const httpSrc = readRepo("client/core/http.js");
  const diagCtrlSrc = readRepo("client/controller/diagnose.js");
  const diagViewSrc = readRepo("client/views/diagnose.js");

  const fetchCalls = [];
  const createSandbox = (initialState = {}) => {
    const state = {
      diag: null,
      diagDays: "7",
      diagBusy: false,
      diagErr: false,
      diagManual: false,
      caliber: null,
      caliberBusy: false,
      caliberMsg: "",
      auditBusy: false,
      auditMsg: "",
      auditErr: false,
      auditBook: "",
      auditBooks: [],
      auditChapter: "",
      auditClaims: "",
      auditResult: null,
      draftBook: "",
      draftChapter: "",
      draftBusy: false,
      draftMsg: "",
      draftErr: false,
      draftPeek: null,
      ...initialState
    };
    const sandbox = {
      document: { documentElement: { lang: "zh" } },
      localeId: "zh",
      reportReqId: 0,
      fetch: (url, init) => {
        fetchCalls.push({ url: String(url), init: init || {} });
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true }) });
      },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      navigator: undefined,
      AbortController,
      AbortSignal,
      setTimeout,
      clearTimeout,
      URLSearchParams,
      NW_UI: {
        SegmentedControl: function SegmentedControlStub() { return null; }
      },
      GroupCard(_el, _el2, _t, _ui, opts) {
        return { type: "GroupCard", props: opts || {}, children: Array.isArray(opts?.children) ? opts.children : [] };
      },
      PreferenceRow(_el, _el2, _t, _ui, _icons, opts) {
        return { type: "PreferenceRow", props: opts || {}, children: opts?.trailing ? [opts.trailing] : [] };
      },
      RowDivider() {
        return { type: "RowDivider", props: {}, children: [] };
      },
      SelectMenu: function SelectMenuStub() { return null; },
      nwIconEls: () => ({})
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(
      `${zhSrc}\n${enSrc}\n${i18nIndexSrc}\n${httpSrc}\n${diagCtrlSrc}\n${diagViewSrc}`,
      ctx
    );

    const api = {
      getSnapshot: () => state,
      set: (patch) => { Object.assign(state, patch); },
      closeAllSelects: () => {},
      deleteClose: () => {},
      loadLexicon: () => {},
      loadBaseline: () => {},
      loadPacks: () => {},
      trashLoad: () => {}
    };
    ctx.attachDiagnoseController(api);

    const el = (type, props, ...children) => ({
      type,
      props: props || {},
      children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && typeof c !== "boolean")
    });
    const renderView = () => ctx.renderDiagnoseView({ el, state, props: { controller: api } });
    return { api, state, renderView, t: ctx.t };
  };

  const { api, state, renderView, t } = createSandbox();

  // #39: setDraftChapter 保留列表模式下的 draftPeek.items，仅在单章片段预览时清掉 draftPeek
  api.set({ draftPeek: { ok: true, items: [{ file: "第01章__draft.md", chapterKey: "第01章", bytes: 12 }] }, draftBusy: true, draftMsg: "old", draftErr: true });
  const reqBeforeDraft = api.draftReqId;
  api.setDraftChapter("第02章");
  assert.equal(api.draftReqId, reqBeforeDraft + 1);
  assert.equal(state.draftChapter, "第02章");
  assert.equal(state.draftBusy, false);
  assert.equal(state.draftMsg, "");
  assert.equal(state.draftErr, false);
  assert.ok(Array.isArray(state.draftPeek?.items), "setDraftChapter must preserve mirror list items");

  api.set({ draftPeek: { ok: true, exists: true, segments: [{ index: 1, text: "seg1" }] } });
  api.setDraftChapter(null);
  assert.equal(state.draftChapter, "");
  assert.equal(state.draftPeek, null, "setDraftChapter must clear single-chapter segment peek");

  // #39: setAuditBook / setAuditChapter 重置审计状态并递增 auditReqId
  api.set({ auditResult: { action: "audit" }, auditBusy: true, auditMsg: "prev", auditErr: true });
  const reqBeforeBook = api.auditReqId;
  api.setAuditBook("新作品");
  assert.equal(api.auditReqId, reqBeforeBook + 1);
  assert.deepEqual(
    { book: state.auditBook, res: state.auditResult, busy: state.auditBusy, msg: state.auditMsg, err: state.auditErr },
    { book: "新作品", res: null, busy: false, msg: "", err: false }
  );

  api.set({ auditResult: { action: "brief", brief: "# 任务书" }, auditBusy: true, auditMsg: "prev", auditErr: true });
  api.setAuditChapter("第02章");
  assert.equal(api.auditReqId, reqBeforeBook + 2);
  assert.equal(state.auditChapter, "第02章");
  assert.equal(state.auditResult, null);
  assert.equal(state.auditBusy, false);

  // #39: setAuditClaims 在 auditResult.action === "brief" 时保留任务书，其它 action 清空
  api.set({ auditResult: { action: "brief", brief: "# 任务书" }, auditBusy: false, auditMsg: "m", auditErr: true });
  const reqBeforeClaims = api.auditReqId;
  api.setAuditClaims('{"claims":[]}');
  assert.equal(api.auditReqId, reqBeforeClaims + 1);
  assert.equal(state.auditResult?.action, "brief", "setAuditClaims must preserve brief result");
  assert.equal(state.auditMsg, "");
  assert.equal(state.auditErr, false);

  api.set({ auditResult: { action: "audit", report: {} }, auditBusy: true });
  api.setAuditClaims("x");
  assert.equal(api.auditReqId, reqBeforeClaims + 1, "setAuditClaims must not bump auditReqId while auditBusy=true");
  assert.equal(state.auditResult, null);

  // #39: runAudit 本地参数校验（缺书名 / 非法 JSON / 空 claims 均不发请求并置 auditErr）
  fetchCalls.length = 0;
  api.set({ auditBook: "", auditClaims: "" });
  assert.equal(await api.runAudit("audit"), null);
  assert.equal(fetchCalls.length, 0);
  assert.equal(state.auditErr, true);
  assert.equal(state.auditMsg, t("audit.needBook"));

  api.set({ auditBook: "测试书", auditClaims: "{not-json" });
  assert.equal(await api.runAudit("verify"), null);
  assert.equal(fetchCalls.length, 0);
  assert.equal(state.auditErr, true);
  assert.equal(state.auditMsg, t("audit.claimsBad"));

  api.set({ auditBook: "测试书", auditClaims: '{"claims":[]}' });
  assert.equal(await api.runAudit("verify"), null);
  assert.equal(fetchCalls.length, 0);
  assert.equal(state.auditErr, true);
  assert.equal(state.auditMsg, t("audit.claimsNeeded"));

  // #40: renderDiagnoseView 在 busy 状态下对输入控件与动作按钮透传 disabled: true
  const collectVNodes = (node, acc = []) => {
    if (!node || typeof node !== "object") return acc;
    if (Array.isArray(node)) {
      for (const item of node) collectVNodes(item, acc);
      return acc;
    }
    acc.push(node);
    if (Array.isArray(node.children)) collectVNodes(node.children, acc);
    return acc;
  };
  const nodeText = (node) => {
    if (node === null || node === undefined) return "";
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(nodeText).join("");
    if (typeof node === "object" && Array.isArray(node.children)) return nodeText(node.children);
    return "";
  };

  // 场景 A：有书单下拉（SelectMenu）+ 全 busy
  api.set({
    auditBooks: ["书A"],
    auditBusy: true,
    draftBusy: true,
    diagBusy: true,
    caliberBusy: true,
    diag: { report: "诊断正文" }
  });
  const busyNodesA = collectVNodes(renderView());
  const selectMenusA = busyNodesA.filter((n) => typeof n.type === "function" && n.type.name === "SelectMenuStub");
  assert.equal(selectMenusA.length, 2);
  assert.equal(selectMenusA.every((s) => s.props.disabled === true), true, "SelectMenu must be disabled when busy");
  const segA = busyNodesA.find((n) => typeof n.type === "function" && n.type.name === "SegmentedControlStub");
  assert.equal(segA?.props?.disabled, true);
  const inputsA = busyNodesA.filter((n) => n.type === "input" || n.type === "textarea");
  assert.ok(inputsA.length >= 3);
  assert.equal(inputsA.every((i) => i.props.disabled === true), true, "all inputs/textarea must be disabled when busy");
  const buttonsA = busyNodesA.filter((n) => n.type === "button");
  assert.equal(buttonsA.length, 7);
  assert.equal(buttonsA.every((b) => b.props.disabled === true), true, "all diagnose action buttons must be disabled when busy");
  assert.ok(buttonsA.some((b) => nodeText(b) === t("draft.busy")));
  assert.ok(buttonsA.some((b) => nodeText(b) === t("caliber.busy")));

  // 场景 B：无书单回退文本框 + 全 idle
  api.set({
    auditBooks: [],
    auditBusy: false,
    draftBusy: false,
    diagBusy: false,
    caliberBusy: false
  });
  const idleNodesB = collectVNodes(renderView());
  const inputsB = idleNodesB.filter((n) => n.type === "input" || n.type === "textarea");
  assert.equal(inputsB.length, 5);
  assert.equal(inputsB.every((i) => !i.props.disabled), true, "all inputs/textarea must be enabled when idle");
  const buttonsB = idleNodesB.filter((n) => n.type === "button");
  assert.equal(buttonsB.every((b) => !b.props.disabled), true, "all diagnose action buttons must be enabled when idle");
});

// ═════════════════════════════════════════════════════════════════════════════
// Isolation Guard: real user directories untouched
// ═════════════════════════════════════════════════════════════════════════════

test("Isolation guard: real ~/.dsh/dsh-novel-writer & ~/.gemini/config SHA-256 unchanged", () => {
  const realAfter = {
    dsh: digestTree(REAL_DSH_DIR),
    geminiConfig: digestTree(REAL_GEMINI_CONFIG_DIR)
  };
  assert.deepEqual(realAfter, realBefore);
});
