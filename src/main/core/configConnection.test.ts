import { describe, it, expect, vi } from 'vitest'
import { exitRoutes } from '../../shared/network-exits'
import { googleAuto, pandaGoogleAuto } from '../../shared/stability'
import { ConfigConnectionGuard, verifiedSelection } from './configConnection'

function conn(): IMihomoConnectionDetail {
  return {
    id: '00000000-1111-2222-3333-000000000001',
    start: 't1',
    metadata: {
      network: 'tcp',
      destinationPort: '443',
      host: 'aicode.googleapis.com',
      process: 'language_server',
      processPath: '/Applications/Antigravity.app/Contents/MacOS/language_server'
    },
    chains: ['A', googleAuto, exitRoutes.google.policy],
    upload: 1000,
    download: 2000,
    rule: 'DomainSuffix'
  } as IMihomoConnectionDetail
}
function fixture() {
  const c = conn()
  const io = {
    current: vi.fn(() => true),
    route: vi.fn(async (): Promise<string | undefined> => 'B'),
    connections: vi.fn(async () => [c]),
    close: vi.fn(async () => {})
  }
  const g = new ConfigConnectionGuard()
  const run = async (...times: number[]): Promise<void> => {
    for (const n of times) await g.sample([c], io, n * 1000)
  }
  return { c, io, g, run }
}
describe('periodic configuration connection', () => {
  it('only accepts a healthy matched nested selection on a managed profile', () => {
    for (const name of [googleAuto, pandaGoogleAuto]) {
      const outer = { name: exitRoutes.google.policy, type: 'Selector', now: name } as IMihomoGroup
      const inner = {
        name,
        now: 'B',
        all: ['A', 'B'],
        type: 'Fallback',
        zxa: { state: 'healthy', region: 'match' }
      } as IMihomoGroup
      expect(verifiedSelection(name, outer, inner)).toBe('B')
      expect(verifiedSelection(name, { ...outer, now: 'A' }, inner)).toBeUndefined()
      expect(verifiedSelection(name, outer, { ...inner, zxa: undefined })).toBeUndefined()
      expect(verifiedSelection(name, outer, { ...inner, now: 'REJECT' })).toBeUndefined()
      expect(verifiedSelection('custom', outer, inner)).toBeUndefined()
    }
  })
  it('rechecks one exact idle ID and limits redials', async () => {
    const { c, io, run } = fixture()
    await run(0, 5, 10)
    expect(io.close).not.toHaveBeenCalled()
    await run(15, 20, 25, 30, 35, 40)
    expect(io.close).toHaveBeenCalledExactlyOnceWith(c.id)
    expect(io.connections).toHaveBeenCalledTimes(1)
  })
  it('leaves streams, other apps, large transfers and manual choices untouched', async () => {
    for (const change of [
      { host: 'daily-cloudcode-pa.googleapis.com' },
      { host: 'vip.qimux.com' },
      { host: '' },
      { sniffHost: 'other' },
      { network: 'udp' },
      { process: 'other' },
      { processPath: '/tmp/app' },
      { destinationPort: '80' }
    ]) {
      const { c, io, run } = fixture()
      Object.assign(c.metadata, change)
      await run(0, 5, 10, 15)
      expect(io.route).not.toHaveBeenCalled()
      expect(io.close).not.toHaveBeenCalled()
    }
    for (const change of [
      { chains: ['A', exitRoutes.google.policy] },
      { upload: 65536 },
      { download: 262144 },
      { id: '' },
      { rule: 'Match' }
    ]) {
      const { c, io, run } = fixture()
      Object.assign(c, change)
      await run(0, 5, 10, 15)
      expect(io.close).not.toHaveBeenCalled()
    }
  })
  it('cancels on traffic, ambiguous business, change of path, late activity, a gap or shutdown', async () => {
    for (const reason of [
      'traffic',
      'two',
      'back',
      'unknown',
      'late',
      'gap',
      'shutdown',
      'missing',
      'route-error'
    ]) {
      const { c, io, run } = fixture()
      await run(0, 5, 10)
      if (reason === 'traffic') c.download++
      if (reason === 'two') io.connections.mockResolvedValue([c, conn()])
      if (reason === 'back') io.route.mockResolvedValue('A')
      if (reason === 'unknown') io.route.mockResolvedValue(undefined)
      if (reason === 'late') io.connections.mockResolvedValue([{ ...c, upload: c.upload + 1 }])
      if (reason === 'shutdown') io.current.mockReturnValue(false)
      if (reason === 'missing') io.connections.mockResolvedValue([])
      if (reason === 'route-error') io.route.mockRejectedValue(new Error('offline'))
      await run(reason === 'gap' ? 27 : 15)
      expect(io.close).not.toHaveBeenCalled()
    }
  })
})
