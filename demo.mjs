// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

import {cleanGroupReplyText, parseQuotaText, renderHandoff, dependencyOrder, createQueue} from './index.mjs';

const sample = 'Undo to this point\nAgent said\n已整理三份读书笔记，保留了原页码。\n复制\nGood response\nBad response';
const result = cleanGroupReplyText(sample, 'antigravity');
const order = dependencyOrder([{id:'核对',dependsOn:['整理']}, {id:'整理'}]);
const queue = createQueue();
const labels = await Promise.all(order.map(id => queue.add(() => id)));
console.log('本地演示顺序  ' + labels.join(' → '));
console.log('模拟剩余额度  ' + parseQuotaText('5 小时额度 26% 已使用').fiveHourRemainingPct + '%\n');
console.log(renderHandoff({
  goal:'合并读书笔记',location:'示例笔记册',acceptance:'核对页码并保留原文出处',
}, {result,verification:'已核对前两份样例。',pending:'第三份引文的页码。',next:'打开第三份示例，核对第 12 页。'}));
