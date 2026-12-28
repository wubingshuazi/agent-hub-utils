// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

/** A FIFO for caller-supplied functions. No agents, background workers or persistent state. */
export function createQueue({ concurrency = 1, minIntervalMs = 0 } = {}) {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new RangeError('并发数须为正整数');
  if (!Number.isInteger(minIntervalMs) || minIntervalMs < 0 || minIntervalMs > 2147483647) {
    throw new RangeError('启动间隔超出范围');
  }
  const waiting = [];
  let active = 0;
  let timer;
  let nextStart = 0;

  function drain() {
    if (timer) return;
    while (active < concurrency && waiting.length) {
      const delay = nextStart - performance.now();
      if (delay > 0) {
        timer = setTimeout(() => { timer = undefined; drain(); }, Math.ceil(delay));
        return;
      }
      const job = waiting.shift();
      job.signal?.removeEventListener('abort', job.abort);
      active++;
      nextStart = performance.now() + minIntervalMs;
      Promise.resolve().then(() => {
        job.signal?.throwIfAborted();
        return job.run(job.signal);
      }).finally(() => { active--; drain(); }).then(job.resolve, job.reject);
    }
  }

  function add(run, { signal } = {}) {
    if (typeof run !== 'function') return Promise.reject(new TypeError('需要一个函数'));
    if (signal?.aborted) return Promise.reject(signal.reason);
    return new Promise((resolve, reject) => {
      const job = { run, signal, resolve, reject };
      job.abort = () => {
        const index = waiting.indexOf(job);
        if (index < 0) return;
        waiting.splice(index, 1);
        if (!waiting.length) { clearTimeout(timer); timer = undefined; }
        reject(signal.reason);
      };
      signal?.addEventListener('abort', job.abort, {once: true});
      waiting.push(job);
      drain();
    });
  }
  return Object.freeze({ add, state: () => ({running: active, waiting: waiting.length}) });
}

/** Stable topological order. Return identifiers only, never run steps. */
export function dependencyOrder(steps) {
  if (!Array.isArray(steps)) throw new TypeError('步骤必须是数组');
  const pending = new Map();
  const children = new Map();
  for (const step of steps) {
    const id = step?.id;
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() || pending.has(id)) {
      throw new Error('步骤名称为空、首尾有空格或重复');
    }
    if (step.dependsOn !== undefined && !Array.isArray(step.dependsOn)) {
      throw new TypeError('dependsOn 必须是数组');
    }
    const deps = new Set(step.dependsOn);
    pending.set(id, deps.size);
    for (const dep of deps) {
      if (typeof dep !== 'string' || !dep) throw new TypeError('依赖项应为非空文字');
      if (!children.has(dep)) children.set(dep, []);
      children.get(dep).push(id);
    }
  }
  for (const key of children.keys()) {
    if (!pending.has(key)) throw new Error('找不到依赖步骤 ' + key);
  }
  const order = [...pending.keys()].filter(id => !pending.get(id));
  for (let i = 0; i < order.length; i++) {
    for (const child of children.get(order[i]) || []) {
      const left = pending.get(child) - 1;
      pending.set(child, left);
      if (!left) order.push(child);
    }
  }
  if (order.length !== pending.size) throw new Error('步骤有循环依赖');
  return order;
}
