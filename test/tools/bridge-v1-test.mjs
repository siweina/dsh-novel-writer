/**
 * test/tools/bridge-v1-test.mjs —— 只读跨插件扩展桥（dsh-novel-writer.bridge.v1）回归测试
 *
 * 覆盖：
 * 1. 契约版本、冻结保护与全部 7 个只读方法完整性；
 * 2. apply(ctx, config) 自动挂载与 dispose 自动卸载（不增加工具数，保持 9 工具）；
 * 3. 根路径优先级（override > config.root > DSH_NOVEL_WRITER_ROOT > lastRoot）；
 * 4. 书单过滤（排除 .git 与 创作资料）、章节列表、读章与设定深拷贝防篡改；
 * 5. 路径穿越与非法命名空间硬拦截；
 * 6. 全程只读不写盘断言（不建 extensions/ 目录、不建 cache.sqlite、不触碰真实 ~/.dsh/）。
 */
import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const PREV_STATE = process.env.DSH_NOVEL_WRITER_STATE;
const PREV_HOME = process.env.DSH_HOME;
const PREV_ROOT = process.env.DSH_NOVEL_WRITER_ROOT;
const BRIDGE_KEY = Symbol.for("dsh-novel-writer.bridge.v1");
const HAD_PREV_BRIDGE = Object.prototype.hasOwnProperty.call(globalThis, BRIDGE_KEY);
const PREV_BRIDGE = globalThis[BRIDGE_KEY];

let tempDir;
let libRoot;
let stateFile;
let bridgeMod;
let indexMod;

test.before(async () => {
  tempDir = realpathSync.native(mkdtempSync(join(tmpdir(), "nw-bridge-v1-")));
  const dshHome = join(tempDir, "dsh-home");
  mkdirSync(dshHome, { recursive: true });
  stateFile = join(dshHome, "state.json");
  libRoot = join(tempDir, "library");

  // 准备测试书库：含正常书、隐藏目录、创作资料目录与设定表
  const bookA = join(libRoot, "novels", "青岚录");
  mkdirSync(bookA, { recursive: true });
  mkdirSync(join(libRoot, "novels", ".git"), { recursive: true });
  mkdirSync(join(libRoot, "novels", "创作资料", "青岚录"), { recursive: true });
  writeFileSync(join(bookA, "第01章 初遇.md"), "# 第01章 初遇\n\n夜雨落瓦，青衫客推门而入。\n", "utf8");
  writeFileSync(join(bookA, "第02章 问剑.md"), "风起长街，双剑出鞘。\n", "utf8");
  writeFileSync(join(bookA, "番外.md"), "旧事如烟。\n", "utf8");

  const settingsDir = join(libRoot, ".novel-writer", "settings");
  mkdirSync(settingsDir, { recursive: true });
  writeFileSync(join(settingsDir, "青岚录.json"), JSON.stringify({
    book: "青岚录",
    characters: [{ name: "林晚", traits: "黑发冷眸，青衫佩剑" }],
    locations: [{ name: "青岚镇" }],
    items: [],
    timeline: [],
    worldview: []
  }), "utf8");

  writeFileSync(stateFile, JSON.stringify({ enabled: true, lastRoot: libRoot, tools: {}, features: {} }), "utf8");
  process.env.DSH_HOME = dshHome;
  process.env.DSH_NOVEL_WRITER_STATE = stateFile;
  delete process.env.DSH_NOVEL_WRITER_ROOT;

  bridgeMod = await import("../../lib/bridge.js");
  indexMod = await import("../../lib/index.js");
});

