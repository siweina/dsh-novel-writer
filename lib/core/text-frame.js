/**
 * Layer 0 shared text frame. Zero internal dependencies by design.
 *
 * A frame owns the only normalization pass used by text-consuming engines:
 * CRLF/CR -> LF, trailing spaces/tabs removed, structural Markdown lines
 * indexed but excluded from plainText, and sentences derived from plainText.
 * Quote masks are lazy so callers that only need lines/sentences do not pay
 * for an additional O(N) scan.
 */

export const TERMINATORS = "。！？!?…";

const TEXT_FRAME = Symbol("dsh-novel-writer.TextFrame");
const HEADING_RE = /^#{1,6}\s+/;
const SEPARATOR_RE = /^[-*_]{3,}$/;
const TERM_CLASS = "[" + TERMINATORS.replace(/[\\\]]/g, "\\$&") + "]";
const SENTENCE_SPLIT_RE = new RegExp("(?<=" + TERM_CLASS + ")(?!" + TERM_CLASS + ")\\s*|\\n+");
const RAW_SENTENCE_SPLIT_RE = new RegExp("(?<=" + TERM_CLASS + "[”」』’\"']*)(?!" + TERM_CLASS + "|[”」』’\"'])\\s*|\\n+");
const TAIL_QUOTE_RE = /[”」』’"']+$/;
const PURE_TERM_RE = new RegExp("^[" + TERMINATORS.replace(/[…]/g, "").replace(/[\\\]]/g, "\\$&") + "]+$");
const QUOTE_CLOSE = Object.freeze({ "“": "”", "「": "」", "『": "』" });
const ASCII_OPEN_PREFIX_RE = /(?:^\s*$|[：:,，]\s*$)/;

export function isTextFrame(value) {
  return Boolean(value && typeof value === "object" && value[TEXT_FRAME] === true);
}

/**
 * O(N) stack-based Chinese/ASCII double-quote mask.
 * ASCII quotes are line-scoped; an unclosed ASCII quote is muted only when
 * it opens at the line start or after a dialogue punctuation mark. An
 * unclosed Chinese quote mutes from the earliest open quote to paragraph end.
 */
export function buildQuoteMask(text) {
  const src = String(text ?? "");
  const len = src.length;
  const inQuote = new Uint8Array(len);
  const diff = new Int32Array(len + 1);
  const dirStack = [];
  const dirCounts = { "”": 0, "」": 0, "』": 0 };
  let lineStartIdx = 0;
  let lineHasContent = false;
  let asciiOpenIdx = -1;

  const flushUnclosedAsciiAt = (lineEnd) => {
    if (asciiOpenIdx < 0) return;
    const before = src.slice(lineStartIdx, asciiOpenIdx);
    if (ASCII_OPEN_PREFIX_RE.test(before)) {
      diff[asciiOpenIdx] += 1;
      diff[lineEnd] -= 1;
    }
    asciiOpenIdx = -1;
  };

  for (let i = 0; i < len; i += 1) {
    const ch = src[i];
    if (ch === "\n") {
      flushUnclosedAsciiAt(i);
      if (!lineHasContent) {
        if (dirStack.length > 0) {
          diff[dirStack[0].index] += 1;
          diff[i] -= 1;
        }
        dirStack.length = 0;
        dirCounts["”"] = 0;
        dirCounts["」"] = 0;
        dirCounts["』"] = 0;
      }
      lineStartIdx = i + 1;
      lineHasContent = false;
      continue;
    }
    if (!/\s/.test(ch)) lineHasContent = true;

    if (ch === '"') {
      if (asciiOpenIdx >= 0) {
        diff[asciiOpenIdx] += 1;
        diff[i + 1] -= 1;
        while (dirStack.length > 0 && dirStack[dirStack.length - 1].index > asciiOpenIdx) {
          const popped = dirStack.pop();
          dirCounts[popped.close] -= 1;
        }
        asciiOpenIdx = -1;
      } else {
        asciiOpenIdx = i;
      }
      continue;
    }

    if (ch === "“" || ch === "「" || ch === "『") {
      const close = QUOTE_CLOSE[ch];
      dirStack.push({ close, index: i });
      dirCounts[close] += 1;
      continue;
    }

    if (ch === "”" || ch === "」" || ch === "』") {
      if (dirCounts[ch] > 0) {
        let matchIdx = -1;
        for (let k = dirStack.length - 1; k >= 0; k -= 1) {
          if (dirStack[k].close === ch) {
            matchIdx = k;
            break;
          }
        }
        if (matchIdx >= 0) {
          const openIdx = dirStack[matchIdx].index;
          for (let m = dirStack.length - 1; m >= matchIdx; m -= 1) {
            dirCounts[dirStack[m].close] -= 1;
          }
          dirStack.length = matchIdx;
          if (asciiOpenIdx > openIdx) asciiOpenIdx = -1;
          diff[openIdx] += 1;
          diff[i + 1] -= 1;
        }
      }
    }
  }

  flushUnclosedAsciiAt(len);
  if (dirStack.length > 0) {
    diff[dirStack[0].index] += 1;
    diff[len] -= 1;
  }

  let acc = 0;
  const chars = new Array(len);
  for (let i = 0; i < len; i += 1) {
    acc += diff[i];
    if (acc > 0) inQuote[i] = 1;
    const ch = src[i];
    chars[i] = inQuote[i] === 1 && ch !== "\n" ? " " : ch;
  }
  return Object.freeze({ inQuote, maskedText: chars.join("") });
}

