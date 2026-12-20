import { isIP } from 'node:net'
import { exitRoutes } from '../../shared/network-exits'
import {
  pandaGoogleAuto,
  pandaLatency,
  publicAuto,
  googleAuto,
  relayGroup,
  relayAuto,
  relayDomain,
  primaryNode,
  excludedNode,
  tcpBackup
} from '../../shared/stability'

interface Group {
  name: string
  type: string
  proxies?: string[]
  [key: string]: unknown
}
interface Node {
  name: string
  type: string
  udp?: boolean
  tls?: boolean
  network?: string
  server?: string
  'skip-cert-verify'?: boolean
  'disable-sni'?: boolean
  'dialer-proxy'?: string
  'reduce-rtt'?: boolean
  'zxa-entry-affinity'?: boolean
  ip?: string
  fingerprint?: string
  sni?: string
}
export interface StabilityProfile {
  'proxy-groups'?: Group[]
  proxies?: Node[]
  rules?: string[]
}
const check = {
  'zxa-stability': true,
  'empty-fallback': 'REJECT',
  timeout: 5000,
  lazy: false,
  url: 'https://www.gstatic.com/generate_204',
  'expected-status': '204'
}
const relayRule = 'DOMAIN,' + relayDomain + ',' + relayGroup
const guard = 'AND,((NETWORK,UDP),(DOMAIN,' + relayDomain + ')),REJECT'

// Process the merged subscription. Leave explicit user routes to this domain intact.
export function applyStability(profile: StabilityProfile, allowTCP = false): string[] {
  const groups = profile['proxy-groups']
  const rules = profile.rules
  const warnings: string[] = []
  if (!groups || !rules || !Array.isArray(profile.proxies)) return ['订阅缺少节点或规则']
  const nodes = new Map(profile.proxies.map((p) => [p.name, p]))
  // A short, in-memory transport hint only. Leave the subscription's DNS,
  // server, TLS identity, explicit IP and any custom upstream unchanged.
  for (const p of nodes.values()) {
    if (
      p.type === 'tuic' &&
      p.server &&
      !isIP(p.server) &&
      p.sni &&
      p.fingerprint &&
      !p['skip-cert-verify'] &&
      !p['disable-sni'] &&
      !p['dialer-proxy'] &&
      !p['reduce-rtt'] &&
      !p.ip &&
      p['zxa-entry-affinity'] !== false
    ) {
      p['zxa-entry-affinity'] = true
    }
  }
  const auto = groups.find((g) => g.name === publicAuto && g.type === 'url-test')
  const google = groups.find((g) => g.name === googleAuto && g.type === 'fallback')
  const capable = (name: string): boolean => {
    const p = nodes.get(name)
    return (
      !!p &&
      p.udp !== false &&
      (['tuic', 'hysteria2'].includes(p.type) || (p.type === 'vless' && p.udp === true))
    )
  }
  const pool = (names: string[]): string[] => [
    ...new Set(names.filter((n) => n !== excludedNode && capable(n)))
  ]
  const patchable = (g: Group): boolean =>
    Array.isArray(g.proxies) &&
    !g.use &&
    !g['include-all'] &&
    !g['include-all-providers'] &&
    !g['include-all-proxies']
  if (auto && patchable(auto)) {
    const names = pool(auto.proxies ?? [])
    if (names.includes(primaryNode)) names.unshift(...names.splice(names.indexOf(primaryNode), 1))
    Object.assign(auto, check, {
      interval: 300,
      'max-failed-times': 3,
      proxies: names.length ? names : ['REJECT']
    })
  } else warnings.push('公共组使用自定义结构，已保留')
  const tcp = nodes.get(tcpBackup)
  const addBackup = (names: string[]): string[] => {
    if (
      allowTCP &&
      tcp?.type === 'vless' &&
      tcp.network === 'ws' &&
      tcp.tls === true &&
      !tcp['skip-cert-verify'] &&
      tcp.server &&
      !names.some((n) => nodes.get(n)?.server === tcp.server)
    )
      names.push(tcpBackup)
    return pool(names)
  }
  if (google && patchable(google)) {
    const selected = pool(google.proxies ?? [])
    const names = google['zxa-verified-only'] === true ? selected : addBackup(selected)
    Object.assign(google, {
      'zxa-google-ai': names.length > 0 && names.length <= 5,
      'zxa-exit-check':
        names.length > 0 &&
        names.length <= 5 &&
        names.some((n) => nodes.get(n)?.['zxa-entry-affinity'] === true),
      'zxa-stability': true,
      'empty-fallback': 'REJECT',
      proxies: names.length ? names : ['REJECT']
    })
  }
  if (
    groups.some((g) => [relayGroup, relayAuto].includes(g.name)) ||
    nodes.has(relayGroup) ||
    nodes.has(relayAuto)
  ) {
    if (!rules.includes(relayRule)) warnings.push('中转策略名称冲突，已保留原设置')
    return warnings
  }
  if (
    rules.some(
      (r) =>
        typeof r === 'string' && /^(DOMAIN|DOMAIN-SUFFIX),(vip\.qimux\.com|qimux\.com),/i.test(r)
    )
  ) {
    return [...warnings, '已有中转域名规则，已保留原设置']
  }
  const names = addBackup(pool([primaryNode, '🇯🇵日本-B(通用)']))
  if (names.length)
    groups.push({
      name: relayAuto,
      type: 'fallback',
      ...check,
      interval: 45,
      'max-failed-times': 2,
      proxies: names
    })
  else warnings.push('中转候选为空，已拒绝连接')
  groups.push({
    name: relayGroup,
    type: 'select',
    proxies: names.length ? [relayAuto, ...names] : ['REJECT']
  })
  const googleGuard = rules.findIndex(
    (r) =>
      typeof r === 'string' &&
      r.startsWith('AND,((NETWORK,UDP),') &&
      r.includes('daily-cloudcode-pa.googleapis.com') &&
      r.endsWith(',REJECT')
  )
  const local = rules.findIndex(
    (r) =>
      typeof r === 'string' && r.startsWith('AND,((PROCESS-PATH-REGEX,') && r.endsWith(',DIRECT')
  )
  rules.splice(googleGuard >= 0 ? googleGuard + 1 : local === 0 ? 1 : 0, 0, relayRule, guard)
  return warnings
}

