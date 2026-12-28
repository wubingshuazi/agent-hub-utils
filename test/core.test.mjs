// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

import test from 'node:test';
import assert from 'node:assert/strict';
import {createQueue,dependencyOrder,normalizeBrief,renderBrief,renderHandoff,summarize,parseQuotaText,reviewReply} from '../index.mjs';

test('方向与用量矛盾时不猜数字', () => {
  for(const [label,value] of [['已用 26%',74],['26% 已使用',74],['26% left',26],
    ['26％ 已消耗',74],['100% used',0],['26% 剩餘',26],['剩余 80%，已用 20%',80],
    ['剩余 20% 已使用',null],['剩余 80%，已用 80%',null]]) {
    assert.equal(parseQuotaText('5 小时额度 '+label).fiveHourRemainingPct,value,label);
  }
  assert.equal(parseQuotaText('每周额度 20% 已用').weeklyRemainingPct,80);
});
test('无周期的比例不自动套用，倒计时可固定起点', () => {
  assert.equal(parseQuotaText('22% used').canApply,false);
  const q=parseQuotaText('5h limit 10% left, resets in 1h 5m','',{now:0});
  assert.equal(q.fiveHourResetsAt,'1970-01-01T01:05:00.000Z');
});
test('历史错误、仍需复核、真实阻塞',()=>{
  assert.equal(reviewReply('已完成。本轮已修复“余额不足”提示，测试全部通过。').status,'clear');
  assert.equal(reviewReply('本轮未运行测试，需人工复核。').status,'review');
  assert.equal(reviewReply('已完成第一步，但余额不足。').status,'blocked');
  assert.equal(reviewReply('本次任务未完成。').status,'blocked');
  assert.equal(reviewReply('').status,'empty');
});
test('任务单仅输出已定义字段，缺失验收时保持未确认',()=>{
  assert.equal(normalizeBrief('  编制书目 ').goal,'编制书目');
  assert.throws(()=>normalizeBrief({goal:' '}));
  assert.throws(()=>normalizeBrief({goal:'A',location:[]}));
  assert.equal(renderBrief({goal:'A',unknown:'B'}).includes('B'),false);
  assert.match(renderHandoff('读书'),/未提供验证记录/);
  assert.equal(summarize('> 引用\n~~~js\nsample\n~~~\n🌲正文',1),'🌲');
});
test('依赖、重复、未知、环路',()=>{
  assert.deepEqual(dependencyOrder([{id:'b',dependsOn:['a','a']},{id:'a'}]),['a','b']);
  assert.throws(()=>dependencyOrder([{id:'a'},{id:'a'}]),/重复/);
  assert.throws(()=>dependencyOrder([{id:'b',dependsOn:['c']}]),/找不到/);
  assert.throws(()=>dependencyOrder([{id:'a',dependsOn:['b']},{id:'b',dependsOn:['a']}]),/循环/);
});
test('等待取消不会执行，运行结束归还名额',async()=>{
  const q=createQueue();
  let finish;
  const run=q.add(()=>new Promise(resolve=>{finish=resolve}));
  const a=new AbortController();
  const waiter=q.add(()=>assert.fail('must not run'),{signal:a.signal});
  assert.deepEqual(q.state(),{running:1,waiting:1});
  a.abort();
  await assert.rejects(waiter,{name:'AbortError'});
  finish(7);
  assert.equal(await run,7);
  assert.deepEqual(q.state(),{running:0,waiting:0});
});
test('并行上限、异常释放、启动间距',async()=>{
  const q=createQueue({concurrency:2});
  const jobs=[1,2,3].map(i=>q.add(()=>i));
  assert.deepEqual(q.state(),{running:2,waiting:1});
  assert.deepEqual(await Promise.all(jobs),[1,2,3]);
  await assert.rejects(q.add(()=>{throw Error('fixture')}),/fixture/);
  assert.equal(await q.add(()=>5),5);
  const t=createQueue({minIntervalMs:12});
  const [x,y]=await Promise.all([t.add(()=>performance.now()),t.add(()=>performance.now())]);
  assert.ok(y>=x);
  assert.throws(()=>createQueue({concurrency:0}));
});
