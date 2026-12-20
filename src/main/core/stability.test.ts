import { describe, expect, it } from 'vitest'
import {
  publicAuto,
  googleAuto,
  relayGroup,
  relayAuto,
  excludedNode,
  primaryNode,
  tcpBackup,
  stabilityEnabled,
  switchPolicy,
  pandaGoogleAuto,
  pandaLatency
} from '../../shared/stability'
import { applyPandaAI, applyStability, type StabilityProfile } from './stability'

const jp = '🇯🇵日本-B(通用)'
function sample(): Required<StabilityProfile> {
  return {
    proxies: [excludedNode, primaryNode, jp, tcpBackup].map((name, i) => ({
      name,
      type: i === 3 ? 'vless' : 'tuic',
      network: 'ws',
      tls: true,
      udp: true,
      server: 'node' + i
    })),
    'proxy-groups': [
      { name: '🚀 节点选择', type: 'select', proxies: [publicAuto, excludedNode] },
      { name: publicAuto, type: 'url-test', proxies: [excludedNode, jp, primaryNode] },
      {
        name: googleAuto,
        type: 'fallback',
        proxies: [jp],
        url: 'https://gemini.google.com/',
        interval: 30
      }
    ],
    rules: [
      'AND,((PROCESS-PATH-REGEX,x),(DOMAIN-SUFFIX,local)),DIRECT',
      'DOMAIN-SUFFIX,daily-cloudcode-pa.googleapis.com,Google AI · 美国专线',
      'AND,((NETWORK,UDP),(DOMAIN,daily-cloudcode-pa.googleapis.com)),REJECT',
      'NETWORK,UDP,🚀 节点选择',
      'MATCH,🚀 节点选择'
    ]
  }
}
describe('subscription stability', () => {
  it('requires a profile binding and allows opt-out', () => {
    const item = { id: 'one', type: 'remote', name: '射手座' } as IProfileItem
    expect(stabilityEnabled(item, {})).toBe(false)
    item.override = ['zxa-google-ai-us']
    expect(stabilityEnabled(item, {})).toBe(true)
    expect(stabilityEnabled(item, { stabilityProfiles: { one: { enabled: false } } })).toBe(false)
  })
  it('is idempotent and keeps local rules, manual choices, UDP guards and Google order', () => {
    const p = sample()
    const original = sample()
    expect(applyStability(p)).toEqual([])
    const once = structuredClone(p)
    applyStability(p)
    expect(p).toEqual(once)
    expect(p.rules.slice(0, 3)).toEqual(original.rules.slice(0, 3))
    expect(p.rules[3]).toBe('DOMAIN,vip.qimux.com,' + relayGroup)
    expect(p.rules[4]).toBe('AND,((NETWORK,UDP),(DOMAIN,vip.qimux.com)),REJECT')
    expect(p['proxy-groups'][0].proxies).toContain(excludedNode)
    expect(p['proxy-groups'][1]).toMatchObject({
      proxies: [primaryNode, jp],
      'expected-status': '204',
      'empty-fallback': 'REJECT'
    })
    expect(p['proxy-groups'][2].proxies).toEqual([jp])
    expect(p['proxy-groups'][3]).toMatchObject({ name: relayAuto, proxies: [primaryNode, jp] })
  })
  it('survives a missing preferred node and rejects empty groups', () => {
    const p = sample()
    p.proxies = p.proxies.filter((n) => n.name === jp)
    applyStability(p)
    expect(p['proxy-groups'][3].proxies).toEqual([jp])
    const empty = sample()
    empty.proxies = []
    expect(applyStability(empty)).toHaveLength(1)
    expect(empty['proxy-groups'].slice(1).every((g) => g.proxies?.join() === 'REJECT')).toBe(true)
  })
  it('keeps existing custom routes and names', () => {
    for (const conflict of ['vip.qimux.com', 'qimux.com', 'name']) {
      const p = sample()
      if (conflict === 'name')
        p['proxy-groups'].push({ name: relayGroup, type: 'select', proxies: [jp] })
      else p.rules.unshift('DOMAIN-SUFFIX,' + conflict + ',custom')
      const rules = p.rules.slice()
      expect(applyStability(p)).toHaveLength(1)
      expect(p.rules).toEqual(rules)
    }
  })
  it('only adds the opted-in TCP backup with independent entry and UDP support', () => {
    for (const change of [
      {},
      { udp: false },
      { tls: false },
      { 'skip-cert-verify': true },
      { server: 'node2' }
    ]) {
      const p = sample()
      Object.assign(p.proxies[3], change)
      applyStability(p, true)
      for (const n of [2, 3])
        expect(p['proxy-groups'][n].proxies?.includes(tcpBackup)).toBe(!Object.keys(change).length)
    }
  })
  it('does not inject an unverified TCP backup into a vetted Google group', () => {
    const p = sample()
    p['proxy-groups'][2]['zxa-verified-only'] = true
    applyStability(p, true)
    expect(p['proxy-groups'][2].proxies).toEqual([jp])
    expect(p['proxy-groups'][3].proxies).toContain(tcpBackup)
  })
  it('keeps old switch choices and decouples node changes from mode changes', () => {
    expect(switchPolicy({ autoCloseConnection: false })).toBe('keep')
    expect(switchPolicy({ autoCloseConnection: true, autoCloseConnectionOnlyGroup: true })).toBe(
      'group'
    )
    expect(switchPolicy({ autoCloseConnection: true })).toBe('all')
    expect(switchPolicy({ autoCloseConnection: true, nodeSwitchPolicy: 'keep' })).toBe('keep')
  })
})

