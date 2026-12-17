# 📚 dsh-novel-writer — an on-device writing workstation for novel writers

English | [中文](./README.md)

[![npm version](https://img.shields.io/npm/v/dsh-novel-writer.svg?style=flat-square&color=blue)](https://www.npmjs.com/package/dsh-novel-writer)
[![npm downloads](https://img.shields.io/npm/dm/dsh-novel-writer.svg?style=flat-square&color=green)](https://www.npmjs.com/package/dsh-novel-writer)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.13-339933.svg)](https://nodejs.org)
[![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.1.1--rc.2-4b8bbe.svg)](https://github.com/deepseek-ai/deepseek-harness)
[![GitHub stars](https://img.shields.io/github/stars/siweina/dsh-novel-writer.svg?style=flat-square&color=orange)](https://github.com/siweina/dsh-novel-writer/stargazers)

**v9.0 architecture: 9 orthogonal domain tools covering the full loop — gather context → write → measure → revise and audit → maintain story state → diagnose and clean up.**
Ships with a bundled 24 MB Chinese semantic model (`bge-small-zh-v1.5`, local WASM inference): **zero API cost, manuscripts never leave the machine, measurement and guidance without ghostwriting**.
Built for **DeepSeek Harness (DSH)**, with a built-in **stdio MCP server**, **standalone Web UI (`--ui`)**, and **Antigravity Sidecar Aux Pane plugin**.

[Website](https://siweina.github.io/dsh-novel-writer/) · [Technical docs (9 tools)](https://siweina.github.io/dsh-novel-writer/tools/) · [Core capabilities](#core-capabilities) · [Install & quick start](#install--quick-start) · [v8.4 → v9.0 migration](#v84--v90-tool-migration-22--9) · [MCP server](#mcp-server-outside-dsh) · [Architecture](ARCHITECTURE.md) · [Changelog](./CHANGELOG.md)

> **Module map & build boundaries**: see [`ARCHITECTURE.md`](ARCHITECTURE.md); `lib/client.js` is built from `client/` (`npm run build`).

---

## Core Capabilities

- **9 tool schemas, roughly halved (~6.7 KB)**: 22 fine-grained entry points become 9 orthogonal domain tools dispatched by `action` / `mode` / `section`. Fewer names and shorter descriptions reduce schema load and tool-selection cost.
- **0-token system prompt by default**: the daily workflow is no longer injected from `lib/prompts.js`; `skills/novel-writing/SKILL.md` is the single source of truth. Only optional writing modes or the host fallback hint add prompt text.
- **`Median + MAD` same-book comparison**: six-dimensional style baselines use the book median and MAD so outlier chapters cannot drag the mean and standard deviation. With **fewer than 5 reference chapters (`n < 5`)**, an explicit conservative fallback scale is used and disclosed.
- **Unlabelled 512-dimensional same-book semantic tone cloud**: `auditChapterToneDrift` compares the target chapter with a normalized centroid of same-book reference vectors using Median/MAD, returning Top-3 closest original anchors and Top-2 outlier chunks. The retired 12-axis subjective atmosphere score is gone; atmosphere interpretation is left to the host model with context.
- **Objective measurement separated from writing judgment**: `novel_style(action="analyze")` reports nine sentence patterns, rhythm, fingerprint, and density only. `novel_review` handles locating, re-checking, continuity, and adversarial audits without generating replacement prose.
- **Local-first and safe maintenance**: semantic search, style measurement, and vector audits run on-device. Book deletion previews by default and moves content to the recycle bin; diagnostic reports contain metadata only and are safe to share.

> **Scope note**: lexicons, pragmatics rules, sentence heuristics, report text, and the bundled semantic model are tuned for Chinese fiction. Non-Chinese prose is not currently supported.

---

## Install & Quick Start

### 1. Install (DSH plugin)

```sh
dsh plugin add dsh-novel-writer                     # Option 1: npm (add --profile <name> if needed)
dsh plugin add github:siweina/dsh-novel-writer#main # Option 2: GitHub
```

Requires **Node.js ≥ 22.13** and **DSH ≥ 0.1.1-rc.2**. Restart DSH after installation to see the Writing Assistant entry. Without DSH, use the [MCP server](#mcp-server-outside-dsh).

### 2. One complete chapter loop

Place chapter files inside `novels/<book>/` and prompt in order:

| Step | What you ask | Tool | What you get |
|---|---|---|---|
| 1. **Locate** | "list the books in my library" | `novel_library(action="books")` | Books, chapter counts, and character counts |
| 2. **Gather** | "gather material for the next chapter" | `novel_brief` | Hand-off, outline, characters, plots, wording rules, baseline, anchors, and bans |
| 3. **Write** | "write chapter N" | `novel_write(mode="chapter")` | Formal chapter file; use `mode="draft"` for segmented chat writing |
| 4. **Check** | "check chapter N" | `novel_review(action="check")` | Similarity, deviations, six-metric comparison, and semantic tone drift |
| 5. **Revise** | "turn chapter N into a fix list" | `novel_review(action="plan")` | Ordered to-dos with lines, targets, and anchors; run `verify` after edits |
| 6. **Maintain** | "show me the book's structure" | `novel_plot(action="graph")` | Plot spans, character absences, thread gaps, and outline drift |

---

## Provided Tools (9)

> Full parameter schemas, return contracts, and examples live in the [online tool docs](https://siweina.github.io/dsh-novel-writer/tools/).

| Domain | Tool | Description |
|---|---|---|
| **Library & chapters** | `novel_library` | `books` / `chapters` / `read` / `import` / `delete` |
| **Chapter brief** | `novel_brief` | One read-only call for all pre-writing context |
| **Prose writing** | `novel_write` | `chapter` writes formal chapters; `draft` appends to the draft mirror and returns `continue` / `ask_user` |
| **Review & revision** | `novel_review` | `plan` / `verify` / `mark` / `check` / `continuity` / `audit` / `audit_brief` / `audit_verify` |
| **Style profile** | `novel_style` | `profile` builds Median+MAD baselines; `analyze` reports objective sentence patterns, fingerprint, and density |
| **Story bible** | `novel_bible` | `settings` / `outline` / `lexicon` / `summary` |
| **Plot & structure** | `novel_plot` | `list` / `add` / `update` / `resolve` / `scan` / `graph` |
| **Semantic search** | `novel_search` | Local 512-dimensional vector retrieval with original anchors |
| **System & diagnostics** | `novel_system` | `config` manages 9 tools and features; `diagnose` returns redacted reports or events |

## v8.4 → v9.0 Tool Migration (22 → 9)

| v8.4 tool | v9.0 entry | Migration |
|---|---|---|
| `novel_books`, `novel_chapters`, `novel_read` | `novel_library` | Use `action="books"` / `"chapters"` / `"read"` |
| `novel_import` | `novel_library` | `action="import"`, retaining `mode="scan" / "apply"` |
| `novel_delete_book` | `novel_library` | `action="delete"` + `deleteAction="preview" / "apply" / "list" / "restore" / "purge"` |
| `novel_chapter_brief` | `novel_brief` | Parameters reduced to `book` / `chapter` / `budget` / `root` |
| `novel_new_chapter`, `novel_draft` | `novel_write` | Use `mode="chapter"` / `"draft"` |
| `novel_style_check`, `novel_fix_plan`, `novel_continuity_check` | `novel_review` | Use `action="check"` / `"plan"` / `"continuity"`; verification and audit actions share the same entry |
| `novel_style_report`, `novel_sentence_analysis` | `novel_style` | Use `action="profile"` / `"analyze"` |
| `novel_settings`, `novel_outline`, `novel_lexicon`, `novel_summary` | `novel_bible` | Use `section="settings"` / `"outline"` / `"lexicon"` / `"summary"` |
| `novel_plot` | `novel_plot` | Name retained; `done` becomes `resolve` |
| `novel_semantic_search` | `novel_search` | Parameters reduced to `book` / `query` / `top` / `root` |
| `novel_sentence_config`, `novel_diagnose` | `novel_system` | Use `action="config"` / `"diagnose"` |
| `novel_keywords` | `novel_bible` | Standalone frequency tool retired; use `section="lexicon", action="scan"` for candidates |

---

## MCP Server (Outside DSH)

The package ships a local **stdio MCP server** (`mcp/server.mjs`) for Claude Desktop, Cursor, and any standard MCP host:

```json
{
  "mcpServers": {
    "dsh-novel-writer": {
      "command": "npx",
      "args": ["-y", "-p", "dsh-novel-writer", "dsh-novel-writer-mcp", "--root", "/path/to/your/novels"]
    }
  }
}
```

- Keep `-p dsh-novel-writer`: the package name differs from the binary name;
- Root priority: `--root` > `DSH_NOVEL_WRITER_ROOT` > current working directory;
- `--preset <all|writing|revising|auditing|setup>` filters `tools/list` and intersects with `state.json`; every preset retains `novel_library` and the lockout-safe `novel_system`;
- Tool `root` and `novel_library(action="import")` `src` are confined to the library root by default; pass `--allow-external-src` only for trusted external imports. See [mcp/README.md](./mcp/README.md).

**Standalone Web UI & Antigravity Sidecar**:

```sh
npm run ui
node mcp/server.mjs --ui --ui-port 3789 --root /path/to/your/novels
node tools/install-antigravity-ui.mjs --apply
```

> The standalone UI is for single-user local use only. It binds to `127.0.0.1`, validates `Host` / `Origin`, and must not be reverse-proxied or exposed to others.

---

## Configuration, Data Layout & Security Bounds

```yaml
- id: novel-writer
  config:
    root: 'D:/my-novel-library'
    allowLanState: false
```

- `novels/<book>/` stores chapter manuscripts; `novels/创作资料/<book>/` stores outline, character cards, hooks, and other Markdown;
- `<library-root>/.novel-writer/cache.sqlite` stores recomputable derived caches, including chapter metrics, analysis caches, 512-dimensional semantic indexes, and audit vectors. It **never stores prose** and is safe to delete;
- `<library-root>/.novel-writer/` keeps authoring data as readable JSON: `plots`, `settings`, `packs`, `summaries`, `audits`, `style-reports`, `baseline`, `lexicon`, `drafts`, legacy `analysis` / `embedding` caches, and `trash`;
- the state directory holds global toggles and local logs; override the state path with `DSH_NOVEL_WRITER_STATE`.

**Dependencies and bounds**:

- Runtime dependencies: `onnxruntime-web` and `@huggingface/tokenizers`; no lifecycle scripts;
- the only outbound request is GitHub Releases update checking (3 s timeout, 24 h cache, no library data);
- argument summaries record locating fields and prose lengths only; the share layer strips free text;
- semantic-engine failure degrades gracefully; corrupt caches/state trigger recomputation or defaults rather than false success.

---

## License

[MIT](./LICENSE)

🔗 [Website](https://siweina.github.io/dsh-novel-writer/) · [Technical docs](https://siweina.github.io/dsh-novel-writer/tools/) · [Changelog](./CHANGELOG.md) · [MCP manual](./mcp/README.md) · [GitHub](https://github.com/siweina/dsh-novel-writer) · [npm](https://www.npmjs.com/package/dsh-novel-writer)
