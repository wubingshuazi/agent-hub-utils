// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

const COPY_MARKERS = new Set(['复制', 'Copy']);
const UNDO_MARKER = 'Undo to this point';
const AGENT_SAID_MARKER = 'Agent said';
const GOOD_RESPONSE_MARKER = 'Good response';
const BAD_RESPONSE_MARKER = 'Bad response';
const TAIL_CHROME_MARKERS = new Set([
  'Message input',
  'Add context',
  'Record voice memo',
  'Start Voice mode',
  'Toggle Sidebar',
  'Go Back',
  'Go Forward',
  'Search Conversations',
  'Toggle Side Panel',
  'Typeahead menu'
]);

function cleanLine(line, isFirst = false) {
  const normalized = isFirst ? String(line).replace(/^\uFEFF/, '') : String(line);
  return normalized.trim();
}

function isTimestampLine(trimmed) {
  return /^(?:just now|\d+\s*(?:s|sec|secs|m|min|mins|h|hr|hrs)\s*ago)$/i.test(trimmed);
}

function isObjectReplacementLine(trimmed) {
  return /^\uFFFC+$/.test(trimmed);
}

function isIgnorableChromeGap(trimmed) {
  return trimmed === '' || isObjectReplacementLine(trimmed) || isTimestampLine(trimmed);
}

/**
 * 识别 Antigravity 网页会话头部包装，返回正文起始行号及是否出现过撤销按钮。
 */
function parseAntigravityHeader(lines) {
  let hasUndo = false;
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = cleanLine(lines[i], i === 0);
    if (trimmed === AGENT_SAID_MARKER) {
      return { bodyStart: i + 1, hasUndo };
    }
    if (trimmed === UNDO_MARKER) {
      hasUndo = true;
      continue;
    }
    if (isIgnorableChromeGap(trimmed) || COPY_MARKERS.has(trimmed)) {
      continue;
    }
    return null;
  }
  return null;
}

/**
 * 按 CommonMark 围栏代码块规则推进围栏状态，避免把代码块内的引用误判为尾部按钮。
 */
function nextFenceState(line, currentFence) {
  const raw = String(line);
  if (currentFence) {
    const closeMatch = raw.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/);
    if (closeMatch && closeMatch[1][0] === currentFence.char && closeMatch[1].length >= currentFence.length) {
      return null;
    }
    return currentFence;
  }
  const openMatch = raw.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if (!openMatch) return null;
  const marker = openMatch[1];
  const info = openMatch[2];
  if (marker[0] === '`' && info.includes('`')) return null;
  return { char: marker[0], length: marker.length };
}

/**
 * 分类 Good response / Bad response 之后的尾部上下文。
 */
function classifyFooterTail(lines, tailStart) {
  let firstMeaningful = null;
  let sawOrcBeforeFirst = false;
  let chromeCount = 0;
  let allIgnorable = true;

  for (let i = tailStart; i < lines.length; i += 1) {
    const trimmed = cleanLine(lines[i], false);
    if (isIgnorableChromeGap(trimmed)) {
      if (firstMeaningful === null && isObjectReplacementLine(trimmed)) {
        sawOrcBeforeFirst = true;
      }
      continue;
    }
    allIgnorable = false;
    if (firstMeaningful === null) {
      firstMeaningful = trimmed;
      if (!TAIL_CHROME_MARKERS.has(firstMeaningful)) {
        return null;
      }
    }
    if (TAIL_CHROME_MARKERS.has(trimmed)) {
      chromeCount += 1;
    }
  }

  if (allIgnorable) return 'end';
  if (chromeCount >= 2 || (firstMeaningful === 'Message input' && sawOrcBeforeFirst)) {
    return 'chrome';
  }
  return null;
}

function findAntigravityFooter(lines, bodyStart) {
  let fence = null;
  let lastChrome = null;
  let lastEnd = null;

  for (let i = bodyStart; i < lines.length - 1; i += 1) {
    const nextFence = nextFenceState(lines[i], fence);
    if (fence || nextFence) {
      fence = nextFence;
      continue;
    }

    if (
      cleanLine(lines[i], false) === GOOD_RESPONSE_MARKER &&
      cleanLine(lines[i + 1], false) === BAD_RESPONSE_MARKER
    ) {
      const kind = classifyFooterTail(lines, i + 2);
      if (kind === 'chrome') {
        lastChrome = { goodIndex: i, kind };
      } else if (kind === 'end') {
        lastEnd = { goodIndex: i, kind };
      }
    }
  }

  return lastChrome || lastEnd;
}

/**
 * 清理群内展示和讨论前的回执文本；仅在确认命中 Antigravity 界面包装时剥离杂字与重复正文。
 */
export function cleanGroupReplyText(text, target) {
  if (text == null) return '';
  const raw = typeof text === 'string' ? text : String(text);
  if (String(target || '').trim().toLowerCase() !== 'antigravity') {
    return raw;
  }

  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  const header = parseAntigravityHeader(lines);
  if (!header) return raw;

  const footer = findAntigravityFooter(lines, header.bodyStart);
  if (!footer) return raw;

  if (footer.kind !== 'chrome' && !(header.hasUndo && footer.kind === 'end')) {
    return raw;
  }

  let footerStart = footer.goodIndex;
  // 按钮栏通常在 Good response 前紧邻一个单独的「复制」/「Copy」，只回退 1 行以保留正文自写的末尾「复制」
  if (footerStart > header.bodyStart && COPY_MARKERS.has(cleanLine(lines[footerStart - 1], false))) {
    footerStart -= 1;
  }

  const slice = lines.slice(header.bodyStart, footerStart);
  while (slice.length && slice[0].trim() === '') slice.shift();
  while (slice.length && slice[slice.length - 1].trim() === '') slice.pop();

  if (!slice.length) return raw;
  const cleaned = slice.join(eol);
  return cleaned.trim() ? cleaned : raw;
}
