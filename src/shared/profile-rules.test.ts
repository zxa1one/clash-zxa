import { describe, it, expect } from 'vitest'
import { parse } from 'yaml'
import {
  parseRuleInput,
  validateRuleChange,
  exportRulesYaml,
  type ProfileRules
} from './profile-rules'

const snapshot: ProfileRules = {
  rules: ['DOMAIN-SUFFIX,example.org,常用', 'RULE-SET,public,DIRECT', 'MATCH,常用'],
  groups: ['常用'],
  providers: ['public'],
  subRules: ['other'],
  local: false,
  custom: false,
  revision: 'rev'
}

describe('subscription rules', () => {
  it('exports only the rules and reusable names', () => {
    const input = {
      ...snapshot,
      url: 'https://example.invalid/key',
      proxies: [{ name: 'private', password: 'hidden' }]
    }
    const yaml = exportRulesYaml(input)
    expect(yaml).not.toMatch(/example\.invalid|private|hidden|rev/)
    expect(parse(yaml)).toEqual({ rules: snapshot.rules })
    expect(parseRuleInput(yaml)).toEqual(snapshot.rules)
  })
  it('accepts plain text and YAML sequences without splitting nested expressions', () => {
    const rule = 'AND,((DOMAIN,a.test),(RULE-SET,public)),常用'
    expect(parseRuleInput('# test\r\n' + rule + '\nMATCH,常用')).toEqual([rule, 'MATCH,常用'])
    expect(parseRuleInput('- ' + rule)).toEqual([rule])
    validateRuleChange({ action: 'add', rules: [rule] }, snapshot, [])
  })
  it.each([
    '',
    'rules: []',
    'rules: [false]',
    'rules: [a]\nproxies: []',
    'rules: [',
    'rules: [&t test, *t]'
  ])('rejects invalid import %s', (input) => {
    expect(() => parseRuleInput(input)).toThrow()
  })
  it.each([
    'MATCH,DIRECT',
    'DOMAIN,example.org,unknown',
    'RULE-SET,not-found,DIRECT',
    'UNKNOWN,x,DIRECT',
    'DOMAIN-SUFFIX,example.org,常用',
    'DOMAIN,x,DIRECT\nMATCH,常用',
    'SUB-RULE,(NETWORK,udp),absent'
  ])('rejects invalid or duplicate additions %s', (rule) => {
    expect(() => validateRuleChange({ action: 'add', rules: [rule] }, snapshot, [])).toThrow()
  })
  it('allows final MATCH, node targets and child rules, rejects an early MATCH', () => {
    validateRuleChange(
      {
        action: 'replace',
        rules: ['SUB-RULE,(NETWORK,udp),other', 'DOMAIN,a.test,node', ...snapshot.rules]
      },
      snapshot,
      ['node']
    )
    expect(() =>
      validateRuleChange(
        { action: 'replace', rules: ['MATCH,DIRECT', ...snapshot.rules] },
        snapshot,
        []
      )
    ).toThrow('MATCH')
  })
})
