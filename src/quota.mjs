// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

const cycleLabel = /(?<weekly>\bweekly(?:[ \t]+(?:usage|limits?|quota|pool|window))?\b|(?:本|每|一)[周週](?:额度|額度|用量|上限|限額|限额)?|[周週](?:额度|額度|用量|上限|周期)|\b7[- ]day[ \t]+(?:limit|quota|usage)\b)|(?<fiveHour>\b(?:5|five)[ -]*(?:hours?|hrs?|h)[ \t]*(?:usage|limit|quota|pool|window)\b|\b5h(?=[ \t:：]+\d+(?:\.\d+)?[ \t]*%)|\bcurrent[ \t]+session\b|5\s*(?:个\s*)?小[时時]\s*(?:额度|額度|窗口|上限|用量|剩余|剩餘|已使用|已用|已消耗|可用|(?=\d+(?:[.,]\d+)?\s*%))|当前会话|目前工作階段)/gi;
const geminiCycleLabel = new RegExp(cycleLabel.source.replace('当前会话|', '当前会话|当前用量|目前用量|\\bcurrent[ \\t]+usage\\b|'), cycleLabel.flags);
const antigravityRows = /^[ \t]*(?:(?<weekly>Weekly Limit Remaining|Gemini \d+(?:\.\d+)?(?: [A-Za-z]+)? Weekly Limit(?: Remaining)?)|(?<fiveHour>(?:Five|5)[ -]Hour Limit Remaining))(?=[: \t\n]|$)/gim;
const modelHeading = /^[ \t]*(Gemini Models|Claude (?:and|&|\/) GPT models|Gemini \d+(?:\.\d+)?(?: (?:Argon|Neon|Hydrogen|Flash|Pro|Thinking))?|Claude (?:Sonnet|Opus)(?: \d+(?:\.\d+)?)?)[ \t]*(?::|$)/gim;
const percentPattern = /(?<![\d.,+-])(\d+(?:[.,]\d+)?)\s*%/g;
const durationUnits = 'weeks?|days?|hours?|hrs?|minutes?|mins?|[wdhm]|[周週天]|小[时時]|分[钟鐘]|分';
const durationParts = '(?:\\d+(?:\\.\\d+)?\\s*(?:' + durationUnits + ')\\s*(?:[,，]\\s*|and\\s+)?)+';
const englishReset = new RegExp('\\b(?:reset(?:s|ting)?|refresh(?:es|ing)?)\\s+in\\s+(' + durationParts + ')', 'i');
const chineseReset = new RegExp('(' + durationParts + ')\\s*(?:之后|之後|后|後)\\s*(?:重置|刷新|恢[复復])');
const resetPrefix = new RegExp('(?:距(?:离|離)?(?:重置|刷新)还剩|重置倒计时[:：]?|(?:将|將)在)\\s*(' + durationParts + ')', 'i');

function normalizeText(text) {
  return String(text ?? '').slice(0, 32000).normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\uFEFF]/g, '')
    .replace(/\r\n?/g, '\n').trim();
}

function relativeMs(text) {
  let total = 0;
  const parts = new RegExp('(\\d+(?:\\.\\d+)?)\\s*(' + durationUnits + ')', 'gi');
  for (const [, quantity, unit] of text.matchAll(parts)) {
    const factor = /^(?:w|[周週])/i.test(unit) ? 10080
      : /^(?:d|天)/i.test(unit) ? 1440
      : /^(?:h|小)/i.test(unit) ? 60
      : 1;
    total += Number(quantity) * factor * 60000;
  }
  return Number.isFinite(total) && total <= 35 * 86400000 ? total : null;
}

