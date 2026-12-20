import { exitRoutes } from '../../shared/network-exits'
import { googleAuto, pandaGoogleAuto } from '../../shared/stability'

const configHost = 'aicode.googleapis.com'
const parent = exitRoutes.google.policy
const groups = new Set([googleAuto, pandaGoogleAuto])
const sampleMs = 5000
const quietMs = 15000
const cooldownMs = 120000

// Only the short periodic configuration channel observed on macOS. A TLS
// connection cannot reveal a request path. Keep the allowlist narrow and
// reject active or substantial transfers, unknown owners and other services.
function eligible(c: IMihomoConnectionDetail): boolean {
  const m = c.metadata
  return (
    m?.process === 'language_server' &&
    /\/Antigravity(?: IDE)?\.app\/Contents\//.test(m.processPath) &&
    m.network === 'tcp' &&
    m.destinationPort === '443' &&
    m.host === configHost &&
    (!m.sniffHost || m.sniffHost === configHost) &&
    c.rule === 'DomainSuffix' &&
    c.chains?.length === 3 &&
    groups.has(c.chains[1]) &&
    c.chains[2] === parent &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(c.id) &&
    c.upload > 0 &&
    c.upload < 65536 &&
    c.download > 0 &&
    c.download < 262144
  )
}

interface Candidate {
  id: string
  start: string
  previous: string
  group: string
  next: string
  up: number
  down: number
  since: number
}

function sameConnection(c: IMihomoConnectionDetail, s: Candidate): boolean {
  return (
    eligible(c) &&
    c.id === s.id &&
    c.start === s.start &&
    c.chains[0] === s.previous &&
    c.chains[1] === s.group &&
    c.upload === s.up &&
    c.download === s.down
  )
}

interface GuardIO {
  current: () => boolean
  route: (group: string) => Promise<string | undefined>
  connections: () => Promise<IMihomoConnectionDetail[]>
  close: (id: string) => Promise<void>
}

// No timer or polling when the client is not running. Use the existing
// connection stream, and read two local group records only when necessary.
export class ConfigConnectionGuard {
  private lastSample = -Infinity
  private coolingUntil = -Infinity
  private pending?: Candidate
  private busy = false

  async sample(list: IMihomoConnectionDetail[], io: GuardIO, now: number): Promise<void> {
    if (this.busy || !io.current() || now < this.coolingUntil || now - this.lastSample < sampleMs)
      return
    if (now - this.lastSample > sampleMs * 2) this.pending = undefined
    this.lastSample = now
    this.busy = true
    try {
      const matched = list.filter(eligible)
      if (matched.length !== 1) {
        this.pending = undefined
        return
      }
      const c = matched[0]
      const next = await io.route(c.chains[1])
      if (!io.current() || !next || next === c.chains[0]) {
        this.pending = undefined
        return
      }
      const s = this.pending
      if (!s || s.next !== next || !sameConnection(c, s)) {
        this.pending = {
          id: c.id,
          start: c.start,
          previous: c.chains[0],
          group: c.chains[1],
          next,
          up: c.upload,
          down: c.download,
          since: now
        }
        return
      }
      if (now - s.since < quietMs) return
      this.pending = undefined
      const fresh = (await io.connections()).filter(eligible)
      if (!io.current() || fresh.length !== 1 || !sameConnection(fresh[0], s)) return
      this.coolingUntil = now + cooldownMs
      await io.close(s.id)
    } catch {
      this.pending = undefined
    } finally {
      this.busy = false
    }
  }
}

export function verifiedSelection(
  group: string,
  outer: IMihomoGroup,
  inner: IMihomoGroup
): string | undefined {
  if (
    !groups.has(group) ||
    outer?.name !== parent ||
    outer.type !== 'Selector' ||
    outer.now !== group ||
    inner?.name !== group ||
    inner.type !== 'Fallback' ||
    inner.zxa?.state !== 'healthy' ||
    inner.zxa.region !== 'match' ||
    !inner.all?.includes(inner.now) ||
    ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].includes(inner.now)
  )
    return
  return inner.now
}
