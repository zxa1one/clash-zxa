import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { beforeEach, afterEach, describe, it, vi, expect } from 'vitest'
import { parse } from 'yaml'
import {
  getProfileRules,
  saveProfileRules,
  exportProfileRules,
  importProfileRules
} from './profileRules'

const fixture = vi.hoisted(() => ({
  dir: '',
  current: 'a',
  rules: ['MATCH,DIRECT'],
  reload: vi.fn(),
  check: vi.fn(),
  save: vi.fn(),
  open: vi.fn(),
  readLocal: vi.fn(),
  writeLocal: vi.fn(),
  items: [
    { id: 'a', name: 'a', type: 'remote' },
    { id: 'b', name: 'b', type: 'remote' },
    { id: 'l', name: 'l', type: 'local' }
  ]
}))
vi.mock('electron', () => ({
  dialog: { showOpenDialog: fixture.open, showSaveDialog: fixture.save }
}))
vi.mock('../utils/dirs', () => ({
  dataDir: () => fixture.dir,
  rulePath: (id: string) => join(fixture.dir, id + '.yaml')
}))
vi.mock('../utils/logger', () => ({ createLogger: () => ({ info: vi.fn(), error: vi.fn() }) }))
vi.mock('../utils/age', () => ({}))
vi.mock('../local/service', () => ({
  readSelectedRules: fixture.readLocal,
  writeSelectedRules: fixture.writeLocal
}))
vi.mock('../core/dnsOverrideGuard', () => ({
  evaluateDnsOverrideGuard: () => ({ controlDns: false })
}))
vi.mock('../core/manager', () => ({ checkProfileConfig: fixture.check }))
vi.mock('../core/mihomoApi', () => ({ mihomoHotReloadConfig: fixture.reload }))
vi.mock('./profile', () => ({ getProfileConfig: () => fixture }))
vi.mock('./app', () => ({ getAppConfig: () => ({}) }))
vi.mock('../config', () => ({
  getProfileConfig: () => fixture,
  getAppConfig: () => ({}),
  getOverrideConfig: () => ({ items: [] }),
  getProfileItem: (id: string) => fixture.items.find((i) => i.id === id),
  getProfile: () => ({
    rules: [...fixture.rules],
    proxies: [{ name: 'private', password: 'secret' }],
    'proxy-groups': [{ name: 'Auto' }]
  }),
  getControledMihomoConfig: () => ({})
}))

const added = 'DOMAIN,example.org,Auto'
const add = { action: 'add' as const, rules: [added] }
describe('profile rule persistence', () => {
  beforeEach(async () => {
    vi.resetAllMocks()
    fixture.dir = await mkdtemp(join(tmpdir(), 'zxa-rule-tests-'))
    fixture.rules = ['MATCH,DIRECT']
  })
  afterEach(async () => {
    await rm(fixture.dir, { recursive: true, force: true })
  })
  it('validates the actual candidate, preserves legacy edits and keeps custom rules after refresh without switching', async () => {
    const path = join(fixture.dir, 'b.yaml')
    const old = 'DOMAIN,legacy.test,DIRECT'
    await writeFile(path, '# keep\nprepend:\n  - ' + old + '\n')
    const original = await getProfileRules('b')
    expect(original.rules).toEqual([old, ...fixture.rules])
    expect(JSON.stringify(original)).not.toMatch(/private|secret/)
    const expected = [added, old, ...fixture.rules]
    let candidate: string[] = []
    fixture.check.mockImplementationOnce(async (p: string) => {
      candidate = parse(await readFile(p, 'utf8')).rules
    })
    const next = await saveProfileRules('b', original.revision, add)
    expect(candidate).toEqual(expected)
    expect(next.rules).toEqual(expected)
    fixture.rules = ['MATCH,Auto']
    const updated = await getProfileRules('b')
    expect(updated.rules).toEqual([added, old, ...fixture.rules])
    const replacement = await saveProfileRules('b', updated.revision, {
      action: 'replace',
      rules: ['MATCH,REJECT']
    })
    expect(replacement.rules).toEqual(['MATCH,REJECT'])
    const restored = await saveProfileRules('b', replacement.revision, { action: 'reset' })
    expect(restored.rules).toEqual([old, ...fixture.rules])
    expect(restored.custom).toBe(false)
    expect(await readFile(path, 'utf8')).toContain('# keep')
    expect(fixture.reload).not.toHaveBeenCalled()
    expect((await getProfileRules('a')).rules).toEqual(fixture.rules)
  })
  it('rejects stale writes, including changes during validation', async () => {
    const { revision } = await getProfileRules('b')
    fixture.check.mockImplementationOnce(() => {
      fixture.rules = ['MATCH,REJECT']
    })
    await expect(saveProfileRules('b', revision, add)).rejects.toThrow('变化')
    await expect(saveProfileRules('b', revision, add)).rejects.toThrow('变化')
    expect((await getProfileRules('b')).custom).toBe(false)
  })
  it('restores the exact previous file on active reload failure', async () => {
    const path = join(fixture.dir, 'a.yaml')
    const raw = 'append: []\n# keep me\n'
    await writeFile(path, raw)
    const { revision } = await getProfileRules('a')
    fixture.reload.mockRejectedValueOnce(new Error('reload'))
    await expect(saveProfileRules('a', revision, add)).rejects.toThrow('恢复')
    expect(await readFile(path, 'utf8')).toBe(raw)
    expect(fixture.reload).toHaveBeenCalledTimes(2)
  })
  it('rejects invalid candidates before writing or reloading', async () => {
    const { revision } = await getProfileRules('a')
    fixture.check.mockRejectedValueOnce(new Error('invalid'))
    await expect(saveProfileRules('a', revision, add)).rejects.toThrow('校验')
    expect((await getProfileRules('a')).revision).toBe(revision)
    expect(fixture.reload).not.toHaveBeenCalled()
    await expect(getProfileRules('../b')).rejects.toThrow()
  })
  it('uses the chosen local profile even when a remote one is active', async () => {
    fixture.readLocal.mockResolvedValue({
      rules: fixture.rules,
      groups: ['Auto'],
      subRules: [],
      outbounds: [],
      ruleProviders: {}
    })
    const { revision } = await getProfileRules('l')
    await saveProfileRules('l', revision, add)
    expect(fixture.writeLocal).toHaveBeenCalledWith(
      { action: 'replace', rules: [added, ...fixture.rules] },
      fixture.rules,
      'l'
    )
  })
  it('exports the modified selection and reimports it without exposing unrelated config', async () => {
    const { revision } = await getProfileRules('b')
    const changed = await saveProfileRules('b', revision, add)
    const filePath = fixture.dir + '-test.yaml'
    try {
      fixture.save.mockResolvedValue({ filePath })
      fixture.open.mockResolvedValue({ filePaths: [filePath] })
      expect(await exportProfileRules('b', changed.revision)).toBe(true)
      expect(await readFile(filePath, 'utf8')).not.toMatch(/private|secret/)
      expect(await importProfileRules()).toEqual([added, ...fixture.rules])
    } finally {
      await rm(filePath, { force: true })
    }
  })
})
