import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, vi } from 'vitest'
import { parse, stringify } from 'yaml'
import { primaryNode, relayGroup, publicAuto, stabilityOverride } from '../../shared/stability'
import { generateProfile } from './factory'

const state = vi.hoisted(() => ({ dir: '', enabled: true, attached: true }))
vi.mock('../utils/dirs', () => ({
  rulePath: () => join(state.dir, 'rules.yaml'),
  overridePath: () => join(state.dir, 'fixture.log')
}))
vi.mock('../utils/logger', () => ({
  createLogger: () => ({ info: vi.fn(), error: vi.fn(), warn: vi.fn() })
}))
vi.mock('../utils/age', () => ({}))
vi.mock('../local/service', () => ({}))
vi.mock('./dnsOverrideGuard', () => ({ evaluateDnsOverrideGuard: () => ({ controlDns: false }) }))
vi.mock('../config', () => ({
  getProfileConfig: () => ({ current: 'test' }),
  getAppConfig: () => ({ stabilityProfiles: { test: { enabled: state.enabled } } }),
  getProfileItem: () => ({
    id: 'test',
    type: 'remote',
    override: state.attached ? [stabilityOverride] : []
  }),
  getOverrideConfig: () => ({ items: [] }),
  getOverrideItem: () => ({ id: stabilityOverride, ext: 'js' }),
  getOverride: () => 'function main(p){return p}',
  getControledMihomoConfig: () => ({}),
  getProfile: () => ({
    proxies: [{ name: primaryNode, type: 'tuic' }],
    'proxy-groups': [{ name: publicAuto, type: 'url-test', proxies: [primaryNode] }],
    rules: ['MATCH,REJECT']
  })
}))
it('applies runtime stability after replace without modifying the saved layer, and rolls back on opt-out', async () => {
  state.dir = await mkdtemp(join(tmpdir(), 'zxa-stability-'))
  try {
    const outputPath = join(state.dir, 'generated.yaml')
    const rules = ['DOMAIN-SUFFIX,local,DIRECT', 'NETWORK,UDP,REJECT', 'MATCH,' + publicAuto]
    const ruleFileContent = stringify({ zxaRules: { replace: rules } })
    const generate = async (): Promise<string[]> => {
      await generateProfile(undefined, { ruleFileContent, outputPath, updateRuntimeConfig: false })
      return parse(await readFile(outputPath, 'utf8')).rules
    }
    const first = await generate()
    expect(first).toContain('DOMAIN,vip.qimux.com,' + relayGroup)
    expect(first.filter((r) => !r.includes('vip.qimux.com'))).toEqual(rules)
    expect(await generate()).toEqual(first)
    state.enabled = false
    expect(await generate()).toEqual(rules)
    state.enabled = true
    state.attached = false
    expect(await generate()).toEqual(rules)
  } finally {
    await rm(state.dir, { recursive: true, force: true })
  }
})
