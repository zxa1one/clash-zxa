import { parse, stringify } from 'yaml'
import { LOCAL_BUILTIN_OUTBOUNDS } from './local-config'
import { LOCAL_RULE_TYPES, parseLocalRule, ruleSetNames, ruleParts } from './local-rules'

export interface ProfileRules {
  rules: string[]
  groups: string[]
  providers: string[]
  subRules: string[]
  revision: string
  custom: boolean
  local: boolean
}
export type ProfileRuleChange = { action: 'add' | 'replace'; rules: string[] } | { action: 'reset' }
export interface RuleLayer {
  replace?: string[]
  prepend?: string[]
}
export function applyLayer(original: string[], layer?: RuleLayer): string[] {
  return [...(layer?.prepend ?? []), ...(layer?.replace ?? original)]
}

export function parseRuleInput(text: string): string[] {
  if (text.length > 5_000_000) throw new Error('规则文件过大，请分批导入')
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith('#'))
  if (!lines.length) throw new Error('请输入规则或选择文件')
  if (lines.every((line) => /^[A-Za-z][A-Za-z0-9-]*,/.test(line))) return lines
  let doc: unknown
  try {
    doc = parse(text, { maxAliasCount: 0, logLevel: 'error' })
  } catch {
    throw new Error('YAML 格式有误，请检查缩进和引号，或每行填写一条规则')
  }
  if (doc && typeof doc === 'object' && !Array.isArray(doc)) {
    if (Object.keys(doc).length !== 1 || !Object.hasOwn(doc, 'rules'))
      throw new Error('请导入只含 rules 的文件，勿导入完整订阅')
    doc = (doc as { rules: unknown }).rules
  }
  if (!Array.isArray(doc) || !doc.length || doc.some((s) => typeof s !== 'string'))
    throw new Error('需要非空的 rules 列表或每行一条规则')
  if (doc.some((s) => !s.trim() || /[\r\n]/.test(s))) throw new Error('每一项必须是单行非空规则')
  return doc.map((s) => s.trim())
}

export function validateRuleChange(
  change: ProfileRuleChange,
  snapshot: ProfileRules,
  targets: string[]
): void {
  if (change.action === 'reset') {
    if (!snapshot.custom || snapshot.local) throw new Error('没有可恢复的订阅规则')
    return
  }
  if (
    !['add', 'replace'].includes(change.action) ||
    !Array.isArray(change.rules) ||
    !change.rules.length
  )
    throw new Error('没有可保存的规则')
  const outbounds = new Set([...LOCAL_BUILTIN_OUTBOUNDS, 'GLOBAL', ...targets, ...snapshot.groups])
  const sets = new Set(snapshot.providers)
  const existing = new Set(change.action === 'add' ? snapshot.rules : [])
  const seen = new Set<string>()
  change.rules.forEach((line, index) => {
    const fail = (why: string): never => {
      throw new Error(`第 ${index + 1} 条：${why}`)
    }
    if (typeof line !== 'string' || !line.trim() || /[\r\n\0]/.test(line) || line.length > 16384)
      fail('请填写单行规则')
    const { type, payload, target } = parseLocalRule(line)
    if (!LOCAL_RULE_TYPES.includes(type) || !line.trim().startsWith(type + ','))
      fail('不支持的规则类型')
    if (type === 'MATCH') {
      if (change.action === 'add') fail('添加时请去掉 MATCH，保留原有兜底规则')
      if (index !== change.rules.length - 1 || payload || ruleParts(line).length !== 2)
        fail('MATCH 必须位于最后且只指定出站策略')
    } else if (!payload) fail('缺少匹配条件')
    if (type === 'SUB-RULE' ? !snapshot.subRules.includes(target) : !outbounds.has(target))
      fail('请检查目标策略或子规则名称')
    for (const name of ruleSetNames(line))
      if (!sets.has(name)) fail('订阅中不存在该规则集：' + name)
    if (change.action === 'add' && (existing.has(line) || seen.has(line)))
      fail('规则已存在，请移除重复项')
    seen.add(line)
  })
}

export function exportRulesYaml(snapshot: ProfileRules): string {
  const label = (names: string[]) =>
    names.map((n) => n.replace(/[\r\n\u2028\u2029]/g, ' ')).join('、') || '无'
  return [
    '# Clash ZXA · 分流规则（按顺序匹配）',
    '# 策略组：' + label(snapshot.groups),
    '# 规则集引用：' + label(snapshot.providers),
    '# 仅导出规则，不含节点配置和规则集下载地址。',
    stringify({ rules: snapshot.rules }, { lineWidth: 0 })
  ].join('\n')
}