/** Split sentences with the v8.4.0 style-metrics contract. */
export function splitTextSentences(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+(?=\n|$)/g, "")
    .split(SENTENCE_SPLIT_RE)
    .map((sentence) => sentence.replace(TAIL_QUOTE_RE, "").trim())
    .filter((sentence) => sentence.length > 0 && !PURE_TERM_RE.test(sentence));
}

/** Split sentences preserving trailing closing quotes as exact original substrings (for quote-state classification). */
export function splitRawSentences(text) {
  return String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+(?=\n|$)/g, "")
    .split(RAW_SENTENCE_SPLIT_RE)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0 && !PURE_TERM_RE.test(sentence));
}

/** Return the 1-based line containing a normalized-text offset. */
export function lineAtOffset(frame, offset) {
  const current = isTextFrame(frame) ? frame : buildTextFrame(frame);
  const starts = current.lineOffsets;
  if (starts.length === 0) return 1;
  let value = Number(offset);
  if (!Number.isFinite(value)) value = 0;
  value = Math.max(0, Math.min(current.normalized.length, value));
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= value) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

function paragraphFrom(entries) {
  let quoteMask;
  const text = entries.map((entry) => entry.text).join("\n");
  const first = entries[0];
  const last = entries[entries.length - 1];
  return Object.freeze({
    text,
    startLine: first.lineNo,
    endLine: last.lineNo,
    startOffset: first.startOffset,
    endOffset: last.startOffset + last.text.length,
    get quoteMask() {
      if (!quoteMask) quoteMask = buildQuoteMask(text);
      return quoteMask;
    }
  });
}

/** Build an immutable, idempotent shared view of raw chapter text. */
export function buildTextFrame(rawInput) {
  if (isTextFrame(rawInput)) return rawInput;
  const raw = String(rawInput ?? "");
  const lineNormalized = raw.replace(/\r\n?/g, "\n");
  const normalized = lineNormalized.replace(/[ \t]+(?=\n|$)/g, "");
  const lines = normalized.split("\n");
  const lineOffsets = new Int32Array(lines.length);
  const bodyLines = [];
  const paragraphs = [];
  let paragraph = [];
  let offset = 0;

  const flushParagraph = () => {
    if (paragraph.length > 0) paragraphs.push(paragraphFrom(paragraph));
    paragraph = [];
  };

  for (let i = 0; i < lines.length; i += 1) {
    const text = lines[i];
    lineOffsets[i] = offset;
    if (HEADING_RE.test(text) || SEPARATOR_RE.test(text)) {
      flushParagraph();
    } else {
      const entry = Object.freeze({ lineNo: i + 1, text, startOffset: offset });
      bodyLines.push(entry);
      if (text.trim() === "") flushParagraph();
      else paragraph.push(entry);
    }
    offset += text.length + 1;
  }
  flushParagraph();

  const plainText = bodyLines.map((entry) => entry.text).join("\n");
  let plainQuoteMask;
  const frame = {
    raw,
    normalized,
    lines: Object.freeze(lines),
    lineOffsets,
    bodyLines: Object.freeze(bodyLines),
    plainText,
    paragraphs: Object.freeze(paragraphs),
    sentences: Object.freeze(splitTextSentences(plainText)),
    get quoteMask() {
      if (!plainQuoteMask) plainQuoteMask = buildQuoteMask(plainText);
      return plainQuoteMask;
    }
  };
  // Legacy six-dimensional densities used the post-heading, pre-trim character
  // count. Keep that denominator available without polluting the public shape.
  Object.defineProperty(frame, "measurementCharCount", {
    value: lineNormalized
      .replace(/^#{1,6}[ \t]+[^\n]*\n?/gm, "")
      .split("\n")
      .filter((line) => !SEPARATOR_RE.test(line))
      .join("\n").length
  });
  Object.defineProperty(frame, TEXT_FRAME, { value: true });
  return Object.freeze(frame);
}

/** Lazy accessor for the frame-wide plainText quote mask. */
export function getPlainQuoteMask(frame) {
  return buildTextFrame(frame).quoteMask;
}
