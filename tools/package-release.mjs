#!/usr/bin/env node
/**
 * tools/package-release.mjs —— M8 打包：产出桌面交付物
 *
 * 产出（对齐历史约定，见桌面上的 v6.1.0 / v6.3.0 交付物）：
 *   ① dsh-novel-writer-v<版本>.zip        —— 整仓副本（含 tools/ 与 test/，排除 .git / .github / dist / docs / node_modules）
 *   ② dsh-novel-writer-v<版本>-更新日志.md —— CHANGELOG 的该版本章节单独成文
 *
 * 为什么排除 docs/：它是 GitHub Pages 站点（从仓库发布），不属于插件包内容；
 * 历史交付物（v6.3.0.zip，65 条目）也是这个口径。
 *
 * 铁律：**门禁不全绿就拒绝打包**。打包一个跑不过测试的版本没有意义。
 *
 * 用法：
 *   node tools/package-release.mjs            预演（只报告将产出什么）
 *   node tools/package-release.mjs --apply    实际产出
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, statSync, rmSync, renameSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const REPO = fileURLToPath(new URL('../', import.meta.url));
const APPLY = process.argv.includes('--apply');
const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
const VER = pkg.version;
// v7.3.1 修（#73）：不再把开发机用户目录写死进回退——没有 USERPROFILE 时交给 os.homedir()。
const DESKTOP = join(process.env.USERPROFILE || os.homedir(), 'Desktop');

// v7.0.0 修正（审查实测）：`_v2probe/` 与 `tools/audit/` 曾是**开发期探针**，
// 里面写死了本机绝对路径（F:/doment/...、C:\Users\...）——打进交付物既污染包体，也会泄露本机目录结构。
// v7.3.2 修（N24⑤）：上一版这段注释与同一笔改动自相矛盾——注释说「`tools/audit` 排除规则留着」，
// 而那次改动恰恰把该分支从正则里删掉了（install-desktop 那边还留着，两边口径漂移）。现在两边统一：
// `tools/audit/` 已确认不存在，从两个脚本一并移除；`_v2probe/` 仍在 EXCLUDE_TOP 里保留（它随时可能被重新建出来）。
// 产物目录同样排除：它们是可随时重跑的产物，不属于发布内容。
const EXCLUDE_TOP = new Set(['.git', '.github', '.vs', '.vscode', '.idea', 'dist', 'docs', 'node_modules', 'tmp-route-book', '_v2probe']);
const EXCLUDE_ANY = new Set(['node_modules', '.git', '.vs', '.vscode', '.idea', '.DS_Store', 'Thumbs.db']);
const EXCLUDE_DIR_RE = /[\\/]tools[\\/]visual[\\/]shots(-[a-z0-9]+)?[\\/]/;

const problems = [];
const log = (m) => console.log('  ' + m);

// ---------- 0) 门禁 ----------
console.log(`=== 打包 v${VER} ===\n=== 0) 门禁（不全绿则拒绝打包）===`);
// ⚠️ 本清单随仓库实际拥有的脚本而变。
//    v6.5.0 分支上有 check-client-invariants / verify-protected / verify-tool-count，
//    main（6.4.0 线）没有这些文件 —— 硬编码它们会让打包在第一步就 ENOENT。
//    这里用 existsSync 过滤：脚本不存在就跳过并注明，而不是假装通过。
const GATE_CANDIDATES = [
  ['build:check', ['tools/build-client.mjs', '--check']],
  ['ui-audit', ['tools/ui-audit.mjs', 'lib/client.js']],
  ['check-release', ['tools/check-release.mjs']],
  ['tests', ['test/run-tests.mjs']],
  ['invariants', ['tools/check-client-invariants.mjs']],
  ['protected', ['tools/verify-protected.mjs']],
  ['tool-count', ['tools/verify-tool-count.mjs']],
];
const gates = GATE_CANDIDATES.filter(([, args]) => existsSync(join(REPO, args[0])));
for (const [name] of GATE_CANDIDATES) {
  if (!gates.some(([n]) => n === name)) log(`— ${name.padEnd(14)} 本仓库无此脚本，跳过`);
}
for (const [name, args] of gates) {
  let code = 0, out = '';
  try { out = execFileSync(process.execPath, args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { code = e.status === undefined ? 1 : e.status; out = String(e.stdout || '') + String(e.stderr || ''); }
  const tail = out.trim().split('\n').filter(Boolean).pop() || '';
  log(`${code === 0 ? '✓' : '✗'} ${name.padEnd(14)} ${tail.slice(0, 90)}`);
  if (code !== 0) problems.push(`门禁未通过：${name}`);
}
if (problems.length) {
  console.error('\n✗ 拒绝打包：\n' + problems.map((p) => '  - ' + p).join('\n'));
  process.exit(1);
}

// ---------- 1) 收集要打进 zip 的文件 ----------
function walk(dir, acc = []) {
  if (EXCLUDE_DIR_RE.test(dir + '\\')) return acc;
  for (const e of readdirSync(dir)) {
    if (EXCLUDE_ANY.has(e)) continue;
    const p = join(dir, e);
    if (EXCLUDE_DIR_RE.test(p + '\\')) continue;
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
const totalBytes = files.reduce((s, f) => s + statSync(f).size, 0);
console.log(`\n=== 1) 待打包 ===`);
log(`文件 ${files.length} 个，原始 ${(totalBytes / 1048576).toFixed(1)} MB`);
log(`排除顶层：${[...EXCLUDE_TOP].join(', ')}`);
// 自检：绝不能把 node_modules / .git 打进去
const bad = files.filter((f) => /[\\/](node_modules|\.git)[\\/]/.test(f));
if (bad.length) problems.push(`打包清单里混入了 ${bad.length} 个 node_modules/.git 文件`);

// ---------- 2) 更新日志单独成文 ----------
const cl = readFileSync(join(REPO, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n');
const escapedVer = VER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const m = cl.match(new RegExp(`^## \\[${escapedVer}\\][\\s\\S]*?(?=^## \\[|$(?![\\s\\S]))`, 'm'));
if (!m) problems.push(`CHANGELOG 里找不到 ## [${VER}] 章节`);
const section = m ? m[0].trimEnd() + '\n' : '';
const clOut = `# dsh-novel-writer v${VER} 更新日志\n\n> 本文件由 \`tools/package-release.mjs\` 从仓库 \`CHANGELOG.md\` 的 \`## [${VER}]\` 章节提取。\n> 完整历史见仓库 CHANGELOG.md 与 https://siweina.github.io/dsh-novel-writer/\n\n${section}`;
log(`\n=== 2) 更新日志 ===`);
log(`章节 ${section.length} 字符 → 单文件 ${clOut.length} 字符`);

if (problems.length) {
  console.error('\n✗ 打包失败：\n' + problems.map((p) => '  - ' + p).join('\n'));
  process.exit(1);
}

const zipPath = join(DESKTOP, `dsh-novel-writer-v${VER}.zip`);
const mdPath = join(DESKTOP, `dsh-novel-writer-v${VER}-更新日志.md`);
console.log(`\n=== 3) 产出 ===`);
log(`${zipPath}`);
log(`${mdPath}`);
if (!APPLY) { console.log('\n（预演，未写盘；加 --apply 执行）'); process.exit(0); }

// ---------- 3) 写 zip（用 PowerShell Compress-Archive，避免引入 zip 依赖）----------
const stage = join(REPO, 'dist', `stage-v${VER}`);
rmSync(stage, { recursive: true, force: true });
mkdirSync(stage, { recursive: true });
const rootName = `dsh-novel-writer-v${VER}`;
for (const f of files) {
  const rel = relative(REPO, f);
  const dest = join(stage, rootName, rel);
  mkdirSync(join(dest, '..'), { recursive: true });
  writeFileSync(dest, readFileSync(f));
}
log(`暂存 ${files.length} 个文件到 dist/stage-v${VER}/${rootName}/`);
// v7.3.1 修（#72）：先打到临时名，校验通过后再替换旧 zip——旧实现先 rmSync 旧包再 tar，
// tar 失败时连上一版可用交付物一起毁掉。临时名必须以 .zip 结尾，tar -a 靠后缀决定压缩格式。
const zipTmp = join(DESKTOP, `dsh-novel-writer-v${VER}.tmp-${process.pid}.zip`);
rmSync(zipTmp, { force: true });
let zipReady = false;
try {
  // ⚠️ 不要用 PowerShell 的 Compress-Archive：它写出的条目名是**反斜杠**分隔
  //    （`dsh-novel-writer-v6.5.0\lib\client.js`），而 ZIP 规范要求正斜杠 ——
  //    在 Linux/macOS 上解压会生成名字里带反斜杠的文件。历史交付物（v6.3.0.zip）用的是正斜杠。
  //    bsdtar（Windows 10+ 自带 `tar.exe`）写出的 zip 符合规范。
  execFileSync('tar', ['-a', '-c', '-f', zipTmp, '-C', stage, rootName], { stdio: ['ignore', 'pipe', 'pipe'] });

  // 自检：条目名必须是正斜杠，且不得混入 node_modules/.git（全部针对临时包，通过后才替换旧包）
  const list = execFileSync('tar', ['-tf', zipTmp], { encoding: 'utf8' }).trim().split('\n');
  const bad = list.filter((n) => n.includes('\\'));
  const leaked = list.filter((n) => /(^|\/)(node_modules|\.git)\//.test(n));
  log(`✓ 条目 ${list.length} 个；反斜杠条目 ${bad.length}；混入 node_modules/.git ${leaked.length}`);
  if (bad.length) problems.push(`zip 里有 ${bad.length} 个反斜杠条目（跨平台解压会出错）`);
  if (leaked.length) problems.push(`zip 里混入 ${leaked.length} 个 node_modules/.git 条目`);
  if (problems.length === 0) { renameSync(zipTmp, zipPath); zipReady = true; } // 包完整且自检通过，才替换旧交付物
} finally {
  rmSync(zipTmp, { force: true }); // 成功时已改名（force 无副作用）；失败时清掉半成品，旧 zip 原样保留
}
if (!zipReady) { console.error('\n✗ ' + problems.join('\n  - ')); process.exit(1); }
writeFileSync(mdPath, clOut, 'utf8');
rmSync(stage, { recursive: true, force: true });

const zipSize = statSync(zipPath).size;
log(`✓ ${zipPath}  ${(zipSize / 1048576).toFixed(1)} MB`);
log(`✓ ${mdPath}  ${statSync(mdPath).size} B`);
console.log('\n下一步：node tools/install-desktop.mjs --apply');
