/**
 * lib/manifest.js —— 零依赖纯声明式清单模块（单一事实源）。
 *
 * 约定：本模块严禁导入项目内任何其他模块，避免与 core.js / bookdelete.js / diagnose.js
 * 之间出现循环依赖；所有导出均为冻结的只读数据结构。
 */

/** 全量 MCP 工具名称清单（v9.0.0 正交领域工具，顺序冻结，共 9 项）。 */
export const ALL_TOOLS = Object.freeze([
  "novel_library", "novel_brief", "novel_write", "novel_review", "novel_style",
  "novel_bible", "novel_plot", "novel_search", "novel_system"
]);

/** 工具英文名 → 面板/诊断用中文短标签。 */
export const TOOL_LABELS = Object.freeze({
  novel_library: "书库与章节",
  novel_brief: "开写包",
  novel_write: "正文写入",
  novel_review: "质检与改稿台",
  novel_style: "文风画像",
  novel_bible: "创作资料库",
  novel_plot: "伏笔与结构图",
  novel_search: "语义检索",
  novel_system: "系统与诊断"
});

/** 永远可见、不允许在配置里被关闭的工具清单（配置与诊断入口）。 */
export const ALWAYS_VISIBLE_TOOLS = Object.freeze(["novel_system"]);

/**
 * `.novel-writer/` 下**平铺按书命名**的数据子目录白名单（精确 9 项，用于按书删除）。
 * 注意：`trash/`（回收站）、`drafts/`（按书独立子目录，由按书删除单独登记为 data:drafts）
 * 与书库级共享目录不进入本表。
 */
export const BOOK_DATA_SUBDIRS = Object.freeze([
  "analysis", "audits", "baseline", "embedding", "lexicon", "plots", "settings", "style-reports", "summaries"
]);

/** 平铺按书数据子目录 → 中文短标签（用于按书删除预览与报告）。 */
export const BOOK_DATA_SUBDIR_LABELS = Object.freeze({
  analysis: "分析缓存",
  audits: "改稿/审计报告",
  baseline: "风格基线",
  embedding: "语义索引缓存",
  lexicon: "必用词表（本书）",
  plots: "伏笔登记",
  settings: "设定表",
  "style-reports": "风格画像",
  summaries: "章节摘要"
});

/** 诊断模块预期检查的 `.novel-writer/` 下一层数据子目录清单（11 项，含 drafts 与 packs）。 */
export const DIAGNOSE_DATA_SUBDIRS = Object.freeze([
  "analysis", "audits", "baseline", "drafts", "embedding", "lexicon", "packs", "plots", "settings", "style-reports", "summaries"
]);
