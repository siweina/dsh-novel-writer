# 更新日志（Changelog）

> **怎么读**：每个版本先给「改了什么、对你有什么用」，按 **新增功能 / 体验优化 / 问题修复 / 其他变更** 分组——
> 这一段与 [GitHub Releases](https://github.com/siweina/dsh-novel-writer/releases) 的中文说明同源（英文说明见 Releases 页）。
> 折叠的「技术记录」是当时留下的原始记录，**不改写、不删节**，保留实现细节、验证过程与升级须知。
>
> 工具清单与用法见[在线工具手册](https://siweina.github.io/dsh-novel-writer/tools/)；安装与配置见 [README](README.md)。

## [未发布]

- 暂无。

## 版本一览

| 版本 | 日期 | 摘要 |
| --- | --- | --- |
| 9.1.0 | 2027-01-01 | **生态协作与跨插件只读扩展桥版（0 新增工具，保持 9 工具 / 13 路由 / 纯文本书库零兼容破坏）**：新增 `dsh-plugin-picker` 会话级提示词开关兼容层（PR #4，`globalThis[Symbol.for("dsh-plugin-picker.gate.v1")]`，未勾选时三段动态系统提示返回空串撤回注入，契约异常/抛错 fail-closed 并通过 `logEvent` 去重留痕，未安装时零开销零影响）；新增零依赖只读跨插件扩展桥 `lib/bridge.js`（`globalThis[Symbol.for("dsh-novel-writer.bridge.v1")]` 与 `exports["./bridge"]`），以冻结对象暴露 `getLibraryRoot` / `listBooks` / `listChapters` / `resolveBookDir` / `resolvePluginDataDir` / `readChapter` / `readSettings` 7 项受控只读查询能力，配套插件数据目录严格隔离至 `<书库>/.novel-writer/extensions/<namespace>/` 且对非法书名/穿越片段/非法命名空间硬拦截、设定读取返回 `structuredClone` 深拷贝、全程不写盘，便于独立配套插件（如 `dsh-media-studio`）在不 fork 不停用原版的前提下与写作内核无缝协同；同步更新 `ARCHITECTURE.md` 并新增第 53/54 套回归测试 `test/tools/picker-gate-test.mjs` 与 `test/tools/bridge-v1-test.mjs` |
| 9.0.0 | 2027-01-01 | **v9.0 架构断舍离与彻底瘦身正式版（GA，`npm --tag latest` + 官方 MCP Registry；Breaking Change：`22 → 9` 正交工具合并 + 物理退役伪客观模块 + 默认 0 token 系统提示 + `Median+MAD` 与 512 维无标签同书向量云）**：由 `9.0.0-alpha.1` 验证后正式发布——22 个重叠工具收束为 9 个正交领域工具（MCP schema `14,933 → 6,752` 字符，直降 54.8%；MCP `-32602` 调用旧工具名附精确 `旧→新` 迁移提示）；物理退役 `lib/vibe.js`（901 行）与 `lib/lexicons/dutir_seven.json.gz`（154 KB），`lib/analysis.js` 瘦身 `128 KB → 26.5 KB`；保留离线 ONNX 并升级 512 维无标签同书语义气质云 `auditChapterToneDrift`；废除 `prompts.js` 3 档 × 5 场景 × `leanWorkflow` 矩阵，工作流收归 `SKILL.md` 单一事实源（默认系统提示 **0 token**，`state.json` 写盘自动清理旧僵尸键）；新增零依赖 Layer 0 `lib/core/text-frame.js`，六维同书自比升级为 `Median + MAD`（`MIN_ROBUST_CHAPTERS = 5`、`ROBUST_Z_OUT = 2.5`、`ROBUST_REL_FLOOR = 0.10`、`METRIC_CALIBER = "v9.0.0"`）；`lib/client.js` 瘦身 `515.6 KB → 382.4 KB`（-25.8%），官网重整为 9 篇工具文档站并附 `22 → 9` 迁移对照表，52 套测试与全部 6 项发布门禁全绿 |
| 9.0.0-alpha.1 | 2026-12-17 | **v9.0 架构断舍离与彻底瘦身预览版（`npm --tag next`，Breaking Change：`22 → 9` 正交工具合并 + 物理退役伪客观模块 + 默认 0 token 系统提示 + `Median+MAD` 与 512 维无标签同书向量云）**：22 个重叠工具一步收束为 `novel_library`、`novel_brief`、`novel_write`、`novel_review`、`novel_style`、`novel_bible`、`novel_plot`、`novel_search`、`novel_system`（MCP schema 总长 `14,933 → 6,752` 字符，直降 54.8%；MCP `-32602` 调用旧工具名附精确 `旧→新` 迁移指路）；物理删除 `lib/vibe.js`（12 轴主观氛围光谱，901 行）与 `lib/lexicons/dutir_seven.json.gz`（154 KB），瘦身 `lib/analysis.js`（128 KB → 26.5 KB）去掉复杂情绪派生与 `skeletons` 骨架，保留随包离线 ONNX 并升级 `EMBED_DIM = 512`、新增无标签同书语义气质云 `auditChapterToneDrift`；废除 `prompts.js` 3 档 × 5 场景 × `leanWorkflow` 矩阵，工作流收归 `SKILL.md` 单一事实源（默认系统提示 **0 token**，写入 `state.json` 时自动清理旧版僵尸键）；新增零依赖 Layer 0 `lib/core/text-frame.js` 统一单遍归一/切段/切句/引号掩码，六维同书自比升级为 `Median + MAD`（`MIN_ROBUST_CHAPTERS = 5`、`ROBUST_Z_OUT = 2.5`、`ROBUST_REL_FLOOR = 0.10`、`METRIC_CALIBER = "v9.0.0"`）；前端 `client/` 同步减负且 `lib/client.js` 压缩瘦身 `515.6 KB → 382.4 KB`（-25.8%），官网重整为 9 篇工具文档站并附 `22 → 9` 迁移对照表，全量测试与全部 6 项发版门禁全绿 |
| 8.4.0 | 2026-12-06 | 核心分析热路径提速、长篇氛围情绪公式纠偏、测试目录分域收编与文档站焕新（0 新增工具，保持 22 工具与 13 路由零兼容破坏）：`lib/analysis.js`（`scanEmotionHits`/`valenceSeries`/`emotionOf` DUTIR 27k 兜底）与 `lib/vibe.js`（`WEB_NOVEL_SIGNALS` 网文词群扫描）改用模块级预编译 Trie、`Set` 查找与 `dutirMaxLenByChar` 首字长度表（10 万字 `analyzeText` 185ms→131ms、`computeVibe` ~20ms→~6–7ms 约 3× 提速，逐位等价）；修复 `lib/vibe.js` 情绪直给词密度绝对次数 `×0.04` 导致长篇恒饱和 `1.0` 的缺陷，改为千字密度归一化 `emoScaleK = Math.max(2.5, text.length / 1000)`；升级 `test/run-tests.mjs` 递归发现并按域收编 51 套测试（8 顶层入口 + `engines/` 19 + `tools/` 15 + `storage/` 4 + `regressions/` 5，含新增第 51 套 `test/regressions/v840-perf-vibe-test.mjs`）；同步记录宣传主页与 22 工具文档站双主题、微软商店风格悬停浮卡/转场、`Ctrl+K` 搜索与 PJAX 软导航重构 |
| 8.3.1 | 2026-11-29 | v8.3.0 审计缺陷修复与边界加固版（0 新增工具，保持 22 工具与 13 路由不变）：重构 `measureDialogueRatio` 逐行 `O(N)` 引号配对与 GB/T 15834 跨段对白逻辑；重写 `scanCadenceMonotony` 栈式引号掩码、省略号切句、代理对安全截断与 `verifyFixPlan` 豁免项 `pending` 保真；收敛 `ai_ese`「当…时」与 `SOFTENING_RULES` `skipPhrase` 误报，补全中文小数量词与空标题大纲行过滤；修复 `novel_lexicon`/`novel_settings` 字段更新、`plotKeywords` 分层采样、只读 `semanticStyleDistances` 禁删缓存、`buildAuditBrief` `1..N` 行号硬约束对齐及诊断面板交互竞态；加固 `acquireFileLock` 临时文件原子 `link` 锁、章节尾号分隔符校验、`novel_import` `withFileTx`+`COPYFILE_EXCL`、`/metric-caliber` `POST` 回环隔离、自定义题材包大小写 ID/文件名规范化与 MCP/Web UI 错误兜底；清理 `draftFileFor`、`LOCK_TIMEOUT_MS`、`LIBRARY_DATA_SUBDIRS` 等死代码并新增第 50 套回归测试 `test/v831-audit-fixes-test.mjs` |
| 8.3.0 | 2026-11-24 | 去 AI 味高价值能力融入既有诊断与改稿链路（0 新增工具，保持 22 工具与 13 路由不变）：套话词表 `ai_ese` 补强（10→14 条，总计 73→77 条，新增翻案腔否定对举、评述对举、欧化前置时间从句、欧化多层「的」嵌套长前置定语并温和扩展前置话题壳，天然享受引号静音、原著高频词自豁免与 `validatePattern` 正则门禁，四链路自动同步生效）；新增纯规则零依赖 `scanCadenceMonotony(text)` 识别连续三句高度同构与单分句顿号密集并列，以保守优先级接入 `novel_fix_plan` `cadence` 检查域并支持稳定 `issueIdentity` 复测核销与按书基线自豁免（不破 `diagnoseChapterSymptoms` 既有 7 键契约）；在 `lib/prompts.js`、`skills/novel-writing/SKILL.md`、`lib/tools/style.js` 补齐「最小改动 + 信息守恒」改稿护栏；扩充 `test/slop-regex-safety-test.mjs` 并新增第 49 套回归测试 `test/v830-anti-ai-tone-test.mjs` |
| 8.2.0（含 8.1.0） | 2026-11-21 |工程整备 + 深度加固：8.1.0 架构地图 / `client/` 目录整理 / `domain.js` 六模块拆分（72/72 导出零变化）；8.2.0 覆盖宿主/Sidecar 安全与稳定性（Antigravity `global.fetch` 重入栈溢出、`cwd` 钉死覆盖 `lastRoot`、`allowLanState` 与 `Host` 头绕过、MCP 沙箱/悬空链接/嵌套批量、规则包悬空链接与 ReDoS 漏检/误杀）、存储并发与数据安全（`writeSentenceState` 跨进程锁、删书 `manifest.json` 原子顺序与回收站并发防碰撞、`readPlots`/设定损坏防回滚与 `cache.sqlite` 坏库清理）、引擎精度与写作闭环（单线程 WASM ONNX 推理串行队列、引号/情绪/大纲/文化基准/词表/开写包/改稿台/诊断与工具层精度对齐）、前端界面与 React 18 兼容性（无 Hook `PrimitiveBoundary` 原语隔离、`chatWriting` 开关反转、回收站弹窗、题材包导入竞态、`load()`/`flushSave()` `rev` 竞态与发布门禁同步 `antigravity/plugin.json`）；全部 22 工具、13 条 HTTP 路由、12 个 React Hook 与纯文本书库格式零兼容破坏 |
| 8.0.0 | 2026-11-20 | 升级运行环境要求与书库存储底座：外部 MCP / 独立 CLI 最低要求 Node.js `>=22.13.0`（启用内置 `node:sqlite`，`mcp/server.mjs` 启动前校验并仅写 `stderr` 退出；DSH 桌面端内置 Node 24 不受影响）；新增 WAL 模式 `<书库>/.novel-writer/cache.sqlite`（`lib/db.js`）持久化可重算派生缓存与向量 BLOB（`chapter_metrics` / `analysis_cache` / 128 维 `embedding_*` / 512 维 `audit_vectors` LRU），正文、设定与创作文件仍保持纯文本并支持损坏自愈、只读不建库、`/api/dsh-novel-writer/metric-caliber` 与只含元数据的 `sqliteCache` 诊断；`withFileTx`（`lib/core/state.js`）叠加 `<file>.lock` 跨进程原子锁（30s 陈旧回收 / 5s 抖动等待）；按书 `creationProfile` 统一存入 `<书库>/.novel-writer/settings/<book>.json` 并透明兼容/清理旧版 `state.json`；同步去除 Web UI 文案字面 `**` 星号并修正首页英文单复数（`1 book · 1 chapter`） |
| 7.8.0 | 2026-11-20 | 完成 Web UI 前端单文件模块化重构：将原 8,000+ 行单文件 [lib/client.js](lib/client.js) 拆分为 `tools/client-src/` 下 7 个职责目录（`core/` / `styles/` / `i18n/` / `controller/` / `components/` / `views/` / `host/`，保留既有 `V6-*` 源不变），由升级后的零依赖构建脚本 [tools/build-client.mjs](tools/build-client.mjs)（新增单模块语法、孤立文件、CSS 禁区、`zh/en` 键对称与整包不变量七重构建前检查）确定性装配为单一运行时产物 [lib/client.js](lib/client.js)；界面视觉、工具契约（22 工具 / 13 路由）与运行行为零变化，新增第 44 套回归测试 [test/client-build-test.mjs](test/client-build-test.mjs) |
| 7.7.0 | 2026-11-20 | 上线「题材规则包工作室」：支持在 Web UI 可视化新建、从内置包派生微调（`extends`）与编辑/删除自定义规则包；新增人类可读的 `[DSH-PACK v1]` 剪贴板分享信封与 `.json` 文件一键导出，以及「粘贴分享文本或选择 `.json` 文件 → 只读安全体检预览（披露进提示词字段 / ReDoS 剔除报告 / 重名与内置 ID 冲突处理）→ 确认落盘」安全导入闭环；后端扩展 `lib/packs.js`（`toSerializablePack` / `formatPackEnvelope` / `parsePackInput` / `saveCustomPack` / `deleteCustomPack` / `getRawPack` / `invalidatePackCache`）并复用 `/api/dsh-novel-writer/packs`（保持 13 条路由与 22 工具不变），新增第 43 套回归测试 [test/packs-studio-test.mjs](test/packs-studio-test.mjs) |
| 7.6.0 | 2026-11-20 | 重构 Web UI 信息架构并打通独立 / MCP / Antigravity 运行时：`lib/client.js` 首页重组为「工作台 / AI 与工具 / 体检与报告 / 维护与高级」四标签工作台，工具开关重排为 5 个工作流分组并加入 5 档场景预设按钮与即时搜索，新增「题材规则包」视图（按书绑定/解绑与 ReDoS 正则告警）并在「风格基线」页展示对话/动作/叙事分场景基线；后端抽取 `buildUiRoutes(config)` 并新增 `/api/dsh-novel-writer/packs` 与只读 `sceneBaselines`；新增零依赖独立宿主 `lib/web-ui.js`（含轻量 React 18 兼容层与浅深双主题）、`mcp/server.mjs --ui` 与 `antigravity/` 侧栏插件包，更新 `docs/` 首页与工具总览并新增第 42 套测试 |
| 7.5.0 | 2026-11-19 | 完成宿主底座模块化重构与「场景分带基线 + 外置题材包」两项写作能力升级：新增零依赖清单单一事实源 `lib/manifest.js`，将 `lib/core.js` 拆分为 DAG 四层子模块并通过 barrel 透传，将 `lib/index.js` 工具实现拆至 `lib/tools/*` 七模块（`lib/client.js` 与 22 工具总数不变）；新增对话/动作/叙事三类场景分带基线对照，并上线 5 套内置 + `.novel-writer/packs/*.json` 热加载外置 JSON 题材规则包及 `novel_settings` `packs` 操作；同步技术文档与第 40/41 套回归测试 |
| 7.4.2 | 2026-11-19 | 补齐宿主侧与 MCP 侧按需工具隐藏与预设过滤：DSH 宿主通过 `register(def, { when })` 在模型步动态省略已关闭工具、系统提示追加防悬空固定提醒，侧栏面板对纯工具开关加入 `350ms` 静默防抖合并与卸载自动 flush；MCP 服务器支持 `tools/list` 按 `state.json` 动态过滤及五档 `--preset` 预设；同步补齐 `novel_sentence_config` 全链路防死锁与第 39 套回归测试 |
| 7.4.1 | 2026-11-19 | 提示词与工具契约全局瘦身＋指令冲突清理：清除系统提示词跨题材欧式禁词例句与骨架/量化矛盾指令、`SKILL.md`（17,977→4,367 字）与 22 工具 schema/描述（21,940→14,933 字）减负，同步精简重构中英文 `README` 并补齐防回退测试守卫 |
| 7.4.0 | 2026-11-18 | 按 78 条独立核验源码审计清单全仓整修：回收站畸形清单保底与删书防越界/Windows 大小写对齐、短章基线回退全书、站桩感知词剥离、单换行向量行号、ReDoS 正则拦截/放行与 MCP/Web 面板竞态清理；工具数仍 22，新增第 38 套回归测试 |
| 7.3.5 | 2026-11-14 | 修 7.3.4 自己引入的删书「已达成」分支失真：补齐 remaining / partial / skipped 与 fail-closed 断言；工具数仍 22 |
| 7.3.4 | 2026-11-14 | 收干净 7.3.3 之后核出的 7 条：诊断读数上限文案、连贯性审计 OUTLINE_LINE_RE、MCP 死分支、BODY_TOO_LARGE 死导入导出、只删空目录与面板冷启动问题；工具数仍 22 |
| 7.3.3 | 2026-11-13 | 按外部源码审计报告修完 34 条 + 漏报 16 条（GET 删书/删书路由/POST /state 书库根/取消误记故障/裸台词行号/换行归一），补全 ui-audit CSS→JS 方向；工具数仍 22 |
| 7.3.2 | 2026-11-12 | 修 7.3.1 自己引入的 4 个回归（开写包假降级/重试流泄漏/本地阈值存不进/回收站加载态）+ 清 22 条残留，并更正 7.3.1 日志里 3 处不实说法；测试套件 36→37 |
| 7.3.1 | 2026-11-12 | 修第三方源码审计里 79 条能举证的缺陷：删除/恢复越界（含测试）、审计渲染返回类型、面板阈值显示、草稿镜像防护恒失效、推理型模型兜底失效；工具数仍 22 |
| 7.3.0 | 2026-11-10 | 实时聊天写作：逐段写进独立目录的草稿镜像（只追加、AI 不读不改），何时停下来问人由程序的字数阈值判定（用户可填），面板可直接翻看镜像；工具数 21→22 |
| 7.2.0 | 2026-11-07 | 对抗性审计：改稿台新增严格对账（只报能举证的违约）+ 独立 AI 审计任务书 + 证据复核（编造的行号/原文判废） |
| 7.1.0 | 2026-11-06 | 按 71 条源码审查修缺陷：回收站点错行（误删风险）、取消被吞、删书统计反了、建章假失败、对话比失真、22 条守卫空转、分块 ID 导致缓存雪崩；六维动作密度与细节密度统一口径（新旧数值不可比） |
| 7.0.0 | 2026-11-01 | 修尺子：细节密度的单字词表加上下文豁免层（虚词不再冒充动作/感官信号），修掉动作链恒取开头三句与截断；面板新增度量口径区与缓存重建 |
| 6.9.5 | 2026-10-29 | 词表体系集中整修：修掉情绪虚高与六维失真，修「先生/蜡烛」误伤中式日常语境，补齐西幻与中式标记词 |
| 6.9.0 | 2026-10-22 | 非净化模式（rawWriting）从"一句系统提示"改成三层——动笔前给目标带、动笔时兜底、写完可核对 |
| 6.8.0 | 2026-10-22 | 新增「按书删除」（第 21 个工具 novel_delete_book）与回收站，删一本书不必再自己翻 12 个位置逐项清理（issue #2） |
| 6.7.0 | 2026-10-20 | 只重做网页端侧栏面板的视觉与信息结构，功能、后端与工具契约完全不变（8 个视图、20 个工具都在） |
| 6.6.5 | 2026-10-19 | 情感复杂度不再给出与自身置信度矛盾的结论——结论不可采信时标 unknown，而不是照样给 high |
| 6.6.0 | 2026-10-15 | 加本地事件日志与诊断报告（第 20 个工具 novel_diagnose），让「同一本书同一个工具反复失败」这类单次调用看不见的规律能被定位 |
| 6.5.5 | 2026-10-11 | 风格基线可以选择「以哪些章为基准」，解决 AI 续写时基准跟着一起漂、越写越像 AI 的问题（issue #1） |
| 6.5.0 | 2026-10-10 | 世界观条目可登记 allowWords，把「这本书里本来就是对的」的词逐词静音：只作用于本书，开写包、连贯性审计与改稿台三处自动一致 |
| 6.4.0 | 2026-10-09 | 书库根可在面板里改：显示当前根与来源徽章，提供输入框与保存 |
| 6.3.0 | 2026-10-06 | 「必用词表」面板重做：三层视图（合并 / 本书 / 全局）改用官方分段控件，表单与列表复用既有词汇，界面为纯换皮，交互与数据契约不变 |
| 6.2.0 | 2026-10-05 | 新增必用词表 / 优先用词（novel_lexicon，第 19 个工具）：登记「某场景必须使用的专有名词 / 作者惯用词」，让 AI 优先用表内词写作，而不是退回自己惯用的通用说法 |
| 6.1.0 | 2026-10-04 | 章节匹配：先按完整文件名匹配 |
| 6.0.0 | 2026-09-30 | 面板 UI 全面重构：统一信息架构、统一组件、统一图标，并引入源码分块与构建期装配 |
| 5.5.0 | 2026-09-29 | 界面按 DSH 官方设计体系统一重做（A 档 token 对齐 + B 档官方原语 + C 档材质与信息架构） |
| 5.2.0 | 2026-09-29 | 侧边栏改走官方席位：入口进「插件 / 任务看板」那一排，面板成为主栏页面 |
| 5.1.1 | 2026-09-18 | UI 修复：提示词「场景」按钮点不动 |
| 5.1.0 | 2026-09-18 | 成本与僵化修复：把 v5.0.0 里被写成"每次必做"的可选动作，改回按需 |
| 5.0.0 | 2026-09-17 | 从「体检仪」到「写作台」——把测量能力往前挪到动笔之前 |
| 4.3.1 | 2026-09-17 | P0 修复（用户报告）：同章号多文件时，其中一份被永久抢走、任何参数都读不到 |
| 4.3.0 | 2026-09-13 | 全量缺陷整修（第二轮）：对 v4.1.1 的 9 个源文件 + 测试 + 文档（约 11,600 行）逐行审计后，修复 1 处 P0（会产生错误结果）+ 6 处 P1 + 21 处 P2 + … |
| 4.1.1 | 2026-09-08 | 修复渲染 + 上架官方 MCP Registry |
| 4.1.0 | 2026-09-08 | 新增：stdio MCP 服务器——把 16 个工具原样暴露给任何 MCP 客户端（Claude Desktop / Cursor 等） |
| 4.0.1 | 2026-09-08 | 本版本为 DSH STORE 上架契约合规版本，不改变任何功能行为 |
| 4.0.0 | 2026-09-08 | 新增系统提示词三档开关（关闭 / 精简 / 完整），下一轮对话生效 |
| 3.9.5 | 2026-09-06 | 重复意象不再双计，连续感叹号算一句，占比与次数不再混算 |
| 3.9.1 | 2026-09-04 | brief=true 只返回一行简报，省略六维与锚包数据，真正省 token |
| 3.9.0 | 2026-09-01 | 分析缓存命中不再读全量正文，书库统计走 30 秒指纹缓存 |
| 3.8.0 | 2026-08-29 | 风格报告新增原著锚段：自动抽取 4 段对话、心理与描写原文 |
| 3.7.1 | 2026-08-29 | 建章时自动附上全书六维风格基线摘要，不必先手动跑风格报告 |
| 3.7.0 | 2026-08-24 | 修复版：修复风格设置在宿主下读取与修改全部失败的问题，未设置时返回空对象 |
| 3.6.0 | 2026-08-24 | 修复版：修复《书名》与章号写在同一行时识别不到书名的问题，同书章节正确归位 |
| 3.5.0 | 2026-08-24 | 修复版：状态、设定、伏笔、摘要与缓存改为原子写入，崩溃不再留下半截文件 |
| 3.2.0 | 2026-08-23 | 连贯性审计新增三种哨兵模式：衔接、角色 OOC 与大纲走偏，各自给出章号引用 |
| 3.1.1 | 2026-08-23 | 修复版：删除某本书的原创设定不再连带清掉其他书，只删你选中的那本 |
| 3.1.0 | 2026-08-23 | 新增原创模式：每本书可设世界观、角色、禁忌、主线目的、题材与额外要求 |
| 3.0.0 | 2026-08-22 | 新增文笔六维：句法复杂度、修饰密度、抽象度、动作密度、不确定性、留白 |
| 2.6.5 | 2026-08-22 | 修复版：主面板开关计数漏算网文信号，显示「4 开」的问题修好 |
| 2.6.0 | 2026-08-21 | 改一章只重算这一章的向量，几分钟的分析缩到几秒 |
| 2.5.5 | 2026-08-21 | 修复版：荒诞吐槽文的「笑」不再判成温馨治愈，恐怖文的悲伤不再压过恐惧 |
| 2.5.0 | 2026-08-21 | 新增工具 novel_style_report：一页六组测量数据，不下结论 |
| 2.0.2 | 2026-08-18 | 修复版：语义风格对比的缓存改为按章独立，检查一章不再误用别的章的索引 |
| 2.0.0 | 2026-08-18 | 新增第 14 个工具 novel_semantic_search：用自然语言找段落，内置中文语义模型，全程本地推理不耗 token |
| 1.6.0 | 2026-08-18 | 新增情感量化：每 100 字切窗算效价，输出波动、趋势与矛盾指数三个指标 |
| 1.5.0 | 2026-08-18 | 情感分析区分强情绪词与感官刺激词，刺激/战斗/恐怖密度超标时置信度标为低 |
| 1.0.1 | 2026-08-16 | 内置中式语用规范：中式称谓与焚香跪拜，并禁西式客套、点烛与礼拜 |
| 1.0.0 | 2026-08-16 | 世界观表新增说话方式规范：称谓、客套禁词、仪式句式与语气可分别登记 |
| 0.9.0 | 2026-08-16 | 设定表新增第五张表「世界观/用语规范」，可按文化基准登记禁用词与替代词 |
| 0.8.1 | 2026-08-16 | 无用户可见变化（仅内部整理） |
| 0.8.0 | 2026-08-16 | 新增设定管理：人物、地点、道具、时间线四张表，可增删改查与候选扫描 |
| 0.7.0 | 2026-08-16 | 10 个工具各有独立开关，都收进侧边栏「写作助手功能」面板，默认全开 |
| 0.6.0 | 2026-08-16 | 新增风格自检：任意一章与全书其余部分对比，给出相似度与偏差清单 |
| 0.5.0 | 2026-08-16 | 深度句式分析与批量导入合并到一个版本，装一次就齐 |
| 0.4.0 | 2026-08-16 | 新增批量导入：整个文件夹的稿件一次扫进来，按书名自动分组 |
| 0.3.0 | 2026-08-16 | 新增句式模式分析：统计九类句式占比与排列规律，看清一本书的行文节奏 |
| 0.2.0 | 2026-08-16 | 章节库管理：列出作品、查看章节、按章阅读，全程在对话里完成 |

---

## [9.1.0] - 2027-01-01

**0 新增工具（保持 9 个正交工具、13 条 HTTP 路由、零联网与纯文本书库格式完全兼容）**，聚焦**跨插件生态解耦与会话级零污染**：引入 `dsh-plugin-picker` 会话级提示词开关兼容与官方只读扩展桥 `dsh-novel-writer.bridge.v1`，让绘图、视频、分镜等独立配套插件能够无缝协同官方写作内核，而无需 fork 魔改或停用原版插件。

### 新增功能

- **官方只读跨插件扩展桥 `lib/bridge.js`（`dsh-novel-writer.bridge.v1`）**：
  - 在宿主 `apply(ctx, config)` 启动时自动冻结挂载至 `globalThis[Symbol.for("dsh-novel-writer.bridge.v1")]`（支持宿主 `dispose` 精准卸载），并同步在 `package.json` 暴露 `"./bridge": "./lib/bridge.js"`。
  - 提供 7 个受控只读接口：`getLibraryRoot`、`listBooks`、`listChapters`、`resolveBookDir`、`resolvePluginDataDir`、`readChapter`、`readSettings`。
  - **严格安全与只读边界**：外置插件数据目录强制隔离在 `<书库>/.novel-writer/extensions/<namespace>/[<book>]`，绝不触碰内核 `settings/`、`plots/`、`cache.sqlite` 等存储区；严格拦截非法书名、空串、路径分隔符、`..` 穿越片段及非法命名空间；`readSettings` 返回 `structuredClone` 深拷贝防篡改；全程零写盘副作用。
- **`dsh-plugin-picker` 会话级提示词开关兼容（PR #4，by [@herlzimay-sudo](https://github.com/herlzimay-sudo)）**：
  - 在 `lib/index.js` 接入 `globalThis[Symbol.for("dsh-plugin-picker.gate.v1")]` 会话 gate：未安装 picker 时保持原行为（零开销）；当本会话未勾选「小说写作助手」时，三段动态系统提示（`novel-writing`、`:raw-writing`、`:chat-writing`）自动返回空串撤回注入，减少对非写作会话与本地小模型的上下文干扰。
  - 契约版本不符或回调抛错时采用 fail-closed 安全策略，并通过 `logEvent("internal", { tool: "pickerGate", status: "failed", level: "warn", ... })` 进程内去重留痕一次，兼顾可诊断性与零刷屏。

### 技术与测试

- 同步更新 `ARCHITECTURE.md`（顶层 `lib/*.js` 登记 `lib/bridge.js`，26 → 27 个模块）。
- 新增第 53 套回归测试 `test/tools/picker-gate-test.mjs` 与第 54 套回归测试 `test/tools/bridge-v1-test.mjs`，全仓共计 **54 套测试**与全部 6 项发布门禁全绿通过。

## [9.0.0] - 2027-01-01

**v9.0 正式版（GA，发布至 `npm --tag latest` 与官方 MCP Registry；含显式 Breaking Change：`22 → 9` 工具合并、`METRIC_CALIBER = "v9.0.0"`、`EMBED_DIM = 512`）**。本版本在 `v9.0.0-alpha.1` 预览验证基础上正式转正，以「插件只做大模型做不到的事」为核心重构原则：强化跨章记忆、同书稳健自比、原著锚段与确定性防 AI 味，果断切掉跨书伪客观氛围/情绪打分、重叠工具入口与重复工作流提示词。纯文本书库目录格式（`novels/<书名>/` 与 `.novel-writer/`）完全兼容，旧 SQLite 派生缓存随 `caliber = v9.0.0` / `dim = 512` 自动失效重算。

### 重大架构变更（Breaking Changes）

- **22 工具一步收束为 9 个正交领域工具（MCP schema `14,933 → 6,752` 字符，直降 54.8%）**：
  - `novel_library`（合并 `books` / `chapters` / `read` / `import` / `delete`）
  - `novel_brief`（原 `novel_chapter_brief`）
  - `novel_write`（合并 `new_chapter` 与 `draft`）
  - `novel_review`（合并 `fix_plan`、`style_check` 与 `continuity_check`）
  - `novel_style`（合并精简版 `style_report` 与 `sentence_analysis`）
  - `novel_bible`（合并 `settings` / `outline` / `lexicon` / `summary`，原 `novel_keywords` 候选扫描并入 `section="lexicon"`）
  - `novel_plot`（伏笔与跨章结构图，`done` 迁移为 `resolve`）
  - `novel_search`（原 `semantic_search`）
  - `novel_system`（合并 `sentence_config` 与 `diagnose`，恒可见防死锁）
- **物理退役跨书伪客观模块**：删除 `lib/vibe.js`（901 行 12 轴氛围光谱）与 `lib/lexicons/dutir_seven.json.gz`（154 KB），移除 `emotionComplexity`、29 项 `detectImplicitEmotions` 隐性情绪原型与 `skeletons` 句式骨架；`lib/analysis.js` 从 128 KB 瘦身至 26.5 KB，专注客观句式、节奏与密度统计。
- **系统提示词矩阵退场，规则收归 `SKILL.md` 单一事实源**：废除 `systemPromptMode`（3 档）× `promptScene`（5 场景）× `leanWorkflow` 重复文案；主 `systemPrompt` 默认 **0 token**，保留 `rawWriting` / `chatWriting` 按需运行时闸门及可选 1 行 `features.fallbackPromptHint` 兜底开关。

### 新增功能与核心升级

- **单遍共享文本帧 `lib/core/text-frame.js`（Layer 0 零依赖）**：统一 CRLF 归一、行偏移、Markdown 标题/分隔线切段、保留闭引号切句（`splitRawSentences`）与惰性 `O(N)` 栈式引号掩码，解除 `style-metrics.js` 对 `analysis.js` 的旧依赖。
- **六维同书稳健基线升级为 `Median + MAD`（`METRIC_CALIBER = "v9.0.0"`）**：设定 `MIN_ROBUST_CHAPTERS = 5`（不含本章）、`ROBUST_Z_OUT = 2.5` 与 `ROBUST_REL_FLOOR = 0.10`（防小场景带 MAD 聚集塌缩），小样本（`n < 5`）与零离散（`MAD = 0`）均显式回退、绝不除零；实测 27 章真实长篇全书误报章数从 52% 降至 18.5%。
- **无标签 512 维同书语义气质云（`lib/vector-audit.js` + `lib/embedding.js`）**：保留随包离线 ONNX 模型（`bge-small-zh-v1.5`），去除 `512 → 128` 1/4 有损抽样；新增 `auditChapterToneDrift` 以无监督质心 + Median/MAD 检测同书语义漂移，并直接召回 Top-3 原著锚段与 Top-2 偏离块交由宿主大模型结合上下文判断氛围。

### 体验优化与升级兜底

- **MCP 平滑迁移提示**：客户端若仍调用旧版 22 工具名，MCP 服务器返回标准 `-32602` 错误并附带精确的「旧工具 → 新工具及参数」迁移指路；全仓用户可见文案与错误建议已通过词法守卫清零旧工具名引用。
- **旧配置零干扰与自动清理**：从 v8.x 升级后，原有 `state.json` 不会误关新版 9 工具，`writeSentenceState` 在下次写盘时自动清理旧版已退役工具键与提示词矩阵僵尸键。
- **前端面板与文档站同步瘦身**：`client/` 对齐 9 工具与单一 `fallbackPromptHint`，`tools/build-client.mjs` 新增词法安全去注释使 `lib/client.js` 从 **515.6 KB 降至 382.4 KB（-25.8%）**；`docs/` 重整为 9 篇工具技术文档并附 `22 → 9` 迁移对照表，全仓 52 套测试与全部 6 项发布门禁全绿。

### 升级须知（从 v8.4.0 迁移）

- **书库零迁移成本**：现有 `novels/<书名>/` 正文、设定、大纲、伏笔与词表文件格式完全不变；首次运行风格/向量分析时自动按 `v9.0.0` / 512 维重算本地 SQLite 派生缓存。
- **MCP / DSH 客户端检查**：若在自定义工作流或工具白名单中写死了旧工具名，请参照 [README `22 → 9` 迁移表](https://github.com/siweina/dsh-novel-writer#v84--v90-工具迁移对照22--9) 替换为 9 个新入口；若从 `9.0.0-alpha.1` 升级，直接更新至 `9.0.0` 即可，无额外 Breaking Change。

## [9.0.0-alpha.1] - 2026-12-17

**v9.0 预览版（面向 `npm publish --tag next`，含显式 Breaking Change：`22 → 9` 工具合并、`METRIC_CALIBER = "v9.0.0"`、`EMBED_DIM = 512`）**。核心指导原则改为「插件只做大模型做不到的事」：做强跨章记忆、同书稳健自比、原著锚段与确定性防 AI 味，果断切掉跨书伪客观氛围/情绪打分、重叠工具入口与重复工作流提示词。纯文本书库目录格式（`novels/<书名>/` 与 `.novel-writer/`）完全兼容，旧 SQLite 派生缓存随 `caliber = v9.0.0` / `dim = 512` 自动失效重算；MCP 调用旧工具名时返回 `-32602` 并附带精确的「旧 → 新」迁移指引，`state.json` 在下次写盘时自动清理旧版僵尸键。

### 重大架构变更（Breaking Changes）

- **22 工具一步收束为 9 个正交领域工具（MCP schema `14,933 → 6,752` 字符，直降 54.8%）**：
  - `novel_library`（合并 `books / chapters / read / import / delete`）
  - `novel_brief`（原 `novel_chapter_brief`）
  - `novel_write`（合并 `new_chapter` 与 `draft`）
  - `novel_review`（合并 `fix_plan`、`style_check` 与 `continuity_check`）
  - `novel_style`（合并精简版 `style_report` 与 `sentence_analysis`）
  - `novel_bible`（合并 `settings / outline / lexicon / summary`）
  - `novel_plot`（伏笔与跨章结构图）
  - `novel_search`（原 `semantic_search`，淘汰独立 `novel_keywords`）
  - `novel_system`（合并 `sentence_config` 与 `diagnose`，恒可见防死锁）
- **物理退役跨书伪客观模块**：删除 `lib/vibe.js`（901 行 12 轴氛围光谱）与 `lib/lexicons/dutir_seven.json.gz`（154 KB），移除 `emotionComplexity`、29 项 `detectImplicitEmotions` 隐性情绪原型与 `skeletons` 句式骨架；`lib/analysis.js` 从 128 KB 瘦身至 26.5 KB（专注客观句式/节奏/密度分析）。
- **系统提示词矩阵退场，规则收归 `SKILL.md` 单一事实源**：废除 `systemPromptMode`（3 档）× `promptScene`（5 场景）× `leanWorkflow` 重复文案；主 `systemPrompt` 默认 **0 token**，保留 `rawWriting` / `chatWriting` 按需运行时闸门及可选 1 行 `features.fallbackPromptHint` 兜底开关。

### 核心升级与体验优化

- **单遍共享文本帧 `lib/core/text-frame.js`（Layer 0 零依赖）**：统一 CRLF 归一、行偏移、Markdown 标题/分隔线切段、保留闭引号切句（`splitRawSentences`）与惰性 `O(N)` 栈式引号掩码，解除 `style-metrics.js` 对 `analysis.js` 的旧依赖。
- **六维同书稳健基线升级为 `Median + MAD`（`METRIC_CALIBER = "v9.0.0"`）**：设定 `MIN_ROBUST_CHAPTERS = 5`（不含本章）、`ROBUST_Z_OUT = 2.5` 与 `ROBUST_REL_FLOOR = 0.10`（防小场景带 MAD 聚集塌缩），小样本（`n < 5`）与零离散（`MAD = 0`）均显式回退、绝不除零；实测 27 章真实长篇全书误报章数从 52% 降至 18.5%。
- **无标签 512 维同书语义气质云（`lib/vector-audit.js` + `lib/embedding.js`）**：保留随包离线 ONNX 模型，去除 `512 → 128` 1/4 有损抽样，新增 `auditChapterToneDrift` 以无监督质心 + Median/MAD 检测同书语义漂移并直接召回 Top-3 原著锚段交由宿主大模型体悟氛围。
- **前端面板与文档站同步瘦身**：`client/` 对齐 9 工具与单一 `fallbackPromptHint`，`tools/build-client.mjs` 增加词法安全去注释瘦身使 `lib/client.js` 从 **515.6 KB 降至 382.4 KB（-25.8%）**；`docs/` 重整为 9 篇工具技术文档并附 `22 → 9` 迁移对照表，52 套测试与全部 6 项发布门禁全绿。

---

## [8.4.0] - 2026-12-06

**0 新增工具（保持 22 工具与 13 条 HTTP 路由零兼容破坏）**，聚焦中文长篇本地分析引擎热路径提速、氛围光谱长篇情绪密度公式纠偏、测试套件按业务域结构化收编，以及 GitHub Pages 宣传主页与 22 工具技术文档站交互焕新；全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook 与纯文本书库格式保持**零兼容破坏**。

### 体验优化

- **核心分析与氛围扫描热路径提速（零口径变化，`lib/analysis.js`、`lib/vibe.js`）**：
  - `lib/analysis.js` 的 `scanEmotionHits`、`valenceSeries` 与 `emotionOf` DUTIR 27k 兜底匹配，以及 `lib/vibe.js` 的 `WEB_NOVEL_SIGNALS` 网文词群扫描，全面改用模块级预编译前缀树（Trie）、`Set` 常量查找与 `dutirMaxLenByChar` 首字长度表，消除每次调用对 `VALENCE_WORDS` 的重复排序、内层 `subarray().some()` 分配与 20 万字长篇巨型 n-gram `Map` 内存开销。
  - 实测 10 万字中文语料：`analyzeText` 由 `185ms` 降至 `131ms`，`computeVibe` 由 `~20ms` 降至 `~6–7ms`（约 3× 提速），全部输出数值与旧版**逐位一致**。
- **宣传主页与 22 工具技术文档站焕新（`docs/`）**：同步记录 GitHub Pages 宣传主页与 22 工具技术文档站重构——全面支持浅/深双主题切换、微软商店风格悬停浮卡与平滑转场动画、`Ctrl+K`（或 `/`）全局模糊搜索 22 个工具，以及文档页间 PJAX 软导航与进度条体验升级。

### 问题修复

- **长篇氛围情绪直给词密度饱和纠偏（`lib/vibe.js`）**：修复情绪直给词密度原先按绝对命中次数 `×0.04` 计算、导致长篇小说（全书累计命中 ≥25 次）恒饱和在 `1.0` 的口径缺陷；改为按千字密度归一化 `emoScaleK = Math.max(2.5, text.length / 1000)`，其中 `emoDensity(count) = Math.min(1, ((count || 0) / emoScaleK) * 0.1)`——≤2,500 字文本与旧口径完全连续一致，长篇文本达到每千字 10 次命中时才饱和至 `1.0`。

### 技术与测试

- **测试目录按业务域收编与递归发现（`test/`）**：升级 `test/run-tests.mjs` 支持递归扫描 `**/*-test.mjs`；保留 8 个顶层固定入口（`architecture-guard` / `client-build` / `client` / `e2e` / `mcp` / `style-rule` / `ui-structure` / `unit`），其余测试套数按业务域归入 `test/engines/`（19 套）、`test/tools/`（15 套）、`test/storage/`（4 套）与 `test/regressions/`（5 套，含新增第 51 套回归测试 `test/regressions/v840-perf-vibe-test.mjs`），全仓共计 **51 套测试**。
- **架构地图与发布门禁同步**：同步更新 `ARCHITECTURE.md`（50→51 套及四域目录说明）、`docs/tools/novel-style-report.html` 与 `docs/tools/index.html`，并通过 `tools/bump-version.mjs` 与 `tools/check-release.mjs` 校验全仓版本号 `8.4.0` 一致性。

## [8.3.1] - 2026-11-29

**0 新增工具（保持 22 工具与 13 路由不变）**，围绕 v8.3.0 源码审计发现完成系统性缺陷修复、安全与并发边界加固以及工程死代码清理：重点重构对话占比与节奏扫描的对白引号/边界状态机，修补词表误报、中文小数、工具字段更新与只读缓存隔离缺陷，并强化跨进程文件锁、导入排他写入、回环权限与题材包文件名规范化；全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook 与纯文本书库格式保持**零兼容破坏**。

### 问题修复

- **对话占比与跨段对白统计精度（`lib/style-metrics.js`）**：将 `measureDialogueRatio` 重写为逐行 `O(N)` 栈式引号配对（`measureDialogueLine`），限定 ASCII 直引号 `"` 仅在单行内配对并正确累加嵌套引号；仅在无插入旁白介入时按 GB/T 15834 识别连续段首跨段对白，遇 `>= 2` 空行或旁白打断即回退，文件末尾未闭合引号贡献归零。
- **节奏单调扫描、代码点截断与复测保真（`lib/chapter-diagnose.js`、`lib/fixplan.js`）**：
  - 将 `scanCadenceMonotony` 的 `buildQuoteMask` 重写为差分数组 + 嵌套栈掩码，未闭合中文开引号从开引号起静音至段末（不误伤前方旁白），未闭合 ASCII `"`（行首或 `:` / `：` / `,` / `，` 后）限行静音并在换行处切断；`splitCadenceSentences` 按引号掩码隔离对白片段防跨对白串句，句末标点补齐省略号 `…`（连续 `……` 归并收口）并移出分号 `；`，支持跨单空行段落收集三连同构候选并在代码块、结构行、对白或 `>= 2` 空行处阻断。
  - 新增 `truncateCodePoints` 替代 `.slice(0, 80)`，防止 `locate.excerpt`、`triples[].excerpt` 与 `denseEnums[].clause` 在 UTF-16 代理对中间截断产生孤立代理项。
  - 修复 `verifyFixPlan` 对被按书基线豁免的 `cadence_triple` / `cadence_enum`（`skippedCadenceKinds`）误判为 `resolved` 的问题，统一保留为 `pending` 并在 `summary` 中附带豁免说明。
- **翻译腔与淡化词表误报收敛（`lib/lexicons/slop.js`、`lib/explicit.js`）**：为 `ai_ese`「当…时」规则补全「适/得/失/不/充/承/顺/便/叮/武/亚当」及「当作/当做/当成/当值/当务/当地…/当事…/当局…/当众…/当面…/当时」等构词守卫；收紧 `SOFTENING_RULES` 中 `skipPhrase` 正则，仅在「略过/跳过」紧随情节/内容词或处于「此处/这里/以下/下面…」语境时命中，消除日常动作描写误伤。
- **中文小数解析、大纲空正文过滤与编码兼容（`lib/tools/continuity.js`、`lib/core/creation.js`）**：`novel_continuity_check` 新增中文小数 + 量级单位解析与匹配分支（支持「三点五万」「二点五亿」「零点五万」且不误伤「重点五万」及无单位「一点钟」）；`outlineNumbers`、`createOutlineTool` 与 `detectChapterBridge` 过滤 `OUTLINE_LINE_RE` 命中但正文为空的标题行；`syncCreationProfileFiles` 统一改用 `readTextFile` 处理编码与 BOM 兼容。
- **词表/时间线字段更新与伏笔关键词采样（`lib/tools/writing.js`、`lib/tools/story.js`、`lib/core/stores.js`）**：修复 `novel_lexicon` `update` 无法将 `kind`/`scene`/`note` 清为空串、无法复位 `priority` 为 `"normal"`/`""`、空白 `newTerm` 静默忽略及零字段更新仍报成功的问题（在缺失词条检查后强制校验至少提供一项修改字段）；修复 `novel_settings` `update` 在非 `timeline` 类别误校验或写入 `day` 的问题；优化 `plotKeywords` 为位置/非停用词得分分层桶采样（`pickStratifiedBucket`），避免 8 个关键词挤占开头段落或被 4 字滑窗占满。
- **只读语义检索禁删缓存与清理接口（`lib/vibe.js`、`lib/db.js`）**：`lib/db.js` 新增 `deleteAnalysisCache`（库不存在时返回 `0` 且不创建空库）；`semanticStyleDistances` 在 `readOnly` 模式下遇指纹一致但损坏的缓存条目时跳过删库与删除旧版文件，严守只读不落盘契约。
- **审计任务书 `1..N` 行号约束与诊断面板交互修复（`lib/audit.js`、`client/controller/diagnose.js`、`client/views/diagnose.js`、`lib/client.js`）**：`buildAuditBrief` 硬约束明确告知模型仅 `1..N` 范围内的行号偏差会自动修正（`corrected`），行号越界（`< 1` 或 `> N`）或非整数直接判废，与 `verifyAuditClaims` 严格契约对齐；诊断与草稿镜像面板在切换书名/章节、修改断言或发起请求期间及时作废过期 `auditReqId`/`draftReqId`、清空过时结果并禁用相关输入框。

### 安全与边界加固

- **跨进程锁原子性重构（`lib/core/state.js`）**：`acquireFileLock` 改用唯一临时文件 + `link()` 原子占位（仅在 `EXDEV`/`EPERM`/`ENOSYS`/`ENOTSUP` 回退直写 `wx`），引入 `LOCK_EMPTY_GRACE_MS`（500ms）与有限次 `EPERM` 退避重试（`LOCK_EPERM_MAX_RETRIES = 6`，区分只读目录立即回退与 Windows `STATUS_DELETE_PENDING` 瞬时占用），消除空锁竞态与误删。
- **章号解析、目录冲突与排他导入（`lib/core/text.js`、`lib/tools/library.js`）**：`parseChapterNumber` 要求尾部纯数字前具备明确分隔符（空白/`. _ - — ~`）或位于行首，拒绝「番外1」「后记2」「v2」误判为正文章号，并与 `normalizeChapterKey` 统一口径；`nextFreeChapterFile` 遇到非 `ENOENT` 目录异常时按重名冲突处理；`novel_import` 按书加 `withFileTx` 锁并使用 `COPYFILE_EXCL` 排他拷贝（撞名递增重试上限 32 次）；`deleteBookDispatch` 在无任何可清理目标且无空目录时返回明确未找到提示。
- **接口回环隔离与 MCP/Web UI 运行时健壮性（`lib/tools/system.js`、`mcp/server.mjs`、`lib/web-ui.js`）**：`/api/dsh-novel-writer/metric-caliber` 的 `POST` 写口径操作严格限定本机回环访问（不再受 `allowLanState: true` 放宽）；`mcp/server.mjs` 在 `ALLOW_EXTERNAL_SRC` 时保留已解析 `src` 路径，并为 `--ui` 传入 `onError` 仅写 `stderr`；`startWebUiServer` 监听启动后的持续 `error` 事件以防未捕获异常崩溃。
- **题材规则包大小写 ID 冲突与路径规范化（`lib/packs.js`）**：`getPackSnapshot` 检测并跳过大小写重复的自定义规则包 ID 并记录告警/日志；`parsePackInput`、`saveCustomPack` 与 `deleteCustomPack` 通过 `findCustomPackById` 与 `safeCustomPackFileName` 复用既有安全文件名，防止大小写差异绕过冲突检测或路径穿越。
- **缓存前缀正则收紧与容器/Smithery 配置对齐（`lib/tools/shared.js`、`Dockerfile`、`smithery.yaml`）**：`pruneAnalysisReports` 的 `keywords` 分支严格匹配 `^keywords-[0-9a-f]{12}\.json$`；`Dockerfile` 示例书路径修正为 `/novels/novels/示例书/第01章.md`；`smithery.yaml` 明确 `root` 需指向包含 `novels/` 的书库根目录并修剪空白参数。

### 架构与工程清理

- **死代码与冗余导出清理（`lib/core/text.js`、`lib/core/state.js`、`lib/manifest.js`、`lib/node-version.js`、`lib/tools/writing.js`、`lib/tools/story.js`、`lib/tools/continuity.js`、`mcp/server.mjs`）**：移除已无生产调用的 `draftFileFor`（统一由 `resolveDraftTarget(...).file` 替代）、`LOCK_TIMEOUT_MS` 多余导出（保留 `LOCK_STALE_MS` 供测试契约）、未使用常量 `LIBRARY_DATA_SUBDIRS`、`lib/node-version.js` 内部常量多余导出、`mcp/server.mjs` 冗余 `existsSync` 导入，以及工具模块内部非公共导出（`isLeanWorkflow`、`dropNullDeep` 与 `lib/tools/continuity.js` 内部辅助函数）。
- **有意保留边界注解（`lib/core/stores.js`、`antigravity/sidecars/panel/main.mjs`）**：为刻意保留的同步接口 `readBookCreationProfileSync` 补充 JSDoc 与测试覆盖说明；为 `antigravity/sidecars/panel/main.mjs` `staticPaths` 补充刻意省略 `/preload.js` 的注释（避免遮蔽宿主原生 `window.sidecar` 桥接）。
- **IDE 本地目录忽略与打包排除对齐（`.gitignore`、`tools/install-desktop.mjs`、`tools/package-release.mjs`）**：三处同步排除 `.vs/`、`.vscode/`、`.idea/` 目录。

### 技术与测试

- **测试、文档与发布同步**：新增第 50 套回归测试 `test/v831-audit-fixes-test.mjs`（24 项用例，含真实 `~/.dsh` 与 `~/.gemini` SHA-256 隔离守卫）；`test/chat-writing-test.mjs` 2 处调用迁移至 `resolveDraftTarget(...).file`；`docs/tools/novel-draft.html` 标注 `resolveDraftTarget` 已替代旧版 `draftFileFor` / `draftStateFileFor`；`tools/bump-version.mjs` 同步全仓版本至 `8.3.1`，并更新 `ARCHITECTURE.md` 测试计数（49→50）。

## [8.3.0] - 2026-11-24

**0 新增工具（保持 22 工具与 13 路由不变）**，将去 AI 味高价值能力直接融入既有诊断与改稿链路：同步增强中文翻译腔/套话词表覆盖、补齐轻量句式单调与顿号密集并列识别，并在改稿链路明确「最小改动 + 信息守恒」护栏；全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook、`diagnoseChapterSymptoms` 7 键契约与纯文本书库格式保持**零兼容破坏**。

### 新增功能

- **套话词表 `ai_ese` 补强（`lib/lexicons/slop.js`，10→14 条，总计 73→77 条）**：新增翻案腔否定对举（`不是/并非/不在于…而是/而在于`）、评述对举（`与其说…不如说` / `看似/表面上…实则/实际上`）、欧化前置时间从句（`当…时，`，带「当然/当天/应当」等构词守卫）、欧化多层「的」嵌套长前置定语（排除 `、` 并列防误杀），并温和扩展前置话题壳（`对于…而言/来说`、`就…而言`，保持「对他来说」0 误杀）；全部归入 `ai_ese`，天然享受引号内台词静音、原著高频词自豁免与 `validatePattern` 正则安全门禁，写盘体检、开写防污染处方、改稿台与对抗审计四条链路自动同步生效。
- **轻量句式单调与密集并列检测（`lib/chapter-diagnose.js` + `lib/fixplan.js`）**：新增纯规则零依赖 `scanCadenceMonotony(text)`，识别连续三句高度同构（同主语 / 三连问句 / 多分句等长骨架，跳过短白描与引号内台词）与单分句顿号密集并列（≥4 项且整章 ≥2 处才提示，避免误伤单次正常列举）；以保守优先级（`severity 2–3`、`effort 2`）接入 `novel_fix_plan` 的 `cadence` 检查域，支持稳定 `issueIdentity` 复测核销与按书基线自动豁免（原作者自身高频使用不误报），不破坏 `diagnoseChapterSymptoms` 既有 7 键契约。

### 体验优化

- **「最小改动 + 信息守恒」改稿护栏（`lib/prompts.js`、`skills/novel-writing/SKILL.md`、`lib/tools/style.js`）**：明确改稿只动命中处、不顺手润色相邻句、保留原文事实/设定/人物动作与限定词（不篡改判断强度）、不为造参差硬拆顺畅句子，全量维持既有提示词与 `SKILL.md` 体积上限。

### 技术与测试

- **测试与发布门禁**：扩充 `test/slop-regex-safety-test.mjs` 正负样本与引号静音用例，新增第 49 套测试 `test/v830-anti-ai-tone-test.mjs`（含真实 `~/.dsh` 与 `~/.gemini` SHA-256 隔离守卫）；同步更新 `ARCHITECTURE.md` 架构地图测试套件计数与模块职责说明。

## [8.2.0] - 2026-11-21（含 8.1.0 累计变更）

**工程整备与全仓深度加固双版本发布**：`8.1.0` 完成仓库架构地图、前端源路径与模块边界整理（`domain.js` 无环 DAG 六模块拆分，导出面零变化），`8.2.0` 随即完成围绕安全边界、存储并发一致性、本地分析引擎与 React 18 兼容性的系统性加固。两次升级合计保持全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook、UI 视觉表现、纯文本书库格式与 Node `>=22.13.0` 运行环境要求**零兼容破坏**；测试套件由 46 套增至 **48 套**（新增 `architecture-guard-test` 与 8.2.0 加固回归）。

### 版本演进总览

| 版本 | 日期 | 核心定位 | 主要变化 |
| --- | --- | --- | --- |
| **v8.1.0** | 2026-11-21 | 工程结构可读性与模块边界 | 新增 `ARCHITECTURE.md` 架构地图；前端源提升至顶层 `client/` 并清除 11 个 `V6-` 历史前缀；`lib/core/domain.js` 拆为无环 DAG 六模块（barrel 透传 72/72 零变化）；`lib/client.js` 加防误改警示头；新增第 47 套 `architecture-guard-test` |
| **v8.2.0** | 2026-11-21 | 全仓深度审计与系统性加固 | Host 校验/Userinfo-Path 绕过与 LAN 写接口暴露收紧；`writeSentenceState` 跨进程锁与回收站同秒并发碰撞修复；ONNX 单线程 WASM 串行推理队列；`validatePattern` 可空分组重复检测 + 线性分支去误杀；`PrimitiveBoundary` 无 Hook 官方原语隔离等 30+ 项修复 |

### v8.1.0 - 2026-11-21

**工程结构可读性与模块边界升级**：补齐仓库架构地图、清理前端源码路径与历史命名前缀、拆分 `lib/core/domain.js` 为 6 个无环子模块，并新增架构守卫回归测试；全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook、UI 视觉表现与 Node `>=22.13.0` 运行环境要求保持**零兼容破坏**。

#### 其他变更

- **新增仓库架构地图 [`ARCHITECTURE.md`](ARCHITECTURE.md)**：一次理清产品代码 / 前端源 / 构建产物 / 安装器 / 开发测试脚手架边界、`lib/` 全部 27 个顶层文件 + `lib/core/` 子域职责与 `diagnose.js` / `chapter-diagnose.js` 辨析，以及跨层数据流；同步在 [README.md](README.md) 与 [README.en.md](README.en.md) 顶部补充 [`ARCHITECTURE.md`](ARCHITECTURE.md) 入口与 `client/` 构建说明。
- **构建产物防误改警示头**：为构建产物 `lib/client.js` 第 1 行添加醒目 `/* AUTO-GENERATED FILE — DO NOT EDIT DIRECTLY! ... */` 警示头，防止直接手改生成产物。
- **前端源目录提升至顶层 `client/`**：将前端源目录 `tools/client-src/` 提升至顶层 `client/`（清理 `tools/` 混合边界），移除 11 个 `V6-` 历史前缀及 2 个零代码退役占位文件（图标迁至 `client/icons/*.js`、UIKit 迁至 `client/uikit/*.js`、组件样式迁至 `client/styles/components.css`，构建块标记统一改为 `client:icons` / `client:uikit` / `client:css`，共 `39` JS + `3` CSS，同步更新 `tools/build-client.mjs` 与 `tools/install-desktop.mjs`）。
- **`lib/core/domain.js` 无环 DAG 六模块拆分**：将 2,763 行次级巨石 `lib/core/domain.js` 按严密无环 DAG 拆分为 6 个语义子模块（Layer 3A：`stores.js` / `lexicon.js` / `rules.js` / `baseline.js`；Layer 3B：`analysis-cache.js` / `creation.js`，每个 `< 620` 行），`lib/core/domain.js` 收敛为 18 行纯兼容透传桶，保证 `domain.js`（72/72）与 `lib/core.js`（180/180）导出零变化。
- **新增第 47 套自动化回归测试 `test/architecture-guard-test.mjs`**：自动守卫架构地图完整性、`lib/client.js` 生成头、零 `V6-` 残留与 6 模块行数/无环边界。
- **零兼容破坏**：全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook、UI 视觉表现与 Node `>=22.13.0` 运行环境要求保持完全不变。

### v8.2.0 - 2026-11-21

**全仓深度审计与系统性加固**：围绕安全边界、存储并发一致性、本地分析引擎与写作闭环精度、以及 Web UI 前端 React 18 兼容性完成全面整修；全部 22 个 MCP/DSH 工具、13 条 HTTP 路由、12 个 React Hook、UI 视觉风格与纯文本书库格式保持**零兼容破坏**。

#### 核心安全与宿主/Sidecar 稳定性

- **Antigravity Sidecar 与独立 Web UI 修复**：修复 Antigravity Sidecar 拦截 `global.fetch` 时的重入递归栈溢出；修复 Sidecar 与独立 Web UI 默认将 `cwd` 硬钉为 `config.root` 导致忽略 `lastRoot` 且禁用面板修改书库根的问题。
- **局域网访问与 `Host` 校验加固**：修复 `allowLanState: true` 场景下 `/reveal` 与写接口意外向局域网暴露，以及 `Host` 请求头携带 userinfo/path 绕过校验的安全隐患。
- **MCP 书库路径沙箱与请求健壮性**：对齐 `sanitizeSegment` 命名边界，结合 `lstatSync`/`readlinkSync` 阻断悬空符号链接逃逸，相对 `src`/`root` 路径统一按书库根解析；拒绝嵌套批量 JSON-RPC 请求并补齐顶层异常 TDZ 防护。
- **题材规则包路径与 ReDoS 安全**：修复规则包加载依赖 `existsSync` 导致的悬空符号链接绕过，补齐大小写无关的内置包 ID 保护与 Windows 保留文件名拦截；加固 `validatePattern` 对可空分组重复、前导字面与标点采样的 ReDoS 检测，同时消除对线性分支正则（如 `上\d+柱香|点\d+根蜡烛`、`\d+年\d+月`）的误杀。

#### 存储并发与数据安全

- **跨进程写锁与事务队列**：`writeSentenceState` 接入跨进程文件锁 `withFileTx`，并加固锁文件唯一 nonce 校验、非忙等退避重试与进程内队列归一化。
- **按书删除与回收站原子一致性**：修复 `applyBookDelete` 在 `manifest.json` 写入失败后仍误删 `state.json` 设定条目的顺序缺陷，补齐 `safeBook` 创作资料目录清理与删后复核 `rawBook` 追踪；修复回收站秒级并发碰撞（`createUniqueTrashDir`）、`manifest.json` 载荷冲突与 `purgeTrash` 统计口径。
- **配置损坏容错防护**：修复 `readPlots` 遇到损坏文件时静默回滚读取旧版文件的问题；修复 `POST /packs` 绑定操作在设定文件损坏时误清空全书设定的隐患。
- **SQLite 缓存与日志可靠性**：修复 `lib/db.js` 损坏自愈时遗漏 `-journal` 伴生文件、只读连接 `busy_timeout` 及 `readAuditVectors` 脏缓存残留；修复 `POST /baseline` 事务锁保护，以及事件日志按 UTF-8 字节边界安全截断与无效时间戳过滤。

#### 引擎精度与写作闭环一致性

- **本地 ONNX 推理稳定性**：修复单线程 WASM ONNX 并发推理触发 Emscripten 栈破坏崩溃的问题（引入推理串行队列并使 `embedMany` 严格顺序执行）。
- **句式、引号与情绪计量精度**：修复 `AMBIGUOUS_CARRIERS["奔跑"]` 触发词自命中、嵌套中文引号状态机、ASCII 直引号切句与隐式情绪比例上限出现 `1.01` 的计算误差。
- **规则、词表与文化基准判定**：修复 `checkOutlineFulfillment` 字面扫描未剥离 Markdown 标题导致绕过审计、`resolveAmbiguousCarriers` 歧义权重减半、`hintCulture` 否定语境反转与现代都市分支识别、内联规则包 `id` 展开顺序、`parseLexiconLine` TSV 空列折叠及 `mergeLexiconEntries` 字段无法复位/清空的问题。
- **开写包、改稿台与自检闭环对齐**：修复 `brief.js` 接入场景分带 `selectSceneBaseline`、设定损坏时不静默注入默认禁词表及草稿路径对齐；修复 `fixplan.js` 衔接/伏笔/大纲子句跳过状态误核销，改稿台与自检统一接入按书 `readBookCreationProfile`，且只读复测严格不写 `cache.sqlite`。
- **诊断、连贯性与工具层细节整修**：修复 `chapter-diagnose.js` 末段行号与感官/元指令判定、`obligations.js` 连词切分、`audit.js` 题材包与 `slopMuteCategories` 同步、`graph.js` 占位章号隔离、`rawguard.js` 取消信号与空重试流、`vibe.js`/`vector-audit.js` 跨模型缓存隔离、`explicit.js` 长篇舍入精度、`prompts.js` 缺省精简档、`update-check.js` 预发布/数字前缀解析、`diagnose.js` 不可读目录与大包判定、`continuity.js` OOC `n=5` 样本与复合中文/小数数字口径，以及 `novel_diagnose` 禁用守卫、`novel_settings`/`summary`/`plot` 只读查询免写锁等工具层修复。

#### 前端界面与 React 18 兼容性

- **官方原语无 Hook 隔离**：将 `NW_UI` 官方原语适配层重构为无 Hook 的 `PrimitiveBoundary` 渲染隔离，彻底消除 React Rules of Hooks 违规风险。
- **状态显示与删除交互修复**：修复 `chatWriting` 前端默认开关状态反转（首页功能计数正确显示 `6/7`）；修复回收站彻底删除确认弹窗双 `{target}` 占位符与空目录可删判定，以及选择性清理后的残留误报。
- **题材包导入与导出竞态加固**：为题材包导入预检引入独立 `packsImportReqId` 与已体检文本一致性校验，预检期间保留页面全局告警，导出动作不再误读已放弃的草稿内容。
- **面板生命周期与宿主席位同步**：修复 `load()`/`flushSave()` `rev` 竞态、`waitObserver` 泄漏、官方席位接管误杀 `langObserver`/定时器及 `openPanel` 官方席位切换逻辑。
- **样式、受控输入与发布门禁同步**：修复 CSS 层叠覆盖、受控输入框 `onChange` 绑定、中英文容差/草稿段头文案，以及安装与发布门禁脚本同步（将 `antigravity/plugin.json` 正式纳入 `bump-version` 与 `check-release` 校验）。

## [8.0.0] - 2026-11-20（含 7.6.0 / 7.7.0 / 7.8.0 累计变更）

从 `7.6.0` 到 `8.0.0` 的四次连续迭代沿着四条演进主线推进：**先完成 Web UI 四标签信息架构重组与多端独立/MCP/Antigravity 宿主适配（`7.6.0`），再上线「题材规则包工作室」打通可视化编排与离线安全分享导入（`7.7.0`），随后将单文件客户端拆分为 40 模块 + 7 重门禁确立前端工程底座（`7.8.0`），最终在 `8.0.0` 升级大书库 `node:sqlite` WAL 派生缓存与向量持久化、补齐跨进程 `<file>.lock` 文件锁并收敛按书局部 `creationProfile` 存储（`8.0.0`）**。全程保持 **22 个 MCP/DSH 工具契约、13 条 Web UI HTTP 路由、零 npm `devDependencies` 与既有书库纯文本正文/设定格式完全兼容**；仅 `v8.0.0` 将外部 MCP / 独立 CLI 运行时最低版本升至 **Node.js `>=22.13.0`**（DSH Desktop 内置 Node `24.21.0`，桌面端用户无感知升级）。

### 版本演进总览

| 版本 | 日期 | 核心定位 | 主要变化 | 测试与兼容 |
| --- | --- | --- | --- | --- |
| **v7.6.0** | 2026-11-20 | Web UI 重构与多端独立运行 | 首页重组为「工作台 / AI 与工具 / 体检与报告 / 维护与高级」四标签、5 组工作流开关 + 5 档预设/搜索；上线「题材规则包」视图与分场景基线展示；新增零依赖独立宿主 `lib/web-ui.js`（`npm run ui`）、`mcp/server.mjs --ui` 与 `antigravity/` 侧栏插件；回收站彻底删除升级为防误触书名输入确认 | 新增第 42 套回归测试 `test/web-ui-v760-test.mjs`；全量 42 套测试、22 工具、13 条 HTTP 路由与离线浏览器审校通过 |
| **v7.7.0** | 2026-11-20 | 题材规则包工作室 | 支持 Web UI 新建、派生微调（`extends`）与编辑自定义规则包；新增 `[DSH-PACK v1]` 剪贴板信封与 `.json` 导出、双通道安全导入预检（披露进提示词字段、ReDoS 剔除、冲突处理）；`lib/packs.js` 引入 `O(n)` 栈式 JSON 抽取（50 ms 预算）与 256 KB 守卫 | 新增第 43 套回归测试 `test/packs-studio-test.mjs`；43 套测试与 `client-test` / 浏览器深浅色实拍全通过 |
| **v7.8.0** | 2026-11-20 | 客户端源码模块化重构 | 将原 `8,028` 行单文件 `lib/client.js` 拆分为 `tools/client-src/` 下 **40 个 JS 模块 + 4 个 CSS 片段**；升级 `tools/build-client.mjs` 为七重构建前检查确定性装配器；非词典模块全部控制在 `< 600` 行，界面像素与交互行为零变化 | 新增第 44 套回归测试 `test/client-build-test.mjs`；44 套测试与 7.7.0 vs 7.8.0 视觉零差异验收通过 |
| **v8.0.0** | 2026-11-20 | 大书库 SQLite 底座、跨进程锁与运行时升级 | 外部 MCP/CLI 升至 Node `>=22.13.0`（`lib/node-version.js` + `mcp/server.mjs` 仅写 `stderr` 启动门禁）；新增 WAL `<书库>/.novel-writer/cache.sqlite`（`lib/db.js`）收口 5 类可重算缓存与 BLOB 向量并支持坏库自愈与严格只读；`withFileTx` 叠加 `<file>.lock` 跨进程锁；`creationProfile` 迁入按书 `settings/<book>.json`；清理 UI 与诊断文本 `**` 星号、英文单复数与 WAL 0 字节误报 | 新增第 45 / 46 套测试 `sqlite-storage-test.mjs` 与 `creation-profile-unify-test.mjs`；全量 **46 套测试**、`5/5` 变异测试与隔离浏览器复验全通过 |

---

### v7.6.0 - 2026-11-20

围绕「解决 Web UI 臃肿杂乱、在界面上接通 v7.5.0 新能力、让外部 MCP 与 Antigravity 用户也能直接打开 Web UI」三条目标完成全面升级。全插件 22 个工具语义、测量口径与 DSH 宿主扩展契约保持兼容，可直接升级使用。

#### 新增功能

- **独立零依赖 Web UI 宿主（`lib/web-ui.js`）与 CLI 入口（`npm run ui`）**：
  - 不依赖 DSH 客户端宿主即可通过内置 HTTP 服务器（仅绑定回环地址 `127.0.0.1`，严格校验 `Host`/`Origin`）直接运行完整 `lib/client.js` 面板。
  - 内置零依赖 React 18 兼容渲染/Hook 运行时（`/assets/react-shim.js`，支持就地 DOM 更新以保留输入框焦点与 `useState` / `useEffect` / `useRef` / `useId`）、完整的 `--dsw-*` 浅色/深色双主题令牌表（`/assets/theme.css`），以及顶部即时切换浅深色与中/英文的工具栏。
- **MCP `--ui` 参数直连与 Antigravity 侧栏插件支持**：
  - `mcp/server.mjs` 新增 `--ui`（或 `DSH_NOVEL_WRITER_UI=1`）与 `--ui-port <端口>` 参数：在拉起 stdio MCP 服务的同时附带启动本地 Web UI，启动 URL 仅写入 `stderr`，确保 `stdout` JSON-RPC 帧流纯净并在关闭 `stdin` 后自动清理退出。
  - 新增 `antigravity/` 侧栏插件包（`antigravity/plugin.json`、`antigravity/assets/logo.svg`、`antigravity/sidecars/panel/sidecar.json` 与 `main.mjs`，复用 `invokeRouteInMemory` 对接 `SidecarApp` 与 `SIDECAR_UI_ENTRYPOINT_AUX_PANE` 辅助侧栏视图）及安全安装脚本 `tools/install-antigravity-ui.mjs`（默认预演，`--apply` 安装到插件目录且不改动用户全局配置文件）。
- **「题材规则包」Web UI 视图与 `/api/dsh-novel-writer/packs` 路由**：
  - `lib/tools/system.js` 抽出共用路由表构建器 `buildUiRoutes(config)`（统一供 DSH `webServer` 与独立 `lib/web-ui.js` 消费，共 13 条精确路由），新增 `GET/POST /api/dsh-novel-writer/packs` 路由（支持按书查询激活包、列出 5 套内置 + `.novel-writer/packs/*.json` 自定义包与告警/错误，`POST` 限回环并使用 `withFileTx` 事务绑定/解绑 `worldview.pack`）；`lib/core/http.js` 的 `revealHandler` 同步放行 `"packs-dir"` 目录定位。
  - Web UI 新增 `packs` 视图：支持按书下拉选择、直观展示内置/自定义与文化基准徽章、高亮显示被拒绝的不安全正则（`rejectedPatterns`）及损坏 JSON 告警，并提供一键绑定/解除绑定操作。
- **「风格基线」分场景基线带卡片展示**：
  - `lib/core/http.js` 的 `GET /api/dsh-novel-writer/baseline` 在严格只读（不写盘）前提下计算并返回 `sceneBaselines`（优先复用有效分析缓存并按需补齐场景分类，无缓存且章节数 `<= 25` 时现场测量）。
  - Web UI `baseline` 视图在范围卡下方新增三列「分场景风格基线」网格（对话文戏 / 动作冲突 / 叙事过渡），清晰显示各场景章数、`>= 3` 章对照激活态或回退提示及六维均值与推荐容差（保持全页仅 1 个主操作按钮 `.nwBtnPrimary`）。

#### 体验优化

- **主面板重设计为四标签工作台（`lib/client.js`、`tools/client-src/V6-components.css`）**：
  - 顶部精简为「总开关 + 三项可点击概览条（书库/章节、已开工具、提示词模式）」，下方将原冗长纵向堆叠重组为 **「工作台 / AI 与工具 / 体检与报告 / 维护与高级」** 四个聚焦标签页，常用创作设置、工具开关、体检维护与 18+ / 删书低频操作各归其位（全部状态收口至 `controller`，不增加额外 React Hook，严格维持 `react.use* === 12`）。
- **工具开关页重排与预设/搜索栏（`lib/client.js`）**：
  - 将原先不均衡的三大分组重排为 **5 个工作流分组**（「书库与阅读」「创作与起草」「文风与改稿」「设定与连贯」「诊断与维护」，21 个可开关工具，配合永久防死锁的 `novel_sentence_config` 共 22 工具）。
  - 顶部新增 **5 档场景预设按钮**（「全部开启」「写新章」「改稿」「审计」「建资料」，与 `mcp/server.mjs` `--preset` 保持同口径）及 **即时关键词搜索框 + 全部展开/收起按钮**，大幅降低定位和开关工具的成本。
- **网站与文档同步**：
  - 更新 `docs/index.html`、`docs/tools/index.html`、`README.md`、`README.en.md` 与 `mcp/README.md`，补齐 v7.4.2–v7.6.0 新特性（工具预设、`MIN_SCENE_BAND_CHAPTERS = 3` 分场景基线带、外置题材包、四标签工作台与独立/MCP/Antigravity Web UI），并明确独立 Web UI 的本机个人回环权限范围及高风险操作输入确认机制。
- **高危销毁门禁加固（`lib/client.js`）**：
  - 将回收站「彻底删除（`trashPurge`）」的不可逆操作从依赖宿主 `window.confirm` 的 `safeConfirm` 升级为面板内建 `DialogCard`（要求显式输入目标书名或无清单条目 ID 才可触发销毁，切出视图自动重置），避免在 Antigravity Aux Pane 等沙箱 webview 拦截原生确认框时被静默放行，同时保持 18+ 倒计时+承诺词输入与可逆移入回收站流程完整。

#### 验证与兼容性

- 补全 `test/client-test.mjs` 对四标签首页、5 组工作流分类、场景预设/搜索、`packs` 视图与 `sceneBaselines` 卡片的单元测试，并新增第 42 套回归测试 [test/web-ui-v760-test.mjs](test/web-ui-v760-test.mjs)（覆盖 `/packs`、只读 `sceneBaselines`、`packs-dir` 放行、`lib/web-ui.js` 独立服务端与 Host 校验、`react-shim.js` 状态与卸载生命周期、`mcp/server.mjs --ui` `stdout` 纯净度以及 `antigravity/` 打包/安装预演）。
- 通过离线浏览器实机端到端审查：验证浅色/深色、中文/英文切换、四标签页切换、预设/搜索实时过滤、规则包正则安全告警与绑定/解绑、`9` 章混合文本的三类场景分带显示，零控制台错误与布局溢出。

---

### v7.7.0 - 2026-11-20

上线「题材规则包工作室（Pack Studio）」，让作者可在 Web UI 中直接新建、基于内置包派生微调（`extends`）与编辑自定义规则包，通过可读的 `[DSH-PACK v1]` 剪贴板分享信封或 `.json` 文件实现跨用户/社区仓库的一键导出与先体检后导入，插件全程保持离线零联网。全插件 22 个工具语义、13 条 Web UI HTTP 路由数量及 DSH/MCP/Antigravity 运行时契约保持向后兼容。

#### 新增功能

- **可视化题材规则包工作室（`lib/client.js`、`tools/client-src/V6-components.css`）**：
  - 「题材规则包」列表页顶部新增「＋ 新建规则包」「↓ 导入规则包」工具栏：内置规则包卡片提供「派生微调」，自定义规则包卡片提供「编辑」「派生微调」「复制分享」「导出 JSON」「删除（内建 `DialogCard` 确认）」，并在元数据标签区展示 `继承自 {id}`。
  - 新增 `packs-form` 编辑子页：按「基础信息（ID / 名称 / 说明 / 文化基准 / 继承源 / 别名）」「词表与套话静音（逐行 `禁用词 -> 推荐替代` 解析、放行词列表、8 类套话静音勾选框）」「高级折叠区（称谓规范 / 语气规范 / 仪式说明 / 错位称呼替代 / 忌用仪式正则）」组织表单；支持保存后顺便绑定到当前书、直接分享或导出，未保存离开自动提醒，保持 `react.use* === 12` 零新增 Hook。
- **人类可读 `[DSH-PACK v1]` 分享信封与 `.json` 文件一键导出**：
  - 新增可读分享文本格式 `[DSH-PACK v1] <名称> (<id>)` 包裹格式化 JSON 代码块（既方便在群聊与社区仓库直接审阅规则差异，又兼容单行/裸 JSON）；「复制分享」优先写入剪贴板，若运行环境剪贴板不可用/被拒则自动弹出带全文的只读 `DialogCard` 供全选复制或直接转存 `.json`。
  - 「导出 JSON」通过浏览器标准文件下载直接产出 `<id>.json`（兼容未保存编辑器草稿导出），彻底避免超长词表在聊天平台被截断的问题；环境受限时自动回退到分享弹窗。
- **双通道安全导入与只读预检（`packs-import`）**：
  - 支持「粘贴 `[DSH-PACK v1]` / ````json 代码块 / 纯 JSON / 聊天前缀噪点文本」与「选择本地 `.json` 文件（限 256 KB）」双通道导入。
  - 导入前必须通过只读预检：展示词数统计、**强制明文披露所有会拼入 AI 提示词的自由文本**（`description`、`titleGuideline`、`toneGuideline`、`ritualGoodNote`）、列出被安全门禁剔除的 ReDoS/非法正则（`rejectedPatterns`）及缺失父包提醒，并对内置保留 ID 强制改名、对本机重名自定义包提供「覆盖确认或改名另存」。
- **后端序列化、解析器与原子读写扩展（`lib/packs.js`、`lib/tools/system.js`）**：
  - `lib/packs.js` 新增 `PACK_SCHEMA_V1`、`PACK_ENVELOPE_HEADER`、`getRawPack`（返回未展开 `extends` 的原始增量定义）、`invalidatePackCache`（写入/删除同毫秒缓存立即失效）、`toSerializablePack`、`formatPackJson`、`formatPackEnvelope`、`parsePackInput`（支持 UTF-8 BOM、线性多围栏扫描与单遍 `O(n)` 字符串/转义感知栈式 `{...}` 配平抽取，配合 50 次尝试上限与 50 ms 时间预算防止 200 KB+ 畸形输入阻塞事件循环，严守 256 KB 上限且绝不泄漏解析原文片段）、`saveCustomPack` 与 `deleteCustomPack`（原子写入/删除、内置 ID 保护、符号链接防逃逸与 409 重名保护）。
  - `lib/tools/system.js` 复用既有 `/api/dsh-novel-writer/packs` 路由（路由总数仍为 13 条）：`GET` 增补 `rawPacks` 与 `slopCategories`；`POST`（严格限本机回环）新增 `action: "preview" | "save" | "delete"`，省略 `action` 时保持原按书绑定/解绑语义完全兼容（`preview` 与 `save` 均复用抗阻塞 `parsePackInput`）。

#### 验证与兼容性

- 新增第 43 套回归测试 [test/packs-studio-test.mjs](test/packs-studio-test.mjs)（覆盖序列化、多格式 `[DSH-PACK v1]` 信封解析、`>256 KB` 与金丝雀不泄漏、`200,000` 个未闭合 `{` 与大量围栏/深度嵌套退化输入的 `O(n)` 抗事件循环阻塞回归、`saveCustomPack`/`deleteCustomPack` 409/symlink/缓存失效、`/api/dsh-novel-writer/packs` 全动作与非回环 403 拦截），并补全 [test/client-test.mjs](test/client-test.mjs) 规则包工作室渲染/交互测试（含内置包隐藏分享/导出校验及回退与官方原语双路径通过）。
- 通过隔离临时书库下的无头浏览器端到端视觉审计，验证列表工具栏、内置派生、编辑保存、分享弹窗、带 ReDoS 正则与提示词披露的导入预检及自定义包删除弹窗（浅色与深色模式零控制台错误与布局溢出）。

---

### v7.8.0 - 2026-11-20

完成 Web UI 前端单文件模块化重构：将原 `8,028` 行单文件 [lib/client.js](lib/client.js) 按职责拆分为 `tools/client-src/` 下的模块化源码，并由升级后的零依赖构建脚本 [tools/build-client.mjs](tools/build-client.mjs) 确定性装配为单一运行时产物 [lib/client.js](lib/client.js)。本次发布为纯内部架构与工程化升级，界面视觉、交互体验、13 条 Web UI HTTP 路由、22 个 MCP/DSH 工具契约及零 npm `devDependencies` 依赖策略均保持完全不变，可无感平滑升级。

#### 内部架构优化

- **客户端源码模块化拆分（`tools/client-src/`）**：
  - 将原 `8,028` 行单文件 `lib/client.js` 拆分为 `tools/client-src/` 下 7 个职责子目录，连同保留不变的既有 `V6-*` 源区块，共计 **40 个 JS 模块 + 4 个 CSS 片段**（`3` 份 `.css` + `V6-slider-css.txt`），且所有非词典 JS 模块均控制在 **`< 600` 行**（实测最大 `476` 行）：
    - `core/`（5 模块）：`runtime.js`、`primitives-adapter.js`、`icons-glue.js`、`style-inject.js`、`http.js`。
    - `styles/`（2 片段）：`base.css`、`overrides.css`。
    - `i18n/`（3 模块）：`zh.js`、`en.js`、`index.js`。
    - `controller/`（6 模块）：`lexicon.js`、`baseline.js`、`diagnose.js`、`packs.js`、`trash.js`、`index.js`。
    - `components/`（3 模块）：`sidebar-entry.js`、`controls.js`、`delete-shared.js`。
    - `views/`（12 模块）：`helpers.js`、`home.js`、`tools-features.js`、`lexicon.js`、`baseline.js`、`reports.js`、`creation.js`、`diagnose.js`、`trash.js`、`packs.js`、`dialogs.js`、`panel.js`。
    - `host/`（2 模块）：`mount.js`、`apply.js`。
    - 既有 `V6-*` 源区块（9 JS + 2 CSS）：`V6-icons-a/b1a/b1b/b2/c/d.js`、`V6-uikit-rows.js`、`V6-uikit-wrappers.js`、`V6-slider.js`、`V6-components.css`、`V6-slider-css.txt`。
- **零依赖全量装配与七重构建前安全检查（`tools/build-client.mjs`）**：
  - 升级为仅使用 Node 内置模块（`node:fs` / `node:path` / `node:crypto` / `node:url` / `node:vm`）的确定性全客户端装配器，保持 `npm run build`（`node tools/build-client.mjs`）与 `npm run build:check`（`node tools/build-client.mjs --check`）CLI 契约不变。
  - 写盘前执行 **7 重构建安全检查**，任一检查失败立即报错退出且绝不写盘：
    1. 清单源文件存在性与非空校验（覆盖 40 JS + 4 CSS）；
    2. 递归孤儿 `.js`/`.css` 文件扫描（严禁未纳入显式清单的源残留）；
    3. 全量单模块 `vm.Script` 独立语法解析；
    4. CSS 模板片段反引号（`` ` ``）与模板插值（`${`）禁令校验；
    5. `i18n/zh.js` 与 `i18n/en.js` 键集合完全对称校验；
    6. 装配后完整 `lib/client.js` 的 `vm.Script` 语法解析；
    7. 整包不变量校验（4 组 `V6:*` 标记成对且有序、代码态与全文 `react.use[A-Z] === 12`、`ctx.inject(` 为 `0`、`NW_UI.<X>(` 直接调用为 `0`、CSS `{`/`}` 括号配平且零内联 `#hex` / `rgb` / `hsl` 颜色字面量）。
- **工程文档同步更新**：
  - 更新 [tools/client-src/README.md](tools/client-src/README.md) 说明目录结构、装配顺序与构建门禁，并同步更新 [tools/UI-REDESIGN.md](tools/UI-REDESIGN.md) 明确所有 `lib/client.js` 渲染/CSS/`i18n`/controller/host 源模块现均位于 `tools/client-src/*`（`lib/client.js` 为 `node tools/build-client.mjs` 的构建产物）。

#### 验证与兼容性

- **零界面与零契约变更**：前端视觉样式、用户体验、13 条 Web UI HTTP 路由、22 个 MCP/DSH 工具契约、运行时导出（`apply` / `inject` / `__internals.NW_UI`）及零 npm `devDependencies` 约束全部保持不变。
- **新增第 44 套回归测试（[test/client-build-test.mjs](test/client-build-test.mjs)）**：验证全部 40 个 `.js` 模块独立 `vm.Script` 语法解析、`build-client.mjs --check` 零孤儿源一致性、`zh.js`/`en.js` 键对称与非空值、所有非词典 `.js` 模块 `< 600` 行，以及 `lib/client.js` 完整 `V6:*` 标记、Hook/CSS/安全不变量与 `window.__ModuleLoader__.load` 模块导出。

---

### v8.0.0 - 2026-11-20

大版本存储与运行时底座升级：面向长篇大书库引入基于 Node 内置 `node:sqlite` 的 WAL 本地派生缓存与向量持久化（[lib/db.js](lib/db.js)），为多进程并发读写补齐跨进程 `<file>.lock` 原子文件锁，将按书原创设定 `creationProfile` 收敛到书库局部 `settings/<book>.json` 以彻底避免跨库碰撞，并将外部 MCP / 独立 CLI 的 Node.js 最低版本门槛提升至 `>=22.13.0`（DSH Desktop 内置 Node 24 不受影响）。全插件 22 个工具契约、13 条 Web UI HTTP 路由及既有书库正文格式保持完全兼容。

#### 运行时与不兼容变更

- **外部 Node.js 最低版本要求升级至 `>=22.13.0`（`package.json`、`package-lock.json`、`lib/node-version.js`、`mcp/server.mjs`）**：
  - 将 `engines.node` 由 `>=22.3` 升级为 `">=22.13"`，以无实验参数（flag-free）启用 Node.js 内置 `node:sqlite`（`DatabaseSync`）。
  - 新增零依赖版本检查模块 [lib/node-version.js](lib/node-version.js)；`mcp/server.mjs` 在任何动态加载 `lib/index.js` 或 `node:sqlite` 之前先行校验运行时版本（若仅单文件部署则走内置极简校验回退），遇到低于 `22.13.0` 的 Node.js 时向 `stderr` 输出含 `>=22.13.0` 要求与升级指引的诊断文本并直接非零退出（`exit 1`），**绝不污染 `stdout` JSON-RPC 协议流**。
  - **DSH Desktop 用户不受影响**：Electron 44 桌面端内置 Node `24.21.0`，无需手动升级本机 Node。
  - CI 工作流（`.github/workflows/release.yml`）新增 `node-version-gate` 边界验证作业，在 Node `22.12.0` 下实测确认启动门禁非零退出、`stdout` 完全为空且 `stderr` 包含 `>=22.13.0`。

#### 存储底座与性能架构

- **SQLite 大书库派生缓存与向量持久化（[lib/db.js](lib/db.js)）**：
  - 在 `<书库>/.novel-writer/cache.sqlite` 建立 WAL 模式本地缓存库（`PRAGMA busy_timeout = 5000`、`PRAGMA journal_mode = WAL`、`PRAGMA synchronous = NORMAL`，schema v1），集中收口 5 类**可随时重算**的派生缓存表：
    - `chapter_metrics`：逐章六维指标与场景分类缓存（`lib/core/domain.js` `metricChaptersCached`、只读基线 `lib/core/http.js`），兼容读取旧版 `analysis/<book>-chapters-metrics.json`；
    - `analysis_cache`：全书分析缓存 `book_full` 与风格原型缓存 `styleproto`（`lib/core/domain.js`、`lib/vibe.js`），按口径 `METRIC_CALIBER` 与内容指纹隔离并保留旧版 JSON/zstd 回退；
    - `embedding_meta` 与 `embedding_chunks`：128 维 `Float32Array` BLOB 本地语义检索索引（`encodeFloat32Blob` / `decodeFloat32Blob`，`lib/embedding.js`），支持 `metaOnly: true` 快速指纹核对，兼容旧版 `<book>.json` / `<book>.emb.json` 回退；
    - `audit_vectors`：512 维向量审计持久化缓存（`lib/vector-audit.js`），按 `last_used` 维护跨会话 LRU 淘汰（默认保留最近 `2000` 条），消除重启或跨工具调用时的重复推理耗时。
  - **正文与核心资料保持人类可读纯文本**：章节正文（`novels/<书名>/`）、创作资料（`novels/创作资料/<书名>/*.md`）、设定表（`settings/<书名>.json`）、题材规则包（`packs/*.json`）、必用词表（`lexicon/`）、伏笔（`plots/`）、摘要（`summaries/`）、基线范围（`baseline/`）、审计报告与改稿清单（`audits/`）、草稿镜像（`drafts/`）及本机事件日志（`logs/events.jsonl`）均保留原 Markdown / JSON / JSONL 格式；`cache.sqlite` 永不存储正文，删除后下次查询自动按需重建。
  - **损坏自愈、严格只读与度量口径/诊断集成**：
    - 读写模式下捕获 `SQLITE_CORRUPT` / `SQLITE_NOTADB` 时自动清理损坏库及 `-wal`/`-shm` 伴随文件，通过 `logEvent("cache", { action: "sqlite_recover", ... })` 记录脱敏恢复日志并重建后重试一次；
    - 严格遵守 `readOnly: true` 不建库语义：库文件不存在时绝不创建 `.novel-writer/` 目录或空库文件，损坏时安全返回空/`null`；
    - `/api/dsh-novel-writer/metric-caliber`（`lib/tools/system.js`）新增 `inspectCaliberCache` / `rebuildCaliberCache` 支持，同时统计与清理 SQLite 过期口径行和遗留 JSON；
    - `novel_diagnose`（`lib/diagnose.js`）输出只含元数据的 `dataDir.sqliteCache` 体检信息（文件大小、schema 版本、journal 模式与各表计数，绝不暴露书名或正文），并将 SQLite WAL 模式检查点关闭后合法归零的 `cache.sqlite-wal` / `cache.sqlite-shm` / `cache.sqlite-journal` 排除出「0 字节损坏文件」误报；
    - `novel_delete_book`（`lib/bookdelete.js`）删除整书或清理章节/分析/嵌入缓存时同步调用 `purgeBookCache` 清理对应 SQLite 记录。
- **跨进程 `withFileTx` 原子文件锁（[lib/core/state.js](lib/core/state.js)）**：
  - 在进程内串行队列 `txQueues` 之外新增跨进程 `<file>.lock` 原子文件锁（`open(lockPath, "wx")`，即 `O_CREAT | O_EXCL` 写入 `{ pid, ts }`），具备 `30s`（`LOCK_STALE_MS`）陈旧锁自动清理（含 `50ms` 空锁写入宽限）、`5s`（`LOCK_TIMEOUT_MS`）带 `10..35ms` 抖动的重试等待、锁载荷归属校验防误删以及只读/受限目录安全回退，避免 DSH 与外部 MCP / 独立 Web UI 并发修改状态/设定文件时互相覆盖。
- **按书 `creationProfile` 书库本地化统一存储（[lib/core/domain.js](lib/core/domain.js)、[lib/core/http.js](lib/core/http.js)、[lib/tools/system.js](lib/tools/system.js)、[lib/brief.js](lib/brief.js)、[lib/bookdelete.js](lib/bookdelete.js)）**：
  - 将按书原创设定 `creationProfile` 从全局 `~/.dsh/dsh-novel-writer/state.json` 迁入书库局部 `<书库>/.novel-writer/settings/<book>.json`，消除不同书库同名书籍之间的设定覆盖碰撞。
  - `writeSettings` 更新 `novel_settings` 五张表时自动保留既有 `creationProfile`，并与 `syncCreationProfileFiles` 协同保持 `novels/创作资料/<book>/*.md` 同步；读取侧透明回退兼容旧版 `state.json` 的 `creationProfiles` 与全局 `creationProfile`，写入或清除时通过 `clearLegacyCreationProfileKeys` 自动清理 `state.json` 遗留条目。

#### 体验优化与质量验证

- **Web UI 与诊断报告纯文本修整（`tools/client-src/i18n/`、`tools/client-src/views/home.js`、`lib/client.js`、`lib/diagnose.js`）**：
  - 移除面板中英文文案（`zh.js` 的 `feature.chatWriting.desc`、`draft.hint`、`caliber.hint`、`audit.howto` 与 `en.js` 的 `audit.howto`）及 `lib/diagnose.js` 纯文本报告/清单/建议中残留的字面 `**` Markdown 星号。
  - 修正英文模式下首页书库统计的单复数语法（单部/单章正确显示 `1 book · 1 chapter`）。
- **新增第 45 / 46 套自动化回归测试与全链路复验**：
  - [test/sqlite-storage-test.mjs](test/sqlite-storage-test.mjs)（`12/12` 通过：覆盖 Node `22.12.0` 启动拒绝、SQLite WAL / `readOnly` 不建库、非对齐 `Float32Array` BLOB 解码、坏库自愈、`205` 章改 `1` 章 `9.73 ms` 增量重算、`embedding` 与 `audit_vectors` 持久化、口径选择性重建、归零 `-wal`/`-shm` 不误报及真实双进程 `20×2=40` 次 `withFileTx` 并发累加）；
  - [test/creation-profile-unify-test.mjs](test/creation-profile-unify-test.mjs)（`8/8` 通过：覆盖按书局部持久化、`readSettings`/`writeSettings` 隔离保留、双书库同名书籍隔离、继承回退/清理、`novel_outline` 与 `novel_chapter_brief` 端到端消费、回收站恢复与 `purgeBookCache` 联动）；
  - 通过全量 **46 套**自动化测试、`5/5` 变异测试、`ui-audit`（0 违规 / 0 提示）、`check-release`（`Version 8.0.0` / `ALL_TOOLS = 22` / 24 页面一致）及隔离临时书库下的无头浏览器实机复验（零控制台/页面报错与布局溢出）。

---

## [7.5.0] - 2026-11-19（2026-11-20 修订，含 7.4.1 / 7.4.2 累计变更）

从 `7.4.1` 到 `7.5.0` 的三次连续迭代围绕三条主线展开：**先做静态提示词与 Schema 减负（`7.4.1`），再补齐运行时按需工具隐藏与防抖缓存（`7.4.2`），最后完成后端底座模块化拆分并落地「场景分带基线」与「外置 JSON 题材规则包」（`7.5.0`）**。三次升级全程保持 `22` 个工具数量不变，存量书库与外部调用契约均向后兼容，可零迁移平滑升级。

### 版本演进总览

| 版本 | 日期 | 核心定位 | 主要变化 | 测试与兼容 |
| --- | --- | --- | --- | --- |
| **v7.4.1** | 2026-11-19 | 提示词与契约静态瘦身 | 消除系统提示词跨题材污染与打架指令；`SKILL.md` 由 `17,977` 字压至 `4,367` 字；22 工具 Schema 序列化由 `21,940` 字符压至 `14,933` 字符（`-31.94%`）；重构精简中英文 `README`；新增 `D4` 防回退守卫 | 38 套测试全部通过；22 个工具功能与测量口径零变化 |
| **v7.4.2** | 2026-11-19 | 运行时按需隐藏与预设过滤 | DSH 宿主端按模型步挂 `{ when }` 省略已关闭工具（含只读回退、fail-open 快照缓存、`novel_sentence_config` 防死锁与系统提示防悬空）；侧栏面板纯工具开关 `350ms` 防抖合并与卸载自动 flush；MCP 服务器 `tools/list` 动态裁剪并支持五档 `--preset` 预设 | 新增第 39 套回归测试 `tool-visibility-test.mjs`（18 项断言）与 `client-test.mjs` 防抖用例；39 套测试全部通过 |
| **v7.5.0** | 2026-11-19（2026-11-20 修订） | 底座模块化重构 + 场景分带 + 外置题材包 | 新增单源清单 `lib/manifest.js`，`lib/core.js` 拆分为 DAG 四层子模块、`lib/index.js` 工具实现拆为 `lib/tools/*` 七模块（`lib/client.js` 不变）；新增对话/动作/叙事三类场景分带基线（独立冲突信号 `measureConflictSignals` 与短句节奏判定，同带 `MIN_SCENE_BAND_CHAPTERS = 3` 章门槛）；上线 5 套内置 + `.novel-writer/packs/*.json` 热加载题材包及 `rejectedPatterns`/`warnings`/`novel_diagnose` 告警披露 | 新增第 40 / 41 套回归测试 `scene-baseline-test.mjs` 与 `genre-packs-test.mjs`；全量 41 套测试与 5/5 变异测试全部通过 |

---

### v7.4.1 - 2026-11-19

围绕「卸载无效上下文税、清理互相打架的历史指令」对系统提示词、技能手册、开写包清单、22 工具 Schema 描述与中英文 README 完成全局瘦身重构；22 个工具功能与分析/测量口径保持不变，测试套件为 38 套，无需迁移步骤。

#### 提示词体系与技能手册瘦身（消除指令冲突与跨题材污染）

- **系统提示词去重并清理跨题材/矛盾指令（`lib/prompts.js`）**：
  - 修复 `WORKFLOW_TEXT`（`full + general`）长期与 `SCENE_WRITING` / `LEAN_TEXT` / `novel_chapter_brief` 打架的规则，明确统一为「`anchors` 仅用来校准语感，不要照 `skeletons` 造句或套句式模板；数字基线只做事后校验，不翻译成写作规则」。
  - 删除全局 `SCENE_WRITING` 与 `SCENE_REVISING` 中写死的欧式中世纪五路禁词例句（`Miss+名 / 掌柜 / 客栈 / 衙门 / 银子 / 干粮 / 火折子 / 点蜡烛 / 烧香`），改为题材中立的按书指针（按 `novel_chapter_brief` 返回的 `worldview` 与 `lexicon` 执行），消除对现代/古风题材的「粉红大象效应」与语域污染。
  - 删除历史版本徽标、重复叙事与模板套话，各档位提示词字符数全面缩减：`WORKFLOW_TEXT`（`3470 → 1216`）、`SCENE_WRITING`（`1445 → 611`）、`SCENE_REVISING`（`983 → 365`）、`SCENE_AUDITING`（`543 → 370`）、`SCENE_SETUP`（`842 → 406`）、`LEAN_TEXT`（`474 → 328`）、`BRIEF_TEXT`（`253 → 164`）、`RAW_WRITING_PROMPT`（`317 → 198`）、`CHAT_WRITING_PROMPT`（`702 → 432`）；对外导出面与各模式硬约束标记原样保留。
- **技能手册大规模瘦身并与 `skillProvider` 同步（`skills/novel-writing/SKILL.md` & `lib/index.js`）**：
  - 将 `SKILL.md` 由 `17,977` 字压至 **`4,367` 字**（**`-75.7%`**），剔除写给维护者的契约备忘（「`对外契约字段`」「`不是死代码`」「`零读即删`」）、英文奇幻参考书单、历史版本考古标号与重复参数说明。
  - 修复原 `L214` 与系统提示词矛盾的「把这些数字直接转化为写作指令（如 `C=0.7 → 这段要矛盾螺旋`）」表述，统一口径为测量数值与情感量化仅作审视/复盘信号，优先保证自然叙事表达。
  - 将精简后的 YAML frontmatter（`description` / `whenToUse`）与 `lib/index.js` 中的 `skillProvider` 常量逐字对齐。

#### 开写包清单与工具契约描述减负

- **收紧 `novel_chapter_brief` `plan.checklist` 噪音（`lib/brief.js`）**：压缩 `anchors` / 钩子 / 方向 / 禁用词 / 必用词 / 伏笔三态提示的冗余括号说明，删除与系统提示词重复的后置自检/收尾催办，保留全部硬约束条款（含 `语用规范`、`必用词优先`、`RAW_MODE_CHECKLIST`、`CHAT_MODE_CHECKLIST`、`ENDING_GATE_TEXT` 与伏笔三态字段语义）。
- **压缩 22 工具 Schema 与参数描述（`lib/index.js`）**：保持全部工具名、参数字段、`type`、`enum`、`required`、`additionalProperties`、`oneOf`、`output.schema` 与功能约束关键字 100% 不变，仅精简工具主 `description` 与 `parameters.properties.*.description`，将 22 个工具序列化 `{ name, description, parameters }` JSON 总量从 `21,940` 字符压至 **`14,933` 字符**（**`-7,007` 字符 / `-31.94%`**，每轮对话固定少交三成以上 Schema 上下文税）。

#### 文档重构、防回退守卫与质量验证

- **精简重构中英文 README（`README.md` & `README.en.md`）**：合并多处重复的工作流、功能长文与隐私段落，按 5 大功能组整理 22 工具总表并保留代表输出折叠预览：`README.md` 由 `318` 行 / `18,228` 字收拢至 **`157` 行 / `7,582` 字**（字节减约 `64%`）；`README.en.md` 由 `323` 行对称精简至 **`158` 行**，清除了混杂中文片段（仅保留第 3 行语言切换链接）并补齐 `drafts` 与 `rawWriting` 说明。
- **技术文档同步与回归防线（`docs/tools/novel-sentence-config.html`、`test/v740-audit-fixes-test.mjs`）**：更新 `novel-sentence-config.html` 的 `LEAN_TEXT` 字符口径（`380 → 328` 字符）及系统提示去跨题材禁词说明；在 `v740-audit-fixes-test.mjs` 新增 **`D4 (v7.4.1)`** 护栏测试，锁定所有系统提示词、无跨题材禁词、`SKILL.md` 体量与元数据一致、22 工具 Schema 字符上限（`<= 15,500`）全部不回退。

---

### v7.4.2 - 2026-11-19

在 7.4.1 压缩静态提示词和工具 Schema 体积的基础上，补齐了工具列表的运行时按需可见性：在侧栏或配置里关掉暂时不用的工具后，DSH 宿主和外部 MCP 客户端都不会再把它的 Schema 和描述塞给模型，进一步减少每轮对话的无关工具占位。全部 22 个工具的功能与分析口径保持不变，无需迁移配置。

#### DSH 宿主侧：按模型步动态控制工具可见性

- **注册期统一挂载 `when` 条件并透传第 2 参数 `options`（`lib/index.js`）**：
  - 修复 `installToolAudit` 此前仅转发 `original.call(this, def)` 而丢弃第 2 参数 `options` 的问题，并在注册层统一通过 `attachToolVisibilityOptions` 为全部 22 个 `ALL_TOOLS` 挂载同步判定函数 `when(activationCtx)`。
  - 若宿主将 `ctx.tools.register` 设为只读（审计包裹自动降级），`apply()` 通过轻量的 `regCtx` 回退包装继续挂载 `{ when }`，既保留审计降级行为，也不丢失按需可见能力；外部非 `ALL_TOOLS` 注册保持原参数透传不注入。
- **进程内 fail-open 快照缓存与写盘即刻同步（`lib/core.js`）**：
  - 新增 `isToolVisibleSync(name, opts)`、`ALWAYS_VISIBLE_TOOLS`（含 `novel_sentence_config`）与 `resetToolVisibilityCache()`。热路径直接读取进程内存快照，通过 `300ms` 节流间隔配合 `statSync` 的 `mtimeMs` / `size` 以及 `DSH_NOVEL_WRITER_STATE` 路径变化按需重读，避免每步重复同步读盘。
  - `writeSentenceState` 在原子落盘后立即同步刷新该缓存，同进程内通过面板（`POST /api/dsh-novel-writer/state`）或 `novel_sentence_config` 关闭/重开工具时下一轮模型步即刻生效。
  - 外层与内部 `try/catch` 严格 fail-open 返回 `true`（文件缺失或损坏时均不抛错），避免触发宿主 `TOOL_ACTIVATION_FAILED`；同时可见性与句式分析总开关 `state.enabled` 完全隔离——关掉句式分析只会停掉 `novel_sentence_analysis` 与 `novel_style_check`，不会误隐藏其余工具。
- **补齐 `novel_sentence_config` 全链路防死锁（`lib/core.js`）**：
  - 将 `ALWAYS_VISIBLE_TOOLS` 豁免下沉到 `toolEnabled(state, name)` 入口。即便磁盘 `state.json` 中被手工写入 `tools.novel_sentence_config: false`，`isToolVisibleSync`、`toolEnabled` 与 `assertToolEnabled` 均统一放行，确保该开关工具始终「既看得见，也调得动」。
- **系统提示防悬空补白（`lib/index.js`）**：
  - 在 `novel-writing` 动态 section 装配时，当系统提示词档位不为 `off` 且至少有一个工具处于关闭状态时，自动在末尾追加一行固定提示，明确告知模型未在当前工具列表中提供的工具不要调用，需开启时引导用户使用 `novel_sentence_config` 或侧栏面板；工具全开或设为 `off` 档时零额外注入。
- **侧栏面板纯工具开关静默防抖合并（`lib/client.js`）**：
  - 连续点选多个纯 `tools` 开关时，界面仍即时乐观更新，底层以 `350ms` 防抖窗口合并成单次 `POST /api/dsh-novel-writer/state` 落盘，并在防抖窗口内持有 `beginWrite()` 防止并发刷新覆写，减少连续写盘与模型请求前缀缓存抖动；遇到非 `tools` 修改或 `ctx.effect` 卸载清理时会立即把排队变更一并 flush，不丢最后一次点击也不留悬空定时器。

#### MCP 服务器侧：动态 `tools/list` 过滤与五档预设

- **按 `state.json` 动态裁剪 `tools/list`（`mcp/server.mjs`）**：
  - 每次响应 `tools/list` 时实时刷新并对齐 `state.json` 的 `tools` 开关（始终保留 `novel_sentence_config`；损坏时 fail-open；同时维持启动期全量 22 个注册表校验、未知工具 `-32602` 与 `capabilities.tools: {}` 协议行为不变，不向客户端推送未请求的游离通知）。
- **新增 `--preset` 启动参数与 `DSH_NOVEL_WRITER_PRESET` 环境变量（`mcp/server.mjs`、`mcp/README.md`）**：
  - 支持 `all`（默认，22 个）、`writing`（9 个：读写 + 开写包/建章/草稿镜像/自检/词表/开关）、`revising`（8 个：读写 + 改稿台/自检/连贯性审计/词表/开关）、`auditing`（10 个：读写 + 画像/自检/句式/连贯/伏笔/语义检索/开关）与 `setup`（10 个：读写 + 导入/大纲/设定/伏笔/摘要/词表/开关）五档，CLI 参数优先于环境变量。
  - `tools/list` 输出「激活预设 ∩ `state.json` 启用项」的交集；直接 `tools/call` 预设外工具时返回清晰的 `isError: true` 提示；缺值或未知预设名时在 `stderr` 打警告并安全回退 `all`。

#### 文档与回归测试

- **同步使用文档与技术参考（`mcp/README.md`、`docs/tools/novel-sentence-config.html`）**：补充 `--preset` 用法、预设清单、动态 `tools/list` 行为、宿主 `when` 机制、系统提示防悬空、面板防抖、fail-open 策略及防死锁口径说明。
- **新增第 39 套自动化回归测试与客户端防抖用例（`test/tool-visibility-test.mjs`、`test/client-test.mjs`）**：`tool-visibility-test.mjs` 共 18 项断言，覆盖可写/只读 `tools.register` 的 `{ when }` 注入、非插件探针透传、`writeSentenceState` 零等待生效、手工置 `novel_sentence_config: false` 防死锁、与 `state.enabled === false` 隔离、损坏 JSON fail-open、`DSH_NOVEL_WRITER_STATE` 路径切换即刻刷新、系统提示防悬空补白，以及真实 stdio `mcp/server.mjs` 子进程的 `tools/list` 动态过滤、预设交集、预设外拒绝、未知预设回退与 `stdout` 纯净性验证；`client-test.mjs` 同步新增连续纯 `tools` 连点 350ms 合并、混入非 `tools` 即刻打包与 `ctx.effect` 卸载自动 flush 断言。

---

### v7.5.0 - 2026-11-19（2026-11-20 修订）

完成插件后端底座的模块化重构与单一事实源收敛，并落地「场景分带基线」与「外置 JSON 题材规则包」两项写作能力升级：前者解决对话章与动作章共用全书均值造成的误报（并在复核后将动作冲突识别与日常动词彻底解耦、成组门槛提至 3 章），后者将题材用语与套话豁免沉淀为可热加载、可继承的外置规则包并打通被拒正则告警出口。升级过程中，`lib/client.js` 与 22 个 MCP 工具的总数及外部调用契约保持不变，存量书库可零迁移平滑升级。

#### 架构重构与单一事实源

- **零依赖声明式清单单一事实源（`lib/manifest.js`）**：
  - 统一声明 `ALL_TOOLS`（22 项）、`TOOL_LABELS`、`ALWAYS_VISIBLE_TOOLS`、`BOOK_DATA_SUBDIRS`（9 项平铺按书子目录）、`BOOK_DATA_SUBDIR_LABELS`、`LIBRARY_DATA_SUBDIRS`（`["packs"]`）与 `DIAGNOSE_DATA_SUBDIRS`（11 项，含 `drafts` 与 `packs`）。
  - `lib/core/state.js`、`lib/bookdelete.js`（`DELETE_DATA_SUBDIRS`）、`lib/diagnose.js`（`DATA_SUBDIRS`）与 `tools/check-release.mjs` 均改为直接从 `lib/manifest.js` 消费并互校，消除多处手写清单漂移隐患。
- **`lib/core.js` 严格 DAG 四层拆分与 barrel 透传**：
  - 将原单文件拆分为严禁逆向依赖的四层模块：`lib/core/state.js`（Layer 1：版本、参数校验、路径/根解析、开关与事务锁）、`lib/core/text.js`（Layer 2：编码解码、章节扫描与解析、关键词、草稿镜像、正则安全校验 `validatePattern` 与格式化）、`lib/core/domain.js`（Layer 3：语义裁决、文化/题材/语用规则、基线与锚包、伏笔/设定/词表/摘要/大纲）及 `lib/core/http.js`（Layer 4：本地状态路由与请求体安全读取）。
  - `lib/core.js` 收敛为 18 行 barrel 入口，100% 透传上述四层及 `lib/packs.js` 全部导出符号，外部调用方零破坏变更。
- **`lib/index.js` 工具领域拆分为七模块（`lib/tools/*`）**：
  - 按领域拆分至 `lib/tools/library.js`、`lib/tools/writing.js`、`lib/tools/style.js`、`lib/tools/story.js`、`lib/tools/continuity.js`、`lib/tools/system.js` 与共用辅助 `lib/tools/shared.js`；`lib/index.js` 仅保留插件协议导出（`apply`/`inject`/`name`）、工具调用审计包装、`when` 按需可见性挂载、`llm/stream` 非净化兜底与 22 工具装配。
- **同步变异测试与源码断言测试**：
  - 同步更新 `tools/mutation-test.mjs` 的 `M-E` 变异目标路径至 `lib/tools/continuity.js`，并同步两处源码级回归断言（`test/core-regression-test.mjs` 读取 `lib/core/domain.js`，`test/e2e-test.mjs` 的 `#71` 与 `④-①` 同步校验 `lib/index.js` + `lib/tools/*.js` 与 `lib/core/http.js`）。

#### 场景分带基线

- **独立冲突词与短句节奏判定，同带门槛提至 3 章（`lib/style-metrics.js`）**：
  - 新增 `measureDialogueRatio`（单遍线性扫描成对中文/英文引号 `“...”` / `「...」` / `『...』` / `"..."` 字符占比）与 `measureConflictSignals`（使用独立高强度冲突/打斗/追逃/枪战词表并屏蔽「打算/刺激/炸鸡/斩钉截铁」等日常搭配，结合平均句长、短小句占比与感叹号密度算出 `conflictDensity` 与 `fastPaced`，彻底与广义 `actionDensity` 解耦，避免「站/看/坐/走」等日常叙事动词把平淡叙事章误归入 `action` 带）。
  - `classifyChapterScene` 将章节分为 `dialogue`「对话文戏」/ `action`「动作冲突」/ `narrative`「叙事过渡」三带（保留并新增返回 `conflictDensity`；仅传旧缓存 `{ metrics }` 无正文时仅在 `actionDensity >= 210` 才推定为 `action`，其余正常叙事安全归为 `narrative`）。
  - `computeBaseline` 为每章记录 `.scene`；新增 `enrichPerChapterScenes` 为缺少 `.scene` 的历史逐章缓存现场补算场景分类；新增 `computeSceneBaselines` 与 `selectSceneBaseline`，并将成组门槛 `MIN_SCENE_BAND_CHAPTERS` 设为 **`3`**（总体标准差 `÷n` 下样本 ≥ 3 章才启用同带对照，不足 3 章自动回退全基线，减少 2 章小样本容差抖动）。**门槛口径澄清**：这里的「同带样本」只统计**除本章外**的同带章（本章不能当自己的基线），因此同带恰好 3 章的书不会启用分带，需要同带 **≥ 4 章**（本章 + 3 章对照）；命中与回退的 `note` 均写明「对照样本 / 不含本章」，`novel-style-check.html` 同步补注该口径。
- **四个核心工具接入场景分带**：
  - `novel_style_check`（`lib/tools/style.js`）：改用 `enrichPerChapterScenes` + `selectSceneBaseline` 选择基线并构造容差，结果挂在 `metric.sceneBand`（含 `conflictDensity`），渲染层切换「μ=同类场景带基线 / 全书其他章基线」并单行标出 `场景带识别：<label>（<note>）`。
  - `novel_style_report`（`lib/tools/style.js`）：完整报告路径返回 `sceneBaselines`（兼容缺 `.scene` 的老缓存现场补算），存在至少 2 个有效场景带（每带 ≥ 3 章）时在报告文本第七节追加「分场景参考带」对照。
  - `novel_fix_plan`（`lib/fixplan.js`、`lib/tools/style.js`）：与 `novel_style_check` 共用 `selectSceneBaseline` 同源场景带判定，`plan` 与 `verifyFixPlan` 均透传 `sceneBand`（含 `conflictDensity`）并在 `summary` 中写入场景带说明。
  - `novel_chapter_brief`（`lib/brief.js`、`lib/tools/writing.js`）：多场景混合书（有效场景带 ≥ 2 个且每带 ≥ 3 章）时 `buildChapterBrief` 返回 `sceneBaselines`，并在 `render` 附「场景参考带」摘要。

#### 外置 JSON 题材规则包

- **5 套内置题材包与热加载继承引擎（`lib/packs.js`、`lib/packs/*.json`）**：
  - 内置 `western-fantasy`（欧式奇幻）、`eastern-xianxia`（东方仙侠古风）、`modern-urban`（现代都市）、`mystery-thriller`（悬疑推理）与 `scifi-cyberpunk`（科幻赛博）5 套 JSON 题材包。
  - 支持从 `<root>/.novel-writer/packs/*.json` 自动热加载自定义题材包（文件级缓存按 `mtimeMs`/`size`/`ctimeMs` 失效 + 目录快照缓存），支持 `id` 与大小写不敏感 `aliases` 查找（别名命中时自定义优先）、自定义包同 `id` 覆盖内置包、`worldview` 未显式绑定时自动激活 `<book>.json` 自定义包，以及最多 2 层 `extends` 继承（`PACK_MAX_EXTENDS_DEPTH = 2`，含循环继承打断与超深截断，不继承父包别名以防劫持）。
- **安全门禁、防逃逸校验与被拒正则显式披露**：
  - `isValidPackId` 严格限定 ID 字符集（1~64 位字母、数字、下划线、连字符或中文，禁止 `/`、`\`、`..` 与控制字符）；目录扫描基于 `realpathSync` 与 `isInsideDir` 拒绝悬空符号链接与跨目录符号链接逃逸；拒绝 0 字节及超过 `256 KB`（`PACK_MAX_BYTES`）的文件；清洗 `__proto__` 等原型污染键，且 JSON 解析失败绝不透传正文片段。
  - 题材包 `speechStyle.ritualBadPatterns` 及 `novel_settings` `add`/`update` 写入的 `ritualBadPatterns` 均强制通过 `validatePattern` 防 ReDoS 校验；包加载剔除非法/危险正则时不仅记入 `warnings` 与日志，同时在含剔除项的包对象上附带 `rejectedPatterns`（`[{ pattern, code, reason }]`，干净包不出现该字段），并在 `novel_settings action="packs"` 返回及渲染中显式透出 `warnings` 与剔除计数，消除包作者侧静默丢弃盲区。
- **多工具联动与诊断体检**：
  - `core.resolveStyleRule(settings, chapterTexts, { root, book })` 统一解析激活题材包并合并 `bannedWords`、`recommended`、`allowWords`、`speechStyle` 与 `baseCulture`；`lib/lexicons/slop.js`（`buildSlopExemptions`）新增 `extraMuteCategories` / `pack.slopMuteCategories` 白名单静音支持（如 `scifi-cyberpunk` 豁免 `stat_numeric`）。
  - `novel_settings`（`lib/tools/story.js`）新增 `action: "packs"` 与 `worldview` 的 `pack` 字段（及 `output.schema` 的 `packs` / `activePack` / `warnings`）；`novel_chapter_brief` 支持 `worldview.pack`（在 `【世界观用语】` 标注 `题材包:<name>(<id>)`）并联动 `slopMuteCategories`；`novel_fix_plan` 接入 `resolveStyleRule({ root, book })` 与 `slopMuteCategories` 并披露生效题材包；`novel_continuity_check`（`lib/tools/continuity.js`）透传 `{ root, book }` 并返回/渲染激活 `pack`。
  - `lib/diagnose.js` 将 `packs` 纳入 11 个数据子目录健康体检，识别并归类越界符号链接、悬空符号链接、超 256 KB 文件、非法 JSON 结构与非法包 ID，并对自定义题材包中未通过 `validatePattern` 的 `ritualBadPatterns` 产出匿名化 `packWarningTotal` / `packWarnings` 告警（仅报文件名、条数与错误码，不泄漏原始正则文本）。

#### 文档与回归测试

- **同步技术文档与中英文说明**：更新 `docs/tools/` 下受影响工具文档（`novel-style-check.html`、`novel-style-report.html`、`novel-settings.html`、`novel-fix-plan.html`、`novel-chapter-brief.html`、`novel-diagnose.html`）以及 `README.md`、`README.en.md` 中的核心能力与工具总表说明。
- **新增第 40 / 41 套自动化回归测试（`test/scene-baseline-test.mjs`、`test/genre-packs-test.mjs`）**：分别覆盖三类场景带判定（含真实日常叙事不被误判为动作带、日常搭配不误触发冲突词）、老缓存补算、3 章门槛与回退以及 4 个工具的 `sceneBand`/`sceneBaselines` 联动，和 5 套内置包、热加载、2 层 `extends` 继承、符号链接防逃逸、ReDoS 拦截与 `rejectedPatterns`/`warnings`/`novel_diagnose` 告警披露及多工具 `pack`/`slopMuteCategories` 联动。

## [7.4.2] - 2026-11-19

在 7.4.1 压缩静态提示词和工具 Schema 体积的基础上，本次补齐了工具列表的运行时按需可见性：在侧栏或配置里关掉暂时不用的工具后，DSH 宿主和外部 MCP 客户端都不会再把它的 Schema 和描述塞给模型，进一步减少每轮对话的无关工具占位。全部 22 个工具的功能与分析口径保持不变，无需迁移配置。

### DSH 宿主侧：按模型步动态控制工具可见性

- **注册期统一挂载 `when` 条件并透传第 2 参数 `options`（`lib/index.js`）**：
  - 修复 `installToolAudit` 此前仅转发 `original.call(this, def)` 而丢弃第 2 参数 `options` 的问题，并在注册层统一通过 `attachToolVisibilityOptions` 为全部 22 个 `ALL_TOOLS` 挂载同步判定函数 `when(activationCtx)`。
  - 若宿主将 `ctx.tools.register` 设为只读（审计包裹自动降级），`apply()` 通过轻量的 `regCtx` 回退包装继续挂载 `{ when }`，既保留审计降级行为，也不丢失按需可见能力；外部非 `ALL_TOOLS` 注册保持原参数透传不注入。
- **进程内 fail-open 快照缓存与写盘即刻同步（`lib/core.js`）**：
  - 新增 `isToolVisibleSync(name, opts)`、`ALWAYS_VISIBLE_TOOLS`（含 `novel_sentence_config`）与 `resetToolVisibilityCache()`。热路径直接读取进程内存快照，通过 `300ms` 节流间隔配合 `statSync` 的 `mtimeMs` / `size` 以及 `DSH_NOVEL_WRITER_STATE` 路径变化按需重读，避免每步重复同步读盘。
  - `writeSentenceState` 在原子落盘后立即同步刷新该缓存，同进程内通过面板（`POST /api/dsh-novel-writer/state`）或 `novel_sentence_config` 关闭/重开工具时下一轮模型步即刻生效。
  - 外层与内部 `try/catch` 严格 fail-open 返回 `true`（文件缺失或损坏时均不抛错），避免触发宿主 `TOOL_ACTIVATION_FAILED`；同时可见性与句式分析总开关 `state.enabled` 完全隔离——关掉句式分析只会停掉 `novel_sentence_analysis` 与 `novel_style_check`，不会误隐藏其余工具。
- **补齐 `novel_sentence_config` 全链路防死锁（`lib/core.js`）**：
  - 将 `ALWAYS_VISIBLE_TOOLS` 豁免下沉到 `toolEnabled(state, name)` 入口。即便磁盘 `state.json` 中被手工写入 `tools.novel_sentence_config: false`，`isToolVisibleSync`、`toolEnabled` 与 `assertToolEnabled` 均统一放行，确保该开关工具始终「既看得见，也调得动」。
- **系统提示防悬空补白（`lib/index.js`）**：
  - 在 `novel-writing` 动态 section 装配时，当系统提示词档位不为 `off` 且至少有一个工具处于关闭状态时，自动在末尾追加一行固定提示，明确告知模型未在当前工具列表中提供的工具不要调用，需开启时引导用户使用 `novel_sentence_config` 或侧栏面板；工具全开或设为 `off` 档时零额外注入。
- **侧栏面板纯工具开关静默防抖合并（`lib/client.js`）**：
  - 连续点选多个纯 `tools` 开关时，界面仍即时乐观更新，底层以 `350ms` 防抖窗口合并成单次 `POST /api/dsh-novel-writer/state` 落盘，并在防抖窗口内持有 `beginWrite()` 防止并发刷新覆写，减少连续写盘与模型请求前缀缓存抖动；遇到非 `tools` 修改或 `ctx.effect` 卸载清理时会立即把排队变更一并 flush，不丢最后一次点击也不留悬空定时器。

### MCP 服务器侧：动态 `tools/list` 过滤与五档预设

- **按 `state.json` 动态裁剪 `tools/list`（`mcp/server.mjs`）**：
  - 每次响应 `tools/list` 时实时刷新并对齐 `state.json` 的 `tools` 开关（始终保留 `novel_sentence_config`；损坏时 fail-open；同时维持启动期全量 22 个注册表校验、未知工具 `-32602` 与 `capabilities.tools: {}` 协议行为不变，不向客户端推送未请求的游离通知）。
- **新增 `--preset` 启动参数与 `DSH_NOVEL_WRITER_PRESET` 环境变量（`mcp/server.mjs`、`mcp/README.md`）**：
  - 支持 `all`（默认，22 个）、`writing`（9 个：读写 + 开写包/建章/草稿镜像/自检/词表/开关）、`revising`（8 个：读写 + 改稿台/自检/连贯性审计/词表/开关）、`auditing`（10 个：读写 + 画像/自检/句式/连贯/伏笔/语义检索/开关）与 `setup`（10 个：读写 + 导入/大纲/设定/伏笔/摘要/词表/开关）五档，CLI 参数优先于环境变量。
  - `tools/list` 输出「激活预设 ∩ `state.json` 启用项」的交集；直接 `tools/call` 预设外工具时返回清晰的 `isError: true` 提示；缺值或未知预设名时在 `stderr` 打警告并安全回退 `all`。

### 文档与回归测试

- **同步使用文档与技术参考（`mcp/README.md`、`docs/tools/novel-sentence-config.html`）**：补充 `--preset` 用法、预设清单、动态 `tools/list` 行为、宿主 `when` 机制、系统提示防悬空、面板防抖、fail-open 策略及防死锁口径说明。
- **新增第 39 套自动化回归测试与客户端防抖用例（`test/tool-visibility-test.mjs`、`test/client-test.mjs`）**：`tool-visibility-test.mjs` 共 18 项断言，覆盖可写/只读 `tools.register` 的 `{ when }` 注入、非插件探针透传、`writeSentenceState` 零等待生效、手工置 `novel_sentence_config: false` 防死锁、与 `state.enabled === false` 隔离、损坏 JSON fail-open、`DSH_NOVEL_WRITER_STATE` 路径切换即刻刷新、系统提示防悬空补白，以及真实 stdio `mcp/server.mjs` 子进程的 `tools/list` 动态过滤、预设交集、预设外拒绝、未知预设回退与 `stdout` 纯净性验证；`client-test.mjs` 同步新增连续纯 `tools` 连点 350ms 合并、混入非 `tools` 即刻打包与 `ctx.effect` 卸载自动 flush 断言。

---

## [7.4.1] - 2026-11-19

> 一句话：围绕「卸载无效上下文税、清理互相打架的历史指令」对系统提示词、技能手册、开写包清单、22 工具 Schema 描述与中英文 README 完成全局瘦身重构；**22 个工具功能与分析/测量口径零变化**，测试套件仍 **38**，无迁移步骤。

### 提示词体系与技能手册瘦身（消除指令冲突与跨题材污染）

- **系统提示词去重并清理跨题材/矛盾指令（`lib/prompts.js`）**：
  - 修复 `WORKFLOW_TEXT`（`full + general`）长期与 `SCENE_WRITING` / `LEAN_TEXT` / `novel_chapter_brief` 打架的规则，明确统一为「`anchors` 仅用来校准语感，不要照 `skeletons` 造句或套句式模板；数字基线只做事后校验，不翻译成写作规则」。
  - 删除全局 `SCENE_WRITING` 与 `SCENE_REVISING` 中写死的欧式中世纪五路禁词例句（`Miss+名 / 掌柜 / 客栈 / 衙门 / 银子 / 干粮 / 火折子 / 点蜡烛 / 烧香`），改为题材中立的按书指针（按 `novel_chapter_brief` 返回的 `worldview` 与 `lexicon` 执行），消除对现代/古风题材的「粉红大象效应」与语域污染。
  - 删除历史版本徽标、重复叙事与模板套话，各档位提示词字符数全面缩减：`WORKFLOW_TEXT`（`3470 → 1216`）、`SCENE_WRITING`（`1445 → 611`）、`SCENE_REVISING`（`983 → 365`）、`SCENE_AUDITING`（`543 → 370`）、`SCENE_SETUP`（`842 → 406`）、`LEAN_TEXT`（`474 → 328`）、`BRIEF_TEXT`（`253 → 164`）、`RAW_WRITING_PROMPT`（`317 → 198`）、`CHAT_WRITING_PROMPT`（`702 → 432`）；对外导出面与各模式硬约束标记原样保留。
- **技能手册大规模瘦身并与 `skillProvider` 同步（`skills/novel-writing/SKILL.md` & `lib/index.js`）**：
  - 将 `SKILL.md` 由 `17,977` 字压至 **`4,367` 字**（**`-75.7%`**），剔除写给维护者的契约备忘（「`对外契约字段`」「`不是死代码`」「`零读即删`」）、英文奇幻参考书单、历史版本考古标号与重复参数说明。
  - 修复原 `L214` 与系统提示词矛盾的「把这些数字直接转化为写作指令（如 `C=0.7 → 这段要矛盾螺旋`）」表述，统一口径为测量数值与情感量化仅作审视/复盘信号，优先保证自然叙事表达。
  - 将精简后的 YAML frontmatter（`description` / `whenToUse`）与 `lib/index.js` 中的 `skillProvider` 常量逐字对齐。

### 开写包清单与工具契约描述减负

- **收紧 `novel_chapter_brief` `plan.checklist` 噪音（`lib/brief.js`）**：压缩 `anchors` / 钩子 / 方向 / 禁用词 / 必用词 / 伏笔三态提示的冗余括号说明，删除与系统提示词重复的后置自检/收尾催办，保留全部硬约束条款（含 `语用规范`、`必用词优先`、`RAW_MODE_CHECKLIST`、`CHAT_MODE_CHECKLIST`、`ENDING_GATE_TEXT` 与伏笔三态字段语义）。
- **压缩 22 工具 Schema 与参数描述（`lib/index.js`）**：保持全部工具名、参数字段、`type`、`enum`、`required`、`additionalProperties`、`oneOf`、`output.schema` 与功能约束关键字 100% 不变，仅精简工具主 `description` 与 `parameters.properties.*.description`，将 22 个工具序列化 `{ name, description, parameters }` JSON 总量从 `21,940` 字符压至 **`14,933` 字符**（**`-7,007` 字符 / `-31.94%`**，每轮对话固定少交三成以上 Schema 上下文税）。

### 文档重构、防回退守卫与质量验证

- **精简重构中英文 README（`README.md` & `README.en.md`）**：合并多处重复的工作流、功能长文与隐私段落，按 5 大功能组整理 22 工具总表并保留代表输出折叠预览：`README.md` 由 `318` 行 / `18,228` 字收拢至 **`157` 行 / `7,582` 字**（字节减约 `64%`）；`README.en.md` 由 `323` 行对称精简至 **`158` 行**，清除了混杂中文片段（仅保留第 3 行语言切换链接）并补齐 `drafts` 与 `rawWriting` 说明。
- **技术文档同步与回归防线（`docs/tools/novel-sentence-config.html`、`test/v740-audit-fixes-test.mjs`）**：更新 `novel-sentence-config.html` 的 `LEAN_TEXT` 字符口径（`380 → 328` 字符）及系统提示去跨题材禁词说明；在 `v740-audit-fixes-test.mjs` 新增 **`D4 (v7.4.1)`** 护栏测试，锁定所有系统提示词、无跨题材禁词、`SKILL.md` 体量与元数据一致、22 工具 Schema 字符上限（`<= 15,500`）全部不回退。

---

## [7.4.0] - 2026-11-18

> 一句话：按经独立复核确认的 **78 条**源码审计清单（初筛 79 条，经第 7 路独立复核剔除 1 条无外泄风格项，最终确认源码 Bug 40 条、代码与契约/文档错误 25 条、死代码 13 条）分模块多波次全部修完。工具数仍 **22**，测试套件 **37 → 38**；无迁移步骤。

### 数据安全与按书删除 / 回收站

- **畸形、空清单或缺失路径的回收站清单会整目录销毁备份（#19）**：`lib/bookdelete.js` 的 `restoreTrash` 此前对 `{}` / `[]` / `"corrupt"` 等非标准 `manifest.json` 算出 `all = []`，以及对语义矛盾的半截清单（`items: []` 却无设定库条目，或目录内仍实际存在备份文件）判 `stillThere` 为空、`complete = true` 并直接 `rm -rf` 删掉整个回收站条目目录（`null` 则抛未捕获 `TypeError`）；`from === "" || to === ""` 失败分支也漏推 `stillThere`。现在 `isConsistentTrashManifest` 校验结构合法与语义一致（合法仅允许「仅含设定库条目且目录无残留载荷」），`listTrash` 按目录实际载荷文件（不含 `manifest.json` 本身）统计 `files`/`bytes` 并对非法/矛盾条目统一标 `restorable: false`，`restoreTrash` 拒删目录并报错；并在恢复完成后额外检查目录内是否仍残留未在清单登记的孤儿备份文件（记 `EORPHAN` 失败保留目录），`complete` 同时要求 `failed.length === 0`。
- **`legacy` 路径拼接使用未清洗 `rawBook` 可跨书删文件（#20）**：`planBookDelete` 对 `"fake/../OtherBook"` 拼出 `<dataDir>/OtherBook.json` 仍通过 `isInsideDir`，执行 `apply` 时可跨书移走他书伏笔表，传入 `"fake/../lexicon/_global"` 还会把全局词表列进预览。现在以 `isValidSingleSegment` 过滤路径片段，仅允许合法单段文件命中 `dataDir` 首层，同时在 `applyBookDelete` 校验 `resolve(dirname(p))` 与 `isInsideDir`。
- **Windows 大小写不敏感删书漏留数据（#21）**：盘内为 `MyBook` 而传 `"mybook"` 时，OS 删掉正文与草稿目录，但 JS 精确比对漏掉 9 类数据子目录文件与 `creationProfiles.MyBook` 且谎报 `remaining: 0`。现在 `win32` 下 `resolveBookFolder`、`isBookScopedName`、`resolveDiskName` 与 `creationProfiles` 查找均做大小写折叠并还原磁盘真实名，删与恢复两路对称对齐。
- **空草稿目录不可见与 `deleteBookDispatch` 选择性清理失真（#22, #23）**：`data:drafts` 改为 `existsSync(draftsDir)` 判存在（空草稿目录也可发现清理）；`lib/index.js` 对 `keys` 做 `.trim()` 归一化，用 `KNOWN_BOOK_DELETE_KEYS` 静态白名单放行预览后已消失的 `data:*` / `legacy` 进入「目标已达成」分支，并在计算 `leftContentGone` / `leftContent` 时纳入未选中且现存的空目录以如实反映 `skipped` 与 `partial`。

### 静默失效、状态串台与缓存一致性

- **站桩对话感知动词剔除被 `physicalInteractionOf` 抵消（#1）**：`lib/chapter-diagnose.js` 的 `isBareDialogueBlock` 先用 `PERCEPTION_MENTAL_RE`（`看/望/盯/听/想/知`）剔除感知心理词算动作，紧接着却把未剔除原串传给 `physicalInteractionOf`，命中 `DENSITY_ACTION_VERBS` 与 `DENSITY_SENSE`，使「他看着她道。」等连续站桩台词全部逃逸。现在先剥离感知心理动词再传入 `physicalInteractionOf`。
- **套话题材豁免忽略按书配置 `creationProfiles[book]`（#4）**：`novel_chapter_brief`（`lib/brief.js`）、`novel_style_check`（`lib/index.js`）与 `novel_fix_plan`（`lib/fixplan.js`）传给 `buildSlopExemptions` 的 `genre` 均改为优先取按书配置（兼顾清洗名与原名回退全局 `creationProfile`），按书设置系统流/网游题材时 `stat_numeric` 正确静音。
- **建章基线计算吞取消且失败后泄漏未选章锚段（#5）**：`novel_new_chapter` 的基线 `catch` 补齐 `if (isAbort(e)) throw e;`；同时先对章节清单调用 `resolveBaselineScope` 确定 `anchorAllowed`，读盘失败时清空 `anchorTexts`，不再把非 `custom` 范围章节泄漏进 `anchors` / `skeletons`。
- **自定义基线仅选中 `<40` 字短章未回退全书（#6, #10）**：`novel_chapter_brief`、`novel_style_report`、`novel_style_check` 与 `novel_fix_plan` 四处改为先基于 `metricChaptersCached` 得到 `>=40` 字可测池再交由 `resolveBaselineScope` 裁决回退；当自定义勾选均不足 40 字且书内另有长章时统一回退全书并在返回与 `degraded` 中如实披露，不再产出全 0 假基线或误报无基线。
- **语义分析缓存开关串台与无意义重写（#11, #12）**：`novel_style_report` 对 `semanticNow` / `implicitResolved` 归一化为 `?? null` 后再比对，消除语义关闭时 `undefined !== null` 恒真导致每次命中都重写 `<book>-full.json` 的开销；`novel_sentence_analysis` 将 `semOn` 纳入 `cacheKey` 并在命中路径仅于模型可用且未裁决时补算 `resolveAmbiguousCarriers`，隔离 `semanticImplicit` 开/关状态下的 `implicit` 裁决。
- **诊断漏扫 `drafts/<book>/`、坏 `state.json` 覆盖配置与按书统计污染（#24, #25, #57）**：`lib/diagnose.js` 的 `inspectDataDir` 扫描 `drafts` 桶时向下递归一级统计 `<book>/` 子目录文件与 JSON 损坏；`state.json` 损坏时 `inspectSwitches` 不再拿回退对象覆盖宿主 `config` 且在 `deriveIssues` 产出自洽的 `warn`；指定 `book` 过滤时 `aggregate` 不再把 `novel_books` 等无书名调用计入 `calls` / `byTool` / `repeated`，使无记录提示正常触发。
- **词表、伏笔、OOC、设定同步与审计损坏区分（#27, #31, #32, #50, #51, #52, #55, #58）**：`novel_sentence_config` 同步 `creationProfiles` 改走 `resolveUiRootInfo`；面板 `setLexiconBook` / `setLexiconScope` 切书切层先清空旧 `lexicon` 并重置错误态，消除加载失败时界面残留并把旧书词条覆写入新书的隐患；官方席位模式 `ctx.effect` 清理回调补清 `rawTimer`、`baselineFlashTimer` 与 `settings.plugin.item` disposer；`novel_lexicon` 的 `update` / `delete` 在损坏层未传 `force` / `overwrite` 时统一走 `writeLexicon` 抛 `ENOVELWRITEFAIL`，并支持 `delete { all: true, force: true }` 清空重建，`scan` 合并为单次读库且补 `corruptFields`，统一 `scope="global"` 传参；`novel_plot` `scan` 覆盖非 `"done"` 的脏状态条目；OOC 哨兵仅在 `vs.hitWindows > 0` 时纳入样本；`lib/audit.js` 的 `runBannedContract` / `runSlopContract` 传 `{ strict: true }` 调 `readSettings` 区分损坏与未登记。

### 行号定位、解析边界与正则安全

- **单换行分段向量行号塌缩第 1 行（#9）**：`lib/vector-audit.js` 的 `locateBlocks` 改为构造与 `chunkText` 剥离 `#` 标题和合并连续行同构的紧凑字符流与 `origIndices` / `origLines` 映射表，单换行短行与跨行块的 `lineFrom` / `lineTo` 回到真实 1-based 行号。
- **`validatePattern` ReDoS 检测漏洞与误杀修复（#13, #53）**：`lib/core.js` 的 `hasRepeatedUnboundedAtom` 补入元字符 `.` 与 `{m,}` 无界量词；`hasOverlappingAlternation` 基于首字符谓词集合识别 `\d`/`[0-9]`、`\w`/`a`、`[a-z]`/`a` 等交集重叠并补全 `code: "redos"`；`probeReDoS` 增加尾失配字符（`\u0007`、`\n`）探测捕获尾锚定指数回溯；剥离转义与字符类后再检 `innerHasQuant`，放行 `(a\+b)+`、`([+*])+` 等安全正则。
- **章节解析、改名与纯 CR 兼容（#2, #3, #7, #8）**：`nextFreeChapterFile` 改为非贪婪 `^(.*?第)` 改写最左侧首个章号；`parseDraftSegments` 以 `## 定稿落盘` 为段边界截断末段并在无前序分段时剥除定稿提示返回正文；`firstHeadingTitle`、`countTextLines`、`buildStyleAnchorPackage` 与 `novel_read` 统一兼容纯 `\r` 换行；`parseChapterNumber` 与 `normalizeChapterKey` 在 `cjkMark` 超出 9999 时直接返回 `undefined` 防落入后缀匹配，并统一要求 `1..9999` 拒绝 `第0章`。
- **入参校验、容差钳制与 HTTP 路由状态码（#14–#18, #26, #28, #29, #30, #42）**：`novel_settings` `timeline.day` 做 `.trim()` 非空同步 `name`；`normalizeSettingEntry` 对 `honorGood` 补 `!== null && !Array.isArray`；`novel_outline` `init` 清空 `cp.characters` 后同步剥离旧 `【用户角色设定】` 区块、`chapter` 拒绝 `<= 0` 或超上限章号；`novel_plot` `update` 拒绝空白 `content`；`novel_continuity_check` 对纯空白 `chapter` 先 `.trim()` 视作未传；`clampStyleTolerance` 先验证原始有限数值与 `low <= 0 && high >= 0 && low <= high` 再钳制，工具侧与 `writeSentenceState` 对全维非法非空对象保留原盘容差、仅显式 `{}`/`null` 才清除；`writeSentenceState`、`novel_sentence_config` 与 `POST /state` 对传入数组或非对象的 `tools`/`features` 显式抛错/返回 `400`，纯对象内继续按 `ALL_TOOLS` / `FEATURE_DEFAULTS` 白名单过滤纯布尔项；`lib/core.js` 新增导出 `isBodyTooLarge`（保持内部 `BODY_TOO_LARGE` 符号不导出），补齐 `/reveal` / `/reports` / `/delete-book` / `/metric-caliber` / `/audit` 超限返回 `413` 与 `POST /baseline` 写失败返回 `500`；`novel_read` 单行超 3000 字裁剪正式新增输出与 schema 必返字段 `hitLineCap: boolean` 并计入 `truncated`，同步修正 `formatRead` 在已到末行且仅因单行裁剪触发截断时误导给出越界 `offset` 续读建议的缺陷。

### Web 面板、MCP 服务器与发布 / 门禁工具

- **Web 面板交互细节与状态清理（#33–#36, #60）**：草稿切书下拉禁用并发并走 `setDraftBook` 递增 `draftReqId`、复制路径失败补 `draftErr: true`；`nwViewOrder` 补 `trash: 1` 修正返回动画方向；`setRoot` 保存后透传 `preserveRevealMsg: true` 保留 `"书库根已保存"` 提示并按需联动刷新词表；切出/返回/刷新/删除/卸载时作废 `reportReqId`；英文词典补齐 `"audit.howto"` 并对齐 `caliber.hint` 的 `{v}` 占位符。
- **MCP 服务器安全与协议合规（#38–#40）**：`mcp/server.mjs` 将 `canonicalPath(LIBRARY_ROOT)` 纳入 `REDACT_ROOTS` 并在 Windows 下按长度降序大小写不敏感替换，修复小写盘符或 8.3 短路径启动时 stderr 泄漏绝对路径；无 `id` 且缺/非字符串 `method` 畸形请求绕过 `respond(...)` 抑制直接返回 `-32600`；`onStdinEnd` 延后至 `queue.then` 排空后再挂 1 秒 `unref` 兜底定时器退出，避免管道模式腰斩超过 5 秒的长工具请求（`mcp/README.md` 同步）。
- **构建链与 UI/变异测试门禁修复（#37, #41, #61–#65）**：`tools/ui-audit.mjs` 累加 `parseDecls` 分号偏移修准行号、修复 `scanString` 模板插值标记、`lookbackIsClassName` 顶层逗号截断防跨属性误报与 `checkJsStyleDecl` 变量/字面量区分；`tools/build-client.mjs` 新增 `stripCommentsAndStrings` 按真实 JS 代码统计 `react.use[A-Z]`（实测仍为 12）；`tools/bump-version.mjs` 改用 `relative(REPO, p)`、`tools/check-release.mjs` 纳入 `docs/tools/index.html`（共 24 页）；`tools/mutation-test.mjs` 对齐 `M-C` 源串并将 `dist/mutbak` 清理放进 `try ... finally`；`lib/index.js` `skillProvider` 与 `skills/novel-writing/SKILL.md` frontmatter 同步；更新 `docs/releasing.md`、`cordis.patch.yml` 与中英文 `README`（12 条路由 / 13 处删书位置）；全仓 `test/*-test.mjs` 的临时目录递归清理（含 `analysis-regression-test.mjs`）统一补齐 `maxRetries: 5, retryDelay: 100` 退避，避免 Windows 文件句柄/杀软占锁引发偶发 `ENOTEMPTY` 抖动。

### 契约对齐、文档同步与死代码清理

- **Schema、文档与文案同步（#43–#49, #54, #56, #59）**：统一 `novel_new_chapter` 骨架渲染提示「只用来校准语感，不要照这个形状造句」并在无法建基线时省略 `baseline` / `baselineScope`；`novel_sentence_analysis` `output.schema` 删孤儿字段 `chapter` 并将 `"narrationOnly"` 加入 `paragraphs.required`；`novel_semantic_search` 空书 0 切块不再误报写缓存失败；`novel_fix_plan` 向量审计项 `anchor` 置 `""` 并移除 `verifyFixPlan` 的 `"提高 maxItems"` 建议，修正 `novel_style_report` schema 注释；`novel_lexicon` 顶层 `avoid`/`aliases` 通过 `oneOf` 兼容数组与分隔字符串；`novel_settings` 的 `detect` 移出 `withFileTx` 写锁；`lib/log.js` `ALLOWED_KEYS` 加入 `"removedEmptyDirs"`；同步更新 `docs/tools/` 下 14 份工具技术文档页面。
- **死代码、冗余词条与死导出清理（#66–#78）**：删除 `bookNameFromContent` 循环尾空操作与 `bookNameFromFileName` 恒不命中 `.replace`；精简 `buildChapterBrief` `wantNext` 恒真判断；移除 `novel_draft` `targetOf` 无消费者属性 `asked`；移除 `markFixItem`（`opts, exec`）与 `writeBaselineScope`（`exec`）未使用形参；移除 `lib/lexicons/collocation-guards.js` 嗅觉通道功能冗余的 `"意味著"` / `"意味着"`（`193 → 191`）；剥离 `lib/lexicons/markers.js` 无消费静态属性 `groups` / `groupNotes` / `excluded` / `label` / `source` / `note`；清理 `lib/log.js` 死白名单键 `"phase"` / `"trashId"`、`mcp/server.mjs` 无用 `closed` 变量与 `docs/script.js` 重复 `.axes` 代码块；去掉 `TRASH_DIRNAME` / `trashIdPrefixFor` / `resolveBookFolder` 3 处多余 `export`；成对删除面板 9 组死 i18n 键（`zh`/`en` 各 `502` 键完全对称）；移除 `V6-icons-c.js` 4 枚死图标（`analyze` / `settings` / `create` / `toolRow`，总图标 `53 → 49`）；清除 `V6-components.css` 2 处同权自覆盖死 CSS 声明并更正 `DisclosureRow` 注释。

### 口径变化（**跨版本不可直接比较的数值**）

1. **`bare_dialogue` 检出（#1）**：含「看着 / 望着 / 盯着 / 听着 / 想着」等纯感知/心理动词旁白的连续台词不再被 `physicalInteractionOf` 抵消，站桩对话行计数与 `postWriteAudit` / 改稿台待办会按实检出。
2. **`detectSemanticLoop` 行号（#9）**：单换行折行排版章节的「原地打转」行号不再塌缩至第 1 行附近，回到真实 1-based 行区间。
3. **`novel_continuity_check` OOC 样本（#55）**：角色出场但整章无情感词的章节（`hitWindows === 0`）不再以 `0` 纳入均值序列与偏差判定。
4. **纯 CR 换行文本（#7）**：`firstHeadingTitle`、`countTextLines`、`buildStyleAnchorPackage` 与 `novel_read` 统一识别孤立 `\r`，纯 CR 文件的行数与骨架抽取回到正常值。
5. `METRIC_CALIBER` 与六维基线计算口径**未变**；`collocation-guards.js` 条数 `193 → 191` 系剥离被 `"意味"` 完全覆盖的冗余三字词，在 `density-precision-test.mjs` 固定语料上各通道计数零变化。

### 测试与门禁

- 测试套件 **37 → 38**：更新 `test/e2e-test.mjs` `【#36】`（改用不可解码字节模拟非取消基线读取失败并补全 `AbortError` 上抛断言）、同步 `test/density-precision-test.mjs` 豁免条数断言（`193 → 191`），新增 `test/v740-audit-fixes-test.mjs`（25 个测试用例），全量 `38` 套测试全部通过。
- 变异测试 `node tools/mutation-test.mjs` 修复 `M-C` 并加 `finally` 清理保护，`5/5` 全部捕获。
- `node tools/build-client.mjs --check`、`node tools/ui-audit.mjs lib/client.js` 与 `node tools/check-release.mjs`（24 个 HTML 页面、22 个工具、JSON 顶层键与版本号一致性）全部通过。

### 升级须知

- 工具数仍 **22**；书库格式、工具名称与状态文件结构均向后兼容（仅 `novel_lexicon` 的 `avoid`/`aliases` 放宽兼容分隔字符串，`novel_sentence_analysis` schema 移除从未返回的 `chapter` 并补全 `narrationOnly` 为 `required`）。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升级到 `7.4.0` 后分析缓存自动重算一次。

---

## [7.3.5] - 2026-11-14

> 一句话：修 7.3.4 **自己新引入**的一处失真。工具数仍 **22**，无其它改动。
>
> 7.3.4 新加了一条「选中的位置在预览后已全部不存在 → 如实回『目标已达成』」的分支，方向是对的，
> 但那条分支只写了 `keys`/`skipped`/`partial` 的**空值**，忘了书里**其它未选中的内容还在盘上**。

### 修的是什么

- **该分支的 `remaining` / `partial` / `skipped` 不如实（③）**：`deleteResultFor` 的默认值是
  `remaining: { files: 0, bytes: 0 }`、`partial: false`、`skipped: []`，那条分支没覆盖它们，
  于是回退成默认值。实测复现（书里只有一个空正文目录 + 一份未选中的摘要文件，预览后空目录被外部删除）：

  ```
  预览 keys: ["chapters","data:summaries"]
  message : 《空壳书》选中的位置（chapters）在预览后已不存在——目标已达成，本次没有做任何写盘动作
  remaining: {"files":0,"bytes":0} | partial: false | skipped: []     ← 摘要文件其实还在盘上
  ```

  现在与下方「只删空目录」分支对齐，用同一套 `leftContent` 统计：

  ```
  remaining: {"files":1,"bytes":2} | partial: true | skipped: ["data:summaries"]
  warnings : 另有 1 处内容按选择保留（1 个文件 / 2 字节）
  ```

- 测试补强：`e2e` 的 ④-②a 场景改成「**有未选中内容 + 选中的空目录已消失**」，并断言
  `remaining.files === 1`、`partial === true`、`skipped` 含 `data:summaries`。

### 顺带加的一道硬检查（这次的根因收口）

连续三版都在修「上一版修出来的问题」，且都是同一个模式：**新增一条分支时漏填返回体的某几项，
靠默认值静默兜底**。所以给破坏性动作的返回体加了 fail-closed 断言：

- `deleteResultFor("apply", …)` 现在要求调用方**显式**给出 10 个键
  （`targets` / `totals` / `warnings` / `notTouched` / `keys` / `skipped` / `partial` / `failed` / `remaining` / `message`），
  少一个就当场抛错并点名缺的是哪个，而不是回退成默认值。
- **为什么只约束 `apply`**：`preview` / `list` / `restore` / `purge` 的默认值语义就是"没有"（它们不产生副作用），
  而 `apply` 的这几个键是**执行结果的账**，回退默认值等于说谎。
- 加完立刻见效：它先把新增那条分支漏掉的 `targets` / `totals` 抓了出来（已补）。
  反向验证：故意删掉某条分支的 `partial` → 测试立刻红并点名 `partial`。

### 升级须知

- 工具数仍 **22**；参数契约、书库格式、状态文件格式均不变。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升到 7.3.5 后会重算一次分析缓存。

---

## [7.3.4] - 2026-11-14

> 一句话：把 7.3.3 之后又核出来的一轮收干净——**3 条上一轮漏修的**（我分工漏了）+ **4 条 7.3.3 自己带出来的**。
> 工具数仍 **22**；无迁移步骤。
>
> 这一版没有新功能，全是"说错的话"和"没说的话"：一处文案与实现对不上、一处判据没统一、
> 一处死分支、一处死导入、两处删除结果不如实、一处冷启动会拿已删除的书名去要数据。

### 上一轮漏修的三条（都是我分工时的漏派）

- **诊断清单的读数上限文案与实际不符（#15）**：`checklist` 里那句**无条件**写「读数上限 2000 条」，
  而 `action=events`（明细）时实际只读 **200** 条（`readLogEvents({ limit: action === "events" ? 200 : 2000 })`）。
  用户会以为明细也覆盖了 2000 条。现在两种模式**分别如实写** 2000 / 200，文档 `novel-diagnose.html` 同步。
- **连贯性审计的大纲对照没跟上统一口径（#18）**：`novel_continuity_check` 的 `outline` 分支仍**写死**
  `/^- \d+ /`（三处：过滤、取章号、去前缀），而 7.3.3 已经把「钩子承接」和 `novel_outline` 统一到
  `OUTLINE_LINE_RE`。后果很具体：用 `* 12 内容` / `## 12 内容` / `- 第12章 内容` / 行首带缩进 写大纲的作者，
  会被**误报「创作资料大纲没有方向行」**。现在同一正则（章号取第 1 组、方向取第 2 组），
  并且「真的没有方向行」时仍然如实报——判据没有放松。
- **MCP 里恒不可达的分支（#22）**：`handleToolCall` 内那句 `if (INIT_FAILED !== null) return initFailedError(id);`
  永远走不到（`handleMessage` 开头的闸门已把 `tools/call` 全挡在外面，且 `handleToolCall` 只有一个调用点）。
  删掉，免得后人以为这里还兜着一条路。

### 7.3.3 自己带出来的四条

- **`BODY_TOO_LARGE` 成了死导入 + 死导出（④-①）**：7.3.3 把 `#6`/`#7` 从 `index.js` 的两层状态路由包装
  挪回 `core.js` 单点实现，包装里唯一消费它的 `body[BODY_TOO_LARGE]` 随之消失——但 `index.js` 第 36 行的
  `import` 留了下来，`core.js` 的 `export` 也就成了死导出。
  连带的后果是**两处说明变成假话**：`core.js` 的注释与 7.3.3 的更新日志都写着「`BODY_TOO_LARGE` 被 `index.js`
  真实消费」。现在导入与导出都去掉（实现保留，`readRequestBody` 与两条路由内部仍在用），两处说明一并更正。
- **只删空目录时结果不如实（④-②）**：`deleteBookDispatch` 的「纯空目录」提前返回分支有三处失真——
  ① `remaining` **写死** `{ files: 0, bytes: 0 }`：书里还有非空目录时会谎报"删干净了"；
  ② 不带 `skipped` / `partial`：按 `keys` 只选一部分时，看不出「另有内容按选择保留」；
  ③ 整条**绕开** `applyBookDelete`，于是 `logEvent("config", { action: "delete_apply" })` 不执行
     —— `novel_diagnose` 里看不到这次删除（一次真实写盘动作却没有审计记录）。
  现在 `remaining` 按实际剩余算、`skipped`/`partial` 如实给、并显式补一条审计日志（写明「只清理空目录」）。
- **空目录已不存在时文案自相矛盾（④-②a）**：`removeEmptyDirTargets` 对 `ENOENT` 是裸 `continue`
  ——既不进 `removed` 也不进 `failed`。若选中的空目录在预览后、执行前都不在了，`removed` 与 `failed`
  同时为空，于是回「**空目录未能移除（见失败项）**」而 `failed` 是 `[]`。
  现在单独记 `alreadyGone`，文案分三支说清（已移除 / 已不存在·目标已达成 / 确实失败）。
  另外：选了 `keys` 但它们**在预览后已全部不存在**时，旧版会抛「keys 至少要选中一处可清理的内容」
  （看起来像用户自己用错了参数）——现在如实回「目标已达成，本次没有做任何写盘动作」。
- **面板冷启动会拿一本已删除的书去要数据（④-③）**：`baselineBook` 是从 localStorage 恢复的，
  而 `/state` 还没回来时（`books` 为空）没有依据判断这本书还在不在。旧实现直接发请求，命中已删除的书；
  更麻烦的是 `/state` 落定后的补发钩子只在「书名为空」时触发，**恢复的旧名永远等不到核对**，
  页面就停在那条 warning 上。现在：加载期不发请求（无从上核对就先等），落定后分四种情形处理
  （书库真空 → 清掉失效记忆；书名不在书库 → 改选第一本并写回偏好；书名有效但之前被推迟 → 补一次）。

### 口径与文档

- 两处文档跟着改：`novel-continuity-check.html` 的大纲对照公式改为 `OUTLINE_LINE_RE`（并列出它认的写法）；
  `novel-diagnose.html` 的「读数上限」按 `action` 区分 2000 / 200。
- **`METRIC_CALIBER` 不动**：本版没有任何测量数值变化。
- 本版**没有**修改 `ui-audit` 与 `ui-structure-test` 的任何契约。

### 测试与门禁

- 套件仍是 **37**，但补了 7 条断言，且都是**双向验证**（先证明旧行为会红）：
  - `e2e`：`#18` 四种方向行写法（星号 / Markdown 标题 / 行首缩进 / 第N章）都不得误报「没有方向行」，
    并正向验证「方向与正文全无重合时必须产出候选」、反证「真没方向行时必须如实报」；
  `④-①/#22` 静态断言（剥注释后精确匹配）；`④-②` 两个场景（空目录已消失 / 只删空目录的 remaining·skipped·partial·审计日志）。
  - `client-test`：`④-③` 记住已删除书名 → 加载期 0 请求、落定后改选第一本并写回偏好
    （把新守卫去掉后精准复现旧行为：`?book=已被删除的书`）。
  - `log-test`：`#15` report→2000 / events→200。

### 升级须知

- 工具数仍 **22**；参数契约、书库格式、状态文件格式均不变。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升到 7.3.4 后会重算一次分析缓存。

---

## [7.3.3] - 2026-11-13

> 一句话：按一份外部**源码审计报告**（36 条，另附 16 条它自己漏掉的）逐条修完，并把文档与实现对齐。
> 工具数仍 **22**；书库格式、工具参数契约、状态文件格式不变。
>
> 这份报告比上一份准：36 条里 **34 条有真问题**，只有 2 条我判「影响不成立」（#12、#20），
> 另有 1 处的立论句写错（#18 说「其余工具已统一用 `OUTLINE_LINE_RE`」，实际 `core.js` 的钩子解析还硬编码着）。

### 数据安全（这批里最该先看的三条）

- **`GET` 请求能删书（#8）**：删书路由的 GET 分支把 query 里的 `action` 原样透传给执行层，
  于是 `GET /api/dsh-novel-writer/delete-book?action=apply&book=X` **真的把书移进了回收站**，
  `?action=purge` 则是**不可恢复**的彻底删除（实测：GET 之后正文文件消失）。
  文档与面板自己都写着「破坏性动作一律走 POST」。现在 **GET 只接受 `list` / `preview`**，
  其余 action 返回 400 并提示改用 POST。
- **删书路由跟随 `allowLanState`（报告漏报）**：文档明写「**仅支持回环**是刻意的：这是删书入口，
  不该暴露到局域网」，但代码把全局开关传了进去 —— 一旦你打开局域网访问面板，局域网里任何
  **不带 `Origin` 头**的客户端（curl / 脚本 / 非浏览器工具）都能删书、清空回收站。
  现在删书路由**固定按仅回环判定**，不跟随该开关。
- **`POST /state` 用了过期的书库根（#7）**：其它路由都走 `resolveUiRootInfo`（trim → 校验 lastRoot →
  cwd / 内部目录回退），而保存设定这条却用 `config.root.length > 0` + 直取 `next.lastRoot` 的**第三个实现**。
  实测：`lastRoot` 指向一个过期目录时，创作资料被**写进了那个过期路径**。现在统一走唯一实现。

### 静默失效 / 假成功（用户看不出来，但结果不对）

- **设定表读失败后仍拿默认词表出待办（#2）**：`readSettings` 失败时已标记「禁用词与语用已跳过」，
  但紧接着又把 `null` 传给裁决函数 → 回落到默认文化基准的非空词表 → 照常产出禁用词待办，
  还把 `banned` 从「已跳过」移进「已检查」。实测修前：设定表损坏的书仍报「掌柜」「客栈」两条禁用词，
  summary 同时写着「已跳过」；「未执行的检查」少算一类。**现在失败即是整类跳过，0 条待办**。
- **最小宿主下插件加载中断（#10）**：`apply()` 末尾 `ctx.inject(["skills"])` 是裸调，
  同文件对 `webServer` 与 `ctx.on` 都有防御，唯独这处没有。实测最小 ctx（只注入工具声明里的
  `tools` + `systemPrompt`）会抛 `TypeError: ctx.inject is not a function`，
  且**22 个工具已注册完、3 条提示词分区一条都没注册** —— 半初始化。现在加了 `typeof` 守卫。
- **取消被当成读取失败（#11，三处）**：基线范围、大纲 read 的「未回填钩子」提醒、钩子承接检测，
  三处 `catch` 都没有放行 `AbortError`。实测：取消时 `readBaselineScope` 返回「全部章节」而不是抛错、
  钩子承接检测返回 0 条（**与不取消时的输出无法区分**）。更糟的是取消会被写进事件日志
  （`config warn「基线范围读取失败（按默认 all 处理）」`），最后进 `novel_diagnose` 的分类计数
  —— **把「你按了取消」记成「数据故障」**。现在取消一律上抛、且不再写日志。
- **词表 `update` 报假成功、还暗改开关（#4 + 漏报）**：`newTerm` 超过 60 字时规范化返回 `null`，
  旧代码用 `??` 静默回退原条目 → 返回「已更新…」+ 超长新名，**磁盘上名字、备注、替身词全没改**；
  而且同一请求里的 `enabled:false` 在回退**之后**无条件执行 → 一次调用「报成功、名字没改、条目却被悄悄停用」。
  现在任一字段被拒绝就**整次失败并明确报错**，`enabled` 只在真正写入成功后生效。
- **`novel_outline init` 在被目录占位时静默成功（报告漏报）**：返回「创作资料已初始化（6 个文件）」，
  实际不写不读不报错，随后 `read` 仍是 EISDIR —— 也就是说「按提示去 init」这个补救动作会**无声空转**。
  现在写入前统一 stat 六个目标，任一被同名目录占位就明确报错、**一个文件都不写**。

### 语义说反了 / 自相矛盾

- **开写包对「后文才埋的伏笔」说了相反的话（#1）**：`brief.js` 把「登记在目标章之后」的伏笔标为 `notYetPlanted`，
  并在降级说明与开写清单里明写「**本章尚未埋下（后文才埋），不要提前泄露**」；
  而渲染层那句却写成「（**本章将首次埋下**）」。同一份开写包相隔几十行两个相反指令，
  渲染这句会诱导模型提前埋设、剧透后文。现在改为「后文才埋：本章**尚未**埋下，不要提前埋设或剧透」。
- **句式骨架的标题与提示词相反（#3①）**：渲染标题写「【句式骨架·**按这个形状造句**】」，
  而 `prompts.js` 明令「anchors 只用来校准语感、**不要照 skeletons 造句、不要套用它们的句式模板**」，
  同一份 payload 第 20 行与第 36 行互相打脸。现在标题改成「只用来校准语感，不要照这个形状造句」。
- **`worldview` 的 schema 描述是假的（#3②）**：描述称「未登记任何 worldview 条目时省略」，
  而实现自 v6.9.5 起**恒定返回**（无登记时按文化基准注入默认禁用词表，`cultureSource="default"`）。
  描述已改准。
- **伏笔表把「读不动」讲成「不存在」（#16 同族/#17）**：`novel_plot action=graph` 的计划对照里，
  大纲文件被目录占位（EISDIR）时的降级文案与真 ENOENT **逐字相同**（「无创作资料大纲…先 novel_outline init」），
  用户会照着提示去 init 一个其实存在、只是读不动的文件。现在分两支：ENOENT 说「还没有」，
  其余说「读不出来 + 真实原因 + 不要重建/覆盖它」。
- **`novel_outline` 与「钩子承接」解析口径不一致（#18 + 报告漏报）**：同一份 `* 1 …` 形式的钩子记录，
  `novel_outline read` 认得并提示「未回填钩子章节：2」，而钩子承接检测一行都取不到（返回 0 条）。
  现在两处统一用 `OUTLINE_LINE_RE`（支持 `*`/`+`、`第N章/节`、`N.`/`N、`/`N)`/`N：`、`# N`）。

### 行号与量化口径（**新旧数值不可直接比较**，见「口径变化」）

- **裸台词的行号会退化成 0（#13）**：段落块匹配用整块 `indexOf`，而块文本是逐行 trim 后拼的 ——
  原文行首缩进或行尾多一个空格就会整块匹配失败 → `line: 0`（实测：块内第二行带两个空格缩进、或首行行尾多一个空格，都给 0）。
  现在按行匹配并容忍行首/行尾空白。
- **`scanSlop` 不归一换行（#14）**：纯 CR 的正文会让整章变成 **1 行**，所有命中行号塌成 1
  （章末专属的「章末升华」看起来命中章首）；CRLF 则让密度分母多算 ``。现在入口统一归一成 `
`。
- **省略号与「未完句」两套判据（#19）**：`ellipsis` 同时数 `……` 与 `...`，而 `unfinished` 只认 `……`
  → 句末是 ASCII `...` 时「计入省略号但不算未完成」。现在两边都认 `...`。
- **句式骨架把 Markdown 标题粘进句子（报告漏报）**：切句前不剥 `#` 标题行，实测产出
  `"#第02章雨夜他沿着河岸慢慢走…"`（24 字，正好落进 20~45 的采样窗口）。`novel_new_chapter` 生成的章节
  正是标题开头，短首句的书必然中招；该函数同时供 brief / style_check / new_chapter / style_report 使用。
  现在切句前按行剥掉 `^#`。
- **`novel_chapter_brief` 的 `baselineBook` 每次刷新都要重选（#5 + 报告漏报）**：面板进基线页时
  `baselineBook` 初值是空串，于是必然发出 `?book=` → 服务端 400 → 写「自动选第一本书」的那段
  在**成功分支**里，永远走不到；而且这个字段既不进 localStorage 也不进宿主状态，**每次刷新都重演**。
  现在先取书列表再决定请求（有书就自动选第一本，没书才显示空态），并把当前书存进独立的本地键
  `dsh.novelWriter.baselineBook.v1`。

### 其余修复

- **`novel_lexicon` 的 `op:"save"` 忽略传入的 `enabled`（#6）**：层原本关闭时传 `true` 无效
  （旧式 `body.enabled !== false && current.enabled`，两个方向都错）。现在显式 `enabled` 照办、缺省保持原值。
- **空目录出现在预览里却删不掉（#9）**：纯空正文目录在预览里 `exists:true, files:0`，
  apply 抛「没找到任何内容」；「空目录 + 其它文件」时 apply 后空目录还残留在盘上。
  现在「存在但空的目录」算可清理项，apply 时用 `rmdirSync` 直接移除（**只删真空目录**，
  非空抛 `ENOTEMPTY` → 如实记失败、绝不连内容一起删），并且不生成 0 文件的回收站条目。
- **`features` 的 schema 描述漏键（#16）**：入参只列 6 个（漏 5），出参只列 4 个（漏 7），
  而实现有 11 个键。现在两条描述都按 `FEATURE_DEFAULTS` 写全。
- **对象参数的「null 表示清除」是假承诺（#34）**：宿主机不支持 `null` 类型，
  三行 schema 描述已统一改成「空对象 `{}` 表示清除」。
- **`novel_settings` 的登记路径不校验正则（#28）**：`scan`/`detect` 也不在写事务内。
  现在 `add`/`update` 登记仪式正则时**当场校验**——但只拦「扫起来会卡死或根本跑不了」的模式
  （语法错误 / 空 / 超长 / 嵌套量词等 ReDoS 形状）；「无界通配」这类**只是误报风险大**的仍**照收**，
  扫描时按既有契约列为「未生效候选」。这个区分是给 `validatePattern` 的拒绝结果补了机器可判的 `code` 才做到的。
- **`vector-audit` 的 `maxClauses` 是假开关（#20）**：`splitClauses` 硬编码默认值，传入值被忽略
  （实测传 2 / 10 都返回 6）。现在真实生效，非法值回退默认。虽然全仓没有调用方传它，但留着假开关更容易误导后人。
- **死代码**：`rawguard` 两处不可达 `return`（#21）、`mcp/server.mjs` 恒不可达的 `INIT_FAILED` 分支（#22）、
  **20 个**零引用的 `nw*` CSS 类（#23 的 5 个 + 新门禁查出的 15 个）、**45 个**零外部引用的导出
  （#24 的 38 个里 37 个成立 + 8 个报告漏列；`BODY_TOO_LARGE` 当时被 `index.js` 真实消费、故保留——**v7.3.4 起它的导入/导出都已删除**，见 7.3.4「④-①」）。

### 工具与文档

- **`ui-audit` 的 R9 自称「双向」其实只有单向（报告漏报）**：它只查 `classes.txt → CSS` 与 `JS → CSS`，
  **缺 `CSS → JS`（CSS 定义了但没有任何代码 emit 的死样式）** —— 那 5 个真死类就是被这道会漏人的门禁
  放过去的。现已补齐。补完立刻又抓出 15 个新死类（`nwHero` / `nwSubCard` / `nwGutter` …），
  连同 `nwNoteDanger` 一起清掉。
- **`ui-structure-test` 的「5.5.0 冻结清单」从 34 改成 20**：这是**有据的契约变更**而不是放宽门禁。
  移除的 14 个类三条证据都齐：① 剥掉注释与 CSS 后源码零 emit、也没有 `"nw" + …` 拼接；
  ② profile 的 `node_modules/**`（含 `@linxin666/*` 全体）与 DSH 应用包 `app.asar` 里一个都搜不到
  （原注释「A 已提供 …」本身是错的）；③ 只有被 `.gitignore` 排除的历史视觉快照还提到它们。
  **冻结清单的意义是「防止活着的东西被误删」，不是「给死代码发免死牌」。**
- **文档全量对齐（#25–#36 + 5 条报告漏报）**：15 个工具页 + `SKILL.md` + `mcp/README.md` + `mcp/server.mjs` 头注释。
  修掉的典型偏差：诊断页的「9 个子目录」（实为 10，含 drafts）、「>300 KB」告警线（实为总上限 75%）、
  「四项恒 checked」（实为可 warn）、plan 图的占位算法、`novel_plot update` 支持 `status`、
  `novel_settings update` 支持 `allowWords`、改稿台的待办类别 9 → 11、
  词表条数（`ABSTRACT_STOP` 129 / `ACTION_NON_VERB_BIGRAMS` 10 / `ACTION_VERBS` 553）、
  `DUTIR` 可命中条数（853 → 417）、`LEAN_TEXT` 480 字符、MCP 的工具数（18/20/21 → 22）与删书路径数（12 → 13 主位置 + legacy）。
  另外把 `scanSlop` 契约里的「分母用 text.length」改成「归一化后的长度」，并补「行号与 `novel_read` 一致」。

### 口径变化（**跨版本不可直接比较的数值**）

1. **`scanSlop` 归一换行（#14）**：同一份 5 行正文，`LF` 与 `CRLF` 与纯 `CR` 现在都给出 `lines=5`、命中在第 1/3/5 行。
   修前纯 `CR` 是 `lines=1`、命中全塌到第 1 行；`CRLF` 的密度因分母含 `` 而偏低（实测 56.6 → 61.2）。
   **连带**：纯 `CR` 章节的章末判定会变（实测 `diagnoseChapterSymptoms` 修前 `CR=[]`，修后与 `LF` 一致报出章末升华）。
2. **句末 ASCII `...` 计入未完句（#19）**：等长 25 字语料，`……` 结尾的 `gapIndex` 不变（120），
   `...` 结尾的从 **80 → 120**。以 `...` 收句的章节留白指数会上升。
3. **裸台词行号不再出现 0（#13）**：现在给段落真实起始行（1-based，与 `novel_read` 一致）。
4. `METRIC_CALIBER` **没有**跟着改：它的语义是「词表去噪层」的代际标记，不为本次数值变化升版。

### 测试与门禁

- 测试套件仍是 **37**（各套内新增了断言：e2e 的 `#6/#7/#8/#9/#10/#16/#26/#28/#34`、
  core-regression 的 `#11/M1/M5/M6`、delete-book 的空目录 4 例、graph-risk 的 `#17` 3 例、
  fixplan-identity 的 `#2`、audit-contracts 的 `#13/#12`、style-metrics 的 `#19`、
  client-test 的 `#5` 7 例与 `#23` 4 例）。
- 关键条目做了**红绿双向**验证：`#1`（改回旧条件立刻出现假降级）、`#8`（GET apply/purge 被拒且磁盘逐字节未变）、
  `#5`（去掉「先定书」守卫后精准复现空 book 请求）、`#13`（`line:0` 四个用例）、
  `#14`（三种换行数值对照）、`#2`（设定表损坏时待办 2 → 0）。

### 升级须知

- **工具数仍 22**；无迁移步骤。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升到 7.3.3 后分析缓存重算一次。
- **建议复跑一次风格报告**，因为 `gapIndex` / 密度口径有上述变化。

---

## [7.3.2] - 2026-11-12

> 一句话：**修 7.3.1 自己引入的 4 个回归**，清掉复审报告列出的 22 条残留/注释/口径问题，
> 并**更正 7.3.1 更新日志里 3 处与源码不符的说法**。没有新功能，工具数仍 22。
>
> 为什么这么快又发一版：7.3.1 修完 79 条之后，对方做了一轮**复审**。结论是「修复基本属实、质量较高」
> （83 条里 75 条真修好、7 条刻意保留且依据充分），但**我自己在修的过程中新引入了 4 个问题**，
> 其中 N1 是「每次开写包都会触发」的级别。这一版把账平掉，并把 7.3.1 日志里说过头的地方逐条更正。

### 修 7.3.1 引入的 4 个回归

- **开写包把「读取成功」谎报成「读取失败」（N1，最严重）**：修 #35 时披露条件写成了 `if (!read.missing)`，
  而 `readCreationFile` 成功时返回的正是 `missing: false` —— 于是**读取成功也被讲成读取失败**。
  任何创作资料已初始化的书，每次开写包都会多出 2~4 条假降级（「剧情大纲/钩子记录/主要人物设定读取失败…」），
  而且 `error` 是空串，文案显示成「读取失败（路径）：——不是…」，同一屏还和「大纲里没有本章方向行」自相矛盾。
  正确判据是 `read.error !== ""`。
  **这个 bug 能过测的原因值得记住**：当时只测了「坏了要报」，没测「好了不能报」。
  本版新增 `test/brief-degrade-test.mjs` 做**三态对照**（齐备可读 → 零假降级 / 目录占位 → 必须报且带原因 /
  文件不存在 → 只说未初始化），并已验证它在旧条件上会红（`pass 2 / fail 2`）。
- **重试的 LLM 流在取消时不释放（N2）**：修 #56 时把「先建重试流再丢原流」改成了手动 `retryIterator.next()` 循环，
  而手动循环不像 `for await` 那样在消费方提前 `break` 时自动 `return()` —— 用户中途取消生成时，
  重试那条流不会被关闭。现在 `finally` 里先 `closeRetry()` 再 `close()`，两者都幂等；
  测试断言「拿到第 1 块就 break」时 `retry.returns === 1`（旧实现为 0）。
- **纯本地模式下提问阈值永远存不进（N3）**：修 #80 时保存失败会先回滚界面值，紧接着 `finally` 又拿**回滚后**的
  快照写 localStorage —— 于是其它字段都能降级保存，只有 `chatThreshold` 成了唯一改不动的字段。
  现在按「宿主不可达（本地值即生效值，保留新值并持久化）」与「宿主明确拒绝（回滚并提示）」二分处理。
- **回收站「加载中」卡死 + 陈旧响应判定时机错（N4）**：恢复/彻底删除后的重列从不复位 `trashLoading`，
  而被作废的在途请求也不复位 → 「加载中」常驻到重新进页面；且 `seq` 是在**响应到达**时才加，
  会把重列在途期间新发起的请求误作废。现在重列与丢弃过期响应都复位加载态，`seq` 改为**发起时**自增。

### 更正 7.3.1 更新日志里与源码不符的说法

1. **`NovelWriterSettingsCard` 被列进「已清理死代码」** —— 实际它被**保留**了（`test/client-test.mjs`
   会真渲染该槽位组件并断言 vnode 结构，删组件就得连带删断言，收益为零）。日志是照计划写的、没按最终实际改。
2. **声称「把 `8~70` 改成 `15~70`」只做了一半** —— 当时只改了 `docs/` 与网站条目，
   漏了 `lib/analysis.js` 里两处**描述当前行为**的注释（`20~70` / `8~70`）与 `CHANGELOG` 7.0.0 条目的另一句 `20~70`。
   本版补齐。**注意** 7.0.0 条目里「此前 `densityOf` 是 8~70、开写包是 20~70」那句是**历史陈述、是正确的，不动**。
3. **声称 #6 的上界报错覆盖「`novel_new_chapter` / 导入」** —— 实际 `novel_new_chapter` 的**自动章号**
   走的是 `maxNumber + 1`，根本不经过 `nextFreeChapterFile`。本版给它补了上界校验（见下），注释也改准了。

### 其余修复（复审清单 N5–N24 + 漏报）

- **删除/恢复的边界校验改成解析真实路径（N5）**：此前只做 `resolve` 词法比较，书库根内若被预置
  junction / 符号链接，词法在根内的路径可以经链接写到根外。现在取「存在的最深祖先」做 `realpath` 再拼回剩余段，
  删除、恢复、以及**恢复时的逐文件落点**都过一遍。新增 junction 测试（不修时 FAIL，修后 PASS）。
- **删除预览的 legacy 伏笔表路径用未清洗书名（N15，存量）**：`x/../../../evil` 类书名能让**预览**探到并列出
  根外文件（apply 侧本来就会剔除，不会真搬走）。现在预览侧也只列边界内的。
- **设定表解析失败会把文件内容回显出去（N13 根因）**：`JSON.parse` 的错误消息带原文片段，而 `brief` / `fixplan` /
  `graph` 三个 strict 消费方会把它原样拼进降级说明或报告。现在 `readSettings` **保留 `SyntaxError` 类型、只换固定文案**，
  并标 `code:"EPARSE"`；原始错误只进本地事件日志（不出本机）。
- **伏笔表两条披露自相矛盾（N16，7.3.1 新引入的文案回归）**：主表「存在但读不动」时，先报「读不动、按空表处理」，
  紧接着又报「未登记伏笔（文件不存在）」。现在两条互斥。
- **伏笔表 `broken` 返回字段无消费方（N17）**：重构后成了冗余字段，删除。
- **自动章号无上界（N8）**：书占满 9999 章时自动建章仍会产出 `第10000章` 这种 `parseChapterNumber` 认不出的孤章。
  现在显式报错「章号已用尽…请拆书」，并补了测试（只造一份「第9999章」即可，不需造满）。
- **草稿镜像路由的两处吞错（N22 + 报告漏报）**：列镜像目录的 `readdir` 失败被吞成空列表；`stat` 失败时伪造
  `bytes:0`/`mtime:0`，面板就显示「0 字节草稿」。现在 `readdir` 区分「目录不存在（正常）」与「读不动（500）」；
  `stat` 失败**省略** `bytes`/`mtime` 并给 `statError`，面板显示「大小未知（ENOENT）」而不是 0。
- **`audit.js` 的注释引用不存在的函数与错行号（N14）**：`findBannedViolations` 改回 `runBannedContract`，
  不再写死易漂移的行号。
- **`NW_UI.available` 死导出残留（N9）**：连同只服务它的计数器一起删除。
- **面板五处注释称「GET /state 不下发 chatThreshold」（N21）**：7.3.1 已下发，注释全部更正。
- **`TOOL_GROUPS` 计数注释仍写 19/20（N23）**：改为不写死数字（现算「工具总数 = 行数 + 唯一有意无 UI 的那一个」）。
- **`NW_METRICS` 的显示名与 `base.metric.*` 双份维护（N24⑥）**：改为只存内部键、显示名一律从词条取，漂移被结构性消除。
- **程度副词 / 短章门控 / 注释类小项（N11、N18、N20、N24①②③④、N6、N10）**：逐条改准或加说明；
  其中 `mutation-test` 的注释从「中断也先还原」改成如实说明「硬中断（SIGINT/SIGKILL）不会执行 finally」。
- **`detect` 逐章拼接缺换行**：7.3.1 只修了 `scan`，`detect` 同样缺（复审报告漏报，本版一并修）。

### 口径说明（**新旧数值不可直接比较**的地方）

1. **`pollutionPer1000` 会下降**（#27 的连带）：`sampleText` 由 `join("")` 改为 `join("\n")` 后，
   跨行恰好拼成词表词的「幻影命中」不再出现——方向是**修正**。`firstPersonDensity` 实测**不变**
   （第一人称词表都含单字兜底，属词表巧合，不是「口径不变」的保证）。
2. **情感量化窗口改回「只按正文字符计量」**（N12）：`join("\n")` 曾让窗口数与归窗位置随排版漂移
   （正常标点文本上都能出现 `windows 3→4`、`variance` 差 9 倍）。本版修完，`quantification.stats`
   与 v7.3.0 同口径、不再随排版变化。
3. 其余口径不变：`actionVerbsPer1000` / `objectNounsPer1000` / `sensePer1000` 的 7.3.1 变化说明仍然有效。

### 测试与门禁

- **测试套件 36 → 37**：新增 `test/brief-degrade-test.mjs`（开写包降级披露的三态对照）。
- 关键断言都做了**反向验证**：N1（旧条件 `pass 2 / fail 2`）、N2（旧实现 `retry.returns === 0`）、
  N3（旧码 `实际 150`）、N4（三个场景旧码全红）、N5（不修 realpath 时 junction 测试 FAIL）、
  N18（改后 7 组夹具 JSON 逐字节相同）、N12（修后两个样本都回到 v7.3.0 数值）。

### 升级须知

- **工具数仍 22**；书库格式、工具参数契约、状态文件格式都不变；无迁移步骤。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升到 7.3.2 后分析缓存会重算一次。
- **面板**：草稿镜像列表在文件读不到时显示「大小未知（错误码）」而不是「0 字节」；
  纯本地模式的「提问节奏」现在**真的能存住**了。

---

## [7.3.1] - 2026-11-12

> 一句话：**修掉一份第三方源码审计里 79 条能举证的缺陷**，其中两条是「用户会照着一个错数字做决定」级别、
> 一条是「删除能删到书库外」级别。没有新功能，工具数仍是 22。
>
> 起点是一份 88 条的外部审计清单。我逐条复核（真人 + 独立子代理双通道），结论是：
> **79 条成立、3 条误报（都是清单自己标出来的）、6 条「代码属实但影响不成立」**——也就是说这份清单质量很高，
> 但它的**影响描述普遍偏重**（动不动就说"宿主崩溃""永久失效"）。本版按**实际触发条件**修，并在下面标注了
> 哪些是「真实会发生」、哪些是「防御性加固」。

### 数据安全（最高优先）

- **删除能删到书库外（#47，实测可复现）**：`resolveBookFolder` 在**没匹配到真实目录**时原样返回传入的书名，
  而拒绝逻辑只拦「点号开头」。于是书名写成 `x/../../某目录`，`planBookDelete` 的目标就直接落到了 `novels/` 之外
  ——实测能把书库外的目录整个搬进回收站。现在未匹配一律按**清洗后**的书名处理，并在构建目标前断言
  「所有目标都在书库根内」，否则整体 `blocked`。
- **恢复也能越界（同一漏洞的反向通道，审计清单漏报）**：`restoreTrash` 直接按清单里的 `items[].from`
  （绝对路径）`movePath`，只判同名冲突、不判是否在书库根内。现在逐条校验 `from` 在根内、`to` 在本次回收站条目目录内，
  越界条目**不动**、进 `failed` 并留在 `stillThere`（数据不丢）。
  **两条都加了测试**（`test/delete-book-test.mjs` ⑧-b / ⑧-c），且是**先写测试证明它会失败**再修的：
  修复前 `pass 14 / fail 2`，修复后 `pass 16 / fail 0`。

### 会说错话的（用户会照着错数字做决定）

- **审计三个动作的渲染返回类型错（#12，我上一版引入）**：`novel_fix_plan` 的 `audit` / `audit_brief` / `audit_verify`
  三支 `return out.join("\n")` 返回**字符串**，而正常分支返回 `[{type:"text",text}]`。宿主不会当场崩，
  但字符串会原样进 session log，**下一个请求**在 `dsh-llm-deepseek` 里对 `message.content` 做 `.some()` / `flatMap`
  时抛 `TypeError` —— 现象是「这一轮聊完，下一轮发不出去」。三支都已改成数组。
- **面板把 150 显示成 400（#80）**：宿主 `GET /api/dsh-novel-writer/state` **没有下发** `chatThreshold`，
  而面板用 `400` 兜底显示。用户在「提问节奏」里填了 150、保存成功（state.json 里确实是 150），
  **关掉侧栏重开就回到 400**；这时再点一次保存，就把真实的 150 覆盖成 400。
  **两头一起修**：宿主 `GET /state` 补上下发 `chatThreshold`（根因），面板侧再改成「没拿到宿主确认值时不显示假数字、
  保存失败回滚显示并提示失败」——两层都做，是因为只要有一层缺失就会重演同一个坑（修前 `POST` 回包一直有值、
  只有 `GET` 漏了这个键，所以"保存成功但刷新变回 400"看起来像面板的错）。
- **`novel_draft` 没有面板开关（#81）**：`TOOL_GROUPS` 只有 20 行、缺 `novel_draft`，
  首页工具计数分母也少一个（关掉它计数不变）。上一版 CHANGELOG 写了「面板工具页多一行」——**当时并没做到**，本版补上。
- **容差「单侧填写」校验恒不触发（#79）**：`NW_METRICS` 每行只有 1 列，`[1]`/`[3]` 恒 `undefined`，
  于是校验永远通过、`any` 保持 false → **整份容差被 `toggle(null)` 清掉**。只填一边时既不提示、也真的丢了设置。
- **诊断报告把日志上限算成「2 KB」（#46）**：`Math.round((512*3)/1024)`——512 本已是 KB，再除 1024 得 2，
  与真实上限差三个数量级；而且触发线写死 300 KB、单文件上限是 512 KB，「接近轮转上限」这个前提本身就不成立。
  现在按「单文件 512 KB × 最多 4 个文件 ≈ 2048 KB」如实显示，触发线改为合计上限的 75%。
- **设定/创作资料/词表「读不动」被说成「没有」（#35、#36）**：`readSettings` 未传 `strict`、
  `readCreationFile` 非 ENOENT 只记日志返回 null，于是损坏的文件被报成「尚未初始化」/「未登记」——
  用户按提示去 `init` 反而更糟。现在只有真 ENOENT 才说「没有」，其余一律如实说「读不出来」并给路径与原因；
  必用词表损坏也会在开写包里明确披露（此前是**静默按空表处理**）。
- **伏笔表的两种静默降级（#52、#53）**：读失败（EACCES/EISDIR）被 `catch { continue }` 吞成「未登记伏笔」；
  合法 JSON 但缺 `entries` 数组时既不返回也不置 broken → 报「0 条记录」。现在区分「不存在 / 读不动 / 结构损坏」，
  并在「主表读不动、改用旧位置平铺表」时明确披露（这条审计清单没写，是复核时补的）。
- **语义检索关闭提示给了错路径（#24）**：文案让人传顶层 `semanticSearch:true`，而该工具只认
  `features:{semanticSearch:true}`，照提示做永远打不开开关。
- **`chatThreshold` 声称支持 null（#26）**：schema 是 `type:"number"`，但这个宿主的 schema 规则不支持 union/null 类型，
  描述与实现里的 `null` 分支实际不可达。现在只有 `0` 表示清回默认，描述同步改准。
- **风格判断保存失败仍报「✅ 已保存」（#17）**：判据是「用户填了判断」而不是「真的落盘」。改为按落盘结果判定。
- **`install-desktop` 装失败仍报「✅ 安装完成」（#68）**：只会打日志，退出码只看事后文件检查——
  同版本重装且旧链接哈希未变时会假成功。现在安装失败计入 problems 并让退出码非 0。

### 静默失效（看起来在工作，其实没生效）

- **「草稿镜像不得落进正文目录」的防护一直是死的（#1，我上一版移植时引入）**：`core.js` 的 path 导入缺 `resolve` 与 `sep`，
  `resolvePathSafe` 恒返回 `""` → `isInsideBookDir` **恒返回 false**。所以那条「硬断言」从来没有拦过任何东西。
  两处调用点（`novel_draft`、建章自动镜像）修好后**才真的可能触发**。
  对应测试也一并修好——原来 `test/chat-writing-test.mjs` 断言的是 `false`，**修前修后都通过**，等于零保护力；
  现在同时断言「镜像不在正文目录」与「正文目录内的路径必须判 true」。
- **推理型模型的兜底永久失效（#51，实测）**：`rawguard` 把 `reasoning-delta`（思考增量）当成「开头已定型」，
  而此时正文 `text` 还是空的、`looksLikeSoftStop("")` 恒 false。于是第③层闸门对推理型模型形同虚设：
  模型淡化了场景，插件也不重试，用户只是拿到一段被绕过去的正文。
  现在思考增量不算正文，闸门只看正文增量。新增断言钉住「先 reasoning-delta 再软刹车 → 必须重试」。
- **重试失败时两头落空（#56，实测）**：旧版命中后先 `close()` 丢弃原流、再建重试流；重试构造抛错时
  转发 chunk = **0**——用户既没有原输出、也没有新输出。现在先成功建出重试流再丢弃原流，建不出来就回退原流。
- **重试事件只记长度不记原因（#55）**：文件头承诺「长度与命中类别」，实际只传 `{chars}`——
  日志里永远看不出「因为哪条规则重试」。现在带类别与文案，回退原流时单独标 `fallback:"original"` 并记 warn。
- **显式空禁用词表被旧条目遮蔽（#3）**：`bannedEntry` 先找「非空表」再找「含该字段的」，顺序反了——
  用户后来显式登记 `bannedWords: []`（意思是「不要默认表」）会被更早的非空表盖掉。
  现在严格「最近一个含该字段的条目说了算」。
- **中文数字「万」算错（#4）**：「十二万」算成 20010、「十万」算成 10010。`万` 是**进位权**（把万位之前的整段乘 10000），
  且只有整段为 0（单字「万」）才按 1 万读。现在十二万 = 120000、十万 = 100000。
- **章号归一口径不一致（#5、#6）**：`normalizeChapterKey` 的纯数字分支只看 1~4 位，于是「00001」与「第1章」
  同一章却落到不同槽位；`nextFreeChapterFile` 递增无上界，章号接近占满时会产出「第10000章」这种**解析不出章号的孤章**。
  前者统一口径，后者到上界明确报错（而不是悄悄造一个认不出的章）。
- **草稿账本读-改-写无事务（#14）**：同章并发 `commit` 会丢段数/字数/待确认文本，现在包进 `withFileTx`。
- **两处逐章拼接缺换行（#15 + 清单漏报的 `detect`）**：章末没有换行时，上一章末字与下一章首字粘成词，
  于是产出正文里根本不存在的候选词（设定表扫描、世界观 detect 都受影响）。
- **临时文件首写失败抛原生错（#2）**：`writeFile(tmp)` 在 try 之外，磁盘满/无权限时抛 `ENOSPC`/`EACCES`
  而不是 `ENOVELWRITEFAIL`，路由层因此按 400「参数错误」返回，且 tmp 残留。现在包进同一套错误口径并清理 tmp。
- **冷启动处方门控看错量（#39）**：实参是「参照集章数」而非「全书可测章数」，于是老书只要参照集勾 ≤2 章
  就永远走固定的 3 条冷启动处方，真实处方永不生效。
- **直白度基线取样取反（#38）**：注释说「近年语域更有参考性」，实现却从**最旧章**顺序累加到 40 万字封顶；
  且 `sample.chapters` 报的是候选数不是实际读入数。现在从最近章往前累加。
- **章末检测漏掉短章（#40、#41）**：无空行的 ≤4 行短章，末段只取最后 1 行（套话库那边按「整章末段」处理），
  于是这类章的章末升华漏报；倒数第二段重扫又不带题材静音/习惯词豁免，同一句话在末段被豁免、在上一段却被报。
- **增强包超预算时优先级失真（#42）**：`continue` 让低优先短句越过被跳过的高优先项，现在改成 `break`（前缀式装填）。
- **短章门控与六维不同口径（#45）**：注释称「与六维同口径」，实际一个去空白一个 `trim`。已统一。
- **动作链示例把换行分句粘连（#27）**：`sampleText` 用 `join("")` 拼句，`densityOf` 再切句时句数失真——
  「他推门\n她拿书。」本应 2 句、动作链比例 0，却被粘成 1 句含 2 个动词 → **虚增到 100%**。
- **氛围链路首匹配即返回（#54）**：同一轴上「系统流」（0.2）排在「发疯文学」（0.3）之前时，最强链路永不生效。
  现在取该轴所有命中里最强的一条（absurd 轴同时命中时 0.2 → 0.3，blaze 同理）。
- **戏谑判定跑在抽样上（#58）**：同函数其余计数跑全文，只有戏谑正则跑 20 万字抽样 → 长书的「吐槽/温馨」分流失真。
- **章节标题闸门与截断不一致（#60）**：闸门 40 字、返回却截到 30 字，31~40 字且前 30 字相同的两章被归一成同名。
- **程度副词豁免几乎恒不触发（#30）**：25 字里只有「破」还在动作表，其余 24 字的豁免分支不可达、注释却称「仍在表里」。
- **叙事路径错（#29）**：`skippedDims` 的「μ=0 兜底」分支恒不可达，若将来可达会把「没数据」谎报成「全书确实为 0」。
- **MCP 分帧（#67）**：写入超时「放弃这一帧」时，已提交的 chunk 仍会随 drain 刷出，半截 JSON 与下一帧黏连。
  现在只有「本帧已整帧提交」才继续服务；只写出前缀时立即终止进程（客户端读到连接断开，而不是坏 JSON）。
- **`draft` 路由把读失败说成「没有草稿」、非法书名回 500（#20）**：现在区分 ENOENT 与其它错误，书名非法回 400。
- **`selectOutsideBound` / 陈旧响应 / 草稿错误态（#82、#83、#86、#88）**：草稿预览与回收站列表此前没有
  「过期响应丢弃」守卫，快速切书/连点刷新时旧响应会覆盖新内容；草稿失败提示又误用了审计卡的错误标志
  且三元两支都是空串（永远没有警告态）。现在两者都按同文件既有写法补齐，草稿有自己的 `draftErr`。
- **续写/语义检索把「取消」伪装成成功（#18、#19）**：`AbortError` 被吞成「跳过 N 章」/「引擎不可用」。

### 死代码与注释清理（约 21 处，不改行为）

`draftMirrorHeader`/`renderDraftMirror`（镜像从未走过它们）、`draftStateFileFor`、`lineOfOffset`、
`guardRangesOfLine` 及其整条 `collocation-guards` 死导入、`trashItemBasename`、`scanChapters` 里恒空的点号 `replace`、
`presentSelected`、`LOG_KINDS` 再导出、`TRASH_DIRNAME` 再导出、`mutation-test` 的死导入 `existsSync`、
面板里 ~100 行从未被调用的 `NW_UI.Modal`/`RiskConfirmation` 适配器、`state.selectOutsideBound`、
`CountBadge` 的旧调用回退分支、`TolRangeRow` 滑块整块（含相关 CSS）、
以及约 19 个零调用的文案键。另修正若干与实现不符的注释（词表守卫「其余 13 条」实为 18 条、
搭配豁免注释声称「测试锁定」但只断言 `>0`——现在**真的锁定 193**、`obligations` docstring 仍写已移除的单字连接词）。

> **一处修正（v7.3.2 补记）**：本节上一版误把 `NovelWriterSettingsCard` 列进「已清理」。
> 它实际上**被保留了**——因为 `test/client-test.mjs` 会把这个槽位的组件真渲染出来并断言其 vnode 结构，
> 删组件就要连带删断言，收益为零。上一版日志是照计划写的，没有按最终实际改，特此更正。

> **另一处修正（v7.3.2 补记）**：上一版声称「把 `8~70` 改成 `15~70`」时，只改了 `docs/` 与网站条目，
> **漏了源码注释**（`lib/analysis.js` 里两处仍写 `20~70`/`8~70`）与 `CHANGELOG` 7.0.0 条目的另一句 `20~70`。
> v7.3.2 已补齐。**注意 7.0.0 条目里「此前 densityOf 是 8~70、开写包是 20~70」那句是历史陈述、是正确的，不动。**

### 构建链与工具脚本

`package-release` 不再先删旧 zip 再打包（tar 失败会连带毁掉上一版交付物，现在先打临时名、成功再替换）；
`mutation-test` 的「变异目标未命中」不再静默跳过（全部漂移时会出现「0/5 却报全部抓住」的假绿），
并补 timeout 与 try/finally（被中断时不会把改坏的源码留在工作区）；
`ui-audit` 一处「注释说只报提示、实际按 error 上报」已统一；
`bump-version` 的字面量替换现在校验是否命中（没命中就报错，不再假成功）；
两个脚本里硬编码的 `C:\Users\zg` 回退改为 `os.homedir()`。

### 明确不修的（复核后否掉，列出以免下轮重复讨论）

- **#13**（语义检索路径穿越）**误报**：`bookDir` 内部已 `sanitizeSegment`，`a/../../x` 被清洗成 `a_x`，越不出去。
- **#25**（候选词过滤缺守卫）**误报**：`locate` 的 `perChapter` 只收非守卫命中，全被挡掉的词在更早处就被滤除了。
- **#28**（动作链 8~70 契约）**清单判错**：实现两处都是 15~70 且 v7.0.0 已统一，只有**文档**写错（本版已把
  `docs/tools/novel-sentence-analysis.html` 与 7.0.0 历史条目里的 `8~70` 改成 `15~70`）。
- **#16**（`novel_diagnose` 缺 `assertToolEnabled`）**不是缺陷**：这是刻意设计——诊断必须在「把一堆工具都关掉了」
  的时候仍然能用，技术文档里已写明。
- **#57**（索引维度不匹配）**不可达**：索引构建强制 128 维，生产路径造不出非 128 维的索引。
- **#43**（四个导出「仅测试引用」）**定性不准**：它们在 `obligations.js` 内部被使用，不是死代码。
- **#21**（审计包装里 `ok:false → failed` 分支不可达）**保留**：不可达属实，但只有两行、无副作用，
  且 `log-test` ⑨-c 正钉着它——删分支要连带删测试用例，等于用一个已有失败信号换 4 行代码，不划算。
  注释已写明「当前无工具返回 ok:false，防御性保留」。
- **#7、#11** 属文档已主动承认的残留（`#7` 本版已删；`#11` 改成记一条事件日志，不再完全静默）。

### 口径变化（**新旧数值不可直接比较**）

只有 5 处会影响已存数值，其余修复不影响任何测量结果：

1. **#27**：`actionVerbsPer1000` / `objectNounsPer1000` / `sensePer1000` 会**略降**（分母含分句换行），
   而 `actionChainRatio` 是**修正**——逐行排版、无句末标点的文本不再虚增（实测「他推门\n她拿书。」100% → 0%）。
2. **#54**：同轴取最强链路 → 氛围加成变大（absurd 同时命中系统流+发疯文学时 0.2 → 0.3；blaze 同理 0.15 → 0.2）。
3. **#60**：31~40 字标题不再被截成 30 字 → `chapter` 名变长，语义索引指纹变化（首次会重建一次索引缓存）。
4. **#58**：长书 `jocular` 改全文 → 「吐槽 / 温馨」分流可能变化。
5. **#47**：未匹配到真实目录的书名按清洗名处理，`plan.folder` 可能 ≠ 原始输入（预览里会显示实际用的名字）。

### 升级须知

- **工具数仍 22**，书库格式、工具参数契约、状态文件格式都不变；无迁移步骤。
- **缓存**：`CACHE_VERSION = PLUGIN_VERSION`，升到 7.3.1 后分析缓存会重算一次。
- **面板**：「提问节奏」在宿主确认值到达前显示为占位（不再是假的 400）；工具页多了 `novel_draft` 一行，
  首页计数分母 20 → 21。

---

## [7.3.0] - 2026-11-10

> 这一版加一个能力：**实时聊天写作**（`chatWriting`，默认关）——把「一口气写完整章再交稿」换成
> 「一段段写、到量停下来问你」，半成品写进**独立目录**的草稿镜像，正式章节在你确认前一个字节都不动。
>
> 起因是社区里的一个真实诉求：「能不能一边对话一边看它写到哪了」。这版回答的是**前半句**（节奏可控、
> 逐段确认）；后半句（实时看到）由面板新增的**草稿镜像预览**补上——镜像写在另一个文件夹里，
> 面板里能直接翻看逐段正文，AI 自己不读也不改它。
>
> 工具数 **21 → 22**（新增 `novel_draft`）；书库格式、既有工具的参数契约都不变。

### 新增功能

- **开关「实时聊天写作」**（`features.chatWriting`，默认**关**，侧栏「功能」页可切；也可用
  `novel_sentence_config` 的 `features:{chatWriting:true}`）。默认关是有意的：它显著改变写作节奏，
  属于"要用时才开"的模式。
- **草稿镜像（第 22 个工具 `novel_draft`）**：只有一个动作 `commit` —— 把**这一段**正文交出去。
  - 路径、分段号（`## 第N段 · 时间`）、时间戳全由**程序**生成；AI 不拼路径、不拼格式，也**不能**读回或覆盖已有段落。
  - **只追加**（`appendFile`，永不整篇重写）：重复段落也照写，程序不做去重；你手改过的内容永远不会被抹掉。
  - 镜像落在 `<书库>/.novel-writer/drafts/<书>/<章键>__draft.md`，**与正文目录物理隔离**；工具层还有一条断言：
    镜像路径一旦落进 `novels/<书>/` 就直接拒绝执行——否则半成品会被章节扫描当成正文，字数、六维基线、
    语义索引一起被污染，而界面上只表现为"数字怪怪的"，极难自查。
- **"什么时候停下来问人"由程序的字数阈值判定**（默认 400 字，**用户可填 100~5000**）：
  短段自然累积，每次 `commit` 返回 `nextAction:"continue"` 与"还差多少字"；累计到阈值才返回
  `nextAction:"ask_user"` 并给出**合并后的正文**与可直接交给追问工具的问题，计数器随即清零。
  AI 只看 `nextAction`，**不得自己决定何时提问**——否则"这段该不该合并着问"就变成模型的临场发挥，
  而这正是本版要消除的东西。计数持久化在该章的 `__state.json`；账本丢失时按镜像里的段头自动重建。
- **建章时插件自动留镜像记录**：`novel_new_chapter` 在开关打开时把定稿以 `## 定稿落盘 · 第N章` 追加进同一镜像。
  镜像里**已有逐段内容** → 只写一行标记（否则镜像会与正文等长，看起来像"只追加没生效"）；
  镜像里**一个字都没有**（刚开开关、没走 commit）→ 才补写一次正文，保证人打开镜像有东西可看。
- **开写包联动**：`novel_chapter_brief` 新增 `chatWriting` 字段（`{on, mirrorDir, draftFile, chapterKey, threshold, checklist, howTo}`）
  与【实时聊天写作·逐段确认】分区，写明镜像路径与程序阈值，并加一条开写清单硬约束——
  否则模型只会照着系统提示空讲，不知道写到哪个文件。
- **系统提示注入**：开关打开时注入独立 section（`novel-writing:chat-writing`，与 `rawWriting` 同构的动态段，
  下一轮生效、无需重启），规定按 `nextAction` 执行、不读不改镜像、确认前不写正式章节。
- **面板「草稿镜像」预览（诊断报告页）**：选书名（下拉）→ 章节留空列出该书所有镜像文件，填章号则显示逐段正文。
  **面板此前完全没有入口能看到镜像内容**，只能自己去文件管理器里找——那等于把"实时看到它在写什么"这一半漏掉了。

### 问题修复

- **同一章会生成两个镜像**（真实数据暴露）：AI 提交时用 `chapter:"3"`（得到 `3__draft.md`），建章时用文件名
  （得到 `第03章 第03章 证词里的空白__draft.md`）。现在**章键按章号归一**（能解析出章号就统一成 `第NN章`），
  并且 `resolveDraftTarget` 会**认领同章号的既有文件**——升级后旧命名的镜像继续沿用，不会再多出一份。
- **文件名重复章号**：模型常把「第03章」写进 `title`，而文件名前面已经拼了章号，于是出现
  `第03章 第03章 证词里的空白.md`。现在先剥掉标题开头的「第N章」再清洗。
- **草稿镜像成为按书删除的孤儿**：`drafts/` 是"按书一个目录"，与其它子目录"扁平文件带书名前缀"的口径不同，
  所以单独登记成 `data:drafts`（整目录移入回收站）——漏了它，按书删除后镜像会一直留在磁盘上。
- **诊断看不到草稿镜像**：`.novel-writer/drafts/` 现在纳入数据目录统计，半成品堆了多少、多大一眼可见。
- **`pendingChars` 在上报时把真实累计报成了阈值**：达阈值那一批实际累计可能略超（段落按整段累加、不截断，
  例如阈值 150、本批 162），但字段报的是 150——看起来像"恰好等于阈值"，读不出超了多少。现在报真实的 162，
  渲染文本也改写成「本批 162 字 / 阈值 150 字」，避免被读成「162/150 还没到」。
- - **`parseDraftSegments` 解析不了自己的写入格式**：`commit` 写的段头是 `## 第1段 · <时间戳>`，而解析正则只认
  `## 第N段`（段名后必须直接结束）。后果是「数段」对、「取正文」永远 0 段——面板预览会显示成空。
  现在段名后允许可选的 `· 时间戳`，人工手写的 `## 第N段` 也照旧兼容。

### 升级须知

- **工具数 21 → 22**：`ALL_TOOLS` 新增 `novel_draft`，面板工具页「动笔」组多一行，MCP 清单与文档计数同步。
- **镜像目录是新出现的**：`<书库>/.novel-writer/drafts/<书>/`，首次 `commit` 时才创建，不需要迁移。
- **默认关闭**：不打开开关的话，本版行为和 7.2.0 完全一致（开写包不注入该分区、提示词不注入、建章不写镜像）。
- **节奏变慢是设计意图**：开了这个模式就是"一段一确认"，不是故障。

---

## [7.2.0] - 2026-11-07

> 这一版加一个能力：**对抗性审计（严格对账 + 独立 AI 复核）**。
>
> 灵感来自 Antigravity 的多智能体对抗验证，但**只搬了它的骨架**：代码审计能成立是因为"测试过没过"是硬事实，
> 写作没有真值——所以这里不做文学评论，只做**能举证的账**。
>
> 新入口挂在 `novel_fix_plan` 上（工具数仍 21）：`action="audit"` 严格对账、`action="audit_brief"` 生成
> 给独立 AI 的任务书、`action="audit_verify"` **逐条复核它交回来的证据**（编造的行号/原文会被判废）。

### 新增功能

- **严格对账（`action="audit"`）**：只跑可机器判定的契约，每条违约都带**行号 + 原句片段**。覆盖八类：
  必用词未使用 / 替身词命中、世界观禁用词（沿用豁免层）、套话（按类别归并）、语义原地打转、
  大纲兑现、章末收束、连续裸台词、伏笔疑似已推进但登记表未更新。
  契约没跑会写明原因（例如"大纲里没有本章方向行"），**不会把"没查"伪装成"查过没问题"**。
- **独立审计任务书（`action="audit_brief"`）**：给另一个**没有上下文的 AI** 一份可执行的任务书——
  允许的契约清单、取证 JSON 格式、以及硬约束：「`text` 必须是该行原文的连续子串，编造的证据会被插件复核判废」。
- **证据复核（`action="audit_verify"`）**：这是整套机制的**灵魂**。把审计 AI 交回来的 `claims` 逐条验证：
  行号与原文都对 → `accepted`；行号错但原文在文中别处 → `corrected`（自动修正行号）；
  全文都找不到 → `rejected`（**疑似编造证据**）。最后给出 `score`（可信证据占比）。
  没有这一步，所谓"对抗性审计"只是第二个会说话的模型。
- **面板独立入口（不给工具加数）**：WebUI「诊断报告」页新增一张「对抗性审计」卡片——「严格对账 · 本地 0 token」、
  「生成任务书 · 0 token」（结果自动复制到剪贴板，方便你交给别的 AI）、「复核证据 · 0 token」（粘贴外部 AI 返回的
  claims，当场给出采纳/修正/判废）。后端对应一条只读路由 `/api/dsh-novel-writer/audit`。
  **为什么不做成新工具**：工具数 21 是跨 MCP 清单、面板开关与文档计数的稳定契约；审计属于"改稿"域，
  用 `novel_fix_plan` 的动作 + 面板入口即可，没必要为此把契约全改一遍。
  **为什么单独放一个入口**：本地对账和"派独立 AI"是两笔账——前者零成本、随便点；后者会产生一次额外会话费用。
  混在改稿台里会让人以为都免费。
- **面板两处易用性修正（发布前）**：① 书名从手打改成**下拉**（`GET /audit` 顺带返回 `novels/` 下的作品名）——
  实测手打书名是"这功能坏了"的头号来源（差一个字就是一句 400）；② 「度量口径」卡新增**插件版本**并改写说明——
  口径号只在测量规则变化时递增（插件 7.2.0 仍用口径 v7.1.0），此前只显示口径号会让人以为版本写错了。

### 设计取舍（为什么不照搬）

- **只报能举证的**：`audit` 的每条违约都必须能贴出"第几行、原句是什么"。举不出证据的**不进报告**。
- **不评价文笔**：`abstract`（抽象度）、`object_thin`（物件偏少）、`sense_mono`（感官单通道）这类
  **属于风格选择**的症状**明确排除**在审计之外——它们仍留在「改稿台」与「开写包」里作建议，
  但不会变成"违约"。这是防止它退化成"文学评论生成器"的关键分隔。
- **只报不改**：审计永远不碰正文，改不改由作者决定。
- **插件不自己派 AI**：插件是工具提供者，不能 spawn 子代理。所以流程是
  「插件出任务书 → 宿主派独立 AI → 插件复核证据」，三段式。

### 已知限制

- **独立 AI 的上下文隔离由宿主保证**：`audit_brief` 只能要求"给干净的上下文"，
  宿主若把写作用的对话一起塞给审计者，对抗性就打了折扣。
- **证据复核只验"存在性"**：它能判"这段文字在第几行、是不是真的"，**判不了"这条算不算违约"**——
  后者仍要人看一眼。
- **伏笔契约是启发式**：靠关键词重合判断"本章疑似推进了伏笔"，关键词少或同名时会漏。

---

## [7.1.0] - 2026-11-06

> 这一版只做一件事：**按一份 71 条的源码审查报告，把"会害到人"的缺陷修掉**。
>
> 报告里 53 条经核验属实、17 条部分属实、1 条是误报（「题材联动全部落空」不成立——联动表里多数已是全称，真实缺口只有「怪谈」与「规则怪谈」）。
> 修复分 8 组并行完成，**每条都先写一条能复现旧行为的断言，再改实现**；工具数仍为 21，参数契约不变。
>
> **两条口径变更，新旧数值不可直接比较**（与 7.0.0 的"细节密度去噪"同类）：
> **① 六维里的动作密度**接入了与细节密度同一张豁免表 → `actionDensity` 整体下移（实测「他直接走了。」2→1、「关系很好。」1→0、「他很开心。」1→0）；
> **② 多句引语的归类修正** → 同一本书的句式报告（categories / ratios / transitions / fingerprint / 节奏序列）会整体位移（`"“你先走吧。我留下来断后。”"` 从 2 句陈述变成 2 句对话）。
> 口径标识 `METRIC_CALIBER` 已升到 **v7.1.0**，面板「度量口径」区会提示重建缓存。

### 问题修复

**数据安全与"假成功"**

- **回收站"点哪行都作用在最后一条"**（P0）：`client.js` 的回收站行渲染用 `for (var ti)` + `var trashItem`，闭包共享同一个函数级变量 → 点任意一行的「还原 / 彻底删除」实际都作用于列表**最后一条**。改为按项 `map`，每行绑定自己的 id。已全文扫描 38 个 `for (var …)` 循环，确认这是唯一一处。
- **取消后返回"成功但不全"**：`novel_books` / `novel_import` 的裸 `catch` 吞掉 `AbortError` —— 用户点取消，工具却返回一份不完整的书单/导入结果。现在 `isAbort` 一律重新抛出。
- **局部删书把"要保留的"报成"已清理"**：`novel_delete_book` 指定 `keys` 时，`totals` 与「已清理」列表仍按**全量** targets 渲染，报告与事实相反。现在只统计实际移动的项，保留项单独说明。
- **清空回收站统计恒为 0**：`purgeTrash` 返回扁平 `{files, bytes}`，渲染却读 `totals?.files` → 永远显示「已删除：0 个文件」。两处口径统一。
- **书名含 `..` 导致回收站条目永久孤立**：`sanitizeSegment` 只剥首尾点号，`v1..2` 生成的 `trashId` 带 `..`，被 `isValidTrashId` 判非法 → 条目既看不见也恢复不了。现在生成前规整连续点号，并且**旧非法条目不再静默隐藏**（以 `restorable:false` 列出并说明"可手动移出或改名"）。
- **部分恢复后不回写清单 → 二次恢复卡死**：`profileBlocked` 分支不重写 `manifest.json`，下次恢复会把已恢复的文件当新冲突。现在任何不完整恢复都回写，并记 `profilePending`。
- **跨盘符移动拼出非法路径**：`relOf` 用 `relative()` 结果直接拼，跨卷时返回绝对路径（`D:\data\x`）→ 目标路径含冒号，Windows 建目录 `EINVAL`。现在剥盘符、剥 `..` 段。
- **去掉"已恢复项数"的口径分裂**：整目录搬回记 1 项、逐文件合并记 N 项 → 现在统一按**文件数**，文案写「N 个文件」。
- **回收站列表把普通文件当条目**：`readdir` 未过滤目录 → 根下的临时文件被当成"损坏条目"。现在只收目录。

**"假失败"与协议错误**

- **`novel_new_chapter` 的 `baselineMode` 违反自己的 schema**（最隐蔽的一条）：基线算不出来、或除本章外没有别的章时返回 `""`，而 schema 枚举是 `all/custom` → 严格宿主会**整条拒收这次的返回，但章其实已经写盘了**。现在无有效值时该键不返回。
- **建章章号上限与扫描口径冲突**：参数允许到 99999，而全书扫描上限是 9999 → 一旦建出 `第10000章`，后续 `scanChapters` 直接抛错，整本书的章节列表全线瘫痪。现在统一为 9999。
- **MCP 单 chunk 写超时 2 秒 → 大报文自杀**：`OUTPUT_TIMEOUT_MS` 从 2000 提到 20000，背压恢复（`drain`）时重置计时器，超时不再直接 `process.exit`（连续 3 次才致命）。
- **MCP 非法路径回 `-32603`**：`canonicalPath` 抛裸 `Error`（如客户端传不存在的盘符）→ 现在统一转成 `-32602` 参数错误。

**判定与指标失真**

- **向量推理异常变成"大纲漏写"的假指控**：`checkOutlineFulfillment` 里嵌入抛错被吞成 `queryVec = null` → 最高相似度 0 → 直接报警。现在失败子句进 `skipped`，不参与漏写判定。
- **「度量口径」重建后过期数反而变多**：POST 分支用 `files.length - deleted - failed.length`（GET 分支是对的）→ 现在统一为剩余过期数。
- **多句引语被判成陈述**（对话比失真的主因）：`“你先走吧。我留下来断后。”` 切成两句后各自缺一侧引号，`quoted` 全为 false。现在引入跨句引号状态（**不改写切句文本**，行号归因不受影响）。
- **台词与心理独白颠倒**：`他吼道：“我觉得你在骗人！”` 判成心理，`他心想：“危险就要来了。”` 判成台词。现在**引导语优先**（心理引导先于说话引导），引语内心理词只在无引导语时兜底。
- **22 条守卫词 100% 空转**：否定前缀（"别人/别处"）与程度副词（"太阳/挺拔"）的检查窗口方向写反，物理上不可能命中。现在双向探针；`太阳光刺眼。` 的 joy 从 1.5 修正为 1。
- **六维动作密度与细节密度口径分裂**：六维用 10 条自制黑名单，没接公共豁免表 → 「直接/关系/开心」全被算成动作。现在共用同一张表。
- **`σ=0` 的维度被整体跳过**：现在改用绝对容差带判定，不再静默进 `skippedDims`。
- **情绪 `caveat` 被当成正面证据**：不可靠样本的置信度反而 +0.07。现在从证据数移除并额外扣一个证据单位。
- **对话回合在单句成段排版下恒 0**：`exchanges` 只在同一段内相邻句之间计数，而网文标准排版是一句一段。现在跨相邻段补计（4 行对白 0→3）。
- **单句大纲被归成"位移"**：「他回答」因词表有「答」无「回答」、且「答」又被左邻「回」豁免 → 被判 `move`，开写包据此下发错误的格式约束。词表补「回答」。
- **剧情图谱两处假警报**：连续出场（相邻章 `gap=1`）被判「空档风险」；刚埋下（`distance=0`）被判「已过 0 章仍未回收」。
- **`sense_mono` 的 p10=0 话术自相矛盾**：会输出「仅 0 次，低于参照集 p10（0 次）」。现在单独话术。
- **诊断把默认关闭的 `rawWriting` 报成故障**：只要改过任何设置就报「功能开关处于关闭」，还建议去打开。现在区分「默认开启被你关了」与「按设计默认关闭」。
- **诊断清单 4 项硬编码 `checked`**：模型缺失、数据目录损坏、`state.json` 读不动时依然打勾。现在按真实结果给 `warn`；目录不存在给 `skipped`（"没跑"不冒充"跑过且正常"）。
- **按书诊断吞掉系统级引擎事件**：不带 `book` 的 `engine` 事件被过滤 → 看不到底层模型故障。现在保留并标注「系统级」。
- **分块 ID 用全书全局下标 → 增量缓存雪崩**：第 1 章加一段，后续所有章所有块的 ID 全部偏移，`old.th === th` 失效 → 全书重跑 WASM 推理。改为**章内局部序号**（同一章加一段只重算 1 块；实测 3 块 → 1 块）。
- **非净化模式 nudge 重复注入 / 只看第一条消息**：多 text 块时每块都追加；`system` 不在首位就静默失效。现在只加最后一个文本块，并在任意位置查找第一个 `system`。

**面板与工具规范**

- **下拉菜单全局监听只加不减**：`scroll`/`resize`/`mousedown` 每次展开都叠一层，闭包持有整个状态快照。现在成对解绑（面板卸载时也解绑）。
- **Hook 在 `try/catch` 里调用**：`prepareSegments` 用 `useId/useRef`、`prepareDisclosure` 用 `useState`，异常路径会改变 Hook 数量（React 会抛 "Rendered fewer hooks than expected"）。现在 Hook 无条件调用，可能抛错的非 Hook 计算下沉进各自的 try/catch。
- **11 处裸 `window.confirm`**：无 headless/沙箱环境下会抛未捕获异常。现在统一 `safeConfirm`（无 `confirm` 或抛错时按"已确认"继续）。
- **`copyPath` 缺 `navigator` 守卫**：与同文件的 `diagCopy` 口径统一。
- **其它**：`novel_summary` 排序的 `999` 兜底改 `MAX_SAFE_INTEGER`（千章以上错序）；`normalizeChapterKey` 补齐 `.markdown/.txt`；`formatImport` 不再把宿主机绝对路径渲染给模型；词表审计的替身词判定从"区间相交"改为"严格包含"（「草药」含「药」不再漏报）；`cjkToNumber` 支持无位权叠字；`parseChapterNumber` 让中文「第N章」优先于分隔符数字（`1984-第一章.md` 不再被当成第 1984 章）；`cultureName` 不被名为「用词豁免」的规则条目覆写；`planBookDelete` 补 `keys`；`logToolCall`（零调用）与 `bookNameFromFileName` 的不可达分支等 8 处死代码清理。
- **两处补漏（发布前自查发现的漏派条目）**：① 「度量口径」重建后的 `stale` 公式——旧版用 `总文件数 − 已删 − 失败`，把**新缓存**也算成"仍过期"（10 个文件删 2 个 → 报 8 个过期，而 GET 分支报 0，自相矛盾），现改为 `原过期数 − 已删`；② `novel_plot` 的**状态可逆**——此前只有 `action="done"` 单向置为已回收，误标一次就只能手改 JSON。`update` 新增可选参数 `status: "open" | "done"`，e2e 补了「done → open」的往返断言。

### 已知限制

- **升级后需要重建缓存**：两条口径变更让旧的分析缓存不再可信；缓存版本随插件版本失效，第一次测量会自动重建。面板「度量口径」区会显示当前口径与旧缓存数。
- **跨卷回收站**：`relOf` 已能处理跨盘符，但**回收站与书库默认在同一卷**，跨卷仍是"复制+删除"的慢路径（大文件会明显变慢）。
- **历史非法回收站条目**：能看到、能手动移出/改名，但**没有 API 级清理动作**（要加上就得动工具 schema，本版不做）。
- **省略号口径**：句式分析的整句分类认 `…`/`...`/`。。。`/`——`，而六维那边另有自己的口径，两处仍未统一（存量问题，本版没扩大）。
- **启发式边界**：多句引语的"中段句"只有走 `analyzeText` 管线才能拿到上下文（单独调用 `classifySentence` 时仍判陈述）；`exchanges` 不识别说话人，长独白可能高估。

### 其他变更

- 测试套件 25 → 33（新增 `sentence-classify` / `style-metrics-guard` / `vibe-evidence` / `embedding-chunk` / `trash-id` / `graph-risk` / `diagnose-checklist` / `fixplan-identity` 等），工具数仍为 21。
- 文档同步：`novel-diagnose` 删掉已删除的 `logToolCall`；本次各条行为变更都补进了对应工具页。

---

## [7.0.0] - 2026-11-01

> 这一版做两件事：**先把尺子修准，再给弱模型递材料**。
>
> **① 修尺子**：细节密度那几张词表（动作 / 物件 / 五个感官通道）此前全是**单字正则**——「一点」贡献 2 个"动作动词"，「根本 / 要被」贡献"物件名词"，「一样 / 里面」贡献"视觉"，「痛苦 / 语气 / 力气」贡献"嗅觉"，「干净 / 麻烦」贡献"触觉"，「温柔」贡献"温度"。也就是说，过去基于这些数字得出的"感官偏科""动作干瘪"结论，测的是**词表**，不是你的正文。同一轮还查出六维里「抽象度」把对话标签（摇头道 / 冷笑道）和具象感知词（手感 / 触感 / 温度）算成抽象名词，一并修正。
>
> **② 递材料**：`novel_chapter_brief`（开写包）在"上一章结尾 + 大纲 + 人物卡 + 禁用词"之外，新增五项**近距护航材料**——原著颗粒度的动作链、大纲子句的填空框架、上一章遗留问题、相对本章参照集的症状处方、参照集来源披露；`novel_new_chapter` 新增可选 `plan` 参数，写盘后立刻体检"承诺有没有兑现"；`novel_fix_plan`（改稿台）新增三类待办——AI 套话、语义原地打转、大纲漏写。核心思路是：**弱模型缺的往往不是"会不会写"，而是"这一章具体该写什么"**，所以尽量把抽象的文学要求换成可执行的具体约束。
>
> 同一版本内还打了两轮深度审查（7 条 P0 + 10 条 P1），修掉了分位倒挂、`# 标题` 击穿分段、向量打转的新颖度参照系写反、豁免层重叠失效、交付包混入开发探针等一批问题——细节见下方「问题修复」。**工具数仍为 21，书库格式与参数契约不变。**

### 新增功能

- 细节密度词表新增**上下文豁免层**（`lib/lexicons/collocation-guards.js`，198 条搭配，覆盖 7 个通道）：这些常见虚词搭配命中时不再计入。实测同一章细节密度下降约 15%~20%（虚词不再冒充信号）。
- 面板「诊断报告」页新增**度量口径**区：显示当前口径版本、还有几个缓存来自旧口径，并提供「重建分析缓存」按钮。重建只删**旧口径的派生缓存**（扫 `analysis/*.json` 按缓存版本判定，嵌入/语义索引会跳过），你在「基线范围」里选的章节存在 `baseline/` 下，不会被删。
- 新增常驻门禁 `test/density-precision-test.mjs`：把"尺子准不准"变成可执行断言——陷阱句必须为 0、真信号必须仍被计入、固定语料计数锁定、豁免表不许有"死条目"（登记了却根本不命中该通道词表）。
- 开写包 `novel_chapter_brief` 新增三个分区：**原著动作颗粒度**（参照集 p60~p85 分位取样、按目标章号确定性轮换，只取 15~70 字完整句，用来判断"动作有没有连起来"，不是造句模板）、**本章大纲子句框架**（只切分并标 7 类动词元类，给"1 个可触碰器物 + 1 个肢体动作 + 1 个落点"的填空格式，问句与物象由模型填）、**症状处方与上一章遗留**（相关性门控 + 3 章 2 中滞回 + 每章最多 3 条；新书前 3 章为固定 3 条极简底线）。三块受同一个总预算约束。
- `novel_new_chapter` 新增可选参数 `plan`（不写入正文，只用于写盘后核对）与返回字段 `postWriteAudit`（最多 5 条，按严重度降序：未兑现的 plan 子句 / 章末升华 / 连续站桩对话 / 高频套话；只告警、不阻断保存）。
- 新增套话库 `lib/lexicons/slop.js`（8 类 / 73 条 pattern；`ending_preach` 只扫章末 2 个自然段，引号内台词只对 `ai_ese` / `abstract_tell` 静音，同行重叠命中合并为 1 处）。改稿台 `novel_fix_plan` 据此新增一类待办 **AI套话**：按类别归并（不是逐条命中），给处数与行号区间，`target` 是「0 处」。
- 参照集与诊断集分离：新增 `resolveReferenceSet`（向原著看齐用）与 `selectDiagnosisChapters`（诊断目标章之前最近 1~3 章），以及 `percentile` / `buildReferenceStats` / `buildActionChains`；开写包新增 `referenceProvenance` 披露参照集来源（`custom` / `all-unverified`）。没有新增工具、没有新增持久化目录。
- **改稿台接入本地向量审计**（`lib/vector-audit.js`，纯本地 ONNX 推理、零外网、**不需要任何 API key**）：新增两类待办——**原地打转**（连续 ≥3 块语义高度雷同且没有新信息：章内 z ≥ 2.0、绝对余弦 ≥ 0.80、新二字组占比 < 0.12）与**大纲漏写**（大纲子句「关键词命中 || 向量相似 ≥ 0.42」，都未命中才报）。只在 `novel_fix_plan` 里跑（单块约 47ms，进 brief / 建章 / 常规自检会拖垮高频路径）；受语义嵌入开关与引擎可用性双重门控，不可用时**明确跳过并披露**，绝不退化成"没发现问题"。

### 问题修复

- **动作链示例恒取全书开头三句**：`densityOf` 里 `actionChains.length < 3` 是"填满即止"，且遍历从全书开头开始，于是**每一章**拿到的都是本书第 1 章开头那三句——所谓"按章轮换"根本无从谈起。现在收进候选池后等距抽样。
- **动作链示例被腰斩**：旧版按 40 个码点硬截断，放进开写包等于教模型写残句；现在只取完整句，绝不截断。
- 清掉已无消费者的 `countMatches` 旧辅助函数（改由带豁免的逐条计数替代）。

**第二轮深度审查修复（同一版本内）** —— 都附实测反例：

- **`# 标题\n\n` 把整章并成一段**：`splitBlocks` 用"是否含空行"判断分段模式，而 `novel_new_chapter` 落盘固定写 `# 标题\n\n正文`，那个空行让单换行正文被整章合并。后果：同一章在写盘体检时报「站桩对话」、到下一章开写包读盘时变成 0 站桩，`slop` 的「章末两段」还会把第 1 行算成末段。现在**先剔除标题行与分割线再判断**。
- **豁免层的重叠搭配挡不住**：「一点点」里「一点」先被吃掉、重叠的「点点」永远匹配不到，第 3 个字逃出保护区（实测仍计 1 个动作动词）。改为逐位按首字查表，支持重叠。
- **裸单字「被」被算成物件**：「要被淘汰 / 被人拿走 / 被杀」全计成物件名词（实测一句两个）——改为只认被褥类实物。
- **抽象度把对话标签当抽象词**：`ABSTRACT_SUFFIXES` 含「道」，于是「摇头道 / 冷笑道 / 低声道」整类计入抽象度（实测 97.56，是参照集 p95 的 8.5 倍）；「手感 / 触感 / 温度」这类**我们自己在处方里要求多写的具象词**也被算成抽象词。已定点修正（对话标签、具象感知词、4 字窗口补第 3 字检查）。
- **动作链分位彻底倒挂**：先按动词数**降序**排序再取 `0.6N~0.85N`，取到的是全书动作**最稀疏**的一段。改为按动作密度升序取 p60~p85；同时把"完整句"口径统一为 **15~70 字**（此前 `densityOf` 是 8~70、开写包是 20~70，同一概念两把尺子）。
- **「大纲漏写」是 100% 死代码**：`readOutlineDirection` 的正则不认 `novel_outline` 自己写出的 **`- 3 标题`** 格式，凡用工具登记的大纲恒取不到方向行。现在接受 `- 3`、`* 3`、`3.`、`3、`、`3：`、`3 标题`、`第3章`、`# 第3章`。
- **`CHECK_SCOPES` 漏登记新域**：`skippedScopes` 里的 `label` 是 `undefined`；并把「原地打转」与「大纲漏写」从共用一个 `vector` 域**拆成 `vector_loop` / `vector_outline`**——两者对块数要求不同，合用时「一个跳过、一个成功」会让 `verify` 把已修好的项永远卡在 pending。
- **三类新待办没有身份指纹**：章首多敲一个回车导致行号整体 +1，`verify` 会把同一问题判成「旧项已解决 + 新项新引入」。现在按**内容片段**做指纹（行号变、内容不变仍认作同一项）。
- **「度量口径」重建打错靶子**：旧实现只删 `*-chapters-metrics.json`（六维逐章缓存），而 v7.0.0 改的是 `densityOf`，旧口径数值实际在 `*-full.json` 与其它派生缓存里。现在扫 `analysis/*.json`、按 `ver` 判旧口径，**跳过带 `model/dim/items` 的嵌入索引**。
- **向量审计两处算法缺陷**：① 新颖度参照系写成"窗口之前的全文"，章首打转恒判"有新信息"（100% 漏检）、新场景复制三遍也放行；改为对照「首段 + 前文」。② 总体 Z 分数存在自抑制悖论（`z_max=√((M-k)/k)`：短章永不触发、重复越多反而越不报）；改为中位数/MAD 稳健统计 + 短章绝对兜底。
- **大纲兑现被一个专名放过**：`grams.some(...)` 只要子句里任意一个二字组（如主角名）出现就判"已兑现"；改为命中比例 ≥ 40%（至少 2 个）才算字面兑现，其余交给向量分支。
- **`plan` 兑现核对误伤规范写法**：把 `器物：` 这类**我们自己要求的元标签**、以及 `[子句原文]` 也拿去正文匹配，还把长词腰斩成「林风去黑」「黑市买药」（实测一个完全兑现的 plan 被报 3 条未兑现）。现在剥掉元标签与子句括号、不截断、只在"该行所有候选都没出现"时才报。
- **章末升华误报**：读的是全章套话命中（第 1 行的「但他不知道」被算到末段头上），且末段已经合格仍照报；改为按段定位 + 末段合格即跳过。
- **`sense_mono` 在参照集 p10=0 时永不触发**：参照集里触觉/嗅觉/温度的 p10 常为 0，`hits < 0` 恒假；改为千字密度口径 + p10 为 0 时用"绝对 0 命中"兜底。
- **单字连词与单字言语动词误判**：「他吞并了邻镇」被切成「他吞 / 并了邻镇」；「古老传说」「不可思议」因「说」「议」被判成对话博弈。切分只留多字连接词，分类补左右邻字豁免。
- **「题材静音」此前从未生效**：`buildSlopExemptions` 只接受**字符串**题材，而三处调用传的都是原创设定**对象**（`creationProfile`），于是系统流/面板流的 `stat_numeric` 静音一直是空转——实际只有 worldview 条目在起作用。现在同时接受字符串与对象（取 `genre/worldview/mainConflict/extra` 四个字段），并补 `test/slop-exemption-test.mjs` 钉住"只静音该类别、参照集没出现过的 pattern 不豁免、参照集 <500 字不豁免"。
- **交付包里混进了开发探针**：`_v2probe/` 与 `tools/audit/` 写死了本机绝对路径（`F:/doment/...`）——已删除这两处，并在打包脚本里永久排除。
- **补齐审查遗留增强项**：① `buildReferenceStats` 与 `brief` 补传参照集章长 `chars`，产出 `avgChars` 与各感官通道 `p10Per1000` 千字密度分位；② `topSlopCategories` 接入诊断与开写包处方（按高频命中类别动态生成模式级处方）；③ `slop.js` 新增系统流/面板流题材静音（自动豁免 `stat_numeric`）与参照集高频习惯词（≥0.5 处/千字）豁免，并修复单换行整章 `endingLineSet` 把首段算进章末的边界；④ `novel_style_check` 接入同源套话扫描摘要；⑤ `novel_new_chapter` 自动合并 `title` 与 `content` 开头的重复 `# 标题` 并在 `postWriteAudit` 告警；⑥ 单句大纲（`K=1`）渲染三步具象展开引导；⑦ `buildActionChains` 优先抽取零抽象词的纯动作句；⑧ 向量审计短章兜底覆盖 `< 2500` 字（且 ≤16 块）的中短章。

### 其他变更

- **数值口径变更，新旧不可比**：细节密度（动作 / 物件 / 五维感官）在多数书上会**下降**，这是修掉虚词灌水，不是能力退化。六维基线（动作密度 `actionDensity`、抽象度 `abstractDensity` 等）**本次未改**，口径不变。
- 升级后首次测量会重建缓存（缓存版本随插件版本号走）；面板「度量口径」区会列出仍是旧口径的缓存，可一键重建。
- 工具数 21、工具参数契约与书库格式不变。
- 开写包新增增强包总预算 `enhanceChars`（compact 450 / full 900 字）：装填优先级为「上一章遗留 & 症状处方 > 子句框架 > 动作链」，超出部分截断并在 `degraded` 里披露；开写清单新增一条恒定项——章末必须停在具体动作、突发异响或一句没答完的话上，不写总结陈词与未来展望。
- 测试套件由 18 套增至 **23 套**（新增 `obligations-test` / `chapter-diagnose-test` / `slop-regex-safety-test` / `reference-set-test` / `vector-audit-test`），工具数仍为 21。
- 向量审计的代价：改稿台在语义引擎可用时单章多花约 3~5 秒（万字章），块向量按文本哈希做内存 LRU，`verify` 复测时基本命中缓存；不想付这个代价可在面板里关掉「语义嵌入」。
- **版本号仍为 7.0.0**：本轮是在同一版本内继续补完（Phase -1 / 0 / 1A / 1B / 2），不另起版本号、不改发布日期。

---

## [6.9.5] - 2026-10-29

> 这一版是对 v6.9.0 词表体系的一次集中整修：修掉审查中确认的测量失真与误报，并补齐几类明显缺口。**6.9.0 之后未再单独发版，改动全部并入本版**。

### 体验优化

- 扩充西幻文化标记词（`CULTURE_MARKERS.western.words`）：新增子爵、男爵、大公、摄政王、纹章、骑士团、圣骑士、元老院、执政官、异端、赎罪券、唱诗班、告解室、洗礼、圣女、神谕、魅魔、巫妖、死灵、地下城、冒险者、佣兵团、壁炉、羊皮纸、羽毛笔、火漆、先令、便士等高信号词。
- 扩充中式文化标记词：补齐与默认禁用词表一致的 27 个市井与制度词（客官、小二、跑堂、打尖、店钱、赏钱、天字号、铜板、碎银、铜钱、里正、保长、捕快、皂隶、私塾、秀才、员外、更夫、钱庄、火折子、包袱、干粮、有劳、劳烦、失敬、见笑等）。
- 扩充非净化模式的淡化与自我审查特征库：新增时间跳跃（红烛燃尽、烛火熄灭、天光大亮、东方既白等）、委婉总结（共赴巫山、水乳交融、抵死缠绵、春风一度、满室旖旎等）与元评论（拉灯、和谐处理、少儿不宜、无法继续生成等）。
- 扩充意象载荷库：新增紧张克制（喉结滚动、屏住呼吸、手心出汗）、委屈强忍（鼻尖发酸、眼眶泛红、别过脸去）、忧虑抗拒（眉心微蹙）、欣喜温柔（眉眼弯弯、唇角微勾）、释然放松（松了口气、长舒一口气）五组微表情与肢体反应；并清理与多方向意象重复的条目（雨 / 黄昏 / 烛火改由多方向表裁决）。
- 强情绪词表与效价词表同步：补入狂喜、欢天喜地、怒发冲冠、心灰意冷、恐慌等强词，并把「脸色铁青」「怒气」补进效价表（此前命中强愤怒却不贡献负向效价）。

### 问题修复

- **开写包与审计口径分裂**：未登记 `worldview` 时，开写包此前直接不给禁用词表（`worldview: null`），而写完后审计却按默认表报错。现在两边统一走同一个裁决点，开写包会按文化基准注入默认表，并在降级说明里写明「已按哪套基准、共多少条」。
- **东方语用规范误伤中式日常语境**：从东方禁用称谓里移除「先生」（教书先生/账房先生/说书先生 均属正常用法）；把「点烛 / 蜡烛 / 礼拜」三条硬规则收窄为「祭坛点烛 / 祭坛蜡烛·祷告蜡烛·献祭蜡烛 / 做礼拜·礼拜日·主日礼拜」——此前写成「点起蜡烛」「礼拜佛祖」会被判**硬错误**。
- **子串碰撞守卫缺口**：为「失敬、银子、银两、铜钱、包袱」补上前后字守卫与实证反例（如「丧[失敬]畏」「水[银子]弹」「金[银两]者」），此前这些词在正常语境里会被当成违禁命中。
- **文化基准检测绕过守卫**：`detectCulture` 扫描标记词、以及「文化基准存疑」提示这一路，此前是裸子串匹配，会把「他知道士兵」「身上香气扑鼻」误算成中式标记词，进而误导文化基准判定；现在两路都接上守卫。
- **愤怒情绪虚高**：`DUTIR_TO_EMOTION` 此前把大连理工词典的「恶」类（10,262 词，含无聊/尴尬/愚蠢/虚伪/啰嗦等贬义评价）全部映射为「愤怒」，导致表面主导情绪偏向 anger、并连带推高氛围轴。现在「恶」不再计入五类主情绪，只由效价词库承担负向。
- **角色名吞掉情绪词**：单字否定词（没/莫/无/未）此前只判前一个字，「苏莫愤怒」「林未恐惧」「淹没痛苦」「约莫害怕」里的情绪词会被整词抹零。现在为四个单字各配了构词反例表（含常见姓氏用字）。
- **修饰密度误杀真实修饰语**：「天真的/认真的/纯真的/所有的/原有的/特有的」此前被两字后缀停用规则整类剔除，现在只在确实不是修饰语时才排除。
- **动作密度虚高**：动作动词表里混入了 70 余个非动词（于/属/象/头/绪/脉/络/框架/程序/环节/焦/热/痛/弱/短/难 等）与性质形容词，导致「他的头」「痛的日子」「十分香」都被计入；现已从表中清出这些字，并把二字程度副词（十分/非常/格外/无比/极其/特别/相当…）纳入豁免。
- **抽象度虚高**：此前任意 2~4 字只要末字落在 57 个后缀字里就算抽象词（「他很想」「天空」「认真」「她醒来」「走到半空」全部命中）；现在增加词首排除（代词/副词/介词/动词）与大幅扩充的停用表。
- **必用词审计自碰撞**：「魔导步枪」+ 替身词「步枪」、或专名与别名互相包含时，此前既重复计数又会误报「用了通用替身词」；现在按命中区间跳过重叠部分。
- **关键词提取**：停用字过滤条件写错（`||` 应为 `&&`），导致「她的」「着她」这类噪声霸榜；同时同一词在不同类别里会重复出现。现在按词合并、并修掉停用字判断。
- **章节单位「节」**：大纲解析与文件名推导此前只认章/回/话，写「第3节：夜航」对不上大纲；现已支持。
- **幽默度扫描窗口**：只取正文前 6000 字，长文后段的吐槽/沙雕信号漏检；现已改用全书均匀采样文本。
- **对话占比直引号双计**：ASCII 直双引号 `"` 左右同形，同样一句对话被数两次，影响唯美轴的叙述/对话判定；现已按「开引号 + 直引号对数」计算。
- **世界观用语渲染**：条目没有 `basis` 时该行会渲染成空值，现在回落到文化基准名。

### 其他变更

- 升级后首次分析会重建缓存（缓存版本随插件版本号走），**旧报告与新报告不可直接比较**。
- 数值类指标会变化：动作密度、抽象度、修饰密度、愤怒占比在多数书上会**下降**——这是修掉虚高，不是能力退化；需要跨版本对照时请用本版重取一次基线。
- 词表扩张会让既有书**新出现**一些用语候选（西幻标记词、新补守卫覆盖的词），属于覆盖变宽而非新增误报。
- 工具数 21、参数契约与书库格式不变。

---

## [6.9.0] - 2026-10-22

### 新增功能

- 开写包新增【非净化模式·目标带】分区（仅非净化模式开启时出现）：给出原著「把场面绕过去」的写法密度（处/千字，启发式）、本章目标带与一条硬约束，并同步进写作清单；建章返回也带同一提示。
- 新增直白度度量（纯规则、零 token）：统计六类淡化写法（整段省略号 / 明示跳过 / 时间跳 / 代称替代 / 跳出场景的评论 / 英文淡化）的密度与对话段落占比。
- 风格自检在开关打开时输出直白度对照：「本章 X 处/千字 vs 原著 Y 处/千字」与一句结论（clean / new / similar / softer / much-softer / more-explicit）。
- 新增动笔兜底层：模型在输出开头自我刹车时，丢弃这次输出并只重试一次；重试只在系统消息尾部追加写作指令，不改你的输入。

### 体验优化

- 非净化模式的提示词从「要直白」这类抽象要求，改为逐条可检查的写法约束（留在场景里、细节密度对齐原著、不用省略号带过、不跳到事后、不用总结代称代替场面、不插评论与免责）。
- 该开关的描述与开启确认框写明这是写作约束而非模型开关，并逐条说明上面三层各做什么。

### 问题修复

- 修掉「开了跟没开一样」：旧版只往系统提示里加一段话，动笔那一刻模型拿到的材料里没有任何相关要求。

### 其他变更

- 兜底依赖宿主的 `llm/stream` 服务，该服务缺失时安静跳过并在日志留痕；事件记 `raw`，不记录任何正文。
- 已知边界：直白度是启发式，不数比喻多、句子长这类风格差异，也不作为质量评分；重试只一次且只认三类自我刹车特征（时间跳与代称在正常叙事里也常见）。
- 工具数 21、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.9.0)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：非净化模式（`rawWriting`）从"一句系统提示"改成三层——动笔前给目标带、动笔时兜底、写完可核对；新增「直白度」度量。

- 开了跟没开一样 → 旧版只往系统提示里加 5 行抽象要求，动笔那一刻模型拿到的材料里一个字都没有。现在改为逐条可检查的写法约束（留在场景里 / 细节密度对齐原著 / 不用省略号带过 / 不跳到事后 / 不用总结或代称代替场面 / 不插评论与免责）。
- 动笔前不知道要写到什么程度 → 开写包新增【非净化模式·目标带】分区：原著「把场面绕过去」的写法密度（处/千字，启发式）、本章目标、硬约束行（同时进 `plan.checklist`）；建章返回也带同一提示。
- 写完不知道有没有变 → 新增直白度度量（纯规则、零 token）：六类淡化写法的密度 + 对话段落占比；开关打开时 `novel_style_check` 给出「本章 X 处/千字 vs 原著 Y 处/千字」与一句结论（clean / new / similar / softer / much-softer / more-explicit）。
- 模型自己刹住没人接 → 新增动笔兜底层：三层闸门（开关 / 系统提示里的非净化模式标记 / 输出开头的自我刹车特征）全部命中时，丢弃本次输出**只重试一次**；重试只在系统消息尾部追加写作指令（不改用户消息、不用「你已获授权」这类话术）；事件记 `raw` 日志，不记录任何正文。
- 说明改成实话 → 面板该开关的描述与开启确认框写明这是**写作约束**而非模型开关，效果取决于模型本身；并逐条说明上面三层各做什么。
- 与同类「破甲」插件的取舍 → 只借「注入位置 + 拒绝检测重试」的工程结构，不借去人格 / 宿主补丁 / 「永不拒绝」那套：那套会改变整个 agent 的行为边界，超出本插件职责，而且对方自己的 A/B 文档记录过「声明式加固在具体目标上反而加强拒绝」。

已知边界：直白度是**启发式**（只数明确的淡化写法，不数比喻多、句子长这类风格差异），不能证明「写得够直白」，也不作为质量评分；兜底只重试一次，且只认三类自我刹车特征（时间跳与代称在正常叙事里也常见，按它们重试会变成噪音）；兜底依赖宿主 `llm/stream`，该服务缺失时安静跳过并留痕。工具数 21、参数契约与书库格式不变。验证：run-tests 17 套全绿、ui-audit、build-client --check。

</details>

---

## [6.8.0] - 2026-10-22

### 新增功能

- 新增第 21 个工具 `novel_delete_book`：一次列出删掉一本书会清理的全部位置（正文、创作资料、数据目录下 9 个按书子目录、设定库条目，以及旧版本留在数据目录根上的伏笔表），连同文件数、体积与样例。
- 默认只预览：`action: "apply"` 才执行，`keys` 可只清其中几类（例如只删报告历史与缓存，正文留着）。
- 删除先移入回收站（`.novel-writer/trash/<书名>-<时间戳>/`，附 `manifest.json`）：`restore` 原样移回，`purge` 才彻底删除。
- 面板新增独立页面：首页第一个分区进入，选书 → 看清清理清单 → 逐处勾选执行，页面下方就是回收站。
- 报告历史支持逐份删除，同样走回收站，可恢复。

### 体验优化

- 匹配改为「前缀 + 分隔符边界」：书名之后必须紧跟 `.`、`-`、`_` 或到此结束，删《孤舟》不会碰到《孤舟子》。
- 恢复按文件粒度进行，目标已存在则逐文件跳过，绝不覆盖。

### 问题修复

- 补上只删 `<书>.json` 会漏掉的同类文件（`<书>-<hash>.json`、`<书>__style_2.json` 等）。

### 其他变更

- 书名撞上 `_global`、`创作资料` 或点号目录时直接拒绝。
- 工具数 20 → 21；参数契约与书库格式其余部分不变。
- 已知边界：移入回收站不释放磁盘空间，`trash/` 不自动清理。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.8.0)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：新增「按书删除」（第 21 个工具 `novel_delete_book`）与回收站，删一本书不必再自己翻 12 个位置逐项清理（issue #2）。

- 删不干净 → 一本书的资料散在 12 处（正文、创作资料、数据目录 9 个按书子目录、设定库条目），另加 v0.8.0 之前留在数据目录根上的平铺伏笔表。新增按书删除：一处入口列出全部待清理位置、体积与文件名，确认后一次清完。
- 只删 `<书>.json` 必然漏 → 插件按书命名的文件有多种写法（`<书>-<hash>.json`、`<书>__style_2.json`、`fix-plan-<书>-第01章.json`、旧位置 `<书>.json`）。改为「前缀 + 分隔符边界」匹配，并补上 `fix-plan-` 前缀与旧位置两条规则。
- 怕误删 → 书名后必须紧跟 `.` / `-` / `_` 或到此结束，删《孤舟》不会碰到《孤舟子》；书名撞上 `_global` / `创作资料` / 点号目录时直接拒绝并说明原因。
- 怕不可撤销 → 默认 `action:"preview"` 只算不动盘；执行时内容移入 `<数据目录>/trash/<书>-<时间戳>/` 并写 `manifest.json`，`restore` 原样移回（目标已存在则逐文件跳过、绝不覆盖），`purge` 才彻底删除。
- 怕牵连别的书 → 全局词表 `_global.json`、`state.json` 里的开关 / 容差 / 其他书条目、事件日志、其他书的文件一律不动，并在预览里逐条写明「不会动什么」。
- 只想删某一类 → 预览里每处位置一个勾选框（默认全选＝删整本书），取消正文与创作资料、只留报告/缓存，就是「只清这一类」。工具侧同一能力是 `keys`（取自 `targets[].key`），恢复仍按清单原样移回；返回体给出 `keys` / `skipped` / `partial`，提示写「按选择保留」而不是「还有残留」。
- 报告历史逐条删 → 面板「报告历史」每份报告右侧新增「删除」，只删这一份、**也走同一个回收站**（条目名「（报告历史）」，可在删除页里恢复）。为什么不直接删：`style-reports/<书>.json` 里可能存着 AI 回传并保存的风格判断，那不是可再生缓存；路由 `POST /api/dsh-novel-writer/reports {action:"forget"}` 只接受 `analysis/` 与 `style-reports/` 下的单段 `.json` 文件名，带分隔符 / `..` / 非 `.json` 一律 400。
- 面板同样可用 → 首页**第一个分区**（写作资料）里新增一行「删除整本书」，点进去是独立页面：先列书库里的书，选中一本就显示预览清单，勾选确认后执行；**页面下方常驻回收站**（恢复 / 彻底删除），不用再记它在哪个分区。书库概况里每本书旁也保留一个快捷删除按钮。面板按钮与工具走同一个宿主实现，口径不会分叉。

已知边界：移到回收站**不释放磁盘空间**（这正是可恢复的代价），要真省空间请用 `purge`；`.novel-writer/trash/` 不自动清理。恢复按文件粒度合并，同名文件一律跳过并列入冲突清单，不做覆盖也不做合并改写。工具数 20 → 21，参数契约与书库格式其余部分不变。验证：build-client --check、ui-audit、run-tests 16 套全绿。

</details>

---

## [6.7.0] - 2026-10-20

### 新增功能

- 面板视觉与信息结构重做：一个页面只讲一件事，正文不再重复全局状态，导航按新文案排布。
- 52 枚线图标：每个工具行一枚专属图标，替代原先混用的多色 emoji 与文本符号。

### 体验优化

- 开关本身就是状态：不再整行高亮、也不再贴「已开启」标签，颜色只用于提醒与唯一主操作。
- 文案改为「对你有什么用」：工具 ID、参数与内部术语收进说明展开区或 tooltip。
- 容器只用三种积木：卡片、行、分区标题，去掉虚线框、无阴影框等多套并存样式。
- 维护信息不再挡路：文件路径、数据目录、`state.json` 统一收进页面底部「存储位置」折叠区。

### 其他变更

- 功能面完全不变：8 个视图、20 个工具、后端路由与 controller 的方法签名和语义都未改动。
- 不新增配置、不改书库格式、不改参数契约，升级无需迁移；按新文案找一次即可。
- 设计规格见仓库内 `tools/UI-REDESIGN.md`。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.7.0)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：只重做网页端侧栏面板的视觉与信息结构，功能、后端与工具契约完全不变（8 个视图、20 个工具都在）。

- 功能难找、页面太杂 → 改为一个页面只讲一件事，正文不再重复全局状态，导航按新文案排布。
- 默认态太吵 → 开关不再整行高亮或贴「已开启」，颜色只用于提醒与唯一主操作。
- 文案半懂不懂 → 主文案写「对你有什么用」，工具 ID、参数与内部术语收进「说明」展开区或 tooltip。
- 容器样式太多 → 全局面板只用卡片、行、分区标题三种积木，去掉虚线框、无阴影框等多套并存样式。
- 维护信息挡路 → 文件路径、数据目录、state.json 统一收进页面底部「存储位置」折叠区。
- 升级无需迁移 → 不新增配置、不改书库格式、不改参数契约；布局与导航有调整，按新文案找一次即可，设计规格见 tools/UI-REDESIGN.md。

已知边界：后端路由、controller 的 api.* 方法签名与语义、以及一切功能行为都未改动，既有行为断言一条没删。验证：build-client --check、ui-audit、client-test、run-tests 15 套全绿。

</details>

---

## [6.6.5] - 2026-10-19

### 问题修复

- 情感复杂度不再给出与自身置信度矛盾的结论：污染命中、全文零命中、没有可用的 clean 情感计数这三条路径下，`complexity.level` 标为 `unknown`，并附 `reliable: false` 与 `reliabilityNote` 说明原因。
- 分数仍然保留：`score` 照常输出，便于跨章对比。
- 警告现在会出现在渲染文本里：不再截断 JSON 输出，`reliable` 为 false 时另起一行写出原因。
- 风格画像报告补上情感复杂度的渲染，此前它只存在于结构化字段里。
- 说明文字不再带 Markdown 星号，按纯文本输出。

### 其他变更

- `level` 新增 `unknown` 取值属契约级变化：按 low / medium / high 三值穷举的读取方需补一个分支。
- 阈值（1.5‰ / 3‰）与污染词表均未改动；工具数、参数契约与书库格式不变。
- 升级不需要手动清缓存：分析缓存随插件版本失效。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.6.5)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：情感复杂度不再给出与自身置信度矛盾的结论——结论不可采信时标 unknown，而不是照样给 high。

- 结论自相矛盾 → 复杂度接收可靠性信号（污染命中、全文零命中、无 clean 计数三条路径），不可采信时 level 改为 unknown，新增 reliable 与 reliabilityNote 说明原因；score 保留数值，便于跨章对比。
- 警告到不了渲染文本 → 不再用 JSON.stringify(...).slice(0, 120) 输出，改成可读一行；reliable 为 false 时另起一行写出原因。
- 报告里看不到这一项 → 风格画像报告补上情感复杂度的渲染，此前它只存在于结构化字段里。
- 无 clean 计数被误判为可采信 → clean 计数为空时一律 unknown + reliable: false，说明写「未检出可用的情感计数」。
- 说明文字自带 Markdown 星号 → 去掉强调符，按纯文本输出。
- 升级不需要手动清缓存 → 分析缓存随插件版本号失效（CACHE_VERSION = PLUGIN_VERSION）。

已知边界：level 新增取值 unknown 属契约级变化，按 low / medium / high 三值穷举的读取方需补一个分支；工具数、参数契约与书库格式不变，阈值 1.5‰ / 3‰ 与污染词表 EMOTION_POLLUTION 均未改动。成人向内容 / 感官描写密集的文本，情感维度本就不适用，建议改用节奏、爽点、对话密度等维度。

</details>

---

## [6.6.0] - 2026-10-15

### 新增功能

- 新增第 20 个工具 `novel_diagnose`：把「同一本书、同一个工具反复失败」这类单次调用看不见的规律讲成人话。
- 注册层统一审计：20 个工具都被包一层，记录工具名、安全参数摘要、耗时、状态与错误 code，不记正文。
- 本地事件日志：写在状态目录旁的 `logs/events.jsonl`（不写书库根——书库根不对时恰恰最需要证据），单文件 512 KB、保留 3 份。
- 诊断报告：调用计数、高频错误 code、「工具 × 书名」反复出问题的组合与按级别排序的建议；面板新增「诊断」入口与「一键复制诊断包」。
- 只读体检四处：书库内容、数据目录（JSON 损坏 / 0 字节 / 超大文件）、语义引擎（惰性探测，不加载模型）与开关快照。

### 问题修复

- 「读不到」不再被说成「没有」：只有文件确实不存在时才说「尚未初始化」，其余情况只说事实与原因。

### 其他变更

- 隐私分两级：本地日志不出本机；报告与诊断包走分享层，剔除全部自由文本，错误只归类成固定 code。
- 统计窗口默认 7 天、上限 90 天；事件明细最多 200 条。
- 已知边界：日志以元数据为主，但错误消息可能回显一句正文片段，不要直接把本地日志贴进 issue；报告不判定对错，只加快定位。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.6.0)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：加本地事件日志与诊断报告（第 20 个工具 novel_diagnose），让「同一本书同一个工具反复失败」这类单次调用看不见的规律能被定位。

- 定位全靠猜 → 注册层统一给 20 个工具包一层审计，记录工具名、安全参数摘要、耗时、状态与错误 code，不记正文。
- 日志落地与轮转 → 写状态目录旁的 logs/events.jsonl 而非书库根（书库根不对时恰恰最需要证据）；单文件 512 KB、保留 3 份，超长事件截断但保证整行合法 JSON。
- 静默失败无痕 → 6 个服务端模块接入 logEvent，163 个 catch 点中 77 处留痕、86 处按 7 类理由保持静默。
- 作者不读 jsonl → 聚合成中文报告：调用计数、高频错误 code、「工具 × 书名」反复出问题的组合与按级别排序的建议；面板新增「诊断」入口与一键复制诊断包（GET diagnose 路由，统计窗口默认 7 天、上限 90）。
- 体检只读元数据 → 书库内容、数据目录（JSON 损坏 / 0 字节 / 超大文件）、语义引擎（惰性探测，不加载模型）与开关快照四处体检。
- 隐私分两级 → 本地日志不出本机；报告与「复制诊断包」走分享层，剔除全部自由文本、redacted 恒为 true，错误只归类成固定 code。
- 「读不到」被说成「没有」 → 仅 ENOENT 才说「尚未初始化」，文件存在但读不出时只说事实与原因，取消则放行上抛（4 处，3 处有端到端覆盖）。

已知边界：日志以元数据为主，但错误消息经收敛后最多回显一句（≤160 字），本机日志可能含正文片段、不要直接附进 issue；报告不判定对错、不减少 bug，只加快定位；扫描预算 2000 文件 / 8 MB，事件明细最多 200 条，清单每类最多 12 条、作品最多 40 部。

</details>

---

## [6.5.5] - 2026-10-11

### 新增功能

- 风格基线可选择范围：面板「风格基线」新增按全书（默认，等于旧行为）/ 按部分，选「按部分」后展开章节选择器，勾选哪几章就只用哪几章。
- 五路消费方同源：风格自检、开写包、改稿台、风格画像、建章统一走一个裁决点，并各自新增 `baselineScope`（文案）与 `baselineMode`（档位）两个只读字段。
- 小样本自动放宽容差：实际参与基线的章少于 3 章时，推荐容差抬到至少 ±25%，单章也能当基线。
- 范围按书保存（`.novel-writer/baseline/<书名>.json`），换书互不影响；文件不存在即等于按全书。

### 体验优化

- 范围写进模型可见的渲染文本：开写包与建章的基线行注明取样范围，按部分时锚段标签也会变（那些章未必是「原著」）。
- 失效章跳过、取不到就回退并如实披露，回退原因分两种文案（选择失效 / 只选到本章自身）。

### 问题修复

- 建章的锚段此前没按范围筛选（只筛了六维基线），「按部分」在最要紧的锚段上没生效。
- 「基线 N 章」统一为真正参与 μ/σ 的可测章数：风格自检、风格画像与改稿台报同一个数字。
- 改稿台的回退文案区分两种原因，不再把「只选到本章自身」说成「选择已失效」。

### 其他变更

- 默认行为不变，无需迁移；容差是全局一份，基线范围是按书一份。
- 改范围会改变基线语料，相关缓存随之重建（属于预期行为）。
- 已知边界：插件不判定「你是否漂移」，只回答「相对你选的标杆偏了多少」；选中章节上限 2000；只有 1 章基线时分辨力很低。
- 工具数（19 个）与调用参数不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.5.5)

<details>
<summary>技术记录（原文，保留）</summary>

一句话：风格基线可以选择「以哪些章为基准」，解决 AI 续写时基准跟着一起漂、越写越像 AI 的问题（issue #1）。

- 基准跟着 AI 一起漂 → 侧栏新增「基线范围」：按全书（默认，等于旧行为）或按部分，按部分时展开章节选择器。
- 补章会稀释目的 → 选中几章就只用几章，不「优先 + 不够再补」，基线不会自己长大。
- 拿自己比自己 → 正在检查的那一章永远从基线中剔除，即使它在选中列表里。
- 小样本容差过窄 → 参与基线的章少于 3 章时推荐容差抬到至少 ±25%，单章也能当基线。
- 范围存哪 → 按书存在 <root>/.novel-writer/baseline/<书名>.json，文件不存在即等于按全书。
- 选中的章没了 → 失效章跳过并计数；一章都取不到时回退按全书并写明两种原因，绝不返回空基线。
- 五路口径分叉 → 风格自检、开写包、改稿台、风格画像与建章统一走一个裁决点，各返回体新增 baselineScope 与 baselineMode，章数统一按真正进基线的可测章算。

已知边界：插件不判定你是否漂移，标杆选错结论就会偏；选中章节上限 2000；只有 1 章可用时分辨力很低，容差抬高后只适合看明显跑偏；改范围会改变基线语料，缓存按基线全文哈希自动重建。

</details>

---

## [6.5.0] - 2026-10-10

### 新增功能

- 世界观条目可登记 `allowWords`，把「这本书里本来就是对的」的词逐词静音：只作用于本书，开写包、连贯性审计与改稿台三处自动一致。
- 用语候选分三档：`hard`（三字词与仪式 / 称谓命中，直接要求改）、`review`（恰好两字的中文词，附行号交由模型判断，允许判「不是问题」）、`info`（纯提示）。
- 用语候选带真实行号区间：`word` 与 `locations`（章名 + 行号区间），可以按行回读原文。

### 体验优化

- 中式基准下同一个词不再报两遍（禁用词与语用客套本是同一份表，现合并为一条）。

### 问题修复

- 子串碰撞守卫：命中词紧邻的前后字若构成常用词（如「这[里正]是」「[在下]面」）判为巧合；19 句无害句子从 15 条候选降到 1 条。
- 正则安全校验：静态形状检查 + 经验探测双层，在登记入口就拒绝会导致长时间无响应的模式，并给出可执行的改法。
- 扫描改为逐句：按句末标点与换行切句，超长段落按 400 字硬切并带 32 字重叠，跨句误报在结构上不再可能。
- 被拒绝的正则显式报出，并说明「该模式目前不提供任何保护作用」，不再静默跳过。
- 位置改为真实行号（历史版本把各章拼接后取偏移，报出的行号无法回到原文）。

### 其他变更

- 候选条数会明显变少：这是误报被去掉，不是覆盖变窄；三字以上与仪式 / 称谓命中仍是硬命中。
- 输出字段新增 `tier` / `word` / `locations`（`type` 字符串未变）；衔接、OOC、大纲三路不带这三个字段。
- 两字词的候选不再当作结论，一律照改会把本来正确的官名 / 地名改坏。
- 工具数（19 个）、参数与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.5.0)

<details>
<summary>技术记录（原文，保留）</summary>

用语审计的**误报与卡死**修复版。修的是两类问题：**「审计报了一堆，读完发现大多不是问题」**（判定是 `text.includes(word)` 裸子串匹配，而禁用词 **93% 是 2 字词**，中文又没有词边界），以及**「一条登记的正则能让宿主长时间无响应」**（Node 的同步正则无法中断，不能在运行期「跑 50 毫秒就掐掉」）。工具数（19 个）、参数契约与书库格式不变。

### 修复（用语审计的误报）

- **子串命中不再直接当真命中**：新增 `lib/lexicons/guards.js` 子串碰撞守卫表（`COLLISION_GUARDS` / `guardOf`），判据是「词**紧邻的前/后一个字**（或多字序列）落在表里即判为巧合」——「这[里正]是」「[在下]面」「大[大人]物」「[老夫]老妻」。实测：19 句无害句子从 **15 条候选降到 1 条**（剩下那条「铜板」是真命中）。
  - **填写纪律（可执行，不是口号）**：收一个字必须同时满足两条——**构词**（`notBefore` 收 X ⟺ X+词首字是常用词，如 这+里=这里；`notAfter` 收 Y ⟺ 词尾字+Y 是常用词，如 下+面=下面）与**实证**（该碰撞的真实原句）。举不出实证就删掉；**两侧都成立就不填**（多报一条走「待判」交给模型，比静默漏报好）。
  - **独立验证代理推翻了初版守卫表**：初版按「该字能否跟在词后面」填（而非「该字能否与词尾字构词」），于是 `在下前`（下前不是词）、`大人会`（人会不是词）这类**零收益的纯损失**大量存在——它构造 49 句真用法，**31 句完全静默**（连"被守卫忽略"的痕迹都没有）。重建后边界字/序列从 235 收到 **120**，同套件复测**静默 31 → 1**（余 1 条是套件夹具假象）。
  - **每条守卫带 `evidenceBy`（逐字实证）与 `trueUse`（该字+真用法的反例句）**，测试据此断言「每个边界字必须有实证」且「`trueUse` 不得被吃掉」——把纪律变成门禁（此前两个"过度守卫"变异能让全部 12 个测试套件保持绿色，即这个失效方向**没有任何门禁**）。
  - **已知残留（如实记录）**：`在下` 的 `着` 两侧都成立（「还[在下]着」是巧合、「[在下]着人送信」是真用法），按频次不对称保留，代价是后者仍静默；`圣器`/`科举` 因整条碰撞与真用法冲突而**整条移除**，其碰撞退化为「待判」档。
- **候选分三档 `tier`，2 字词交给模型按行判断**：`hard` = 命中词 3 字以上（语料实测 0 误报）、仪式与称谓命中，直接要求改；`review` = 恰好 2 字的中文词——插件在字面上无法区分「里正＝官名」与「这里＋正是」，于是**给出行号让模型读那一行自行判断**，并在文案里明确允许判「不是问题」（与既有的「情感净化预警：污染时提示 AI 抽查原文复核」是同一套做法）；`info` = 纯提示（「文化基准存疑」、被拒绝的正则模式）。**`type` 字符串保持原样**，档位只由 `tier` 表达。
- **位置改为「真实行号区间」**：候选新增 `word` 与 `locations`（`[{ chapter, ranges: [{ from, to }] }]`），行号是**该文件内的真实行号**（逐章 `split(/\r?\n/)` 取号、再带章名合并）。**历史教训**：旧实现把各章首尾拼成一份文本再取偏移，报出的 `Lx` 既不是任何文件的真实行号、也不带章名——模型拿着它读不回原文。不贴原文片段是因为：省 token、一条区间覆盖几十处命中、可按需用 `novel_read` 回读，且与词表审计（`auditLexicon`）已有的「带行号定位」口径一致。
- **中式基准下不再一个词报两遍**：中式基准的 `bannedWords` 与 `speechStyle.honorBad` 本就是**同一份表**（登记时 `index.js` 写入 `speechStyle.honorBad`，解析时 `core.js` 又把它当默认禁词表），旧版每个词都会报两条。现在客套一路跳过已报过的词，并在禁词那条注明「该词同属语用规范·客套，此处合并为一条」。实测：同一批语料里 9 个命中词，旧版 18 条 → 现在 9 条。

### 修复（正则安全与逐句扫描）

- **正则安全校验：静态 + 经验双层**：新增 `validatePattern`，在入口拒绝并给出可执行改法。
  - **静态（形状）**：量词套在含量词的分组上（`(x+)+` / `((a)*)*` / `(a{0,10}){0,10}`）、量词套在**分支重叠**的分组上（`(a|a)*` / `(香|香)*`）、同一原子被两个以上无界量词修饰（`a*a*a*`，多项式级）、无界通配（`.*` / `[\s\S]*`，会跨句误报）、语法错误 / 空模式 / 超 200 字符；另有两类提示（`{n,}` 无上界、`^`/`$` 整串锚定）。形状扫描是**深度感知**的手写扫描器——用正则做这件事时 `[^()\\]` 匹配不了嵌套括号，`((a)*)*` 这类会整体漏掉（独立验证代理正是这样找出 2 个漏网模式）。**不误杀安全模式**：`(上|下)+` 这类不重叠的分支重复照常通过。
  - **经验（实测）**：形状枚举**追不上**——验证代理实测 8 个形状（`(a|a)*b`、`(香|香)*上`、`(a|a|a|a|a|a|a|a)+b`、`a*a*…*b`、`((a)*)*b`、`(?:a|a)*b` …）全部绕过初版的静态检查，而它们在 30 字上要跑 **7.5 秒**、33 字上超过 **45 秒**。故补一层经验探测：把模式在 **18 字与 22 字**的对抗输入上跑两遍，取「22 字耗时 ≥ 5ms」或「增长 ≥ 4 倍」为拒。**探测本身不会挂住**——指数代价随长度指数增长，而 n=22 时最坏也只有 2^21 ≈ 2×10⁶ 步；线性模式是微秒级，两者差三四个数量级。实测 14 个危险模式全拒、12 个正常模式全过。
  - **已知残留（如实记录）**：既非指数、又无重复原子、却在长文本上很慢的模式，理论上仍可能存在——**denylist + 探测都不是完备的**。第三道防线是运行期逐句扫描 + 输入上限。若要根治需换线性引擎（RE2）或把扫描放进可杀死的子进程，本轮未做。
  - 为什么必须挡在入口：Node 的同步正则**无法中断**，不能在运行期「跑 50 毫秒就掐掉」。实测（29 字符输入）：`/(上+)+香/` **18.4 秒**、`/(上*)*香/` **40.8 秒**、`/上{0,20}香/` **0.05 毫秒**。
- **扫描改为逐句**：`splitSentences` 按 `。！？!?；;` 与换行切句（无标点的超长段落按 **400** 字硬切、相邻窗口**重叠 32 字**），跨句误报在结构上不可能——实测 `/上.*香/` 曾在 121 字文本上**跨 3 句命中 115 字**，把「托盘上摆放…油墨香味」连成一处并不存在的「仪式表达」。它同时把单次匹配的输入规模限住，是 ReDoS 的第二道防线。
  - **硬切必须带重叠**（独立验证代理发现）：不带重叠时「相距 6 字但恰好跨过切点」的命中**整条丢失**（对照组正常命中）。上限也从 1000 收到 400：句子通常远短于此，而更小的单位让万一漏过校验的有毒模式也炸不起来。
- **被拒绝的模式显式报出，不静默跳过**：历史配置与导入的配置不经过登记路径，因此**执行时再校验一次**；被拒绝的模式作为 `tier: "info"` 候选报出，`type` **保持既有的 `语用冲突·仪式`**（档位只由 `tier` 表达——把状态塞进 `type` 字符串会破坏既有 type 契约，这是本轮自己立的规矩，验证代理据此指出并已改回），文案明说「**该模式目前不提供任何保护作用**」并给出改法。静默跳过会让用户以为自己在被保护，而实际上一条都没在查。

### 新增（逐词静音，仅本书）

- **`worldview` 条目可登记 `allowWords`**：把「在这本书里就是对」的词静音（例：修仙小说里的「修士」＝修行者、中文历史小说里真有一座「教堂」）。此前作者**没有任何办法**告诉插件「这个我知道」——只能每次手动忽略（下次还报）、或关掉整个用语检查（别的词也不查了）、或把词从表里删掉（**所有书**都不再查，影响面过大）。静音在 `resolveStyleRule` 这一处过滤（**单一裁决点**，开写包 / 连贯性审计 / 改稿台三个消费方自动一致），覆盖 `bannedWords` 与 `speechStyle.honorBad`，并把结果回传为 `allowedWords` 与 `sources.muted`。
- **只做按书、不做全局**：全局静音会**静默削弱所有书的覆盖**，而人很难记得自己什么时候加过什么；按书静音最坏只是「这本书里漏」，看得见、摸得着，换本书立刻恢复默认覆盖。逐词静音按**词**匹配，因此**不覆盖** `speechStyle.ritualBadPatterns`（那是正则，需改模式或删条目）。
- **登记方式**：`novel_settings add category=worldview name="用词豁免" allowWords=["修士"]`（值会净化：去首尾空白、丢空串、按词去重、单条截 40 字、上限 200 条；只想静音、不想改基准的书，加这一条即可）。两处边界：`update` 通道**不支持**该字段（改豁免表请 `delete` 后重新 `add`，或直接改设定文件）；`normalizeSettingEntry` 的白名单还没收该字段，因此 `list` / `detect` / `add` 的**返回体里看不到**它（写盘完整、静音照常生效）——核对请看设定文件，或看改稿台 `summary.notes` 的豁免披露（「已按本书用词豁免…静音 N 个词；豁免表：…」）。2 字词的待判档候选，`detail` 末尾也附了一行可执行的静音指引。

### 修复（MCP 分发：Glama 容器构建失败）

- **`Dockerfile` 不再写死版本号**：它曾有 `ARG DSH_NOVEL_WRITER_VERSION=6.3.0`，靠一句注释提醒「每次发版请同步」，而 6.4.0 / 6.5.0 两次发版都忘了改（`tools/bump-version.mjs` 也没覆盖这个文件）。MCP 目录（[Glama](https://glama.ai/mcp/servers/siweina/dsh-novel-writer)）按该 Dockerfile 构建容器做内省检查，于是**请求构建 6.5.0、容器里装的却是 6.3.0**，版本不符 → 构建判定失败（Glama 恰好从 6.4.0 起开始报 build failed）。
  - 现在版本**从仓库的 `package.json` 读取**，人工同步这一环被去掉；`ARG` 只作可选覆盖保留。
  - **加了防复发的门禁**：`tools/check-release.mjs` 断言 Dockerfile 里没有写死的旧版本号（**只看非注释行**——第一版守卫扫描整文件，被文件头说明里提到的旧版本号误伤，导致 check-release 恒红）；`tools/bump-version.mjs` 遇到写死的版本会改掉并提示。
  - 注意：Dockerfile **不在 npm 的 `files` 清单里**，所以这个修复只需推 `main`（Glama 从仓库构建），**不必重新发 npm 包**；MCP 目录下次同步（或手动 re-sync）即会重建。

### 升级须知

- **候选条数会明显变少**：守卫 + 中式同表去重 + 2 字词降档，同一本书的用语候选可能从十几条降到一两条。这是**误报被去掉**，不是覆盖变窄——3 字以上的词与仪式 / 称谓命中仍是硬命中（新增的正则安全校验只会让**坏模式**从「静默执行」变成「报未生效」）。
- **输出字段变了**：用语 / 语用候选新增 `tier` / `word` / `locations`（`type` 字符串未变）；衔接 / OOC / 大纲三路**不带**这三个字段，读取方需用默认值兜底；`locations` 是完整数据（不截断），`detail` 里的位置是两级截断后的摘要。
- **2 字词的候选不再是「结论」**：`tier: "review"` 要求读行号后再判断，允许判「不是问题」；一律照改会把本来正确的官名 / 地名 / 人名改坏。

</details>

---

## [6.4.0] - 2026-10-09

### 新增功能

- 书库根可在面板里改：显示当前根与来源徽章，提供输入框与保存；来源为「配置硬钉」时禁用并说明原因。
- 世界观语用规范（称谓 / 客套 / 仪式 / 语气）现在逐类出现在开写包的禁用清单里，并在写作清单中点名要求遵守。
- 默认禁用词表改为与用户登记词合并（去重后的并集），不再因为登记了一个词就丢掉整张默认表；显式登记空表仍表示「不要默认表」。

### 体验优化

- 原生下拉框换成自绘菜单：圆角、层次、选中勾、键盘上下/回车/Esc/外部点击关闭，且不会被祖先容器的圆角裁掉，祖先滚动时重定位而非关闭。
- 「整层覆盖」按钮与设计体系对齐（改基类几何，一处修好 12 个调用点），并去掉两处内联内边距补丁。
- 两个同名的「必用词表」改为「词表管理」与「必用词强制注入」，描述互相指路。
- 面板文案不再出现 Markdown 星号（面板按原样渲染，不解析 Markdown）。

### 问题修复

- 取消禁用词「只显示 10 个」的截断：全部词都到模型，并按 12 个一组紧凑渲染并写明总数。
- 抽出唯一裁决点：开写包、连贯性审计、改稿台三处共用同一套词源与文化基准判定，不再各拿一套。
- `novel_continuity_check` 的章节模式不再漏扫用语：传 `chapter` 时并行返回本章的用语与语用命中（`styleCandidates`），与衔接结果分列。
- `novel_lexicon` 的 audit 划清边界：覆盖率只针对必用词表，与世界观禁词无关，文案指向连贯性审计。
- 审计新增「必查项清单」，逐项说明本次覆盖了什么、跳过了什么及原因。
- 默认禁用词表扩到 69 词并按七类分组，替代词从 16 条补到 67 条；中式文化标记词与禁词扫描打通。
- 未登记 worldview 时的「循环陷阱」不再沉默：产出「文化基准存疑」候选并给出一行修法，不擅自反转基准。
- 写作与改稿场景的提示词里复述用语规范要点，对抗长文生成时的注意力衰减。
- 书库根记忆不再被会话目录污染：只有确实像书库根时才落盘；根解析统一实现并带回来源与诊断，最终兜底改为插件内部目录，保证永远有一个可用的根。

### 其他变更

- 词表变大后既有欧式书会报出新的命中（如「干粮」「铜板」「包袱」）——这些是以前漏报，不是新增误报。
- 用语冲突候选改为按分组聚集排序（内容与条数不变）。
- 首次分析会重算一次（分析缓存随版本失效）。
- 工具数（19 个）、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.4.0)

<details>
<summary>技术记录（原文，保留）</summary>

用语规范接线版。修的是「**欧式设定下写出中式市井词**」这一类问题（用户实测：欧式中世纪背景下 AI 写出「掌柜」「多谢提点」）。

复核确认**代码侧有 6 处独立断点**——不是"词表不够全"，而是"拦截链每一环都断了一处"。其中最要害的两处是：**专为防中式语用渗透而设计的「语用规范」从来不进模型**，以及**「默认禁用词表」被登记行为整份丢弃**。本版把这条链路接通。

工具数（19 个）、参数契约与书库格式不变。

### 修复（用语规范链路）

- **`speechStyle` 终于到得了模型**：worldview 的语用规范（称谓规范 / 禁客套语 / 仪式禁式 / 语气）此前被生成、被合并、被写进 output schema 声明，**却没有任何渲染出口**——`novel_chapter_brief` 的 render 只输出 `basis` 与禁词。现在开写包的 `avoid` 会逐类渲染「语用规范·称谓 / 客套 / 仪式 / 语气」，并在 `plan.checklist` 里点名要求遵守。
- **默认禁用词表改为自动合并（不再被丢弃）**：旧逻辑是 `用户登记 ?? 默认表` 的**硬替换**——用户哪怕只登记 1 个禁用词，整张默认表就被丢掉，**越精心配置防护越弱**。现在合并为 `去重(用户登记 ∪ 该文化基准对应的默认表)`；显式登记 `bannedWords: []` 仍表示「我不要默认表」。
- **取消禁用词 10 条截断**：`brief.js` 与 `novel_chapter_brief` 的 render 各有一次 `slice(0, 10)`，让模型最多只看到 10 个禁词。现在**全部词都到模型**，按 12 词一组紧凑渲染并写明总数；render 的【世界观用语】摘要行改为「前 8 个 + 等 N 条（完整见【本章禁用清单】）」，不再出现「同一份 render 里 10 与 69 两个口径」。
- **抽 `resolveStyleRule()` 作为唯一裁决点**：开写包（模型看到什么）、连贯性审计（事后查出什么）与**改稿台**（`novel_fix_plan`）此前**各拿一套词源**，三道防线彼此错开。现在三处共用同一函数。文化基准的判定也合并为一处（`hintCulture`），登记时与审计时不再各判一次。
  > 改稿台这一处是**独立验证子代理抓出来的**：我最初只改了开写包与连贯性审计，`lib/fixplan.js` 仍是自带取值逻辑、**没有默认表兜底**的第三个词源——同一本只登记 basis 的欧式书，开写包注入 69 词、审计报出「掌柜」，而改稿台却写「未登记 worldview 禁用词表，禁用词检查已跳过」且一条都不报。**用户写完一章调改稿台，恰恰是最该拦住中式词的场合。** 现已接入统一裁决点，并补上跨三个消费方的回归断言（含 5 次变异测试自证断言有鉴别力）。

### 修复（检查工具的职责边界）

- **`novel_continuity_check` 章节模式不再漏扫用语**：旧实现在传了 `chapter` 时提前返回（只做与上一章的衔接审计），而全书用语扫描在它之后——**用户最常用的自检方式恰好绕过了禁词检查**。现在章节模式**并行**返回本章的用语/语用命中（新字段 `styleCandidates`，与衔接 `candidates` 分列，避免「衔接 0 条」掩盖「禁词命中 3 条」）。
- **`novel_lexicon` 的 audit 划清边界**：它的「覆盖率 100%」只覆盖**必用词表**，与世界观禁词毫无关系。描述、返回文案与渲染输出现在都写明这一点并指向 `novel_continuity_check`。
- **审计输出「必查项清单」**：`novel_continuity_check` 新增 `checklist`，逐项列出本次审计**覆盖了什么、跳过了什么及原因**（如"语用规范未登记故跳过""大纲对照本次未启用"），避免「0 条候选」被误读成「没问题」。

### 修复（词表与用语）

- **默认禁用词表扩到 69 词并按类分组**：原 42 词偏「仙侠/官制」（衙门/科举/俸禄/绣楼…），**缺市井日常**——而报告里的「掌柜」正是生活化桥段的词。新增 27 词补齐市井/器物/计量/制度类（客官/小二/跑堂/打尖/店钱/赏钱、火折子/包袱/干粮、银子/碎银/铜板、里正/保长/捕快/皂隶/私塾/秀才/员外/更夫/钱庄…），并按「称谓/客套/仪式/器物/市井/计量/制度」七类分组（`groups`），`bannedWords` 仍为派生的扁平并集。加词纪律：不收通用词、不收西语常用译词、不收歧义词、不收与既有词构成包含关系的词。
- **替代词从 16 条补到 67 条**：旧表多数禁词命中后只能报「不符」却给不出改法。现在绝大多数禁词都带「建议改为「X」」（「江湖」「武林」在欧式里无对等词，刻意留空）。
- **中式文化标记词与禁词扫描打通**：`CULTURE_MARKERS.eastern.words` 本来就含「掌柜」「伙计」「客栈」，但那条路只服务文化基准判定。新增 `EASTERN_MARKER_BANLIST` 把其中**可作欧式基准禁词**的子集标出（并逐条说明为何排除「老爷」「夫人」「庙」）。
- **未登记 worldview 时的「循环陷阱」不再沉默**：未登记时文化基准靠正文检测，而中式渗透词**本身就是判定中式基准的证据**——于是"基准判成中式 → 默认表方向翻成禁西式词 → 渗透词反而不再被扫"。现在这种情况会产出「文化基准存疑」候选，点出命中的标记词并给出一行可执行的修法（显式登记 basis）。**不擅自反转基准**，以免误报真正的中式作品。
- **写作流程提示词里复述用语规范**：在 `full` 档的写作/改稿场景提示词中重复一次用语规范要点（含欧式禁词示例与"动笔前读一遍、写到后半段再核一遍"），对抗长文生成时的注意力衰减。`off` / `brief` / 精简档位行为不变。

### 修复（书库根记忆：词表面板「一本书都没有」）

- **`lastRoot` 不再被"会话工作目录兜底"污染**：UI 路由的根解析顺序是 `config.root → lastRoot → cwd`，而插件 bundle 里的 `config.root` 是**空串**——于是词表面板完全依赖 `lastRoot`。而 `lastRoot` 会被**任何一次写操作**覆盖（`novel_settings add/update`、`novel_plot add`、`novel_summary add`、`novel_new_chapter` 都会走到 `noteRoot()`），并且**未配 `config.root` 且未传 `root` 时会记下当时会话的 cwd**。实测桌面端被写成 `F:\doment\_cache\fix4\lib`（某次测试会话的 cwd，目录早已不存在），面板因此显示「(尚未选择书)」「本书 0 条 全局 0 条」，而**界面上极难自查**。
  - v6.3.0 已堵住「调用方显式传入的 root」这一路；本版把**会话目录兜底**这一路改成"**只在它确实像个书库根时才落盘**"（判据：该目录下有 `novels/` 或 `.novel-writer/`）。不一律禁掉，是因为普通用户在界面里没有改根的入口之前，「在库根目录下导入一次」是他们建立 `lastRoot` 的唯一途径。
  - 新增回归断言（`test/core-regression-test.mjs`），并**同时断言"配置根仍正常落盘"**——避免把功能改死。
- **根解析统一成唯一实现并带上「来源 + 诊断」**：此前 GET /state 里内联一个三元、`makeStateRoutes` 内又有一个 `resolveUiRoot` 闭包，语义相同却写了两遍。现在统一走 `resolveUiRootInfo()`，返回 `root` / `rootSource` / `rootWarning` 三个字段给面板。这条链上的失败此前是**完全静默**的（根配错、被删、或值填低一层，都只表现为面板「(尚未选择书)」），排查极耗时间——现在每种情况都有一句可执行的中文诊断。
- **最终兜底从「当前工作区」改为「插件内部目录」**：旧链最后一跳是 `process.cwd()`，而**工作区与书库没有任何必然关系**——在随便哪个目录里开会话，面板就会把那个目录当成书库。现在顺序是 `config.root → lastRoot → cwd → 插件内部目录`（`<用户目录>\.dsh\dsh-novel-writer\library`，与 `state.json` 同级）：`config.root` 非空即硬钉；`lastRoot` / `cwd` 只在确实像个书库根时采用，否则跳过并在诊断里点名；全部落空时落到插件自己的目录，**保证永远有一个可用的根**。
  - 「工作区不像书库」**不产生警告**——那正是回退到插件内部目录的正常设计路径，为此报警告只会让每次在随便哪个目录开会话都弹一次，纯噪音。
- **面板新增「书库根」行（改根入口）**：显示当前根与来源徽章，并提供输入框 + 保存（写 `lastRoot`，走后端既有的 `POST /api/dsh-novel-writer/state`，无需新路由）。位置在「**必用词表**」面板的卡片下方——书列不出来时用户人就在这里，能就地改；`rootSource` 为 `config`（硬钉）时输入框与保存按钮禁用并说明原因。
- **文档更新**：`docs/tools/novel-sentence-config.html` 补齐新解析顺序、`rootSource` 四种取值、`rootWarning` 的触发条件与面板改根位置。

### 修复（界面）

- **「整层覆盖」按钮不跟设计体系**：根因是**基类** `.nwBtn` 还是旧样式（`font-size:11px; line-height:1; padding:5px 10px`），而 `.nwBtnPrimary` / `.nwBtnGhost` 早已是设计体系的 13px / line-height 20px / padding 9px 18–20px——于是同一个按钮行里一个 11px、一个 13px，高低不齐。**改基类**（一处修好全部 12 个调用点），并补一条 `.nwBtn.nwBtnPrimary` 复合规则防止源码序把 Primary 的几何压掉。同时删掉两处 `style: { padding: "9px 20px" }` 的**内联补丁**——那正是有人在绕这个基类问题。
- **原生 `<select>` 换成自建下拉**：闭合态的 `.nwSelect` 样式本来没问题，难看的是点开后的列表（操作系统原生弹层，CSS 管不到）。新组件 `SelectMenu` 展开态自绘（圆角、`bg-layer-2`、`elevation-prominent`、选中项带 ✓、键盘高亮），带 `aria-haspopup` / `role=listbox` / `role=option` / `aria-selected`，支持 `↑/↓`、`Enter`、`Esc`、`Tab`、点击外部关闭。
  - **弹层不再被祖先裁剪**：词表卡片圆角需要 `overflow:hidden`，绝对定位的弹层会被它截断（实测菜单最后一项被切掉半个字）。改为 `position:fixed` + 开启时算一次几何（向下/向上弹按可用空间决定）。fixed 元素的包含块是视口，不受祖先 `overflow` 影响。
  - **祖先滚动时重定位，而不是关闭**：起初写成"滚动即关闭"，但那样太粗暴——触发器若在面板底边被裁掉一半，点击时的聚焦滚动会**立刻把刚打开的菜单关掉**（自动化里 Playwright 的自动滚动稳定复现）。改成 rAF 节流的重定位，只有触发器整个滚出视口才关闭。
- **两个「必用词表」改名去歧义**：工具标签显示前会剥掉尾部的 `novel_xxx`，于是工具页的「必用词表」（工具开关）与功能页的「必用词优先（专有词表）」（功能开关）看起来像同一个东西，实际是两件事。现在分别是「**词表管理** novel_lexicon」（词条的登记 / 导入 / 审计）与「**必用词强制注入**」（是否把词表作为硬清单注入开写包），描述里互相指路。
- **用户可见文案不再使用 Markdown 强调标记**：面板按 `pre-wrap` 原样渲染、不解析 Markdown，`**…**` 会把星号露给用户。已清理本轮引入的全部此类文案（含 `rootWarning` 诊断文本），并在 `libRootWarning` 处留下注释说明原因。顺带修了 `docs/tools/novel-style-check.html` 正文里一处既有的同类问题。

### 修复（验证流程本身）

- **可视化拍摄宽度补上真实面板宽度**：`tools/visual/capture.mjs` 的 `WIDTHS` 原先只有 `[720, 380]`，而桌面端主栏面板实际约 **1268px**。后果是曾在 720px 下"目视确认"过一批在真实宽度下会断裂的布局。现在是 `[1268, 960, 720, 380]`。
- **新增交互态拍摄** `tools/visual/capture-interactive.mjs`（展开的下拉菜单、键盘高亮、Esc 关闭、书库根行；并断言根行**不在**主页），以及 `tools/visual/probe-dropdown-a11y.mjs`（量化高亮对比度）、`probe-dropdown-open.mjs`（验证"滚动不关菜单"）。原 `capture.mjs` 只拍闭合态，而"展开好不好看"恰恰是这类改动要验的东西。
- **修正 fixture 的根语义**：`tools/visual/fixture-boot.js` 此前把 `F:\doment\novels` 当库根（应为 `F:\doment`），与插件"处处 `join(root, "novels")`"的约定不符——工装自己就示范了错误用法。同时补上 `root` / `rootSource` / `rootWarning` 三个字段，否则「书库根」行在工装里渲染成空值、看不出真实长相。

### 升级须知

- **词表变大会让既有欧式书报出新的命中**（如「干粮」「铜板」「包袱」「客官」）。这些是**以前漏报**、不是新增误报。
- **用语冲突候选的排列顺序**现在按分组聚集（内容与条数不变）。
- 首次分析仍会重算：`CACHE_VERSION` 取自包版本，升级后既有分析缓存失效一次。

</details>

---

## [6.3.0] - 2026-10-06

### 新增功能

- 「必用词表」面板重做：三层视图（合并 / 本书 / 全局）改用官方分段控件，表单与列表复用既有词汇，界面为纯换皮，交互与数据契约不变。
- 词表写入纳入文件事务：工具侧五个写操作与界面路由的读—改—写共用同一把锁，并发操作不再丢更新。

### 问题修复

- 开写包补上【必用词·优先使用】分区：该分区此前从未渲染，开写清单里指向它的硬指令落空，词表根本到不了模型。
- 词表路由在书名为空时不再报 500，改为只读全局层，与工具侧口径一致。
- 词表文件损坏不再被当成空表覆盖：读盘区分「文件不存在」与「解析失败」，并在提示里给出路径。
- 编辑词条不再丢字段：`aliases` / `priority` / `enabled` 与停用状态不再被重建清掉。
- 改名撞车明确报错，不再静默合并覆盖同层同名词条。
- MCP 服务器不再把本机路径写进 stderr；加载期间的浮动拒绝不再导致进程退出。
- `--root` 取值以 `-` 开头时告警并回退环境变量 / 当前目录，避免「书库根 = 某个开关」这类静默错配。
- 氛围光谱 12 轴不再输出 `null` 分；语义风格向量缓存判定与写入端对齐，部分嵌入失败不再导致每轮重算。
- 改稿台复测不再假绿：早退与跳过路径如实报「本次未执行检查 / 无法复测」并给出原因。
- `novel_outline` 不再把读失败当成文件不存在，避免覆盖手写的创作资料。
- 五位以上章号不再静默截尾（`第10001章` 曾与 `第01章` 共用摘要槽位）。
- 面板回退链路不再白屏：官方 UI 原语缺失时的回退实现自行计算上下文。
- `/state` 与 `/reveal` 的请求体异常已兜住，客户端中途断开不再裸抛。
- 风格与情感统计口径修正：对话行留白、纯省略号句、动词计数、基线 μ 舍入、嵌入截断、未判定维度登记等。

### 其他变更

- 发布门禁加固：`package.json` 顶层键按括号深度扫描（缩进无法绕过），并新增 `ALL_TOOLS` 数量守卫。
- 清掉随包分发的工具文件里残留的本机绝对路径，删除三对重复文件。
- 工具数文案 18 → 19，同步到 MCP 元数据、双语 README 与站点工具清单。
- 为最高危的修复（开写包词表分区渲染）补上回归断言；恢复两条被改弱的 MCP 测试断言。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.3.0)

<details>
<summary>技术记录（原文，保留）</summary>

审计修复版。以 v6.1.0 源码缺陷清单（92 条）与 v6.2.0 增量缺陷清单（31 条）逐条核对并修复：v6.1.0 的 92 条中 79 条真阳性、13 条部分成立（修正见清单附录 B），v6.2.0 的 31 条中真阳性按高危 → 中危 → 低危依次处理；两份清单附录里的伪阳性/无缺陷项一律不改。工具数与书库格式不变（仍 19 个）。

### 修复（主交付路径与协议层）

- **开写包补上【必用词·优先使用】分区**：`novel_chapter_brief` 的 render 已渲染 `lexicon` 分区（按类型分组、逐条带「勿用」通用替身词），此前该分区从未输出——`plan.checklist` 里的硬指令指向了一个不存在的分区，词表根本到不了模型（v6.2.0 清单第 1 条）。
- **词表路由空书名不再 500**：`/api/dsh-novel-writer/lexicon` 的 GET 在书名为空/缺省时不再抛错，改为只读全局层，与工具侧 `readLexicon` 的容忍口径一致（第 2 条）。
- **词表文件损坏不再被当空表覆盖**：读盘区分「文件不存在」与「JSON 解析失败」，损坏时拒绝写入并在消息里给出路径，避免 UI 的 read→write 把整层条目静默清空（第 3 条）。
- **编辑词条不再丢字段**：词表表单以原条目为底合并提交，`aliases` / `priority` / `enabled` 与停用态不再被重建清掉（第 4 条）。
- **改名撞车有告警**：`novel_lexicon update` 的 `newTerm` 若在同层已存在，改为明确报错而不是静默合并覆盖（第 6 条）。
- **写路径纳入文件事务**：五个写 action 的「读—改—写」统一走 `withFileTx`，并发调用不再丢更新（第 7 条）。
- **MCP 服务器 stderr 不再泄漏本机路径**：经 `logError` 的路径不再写入被截断的堆栈片段（含插件安装绝对路径），书名等用户内容也不会进入日志；`DEBUG=1` 时仍给完整堆栈（v6.1.0 清单第 70 条）。
- **MCP 服务器加载期的浮动拒绝不再崩进程**：进程级异常处理器与 console 改道前移到任何 `await` 之前——此前它们注册在模块底部，插件 `apply()` 挂起期间产生的浮动 Promise 拒绝会绕过处理器、直接以 Node 默认堆栈退出（第 71 条）。
- **MCP 参数解析不再把开关吞成路径**：`--root` 的取值以 `-` 开头（或 `--root=` 为空）时告警并回退环境变量 / 当前目录，不再出现「书库根 = `--allow-external-src`」这类静默错配（第 72 条）。
- **氛围光谱不再输出 `null` 轴分**：12 轴对 `NaN` / 非数字输入统一做 finiteness 归一，报告与 `top` 不再出现 `score: null`（第 68 条）。
- **语义风格向量缓存判定与写入端对齐**：部分段落嵌入失败不再被误判为「向量损坏」并每轮删除重算，改为按已有段落计算并单独告警（第 67 条）。
- **删掉恒不执行的死分支**：`vibe.js` 网文词群中「>4 字词单独 indexOf」分支（词表实测最长 4 字，永不执行）（第 69 条）。
- **改稿台 `verify` 不再假绿复测**：早退与跳过路径（章节读不到 / 重号 / 正文过短 / 无基线）此前会把全部旧待办判为「已解决」，现在如实报「本次未执行任何检查 / 本次无法复测」并给出原因；被 12 条展示上限截断的尾部也不再每次被报成「新检出」（v6.1.0 清单第 48、49 条）。
- **`novel_outline` 不再把读失败当文件不存在**：只有 `ENOENT` 才回落模板，其余读失败（编码不可识别 / 被取消 / 权限）一律报错，不再整文件覆盖手写的创作资料（第 2 条）。
- **五位以上章号不再静默截尾**：`第10001章` 此前被解析成第 1 章并与「第01章」共用摘要槽位（静默覆盖）；现在按边界匹配，超出上限判为解析不出（第 1 条）。
- **面板回退链路不再白屏**：官方 UI 原语缺失时，回退实现此前会被 React 以 legacy context 作为第二个实参调用，导致分段控件抛 `TypeError`（面板白屏）、折叠行永远展不开；现在包一层自行计算上下文（第 74 条）。
- **`/state` 与 `/reveal` 请求体读取异常已兜住**：客户端中途断开时不再裸抛、不写响应（v6.1.0 清单第 9 条），新路由与既有路由统一走同一个 `readRequestBody`。
- **风格与情感统计口径修正**：对话行留白判定不再随换行风格/行尾空白跳变、纯省略号句与 analysis 口径统一、「动词+虚词」不再整词漏计、基线 μ 舍入不再误切绝对尺度、嵌入截断补回句尾 `[SEP]`、未判定维度如实登记进 `skippedDims`、`resolveAmbiguousCarriers` 三比率之和恒为 1。

### 界面

- **「必用词表」面板重做**：三层视图（合并 / 本书 / 全局）改用官方 `SegmentedControl`；表单行改用既有 `nwField` / `nwFieldCtl` 词汇，不再另造一套；列表改用单一行模式 `PreferenceRow`；空态改用 `nwEmpty` 三件套。界面为纯换皮，交互与数据契约不变。

### 元数据与工具脚本

- **修掉 `package.json` 的重复 `version` 键**：文件里曾同时有 `"version": "6.1.0"` 与 `"version": "6.2.0"` 两行，`JSON.parse` 取末值，使 `check-release.mjs` 的「四处版本一致」成为被末值掩盖的假绿（旧行也从未被清掉，一路带到本版）。现只保留一行 `6.3.0`，并在 `check-release.mjs` 里补两条不变量：原始文本层面「顶层键无重复、`version` 恰好 1 次」与「`ALL_TOOLS` 数量 == 19」。
- **删除 `tools/` 下三对字节完全相同的重复文件**：移除重命名后未删的旧副本 `C-audit.mjs` / `C-fixture-bad.js` / `C-fixture-good.js`，保留 `ui-audit.mjs` 与两个 `ui-audit-fixture-*.js`；审计工具的自指名称、用法示例与 `USAGE` 同步改为 `ui-audit.mjs`。
- **清掉随包分发的文件里残留的开发者本机绝对路径**：`tools/ui-audit-README.md` 与两个 fixture 里指向 `F:\doment\...` 的引用改为 `tools/` 内相对路径（`tools/tokens.md` / `tools/classes.txt` / `lib/client.js`）——构建链早已摆脱外部 F 盘目录，审计工具这组文件此前没跟上。
- **工具数文案 18 → 19 全面同步**：`server.json` 的 description、`README.md` / `README.en.md` / `mcp/README.md` / `cordis.patch.yml` 的工具数表述，以及三处工具清单补齐第 19 个工具 `novel_lexicon`；历史叙述（如 v5.0.0 的「工具数 16 → 18」）保持原样。
- **`test/ui-structure-test.mjs` 头部注释与指纹去硬编码**：`ALL_TOOLS` 注释随实现改为 19；`lib/client.js` 的字节数/`sha256` 指纹不再写死在注释里，改为指向 `node tools/build-client.mjs --check` 的输出，避免再次漂移。

### 修复（独立校验轮发现的遗留与回归）

本轮交付前由三路独立校验方（核心路径与协议 / 分析口径与客户端 / 交付物与元数据）**只读取证、逐条证伪**，以下为据此追加的修复：

- **发布门禁加固：顶层键守卫改为按括号深度扫描**。原实现按「最小缩进层」取键，存在缩进规避盲区——把重复的 `"version"` 写成比其它顶层键更浅的缩进时，`min(indents)` 被该行拉低、真正的顶层键全被过滤掉，守卫退化成假绿（该 JSON 依然合法，`JSON.parse` 也只保留末值，两者都看不出区别）。现按**字符串感知的括号深度**判定，与缩进无关；实测 4 空格重复 → 拦下，2 空格重复 → **同样拦下**（加固前会漏过）。
- **修掉本轮修复自身引入的「注释与实现不符」**：`classifyLexiconReadError` 的注释写「其余（EACCES/EMFILE…）仍照旧按 missing 处理」，实现却是「非 ENOENT 一律判损坏」。现注释与实现一致，并把提示文案从写死的「词表文件损坏（不是合法 JSON）」改为「无法读取或内容不是合法 JSON」——目录冒充文件（EISDIR）这类**读取失败**不再被说成内容损坏。
- **`analysis.js` 与 `style-metrics.js` 的同名指标口径对齐**：`DENSITY_ACTION_VERBS` 补上 `躺/靠/趴/倚`（此前「他躺在床上」在句式报告里记 0 个动作、在风格报告里记 1 个，同一指标两个值）；`classifySentence(null)` 不再造出 `text:"null"` 的假句（同族空值兜底此前漏铺了它）。
- **程度副词规则收窄**：v6.2.1 为修「很香 / 很胖」把「程度副词 + **任意**单字」一律排除，误伤了 `他真看不下去了` / `他想多看一眼` 这类真动词，并与 `densityOf` 的计数互相矛盾。现改为只豁免性质形容词表（香 / 胖 / 甜 / 苦 / 辣 / 咸…），「味道很香」仍为 0 而真动词重新计数。
- **补上开写包 render 的回归断言**：最高危的那条修复（`lexicon` 分区渲染）此前**零测试覆盖**——`e2e-test.mjs` 与 v6.2.0 逐字节相同，其 render 断言清单只覆盖 new_chapter / style_check / style_report / sentence_analysis，任何重构把它改回「不渲染」都不会被 CI 拦住。现已在 `test/lexicon-test.mjs` 钉死「分区标题 + 至少一个 avoid 替身词必须出现在模型可见文本里」。
- **恢复两条被改弱的测试断言**（`test/mcp-test.mjs`）：「书库内以两个点开头的合法目录不被误判越界」的原改法用 `|| includes("- ")`，对任何非空书库都成立，等于把「root 被尊重」与「root 被忽略退回默认书库」两种情形都放过（现只认空库文案，且不得出现默认书库的作品行）；「目录联接不能越过书库边界」在渲染里没有 `<path>` 时会退化为恒真（现要求 `<path>` 必须存在）。
- **工具数与版本文案的最后两处遗漏**：`mcp/README.md` 的两处「18 个工具」→ 19（同文件其它位置已是 19，且其中一处引用的是 `已注册 N 个工具` 模板串，实跑为 19）；`Dockerfile` 的 `ARG DSH_NOVEL_WRITER_VERSION` 由 6.1.0 → 6.3.0；`docs/index.html` 的「5 项功能开关」→ 10（与 `FEATURE_DEFAULTS` 的 10 键、以及站点技术文档的口径一致）。
- **`test/client-test.mjs` 的成功标记其实从未打印过**：`console.log("CLIENT OK")` 被吞进上一行的行尾注释里（v6.2.0 起即是，非本轮引入），本次一并修掉。

### 修复（交付后复核发现的四项遗留）

用户实机测试后逐条复核，以下四项**原先都只做了一半或没做**，本版补齐（均带回归断言）：

- **词表路由侧的「读—改—写」纳入文件事务**。此前只有工具的五个写 action 走 `withFileTx`，而界面上的 toggle / save / import **全部走 `/api/dsh-novel-writer/lexicon` 这条路由**——两边同时写同一层会丢更新。现在路由用与工具侧 `withLexiconTx` **同一个 file key** 包住整段读—改—写（`writeLexicon` 自身不取锁，不会自锁）。实测：并发两次路由 `import` 两条都在；路由 `import` 与工具 `add` 并发也两条都在（修前只留一条）。
- **对话行四态（LF / CRLF / 行尾空白）彻底一致**。根因不是原先以为的终止符集合，而是 `style-metrics.js` **自带一套正则分句**，与 `analysis.splitSentences` 是两份实现：对「句末符 + 闭引号 + 空白 + 换行」（中文网文最常见的对话行形态）会多切一段——实测同一内容 `sentenceCount` 为 LF=2 / CRLF=3 / 行尾三空格=3，而 analysis 侧三态都是 2。现在分句前归一行尾（CRLF/CR → LF、去掉行尾空白），并在测量入口做换行风格归一（否则 `totalChars` 会因每行多一个 `\r` 而让每千字类指标整体漂移）。实测四态 `2/0/0` 恒等。
- **MCP stderr 的错误摘要不再带书库根绝对路径**。`logError` 现在把已解析的书库根（含 resolve 与正斜杠变体）替换成 `<书库根>`：实测摘要为「书库中未找到作品目录：`<书库根>`\novels\某书」，定位信息（书名、子路径）保留。启动时的「书库根目录 = …（来源：命令行 --root）」诊断行**有意保留**——那是用户自查「为什么看不到我的书」的首要线索。
- **显式传入的 root 不再写 `lastRoot`**（这是实机故障的直接原因）。此前任何写操作都会把当次的书库根记进 `~/.dsh/dsh-novel-writer/state.json` 的 `lastRoot`，于是用临时书库跑一次写操作（探针 / CLI `--root`）就会把**用户的插件指向一个随后被删掉的临时目录**——桌面端实测 `lastRoot` 被改成 `F:\...\_cache\tmp\lexprobe-XXXX`，表现为面板里书库为空、词表 0 条，且从界面上极难自查。现在 `resolveRoot` 把显式 root 记进 `explicitRoots`，`noteRoot` 对这类 root 跳过落盘；`lib/index.js` 里那处直写 `writeSentenceState({lastRoot})` 也改走 `noteRoot`，避免绕过守卫。
- **新增回归断言**：`test/core-regression-test.mjs` 两条（路由并发且与工具同锁、显式 root 不写 lastRoot），`test/unit-test.mjs` 一条（引号内含句末符时四态句数/未完句/缺口全等）。

</details>

---

## [6.2.0] - 2026-10-05

### 新增功能

- 新增第 19 个工具 `novel_lexicon`（必用词表 / 优先用词）：登记某场景必须使用的专有名词与作者惯用词，让 AI 优先用表内词写作。
- 两层存储：全局层跨书惯用词、书级层本书专名，同名条目以书级为准，两层各有独立开关。
- 条目可登记类型、适用场景、通用替身词（正文出现即等于没用表内词）、等价写法、备注与优先级。
- 支持批量登记与导入（一次几百条）、从本书正文高频词提取候选、合并视图与子串过滤、改名与单条停用、导出与整层开关。
- 开写包新增必用词分区（按类型分组、逐条列出勿用替身词），并在写作清单给出硬约束；场景命中与高优先条目先占位。
- 成稿用词审计（只读）：返回覆盖率、未使用清单，以及被通用词顶替的行号、原句与应改成哪个表内词。
- 侧边栏新增词表面板：功能开关、三层视图、当前书下拉、单条增改、批量粘贴导入、搜索、逐条删除。

### 问题修复

- 空书名下调用的词表读取不再抛错。

### 其他变更

- 工具数 18 → 19，书库格式与既有工具行为不变。
- 该版本没有对应的 GitHub Release，发布说明见仓库 CHANGELOG 的技术记录。

（该版本没有发布到 GitHub，仅保留仓库记录）

<details>
<summary>技术记录（原文，保留）</summary>

新增**必用词表 / 优先用词**（`novel_lexicon`，第 19 个工具）：登记「某场景必须使用的专有名词 / 作者惯用词」，让 AI 优先用表内词写作，而不是退回自己惯用的通用说法。工具数 18 → 19，书库格式与既有工具行为不变。

### 新增

- **两层存储**：全局层 `<root>/.novel-writer/lexicon/_global.json`（跨书惯用词）＋ 书级层 `<root>/.novel-writer/lexicon/<书名>.json`（本书专名）；同名条目以书级为准，两层各有独立开关。
- **条目模型**：`term` / `kind`（专名·偏好词·称呼·场景词·口头禅·其他，可自定义）/ `scene`（本章大纲方向含该词时优先注入）/ `avoid[]`（**通用替身词**——正文里出现即等于没用必用词）/ `aliases[]`（等价写法，审计算命中）/ `note` / `priority` / `enabled`。
- **批量登记**：`add`（`terms` 数组）与 `import`（`text` 每行一条：`词` 或 `词|类型|场景|替身1,替身2|备注`）支持一次几百条；另有 `scan` 从本书正文高频词提候选（正文高频词往往就是作者的用词偏好）、`list`（合并两层 + 子串过滤 + 分页）、`update`（含改名与单条停用）、`delete`（整层清空须显式 `all=true`）、`export`、`toggle`。
- **开写包硬清单**：开关 `lexiconFirst`（**默认开**，词表为空时零影响）打开且词表非空时，`novel_chapter_brief` 新增 `lexicon` 分区（按类型分组、逐条带「勿用」替身词），并在 `plan.checklist` 给出硬指令；场景命中（条目 `scene` 出现在本章大纲方向行）与高优先条目先占位，compact/full 分别注入 60/200 条，超出在 `degraded` 说明总量。
- **成稿用词审计** `action="audit"`（只读）：返回必用词覆盖率、未使用清单，以及**通用词顶替**的行号 + 原句片段 + 应改成的表内词；`chapter` 支持章号 / 文件名 / 标题 / `all`（全书），省略时审计最后一章。
- **系统提示词纪律**：通用工作流、写作场景、审计场景、建资料场景各自补入「必用词优先」的执行口径（worldview 管"不要写什么"，词表管"必须写什么"）。
- **侧边栏词表面板**：主面板新增「必用词表」入口——功能开关行、三层视图（合并 / 本书 / 全局）、当前书下拉、单条新增与编辑、批量粘贴导入（合并追加 / 整层覆盖）、搜索、逐条删除、本层开关、词表文件目录入口；设置页「功能开关」页同步出现 `lexiconFirst`。
- **宿主 UI 路由** `/api/dsh-novel-writer/lexicon`（GET 读 / POST save·import·toggle），与工具侧共用同一套归一与合并逻辑；数据目录占位与「打开文件夹」新增 `lexicon-dir`。
- 新增 `test/lexicon-test.mjs`（14 个用例：解析归一 / 两层合并与覆盖 / 工具九个 action / 输出契约 / 开写包注入与开关门禁 / 场景命中排序 / 截断说明 / 审计只读性）；`client-test` 与 `ui-structure-test` 同步覆盖新视图与 19 工具不变量。

### 修复（本轮自测发现）

- `readLexicon` 在空书名下调 `sanitizeSegment` 抛错（工具 `add`/`import` 的统计路径会踩到）→ 读侧容忍空书名（只读全局层），写侧仍要求显式书名。
- `list` 的作用层默认值改为 `all`（合并两层）；未给书名时退化为只读全局层而不是报错。

</details>

---

## [6.1.0] - 2026-10-04

### 问题修复

- 章节匹配：先按完整文件名匹配；省略扩展名后仍有多个候选时明确报歧义，不再读错稿件。
- MCP 路径边界：`root` 与 `src` 按真实路径与已存在的父目录校验，符号链接或目录联接无法穿出书库。
- MCP 超长输入：只累计字节数，被丢弃的请求正文不会进入 stderr。
- MCP 取消：取消通知即时处理，在途与排队中的调用都能取消。
- MCP 字节上限：4 MiB 按原始 UTF-8 字节计算，多字节字符与分块输入不再被误判。
- MCP 输出背压：按小块等待写入回调并设单帧上限，缓冲不会无限增长。
- 改稿复测：比较不受展示上限截断的完整结果，被挤出清单的问题不再被判为「已解决」。
- 改稿配对：按可确认的问题身份配对，无法确认时分别报告已解决与新增。
- 人物退场：只看角色本人的明确退场状态，避免把仍在出场的角色误判为已退场。
- 统计口径：段落切分按连续空行统一、情感词去重、长祈使句可识别、引号内的标牌与书写不计作对话。
- 短章节：语义索引按章节切块时传入上下文，无标题的短段落也能保留。
- 设定读取：区分「数据不可读」与「未登记」，并显示降级原因。
- 复测只读：复测不再写入伏笔迁移文件或分析缓存。
- 界面席位：同时监听 `main` 与 `sidebar.panellist`，两者以任意顺序声明都能自动接管。
- 界面重复启用：同一模块停用再启用后可以重新显示。
- 合法点号目录：允许书库内名为 `..drafts` 这类以点开头的目录。

### 其他变更

- 新增 `npm run build` / `build:check` / `test` / `check`，CI 覆盖 Windows 与 Linux、Node 22 与 24，并运行全部测试套件。
- GitHub → npm 改用 Trusted Publishing（OIDC）；只在推送匹配版本的 tag 时发布。
- MCP Registry 发布改为 npm 与 GitHub Release 成功后的依赖步骤，避免并行抢跑。
- 构建源纳入仓库 `tools/client-src`，不再依赖开发者本机目录；移除未使用的组件与导入。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.1.0)

<details>
<summary>技术记录（原文，保留）</summary>

本地测试版本。保持 18 个工具与现有书库格式，修正源码审查中的 24 项问题，并补齐可独立运行的构建与发布流程。

### 修复

1. **章节精确匹配**：优先完整文件名；同名不同扩展名省略扩展名时明确报歧义，避免读错稿件。
2. **MCP 路径边界**：按真实路径及已存在的父目录检查 root/src，阻止符号链接或目录联接穿出书库。
3. **MCP 超长输入日志**：只累计字节数，丢弃的请求正文不会进入 stderr。
4. **MCP 取消请求**：取消通知即时处理，支持取消在途工具和仍在排队的调用；实际中止仍取决于工具响应 AbortSignal。
5. **MCP 字节上限**：4 MiB 上限按原始 UTF-8 字节执行，正确处理多字节字符与分块输入。
6. **MCP 输出背压**：按小块等待 stdout 写入回调，设置 8 MiB 单帧上限；超时终止连接并限制排队输入，避免缓冲无限增长。
7. **改稿复测全集**：比较未受 12 条展示上限截断的检测结果，避免把被挤出清单的问题判为已解决。
8. **改稿问题配对**：按可确认的问题身份配对，不再仅凭同类问题兜底；不能确认时分别报告已解决与新增。
9. **人物退场判定**：收紧为角色本人的明确退场状态或陈述，避免把“调查父亲死亡真相”的活人禁用。
10. **段落切分**：连续一个或多个空行均作为分隔，不因空行数改变段落统计。
11. **情感词去重**：主词表与 DUTIR 兜底共享占用区间，避免嵌套词重复计分。
12. **长祈使句**：支持带较长宾语的命令与提醒，同时保留同形普通词排除规则。
13. **引用文字分类**：标牌、书写和命名语境中的引号不再直接算作角色对话。
14. **短章节语义索引**：按章节文件切块时传入章节上下文，无标题的短段落也能保留。
15. **设定读取诊断**：结构视图与改稿检查区分数据不可读和未登记，并显示降级原因。
16. **复测只读**：复测使用只读伏笔与指标缓存读取，不写旧版伏笔迁移文件或分析缓存。
17. **官方界面席位**：同时监听 main 与 sidebar.panellist，支持两者按任意顺序声明后自动接管。
18. **界面重复启用**：清理生命周期时复位挂载状态，同一模块实例停用再启用可以重新显示。
19. **独立构建**：构建源纳入 tools/client-src，路径基于 import.meta.url，摆脱外部 F 盘目录。
20. **合法点号目录**：正确识别 .. 与 ..分隔符，允许书库内名为 ..drafts 的目录。
21. **未用 UI 组件**：移除没有调用的 FieldRow、EmptyState，构建源和产物同步。
22. **未用导入**：删除 WORKFLOW_TEXT 的闲置绑定。
23. **语义诊断接线**：风格报告完整输出增加 semanticDiagnostics；使用本次结果的诊断，保留旧导出兼容。
24. **测试独立性**：UI 结构测试校验仓库自带构建源，移除对另一份发布仓库的依赖。

### 构建、文档与发布

- 包、锁文件、MCP 元数据、主页与 18 个工具页的当前版本统一为 6.1.0；历史更新记录保留原版本。
- 同步章节解析、情感/句式、短段落索引、复测、退场与 MCP 行为文档，修正旧文档关于改稿落盘失败的过期描述。
- 新增 npm run build、build:check、test、check；CI 覆盖 Windows/Linux 和 Node 22/24，并运行全部测试套件。
- GitHub→npm 改用 Trusted Publishing（OIDC），移除 NPM_TOKEN 依赖。仅推送匹配版本的 tag 时发布；手动执行只生成测试产物。
- MCP Registry 发布改为 npm 与 GitHub Release 成功后的依赖步骤，避免并行抢跑。
- 本轮仅制作本地文件；尚未推送、部署网站或发布 npm。npm 端绑定步骤见 docs/releasing.md。

</details>

---

## [6.0.0] - 2026-09-30

### 新增功能

- 面板信息架构重做：一个页面只讲一件事，主视图拆成开关 / 提示词 / 状态三个分区。
- 统一组件库：行模式、分组卡、分区标题、确认卡、计数徽标等 8 个组件，开关行全部收进分组卡片。
- 图标统一：多色 emoji 全部换成 24 枚 24px 线性图标，未命中时回退原字形。
- 阈值支持滑块与数字输入双向同步。
- 页面级前进 / 后退过渡动画，遵循系统的「减少动态效果」设置。

### 体验优化

- 按钮几何对齐设计体系（13px / 行高 20px / 9×18–20 内边距），同一行里的按钮不再高低不齐。
- 修掉开启态的底色被后写规则压制、分组卡首末行与卡片边缘的白边、功能页与模型页的行间缝隙。

### 问题修复

- 修掉分组卡片子元素缺少 key 的问题，减少重渲染时的抖动与告警。

### 其他变更

- 面板源码改为分块维护 + 构建期装配（`tools/build-client.mjs`，`--check` 校验源与产物一致），产物仍是宿主要求的单文件。
- 工具、参数、返回结构与状态文件零变化（仍 18 个工具）。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v6.0.0)

<details>
<summary>技术记录（原文，保留）</summary>

**面板 UI 全面重构：统一信息架构、统一组件、统一图标，并引入源码分块与构建期装配。**
本版解决 v5.5.0 界面遗留的三类问题：行容器与分组样式不统一（四套行容器各自为政）、图标风格混杂（多色 emoji 与文本符号混排）、CSS 历史沉积导致的级联覆盖与选择器特异性风险。重构参照小米 HyperOS（MIUⅨ）设置页的设计语言（分组卡片、统一行模式、分区小标题、克制动效），渲染实现仍基于 DSH 官方设计 token 与官方 UI 原语；MIUⅨ 为 Kotlin/Compose 组件库，其代码未被移植，仅借鉴其信息架构形态。

### 架构：源码分块 + 构建期装配（产物仍为单文件）

- 新增 `tools/build-client.mjs`：将 `_ui-work/V6-*.{js,css,txt}`（图标 / 组件 / 滑块 / 样式四个源）装配进 `lib/client.js` 的四对标记区（icons / uikit / slider / css），前置断言失败时**不写盘**；`--check` 模式校验源与产物一致（幂等，可纳入 CI）。
- `lib/client.js` 保持宿主要求的单文件产物形态；标记区之外的胶水区（图标挂载函数、卡内拍平样式等）由构建链跳过、手写维护。
- 本轮交付采用严格文件所有权协作：每一份源文件有唯一负责人，15 个交付角色并行产出；任何跨文件改动均须上报裁决，构建前全量审计。越权写盘零发生。

### 组件库（8 个统一组件，`_ui-work/V6-uikit-*.js`，自测 36/36）

- **`PreferenceRow`**——统一行模式（图标槽 + 标题/摘要 + 尾部控件 + 扩展位；`tone:"danger"` 危险淡染；开关委托 `NW_UI.Switch` 经 createElement 挂载）。
- `GroupCard`（R20 分组卡 + 卡内 `RowDivider` 0.5px 分隔线）、`SectionTitle`（kicker 药丸 + 延伸细线，收编三处内联三件套）、`DialogCard`（收编两处非净化确认框）、`CountBadge`（收编导航徽标 4 处）、`EmptyState`/`FieldRow`（定义就绪，接线见「遗留」）、`RowDivider`。
- **迁移**：主视图三分区（开关/提示词/状态）全量 → `SectionTitle + GroupCard + PreferenceRow`；`switchRow` 助手一处改动覆盖功能页 5 行 + 模型页 3 行；全部迁移步骤内置"行为标记前后全等"断言（onClick 32、toggle 18、openView 6、set 28 零漂移）。
- 测试升级：`test/ui-structure-test.mjs` 三项断言改 v6 口径（A1.3=SectionTitle 调用 ≥2、A1.4=nwIconSlot+nwPrefIcon ≥3、A1.6=成对由组件保证）。

### 图标：多色 emoji 统一为 24 枚 24px stroke 线图标

- 六批（主视图/情感/语义/工具组/导航）24 枚，统一 `viewBox=24 · fill=none · stroke=currentColor · 1.5px round`，SVG 内零颜色，构建期合并为 `NW_ICONS` 单表。
- 挂载经 `nwGlyph(el, cls, key, fallback)`：表内命中注入 SVG（`dangerouslySetInnerHTML`，串为构建期静态非用户输入），未命中回退原字形——**emoji 兜底永不消失**。
- 语义 key 设计：同一 emoji（📊）在不同语境允许双形（开关行 vs 工具组）。

### 阈值 slider 辅助输入（精确数字输入保留）

- `TolRangeRow`：每维低/高各加 `input[type=range]`（0–99）+ 值显，与既有数字输入**同一 `setDraft` 双向同步**（受控组件天然同步，零新 state）；aria-label 经 t()、disabled 随 loading、reduced-motion 门内。

### 设计映射（MIUⅨ 色彩角色、圆角、间距、排版 → DSH 设计 token）

- MIUⅨ 色彩角色/圆角/间距/排版 → `--dsw-*` 白名单逐项映射（39+ token 全命中）；**明确不采纳**：弹簧物理动画、全屏遮罩 Dialog（v5.2.0 起确认框采用面板内卡片形态，不使用全屏遮罩）、MIUⅨ 色值字面量。
- 落定值：行 padding 14/16、分组卡间距 12px、动效档 .16s/.18s/.2s、行内前置图标色取 `menu-icon`、开关滑块色默认不覆盖官方原语自带外观、卡面取 layer-2。

### 独立验证（两轮：首轮全量审计 + 修复后增量确认）

- 首轮 11/11 必跑项全绿 + 15 个攻击角度审查，抓出 **P2-1**（开启态底色被同特异性后写规则压制）与 **P2-2**（分组卡片 children 数组与摘要数组缺 React key）两个缺陷。
- 处置：补复合放行规则 `.nwPref.nwRowOn(+:hover)` + 20 处补 key；审计工具同步升级（扫描范围覆盖标记区→死规则 62→23→白名单后 **14 真死**；R12 级联对表补齐 + 复合放行豁免）。
- 增量确认：CSS 级联求胜者逐点实证 6 调用点常态/hover 底色全生效；key 全查零缺零重；等价性复测 10 组全等。**无 P0–P2 遗留，无阻断项。**

### 真机验收修复 + 页面过渡动画

- **保存/容差按钮 hover 底色丢失**：`.nwBtnPrimary:hover`（单类选择器）与 `.nwBtn:hover`（同特异性、源序在后，背景为浅灰白）发生级联覆盖——常态因复合选择器得以保留，hover 态未被覆盖。→ 补 `.nwBtn.nwBtnPrimary/.nwBtnDone/.nwBtnDanger:hover` 复合放行规则。
- **卡内首/末行与卡片边缘出现白边**（开启行顶部约 2px、危险行底部约 4px，首末行 hover 态相同）：分组卡片内容区上下内边距露出卡片底色。→ 内容区内边距清零，行与卡片边缘完全贴合。
- **功能开关页、本地模型页行间缝隙**：裸堆叠行的 hover/开启态与 10px 行间距在分组卡片之外显得割裂。→ 两页纳入 `GroupCard` + 行间 `RowDivider`（模型页引擎状态行拍平入卡，不叠加阴影）；至此**全部开关行均位于分组卡片内**。
- **页面级过渡动画**：`body` 包进以 view 为 key 的 `.nwView` 容器——视图变化即重挂载并重播动画：**前进从右侧推入 / 后退从左侧推入**（HyperOS/MIUⅨ push-pop 式，0.3s 缓动曲线）；切换方向由**模块级记忆**判定（同视图重渲染不重算，StrictMode 双渲染安全），**零 state 字段、零 hook、零控制器改动**；动画仅在 `prefers-reduced-motion: no-preference` 条件下播放。
- 门禁：行为标记前后全等（onChange 18 / onClick 32）、五套测试 exit 0、结构 22/22、ui-audit 0 违规、A-check 零违规、构建一致性校验通过、组件自测 36/36。

### 遗留（后续增量，现版零影响）

- 未迁移：creation-form 纵向字段（需 VerticalField 组件）、reports 列表、stats 卡、`EmptyState`/`FieldRow` 接线、model 引擎行（nwRow 遗留 1 处）。
- 死类清理：14 个（12 个 v5 既有 + `nwToolLabelRaw`/`nwToolRowRaw` 2 个 v6 新产生）。
- 真机项：24 枚图标实绘、slider 手感、深浅主题目视、开态行 hover 保持选中底的设计确认。

### 兼容性

- **工具、参数、返回结构、状态文件零变化（仍 18 个工具）**；`lib/index.js` 哈希与基线一致；官方席位与 `NW_UI` 适配层未动；`react.use` 恒 12、`ctx.inject(`=0、`NW_UI.X(` 直接调用=0。

</details>

---

## [5.5.0] - 2026-09-29

### 体验优化

- 颜色、发丝线、圆角、字号行高全部换成官方 token，面板从此跟随浅色与深色主题。
- 含色值与圆角的内联样式收编为语义类，深色主题下不再出现一块块白斑。
- 开关、分段控件、状态胶囊与按钮改用官方原语，取不到时逐控件回退到自绘实现。
- 强调色从成功绿改为与官网同源的蓝，绿色只保留「运行成功」的含义。
- 内容卡改用官方软阴影与 hover 抬升，设置页插件卡换成官方卡片材质。
- 主视图重排为头部加三分区（开关 / 提示词 / 状态），每行加图标位，状态改为 pill。
- 各级页面宽度统一为满宽并固定滚动条槽位，切换页面不再左右跳。

### 问题修复

- 开关不再常驻一圈蓝色焦点环，滑块恢复居中。
- 按钮文字改为继承页面字体，中文不再掉回系统字体。
- 按钮底色与描边被基础类覆盖、行内徽标轮廓消失、分组页选中态被压制，均已修好。
- 点开面板一片空白的问题修好，官方组件改为按组件渲染。

### 其他变更

- 工具数、参数、返回结构与状态字段一律不变（仍 18 个），工具侧文件零改动。
- 面板仍挂在上一版的官方席位上，挂载方式未变。
- 缺官方原语包的老宿主自动回退，外观由同一套 token 化样式承担。
- 非净化模式确认框按既定产品决策保持面板内卡片，不使用全屏遮罩。
- 视觉验收需人工确认，自动化只能验证样式规则与结构不变量。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v5.5.0)

<details>
<summary>技术记录（原文，保留）</summary>

**界面按 DSH 官方设计体系统一重做（A 档 token 对齐 + B 档官方原语 + C 档材质与信息架构）。**
用户反馈「插件面板不像 DSH、割裂感强」——本版把外观的所有权交还给官方设计系统。

### 官方依据（本轮调研找到的权威来源）

| 文档 | 作用 |
|---|---|
| 《Web UI 样式参考》`docs/web-styling.zh.md` | 权威样式规则：语义 token、0.5px 发丝线、elevation 材质、模态遮罩、菜单材质、链接样式 |
| 《DSH 统一圆角规范》`docs/ui-radius.zh.md` | 圆角尺度 R4/R8/R12/R16/R20/R28 与组件尺寸映射、设置卡片材质、正圆/胶囊须配 `corner-shape: round` |
| `@deepseek-ai/dsh-client-ui-theme` README | `--dsw-*` token 体系（语义别名、elevation、focus ring、switch thumb、滚动条、排版变量） |
| `@deepseek-ai/dsh-client-ui-primitives` README | 官方组件目录 + 「写控件前先查这张表」的强制约定 |

官方原话：「『看起来像官方』依靠公开 primitives、Token、间距和交互状态，而不是依赖私有类名。」

### A 档：CSS 全面 token 化

- **颜色字面量清零**：`#hex` **90 处** + `rgba()/rgb()` **24 处** + `var(--token, #字面量)` 兜底 **25 处** → **全部改为语义 token**（`--dsw-alias-label-* / bg-layer-* / state-*-primary / button-primary-fill / interactive-bg-hover-* / focus-ring-color`）。这是「不像 DSH」的头号原因：自带色值不跟主题走。
- **不存在的 token 改名**：`--dsw-alias-border`、`--dsw-alias-surface-1/2/3`、`--dsw-alias-text-l2`（3 处，一直静默退到 `#888`）→ 换成实际存在的 `--dsw-alias-border-l2` / `bg-layer-*` / `label-secondary`；旧阴影 `--dsw-shadow-lv*` → `--dsw-elevation-soft/panel/prominent`。
- **发丝线**：中性 `border:1px|2px solid` **20 处** → `0.5px`（官方：平面中性边框与分割线一律 0.5px；只有 dashed 与状态色保留 1px）。
- **圆角走具名尺度**：25 处 `6/8/10/12/16px` 局部数值 → `--dsw-radius-xs/sm/md/lg/panel`，按官方用途映射（紧凑控件 R8、标准控件与单行 cell R12、多行 cell 与嵌套 R16、独立卡片 R20、对话框 R28）。
- **正圆/胶囊配对** `corner-shape: round`（5 处）——主题默认给所有元素加 superellipse 平滑，不配对会把圆压变形。
- **字号配行高** 32 处（官方：字号与行高必须成对声明）。
- **elevation 表面去边框**：用了 `--dsw-elevation-*` 的表面（确认框卡片等）不再叠 `--dsw-alias-border-*`（elevation 自带 0.5px 发丝描边）。

### A 档附：JS 内联样式收编（这是最大的一处割裂源）

- **50 处含色/渐变/圆角的内联 `style`** 全部收编为语义类（新增 `nwBoxed / nwSubCard / nwChip / nwTextInput / nwTextArea / nwSelect / nwNote / nwMuted / nwSignOk / nwSignBad / nwGutter / nwDashedNote / nwDividerRow` 及 14 个专用类）。此前有 **11 处内联 `background:"#fff"` + `border:"1px solid #e2e8f0"`**，在深色主题下就是一块块白斑。
- **命令式改样式也清掉了**：`onFocus`/`onBlur` 里写死 `#6366f1` 与 `rgba(99,102,241,.14)` 的焦点环 → 改由 CSS `:focus-visible` + `--dsw-focus-ring-color`；新建书名输入框的错误态由 `el.classList.add("nwInputErr")` + 类样式承担。
- 渐变主按钮（`linear-gradient(135deg,#6366f1,#8b5cf6)`）→ 官方 `--dsw-alias-button-primary-fill`（官方主按钮是纯色 token，不用渐变）。

### B 档：控件改用官方原语（同源）

新增「官方原语适配层」：`require("@deepseek-ai/dsh-client-ui-primitives")` 置于 `try/catch`，取不到模块、缺某个组件、或官方组件渲染抛错时**逐控件回退**到既有自绘实现（同一套 token 样式），**任何情况下都不向上抛**。

- 依据：装机的 **6 个第三方插件**（`dsh-client-ui-market`、`git-graph`、`preset-center`、`remote-web-ui`、`dsh-update`、`web-all`）都在直接 require 该包，且**都没有声明 `dsh.client.external`** —— 说明它属客户端基线模块，不需要动模块表契约。
- 落地：局部 `Switch` 的实现改为委托 `NW_UI.Switch`（一处覆盖 6 个调用点；官方 Switch 36×20、关闭态滑块读 `--dsw-alias-switch-thumb`）；3 处原生小开关改为同一组件并补无障碍 `label`；2 处提示词档位/场景分段改为 `NW_UI.SegmentedControl`（官方 tablist 键盘语义：方向键走查、只有选中项在 tab 序列）；设置页插件卡的状态胶囊与按钮改为 `NW_UI.Tag`（`success`/`danger` 音调）与 `NW_UI.Button`（`outline`/`sm` = H28 R8）。
- 集成时修掉适配层的一处缺陷：它引用了未定义的 `MODULE_ID`（ReferenceError 被 try 吞掉 → 官方路径永远不可达），已补定义。

### C 档：材质与信息架构

- 设置页插件卡改用官方设置卡片材质（R20 + 0.5px 描边 + 卡片底色）。
- 面板内的行/卡片/输入框按官方档位重排（多行 cell R16、输入框 H32 R12、紧凑按钮 R8），间距与分组沿用原有信息架构，不改变功能布局。

### 集成期发现并修复的缺陷（真机暴露 → 测试补网）

1. **面板白屏（真机 P0，本版内修复）**：适配层组件最初是**当普通函数直接调用**的（`NW_UI.SegmentedControl({…})`）。官方组件内部有 hook，直接调用会把它的 hook 混进 `PanelView` 的 hook 链；视图/条件分支一变，hook 数量就变，React 报 `Rendered more hooks than during the previous render` 并**卸载整棵树**——真机表现就是「点开面板一片空白」。改为全部用 `createElement` 成子组件。
   - **测试为什么没拦住**：客户端测试的假模块表里**没有官方 primitives 这一项**，所以只覆盖了回退路径。现已补上：`NW_TEST_PRIMITIVES=1` 会注入一个**自身使用 hook** 的官方原语桩，覆盖官方路径；并且测试桩现在**像 React 一样校验 hook 数量跨渲染稳定**，一旦有人再把组件当函数调用，测试当场失败（已用「故意改回直接调用」验证过它确实会失败）。
2. **适配层 `MODULE_ID` 未定义**：`require(MODULE_ID)` 里的常量从未定义 → ReferenceError 被 `try` 吞掉 → 官方路径永远不可达（等于 B 档白做）。已改为完整字面量 require（C 的 R10 文本级检查也据此通过）。
3. **`var NW_UI = …` 重复两行**：工厂被执行两次、生成两套包装。已去重（现在定义/实例化各 1 次）。
4. **CSS 改造脚本一度破坏括号边界**：机械正则变换让规则少闭合 32 个 `{`。已改为「先按规则切分、再逐声明变换」的**括号安全**实现，并在两套检查里都加了括号配平断言。

### 交叉审查（独立子代理）发现并修复的缺陷

- **P0 级联覆盖**：`.nwBtnPrimary` / `.nwBtnGhost` / `.nwBtnDone` / `.nwToolRowRaw` 定义在基础类**之前**且同为单类选择器，被后者的 `border` 简写整片覆盖。这些 bug 以前被内联样式掩盖着，**内联样式一收编就暴露了**（「新建/保存」主按钮丢品牌填充、「非净化模式」行丢红描边）。→ 全部改复合选择器。
- **开关常驻焦点环**：映射时把原来的光晕色当成了焦点环 → 所有开启态开关常驻一圈蓝环；同时 `border:2px→0.5px` 让滑块偏心。→ 去掉光晕、`border:0` + `box-sizing:border-box`、滑块改用 `--dsw-alias-switch-thumb` 并按新几何居中。
- **九个按钮类缺 `font-family:inherit`**：`<button>` 不继承页面字体 → 中文掉系统字体，**这正是「割裂感」的直接来源之一**。→ 21 条规则补齐。
- 其余：对话框 elevation 档位（soft→prominent）、阈值卡改用官方卡片材质、`.nwMuted` 字号档位、`.nwNoteDim` 修饰类失效、错误态取色成对、死规则清理。

### 视觉重构：官网式整体重构（方案 B · 用户复审 5.5.0 后选定）

v5.5.0 对齐官方体系后，用户复审截图仍认为「圆角和颜色不好看」，要求**更现代 / 直接做成官网（siweina.github.io/dsh-novel-writer）那种 UI**。给出 A（现代化微调）/ B（官网式整体重构）两案与三版并排预览页，用户选定 **B**：

- **主色换轨**：开启 / 选中 / 强调位全面从「成功绿」换成蓝色强调，最终落点 `--dsw-alias-state-business-primary`（= `--dsw-static-deepseek-500`，与官网蓝同源）——徽标「已开启」、行高亮、工具行高亮、分组勾选、导航卡 hover、分区 kicker、图标底、主按钮；**绿色只保留"运行成功"瞬时语义**（启用横幅、成功提示、阈值 + 记号）。
  - ⚠️ **取证过程（初版曾踩坑）**：本版初稿误把 `--dsw-alias-brand-primary` 当作"官网蓝"。真机上该 token 渲染为**近黑/灰**（灰药丸、灰图标底、黑按钮）。后从宿主 `app.asar` 取出 token 定义确认：`--dsw-alias-brand-primary: var(--dsw-static-neutral-bluish-1000)`——**DeepSeek 品牌色本身就是近黑**，真正的蓝是 `state-business-primary`。全部 29 处强调色据此改轨。这条经验同样适用于后续 DSH 插件：**"品牌色"不等于"强调蓝"**。
- **卡片上阴影**：内容卡（`.nwRow` / `.nwNavEntry` / `.nwToolRow` / `.nwToolGroup`）由 1px 描边改为 `--dsw-elevation-soft` 软阴影 + hover 抬升（`translateY(-1px)` → `--dsw-elevation-panel`）——即官网三层负扩散阴影的 token 化表达；组内行保持平坦避免嵌套阴影。
- **版式重排（信息架构）**：主视图拆成三分区——`.nwHero`（品牌光晕头部，包住启用横幅 + `.nwHeroDesc` 副行）→ kicker「开关 / 提示词 / 状态」（品牌 tint 药丸标题 + 同排延伸细线，`panel.secSwitch/secPrompt/secStatus` 中英双表词条）→ 分区内容；行首插入 34px 品牌 tint 图标位（源码级 9 处、渲染面覆盖全部开关行：主视图 5 行 + 危险行 + `switchRow` 助手（功能页 5 + 模型页 3）+ 工具行 + 4 张导航卡），字形统一 emoji 家族；数据目录与引擎状态改为 2 枚状态 pill（`.nwPillRow` 可换行）。
- **微交互**：面板级 `--nw-ease: cubic-bezier(.16,1,.3,1)`（组件局部变量，官网同曲线），卡片/按钮统一过渡，`prefers-reduced-motion: reduce` 总门关闭；分段控件回退路径加灰托盘 + 品牌蓝选中项。
- **零行为改动**：结构片段由生成脚本按行号从源文件真实切片，行级多重集审计证明消失的行仅为"转 pill 的 4 行 + 2 行随移位改写的注释"，行为标记计数（onClick/onChange/disabled/`react.use*`）前后全等。
- **新增结构守门** `test/ui-structure-test.mjs`（22 项源码级断言：结构存在性 / 命脉类 / 34 个新类 / hook==12 / 8 项不变量 / 结构禁区）——它也是这批新类换皮后的唯一守门（A-check 与 ui-audit 都不覆盖 §4.1 类）。
- **协作方式**：三个子代理严格文件所有权并行（E=CSS / F=结构片段 / G=结构测试），总负责人独占 `lib/client.js` 集成（唯一命中断言 + 六不变量，任一失败不写盘）；CSS 因任务体量连续两次耗尽子代理上下文，最终由总负责人用「基线导出 + 18 条定点替换 + 计数断言」的 transform 方式完成。

### 视觉重构后续迭代（真机反馈 5 轮 + 独立审查 2 轮，版本号不变）

方案 B 落地后经**用户 5 轮真机反馈 + 独立验证子代理 2 轮交叉审查**收敛，全部修复并入 5.5.0：

1. **主色改轨 + hero 裁字**：主色改 `state-business-primary`（取证见上节）；hero 顶部文字被 `overflow:hidden` 裁切 → 光晕由 `::before` 伪元素改为 **`background-image`**（圆角天然裁剪，结构上不可能裁到文字）；三分区原为 0 间距 → `.nwSection{margin-top:16px}`；二级页标题改 kicker 药丸并补 hint/行距/图标位；非净化行 `state-error-secondary` 实底 → **`error-primary` 5% 淡染**；主按钮换蓝 + hover 亮度。
2. **`color-mix(…, transparent)` 陷阱**：Chromium 会把透明端按黑色参与混合 → 出现**灰药丸 / 灰图标底 / hero 大灰斑**。10 处全部改为混入**卡面 token**（`bg-layer-1`/`bg-layer-2`），深浅主题都可预期。间距再放大并统一（section gap 12、行 padding 加大、同级行距 10、模型页混排行三组规则）；`.nwBackBtn / .nwRefresh / .nwClose` 合并为**一套 ghost 按钮家族**（同高 30、同圆角、合一 hover）。
3. **审查 P1~P11**：kicker 与细线包进 `.nwKickerRow` **同排**；状态 pill 行类化 + `flex-wrap`（窄栏不挤压）；选中态 6%→**10%**；`prefers-reduced-motion` 补按钮位移与 `filter:none`；主按钮 transition 补 `filter`、hover 阴影升档；🔞 危险行与工具行补图标位；`◉`→`🎚` 统一 emoji 家族；删除不可点击 pill 的 hover 暗示；新增 `panel.heroDesc` 专属副标题词条（中英双表）；hero 改**官方设置卡材质**（0.5px 描边 + 卡面底 + 去 elevation，解决深色主题下与卡片区分不足）。
4. **审查 N1/N2**：`.nwBadgeOn` 与 `.nwRowOn` 混合比撞成同值致**行内徽标轮廓消失** → badge 10%→**18%**；`.nwToolGroupBody .nwToolRow{background:transparent}` 特异性压死**分组页选中态** → 追加放行规则（阴影/位移仍压制）。
5. **宽度不统一（根因）**：三级页面明显比一级窄（同窗口实测 **740px vs 631px**）→ 面板在宿主主栏 flex 容器里是 **shrink-to-fit 收缩项**，宽度按本页最长内容收缩、上限 `max-width`（一级被长文案顶满、三级缩到内容宽）→ 给 `.nwPanel / .nwPanelMain` 补 **`width:100%`**，所有级别页面恒等宽；另加 `scrollbar-gutter:stable`（滚动条槽恒定占位，消除有无滚动条造成的 15px 差）。
6. **细节**：Back 与分区药丸挤在同一行 → Back 改 `display:flex + width:fit-content` **独占一行**；原创模式列表页「编辑 / 删除」原为**裸 `<button>`**（系统灰按钮）→ 统一 `nwChip`（全库裸按钮扫描清零）。

**迭代期验证（每轮全量复跑）**：五套测试 exit 0；`tools/ui-audit.mjs` **0 违规**（附合规/违规样本自测）；`test/ui-structure-test.mjs` **22/22**；A-check **R0..R10 零违规**；颜色字面量全谱 0；`color-mix` 含 `transparent` 0；`react.use` 恒 **12**；`ctx.inject(` = 0；`NW_UI.X(` 直接调用 = 0；行为标记 10 组 **delta 全 0**；i18n 140 词条 0 缺失。独立验证子代理两轮报告均**自行取证 SHA256**（主仓库 / 发布克隆 / 桌面安装目录三处一致）。

### 审计工具（本版新增，随仓库留档）

`C-audit.mjs`：11 条规则的 CLI 审计器（颜色字面量 / 内联样式 / 发丝线 / 圆角尺度 / elevation 与边框互斥 / 字号行高配对 / 主题选择器与滚动条 / token 白名单 / 类名双向契约 / 启动安全），附**合规与违规两个样本**自测。最终对本插件跑出 **PASS · 0 违规**（改造前 232 处）。

### 有意偏离官方规范的一处（保留用户既定选择）

官方规范要求「模态弹窗保留黑色半透明遮罩」，但本插件「非净化模式」确认框**刻意保持面板内卡片形态、不使用全屏遮罩**——用户在 5.2.0 期间明确否决过全屏遮罩（见 5.2.0 第九节）。此项偏离是经过确认的产品决策，非遗漏。

### 兼容性

- **工具数量、参数与返回结构一律不变**（仍 18 个）；`lib/index.js` 等工具侧文件**零改动**；状态文件字段未变。
- 面板的挂载方式仍是 5.2.0 的官方席位（`sidebar.panellist` 一行 + `main` 主栏页面），未变。
- 老宿主（无官方 primitives 包）自动走适配层回退，外观由同一套 token 化 CSS 承担。

### 测试与验证

- 五套测试全绿：`client-test`（含官方席位与适配层回退路径）、`unit-test` 20/20、`pattern-test`、`e2e-test`、`mcp-test` 67/67。
- 规则审计：`C-audit.mjs` → **PASS（0 违规）**；`C-fixture-bad.js` 能逐条命中（证明工具不是摆设）。
- 结构守门：`test/ui-structure-test.mjs` → **22/22 PASS**（方案 B 新类与不变量的唯一守门）。
- 独立审查：两轮交叉审查（含自取证哈希、行为标记 delta、启动安全三不变量），问题清单全部闭环。
- 真机视觉验收需人工确认（本版无法自动截图验证）。

</details>

---

## [5.2.0] - 2026-09-29

### 体验优化

- 侧边栏入口并入「插件 / 任务看板」那一排，面板成为主栏页面，行盒、选中态与无障碍名称交给宿主。
- 面板样式改由宿主主题承担，深色模式、圆角与描边不再和官方界面违和。
- 面板原有视图全部保留：总开关、工具分组、提示词档位与场景、风格基线、原创模式、报告历史。
- 宿主改版不再让入口失效：席位由宿主声明后才回调，未声明时安静退回旧路径。

### 问题修复

- 「打开文件夹」成功打开目录后不再误报「explorer 启动失败」。
- 非净化模式确认框不再用全屏遮罩，改为面板内卡片，点开时背景不再变暗或模糊。

### 其他变更

- 工具数、参数、返回结构与状态字段一律不变（仍 18 个），工具侧文件未改动。
- 未声明这两个席位的老宿主继续走旧的注入路径，不影响启动。
- 面板关闭改由宿主布局服务返回会话，取不到该服务时隐藏关闭按钮。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v5.2.0)

<details>
<summary>技术记录（原文，保留）</summary>

**侧边栏改走官方席位：入口进「插件 / 任务看板」那一排，面板成为主栏页面。**

用户反馈：装到 DSH 0.2.0 桌面端后，插件的侧边栏面板「跟官方侧边栏格格不入」。

**原因**：v5.1.1 及以前是 **DOM 注入**——`document.querySelector('[class*="sidebarCol"]')` 找宿主侧栏列，自己 `createElement` + `createRoot` 塞一个入口按钮，把面板容器挂进 `[class*="centerCol"]`，再用自写 CSS + `--dsw-*` 变量模拟宿主样式。宿主一改版就失效（v4.3.0 已因 CSS-module class 名变更改过一次选择器），深色主题、圆角、描边、间距也跟官方对不上。

**修法**（改用 DSH 0.2.0 的官方席位，与「插件」「任务看板」同一套）：

| 席位 | 作用 |
|---|---|
| `sidebar.panellist`（root 作用域 list） | 侧栏主导航区的一行：`{ id: "dsh-novel-writer", order: 25, label: () => t("panel.title") }` + 图标组件（owner props `{ size, active }`） |
| `main`（root 作用域 keyed） | **同一个 id** 寻址的主栏页面；行盒子、选中态、折叠提示、无障碍名称全部由宿主 `layout` 服务负责 |

- 面板成为**主栏全局面板**（与「插件」「任务看板」同级），新增 `.nwPanelMain`（760px 居中、自滚动）；原有 `PanelView` 的全部视图（总开关 / 工具分组 / 功能开关 / 提示词档位与场景 / 精简工作流 / 风格基线 / 原创模式 / 报告历史）原样复用。
- 关闭按钮改为调用 `ctx.layout.selectPanel(null)` 返回会话（服务用 `ctx.get("layout")` 取）；取不到就隐藏按钮。
- 两个席位都用 **`ctx.slots.inject`** 注册：它只在席位被声明后回调，未声明的宿主上什么都不发生（旧路径照常保留）。

**两轮真机事故（本版最贵的教训）**：

1. **不生效**：先是挂到右栏 tab（`ctx.sidebarRightTabs` + `sidebar.right.pane.tab`）——服务可能比我们晚就绪，未在 `inject` 声明的服务也未必读得到，于是静默退回旧路径，用户看到的是「什么都没变」。
2. **启不来**（严重回归，已彻底删除）：随后改用回调形式的 `ctx.inject(["sidebarRight","sidebarRightTabs"], …)` 等 cordis 服务——客户端宿主把「等待未满足依赖的 entry」判为 `did not activate`，**整个 web boot 失败、桌面端无法启动**（crash log：`web boot: 1 entry did not activate / dsh-novel-writer: failed`）。
   - 关键区分：**`ctx.slots.inject`（槽位等待，安全）≠ `ctx.inject`（cordis 服务等待，危险）**。官方 `ui-sidebar-documentpreview` 敢在自己的 `inject` 数组里声明那些服务，是因为它与右栏包同属一个 bundle。
   - 取服务一律 `ctx.get(name)` + 判空（第三方插件惯用写法，见 `@linxin666/dsh-client-ui-market`）。
   - 本版所有注册路径都在 `try/catch` 内，**最坏情况只是保留 v5.1.1 的旧路径，不可能再拖垮宿主启动**。

**另一处真机误报修正（同版）**：面板里点「打开文件夹」明明已经打开目录，却提示「explorer 启动失败，未能定位目录」。原因是 `openInExplorer()` 用 `resolve(!err)` 判成败，而 **Windows 的 `explorer.exe` 即使成功打开目录也常返回退出码 1**（它的退出码本来就不表达成败）。现在只认"进程根本没起来"——那种错误的 `code` 是**字符串** errno（`ENOENT` / `EACCES` …），带**数字**退出码（0/1/2…）一律视为已交给系统外壳；判据抽成纯函数 `explorerSpawnFailed(err)` 并加了 e2e 断言。macOS 的 `open` / Linux 的 `xdg-open` 退出码可信，逻辑不变；失败文案也改为如实描述：「未能调用系统文件管理器（explorer / open / xdg-open 都没能启动）；可手动打开：<路径>」。

**同一版第三处：非净化模式确认框不再用全屏遮罩**。用户反馈「点开确认框之后背景突然变了」。根因是我们自己的遮罩：旧版写死 `rgba(0,0,0,.5)`，中途改成宿主 `--dsw-alias-bg-mask-1` + `--dsw-mask-blur`——**两者都是整屏遮罩**，只会把侧栏、会话、面板一起糊成一片均匀的灰（加上背景模糊后更像"背景被整个换掉"）。但这两个确认框（先确认开启 / 再输入承诺文字）本来就是 `PanelView` 正文的一部分：出现时已经替换掉正常正文，**根本不需要遮罩**。现在 `.nwModal` 改成面板内的居中卡片（`max-width:460px`，取消 `position:fixed` 与全部遮罩/模糊），只有卡片自身轻微上浮入场（`prefers-reduced-motion` 下不启用，`@keyframes nwModalBoxIn`）；卡片用 `--dsw-alias-bg-layer-2` / `--dsw-alias-border-l2` / `--dsw-shadow-lv3`，按钮 34px 高、危险态走 `--dsw-alias-state-error-primary`。**背景从此完全不变。**

**兼容性**：工具数量、参数与返回结构一律不变（仍 18 个）；宿主侧 `lib/index.js` 未改动；状态文件字段未变。老宿主（未声明这两个席位）继续走旧路径。

**回归测试**：`test/client-test.mjs` 的假宿主补上「槽位声明表」（`specDynamic`）并覆盖四条路径——席位在场（两个席位同 id、图标组件 `{size,active}`、主栏页面渲染、关闭走 `layout.selectPanel(null)`、旧 DOM 入口被撤）、席位缺席且**无 `ctx.inject`**（必须正常 apply 并走旧路径）、席位晚声明（`tryOfficialPanel` 接管并撤旧 UI）、`ctx.get` 取 `layout`。

</details>

---

## [5.1.1] - 2026-09-18

### 问题修复

- 「提示词场景」那五个按钮不再置灰，任何时候都能点。
- 档位不是「完整」时补一句说明：场景已保存，把档位切到「完整」即生效。
- 可以先选场景再切档位，不必反推顺序。

### 其他变更

- 注入规则未变：场景值仍只在「完整」档真正注入，选择逻辑一行没动。
- 升级后重启 DSH 并刷新页面才能看到修复，面板随网页一起加载。
- 工具数、设置字段与返回结构不变，老状态文件无需迁移。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v5.1.1)

<details>
<summary>技术记录（原文，保留）</summary>

**UI 修复：提示词「场景」按钮点不动。**

用户反馈：侧边栏「写作助手功能」面板里，「提示词场景」那一行点不了其他选项。

**原因**：`lib/client.js` 把五个场景按钮的 `disabled` 绑在 `systemPromptMode !== "full"` 上——而默认档位是 `off` / `brief`，于是场景行整行置灰、五个按钮全不可点，**且没有任何文案说明"要先把档位切到完整"**——等于把一个功能锁在一个看不见的前提后面。

**修法**：
- 场景按钮**始终可点**（只保留 `state.loading` 这一个禁用条件），与档位行保持一致；
- 档位非 `full` 时，在场景行说明里追加一句（中英双语）：「当前档位不是「完整」，场景已保存但暂不注入——把上面的档位切到「完整」即生效。」——用户仍可先选场景，切档后自动生效；
- 语义不变：场景值仍只在 `full` 档真正注入。

**回归测试**：`test/client-test.mjs` 的 vnode 桩新增**按钮收集**（此前只统计节点数与类名，按钮从未被断言——所以这个一眼可见的问题测试完全看不见），并新增一段断言：档位=`off` 且 `loading=false` 时，档位 3 个 + 场景 5 个分段按钮**全部可点**、点击「写新章」真的回调 `toggle({ promptScene: "writing" })`、当前场景高亮正确。**该断言在修复前必然失败**（实测已复现）。

</details>

---

## [5.1.0] - 2026-09-18

### 新增功能

- 侧边栏新增「精简工作流」开关：打开后系统提示词只留「工具按需调用」一条，随时可切换。
- 精简工作流下风格画像与句式分析默认给精简输出，显式要完整报告时仍返回全文。

### 体验优化

- 写一章的固定调用从 6 次降到 2 次起，自检与收尾改为按需。
- 改稿清单上限从 40 条收到 12 条、同一维度只报最严重的一段：故意写坏的一章从 13 条降到 6 条。
- 判据改为可判断的说法：单一维度轻微出带属正常波动，抒情、心理、留白段落读着不别扭就保留。
- 改稿提示新增处理建议：分批改、一轮 3~5 条、不必逐条标记、改完最多复测一次。

### 问题修复

- 风格自检不再自相矛盾：六维汇总行与紧随的建议段说法一致，不再一边说需修正一边说可以忽略。
- 内置写作规范里「强制」的措辞一并改为按需，模型不会再把可选动作当成必做。

### 其他变更

- 工具数量仍 18 个，参数与返回结构不变；清单条数上限是内部常量，从未作为工具参数暴露。
- 老状态文件无需迁移：缺 `leanWorkflow` 时按关闭处理，其余设置键全部沿用。
- 默认行为就是「按需」，这与上一版不同；想要旧行为可在提示词里自行要求逐条复测。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v5.1.0)

<details>
<summary>技术记录（原文，保留）</summary>

**成本与僵化修复：把 v5.0.0 里被写成"每次必做"的可选动作，改回按需。**

用户反馈：插件反复调用工具、步骤明显变多；**改稿比单写还贵**（约 0.2~0.3 元/万字 → 0.7 元）；写出来的文章**整体僵化**。排查结论：**不是崩溃、也不是死循环**，而是三处设计把"可选"写成了"必做"——场景提示词里的强制步骤链、改稿台的逐条处理循环、以及默认过长的改稿清单；叠加上"照骨架造句"与"任一维度出带必改"两处口径，就同时造成了贵与僵。

**兼容性**：工具数量与返回结构不变（仍 18 个；`items[]` 仍 9 字段）；新增状态字段 `leanWorkflow`（默认 `false`，老状态文件行为不变）；`DEFAULT_MAX_ITEMS` / `MAX_PARAGRAPH_ITEMS_PER_METRIC` 是内部常量，`novel_fix_plan` 从未向调用方暴露 `maxItems`。

### 一、成本：三处「必做」改「按需」（P0）

| 位置 | v5.0.0 旧文案 | v5.1.0 新文案 |
|---|---|---|
| 场景 `writing` ⑤⑥ | 「用 novel_new_chapter 建章节文件，然后**【强制】调用 novel_style_check**」「**收尾三件**：novel_plot add / novel_outline hook / novel_summary」 | 「写完**建议**跑一次自检，只有相似度明显偏低或某维偏离超过 2 倍容差时才修正」「收尾**按需**，不必每章全套」 |
| 场景 `revising` ②④⑤ | 「按 severity **逐条处理**」「**每改完一批就登记并复测**：mark → verify…只继续处理 pending 与 new」「全部处理完再跑一次 style_check」 | 「**分批改**：同一段落/同一类型合并成一次修改，一轮只处理最严重的 3~5 条」「**不要逐条 mark，也不要反复 verify**：一轮改完只跑一次 verify」 |
| 通用档（4.x 沿用） | 「动笔前**必须**调用 novel_style_report」「**每写完一章必须**调用 novel_style_check…任一维度出带时逐句修正」 | 「基线由开写包/建章直接附带，**不必专门去调工具**」「**建议**跑一次自检；只有偏离明显时才修正」 |
| `novel_new_chapter` 渲染 | 【风格基线强制流程】①…②必须调用 style_check… | 【基线怎么用】① 锚段读一遍校准语感（不要照 skeletons 造句）② **建议**自检、偏离明显才改 |
| 开写包 `plan.checklist` | 「跑 novel_style_check 自检」「写完回填钩子」 | 「**建议**自检；单一维度轻微出带属正常波动」「收尾按需」 |
| 改稿台清单渲染 | 无处理建议 | 新增「**分批改**，一轮 3~5 条；不必逐条 mark，改完最多 verify 一次」 |

### 二、清单规模（P1）

- `MAX_PARAGRAPH_ITEMS_PER_METRIC` **3 → 1**：同一维度只报最严重的 1 段（其余由 summary 计数体现）
- `DEFAULT_MAX_ITEMS` **40 → 12**：清单是"先改最要紧的"，不是"一次改完"
- 指标类 hint 追加软化说明（仅 `abstractDensity` / `gapIndex` / `hedgeDensity` 三类）：「仅当这里读起来确实别扭才改；抒情、心理、留白段落属正常写法，可标记 skip 保留。」hint 前缀格式未动，便于对照与测试
- 实测（同一故意写坏的章）：**旧默认 13 条 → 新默认 6 条**；正常章仍 **0 条**（无误报）

### 三、僵化：去掉"为对齐数字改文"的驱动力（P0）

1. **「照骨架造句」改口**：原先在 4 处重复的「按 anchors/skeletons 的味道与形状写」收敛为——**anchors 只用来校准语感，不要照 skeletons 造句、不要套句式模板**（骨架仅在写不出该类型句子时参考）
2. **取消「任一维度出带必改」**：改为「只有偏离达到 2 倍容差以上、或那一处读起来确实别扭时才改」。理由写进文案：**1.5σ 带宽下六维里至少一维出带是常见现象**，正常波动不该被当成缺陷反复打磨
3. **指标类待办要判断再动手**：抒情 / 心理 / 留白 / 节奏变化本来就是正常写法，读起来不别扭就保留（可用 `mark` 标 `skip` 记一笔）
4. `novel_style_check` 的 `advice` 与 `novel_chapter_brief` 的清单同步改写：`diffs` 与六维两段都不再要求"逐句修正"，先问"这是不是有意为之"
5. **同一份输出里的自相矛盾修掉**（装机实测时发现）：六维汇总行由「N 个维度超出容差带，**需修正**」改为「N 个维度超出容差带**（先判断是否为有意为之，偏离明显或读起来别扭才改）**」（`lib/style-metrics.js` 的 `judge.summary`）；渲染层删掉句尾的「——请对照基线修正后再续写」——它与紧随其后的建议段直接冲突，而模型会听更早、更硬的那半句

### 四、精简工作流开关（P2，新增）

侧边栏「写作助手功能」面板新增 **精简工作流**（英文 `Lean workflow`），状态字段 `leanWorkflow`（默认 `false`）：

- 打开后系统提示词注入 **`LEAN_TEXT`（380 字符）**，**优先于档位与场景**：只保留"工具按需调用"一条原则，去掉自检/复测/登记的全部催促
- `novel_style_report` 与 `novel_sentence_analysis` 在调用方**未显式指定 `brief`** 时默认走精简输出（前者实测省 2k+ 字符/次）
- 与「提示词场景」不同：**任何时候都能切换**，不受 `full` 档限制；非法值静默忽略，缺省回退 `false`
- **模型侧同样可用**：`novel_sentence_config` 的输入/输出 schema 与渲染文本都带上 `leanWorkflow`（模型能查、能设，不必只靠侧边栏 GUI）；实测精简工作流下 `novel_style_report` 未传 `brief` 也返回简报（**181 字符 vs 完整 1725 字符**），显式 `brief=false` 时仍返回完整报告

### 五、验证

- 五套自带测试全部通过：**unit 20 项 / pattern / client / e2e（ALL PASSED）/ MCP 协议 67 项**
- e2e 同步更新：`new_chapter` 渲染断言由「强制流程」改为「基线怎么用」；改稿台的"正常章 0 项""指标类分支仍覆盖段落归因""落盘条数与返回值一致"等断言在新默认值下均保持成立（Agent A 复核确认无需改动其余断言）
- 成本复测（同一夹具、同一流程，见下表）

### 六、成本对照（一章 1 万字的模型开销模型）

| 环节 | v5.0.0 | v5.1.0 |
|---|---|---|
| 写一章固定调用 | **6 次**（brief + new_chapter + style_check + plot add + hook + summary） | **2 次起**（brief + new_chapter）；自检与收尾按需 |
| 改一章清单规模 | 16 条 / **5073 字符**（511 字小章实测） | 6 条 / **约 1.9k 字符**（同一坏章） |
| 改一章调用数 | 清单条数 × 2 + verify + style_check ≈ **30+ 次** | 分批 2~4 次编辑 + 1 次 verify（用户要求时） |
| 每请求固定开销 | 工具目录 13,263 字符 + 通用档 3,047 字符 | 同左（工具数未变）；精简工作流下提示词 **380 字符** |

</details>

---

## [5.0.0] - 2026-09-17

### 新增功能

- 新增 `novel_chapter_brief` 开写包：一次调用取齐上一章结尾、大纲方向、人物卡、未回收伏笔、世界观与基线。
- 新增 `novel_fix_plan` 改稿台：把风格诊断按优先级排成待办，每条带行号、原句、目标值与改写方向，可复测、可标记。
- 新增 `novel_plot action="graph"` 结构视图：跨章给出伏笔埋设跨度、人物连续缺席、剧情线空档与大纲重合率。
- 系统提示词新增「场景」维度（通用 / 写新章 / 改稿 / 审计 / 建资料），与档位互不影响。

### 体验优化

- 动笔前的材料准备从 6~8 次工具往返降到 1 次，且不会因为漏读某样材料而跑偏。
- 场景提示词只讲当前这件事，篇幅从约 3000 字降到 400~700 字。
- 改稿待办在位置行下方直接给出 id，`mark` 不必先打开清单文件去查。
- 用标题建章时标题一并写进文件名，章节列表不再出现空标题。

### 问题修复

- 被取消的调用不再返回「成功但内容为空」，避免被误读成这一章没有问题。
- 开写包的锚段与句式骨架不再包含正在改的那一章自身。
- `novel_fix_plan` 的 `mark` 传入非法值时，提示能区分「没传」与「值不对」。

### 其他变更

- 工具数 16 → 18；参数契约与书库格式其余部分不变。
- 老状态文件无需迁移：缺 `promptScene` 按 `general` 处理，通用工作流照旧并补入三个新工具的入口。
- 已知边界：改稿台只给改写方向、不生成正文；开写包除复用既有缓存外不写任何文件。
- 开写包只有「作品目录不存在」会报错，其余材料缺失一律降级并说明原因。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v5.0.0)

<details>
<summary>技术记录（原文，保留）</summary>

**从「体检仪」到「写作台」——把测量能力往前挪到动笔之前。** 本版新增 **2 个工具（16 → 18）**、给 `novel_plot` 加上 `action:"graph"` 结构视图、新增与「档位」正交的「场景」提示词维度，并把测试里的工具数断言改为从单一事实源派生。既有工具的行为与返回结构不变；`general` 场景下的提示词与 4.x **逐字相同**。

### 一、新能力（3 项）

1. **`novel_chapter_brief` 开写包**（新增工具）
   **动机**：动笔前要用的材料（上一章结尾、本章方向、人物卡、待回收伏笔、用语规范、风格基线、锚段、禁用清单）此前分散在 **6~8 次工具调用**里，靠系统提示词叮嘱模型逐个去取——**漏读是文风漂移与设定矛盾的头号来源**。
   **做法**：把它压成**一次调用**装配齐，从结构上消灭漏读。返回 `anchor`（上一章结尾原文＝承接口）/ `previousHook` / `outlineDirection` / `characters` / `openPlots`（带 `distance`＝埋了多久没回收）/ `worldview` / `baseline` / `anchors` / `skeletons` / `lastVerdict` / `avoid`（本章禁用清单）/ `plan.checklist` / `degraded`（取不到的材料及原因）。**只读不写盘。**
   **边界**：优雅降级——没有大纲 / 没有伏笔 / 没有设定表 / 全书只有 1 章，一律返回空值并在 `degraded` 里说明原因，**绝不抛错**（唯一例外是书名目录不存在）。

2. **`novel_fix_plan` 改稿台**（新增工具）
   **动机**：`novel_style_check` 给的是「数据」（偏差清单 + 锚段 + verdict），模型拿到后还得自己组织成行动，容易挑着容易改的改、把结构性偏差留在原地。
   **做法**：把风格诊断从「数据」变成「**按优先级排好的待办**」——每条含原句位置（行号区间 + 原文）、当前值与目标值、可参照的原著锚段、改写方向。三个 action：`plan` 生成清单 / `verify` 对当前正文复测（`resolved` / `pending` / `new` 三态）/ `mark` 标记单项（`itemId` + `state: done|skip`）。排序规则：**严重度降序 → 难度升序 → 行号升序**。落盘 `<root>/.novel-writer/audits/fix-plan-<书>-<章号>.json`（原子写 + 文件事务，重跑保留人工标记）。
   **边界：只给方向、不生成正文**——生成是宿主模型的事，这是插件「零 token / 正文不出本机」的立身之本。覆盖 **8 类问题**：句式偏离 / 抽象度过高 / 留白异常 / 情感过直 / 禁用词 / 语用不符 / 衔接缺失 / 伏笔未回收（阈值 20 章）。行号归因是**段落级**：宁可粗（整段）也不给错的行号，定位不到时给全章层面并说明。**正常文本不产出任何条目**（防误报是硬要求）。

3. **`novel_plot { action: "graph" }` 结构视图**（不新增工具）
   **动机**：伏笔 / 人物 / 时间线此前是**离散静态表**，没有任何跨章计算；而长篇崩掉通常不是某章文笔差，而是**线断了、人丢了、伏笔忘了**。
   **做法**：输出 `plotLifecycle`（埋设章 + `distance`）、`characterMatrix`（人物 × 章节出场矩阵 + 连续缺席 ≥ 5 章，只算首次出场之后，别名也算出场）、`threadActivity`（按关联人物 / 地点聚类成「线」，算跨度与最大空档）、`timelineOrder`（登记顺序 vs 章号顺序）、`planVsActual`（大纲方向行 vs 正文关键词重合率）。**只读。**

### 二、工效改进与文档（3 项）

4. **场景化提示词**：新增与「档位」**正交**的「场景」维度——档位决定**注入多少**（`off` / `brief` / `full`，不变），场景决定**注入什么**（`general` 通用 / `writing` 写新章 / `revising` 改稿 / `auditing` 审计 / `setup` 建资料）。原先只有一段通用提示词（通用档实测 3047 字），模型每轮都要自己从里面挑出当前任务相关的那几条，既占上下文又容易挑错；场景档只讲当前那件事，实测 430–687 字。
   **向后兼容**：`general` 即 4.x 那段通用工作流，老状态文件（没有 `promptScene` 键）自动落到 `general`，**既有工作流不变**——本版只在其中补入三条新工具的入口指引（第 3 节【开写包】3 行、第 7 节【改稿台】2 行 +【结构视图】2 行，共 +7 行），其余各行与 4.x 逐字相同。可用 `novel_sentence_config` 读写，侧边栏面板也有对应的开关行。

5. **测试断言去硬编码**：`e2e` 与 `mcp` 测试里的工具数从「硬编码 16」改为从 `lib/core.js` 的 `ALL_TOOLS` **单一事实源**派生。旧写法每加一个工具都要改测试，而且**只能发现"少注册"、发现不了"多注册"**；现在双向比对，以后加工具只改 `ALL_TOOLS` 一处。

6. **README 重写定位与上手路径**（中英双语同步）：此前首屏还停在「本地章节体检」，新能力被压在功能列表第 13 条。现在改为**「本地写作工作台」**，新增一节 **「写作流程（一条能走完的闭环）」**——取材料 → 动笔 → 自检 → 改稿 → 跨章体检五步，每步给出「你说什么 / 用哪个工具 / 拿到什么」；痛点表补上三条新痛点（动笔前翻六七个工具还漏读、知道有问题但不知先改哪句、线索与人物写到后面才崩）；「看看输出」补上**开写包与改稿台的真实输出片段**；功能列表把三件套提到**第 1 条**。

### 三、本版刻意未做：工具合并

审计三个测量工具（`novel_style_check` / `novel_style_report` / `novel_sentence_analysis`）后确认：它们**没有可合并的冗余**——重叠发生在引擎与缓存层，且已正确共享，属好设计而非重复实现。真正的问题是**工具描述不互斥**（模型看不出该调哪个），因此本版不改工具划分，改为在站点文档补一张「该调哪个工具」对照表。

### 四、装机全量实测后的修补（4 处，版本号不变）

在本机重启后把 **18 个工具、全部 action 真实调用一遍**（含本地语义引擎、重号拒绝、空书降级、配置读写与还原），据此修掉 4 处小问题。同一次实测也反向确认了几处**原本以为有问题、实际无误**的写法：`items[]` 返回体确实恒为 9 字段（`state`/`stateAt` 只写落盘文件）、`graph` 的 `timelineOrder` 省略 `number` 键能被宿主正常接受、`fix_plan` 的绝对量级闸把「留白差值 8.36 < 门槛 12」正确忽略（不误报）。

| 现象 | 修法 |
|---|---|
| `novel_new_chapter` 的 `title` 只写进正文一级标题，文件名恒为 `第NN章.md`，而清单标题取自**文件名** → 用 title 建的章在 `novel_chapters` 里显示成空标题（`第07章  —`） | ① title 经 `sanitizeSegment` 清洗后**一并进文件名**（`第NN章 标题.md`，剥非法字符 + 截断 24 字；标题全是非法字符则退回不带标题的文件名，不因此拒绝创建）；② `novel_chapters` 增加**一级标题回退**（`firstHeadingTitle`），顺带修好手工创建的 `第NN章.md` |
| `novel_fix_plan` 的 `id` 只存在于返回体与落盘文件里，模型要 `mark` 必须先自己去读 `planFile` 才能拿到 | 清单渲染在每条待办的「类型/严重度/难度/位置」行下方增加一行 `id：fix-…` |
| `verify` 只在「按 type 兜底匹配」时拼「（人工标记 done/skip）」；正文没动时 id 必然精确命中，于是标了 done 反倒在复测里看不出来 | 第一轮（id 精确命中）也拼上人工标记，与文档既有描述一致 |
| `mark` 传了非法 `state` 时提示「需要 state 参数」，容易被误判成漏传参数 | 区分两种情形：未传 → 「缺少 state 参数：只能是 "done" 或 "skip"」；传了非法值 → 「state 只能是 "done" 或 "skip"，收到："finished"」 |

### 五、验证

- 五套自带测试全部通过：**unit 20 项、pattern、client、e2e、MCP**（协议 + 工具断言）。
- e2e 新增段覆盖**开写包、改稿台、结构视图**三者的**主路径与降级路径**；另有 `v500PostAuditFixes` 段覆盖上表四处修补（标题进文件名 + 非法字符剥离、文件名优先与 H1 回退、清单渲染带 id、verify 显示人工标记、state 报错区分「没传 / 非法值」）。
- 装机实测：18 个工具的全部 action 在真实宿主下逐一调用通过（含 `novel_plot action=graph` 带「章号不可解析」时间线条目、`novel_semantic_search` 本地 ONNX 引擎、同章号歧义拒绝、空书 8 条降级、`novel_sentence_config` 写后还原）。

</details>

---

## [4.3.1] - 2026-09-17

### 问题修复

- 同章号有多份文件时，用完整文件名能读到指定的那一份，不再有文件永久读不到。
- 只给章号而候选不止一份时明确报错并列出全部候选，不再随机返回其中一份。
- 章节列表末尾提示同章号分组，审计默认先报出「同章号多文件」候选且不被截断。
- 摘要跟着章号走的问题仍在原处：同章号两份共用槽位，现在至少能被发现。

### 其他变更

- 按章号定位的工具改为「有歧义就报错」：把 `chapter` 写成文件名（可省略扩展名）即可指定；无重号的书行为完全不变。
- 静默读错稿比报错危险，所以宁可报错并给出应对方式；改名消除撞号同样可行。
- 此前报告者遇到的全角章号与「第一千零一章」解析问题已在 4.3.0 修好，本版逐函数复检确认。
- 已知限制：外部工具直接落盘的同号文件无法在写入时阻止，本版在使用时拒绝并列出候选。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.3.1)

<details>
<summary>技术记录（原文，保留）</summary>

**P0 修复（用户报告）：同章号多文件时，其中一份被永久抢走、任何参数都读不到。** 本版只修这一个问题，并把它从"静默"变成"可诊断"。

### 一、P0：同章号多文件 → 一份永久不可达

**报告现象**（报告者版本 4.0.1）：某工具把一章拆成两个文件后，"调用写作插件就会把定位定位到新拆出来的文章，旧的文章就调动不了了——**两个显示的都是同一个文章但其实不是同一个**"。

**4.3.0 现场复现**（`novels/测试书/` 放三个文件）：

| 文件 | 说明 |
|---|---|
| `第03章 初遇.md` | 旧的第三章原文 |
| `第03章 重逢.md` | 新拆分出来的第三章 |
| `第3章 初遇.md` | 另存的同号同名文件 |

`novel_chapters` 列出 3 条，其中两条显示**完全同名**的"第03章 初遇"（只有括号里的文件名不同）。随后用各种参数读取：

| 传入参数 | 旧版实际读到 | 结果 |
|---|---|---|
| `"3"` | 排序靠前的那份 | 看运气 |
| `"第03章 重逢.md"`（**完整文件名 + 扩展名**） | **另一份** | ❌ 错 |
| `"第3章 初遇.md"`（另一份的完整文件名） | **另一份** | ❌ 错 |
| `"初遇"`（标题） | 排序靠前的那份 | 看运气 |

**`第3章 初遇.md` 的正文，用章号、完整文件名、标题三条路全部读不到** —— 永久不可达。摘要同样共用一个槽位（`novel_summary get` 两份文件返回同一条），`novel_continuity_check` 则报"未发现明显矛盾候选"。

**根因**（`lib/core.js`）：

1. `findChapter()` 的查找顺序是**先章号、后文件名**。参数里只要含"第3章"，`parseChapterNumber` 就先解析出章号 3 并命中 `chapters.find(c => c.number === 3)`；**精确文件名匹配那一行永远轮不到**，所以传完整文件名也会读到另一份。
2. `scanChapters()` 不去重，两份都进列表；排序 `(a.number)-(b.number) || a.file.localeCompare(b.file)` 决定谁排前面 —— **谁排前面谁赢，另一份彻底消失**。

**修法**：

1. **精确文件名优先**（含省略扩展名的文件名）——用户明确指定了文件名就必须听他的；
2. **章号命中多个文件时拒绝执行**，报错并列出全部候选文件，同时提示"把 chapter 写成其中一个文件名即可指定"（文件名匹配已在前一步生效，所以这条提示是可直接执行的）。

> **行为变化（请注意）**：同章号的书里，`novel_read` / `novel_sentence_analysis` / `novel_style_check` / `novel_continuity_check` / `novel_plot`（scan）/ `novel_keywords` 按**章号**定位时会由"静默返回其中一份"改为**报错**。这是刻意的：静默读错稿比报错危险得多。指定文件名（可省略扩展名）即可正常读取。

### 二、把"同章号"变成看得见的问题

- `novel_chapters`：列表末尾新增 `⚠️ 同章号多文件 N 组` 分组，逐组列出撞号的文件名与章号（旧版只有两条看不出区别的同名条目）
- `novel_continuity_check`：默认扫描新增 **「同章号多文件」** 候选，可直接当体检项用

### 三、4.0.1 → 4.3.0 的既有修复（本次复检确认，供报告者对照）

报告者版本 4.0.1 还有两个**会产生重号/串号**的独立缺陷，4.3.0 已修，本次逐函数对比确认：

| 项 | 4.0.1 | 4.3.0 |
|---|---|---|
| `parseChapterNumber("第０３章.md")` 全角章号 | **`undefined`（认不出）** | `3` |
| `nextFreeChapterFile` 的重号检查 | 看不见全角文件 → **会新建出同章号文件** | 看得见 → 自动避让到下一空闲章号 |
| `novel_new_chapter` 取 maxNumber | 跳过认不出的文件 → 生成重复章号 | 正确计入 |
| `novel_import` 的占用检查 | 同上失守 | 正确 |
| `normalizeChapterKey("第一千零一章")` | **`"第01章"`（与第 1 章撞键）** | `"第1001章"` |
| `normalizeChapterKey("第０１章")` | `"第０１章"`（当成独立一章） | `"第01章"` |

即：**4.3.0 堵住了"自己造出重号"的入口，4.3.1 补上"已经重号之后怎么读"。**

### 四、已知限制（本版未改）

- `novel_summary` 以 `normalizeChapterKey(章节参数)` 作为存储键，**同章号的两份文件仍共用同一个摘要槽位**（属既有设计，改动会波及既有摘要文件格式，未纳入本版）。
- 外部工具**直接落盘**的同号文件，插件无法在写入时阻止；本版的做法是"使用时拒绝并列出候选"。

### 五、验证

- 新增 e2e 回归段 `duplicateChapterRegression`：列表提示 / 文件名优先 / 省略扩展名命中 / 章号歧义拒绝且候选齐全 / 审计检出 / **无重号的书零误报**
- 全套自带测试通过：unit 20 项、pattern、client、e2e（含新回归段）、MCP 协议 67 项

</details>

---

## [4.3.0] - 2026-09-13

### 问题修复

- 情感统计：嵌套强词不再重复计数，同一份报告不会给出两个互相矛盾的主导情感。
- 章号解析补上「千」「万」：给第 1001 章写摘要不再覆盖第 1 章的摘要。
- 祈使句判定：`放下刀！` 这类短句不再被判成感叹句，句式占比恢复准确。
- 六维基线：某维均值为 0 时不再跳过，偏离明显照样给出判定。
- 正文含 U+2028 / U+2029 时，语义检索、隐性情感与语义风格对比不再整体降级。
- 内置写作技能现在能被宿主真正加载，提示词里指向的规范可查。
- MCP 侧参数里的 `root` 限定在启动目录内，`src` 默认同样限根内，外部导入需加 `--allow-external-src`。
- 更新检查能区分「已是最新」与「检查失败」，失败时侧边栏给一行灰字提示。
- 语义缓存不再被瞬时不可用清空；`brief: true` 与情感开关在风格报告里真正生效。
- 打包补齐 `bin` 与 `runtimeHint`，`npx -y dsh-novel-writer` 能命中服务器。

### 其他变更

- 统计口径有修正：同一本书的新旧报告数值不可直接比较，升级后建议重新生成一次基线。
- 带题材标签的书新旧氛围轴分不可比，无题材标签的书 12 轴与置信度完全不变。
- MCP 协议收尾：未知工具改回协议错误码，支持版本协商并按版本门控批量请求。
- 工具数仍为 16 个，参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.3.0)

<details>
<summary>技术记录（原文，保留）</summary>

**全量缺陷整修（第二轮）**：对 v4.1.1 的 9 个源文件 + 测试 + 文档（约 11,600 行）逐行审计后，修复 **1 处 P0（会产生错误结果）+ 6 处 P1 + 21 处 P2 + 35 处 P3**，并完成 MCP 协议符合性与版本协商、更新检查状态、语义缓存与诊断文案、打包锁文件等收尾修复，以及 1 处联调期发现的提示误报修正。四套自带测试（unit / pattern / client / e2e）与 MCP 协议测试（67 项）全部通过。

> 本版把原内部迭代 **4.2.0** 与 **4.2.1** 合并发布（两者均未对外发布）；源码注释里的 `v4.3.0：` 标记即本版改动。

### 一、P0：会产生错误结果（1 处）

1. **同一份报告里两个"主导情感"互相矛盾**（`lib/analysis.js`）
   `cleanScoresOf` 仍用朴素 `indexOf` 逐词扫描，没有 v4.0.0 给 `emotionOf` 补的"最长匹配 + 区间消费"，
   于是「悲痛 ⊂ 悲痛欲绝」这类嵌套强词被双计：分章计数得 `{sorrow:2, anger:1}`、句级得 `{anger:1, sorrow:1}`，
   同一份 `novel_sentence_analysis` 输出里 `emotion.cleanDominant = anger` 与
   `quantification.complexity.dominant = sorrow` 同时出现（实测输入 `"悲痛欲绝，他却只觉得愤怒。"`，
   情感复杂度评分 0.42 → 修复后 0.57）。
   **修法**：把"收集 → 按词长降序 → 区间消费"抽成 `scanEmotionHits()`，`emotionOf` 与 `cleanScoresOf` 共用同一份实现，从结构上消除两处口径漂移。

### 二、P1：必修（6 处）

2. **中文章号解析漏「千」→ 摘要静默覆盖**（`lib/core.js`）
   `normalizeChapterKey` 的字符类缺「千」且未锚定，"第一千零一章" 会从"千"之后开始匹配、归一成 `第01章`
   （实测与 `第01章` **键碰撞 = true**），而 `parseChapterNumber("第一千零一章.md")` 得 1001 —— 同输入两种口径。
   `novel_summary` 以它作存储键，给第 1001 章写摘要会**覆盖第 1 章的摘要并回复"已保存"**。
   **修法**：5 处章号正则的字符类统一补「千万」（`normalizeChapterKey` / `cleanChapterTitle` /
   `nextFreeChapterFile` / `bookNameFromFileName` / `bookNameFromContent`）。

3. **祈使句判定整类失配**（`lib/analysis.js`）
   v4.0.0 给硬祈使词加的 `(?![\u4e00-\u9fa5])` 边界过严："放下刀！/ 小心点！/ 赶紧走！/ 给我滚！"
   整类被判成「感叹」（直接扭曲句式分布，并经 `subjectivityIndex` 抬高主观性指数）；同时"别人。" 仍被判祈使
   （CHANGELOG 曾宣称该类误判已归零，实为未收敛残留）。
   **修法**：在严格规则后补一条受限的宽松规则（硬词 + 0~3 字宾语/补语 + 命令语气收尾），排除句首同形副词
   「马上/立刻」与体标记（"注意到他了。"）；新增 `SINGLE_HARD_FALSE_POSITIVES` 黑名单
   （别人/快乐/请柬/滚烫/莫大…）；顺带修正 `caller` 捕获组导致黑名单取错位置的问题。

4. **六维基线 μ=0 的维度被静默跳过**（`lib/style-metrics.js`）
   某维基线均值为 0 时旧版直接 `continue`：新章该维无论多离谱都不产生判定，`summary` 却仍宣称
   "全部维度在容差带内 ✓"（实测 hedgeDensity / gapIndex 给到 50 被完全忽略，μ=0 的"零留白全书 + 满篇省略号新章"会被报成正常）。
   **修法**：σ>0 时改用绝对尺度判定（`|v| > 1.5σ` → out，`basis:"absolute"`、`devPct:null`），
   其余登记 `skippedDims` 并写进 summary；渲染层同步支持（不再打印 "null%"），无出带维度但有跳过维度时也会披露。

5. **`chunkText` 遇 U+2028/U+2029 抛 TypeError**（`lib/embedding.js`）
   `.` 不匹配这两个行分隔符，超长行 `match()` 返回 `null` → `for...of null` 抛
   `TypeError: pieces is not iterable`，使整本书的语义检索 / 隐性情感 / 语义风格对比同时降级；
   混在正常文本中的它们还会被静默丢弃（chunk 与原文不再逐字一致）。
   **修法**：归一化阶段把 `\u2028/\u2029/\u0085` 一并转成 `\n`；切块正则改 `/[\s\S]{1,150}/g` 并保留 `|| [line]` 兜底。

6. **内置技能 SKILL.md 从未被 DSH 加载**（`skills/novel-writing/SKILL.md` + `lib/index.js`）
   该文件既没有 YAML frontmatter（`dsh-skill-filesystem` 会直接忽略并 warn），包内 `skills/` 又不在宿主枚举的
   任何技能根下（`<project>/.dsh/skills`、`~/.dsh/skills`、`~/.agents/skills`…），插件也没注册 provider ——
   默认「精简」档提示词里那句"详细规范见 novel-writing 技能"实际上指向一个查不到的技能（实测工具报 unknown）。
   **修法**：补 frontmatter（name/description/whenToUse）；按官方 `dsh-skill-badge` 的写法在 `apply()` 中
   `ctx.inject(["skills"], …)` 自注册 provider（只读包内 SKILL.md、不写用户目录、不需改宿主配置，
   宿主没有 `skills` 服务时静默跳过）。**注意**：需重启 DSH 后技能才在会话目录中可见。

7. **MCP 服务器的 root/src 可越权读写**（`mcp/server.mjs`）
   工具参数里的 `root` 被原样放行——"只读写书库根目录"的承诺等于交给调用方决定；配合
   `novel_import{src, mode:"apply", move:true}` 可把盘上任意目录的 `.md/.markdown/.txt` 复制进书库再读出，
   `move` 还会删除源文件。README 原文"不访问其他路径"与实现不符。
   **修法**：`root` 必须落在启动参数 `--root` 指定的书库根之内（越界则回退并记 stderr）；
   `novel_import` 的 `src` 默认同样限根内，确需导入外部目录时用新增开关 `--allow-external-src`；
   README 的「权限与外部服务」段落改正为与实现一致的表述。

### 三、P2：逻辑错误 / 契约不一致 / 健壮性（21 处）

**`lib/analysis.js` + `lib/style-metrics.js`（13 处）**

8. `topWords` 与 `scores` 不同源（嵌套词重复计）：`"他悲痛欲绝，悲痛得说不出话。"` 旧版 scores.sorrow=2 而 topWords 合计 3 → 两者**统一了「区间消费 + 否定过滤」**，但**口径仍不同、不可交叉核对**：`scores` 累加 `adverbWeight` 弱副词（0.6），`topWords` 每条固定 +1 记出现次数（`"她有点悲伤，悲伤。"` → `scores.sorrow=1.6` 而 `topWords=悲伤×2`）。`topWords[].count` 在 `index.js` 的 `output.schema` 里声明为 `integer` 且 `additionalProperties:false`，改成加权分会写出 1.6 而被 schema 拒收，故**只统一口径、不改行为**；本项注释已按此更正，不要再把两个字段互相校准。
9. `adverbWeight` 用 6 字窗口做子串匹配且跨标点：`"老太太高兴。"` joy 1.5→1、`"策略让他高兴。"` 0.6→1、`"太阳高照她很高兴。"` 1.5→1 → 改为按标点截断取当前小句 + 单字副词需紧邻。
10. 否定白名单漏字：`X别 + 情感词`（别人/告别/级别…之外的 15 种组合）被整词丢弃 → 内联词素白名单补全。
11. **分句口径三处不一致**：`TERMINATORS` 缺半角 `?!`，同一句 `"你疯了?我没疯!他走了。"` analysis 得 1 句、style-metrics 得 3 句 → 常量统一为 `"。！？…!?"` 并由两个文件共用（`style-metrics.js` 从 `analysis.js` 导入）。
12. `splitBlocks` 的 `---` 分割线过滤只在"无空行"分支生效 → 提升到两分支之前（`"第一段。\n\n---\n\n第二段。"` 3 段 → 2 段）。
13. `delta` 与 `deltaRobust` 采样基不同却共用 ±0.3 阈值（同一文本 -0.305 vs -1.4）→ 统一到全窗口序列并返回 `deltaBasis`。
14. 空窗口被填成"效价 0"稀释 `adjVariance`（真实跳变 1.6 被算成 0.278）→ 加 `hasHit` 标记，只在相邻两窗均有命中时累加并按有效对数归一（新增 `adjPairs`）。
15. **implicit 三比率两套分母**（`negative+positive=1` 但 `ambiguousRatio` 用另一分母，渲染出"负 100% / 歧义 50%"）→ 统一三分口径；`explicitImplicitCompare` 改为按已裁决命中判定方向。
16. 修饰密度把"真的/的确/似的"当修饰语（`他的确走了。`=1、`他说的是真的。`=2）→ 命中后按 2-4 字整体做停用词排除。
17. 抽象度 `(?![\u4e00-\u9fff])` 使"抽象词只在后随非汉字时才计"（`她的感情很深。`=0 而加逗号=1）→ 去掉后随否定，改最长匹配 + 3-4 字优先，并排除 知道/味道/街道 等假阳性。
18. 动作密度词表混入名词/形容词且有 29 条重复（`他十分高兴。` actionCount=2、`他很胖。`=1）→ 去重（665→625 条）并清洗非动词条目。
19. 推荐容差"下限 10%"在默认参数下不可达（σ 被钳到 ≥0.15μ），且钳制值被当"作者自身波动"展示 → 新增 `sigmaMeasured` / `sigmaUsed` / `sigmaClamped` 三个字段（`sigma` 数值与三条既有断言均不变）。
20. `DI_NOUN_ENDINGS` 55 条里 16 条因 `endsWith("地")` 恒假而永不可达 → 按"地"的位置拆成两张表（39 + 16），39 条全部可达且假阳性消失。

**`lib/core.js`（12 处）**

21. **`atomicWriteJson` 双重失败被静默吞掉**（rename + 直写都失败仍回"已保存"）→ 改为抛 `ENOVELWRITEFAIL`（含 `rename=`/`write=` 原因），`POST /state` 转 500。
22. **无 BOM 的 UTF-16 永远识别不了**（中文正文 NUL 占比约 1.5%，过不了 5% 阈值，全落 GBK 分支抛错）→ 新增 UTF-16 结构启发式（严格 UTF-8 判定之后、GBK 之前），实测 6 编码 × 3 样本全绿；错误文案区分"缺 BOM 的 UTF-16"与真正无法识别。
23. **全角数字章号不可解析**（`第０１章.md` 与 `第01章.md` 可并存）→ 入口做定向宽度归一（只映射 `０-９－．／`，**不整串 NFKC**——那会把标题里的 `。` 变成 `.`）。
24. `upsertCreationSection` 段边界依赖"段内无空行"（用户手写一个空行就只删/改一半）→ 改为以「`#` 标题 / `【…】`段 / 文件尾」为界，remove/replace 双路径幂等。
25. `readBookAllText` 逐章拼接无分隔符（跨章句子粘连、指纹无谓失效）→ 补 `\n`。
26. 0 字节章节行数口径矛盾（`novel_chapters` 报 0 行 / `novel_read` 报 1 行）→ core 侧固化为 0 行并抽出 `countTextLines()`，`novel_read` 同步改用（断言用 `Math.max(totalLines,1)` 兜底，空章节仍可读）。
27. `bookNameFromFileName` 把"中文数字+空格"开头的书名丢掉（`三 体.md` → undefined）→ 章号判定必须有 章/回/话/节 或数字边界（"未分类"12 项回归全绿）。
28. `novel_outline` 输出 schema 声明了从不产出的 `files`、漏声明真实产出的 `file` → 修正。
29. `writeSentenceState` 把派生字段 `exists` 固化落盘 → 写盘前剔除（读取侧语义不变，首写返回值不再自相矛盾）。
30. `detectChapterBridge` 死代码 + 硬编码路径 + 未 `sanitizeSegment`（书名含特殊字符时两类检查静默消失）→ 清理并统一，读取失败透出"衔接·检查跳过"提示。
31. `buildStyleAnchorPackage` 的"无预读文本就去读盘"兜底在现有调用点永不执行 → 删除并在 try 之外 assert 契约。
32. `scanWordHits` 对空字符串词条会死循环（沙箱实测旧版挂死）→ 补 `if (wlen <= 0) continue;` 守卫。

**`lib/index.js`（12 处）**

33. **`emotionCaveat=false` 连带杀掉情感量化**（`cropEmotion` 返回体不含 `quantification`，紧随其后的 `emotionComplexity` 判断恒假）→ index.js 侧实现"裁剪前留存 → 按开关回挂"。
34. **`novel_style_report` 完全不遵守这两个开关**（关掉净化预警仍输出 raw↔clean 对照、Δ/V/C、隐性情绪，与 SKILL.md 承诺冲突）→ 报告、`dimensions`、落盘判断统一套开关裁剪。
35. 首次 `novel_sentence_config set` 返回值与刚落盘状态相反（首写报 enabled=true / source=默认值）→ 写后重读 state。
36. `novel_summary` 未清洗脏数据（`[null]` 让 list/get/add/update/delete 全部 TypeError）→ 读取后 `cleanSummaryEntry` 过滤。
37. 风格判断存盘绕过 `atomicWriteJson`（全文件唯一直接写目标文件处）→ 改原子写。
38. 语义引擎**瞬时**不可用会清掉已缓存的语义裁决结果（引擎恢复后要重跑 29 次原型推理）→ 区分"用户关闭（应清）"与"引擎波动（不该清）"。
39. 连贯性审计 4 处候选的章节列表未截断（300 章书上单条 detail 可带 300 个章名）→ 统一 `slice(0,5)` 并补"（共 N 章，仅列前 5）"。
40. 大纲模式的单一 `try` 把"章节读失败"误报成"该书无创作资料"→ try 缩到大纲读取，循环内单章 try/catch 计数并附"（跳过 N 章读取失败）"。
41. `brief:true` 对模型侧不省 token（render 从不读 `value.brief`）→ render 内识别 brief（1956 → 196 字）。
42. 数字口径扫描器字符类缺 `零/两`（"两万"配不上"20000"）→ 对齐为 `[零一二两三四五六七八九十]`。
43. 43 个"导入后零使用"的死导入 → 121 → 78 个符号（逐个 grep 确认）。
44. `analysis/` 报告缓存永不清理 → 按书保留最近 20 份（`REPORT_CACHE_KEEP`），`-full.json` / `-chapters-metrics.json` 不误删。

**`lib/client.js`（13 处）**

45. "刷新"白名单漏 `systemPromptMode`（刷新后三档开关显示旧值）→ 补字段 + stale 守卫。
46. localStorage 降级持久化写读不对称（宿主不可达时切"关闭"，刷新页面又变回"精简"）→ 写入补该字段。
47. 7 处 fetch 无超时/取消（宿主 `GET /state` 遍历大书库时永久 loading、开关全部 disabled 且无任何提示）→ 统一 `fetchWithTimeout`（8s，`AbortSignal.timeout` → `AbortController` → 退化三级特性检测）+ finally 复位 + 加载期渲染「正在读取开关状态…」。
48. 宿主可操作错误被丢弃（"报告不存在"/"request body too large (limit 1MB)"/"forbidden: loopback-only" 全被显示成"网络/路由不可用"）→ 新增 `hostError()` 透传。
49. 受控 `<select>` + confirm 取消分支不重渲染（DOM 停在 B 而表单仍是 A，设定可能存进另一本书）→ 取消分支显式触发同步。
50. CSS 挂在宿主不存在的属性上（`[data-dsh-frame]` / `[data-pane=…]` 在宿主 968 个源文件中 **0 命中**）→ 折叠规则改用真实的 `[data-sidebar-collapsed]`，删掉死选择器。
51. `creation.newed` 提示被同 tick 的 `openView` 清空（永不显示）→ 调整顺序。
52. `nwFlash` 分支不可达（`refreshedAt>0` 与 `revealErr===true` 互斥，v4.0.0 声称的"错误提示也闪烁"没落地）→ 错误分支独立拼 `nwFlashErr`。
53. 语言切换后面板文案不刷新 → langObserver 顺带触发重渲染，并真接 `ctx.locale` 服务（`inject` 里声明的 `locale` 不再白挂）。
54. 加载期可保存风格容差（空草稿把宿主已存容差清成 null）→ 输入与按钮补 `disabled: state.loading`，loading 时直接 return。
55. rev 竞态：在途 POST 与"刷新"回读互相覆盖 → 新增 `pendingWrites` 计数，有在途写入时刷新不回写。
56. 死代码：`ALL_TOOLS` 死变量、`state.file` 写了 4 处从不读取（改为"数据目录"卡里的 state 文件入口，宿主已支持 reveal `state-file`）、10 个从未渲染的 i18n 词条、设置卡片从未使用的 `props.toggle`。
57. `test/client-test.mjs` 的 `createRoot` 桩使 React 组件体从不执行 → 实现最小可执行 React 子集，面板/视图/弹窗/设置卡真正渲染（3 组件 / 92 vnode / 12 次渲染）。

**`lib/vibe.js` + `lib/embedding.js` + `lib/update-check.js` + `lib/lexicons/markers.js`（13 处）**

58. **题材联动"加成"实为减分**（写进加权平均，轴均值 > bonus 时被拉低：absurd −0.011、mystery −0.017，可翻转 top3）→ 改为输出期加法 `clamp01(均值+bonus)`；实测"纯标签 Δ=0、有证据 Δ=+bonus"。
59. `__styleproto.json` 缓存键不含 model/dim 且不自愈（换模型/缓存半损坏后 12 个原型全被静默跳过、永不重建，UI 却报"语义引擎不可用"）→ payload 增写 `{model,dim}`，失配删缓存重算 + 只 warn 一次，并加失败通道 `results.reason`。
60. 4 个题材 token 永不命中（现言/替身/仙侠/奇幻 与 `THEME_MARKERS` 键值域不交集）→ 改真实键名 / 由证据词覆盖。
61. "西方词群 N 次"被 8 词证据上限截断（真值 36 报成 24）→ 优先用 `detect.scores`。
62. nightmare/mystery 轴级题材推送绕过证据门控（纯标签 Δ +0.175/+0.334）→ 移到证据后并与 `linkThemes` 同源门控（Δ=0）。
63. 同词两种计数口径（重叠 n-gram vs 非重叠 indexOf，"甜甜甜甜甜甜" 5 vs 3）→ `countHits` 改重叠计数。
64. `fingerprint` 无定界编码（不同分块集合指纹相同，实测 `a\u0000b|c` 与 `a|b\u0000c` 碰撞）→ 长度前缀定界（碰撞 2/6 → 0/6）。
65. `STYLE_PROTOTYPES` 无消费者却导出 → 去掉 export。
66. `sampleEvenly(arr,1)` 返回 `[undefined]` → 取中位段。
67. **失败负缓存会覆盖成功缓存**（成功记录过期后一次离线就把 `latestVersion` 覆盖成 `{error:true}`，5 分钟内无法区分"已是最新"与"检查失败"）→ 负缓存独立成 `update-check-error.json`。
68. 版本校验 `/\d/` 过弱（`tag_name:"第4版"` 会被当成功写入 24h 缓存）→ 严格整串校验（`v4.3.0` / `dsh-novel-writer-v3.9.6` / `release-3.9.6` / rc / `+build` 仍接受）。
69. markers 词表重复项（城堡/便利店/朋友圈/点赞）→ 去重（`scanWordHits` 位图消费本就不双计，属卫生问题）。

**`mcp/server.mjs` + 打包 + 文档（18 处）**

70. **`render` 快速路径 16/16 不可达**（插件 16 个 `render` 全返回 `[{type:"text",text}]` 数组，MCP 只认字符串）→ MCP 客户端终于收到精修文本而非整包 JSON。
71. 非法 JSON 行未回 `-32700` Parse error → 补帧后继续读流。
72. `notifications/*` 无条件静默（带 id 的请求永不结算，实测 60s 超时）→ 有 id 回 `-32600`，无 id 仍静默；`notifications/cancelled` 现在真取消（stub exec 注入 `AbortSignal`）。
73. 批量请求零覆盖 → 新增 batch 断言（3 请求 → 2 响应、逐帧校验 `jsonrpc`/id）。
74. readline 无行长上限 + 忽略写背压（超大报文/写满管道无界涨内存）→ 自实现按 `\n` 切分 + 4 MiB 行长上限（超限整行丢弃）+ `drain` 背压。
75. stderr 可能泄漏正文（非法行前 200 字符 + 完整堆栈含绝对路径）→ 只记长度/摘要，堆栈仅 `DEBUG=1`。
76. 插件加载失败直接 `exit(1)`、无 JSON-RPC 错误帧 → stderr 写明原因与逃生口，新增 `--ignore-plugin-load-error`（initialize 正常、tools/list 空清单、其余 `-32603`）。
77. `mcp-test.mjs` 只在开头断言一次游离响应、不校验 `jsonrpc` → 收尾补断言（测试 35 → **60 项**）。
78. `mcp/README.md` 数字与说明失实（33 项 → 60 项、漏"疑似人名"、教用户跑不随包发布的 test/）→ 改正并新增「0. 安全边界」章节。
79. `package-lock.json` 版本停在 3.9.5 且混入 npmmirror registry → 改为 4.3.0 + 统一 npmjs；随后已联网完整重生成并补齐根包 bin 字段（见第九节）。
80. `package.json` 的 `files` 缺 `smithery.yaml`（CHANGELOG 的承诺不成立）且 `lib/client.js` 冗余 → 修正。
81. `server.json` 未声明 `runtimeHint` / `packageArguments`（包名 ≠ bin 名，`npx -y dsh-novel-writer` 命不中服务器）→ 补齐，并补两个环境变量。
82. `cordis.patch.yml` 注释过时（v4.0.0 / 旧入口名）→ 更新（insert 结构一字未动）。
83. `README.en.md` 与中文版不同步（两段重复安装说明、缺痛点对照表/60 秒上手/输出示例/对比表/MCP 示例/致非中文用户）→ 以中文版为源对齐（142 → 231 行）。

### 四、P3：死代码、无效代码与文档一致性（35 处，节选）

- **死代码/无效代码**：`client.js` 的 `ALL_TOOLS`、`state.file`、10 个未渲染 i18n 词条、`nwFlash` 不可达分支、不可达的 `createRoot` 桩路径；`analysis.js` 两轮无人消费的句级 dominant 循环、`quoted`/`block`/`windowCount`/`hitWindowCount`/`weightedTotal` 五个只写不读的字段；`core.js` 的 `findChapter` 纯数字死分支、`detectChapterBridge` 二次单行化、`buildStyleAnchorPackage` 不可达读盘兜底、`writeSentenceState` 的派生键落盘；`vibe.js` 的 `freqIn`（父代理裁决修复其唯一调用点后成为死函数，已删）与 4 个永不命中的题材 token；`index.js` 的 43 个死导入；`style-metrics.js` 的 16 条不可达地名后缀；`mcp/server.mjs` 的 render 字符串快速路径。以上每项都用全仓库 grep 取证。
- **口径修正**：DUTIR 词表 853 条 ≥5 字词条（含 9-15 字成语）因窗口上限写死 4 而永不命中 → 提到 8（性能增量 1.3%）；`sampleText` 在截断/未截断两条路径不同源 → 统一；`ACTION_VERBS` 29 条重复；`markers.js` 4 条重复；注释与实现不符 4 处（黑暗猎奇分流、`×`/`\u00d7` 冗余交替、`saveIndex` JSDoc、震惊★归属两张表矛盾）。
- **文档一致性**：`mcp/README.md` 断言数、缺失参数、`npx` 命令可达性；`README.en.md` 结构同步；`cordis.patch.yml` 注释；`package.json` files 冗余；`server.json` 字段完整性。

### 五、MCP 协议符合性（2 条，按规范原文修正）

1. **未知工具改回协议错误 `-32602`**。依据 MCP《Tools → Error Handling》，*Unknown tools* 属 Protocol Error，
   规范示例即 `{"code": -32602, "message": "Unknown tool: invalid_tool_name"}`。更早的内部迭代曾以"声明版本是 2024-11-05"
   为由保留 `isError` 内容响应——现改为规范行为，可读提示移到 `error.data.hint` / `availableToolCount`；
   同步修正 `test/mcp-test.mjs` 断言与 `mcp/README.md`（原「两处已知偏差」章节改为「规范符合性说明」）。
2. **批量请求（batching）改为按协商版本门控**。JSON-RPC batching 自 MCP `2025-06-18` 起被移除：
   协商到该版本及以后 → 回 `-32600`；协商到 `2024-11-05` / `2025-03-26` → 保留实现（向后兼容旧客户端）。

### 六、协议版本协商（新增；原实现违反生命周期规范）

服务端此前固定回 `protocolVersion: "2024-11-05"`，而规范要求"客户端请求的版本若受支持，服务端 **MUST** 原样回"。
现支持 `2025-11-25` / `2025-06-18` / `2025-03-26` / `2024-11-05`：受支持则原样回，否则回最新支持版本。
`test/mcp-test.mjs` 新增 6 条断言（含"请求不受支持的版本 → 回最新"与"2025-11-25 会话下批量被拒"），**60 → 67 项**。

### 七、更新检查可区分「已是最新 / 检查失败」

`checkForUpdate()` 返回体升级为稳定形状：新增 `ok` / `stale` / `lastSuccess` / `checkedAt`；
**失败但有过成功记录时仍返回历史的 `latestVersion`/`releaseUrl`**（此前一律 `null`，调用方无法区分"已是最新"与"检查失败"）。
成功记录与失败负缓存继续分文件存放（成功记录绝不被失败覆盖），24h / 5min / 3s 超时语义不变。
侧边栏在 `ok === false` 时显示一行灰字「更新检查失败（上次成功：…）」（新增中英词条各 2 条），不影响面板其它功能。

### 八、语义分析两条残留缺陷

- **`novel_sentence_analysis` 的缓存命中路径不再抹掉语义裁决结果**：更早的内部迭代只修了 `novel_style_report` 一侧，
  句式分析的命中路径仍会在"引擎瞬时不可用"时把缓存里的 `semanticImplicit` 抹成 null，引擎恢复后必须重跑
  29 次原型推理 + 全索引检索。现把判据抽成共用的 `semanticGate()`，两条路径逐字一致：
  只有"用户明确关闭语义功能"才清缓存。
- **语义风格对比为空时不再一律写"语义引擎不可用"**：`vibe.js` 的 `semanticStyleDistances()` 会在返回的空数组上
  挂一个非枚举 `reason`（`no-engine` / `no-chunks` / `proto-embed-failed` / `chunk-embed-failed` / `error` / `ok`）；
  `novel_style_report` 现按 `reason` 输出区分文案（引擎不可用 / 本书太短 / 原型向量失败 / 段落向量失败 / 计算失败 /
  空表），`reason` 缺失或未知时逐字回退原文案。

### 九、打包与文档

- **`package-lock.json` 已联网重新生成**（`npm install --package-lock-only`，无联网重生成是更早内部迭代的遗留限制）：
  版本 3.9.5 → **4.3.0**、registry 统一为 `registry.npmjs.org`、补齐根包的 `bin` 字段；
  依赖树 22 个节点（onnxruntime-web 1.24.3 / @huggingface/tokenizers 0.1.3）。换行风格保持该文件原有的 CRLF。
- **11 个零消费者导出明确为"有意公开的 API"**：在 `lib/analysis.js` 头部写明名单与理由（纯函数，
  供 MCP 侧与使用方脚本复用），不再按"疑似死代码"处理；如需收缩公开面请留到下一个大版本。

### 十、窄边界处理结果

- ✅ **`fresh:true` / 未命中路径不再抹掉缓存里的语义结果**：本次若因"引擎瞬时不可用"（用户并未关闭语义功能）
  而没算出 `semanticImplicit`，会把旧缓存里的同名字段并回**落盘副本**。缓存键含内容指纹，同键即同内容，
  旧值仍然有效；**本次返回值不受任何影响**（仍是"未算出"，对外输出零变化）。用户关闭该功能时照旧按需求清空。
- ✅ **`stale` 语义精算**：改为 `!ok && lastSuccess !== null`（即"确实有历史数据可陈旧"，从未成功过时为 false）。
  任何现有消费方都不读 `stale`（侧边栏只看 `ok` 与 `lastSuccess`），对功能无影响，只是语义更准。
- ✅ **联调期发现的提示误报：`novel_outline` 的「未回填钩子章节」不再把"大纲已规划但尚未动笔"的章节算进去**。
  该提示原本拿"大纲里出现过的章号"直接比对钩子记录，而大纲按设计会预先列出下一批章节方向
  （实测：雨夜灯只写到第 5 章、大纲里已有 `- 6 第6章方向…`，却提示「未回填钩子章节：6」）。现改为只对
  **磁盘上确实存在**的章节报缺钩子；章节扫描失败时退回旧口径（宁多提醒、不漏提醒）。
  实测四场景：计划未写→不提示；写了没回填→正常提示；多处缺钩子→按大纲顺序全部列出；大纲列了不存在的章号→不提示。
- ⏸ **"引擎可用但 enrich 重算失败"保持现状（有意不修）**：它与"越界旧缓存按本章重算后确实没有隐性情感"
  **在现有代码上不可区分**——后者正是 v3.9.1 修过的正确行为（必须写回清空，否则每次命中都重复重算，
  且缓存里留下错误作用域的值）。要区分两者必须给 `enrichSemanticImplicit` 增加失败通道（跨 `lib/core.js`），
  属行为变更，按"不影响功能与准确性才修"的原则不做。

### 十一、行为变更与升级注意（**同一本书的新旧报告不可直接比较**）

| 范围 | 变化 |
|---|---|
| 情感/句式 | 嵌套强词不再双计（`悲痛欲绝` sorrow 2→1）；单字副词误命中修正（老太太/策略/太阳）；三类启发式收紧；半角 `?!` 参与分句 → 句数、句式占比、情感强度指标会变 |
| 段落/节奏 | `---` 分割线不再算一段；`deltaRobust` 采样基改为全窗口；`adjVariance` 不再被空窗口稀释（通常上升）；implicit 三比率统一三分分母（negative/positive 下降） |
| 六维基线 | μ=0 维度改用绝对尺度判定并披露 `skippedDims`；新增 `sigmaMeasured/sigmaUsed/sigmaClamped`（数值不变）；修饰密度/抽象度/动作密度口径修正 → **基线需重新生成一次** |
| 氛围 12 轴 | 题材联动改为正向加成（有证据 +bonus、纯标签 0）；nightmare/mystery 轴级标签门控；"西方词群 N 次"变真值；震惊★归 mystery → **带题材的书新旧轴分不可比**；无题材标签的书 12 轴与 confidence 完全不变 |
| 缓存 | 语义索引（`chunkText`/`fingerprint` 变更）与风格原型缓存（payload 变更）**首次运行会重建一次**，其后正常 |
| 编码/章号 | 无 BOM 的 UTF-16 现在可读；全角数字章号可解析（`第０１章` = `第01章`）；`剑来 03.md`、`斗破苍穹.01.md` 现在解析出书名 `剑来`/`斗破苍穹`（与末尾章号口径对齐） |
| 状态文件 | 不再写入派生键 `exists`；`novel_sentence_config` 首次保存即回 `source=state 文件（GUI 开关）` |
| 安全边界 | MCP 的 `root` 必须落在 `--root` 之内、`novel_import` 的 `src` 默认限根内（`--allow-external-src` 放开） |

**升级后建议**：重新生成一次文笔六维基线（`novel_style_report`）；带题材的书重新出一次氛围光谱；其余功能无需改动。

### 十二、验证结果

（下列结果均在最终代码上实测；两次内部迭代的验证记录合并于此。）

验证

```
语法   lib/*.js + mcp/server.mjs        → 0 失败
单元   test/unit-test.mjs               → 20 通过 / 0 失败
句式   test/pattern-test.mjs            → ALL PATTERN TESTS PASSED
客户端 test/client-test.mjs             → CLIENT OK
端到端 test/e2e-test.mjs                → ALL E2E TESTS PASSED
MCP    test/mcp-test.mjs                → 通过 67 项 / 0 失败（更早内部迭代为 60 项）
P0/P1  5 支独立探针（重跑）              → 全部通过
本版新增探针                          → update-check 6 场景 51 断言 / 语义缓存 11 断言 / 文案 12 断言 / fresh 缓存保护与 stale 语义 8 断言 全过
桌面 zip 解压后重跑全部套件              → 0 失败`n```n`n**安装到本机后的运行态现场验收**（DSH 0.1.5-rc.1 + 已安装副本 4.3.0）：`n`n- 运行期 `currentVersion = 4.3.0`；`update-check` 新字段 ok/stale/lastSuccess/checkedAt 均已生效`n- 内置技能 `novel-writing` 出现在会话技能目录并可被加载（修复前为 unknown）`n- 5 条路由：4×200 + reveal 400（缺参数，预期）`n- 真实书库工具冒烟全通过：books / chapters / sentence_analysis / style_report / style_check / semantic_search / plot / settings / continuity_check / outline`n- 边界用例现场复现：章号键 `第01章` 与 `第1001章` 并存（不再静默覆盖）、`放下刀！/小心点！/赶紧走！` 等 5 句判祈使且感叹 0%、含 200 字 U+2028 行的书正常建索引与检索、μ=0 维度按新文案披露、MCP 越界 root/src 被拦截`n- 另跑：MCP 协议 67 项、端到端 e2e、fixJ 等 9 支探针，全部通过`n```
```

验证结果（2026-09-13，构建副本）

```
语法：lib/*.js 与 mcp/server.mjs  node --check        → 0 失败
单元测试  node test/unit-test.mjs                     → 单元测试: 20 通过 / 0 失败
句式测试  node test/pattern-test.mjs                  → ALL PATTERN TESTS PASSED
客户端    node test/client-test.mjs                   → CLIENT OK（面板真实渲染 3 组件 / 92 vnode / 12 次视图渲染）
端到端    node test/e2e-test.mjs                      → ALL E2E TESTS PASSED
MCP 协议  node test/mcp-test.mjs                      → 通过 60 项，失败 0 项（原 35 项）
P0/P1 探针（5 支，独立于测试套件）                     → 全部通过（含修复前对照）
```

每个修复项都由独立的只读探针做过"修复前 → 修复后"对照，`mcp-test` 的 6 项新断言额外做了**反向验证**（临时打桩使断言真的失败后还原）；所有探针脚本与原始输出留档在包外。

</details>

---

## [4.1.1] - 2026-09-08

### 问题修复

- 文档代码围栏写成单反引号，三段命令塌成正文，已改回三反引号。
- MCP 启动命令改为按包名解析的写法，照抄不再报 404。
- 文档里残留的测试机绝对路径已换成通用写法。

### 其他变更

- 已上架官方 MCP Registry，MCP 客户端可搜到并一键安装。
- 发布改用 GitHub Actions + OIDC 免密钥，打 tag 自动同步。
- 新增 smithery.yaml，供 Smithery 目录直接收录。
- 16 个工具、2 个提示词段与全部行为与 4.1.0 一致。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.1.1)

<details>
<summary>技术记录（原文，保留）</summary>

**修复渲染 + 上架官方 MCP Registry**：

- 修复 README.md / README.en.md / mcp/README.md 中代码围栏被误写成单反引号（`` `sh ``）的问题——
  此前安装段与 MCP 段会整段渲染成正文，Release 说明里也出现过同样的 `# MCP 客户端` 巨型标题；
- MCP 启动命令修正为实测可用的 `npx -y -p dsh-novel-writer dsh-novel-writer-mcp`：
  bin 名（`dsh-novel-writer-mcp`）与包名（`dsh-novel-writer`）不同，直接 `npx dsh-novel-writer-mcp` 会 404；
- `mcp/README.md` 去掉测试机器残留的绝对路径示例，改为 npx 与包内路径两种通用写法；
- 新增 `mcpName`（package.json）、`server.json`、`.github/workflows/publish-mcp.yml`：
  用 GitHub OIDC 免密钥发布到官方 MCP Registry，服务器名 `io.github.siweina/dsh-novel-writer`；
- 仓库根目录新增 `smithery.yaml`（供 Smithery 目录直接读取仓库配置收录；该文件随下一个版本进压缩包）。

功能与工具行为无任何变化。

</details>

---

## [4.1.0] - 2026-09-08

### 新增功能

- 新增 stdio MCP 服务器，16 个小说工具可给任何 MCP 客户端用。
- 本地进程、零依赖、零联网，客户端启动即用、退出即走。

### 体验优化

- README 首屏重写：一句话定位、痛点对照、60 秒上手与真实输出示例。
- 新增 MCP 配置示例章节，英文 README 同步英文首屏。

### 其他变更

- 书库路径按 --root、环境变量、当前目录依次取。
- 协议为换行分隔 JSON-RPC 2.0，日志只写 stderr。
- 用 npx 按包名启动，`--root` 指定书库。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.1.0)

<details>
<summary>技术记录（原文，保留）</summary>

**新增：stdio MCP 服务器**——把 16 个工具原样暴露给任何 MCP 客户端（Claude Desktop / Cursor 等），
非 DSH 用户也能用。本地进程、零依赖、零联网，书库路径支持 --root / DSH_NOVEL_WRITER_ROOT / cwd。

- 新增 `mcp/server.mjs`（手写 JSON-RPC 2.0，stub ctx 启动插件并捕获 16 个工具定义）；
- 新增 `mcp/README.md`（客户端配置示例、工具清单、环境变量）；
- 新增 `test/mcp-test.mjs`（35 项断言：握手 / 工具列表 / 真实调用 / 错误隔离 / stdout 纯净）；
- package.json 增加 `bin.dsh-novel-writer-mcp` 与 files 中的 `mcp`；
- README 首屏重写（定位「给网文作者的本地章节体检」、痛点对照表、真实输出示例、对比表）。

验证：mcp-test 35/35；既有四套测试全绿；AST 扫描 0 语法错误 / 0 未定义引用。

</details>

---

## [4.0.1] - 2026-09-08

### 体验优化

- 分词词表与情感词典改为 gzip 随包分发、加载时解压，安装体积变小。
- 运行时文件合计约 1.03MB，无单文件超过商店 256KB 上限。
- README 新增「依赖、权限与失败边界」章节，写清依赖与降级边界。

### 其他变更

- 包清单补齐仓库与问题反馈链接，并声明 DSH、Node 兼容范围。
- 主入口拆成两个文件，工具、提示词段、路由与行为逐字不变。
- 已知事项：本地推理依赖三方包，商店侧仍需人工供应链审查。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.0.1)

<details>
<summary>技术记录（原文，保留）</summary>

本版本为 **DSH STORE 上架契约合规版本**，不改变任何功能行为：

- manifest 补齐 repository / homepage / bugs，指向 canonical GitHub 仓库；
- 声明 DSH 兼容范围 dsh.engines.dsh = ">=0.1.1-rc.2"（Node 兼容沿用 engines.node）；
- 两个超出商店单文件上限（262144 字节）的数据文件改为 gzip 随包分发、加载时解压：
  tokenizer.json 439125 → 105433 字节；dutir_seven.json 382936 → 157713 字节；
- lib/index.js（299570 字节）拆分为 lib/index.js（166460）+ lib/core.js（123353）：
  仅移动声明与调整导入导出，16 个工具、2 个提示词段、5 条路由与全部行为逐字不变；
- README / README.en 补充「依赖、权限与失败边界」章节（运行时依赖、外部服务、权限边界、失败降级）。

验证：四套测试全绿；AST 扫描 0 语法错误、0 未定义引用；拆分冒烟 16 工具 / 2 段 / 5 路由 / 工具可调用。

</details>

---

## [4.0.0] - 2026-09-08

### 新增功能

- 新增系统提示词三档开关（关闭 / 精简 / 完整），下一轮对话生效。
- 段落结构新增「叙述」桶，四类段落合计正好等于总段数。

### 体验优化

- 风格画像二次调用走缓存：4834ms → 6ms（约 805 倍）。
- 原著锚段与句式骨架改为全书均匀取样，中后段样本不再缺失。
- 词表扫描 32.7→4.3ms，原型向量缓存 544→1ms。

### 问题修复

- 情感词不再误判：「特别高兴」「特别害怕」不被当否定词丢掉。
- 祈使句不再误伤「酒吧」「马上」「快乐」等普通词，句式分布回正。
- 情感曲线不再凭空补出全零的假平缓段。
- 设定列表不再永远显示人物卡，按类别正确取表。
- 精简报告不再显示「推荐容差 undefined%」，也不再谎报六维 μ=0。
- 章节定位统一：书名-01、书名 07、第一千零一章 都能对上。
- 组合情感标签（又爱又恨 / 哀怒交加 / 惊喜交加）恢复可达。
- 设定与钩子文本含 `$&` 时不再破坏文件。
- 工具不再出现「首次失败、重试成功」的随机故障。
- 已关闭的开关不再显示成「全部开启」，也不再谎报非净化模式已开启。

### 其他变更

- 统计口径变更会让旧缓存失效，分析、风格画像与语义索引首次调用时重建。
- 系统提示词默认「精简」，要完整说明请到侧边栏首页切到「完整」。
- 发布包不再打包 node_modules，体积从 47MB 降到约 17MB。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v4.0.0)

<details>
<summary>技术记录（原文，保留）</summary>

本次为**全量缺陷整修版本**。基于对 v3.9.5 的逐行审计（11 份报告、约 216 条问题），
按"致命缺陷 / 统计口径 / 死代码 / 性能 / 浏览器端 / 测试与发布"六组全部修复，
并追加完成原"已知限制"中的 4 项；四套自带测试由"假绿"升级为真实断言并全部通过。

### 一、修复统计

| 范围 | 负责范围 | 修复处数 |
|---|---|---|
| 致命缺陷组 | analysis.js / index.js / embedding.js / client.js | 17 |
| analysis.js + vibe.js + style-metrics.js | 统计口径 / 死代码 / 性能 / DUTIR | 28 |
| index.js | 口径 / 死代码 / 性能 | 41 |
| embedding.js + update-check.js | 索引缓存 / 语义引擎 / 更新检查 | 17 |
| client.js | 浏览器端缺陷 / 死代码 / 性能 | 33 |
| test/*.mjs + release.yml + SKILL.md | 测试加固 / CI / 文档 | 25 |
| 追加修复（第二轮） | vibe.js / analysis.js / index.js | 4 项 |
| 跨区域裁决 | prompts.js 语义对齐、版本号、收尾 | 5 |
| **新增功能** | 系统提示词三档开关（关闭/精简/完整） | index.js / client.js / prompts.js |
| **合计** | | **约 170 处** |

### 二、致命缺陷（会直接产出错误结果）

1. **情感否定把"别"当否定词**（analysis.js）：特别高兴/特别害怕 被整词丢弃。修后
   特别高兴 joy 0 → 1.5，别害怕 仍正确判为否定。
2. **祈使句判定误伤**（analysis.js）：裸 /吧/ 与硬词表无边界，酒吧/别人/马上/快乐/滚烫/莫大
   全被判祈使，导致句式分布与六维基线失真。修后误判归零，请坐/快睡吧/别走/站住 仍正确。
3. **情感曲线尾部伪造全零段**（analysis.js）：25 段文本 20 分段时出现 7 个 intensity=0 的
   "假平缓段"。修后 0 个。
4. **novel_settings 列表永远显示人物卡**（index.js）：按 category 取对应表。
5. **brief 报告输出"推荐容差 undefined%"并谎报 μ=0**（index.js）：空基线时走"测量不可用"分支。
6. **findChapter 子串回退读错章**（index.js）：findChapter("1") 不再命中第 10/11/12 章。
7. **章节号解析**（index.js）：书名-01 / 书名 07 / 第一千零一章 均可解析（1 / 7 / 1001）。
8. **嵌入降采样维度与落盘声明脱钩**（embedding.js）：非 512 维输入落盘后缓存被判损坏、
   每次全量重建。修后任意输入归一到 128 维且回读正常；落盘改用 MODEL_NAME / EMBED_DIM 常量。
9. **组合情感标签 3/7 永不命中**（analysis.js）：键序统一后"又爱又恨/哀怒交加/惊喜交加"可达。
10. **String.replace 替换串未转义**（index.js）：设定/钩子文本含 $& 时旧段被复制，改为函数式替换。
11. **baseline: null 违反输出 schema**（index.js）：改为空对象，避免宿主拒绝整次调用。
12. **数字口径两两配对**（index.js）：归一化后只对"同值不同写法"生成候选，并限 20 条。
13. **-0 触发宿主 lossless JSON 拒绝**（index.js / analysis.js）：输出统一过 cleanOutput、
    round() 归一化负零，工具不再"首次失败、重试成功"。
14. **浏览器端 rev 竞态**（client.js）：update-check 后台写入不再参与竞态计数，
    已关闭的开关不再被显示为"全部开启"。

### 三、统计口径（节选）

- 效价词表嵌套双计（悲痛欲绝 negWords 2 → 1）；隐性载体跨表/表内重叠双计（细雨 0.6 → 1）。
- implicit 单位混用（加权和与次数相加）：ambiguousRatio 0.27 → 0.13，另存 weightedTotal。
- topWords 未做否定过滤（害怕 count 2 → 1）。
- chapterDrift 改按章计算（meanEntropy 0 → 0.347，swinging 正确为 true；单章回退段级并标 basis）。
- 句长双口径对齐（10/24/40）；top 参数钳制（-1/0 → 返回最高频 1 条）。
- 截断采样口径统一（intensity 18.18 → 181.82，与单独分析一致）。
- "不太高兴"极性修正（joy 0.6 → 0）；弱副词不再覆盖强副词。
- 烛火 fragile 生效；"震惊"原型补映射（契约告警消失）。
- 单字词条（谜/抚）参与计分；容差 0/null 语义区分；留白指数量纲校准（112.5 → 93.75）。
- DUTIR 兜底由"仅二字组"改为 2–4 字最长优先 + 区间消费（3–4 字词命中 9/40 → 39/40，二字词无退化）。

### 四、死代码与无效代码

- 删除零调用函数：embedding.js 的 loadIndex / reset，analysis.js 的 matchAmbiguousCarriers /
  dutirEmotionOf；删除 semResolver 死分支、global 恒真分支、恒真/恒假条件多处。
- 删除未使用导入（writeFileSync / sep / statSync）、未使用变量（effective / now / ch）、
  未使用 catch 绑定、重复 engine 字面量、多余导出（embedding 导出精简为 13 个）。
- 修复 DUTIR 63% 词条不可达、单字词死词条、3 条不可达标签、无效兜底、恒真守卫等"看着没问题
  实则无效"的代码。

### 五、性能

- 词表扫描改单遍位图：4 万字 32.7ms → 4.3ms（7.6×，等价性 54 组 0 差异）。
- 语义结果命中路径回写缓存：第三次命中 934ms → 1ms。
- 六维测量缓存改为章序无关：style_report / style_check / new_chapter 互相命中。
- plot scan 预计算 plotKeywords；大纲模式不再全书读两遍；enabled=false 提前返回（300 章 26ms → 2ms）。
- GET /state 改异步遍历；densityOf 正则提升到模块级（127ms → 45ms）；原型向量缓存（544ms → 1ms）；
  嵌入张量改 subarray（8.24ms → 0.03ms）；失败负缓存（更新检查不再重复打 GitHub）。

### 六、浏览器端（client.js）

侧边栏入口挂载守卫与插入锚点、refresh 竞态、保存回写守卫、宿主错误信息透传、
saveFailed 清理、删除按钮条件、容差提示文案、工具计数与列表同源、useEffect 依赖、
observer 生命周期、createRoot 泄漏、setTimeout 清理等 33 处。

### 七、测试与发布流程

- 测试断言真实化：unit 14 → 20 条并落退出码；pattern 相似度检查真正生效；client 真正挂载 DOM；
  e2e 补 required/调用点断言、schema 校验器补 5 类宿主规则、状态隔离防回归、import apply 写盘路径、
  enabled=false 双行为、插件运行期告警即失败。
- release.yml：打包排除 node_modules（发布包体积 47MB → 约 17MB）；push（所有分支）与 PR 均跑测试，
  发布 job 用 needs: test 卡住；删除过时排除项。
- SKILL.md / prompts.js 补正"总开关 enabled=false"的准确语义（analysis 返回禁用桩、style_check 抛错）。

### 八、追加修复（第二轮，同日）

1. **题材联动门控补全**（vibe.js）：原门控只对噩梦轴生效，且用"累计归一化分"判定——通用信号
   （疑问句、雨、哈哈等）也会让 6 个轴白拿题材加成；另一侧有实词证据时反而漏给。现改为
   push 增 isEvidence 标记 + AXIS_EVIDENCE_WORDS 内容证据词表 + evidenceBase 门控。
   实测：纯标签 6/6 不联动；通用信号修前 6/6 白给 → 修后 0/6；有正文实词 6/6 联动；
   单提 1 词不触发、2 词起生效；各轴分数与修前逐位一致、无 NaN。
2. **情感词"套娃"重复计数**（analysis.js）：emotionOf 主词表改"最长匹配 + 区间消费"。
   实测：悲痛欲绝 sorrow 2 → 1、咬牙切齿 anger 2 → 1、特别悲痛欲绝 3 → 1.5；
   高兴/不太高兴/别害怕/副词强弱/否定/DUTIR 全部无回归。
3. **风格报告语义结果写回缓存 + 锚包全书等距抽样**（index.js）：
   - 语义隐性情感与歧义裁决结果写入分析缓存（含全书内容指纹），命中即复用。
     实测：第 1 次 4834ms → 第 2 次 6ms（约 805×），缓存文件含 semanticImplicit / semanticFp / implicitResolved。
   - 锚段与句式骨架改为全书等距抽样（旧版从开头顺序取）。实测 30 章书：锚段来源章 [1, 28, 14]，
     覆盖首章与中后段；条数契约（对话 2 / 心理 1 / 描写 2、骨架 4）不变。
4. **段落结构补"叙述"桶**（analysis.js + index.js）：新增 paragraphs.narrationOnly，
   使 dialogueOnly + psychologyOnly + mixed + narrationOnly === total 恒成立；
   output schema 同步新增该字段（严格模式），渲染改为"段落结构: 共 N 段（对话 X / 心理 Y / 混合 Z / 叙述 W）"。
   实测 61 段：60 混合 + 1 叙述 = 61。
5. **rawWriting 默认值三方不一致**（index.js）：featureEnabled() 对缺键一律返回 true，
   与 FEATURE_DEFAULTS.rawWriting = false 矛盾，导致 novel_sentence_config 工具在用户从未开启时
   谎报 rawWriting: true（UI 与提示词注入门控都按 false 处理）。实测：空状态由 true → false；
   显式开启 → true 且提示段注入 150 字符；再关闭 → false 且不注入；其余默认仍为 true。

### 九、新增功能：系统提示词三档开关（关闭 / 精简 / 完整）

侧边栏首页新增一个三档分段按钮，控制插件往系统提示词里注入多少内容（沿用 DSH 官方"动态 section"写法，
参照 yexi-by/dsh-unrestricted 与 masknull/dsh-session-prompt）：

| 档位 | 注入内容 | 实测长度 |
|---|---|---|
| 关闭 | 完全不注入（返回空串，DSH 自动丢弃该段） | 0 字符 |
| 精简（默认） | 一句话：有 novel_* 工具、详情见 novel-writing 技能 | 134 字符 |
| 完整 | 原 v3.9.5 的完整工作流说明（行为不变） | 2437 字符 |

- 档位保存在插件 state 文件（与其它开关同一份），GET/POST /api/dsh-novel-writer/state 读写；
  非法值一律忽略并回退"精简"；无 state 文件时默认"精简"。
- 组装提示词时实时读取，**改完下一轮对话即生效**，无需重启。
- 与"总开关 enabled"互不干扰：总开关管工具与句式分析，本开关只管系统提示词注入量。

### 十、行为变更与升级注意

1. **统计口径变更会导致旧缓存失效**：analysis 报告、风格画像、语义索引会在升级后首次调用时重建
   （语义索引因 chunkText 分块修正必然重建一次）。旧缓存文件不会被自动删除，只失效。
2. 插件版本号由 3.9.5 → 4.0.0，缓存键随之更新（PLUGIN_VERSION 取自 package.json）。
3. 发布包不再包含 node_modules（依赖按 README 说明自动安装）。
4. 题材联动、情感计数、段落结构三项的口径变化会让同一本书的新旧报告数值不完全可比，
   建议升级后重新生成一次基线。
5. **系统提示词默认档位为"精简"**：升级后每轮上下文里只多一行字（134 字符），不再是原来的 2437 字符；
   需要完整工作流说明的人，请在侧边栏首页把开关切到"完整"。

### 十一、已知限制（保留）

- 题材证据词表（AXIS_EVIDENCE_WORDS）为启发式，可能漏词或误命中，扩展只需改该表。
- 语义缓存的指纹不含模型/引擎版本；跨进程同时写同一本书的分析缓存时后写覆盖（原子 rename 不损坏）。
- 锚包按段落下标均匀抽样，长章节权重略高；骨架分类规则未动。
- narrationOnly 取"余项"口径（若坚持"仅全陈述句段"会破坏四类合计恒等式）。
- 引号内弱心理标记（明白/觉得）会把整句归为心理；isImperative 每句重建正则（微秒级）。

### 十二、验证结果

- 四套测试：unit 20/0（exit 0）、pattern ALL PASSED（exit 0）、client CLIENT OK（exit 0）、
  e2e ALL E2E TESTS PASSED（exit 0）。
- AST 全量静态扫描：0 语法错误、0 未定义引用；死代码项 44 → 22（剩余为跨文件使用的导出）。
- 针对性探针：原 13 项回归全过 + 追加 4 项前后对比全过（门控矩阵 6/6、嵌套双计 2→1、
  缓存 805×、锚段覆盖首章与中后段、narrationOnly 恒等式成立）。
- 系统提示词三档开关：实测 off=0 字符 / brief=134 / full=2437（与旧版逐字节一致）；
  GET 与 POST /state 读写正常，非法值被忽略；切换后 section 立即生效；client-test 真实挂载面板通过。
- 改动范围：16 个文件（lib 10 + 测试 4 + release.yml + SKILL.md + package.json + cordis.patch.yml）
  + 新增 CHANGELOG.md；node_modules 未改动；文件总数与 v3.9.5 一致（1234 + CHANGELOG）。

### 十三、审计与修复报告索引

F:\doment\_audit\ 下 11 份审计报告 + 7 份修复报告：
analysis-1/2.md、embedding.md、index-1/2/3/4.md、client-1/2.md、cross.md、tests.md、
fix-A-analysis.md、fix-B-index.md、fix-C-embedding.md、fix-D-client.md、fix-E-tests.md、
fix-P-A.md、fix-P-B.md。

</details>

---

## [3.9.5] - 2026-09-06

### 体验优化

- 重复意象不再双计，连续感叹号算一句，占比与次数不再混算。
- 缓存键纳入参数、指纹改用内容哈希，改参数不再错用旧缓存。

### 问题修复

- 句式分析关闭分支不再显示「undefined 字」，设定参数不再被误拒。
- 上炷香、上两炷香这类仪式用词现在能检出。
- 导入改名不再产生重复章号，摘要删除不再假成功。
- UTF-16（含纯 ASCII）文件的编码探测顺序修正。
- 面板加载与保存后的状态竞态修复，重建不再泄漏。

### 其他变更

- GitHub Actions 自动完成测试、npm 发布与打包 zip。
- 新增 CHANGELOG.md，完整修复明细可在仓库查看。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.9.5)

---

## [3.9.1] - 2026-09-04

### 体验优化

- `brief=true` 只返回一行简报，省略六维与锚包数据，真正省 token。
- 简报六维按固定顺序输出中文维度标签，与完整报告口径一致。

### 问题修复

- 单章分析不再越界：只读本章文本，其他章节的意象不混进报告。
- 旧的越界缓存自动删除重算并写回，不再每次命中都重算。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.9.1)

---

## [3.9.0] - 2026-09-01

### 体验优化

- 分析缓存命中不再读全量正文，书库统计走 30 秒指纹缓存。
- 长篇题材词统计限 20 万字并头中尾抽样，更快也更准。
- 侧边栏多组功能可同时展开，句式分析开关移到分组外。

### 问题修复

- 锚包、句式骨架与情感指标真正进入模型可见文本，不再隐身。
- 导入撞章号自动取空闲章号，`.markdown` 重名不再丢扩展名。
- 导入时未分类文件计入跳过清单，不再静默丢弃。
- 找不到作品时提示可用 novel_books 查看，不再含糊报错。
- 语义模型加载失败不再一律显示「模型加载失败」，能看到真实原因。
- 改名、最近书库与字数统计对齐，截断行不再算进正文。
- 风格容差越界取值钳制到合法区间，非法键直接丢弃。

### 其他变更

- 配置写回接口请求体上限 16KB → 1MB，超限返回 413。
- 打包排除测试残留文件，CI 产物 zip 不再混入测试脚本。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.9.0)

---

## [3.8.0] - 2026-08-29

### 新增功能

- 风格报告新增原著锚段：自动抽取 4 段对话、心理与描写原文。
- 同时给出 4 条 20~45 字代表性句式骨架，标注陈述、对话、疑问、心理。
- 风格自检跑偏时附 2 段原著锚段，并建议逐句对照修正而非整章重写。
- 建章时自动注入锚段与骨架，提醒照原文味道写，数字只用来校验。

### 体验优化

- 锚包复用已读文本，大书不再为一次分析重复读两遍全书。

### 其他变更

- 提示词与技能说明写入锚包写作与对照修正流程。
- 升级后锚包缓存自动重建，抽取逻辑以新版为准。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.8.0)

---

## [3.7.1] - 2026-08-29

### 新增功能

- 建章时自动附上全书六维风格基线摘要，不必先手动跑风格报告。
- 同时附上流程提醒：动笔前对照基线，写完必须自检。

### 体验优化

- 功能开关收回到二级设置页，主面板不再重复展示。

### 问题修复

- 修复风格自检、风格报告与建章返回值含 undefined 键或 -0 被宿主拒绝的问题。

### 其他变更

- 续写流程改为强制对照基线：先读基线再动笔，写完按偏差修正。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.7.1)

---

## [3.7.0] - 2026-08-24

### 问题修复

- 修复风格设置在宿主下读取与修改全部失败的问题，未设置时返回空对象。
- 修复更新检查把 3.7.0 剥成 3、更新提示永远不出现的问题。
- 修复全新环境读取状态接口报 500、连带宿主出错的问题。
- 修复一键关掉全部插件开关后锁死 AI 通道的问题。
- 修复「书名-01-标题」这类导入文件名取不到章标题的问题。
- 修复情感识别重叠窗口漏检、弱词污染干净文本的问题。
- 修复统计里词表重复计分、情感趋势被伪造的问题。
- 修复基线页在特定语言环境下必定崩溃的问题。

### 体验优化

- 切换报告与刷新页面更稳，不再错乱或卡在保存状态。
- 改创作设定未保存时先确认，避免误丢输入。
- 功能入口集中到主面板，少绕一层。

### 其他变更

- 发布流程补全工作流权限与 npm 发布步骤。
- 文档与技能说明同步更新。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.7.0)

---

## [3.6.0] - 2026-08-24

### 问题修复

- 修复《书名》与章号写在同一行时识别不到书名的问题，同书章节正确归位。
- 修复快速切换报告时内容错乱的问题，请求编号真正提到模块层。
- 修复「第1章」与「第01章」被当成两章重复计数的问题。
- 修复句末闭合引号被切成孤儿引号句的问题。
- 修复情感曲线尾部被裁掉、段数与约定不符的问题。
- 修复只看伏笔列表也会写盘的问题。
- 修复插件设置可能被关到自锁的问题。

### 体验优化

- 网文信号词表剥离 ★ 标记，风格轴统计恢复有效。
- 情感词按最长匹配并去重，开心、紧张不再被判成悲伤。
- 动作词表去掉 8 个非动词，重要、系统、软件不再算作动作。
- 第一人称按最长匹配，「我们」不再被拆成两处重复计数。
- 换行排版的长文不再被当成一句话，留白比例不再虚高。
- 统计前剔除 Markdown 标题，句数与词汇不再被标题污染。

### 其他变更

- 界面文案与 i18n 补全，无缺失无重复。
- 版本升级后旧分析缓存自动作废，统计口径以新版为准。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.6.0)

---

## [3.5.0] - 2026-08-24

### 问题修复

- 状态、设定、伏笔、摘要与缓存改为原子写入，崩溃不再留下半截文件。
- 建章时显式章号已存在会直接拒绝，不再静默覆盖旧稿。
- 修复 UTF-16 端序判断错误导致整篇乱码的问题。
- 打开目录改为参数直调，路径含特殊字符也无法注入命令。
- 批量导入重名文件自动加后缀，不再互相覆盖。
- 修复空壳目录清理会连用户手写内容一起删掉的问题。
- 修复衔接、OOC、大纲三种哨兵模式被宿主校验拦截、实际用不了的问题。
- 修复人物延续检测读错数据源、角色断线不报的问题。
- 修复语义距离检测是死代码、从未真正推理的问题。
- 关闭工具时给出明确提示，不再静默失败。
- 修复伏笔表缺字段或含垃圾条目时崩溃的问题。
- 修复连续换行被算成一句、句数严重偏低的问题。
- 修复 Markdown 标题混进句子统计的问题。
- 修复「生气勃勃」被判成愤怒、情感词按短词匹配的问题。
- 修复「他说」「我又」被当成角色名的问题。
- 修复题材判断被「性格」「可爱」这类单字词误触发的问题。

### 体验优化

- 动作统计更准：句末动词不再漏检，「走出去」合并为一个动作。
- 语义缓存在换模型或换维度时自动作废，不再给出旧结果。
- 分析内存占用降约三倍，长书跑统计不再吃满内存。
- 界面补齐文案与 i18n，保存失败时能直接看到提示。
- 快速切换报告时新增竞态守卫，页面不再错乱。

### 其他变更

- 依赖改为如实声明，语义引擎所需包随安装自动装好。
- CI 打包的 zip 现在含依赖，从 Release 下载即可直接用语义引擎。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.5.0)

---

## [3.2.0] - 2026-08-23

### 新增功能

- 连贯性审计新增三种哨兵模式：衔接、角色 OOC 与大纲走偏，各自给出章号引用。
- 主面板新增写作统计卡：每本章数、总字数与近 7 天活跃字数。
- 主面板新增体验演示，用内置示例章节直接跑一遍六维基线。

### 体验优化

- 风格报告与分析支持精简模式，只返回一句话结论。
- 主面板可查看报告历史，直接读取历次分析与风格结果。
- 原创设定入口移到主面板，找起来更直观。
- 报错提示附带解决步骤，例如作品未找到时先查书库。
- 工具说明精简，每次对话少约 229 tokens。

### 问题修复

- 修复打开报告历史会卡死的问题。
- 修复衔接、OOC、大纲模式输出声明缺失、被宿主拦截的问题。
- 修复钩子记录乱序时会比对到错误章节的问题。

### 其他变更

- 新增 GitHub Actions 发布流程：手动触发或推送 tag 自动打包发布。
- 发布包不再包含测试目录、本地配置等多余文件。
- 运行环境要求 Node ≥ 22.3。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.2.0)

---

## [3.1.1] - 2026-08-23

### 问题修复

- 删除某本书的原创设定不再连带清掉其他书，只删你选中的那本。
- 删除后只剩模板骨架的创作资料文件夹自动清掉，有内容的目录保留。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.1.1)

---

## [3.1.0] - 2026-08-23

### 新增功能

- 新增原创模式：每本书可设世界观、角色、禁忌、主线目的、题材与额外要求。
- 还没建目录的新书也能先配设定，保存即自动生成创作资料。
- 新增工具 novel_outline：统一管创作设定、人物、大纲、钩子与状态卡。
- 每章写完回填结尾钩子，下次开写会自动列出漏填的章节。
- 动笔前先读状态卡与大纲，剧情不割裂。
- 写作批次随篇幅自动升档：短篇 10 章、中篇 20、长篇 30。

### 体验优化

- 侧边栏改设定即同步创作资料，删设定会自动移除对应段落。
- 创作资料目录不会被当成作品列出来。
- 角色设定会同步进人物文件，模型读人物就能看到你的预设。

### 问题修复

- 修复对话被静默搞挂：空的内容片段不再注入会话。
- 重新初始化不再覆盖你手写的设定段落。
- 章节标题、钩子与人物描述里的换行不再能伪造条目或绕过检查。
- 重复补纲不再崩溃，直接提示「已在纲」。

### 其他变更

- 工具数 15 → 16，参数契约与书库格式不变。
- 16 个工具的参数全部符合平台单值类型规则。
- 要求 Node ≥ 22.3。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.1.0)

---

## [3.0.0] - 2026-08-22

### 新增功能

- 新增文笔六维：句法复杂度、修饰密度、抽象度、动作密度、不确定性、留白。
- 风格报告新增六维基线带，按章节给出均值与波动范围。
- 风格自检给出每维偏差百分比，标出带内、临界与出带。
- 每维自动给出推荐容差，取原著波动的 1.5 倍，不必手填。
- 侧边栏可逐维自定义上下浮动范围，留空即用推荐值。
- 面板会检查 GitHub 更新，24 小时缓存、静默提示新版本。

### 体验优化

- 风格基线页换成卡片布局，每维配图标，输入框更顺手。
- 关键样式改为内联，你自己的环境注入 CSS 也不会错位。
- 保存与恢复有即时反馈，标题与面包屑一并修正。

### 问题修复

- 只自定义部分维度时，其余维度回落到全书推荐值，不再忽宽忽窄。
- 留白指数不再虚高，情态动词与感官词的误判一并修掉。
- 跑测试不再改写你自己的配置。

### 其他变更

- 基线只管写法，题材、情节与人物完全自由。
- 大书分析靠指纹缓存与并行读取，耗时降到毫秒级。
- 工具数仍为 15，参数契约与数据格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v3.0.0)

---

## [2.6.5] - 2026-08-22

### 问题修复

- 主面板开关计数漏算网文信号，显示「4 开」的问题修好。
- 连续关掉几个开关时，先前关掉的开关不再自己变回开。

### 其他变更

- 工具数仍为 15，文档与数据不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.6.5)

---

## [2.6.0] - 2026-08-21

### 体验优化

- 改一章只重算这一章的向量，几分钟的分析缩到几秒。
- 索引文件体积压到约十分之一，旧缓存自动兼容不用重建。
- 大书的氛围统计从秒级降到毫秒级。
- 语义检索结果标出具体章节，不再一律显示「全书」。
- 主面板显示数据目录占用与语义引擎状态。
- 11 处英文报错改为中文，出问题看得懂。
- 风格报告与风格自检复用全书分析缓存，不再每次重算。
- 5 个低频工具的描述瘦身，每轮请求省一点 token。

### 问题修复

- Node 低于 22.3 时自动回退纯 JSON 缓存，插件照常加载。
- 增量更新时某段向量失败只丢那一段，不会串位。
- 章节识别更准：Markdown 标题、序章、楔子、番外、全角数字都认。
- 对话长句不再被当成章节标题，短章节也不再被吞掉。
- 从 PDF 或网页复制的单行超长文本会切段，不再丢信息。
- 面板的占用与引擎状态不再显示「未知」。

### 其他变更

- 要求 Node ≥ 22.3；更低版本仍可运行，只是缓存退回纯 JSON。
- 工具数仍为 15，功能行为与数据格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.6.0)

---

## [2.5.5] - 2026-08-21

### 问题修复

- 荒诞吐槽文的「笑」不再判成温馨治愈，恐怖文的悲伤不再压过恐惧。
- 章节改动后旧索引会自动重建，语义对比不再静默失效。
- 首次语义检索不再全 0 分：查询与索引维度不匹配已修好。
- 超长或纯空白的检索请求不再报错，长文本按模型上限截断。
- 单字规则误判修掉：战战兢兢、抹杀、心血这类词不再被算错。
- 氛围光谱改为显示全部 12 轴，不再只给前 8 轴。
- 提一句恐怖不再被强拉成噩梦感，反差信号要真有动作才计。

### 体验优化

- 语义风格距离改为全书等距抽样，开头不再独占样本。
- 语义距离结果加了缓存，第二次调用由 2.8 秒降到近乎瞬回。
- 报告新增判别度提示：两轴太接近时提醒别急着贴标签。

### 其他变更

- 设定说明里的「四张表」统一更正为五张表。
- 文案与示例中的敏感词统一中性化，检测词表本身不变。
- 工具数仍为 15，接口与数据不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.5.5)

---

## [2.5.0] - 2026-08-21

### 新增功能

- 新增工具 novel_style_report：一页六组测量数据，不下结论。
- 氛围光谱扩到 12 轴，新增文艺唯美与情欲暧昧两个方向。
- 新增网文信号：动作与套路词按 12 轴加权，能认出豪门、系统流、玄幻等。
- 大模型的风格判断可回传存盘，续写时按它保持一致。

### 体验优化

- 主面板功能开关从 7 个并为 4 个，另加一个非净化危险开关。
- 14 个工具开关收成三组折叠，组头显示数量与已关标记。
- 文案改成大白话，比如搜「压抑」也能找到没写这词的段落。

### 问题修复

- 氛围结论与最强轴互相矛盾的问题修好，结论改由模型给。
- 悬疑轴恒为 0 修好：疑问句占比改为直接从正文统计。
- 单字匹配过宽导致的误判减少，血、尸、死等改为双字。
- 荒诞文偶发的情绪误判收窄，权重与触发条件一并收紧。

### 其他变更

- 工具数 14 → 15，参数契约与书库格式不变。
- 中英文档与工具描述同步到本版。
- 测量零 token，全靠本地规则与词表统计。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.5.0)

---

## [2.0.2] - 2026-08-18

### 问题修复

- 语义风格对比的缓存改为按章独立，检查一章不再误用别的章的索引。
- 目标章或基准章没有段落时，语义对比不再报错，改为说明样本不足。

### 其他变更

- 语义引擎仍为本地运行，不消耗 token。
- 文档与依赖不变，工具数仍为 14。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.0.2)

---

## [2.0.0] - 2026-08-18

### 新增功能

- 新增第 14 个工具 novel_semantic_search：用自然语言找段落，内置中文语义模型，全程本地推理不耗 token。
- 新增非净化模式：按原文直白程度续写，主页可开，带确认弹窗与承诺输入三重防误触。
- 新增语义增强三级开关：语义检索、风格、隐性意象可分别控制，总开关优先。
- 面板重做：开关卡片化入口、二级与三级页、数据项下方显示真实存储路径并可打开文件夹。

### 体验优化

- 语义模型懒加载，不使用时零内存，首次真正检索才加载。
- 向量按书落盘，首次建索引后重复检索秒开。
- 14 个工具开关与 8 个功能开关全部真实生效，关即拒绝或裁剪，开即恢复。

### 问题修复

- 修掉语义检索返回值格式不符导致宿主进程崩溃的致命问题。
- 修掉批量推理内存泄漏：一千句由新增 50MB 降到 9MB。
- 修掉打开文件夹、复制路径、刷新三个按钮点了没反应。

### 其他变更

- 发布包瘦身：移除 node_modules 与死代码，依赖收敛为语义所需两项，不再安装原生模块。
- 安装修复：补登记缺失依赖并修正模型路径定位，npm 安装后语义引擎可用。
- 工具数 13 → 14（新增 novel_semantic_search）；书库格式不变。
- README 与 SKILL 同步升级。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v2.0.0)

---

## [1.6.0] - 2026-08-18

### 新增功能

- 新增情感量化：每 100 字切窗算效价，输出波动、趋势与矛盾指数三个指标。
- 新增隐性意象识别（雨、黄昏、背影等），与显性情感对比可检出强颜欢笑。
- 新增情感复杂度评分（高/中/低）与复合情感共现统计，如悲喜交加。
- 新增情感量化开关，默认开启，关闭后不再输出量化块。

### 体验优化

- 指导模型读数字：矛盾指数高时不可平滑，趋势向下按滑向低谷处理，复杂情感禁贴单标签。

### 问题修复

- 修掉没有情感词时复杂度无值，现在恒有兜底等级。
- 修掉分章数据为空时不回退全书聚合。

### 其他变更

- 量化全为规则计算、零 token：把全文换成数字序列，模型不必通读原文。
- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v1.6.0)

---

## [1.5.0] - 2026-08-18

### 新增功能

- 情感分析区分强情绪词与感官刺激词，刺激/战斗/恐怖密度超标时置信度标为低。
- 情感结果新增干净主情绪、置信度、污染警告、AI 指令与污染明细。
- 新增情感净化预警与题材流派检测两个开关，面板可调且真实生效。
- 题材与流派出现少于 5 次时直接省略，零星噪音不再显示。

### 体验优化

- 污染预警时提示先抽查 2-3 段原文复核情感，结论要同时给插件预警与复核意见。
- 开关参数写进工具说明，模型可直接读写功能开关。

### 问题修复

- 修掉泛化词误判题材：怪谈不再因「不能」、无限流不再因「空间」、克苏鲁不再因「理智」命中。
- 修掉题材识别没受开关控制：关闭后不再输出题材与流派。

### 其他变更

- 关闭情感净化预警时，缓存命中的结果同样裁剪掉新字段。
- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v1.5.0)

---

## [1.0.1] - 2026-08-16

### 新增功能

- 内置中式语用规范：中式称谓与焚香跪拜，并禁西式客套、点烛与礼拜。
- 登记中式世界观时按关键词自动带规范，与欧式的自动注入一致。
- 中式书里出现教堂、蜡烛、礼拜会被标为语用冲突，建议改庙/寺与焚香。

### 问题修复

- 修掉文化判断被误判为未知：改按关键词加自动识别组合判断。

### 其他变更

- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v1.0.1)

---

## [1.0.0] - 2026-08-16

### 新增功能

- 世界观表新增说话方式规范：称谓、客套禁词、仪式句式与语气可分别登记。
- 文化基准含西方时自动带默认欧式语用规范，不用逐条手填。
- 连贯性检查新增语用扫描：客套、仪式、称谓三类冲突候选，各附建议替换词。

### 体验优化

- 续写提示词新增语用一致性检查步骤，先查称呼与语气再动笔。

### 问题修复

- 修掉仪式正则存盘后丢失，扫描时不再空匹配。
- 修掉语用规范被旧条目盖住：改取最近一条带规范的条目。

### 其他变更

- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v1.0.0)

---

## [0.9.0] - 2026-08-16

### 新增功能

- 设定表新增第五张表「世界观/用语规范」，可按文化基准登记禁用词与替代词。
- 新增 detect 动作：扫全书自动判断文化基准（西方/东方/混合/未知）并列出依据词。
- 连贯性检查新增用语扫描：命中禁用词时给出候选位置与建议替换词。

### 体验优化

- 续写提示词新增世界观一致性检查步骤，动笔前先对照用语规范。
- 未登记基准时按欧式默认扫描，并提示先跑 detect 再写。

### 问题修复

- 修掉新书库没有设定文件时读取设定直接报错（漏了世界观字段）。

### 其他变更

- README 拆成中英双版本，顶部可切换语言。
- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.9.0)

---

## [0.8.1] - 2026-08-16

### 其他变更

- 无用户可见变化（仅内部整理）
- 工具数 13、参数契约与书库格式不变。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.8.1)

---

## [0.8.0] - 2026-08-16

### 新增功能

- 新增设定管理：人物、地点、道具、时间线四张表，可增删改查与候选扫描。
- 新增章节摘要：每章存 200-500 字摘要加关键事件与关键设定。
- 新增连贯性审计：对照设定表扫全书，列出数字口径、人物缺场等疑点。
- 新增细节密度指标：动作、物件与五类感官词的千字密度，进分析与自检。
- 伏笔登记升级为字段化，并新增扫描动作自动更新提及记录。

### 体验优化

- 分析结果统一存进一个数据目录，按用途分成五个子目录。
- 面板新增刷新按钮，路径未知时打开与复制按钮不再禁用。

### 问题修复

- 修复路径永远显示兜底模板的问题，配置为空时改读上次用过的位置。
- 审计的数字口径误报连修两轮，最后只剩真实疑点。
- 审计报告改为单文件覆盖，不会随次数无限增长。

### 其他变更

- 工具数增至 13 个。
- 旧伏笔文件会在首次使用时自动迁移到新目录。
- 已知边界：设定表还没有用语风格维度，欧式背景仍可能混入中式说法。
- 已知边界：数字口径的修复要重启插件才生效。
- 已知边界：审计偏事后统计，还不能在动笔前约束写作。
- 已知边界：分析报告按哈希命名，暂时没有按书与章节浏览的视图。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.8.0)

---

## [0.7.0] - 2026-08-16

### 新增功能

- 10 个工具各有独立开关，都收进侧边栏「写作助手功能」面板，默认全开。
- 关掉某个工具后，AI 再调用会收到明确提示，不会默默失败。
- 每个开关下带中英文说明，鼠标悬停可看完整解释。
- 面板显示伏笔文件的真实位置，可一键打开文件夹或复制路径。
- 开关控制工具升级：可一次批量改多个开关，并返回全部状态。

### 体验优化

- 侧边栏入口、面板与横幅统一更名为「写作助手功能」，设置页卡片同步。

### 问题修复

- 修复部分环境下插件启动即崩溃的问题。
- 修复伏笔条目带空字段时工具调用报错的问题。

### 其他变更

- 工具数仍为 10 个，本版只改开关与界面。
- 已知问题：部分环境里伏笔路径显示兜底模板，打开与复制按钮不可用。
- 已知问题：面板只在打开页面时读一次路径，伏笔操作后不自动刷新。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.7.0)

---

## [0.6.0] - 2026-08-16

### 新增功能

- 新增风格自检：任意一章与全书其余部分对比，给出相似度与偏差清单。
- 新增伏笔登记表：登记、修改、标记回收、删除，都存在书库根部。

### 体验优化

- 关键词支持三字组，长词和固定搭配统计更准。
- 情感曲线粒度可调，按章的长短自己定分段数。
- 祈使句与环境描写的识别范围扩大，分类更少漏判。
- 分析结果自动缓存，重复问同一章不再重算。
- 批量导入预览会标出疑似同一本书的分组。

### 问题修复

- 修复人名被拆碎：现在能认出「某某说」「某某小姐」这类写法。
- 情感统计去噪：单字搭配、否定句与副词距离都不再计错。
- 修复分段：只在末尾带空行的文本不再被并成一段。

### 其他变更

- 本版共 10 个工具，新增风格自检与伏笔登记表。
- 局域网内使用要在配置里打开 allowLanState，默认只放行本机。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.6.0)

---

## [0.5.0] - 2026-08-16

### 新增功能

- 深度句式分析与批量导入合并到一个版本，装一次就齐。
- 句式分析覆盖九类句式与排列规律，还给出逐章压缩的节奏序列。
- 情感曲线、句长节奏、段落结构、风格指纹与例句都保留，并附节奏建议。
- 批量导入支持预览、执行、强制归并、指定文件与递归子文件夹。

### 体验优化

- 开关收进一个面板：总开关加自动分析子开关，顶部有状态横幅。
- 设置页卡片改为只读状态加跳转按钮，两处配置不再打架。
- 句式分析默认开启，装好即可用。

### 其他变更

- 工具数 8 个。
- 兼容上一版的配置文件，升级后原有开关状态继续沿用。
- 句式模式只作节奏参考，不套模板；写得僵硬时优先自然表达。
- 没有 Web 服务的运行方式也能加载。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.5.0)

---

## [0.4.0] - 2026-08-16

### 新增功能

- 新增批量导入：整个文件夹的稿件一次扫进来，按书名自动分组。
- 导入前先预览分组，确认后再写入，异名同书可以强制合并。
- 支持递归子文件夹、只导入指定文件、复制或移动原稿。
- 新增句式模式仿写：七类句式的高频组合与逐章排列序列，贴近原文节奏。

### 体验优化

- 设置页新增句式仿写卡片，勾选即写入配置并生效，不用重启。
- 句式仿写默认关闭，需要时在设置里打开。

### 其他变更

- 本版共 7 个工具，含新增的批量导入与句式仿写。
- 没有 Web 服务的运行方式下也能正常加载，不会缺注入就失败。
- 自带覆盖引擎与界面契约的测试。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.4.0)

---

## [0.3.0] - 2026-08-16

### 新增功能

- 新增句式模式分析：统计九类句式占比与排列规律，看清一本书的行文节奏。
- 同时给出句长节奏、段落结构与风格指纹，续写时有据可依。
- 主观情感分析：算出主导情绪、情感曲线与主观性指数。
- 侧边栏新增句式分析面板：总开关加自动分析开关，刷新后仍记得。
- 新增开关控制工具，AI 能查看和修改开关，与面板双向同步。

### 其他变更

- 工具数增至 7 个。
- 宿主端零第三方依赖，浏览器端只用界面自带的 react。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.3.0)

---

## [0.2.0] - 2026-08-16

### 新增功能

- 章节库管理：列出作品、查看章节、按章阅读，全程在对话里完成。
- 关键词分析：统计中文词组与英文词，看出一本书的用词习惯。
- 续写辅助：一句话新建下一章，不用手工对章号和文件名。
- 章号自动识别：标题任意位置的「第一章」「第 30 章」都能认。
- 编码自动探测：UTF-8、UTF-16 LE/BE、GBK 稿件都能直接读。

### 其他变更

- 本版共 4 个工具，覆盖章节库、关键词、续写与编码识别。
- 宿主端零第三方依赖，只用 Node 内置模块。

[GitHub Release](https://github.com/siweina/dsh-novel-writer/releases/tag/v0.2.0)

---

