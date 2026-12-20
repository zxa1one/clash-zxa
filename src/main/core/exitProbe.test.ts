import { describe, expect, it } from 'vitest'
import { exitRoutes, IP_ENDPOINTS } from '../../shared/network-exits'
import { availableExits, exitRules } from './exitRules'
import { probeExit, publicExitIP, verifiedNode } from './exitProbe'

const host = 'api.ip.sb'
const port = exitRoutes.google.port
const sample = (chains: string[], changes: Partial<IMihomoConnectionDetail['metadata']> = {}) =>
  ({
    metadata: {
      sourceIP: '127.0.0.1',
      sourcePort: String(port),
      inboundName: 'DEFAULT-MIXED',
      destinationPort: '443',
      network: 'tcp',
      host,
      ...changes
    },
    rule: 'AND',
    chains
  }) as IMihomoConnectionDetail
const groups = Object.values(exitRoutes).map((v) => ({ name: v.policy }))

describe('network exit verification', () => {
  it('only applies to the dedicated profile and scopes each rule to local probes', () => {
    expect(exitRules(groups.slice(0, 1))).toEqual([])
    const rules = exitRules(groups)
    expect(rules).toHaveLength(7)
    for (const rule of rules) {
      expect(rule).toContain('(IN-NAME,DEFAULT-MIXED)')
      expect(rule).toContain('(SRC-IP-CIDR,127.0.0.1/32)')
      expect(rule).toContain('(DST-PORT,443)')
      for (const u of Object.values(IP_ENDPOINTS))
        expect(rule).toContain('(DOMAIN,' + new URL(u).hostname + ')')
    }
  })
  it('requires the requested chain and never substitutes a direct or unrelated route', () => {
    const chain = ['A', 'automatic', exitRoutes.google.policy]
    expect(verifiedNode([sample(chain)], 'google', host, port)).toBe('A')
    for (const c of [
      sample(['DIRECT']),
      sample(['DIRECT', ...chain]),
      sample(['A', exitRoutes.public.policy]),
      sample(chain, { host: 'other' }),
      sample(chain, { sourcePort: '1' }),
      sample(chain, { sourceIP: '10.0.0.2' }),
      sample(chain, { network: 'udp' }),
      { ...sample(chain), rule: 'Match' }
    ]) {
      expect(verifiedNode([c], 'google', host, port)).toBeUndefined()
    }
  })
  it('does not accept arbitrary providers or ports disabled in the app', async () => {
    const empty = async () => []
    expect((await probeExit('google', 'constructor' as 'ip.sb', 1111, empty)).status).toBe(
      'unavailable'
    )
    expect((await probeExit('local', 'ip.sb', 0, empty)).status).toBe('unavailable')
  })
})

it('only emits probes for actual managed routes and never reuses a different chain', () => {
  expect(
    availableExits(
      [exitRoutes.public, exitRoutes.google, exitRoutes.relay].map((route) => ({
        name: route.policy
      }))
    )
  ).toEqual(['public', 'google', 'relay', 'local'])
  expect(availableExits(groups.filter((g) => g.name !== exitRoutes.relay.policy))).toEqual([
    'public',
    'google',
    'chat',
    'media',
    'home',
    'local'
  ])
  for (const key of ['public', 'google', 'relay', 'chat', 'media', 'home'] as const) {
    const { policy, port } = exitRoutes[key]
    const meta = { sourcePort: String(port), host: '198.18.0.1', sniffHost: host }
    expect(verifiedNode([sample(['leaf', 'auto', policy], meta)], key, host, port)).toBe('leaf')
    expect(verifiedNode([sample(['leaf', policy, 'wrong'], meta)], key, host, port)).toBeUndefined()
    expect(
      verifiedNode([sample(['leaf', policy], { ...meta, host: 'unrelated.test' })], key, host, port)
    ).toBeUndefined()
    expect(
      verifiedNode(
        [sample(['leaf', policy], { ...meta, host, sniffHost: 'unrelated.test' })],
        key,
        host,
        port
      )
    ).toBeUndefined()
    expect(
      verifiedNode(
        [sample(['leaf', policy], { sourcePort: String(port + 8) })],
        key,
        host,
        port + 8
      )
    ).toBeUndefined()
  }
})

it('rejects invalid, local, documentation and TUN virtual addresses', () => {
  for (const value of [
    undefined,
    {},
    'abc',
    '127.0.0.1',
    '10.1.2.3',
    '198.18.0.2',
    '100.64.2.2',
    '192.0.2.1',
    '::ffff:127.0.0.1',
    '::1',
    'fc00::2',
    'fe80::1%lo0',
    '2001:db8::1'
  ])
    expect(publicExitIP(value)).toBe(false)
  for (const value of ['1.1.1.1', '2606:4700:4700::1111']) expect(publicExitIP(value)).toBe(true)
})
