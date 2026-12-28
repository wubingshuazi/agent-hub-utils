// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

import {stdin, argv} from 'node:process';
import {cleanGroupReplyText, parseQuotaText, reviewReply, renderBrief, renderHandoff, dependencyOrder} from './index.mjs';

const actions = new Map([
  ['clean', text => cleanGroupReplyText(text, 'antigravity')],
  ['quota', text => parseQuotaText(text, argv[3] || '')],
  ['review', reviewReply],
  ['brief', text => renderBrief(JSON.parse(text))],
  ['order', text => dependencyOrder(JSON.parse(text))],
  ['handoff', text => {
    const {brief, outcome} = JSON.parse(text);
    return renderHandoff(brief, outcome);
  }],
]);

async function main() {
  const action = actions.get(argv[2]);
  if (!action) {
    console.log('node cli.mjs clean|quota|review|brief|handoff|order   从标准输入读取 UTF-8，或执行 node demo.mjs');
    if (argv[2] && argv[2] !== '--help') process.exitCode = 2;
    return;
  }
  if (stdin.isTTY) throw new Error('请用管道或输入重定向传入文本。示例见 README.md。');
  let data = '';
  stdin.setEncoding('utf8');
  for await (const chunk of stdin) {
    data += chunk;
    if (data.length > 500000) throw new Error('输入过长，最多 500000 个 UTF-16 单元。');
  }
  const result = action(data.replace(/^\uFEFF/, ''));
  console.log(typeof result === 'string' ? result : JSON.stringify(result, null, 2));
}
main().catch(error => {
  console.error(error instanceof SyntaxError ? '无法解析 JSON 输入。' : error.message);
  process.exitCode = 2;
});
