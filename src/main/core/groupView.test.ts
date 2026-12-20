import { describe, expect, it } from 'vitest'
import { googleAuto, publicAuto, relayAuto, relayGroup } from '../../shared/stability'
import { exitRoutes } from '../../shared/network-exits'
import { groupView } from './groupView'

const google = exitRoutes.google.policy
const main = exitRoutes.public.policy
function fixture(list: [string, string][]) {
  const proxies: IMihomoProxies['proxies'] = { leaf: { name: 'leaf' } as IMihomoProxy }
  const groups: IMihomoMixedGroup[] = []
  for (const [name, now] of list) {
    proxies[name] = { name, now, all: [now] } as IMihomoGroup
    groups.push({ name, now, all: [] } as unknown as IMihomoMixedGroup)
  }
  return { proxies, groups }
}
describe('compact proxy groups', () => {
  it('keeps original identifiers, custom groups, visible leaf, preference and full mode', () => {
    const { proxies, groups } = fixture([
      [main, publicAuto],
      [publicAuto, 'leaf'],
      [google, googleAuto],
      [googleAuto, 'leaf'],
      [relayGroup, relayAuto],
      [relayAuto, 'leaf'],
      ['custom', 'leaf'],
      ['GLOBAL', 'leaf']
    ])
    Object.assign(proxies[googleAuto], { fixed: 'other', zxa: { region: 'match' } })
    const result = groupView(groups, proxies, true)
    expect(result.map((g) => g.name)).toEqual([main, google, relayGroup, 'custom'])
    expect(result[1].view).toMatchObject({
      leaf: 'leaf',
      auto: true,
      name: 'Google AI',
      fixedGroup: googleAuto,
      preferred: 'other',
      region: 'match'
    })
    expect(result[2].view?.name).toBe('Zrouter 专线')
    expect(result[2].name).toBe(exitRoutes.relay.policy)
    expect(result[1].now).toBe(googleAuto)
    expect(groupView(groups, proxies, false)).toBe(groups)
    expect(groups[2].view).toBeUndefined()
    Object.assign(proxies[googleAuto], { now: google })
    expect(groupView(groups, proxies, true)[1].view).toBeUndefined()
  })
  it('folds only known helpers in the Panda layout and ignores unrelated subscriptions', () => {
    const { groups, proxies } = fixture([
      [main, '🌍 国外网站'],
      ['🌍 国外网站', publicAuto],
      [publicAuto, 'leaf'],
      [google, 'leaf'],
      [exitRoutes.chat.policy, 'leaf'],
      ['GLOBAL', 'leaf']
    ])
    expect(groupView(groups, proxies, true)).toBe(groups)
    proxies['♻️ 自动选择 · 美日'] = { all: ['leaf'] } as IMihomoGroup
    expect(groupView(groups, proxies, true).map((g) => g.name)).toEqual([
      '🌍 国外网站',
      google,
      exitRoutes.chat.policy
    ])
  })
})
