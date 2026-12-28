// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

const fields = {
  goal: '目标',
  deliverable: '交付物',
  constraints: '约束',
  background: '背景',
  acceptance: '验收要求',
  location: '交付位置',
};

function valueOf(value, name) {
  if (value == null) return '';
  if (typeof value !== 'string') throw new TypeError(name + ' 应为文本');
  return value.trim();
}

export function normalizeBrief(input) {
  if (typeof input === 'string') input = {goal: input};
  if (!input || Array.isArray(input) || typeof input !== 'object') {
    throw new TypeError('任务单应为目标文字或对象');
  }
  const brief = {};
  for (const key of Object.keys(fields)) {
    const value = valueOf(input[key], key);
    if (value) brief[key] = value;
  }
  if (!brief.goal) throw new TypeError('请填写目标 goal');
  return brief;
}

export function renderBrief(input) {
  const brief = normalizeBrief(input);
  return ['# 任务单', ...Object.entries(brief).map(([k, v]) => '## ' + fields[k] + '\n\n' + v)]
    .join('\n\n');
}

/** Use the first line of prose and skip quoted material and fenced code. */
export function summarize(text, max = 140) {
  if (!Number.isInteger(max) || max < 1) throw new RangeError('摘要长度须为正整数');
  let fence = '';
  for (const raw of valueOf(text, 'result').split(/\r?\n/)) {
    const line = raw.trim();
    const marks = line.match(/^([~]{3,}|[\x60]{3,})/u)?.[0];
    if (fence) {
      if (marks?.startsWith(fence) && line === marks) fence = '';
      continue;
    }
    if (marks) { fence = marks; continue; }
    if (!line || /^(?:>|#{1,6}\s|\|)/u.test(line)) continue;
    const prose = line.replace(/^(?:[-*]\s+)+/, '').replace(/\*\*/g, '').trim();
    if (prose) return Array.from(prose).slice(0, max).join('');
  }
  return '';
}

export function renderHandoff(input, outcome = {}) {
  const brief = normalizeBrief(input);
  const sections = [
    ['目标', brief.goal],
    ['结果摘要', summarize(outcome.result) || '未记录结果'],
    ['交付位置', brief.location || '未指定'],
    ['验收要求', brief.acceptance || '未指定'],
    ['实际验证', valueOf(outcome.verification, 'verification') || '未提供验证记录'],
    ['待确认', valueOf(outcome.pending, 'pending') || '未记录'],
    ['接手第一步', valueOf(outcome.next, 'next') || '请先核对交付物和验证记录'],
  ];
  return ['# 阶段交接', ...sections.map(([k, v]) => '## ' + k + '\n\n' + v)].join('\n\n') + '\n';
}
