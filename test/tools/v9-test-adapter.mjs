/**
 * Test-only adapter for legacy regression case names.
 *
 * Every call is dispatched to the real v9 orthogonal tool; no legacy tool is
 * registered and no production behavior is emulated here.
 */
export function installV9TestAliases(defs) {
  const routes = {
    novel_books: ["novel_library", (args) => ({ ...args, action: "books" })],
    novel_chapters: ["novel_library", (args) => ({ ...args, action: "chapters" })],
    novel_read: ["novel_library", (args) => ({ ...args, action: "read" })],
    novel_import: ["novel_library", (args) => ({ ...args, action: "import" })],
    novel_delete_book: ["novel_library", (args) => {
      const { action, ...rest } = args;
      return { ...rest, action: "delete", deleteAction: action ?? "preview" };
    }],
    novel_chapter_brief: ["novel_brief", (args) => ({ ...args })],
    novel_new_chapter: ["novel_write", (args) => ({ ...args, mode: "chapter" })],
    novel_draft: ["novel_write", (args) => {
      const { action: _action, ...rest } = args;
      return { ...rest, mode: "draft" };
    }],
    novel_fix_plan: ["novel_review", (args) => ({ ...args, action: args.action ?? "plan" })],
    novel_style_check: ["novel_review", (args) => ({ ...args, action: "check" })],
    novel_continuity_check: ["novel_review", (args) => ({ ...args, action: "continuity" })],
    novel_style_report: ["novel_style", (args) => ({ ...args, action: "profile" })],
    novel_sentence_analysis: ["novel_style", (args) => ({ ...args, action: "analyze" })],
    novel_settings: ["novel_bible", (args) => ({ ...args, section: "settings" })],
    novel_outline: ["novel_bible", (args) => ({ ...args, section: "outline" })],
    novel_lexicon: ["novel_bible", (args) => ({ ...args, section: "lexicon" })],
    novel_summary: ["novel_bible", (args) => ({ ...args, section: "summary" })],
    novel_semantic_search: ["novel_search", (args) => ({ ...args })],
    novel_sentence_config: ["novel_system", (args) => {
      const { action, ...rest } = args;
      return { ...rest, action: "config", configAction: action ?? "get" };
    }],
    novel_diagnose: ["novel_system", (args) => {
      const { action, ...rest } = args;
      return { ...rest, action: "diagnose", diagnoseAction: action ?? "report" };
    }]
  };

  for (const [legacyName, [toolName, mapArgs]] of Object.entries(routes)) {
    const target = defs[toolName];
    if (!target) continue;
    const output = target.output && typeof target.output === "object"
      ? {
          ...target.output,
          ...(typeof target.output.render === "function"
            ? { render: (args, value) => target.output.render(mapArgs(args ?? {}), value) }
            : {})
        }
      : target.output;
    Object.defineProperty(defs, legacyName, {
      configurable: true,
      enumerable: true,
      writable: true,
      value: {
        ...target,
        name: legacyName,
        output,
        execute: (args, exec) => target.execute(mapArgs(args ?? {}), exec)
      }
    });
  }
  return defs;
}
