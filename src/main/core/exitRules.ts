import {
  exitKeys,
  exitRoutes,
  IP_ENDPOINTS,
  probeSlots,
  type ExitKey
} from '../../shared/network-exits'

// Only our loopback HTTP CONNECT probes to the four built-in providers use these
// source ports. No extra listener, public port, or change to the selected proxy.
export function availableExits(groups: { name: string }[]): ExitKey[] {
  const names = new Set(groups.map((g) => g.name))
  if (!names.has(exitRoutes.google.policy) || !names.has(exitRoutes.public.policy)) return []
  return exitKeys.filter((key) => key === 'local' || names.has(exitRoutes[key].policy))
}

export function exitRules(groups: { name: string }[]): string[] {
  const domains = Object.values(IP_ENDPOINTS).map((u) => '(DOMAIN,' + new URL(u).hostname + ')')
  return availableExits(groups).map((key) => {
    const { port, policy } = exitRoutes[key]
    return (
      'AND,((SRC-IP-CIDR,127.0.0.1/32),(IN-NAME,DEFAULT-MIXED),' +
      '(NETWORK,TCP),(DST-PORT,443),(SRC-PORT,' +
      port +
      '-' +
      (port + probeSlots - 1) +
      '),(OR,(' +
      domains.join(',') +
      '))),' +
      policy
    )
  })
}