function shanghaiReset(text, now, period) {
  const match = text.match(/(?:重置\s*(?:时间|時間)|(?:刷新|恢复|恢復)(?:时间|時間)|\breset(?:s|ting)?\s+at)\s*[:：]?\s*(?:(\d{1,2})月\s*(\d{1,2})[日号號]\s*)?(?:(今天|今日|明天|明日)\s*)?(\d{1,2})[:：](\d{2})(?![\d:])/i);
  if (!match) return null;
  const [, month, day, relativeDay, hour, minute] = match;
  if (Number(hour) > 23 || Number(minute) > 59) return null;
  const offset = 8 * 3600000;
  const local = new Date(now + offset);
  const year = local.getUTCFullYear();
  const date = Date.UTC(year, month ? Number(month) - 1 : local.getUTCMonth(),
    day ? Number(day) : local.getUTCDate() + (/明/.test(relativeDay || '') ? 1 : 0), Number(hour), Number(minute));
  if (month && (new Date(date).getUTCMonth() + 1 !== Number(month) || new Date(date).getUTCDate() !== Number(day))) return null;
  let stamp = date - offset;
  if (!month && !relativeDay && period === 'fiveHour' && stamp < now &&
      stamp + 86400000 - now <= 5 * 3600000) stamp += 86400000;
  if (month && stamp < now - 300 * 86400000) {
    stamp = Date.UTC(year + 1, Number(month) - 1, Number(day), Number(hour), Number(minute)) - offset;
  }
  return new Date(stamp).toISOString();
}

function parseReset(text, now, period) {
  const absolute = text.match(/\b(20\d{2}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)(?!\d)/i);
  if (absolute) {
    const original = absolute[1].replace(' ', 'T');
    const iso = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(original) ? original : original + '+08:00';
    const time = new Date(iso);
    if (Number.isFinite(time.getTime())) return time.toISOString();
  }
  const relative = text.match(englishReset) || text.match(chineseReset) || text.match(resetPrefix);
  if (!relative) return shanghaiReset(text, now, period);
  const delay = relativeMs(relative[1]);
  return delay === null ? null : new Date(now + delay).toISOString();
}

function parseRemaining(text) {
  const values = [];
  const isUsed = word => /^(?:used|consumed|已)/i.test(word);
  for (const match of text.matchAll(percentPattern)) {
    const value = Number(match[1].replace(',', '.'));
    if (value < 0 || value > 100) continue;
    const before = text.slice(Math.max(0, match.index - 32), match.index);
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 50);
    // Do not borrow a label from the next number or from the next line.
    const suffix = after.match(/^[ \t(:-]*(?:of (?:your |the )?(?:limit|quota)\s+)?(剩余|剩餘|可用|已使用|已用|已消耗|(?:remaining|left|available|used|consumed)\b)(?![ \t]*[:=]?[ \t]*\d+(?:[.,]\d+)?[ \t]*%)/i)?.[1];
    const prefix = before.match(/(剩余|剩餘|可用|已使用|已用|已消耗|\bremaining|\bavailable|\bleft|\bused|\bconsumed)\s*[:=]?[ \t]*$/i)?.[1];
    if (prefix && suffix && isUsed(prefix) !== isUsed(suffix)) return null;
    const kind = suffix || prefix;
    const pct = Math.round((kind && isUsed(kind) ? 100 - value : value) * 100) / 100;
    values.push({ pct, explicit: Boolean(kind) });
  }
  // Conflicting directions or percentages within the same period are ambiguous.
  const labeled = values.filter(value => value.explicit);
  const distinct = new Set((labeled.length ? labeled : values).map(value => value.pct));
  return distinct.size === 1 ? [...distinct][0] : null;
}

function readWindow(text, now, period) {
  if (period === 'fiveHour' && /(?:five|5)[ -]hour limit does not currently apply|5\s*小时.*不适用/i.test(text)) {
    return { remainingPct: null, resetsAt: null, notApplicable: true };
  }
  const remainingPct = parseRemaining(text);
  const resetsAt = parseReset(text, now, period);
  if (remainingPct === null && resetsAt === null) return null;
  return { remainingPct, resetsAt };
}