test.after(() => {
  if (PREV_STATE === undefined) delete process.env.DSH_NOVEL_WRITER_STATE;
  else process.env.DSH_NOVEL_WRITER_STATE = PREV_STATE;
  if (PREV_HOME === undefined) delete process.env.DSH_HOME;
  else process.env.DSH_HOME = PREV_HOME;
  if (PREV_ROOT === undefined) delete process.env.DSH_NOVEL_WRITER_ROOT;
  else process.env.DSH_NOVEL_WRITER_ROOT = PREV_ROOT;
  if (HAD_PREV_BRIDGE) globalThis[BRIDGE_KEY] = PREV_BRIDGE;
  else delete globalThis[BRIDGE_KEY];
  if (tempDir && existsSync(tempDir)) {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test("1. bridge.v1 契约版本、冻结保护与 7 个只读方法完整", () => {
  const bridge = bridgeMod.createReadOnlyBridge({ root: libRoot });
  assert.equal(bridgeMod.BRIDGE_KEY, BRIDGE_KEY);
  assert.equal(bridge.bridgeVersion, 1);
  assert.equal(typeof bridge.pluginVersion, "string");
  assert.ok(bridge.pluginVersion.length > 0);
  assert.equal(Object.isFrozen(bridge), true);
  for (const fn of [
    "getLibraryRoot",
    "listBooks",
    "listChapters",
    "resolveBookDir",
    "resolvePluginDataDir",
    "readChapter",
    "readSettings"
  ]) {
    assert.equal(typeof bridge[fn], "function", `missing bridge method: ${fn}`);
  }
  assert.throws(() => { bridge.bridgeVersion = 99; }, TypeError);
});

test("2. apply() 自动挂载全局只读桥，仍保持 9 工具，dispose 精准卸载", () => {
  delete globalThis[BRIDGE_KEY];
  const registered = [];
  const disposeHandlers = [];
  indexMod.apply({
    tools: { register(def) { registered.push(def.name); } },
    systemPrompt: { section() {} },
    on(event, fn) { if (event === "dispose") disposeHandlers.push(fn); },
    inject() {},
    get() { return undefined; }
  }, { root: libRoot });

  assert.equal(registered.length, 9);
  const mounted = globalThis[BRIDGE_KEY];
  assert.ok(mounted && mounted.bridgeVersion === 1);
  assert.equal(mounted.getLibraryRoot(), resolve(libRoot));

  // 如果被其他实例覆盖，旧 dispose 不误删新实例
  const replacement = bridgeMod.createReadOnlyBridge({ root: libRoot });
  globalThis[BRIDGE_KEY] = replacement;
  for (const fn of disposeHandlers) fn();
  assert.equal(globalThis[BRIDGE_KEY], replacement);

  // 正常卸载匹配实例
  assert.equal(bridgeMod.uninstallReadOnlyBridge(replacement), true);
  assert.equal(globalThis[BRIDGE_KEY], undefined);
});

test("3. 根路径优先级：override > config.root > DSH_NOVEL_WRITER_ROOT > lastRoot", () => {
  const customA = join(tempDir, "override-root");
  const customB = join(tempDir, "env-root");
  const bWithCfg = bridgeMod.createReadOnlyBridge({ root: libRoot });
  assert.equal(bWithCfg.getLibraryRoot(customA), resolve(customA));
  assert.equal(bWithCfg.getLibraryRoot({ root: customA }), resolve(customA));
  assert.equal(bWithCfg.getLibraryRoot(), resolve(libRoot));

  process.env.DSH_NOVEL_WRITER_ROOT = customB;
  try {
    const bNoCfg = bridgeMod.createReadOnlyBridge({});
    assert.equal(bNoCfg.getLibraryRoot(), resolve(customB));
    delete process.env.DSH_NOVEL_WRITER_ROOT;
    assert.equal(bNoCfg.getLibraryRoot(), resolve(libRoot));
  } finally {
    delete process.env.DSH_NOVEL_WRITER_ROOT;
  }
});

test("4. listBooks / listChapters / readChapter / readSettings 只读链路准确且防篡改", async () => {
  const bridge = bridgeMod.createReadOnlyBridge({ root: libRoot });

  const books = await bridge.listBooks();
  assert.equal(books.length, 1);
  assert.equal(books[0].name, "青岚录");
  assert.equal(books[0].path, resolve(join(libRoot, "novels", "青岚录")));
  assert.equal(books[0].chapters, 3);

  const chapters = await bridge.listChapters("青岚录");
  assert.deepEqual(chapters.map((c) => c.file), ["第01章 初遇.md", "第02章 问剑.md", "番外.md"]);
  assert.equal(chapters[0].number, 1);
  assert.equal(chapters[0].title, "初遇");
  assert.equal(Object.prototype.hasOwnProperty.call(chapters[2], "number"), false);

  const ch1 = await bridge.readChapter("青岚录", 1);
  assert.equal(ch1.file, "第01章 初遇.md");
  assert.equal(ch1.number, 1);
  assert.ok(ch1.text.includes("夜雨落瓦"));
  assert.equal(ch1.lines, 4);

  const chByName = await bridge.readChapter("青岚录", "第02章 问剑.md");
  assert.equal(chByName.number, 2);
  assert.ok(chByName.text.includes("双剑出鞘"));

  const settings = await bridge.readSettings("青岚录");
  assert.equal(settings.book, "青岚录");
  assert.equal(settings.characters[0].name, "林晚");
  // 篡改返回对象不影响再次读取
  settings.characters[0].name = "被污染";
  const settingsAgain = await bridge.readSettings("青岚录");
  assert.equal(settingsAgain.characters[0].name, "林晚");

  const missingSettings = await bridge.readSettings("未登记书目");
  assert.deepEqual(missingSettings.characters, []);
});

test("5. resolvePluginDataDir 严格隔离至 .novel-writer/extensions/<ns> 且拦截一切穿越", () => {
  const bridge = bridgeMod.createReadOnlyBridge({ root: libRoot });

  const mediaBase = bridge.resolvePluginDataDir("media-studio");
  const mediaBook = bridge.resolvePluginDataDir("media-studio", "青岚录");
  assert.equal(mediaBase, resolve(join(libRoot, ".novel-writer", "extensions", "media-studio")));
  assert.equal(mediaBook, resolve(join(libRoot, ".novel-writer", "extensions", "media-studio", "青岚录")));
  assert.equal(bridge.resolveBookDir("青岚录"), resolve(join(libRoot, "novels", "青岚录")));

  // 非法书名拦截
  for (const badBook of ["", "   ", "..", "../secret", "a/b", "a\\b", ".hidden", "book."]) {
    assert.throws(() => bridge.resolveBookDir(badBook), `expected reject book: ${JSON.stringify(badBook)}`);
    assert.throws(() => bridge.resolvePluginDataDir("media-studio", badBook), `expected reject data book: ${JSON.stringify(badBook)}`);
  }

  // 非法扩展命名空间拦截（防止触碰 settings / plots / 上级目录）
  for (const badNs of ["", "../settings", "media/sub", "MediaUpper", ".dot", "-dash", "a".repeat(60)]) {
    assert.throws(() => bridge.resolvePluginDataDir(badNs), `expected reject namespace: ${JSON.stringify(badNs)}`);
  }
});

test("6. 全程只读无写盘副作用（不建 extensions/ 目录、不建 cache.sqlite）", () => {
  assert.equal(existsSync(join(libRoot, ".novel-writer", "extensions")), false);
  assert.equal(existsSync(join(libRoot, ".novel-writer", "cache.sqlite")), false);
});