it('bounds backend checks to the managed Google fallback and five candidates', () => {
  const p = sample()
  applyStability(p)
  expect(p['proxy-groups'].filter((g) => g['zxa-google-ai']).map((g) => g.name)).toEqual([
    googleAuto
  ])
  for (let i = 0; i < 5; i++) {
    p.proxies.push({ name: 'extra' + i, type: 'tuic' })
    p['proxy-groups'][2].proxies?.push('extra' + i)
  }
  applyStability(p)
  expect(p['proxy-groups'][2]['zxa-google-ai']).toBe(false)
})

it('scopes entry reuse to verified TUIC hosts and does not replace the subscription endpoint', () => {
  for (const change of [
    {},
    { ip: '192.0.2.1' },
    { 'disable-sni': true },
    { 'reduce-rtt': true },
    { 'skip-cert-verify': true },
    { 'dialer-proxy': 'A' },
    { type: 'vless' },
    { fingerprint: '' },
    { sni: '' },
    { server: '192.0.2.2' },
    { 'zxa-entry-affinity': false }
  ]) {
    const p = sample()
    const node = p.proxies[2]
    Object.assign(
      node,
      { server: 'pool.example', sni: 'cert.example', fingerprint: 'test' },
      change
    )
    const before = structuredClone(node)
    applyStability(p)
    const enabled = Object.keys(change).length === 0
    expect(node).toEqual(enabled ? { ...before, 'zxa-entry-affinity': true } : before)
    expect(p['proxy-groups'][2]['zxa-exit-check']).toBe(enabled)
  }
})

function pandaFixture(): Required<StabilityProfile> {
  const names = [
    '🇺🇸 one-1x',
    '🇯🇵 two-0.5x',
    '🇺🇸 three-1x',
    '🇯🇵 four-1x',
    '🇺🇸 five-1x',
    '🇯🇵 six-1x',
    '🇺🇸 expensive-4x',
    '🇯🇵 家宽-1x',
    '🇯🇵 no-rate',
    '🇺🇸 福利-0.1x',
    '🇯🇵 unsure-1x'
  ]
  return {
    proxies: names.map((name, i) => ({
      name,
      type: 'hysteria2',
      udp: true,
      sni: 'host.example',
      'skip-cert-verify': i === 10
    })),
    'proxy-groups': [
      { name: 'Google AI · 美国专线', type: 'select', proxies: [pandaLatency, ...names] },
      { name: pandaLatency, type: 'url-test', proxies: [...names] },
      { name: '💬 ChatGPT 与 Claude', type: 'select', proxies: [pandaLatency, ...names] }
    ],
    rules: ['MATCH,REJECT']
  }
}
it('keeps Panda selectors and latency groups available without adding high-rate or unknown lines', () => {
  const p = pandaFixture()
  const original = structuredClone(p)
  applyPandaAI(p)
  const once = structuredClone(p)
  applyPandaAI(p)
  expect(p).toEqual(once)
  expect(p.proxies).toEqual(original.proxies)
  expect(p.rules).toEqual(original.rules)
  expect(p['proxy-groups'][0].proxies).toEqual([
    pandaGoogleAuto,
    ...(original['proxy-groups'][0].proxies ?? [])
  ])
  expect(p['proxy-groups'].slice(1, 3)).toEqual(original['proxy-groups'].slice(1))
  expect(p['proxy-groups'][3]).toMatchObject({
    name: pandaGoogleAuto,
    hidden: true,
    type: 'fallback',
    'zxa-exit-check': true,
    'empty-fallback': 'REJECT'
  })
  expect(p['proxy-groups'][3].proxies).toHaveLength(5)
  const few = pandaFixture()
  few['proxy-groups'][1].proxies = few['proxy-groups'][1].proxies?.filter((_, i) => i < 2 || i > 5)
  applyPandaAI(few)
  expect(few['proxy-groups'][3].proxies).toEqual(['🇺🇸 one-1x', '🇯🇵 two-0.5x'])
})
it('skips conflicting Panda layouts, custom defaults and pools with insufficient eligible candidates', () => {
  for (const setup of ['conflict', 'custom', 'empty', 'provider']) {
    const p = pandaFixture()
    if (setup === 'conflict') p.proxies.push({ name: pandaGoogleAuto, type: 'ss' })
    if (setup === 'custom') p['proxy-groups'][0].proxies?.unshift('custom')
    if (setup === 'empty') p['proxy-groups'][1].proxies = []
    if (setup === 'provider') p['proxy-groups'][1].use = ['custom']
    const before = structuredClone(p)
    applyPandaAI(p)
    expect(p).toEqual(before)
  }
})
