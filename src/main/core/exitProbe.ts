import { request } from 'node:http'
import { BlockList, isIP, type Socket } from 'node:net'
import { connect } from 'node:tls'
import {
  exitRoutes,
  IP_ENDPOINTS,
  probeSlots,
  type IPProvider,
  type ExitKey,
  type ExitResult
} from '../../shared/network-exits'

const nonPublic = new BlockList()
for (const [addr, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['192.0.2.0', 24],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
  ['::', 128],
  ['::1', 128],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
  ['2001:db8::', 32]
] as const)
  nonPublic.addSubnet(addr, prefix, isIP(addr) === 6 ? 'ipv6' : 'ipv4')

export function publicExitIP(ip: unknown): boolean {
  if (typeof ip !== 'string' || ip.includes('%')) return false
  const family = isIP(ip)
  return !!family && !nonPublic.check(ip, family === 6 ? 'ipv6' : 'ipv4')
}

type Connections = () => Promise<IMihomoConnectionDetail[]>

async function tunnel(
  port: number,
  host: string,
  first: number,
  signal: AbortSignal
): Promise<Socket> {
  for (let localPort = first; localPort < first + probeSlots; localPort++) {
    try {
      return await new Promise<Socket>((resolve, reject) => {
        const req = request({
          host: '127.0.0.1',
          port,
          localAddress: '127.0.0.1',
          localPort,
          method: 'CONNECT',
          path: host + ':443',
          headers: { Host: host + ':443' },
          agent: false,
          signal
        })
        req.once('error', reject)
        req.once('connect', (res, socket) => {
          if (res.statusCode === 200) resolve(socket as Socket)
          else {
            socket.destroy()
            reject(new Error('CONNECT failed'))
          }
        })
        req.end()
      })
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err
    }
  }
  throw new Error('No free probe port')
}

export function verifiedNode(
  connections: IMihomoConnectionDetail[],
  key: ExitKey,
  host: string,
  port: number
): string | undefined {
  if (port < exitRoutes[key].port || port >= exitRoutes[key].port + probeSlots) return
  const c = connections.find(
    ({ metadata: m }) =>
      m.sourceIP === '127.0.0.1' &&
      Number(m.sourcePort) === port &&
      m.inboundName === 'DEFAULT-MIXED' &&
      m.network === 'tcp' &&
      (m.host === host || ((!m.host || isIP(m.host)) && m.sniffHost === host)) &&
      (!m.sniffHost || m.sniffHost === host) &&
      m.destinationPort === '443'
  )
  if (!c || c.rule.toUpperCase() !== 'AND' || c.chains.at(-1) !== exitRoutes[key].policy) return
  const node = c.chains[0]
  if (key === 'local') return node === 'DIRECT' ? node : undefined
  return c.chains.some((n) => ['DIRECT', 'REJECT', 'REJECT-DROP', 'PASS'].includes(n))
    ? undefined
    : node
}

function query(socket: Socket, url: URL, signal: AbortSignal): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        hostname: url.hostname,
        port: 443,
        path: url.pathname,
        signal,
        headers: {
          Host: url.hostname,
          Accept: 'application/json',
          'Accept-Encoding': 'identity',
          Connection: 'close'
        },
        createConnection: () =>
          connect({ socket, servername: url.hostname, rejectUnauthorized: true })
      },
      (res) => {
        res.once('error', reject)
        if (res.statusCode !== 200) {
          res.destroy()
          reject(new Error('IP lookup failed'))
          return
        }
        const chunks: Buffer[] = []
        let bytes = 0
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length
          if (bytes > 65536) {
            res.destroy(new Error('Response too large'))
            return
          }
          chunks.push(chunk)
        })
        res.once('end', () => {
          try {
            const data = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            if (!publicExitIP(data?.ip)) throw new Error('Invalid IP')
            resolve(data)
          } catch (e) {
            reject(e)
          }
        })
      }
    )
    req.once('error', reject)
    req.end()
  })
}

export async function probeExit(
  key: ExitKey,
  provider: IPProvider,
  port: number,
  connections: Connections
): Promise<ExitResult> {
  if (!port || !Object.hasOwn(exitRoutes, key) || !Object.hasOwn(IP_ENDPOINTS, provider))
    return { status: 'unavailable' }
  const url = new URL(IP_ENDPOINTS[provider])
  const signal = AbortSignal.timeout(10000)
  let socket: Socket | undefined
  try {
    socket = await tunnel(port, url.hostname, exitRoutes[key].port, signal)
    socket.on('error', () => socket?.destroy())
    // Check the actual route before sending the HTTPS request. Do not substitute
    // the default exit if the requested policy was skipped or the core reloaded.
    for (const wait of [40, 120, 350, 800, 1500]) {
      await new Promise((r) => setTimeout(r, wait))
      if (socket.destroyed || signal.aborted) break
      const node = verifiedNode(await connections(), key, url.hostname, socket.localPort ?? 0)
      if (node) return { status: 'ok', node, data: await query(socket, url, signal) }
    }
  } catch {
    return { status: 'failed' }
  } finally {
    socket?.destroy()
  }
  return { status: 'failed' }
}
