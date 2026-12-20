import {
  googleAuto,
  pandaGoogleAuto,
  pandaLatency,
  publicAuto,
  relayAuto,
  relayGroup
} from '../../shared/stability'
import { exitRoutes } from '../../shared/network-exits'

const pandaWorld = '🌍 国外网站'

const labels = new Map([
  [exitRoutes.google.policy, 'Google AI'],
  [relayGroup, relayGroup],
  [exitRoutes.public.policy, '🚀 公共代理'],
  [pandaWorld, '🌍 公共代理']
])

// The compact view is restricted to the two known override layouts. Never
// mutate raw group names, order, routing, explicit selections or custom groups.
export function groupView(
  groups: IMihomoMixedGroup[],
  proxies: IMihomoProxies['proxies'],
  compact: boolean
): IMihomoMixedGroup[] {
  const has = (name: string): boolean => !!proxies[name] && 'all' in proxies[name]
  const panda = has(pandaWorld) && has(pandaLatency) && has(exitRoutes.chat.policy)
  const sagittarius = has(googleAuto) && has(relayAuto) && has(relayGroup)
  if (
    !compact ||
    !has(exitRoutes.google.policy) ||
    !has(exitRoutes.public.policy) ||
    (!panda && !sagittarius)
  )
    return groups
  const folded = new Set(['GLOBAL', publicAuto])
  if (sagittarius) {
    folded.add(googleAuto)
    folded.add(relayAuto)
  }
  if (panda) {
    folded.add(exitRoutes.public.policy)
    folded.add(pandaGoogleAuto)
  }
  const order: string[] = [
    panda ? pandaWorld : exitRoutes.public.policy,
    exitRoutes.google.policy,
    relayGroup,
    exitRoutes.chat.policy,
    exitRoutes.media.policy,
    exitRoutes.home.policy,
    '🎯 国内网站'
  ]
  const weight = (name: string): number => {
    const i = order.indexOf(name)
    return i < 0 ? order.length : i
  }
  return groups
    .filter((group) => !folded.has(group.name))
    .map((group) => {
      if (!order.includes(group.name)) return group
      const seen = new Set([group.name])
      let leaf = group.now
      let fixedGroup: string | undefined
      let preferred: string | undefined
      let region: 'match' | 'mismatch' | undefined
      while (true) {
        const proxy = proxies[leaf]
        if (!proxy || seen.has(leaf) || seen.size > 32) return group
        if (!('all' in proxy)) break
        seen.add(leaf)
        if (proxy.fixed && folded.has(proxy.name)) {
          fixedGroup = proxy.name
          preferred = proxy.fixed
        }
        if (proxy.name === googleAuto || proxy.name === pandaGoogleAuto) region = proxy.zxa?.region
        leaf = proxy.now
      }
      return {
        ...group,
        view: {
          name: labels.get(group.name) ?? group.name,
          leaf,
          auto: seen.size > 1,
          fixedGroup,
          preferred,
          region
        }
      }
    })
    .sort((a, b) => weight(a.name) - weight(b.name))
}
