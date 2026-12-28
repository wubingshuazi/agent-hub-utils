// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanGroupReplyText } from '../src/reply.mjs';

function wrapAntigravityChrome(body, {
  eol = '\n',
  copyLabel = '复制',
  includeUndo = true,
  includeTrailingChrome = true,
  duplicateBody = true
} = {}) {
  const header = [
    'just now',
    copyLabel,
    ...(includeUndo ? ['Undo to this point'] : []),
    'Agent said'
  ];
  const footer = [
    copyLabel,
    'Good response',
    'Bad response',
    'just now',
    ...(includeTrailingChrome ? [
      '\uFFFC',
      'Message input',
      'Add context',
      '模拟菜单',
      '样例阅读任务',
      ...(duplicateBody ? [body] : []),
      '\uFFFC'
    ] : [])
  ];
  return [...header, body, ...footer].join(eol);
}

test('清理模拟的 Antigravity 回执并保留 LF/CRLF 与大小写目标兼容', () => {
  const sampleBody = '已合并两份读书笔记。下一步检查目录和页码，并保留表格换行。';
  const lfSample = wrapAntigravityChrome(sampleBody);
  assert.equal(cleanGroupReplyText(lfSample, 'antigravity'), sampleBody);
  assert.equal(cleanGroupReplyText(lfSample, ' Antigravity '), sampleBody);

  const crlfBody = '第一行结论\r\n第二行补充';
  const crlfSample = wrapAntigravityChrome(crlfBody, { eol: '\r\n', copyLabel: 'Copy' });
  assert.equal(cleanGroupReplyText(crlfSample, 'antigravity'), crlfBody);
});

test('支持有 Undo 头部的短尾包装样本（无右侧栏与重复正文）', () => {
  const body = '## 本轮结论\n\n已完成核对，无需追加变更。';
  const shortFooter = wrapAntigravityChrome(body, {
    includeUndo: true,
    includeTrailingChrome: false
  });
  assert.equal(cleanGroupReplyText(shortFooter, 'antigravity'), body);
});

test('保留正文中间和末尾自己书写的独立「复制」行', () => {
  const bodyWithCopyLines = [
    '操作步骤：',
    '复制',
    '将内容粘贴到终端并执行，最后单独写出指令：',
    '复制'
  ].join('\n');
  const wrapped = wrapAntigravityChrome(bodyWithCopyLines);
  assert.equal(cleanGroupReplyText(wrapped, 'antigravity'), bodyWithCopyLines);

  const unwrapped = '操作完毕。\n复制';
  assert.equal(cleanGroupReplyText(unwrapped, 'antigravity'), unwrapped);
});

test('完整保留代码块（含伪造按钮文本与单行反引号）、公式、表格与常见 Markdown', () => {
  const richBody = [
    '### 验证汇总',
    '',
    '> 保留单行内联代码围栏写法 ```inline``` 与公式 $E = mc^2$。',
    '',
    '$$',
    '\\sum_{i=1}^{n} x_i = S_n',
    '$$',
    '',
    '| 项 | 状态 | 备注 |',
    '| --- | --- | --- |',
    '| 清洗 | 通过 | 保留表格 |',
    '',
    '```text',
    '复制',
    'Good response',
    'Bad response',
    'Message input',
    'Add context',
    '```',
    '',
    '~~~markdown',
    '复制',
    'Good response',
    'Bad response',
    'Toggle Sidebar',
    'Typeahead menu',
    '~~~',
    '',
    '- 列表项 1',
    '- 列表项 2'
  ].join('\n');

  const wrapped = wrapAntigravityChrome(richBody);
  assert.equal(cleanGroupReplyText(wrapped, 'antigravity'), richBody);
});

test('无可靠包装、引用故障样本、正文中提及按钮词或空正文时安全回退原文', () => {
  const plainMarkdown = '## 总结\n\n- 仅输出正常正文\n- 保留所有排版';
  assert.equal(cleanGroupReplyText(plainMarkdown, 'antigravity'), plainMarkdown);

  const quotedSample = [
    '下面是一段故障样本引用：',
    '',
    '```text',
    wrapAntigravityChrome('样本正文'),
    '```'
  ].join('\n');
  assert.equal(cleanGroupReplyText(quotedSample, 'antigravity'), quotedSample);

  const agentSaidWithoutUndoOrChrome = [
    'Agent said',
    '正文中讨论界面按钮',
    'Good response',
    'Bad response'
  ].join('\n');
  assert.equal(cleanGroupReplyText(agentSaidWithoutUndoOrChrome, 'antigravity'), agentSaidWithoutUndoOrChrome);

  const headerOnly = [
    'just now',
    '复制',
    'Undo to this point',
    'Agent said',
    '只有头部，尾部尚未截断出来'
  ].join('\n');
  assert.equal(cleanGroupReplyText(headerOnly, 'antigravity'), headerOnly);

  const bodyMentionsButtons = [
    '说明：界面底部有两个按钮：',
    'Good response',
    'Bad response',
    '它们位于回复结尾下方。'
  ].join('\n');
  const wrappedMentions = wrapAntigravityChrome(bodyMentionsButtons);
  assert.equal(cleanGroupReplyText(wrappedMentions, 'antigravity'), bodyMentionsButtons);

  const emptyBody = wrapAntigravityChrome('');
  assert.equal(cleanGroupReplyText(emptyBody, 'antigravity'), emptyBody);
});

test('非 antigravity 目标原样返回，空值安全返回空字符串', () => {
  const sampleText = wrapAntigravityChrome('核心结论：保持原样。');
  for (const target of ['other', 'plain', '', undefined, null]) {
    assert.equal(cleanGroupReplyText(sampleText, target), sampleText);
  }
  assert.equal(cleanGroupReplyText(null, 'antigravity'), '');
  assert.equal(cleanGroupReplyText(undefined, 'antigravity'), '');
  assert.equal(cleanGroupReplyText('', 'antigravity'), '');
});
