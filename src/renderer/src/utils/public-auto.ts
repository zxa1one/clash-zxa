import { publicAuto } from '../../../shared/stability'
import { exitRoutes } from '../../../shared/network-exits'

type Candidate = IMihomoProxy | IMihomoGroup

export function isPublicAuto(group: string, item: Candidate): boolean {
  return (
    (group === exitRoutes.public.policy || group === '🌍 国外网站') &&
    item.name === publicAuto &&
    'all' in item
  )
}

// Apply after search and sorting. Never change the underlying selector or its choice.
export function publicAutoFirst(group: string, sorted: Candidate[]): Candidate[] {
  const index = sorted.findIndex((item) => isPublicAuto(group, item))
  return index < 1 ? sorted : [sorted[index], ...sorted.slice(0, index), ...sorted.slice(index + 1)]
}