// Separate Google AI from the speed-based pool shared with ChatGPT. Only
// draw from the user's filtered, ordinary-cost automatic candidates. Keep
// the original latency option and all existing outer preferences selectable.
export function applyPandaAI(profile: StabilityProfile): void {
  const groups = profile['proxy-groups']
  if (!Array.isArray(groups) || !Array.isArray(profile.proxies)) return
  const parent = groups.find((g) => g.name === exitRoutes.google.policy && g.type === 'select')
  const latency = groups.find((g) => g.name === pandaLatency && g.type === 'url-test')
  if (
    !parent ||
    !latency ||
    !Array.isArray(latency.proxies) ||
    !Array.isArray(parent.proxies) ||
    parent.proxies[0] !== pandaLatency ||
    groups.some((g) => g.name === pandaGoogleAuto) ||
    profile.proxies.some((p) => p.name === pandaGoogleAuto) ||
    parent.use ||
    latency.use ||
    parent['include-all'] ||
    latency['include-all'] ||
    parent['include-all-providers'] ||
    parent['include-all-proxies'] ||
    latency['include-all-providers'] ||
    latency['include-all-proxies']
  )
    return
  const nodes = new Map(profile.proxies.map((p) => [p.name, p]))
  const candidates = [...new Set(latency.proxies)].filter((name) => {
    const p = nodes.get(name)
    if (
      !p ||
      p.type !== 'hysteria2' ||
      !p.udp ||
      p['skip-cert-verify'] ||
      p['dialer-proxy'] ||
      !p.sni ||
      !parent.proxies?.includes(name) ||
      /福利|家宽|原生|住宅/.test(name)
    )
      return false
    const rates = [...name.matchAll(/(\d+(?:\.\d+)?)\s*(?:x|倍|×)/gi)]
    return rates.length > 0 && rates.every((m) => Number(m[1]) > 0 && Number(m[1]) <= 1)
  })
  const us = candidates.filter((n) => n.includes('🇺🇸'))
  const jp = candidates.filter((n) => n.includes('🇯🇵'))
  const pool = [
    ...new Set([us[0], jp[0], us[1], jp[1], jp[2], ...us, ...jp].filter(Boolean))
  ].slice(0, 5)
  if (pool.length < 2) return
  groups.push({
    name: pandaGoogleAuto,
    type: 'fallback',
    hidden: true,
    ...check,
    interval: 60,
    'max-failed-times': 2,
    'zxa-google-ai': true,
    'zxa-exit-check': true,
    proxies: pool
  })
  parent.proxies = [pandaGoogleAuto, ...parent.proxies]
}
