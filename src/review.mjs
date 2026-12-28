// SPDX-FileCopyrightText: 2026 wubingshuazi
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 wubingshuazi | https://github.com/wubingshuazi/agent-hub-utils
// See NOTICE.md for GNU AGPLv3 section 7 terms. No warranty.

const QUOTA_PATTERNS = [
  /额度已用完/,
  /工作使用额度已用完/,
  /用量已用尽/,
  /已达上限/,
  /界面预检发现.*额度已耗尽/,
  /添加额度或升级套餐/,
  /余额不足/,
  /超出配额/,
  /请求过于频繁/,
  /usage\s+limit/i,
  /reached\s+your\s+limit/i,
  /message\s+limit/i,
  /rate[\s_-]*limit/i,
  /quota\s*(?:exceeded|exhausted|limit)/i,
  /exceeded\s+your\s+current\s+quota/i,
  /insufficient[_\s]*(?:quota|balance|credit)/i,
  /too\s+many\s+requests/i,
  /(?:http|status|code|error)[:\s]*429\b/i,
  /\b429\s+too\s+many\s+requests\b/i
];

// Filter resolved warnings in a successful reply only. Provider errors and
// non-zero exits always use the original diagnostic, including quoted text.
function activeQuotaText(text) {
  const success = /已(?:经)?(?:完成|修复|解决|修正|处理|消除|恢复)|现已|修复了|修复完成|测试(?:全部)?通过|回归通过|\b(?:fixed|resolved|repaired|tests? passed)\b/i;
  if (!success.test(text)) return text;
  const active = /未修复|尚未|未解决|未完成|并未|没有修复|失败|阻塞|无法|不能|仍|依然|再次|又出现|请稍后|重试|(?:但|然而|不过)|\b(?:but|not|still|failed|retry|blocked)\b/i;
  const resolved = /(?:已(?:经)?|成功)(?:修复|解决|修正|消除)|修复了|修复完成|\b(?:fixed|resolved|repaired)\b/i;
  const past = /^(?:历史|示例|此前|之前|原先|曾经|回归用例|旧错误|引用|文档|example\b|previous\b)/i;
  return text.split(/[\n。！？!?，,;；]|\.\s+/u).filter(raw => {
    const clause = raw.replace(/^[\s#>*-]+/, '');
    if (active.test(clause)) return true;
    if (resolved.test(clause) || past.test(clause)) return false;
    return true;
  }).join('\n');
}

/** A text-only indication, never a proof of completion or a trigger for retry. */
export function reviewReply(text) {
  if (typeof text !== 'string') throw new TypeError('请输入一段文字');
  const body = text.trim();
  if (!body) return { status: 'empty', reason: '没有正文' };
  const current = activeQuotaText(body);
  if (QUOTA_PATTERNS.some(pattern => pattern.test(current))) {
    return { status: 'blocked', reason: '可能有额度或请求频率限制' };
  }
  if (/请先登录|需要用户(?:授权|确认|登录)|(?:本轮|本次|当前)[^。！？\n]{0,28}(?:未完成|阻塞|无法继续)|sign in required/i.test(current)) {
    return { status: 'blocked', reason: '可能有未完成事项或需要人工确认' };
  }
  if (/未(?:运行|执行|通过)测试|未验证|未经验证|需人工复核|未复核|待确认/u.test(body)) {
    return { status: 'review', reason: '结果仍需核对' };
  }
  return { status: 'clear', reason: '未识别到明确阻塞，请按任务要求验收' };
}
