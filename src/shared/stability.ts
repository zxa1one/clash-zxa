export const pandaOverride = 'zxa-panda-routes'
export const pandaGoogleAuto = '♻️ 熊猫 · Google AI 自动切换'
export const pandaLatency = '♻️ 自动选择 · 美日'
export const stabilityOverride = 'zxa-google-ai-us'
export const publicAuto = '♻️ 自动选择'
export const googleAuto = '♻️ 射手座 · Google AI 自动切换'
export const relayGroup = 'Zrouter 专线'
export const relayAuto = '♻️ 射手座 · Zrouter 自动切换'
export const relayDomain = 'vip.qimux.com'
export const primaryNode = '❇️射手座-A(通用)'
export const excludedNode = '🇬🇧英国-AI(通用)'
export const tcpBackup = '🇺🇸美国-AI(通用)'
export type ConnectionPolicy = 'keep' | 'group' | 'all'

export function switchPolicy(config: Partial<IAppConfig>): ConnectionPolicy {
  if (config.nodeSwitchPolicy && config.nodeSwitchPolicy !== 'inherit')
    return config.nodeSwitchPolicy
  return config.autoCloseConnection === false
    ? 'keep'
    : config.autoCloseConnectionOnlyGroup
      ? 'group'
      : 'all'
}

export function stabilityEnabled(
  item: IProfileItem | undefined,
  config: Partial<IAppConfig>
): boolean {
  return (
    !!item?.override?.includes(stabilityOverride) &&
    config.stabilityProfiles?.[item.id]?.enabled !== false
  )
}

export interface StabilityStats {
  region?: 'match' | 'mismatch'
  backend?: { time: number; passed: number; tested: number; failed?: string[] }
  directFailure: boolean
  dnsFailure: boolean
  state: string
  connections: number
  attempts: number
  triggers: number
  rounds: number
  healthy: number
  recoveryMs: number
  isolated: { node: string; reason: string; until: number }[]
  events: { time: number; reason: string; from: string; to: string }[]
}