function parseGroup(text, now, agentName) {
  const officialRows = agentName === 'antigravity' ? [...text.matchAll(antigravityRows)] : [];
  const labels = officialRows.length ? officialRows : [...text.matchAll(agentName === 'gemini' ? geminiCycleLabel : cycleLabel)];
  if (!labels.length) return { unassigned: readWindow(text, now) };
  const result = {};
  for (let i = 0; i < labels.length; i += 1) {
    const label = labels[i];
    const key = label.groups.weekly ? 'weekly' : 'fiveHour';
    const reading = readWindow(text.slice(label.index, labels[i + 1]?.index), now, key);
    if (reading && (!result[key] || (result[key].remainingPct === null && reading.remainingPct !== null))) {
      result[key] = reading;
    }
  }
  const beginning = text.slice(0, labels[0].index);
  if (!result.fiveHour && !result.weekly && beginning) result.unassigned = readWindow(beginning, now);
  return result;
}

function summarizeModel({ label, fiveHour, weekly, unassigned }) {
  const parts = [
    ['5 小时', fiveHour],
    ['每周', weekly],
    ['周期未标明', unassigned]
  ].flatMap(([period, reading]) => {
    if (!reading) return [];
    if (reading.notApplicable) return [period + ' 不适用'];
    const pct = reading.remainingPct === null ? '余量未知' : reading.remainingPct + '%';
    return [period + ' ' + pct + (reading.resetsAt ? '，重置 ' + reading.resetsAt : '')];
  });
  return parts.length ? label + '：' + parts.join(' / ') : '';
}

export function parseQuotaText(rawText, agentName, { now = Date.now(), pool = 'auto' } = {}) {
  const text = normalizeText(rawText);
  const headings = agentName === 'antigravity' ? [...text.matchAll(modelHeading)] : [];
  const groups = headings.map((heading, index) => ({
    label: heading[1],
    ...parseGroup(text.slice(heading.index + heading[0].length, headings[index + 1]?.index), now, agentName)
  }));
  const overall = parseGroup(headings.length ? text.slice(0, headings[0].index) : text, now, agentName);
  const hasReading = group => group.fiveHour || group.weekly || group.unassigned;
  const main = overall.fiveHour || overall.weekly
    ? overall
    : groups.find(group => /^Gemini Models$/i.test(group.label) && hasReading(group)) || overall;
  let { fiveHour, weekly, unassigned } = main;
  if (pool === 'fiveHour' && !fiveHour && unassigned) {
    fiveHour = unassigned;
    unassigned = null;
  } else if (pool === 'weekly' && !weekly && unassigned) {
    weekly = unassigned;
    unassigned = null;
  }
  const modelNotes = groups.map(summarizeModel).filter(Boolean);
  const note = [
    main.label ? '主模型组：' + main.label : '',
    ...modelNotes
  ].filter(Boolean).join('\n').slice(0, 2000);

  const modelGroups = groups.filter(hasReading).map(group => ({
    id: /^Claude (?:and|&|\/) GPT models$/i.test(group.label) ? 'claude-gpt' :
      group.label.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    label: group.label,
    fiveHour: group.fiveHour || null,
    weekly: group.weekly || null
  }));
  return {
    ok: Boolean(fiveHour || weekly || unassigned || modelGroups.length),
    canApply: Boolean(fiveHour || weekly || modelGroups.some(group => group.fiveHour || group.weekly)),
    fiveHourRemainingPct: fiveHour?.remainingPct ?? null,
    weeklyRemainingPct: weekly?.remainingPct ?? null,
    fiveHourResetsAt: fiveHour?.resetsAt ?? null,
    weeklyResetsAt: weekly?.resetsAt ?? null,
    ...(fiveHour?.notApplicable ? { fiveHourNotApplicable: true } : {}),
    ...(weekly?.notApplicable ? { weeklyNotApplicable: true } : {}),
    ...(modelGroups.length ? { modelGroups } : {}),
    unassigned: unassigned || null,
    primaryModelGroup: main.label || null,
    note
  };
}
