import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  FiArrowDown,
  FiArrowUp,
  FiArrowUpRight,
  FiEye,
  FiEyeOff,
  FiRefreshCw,
  FiMapPin
} from 'react-icons/fi'
import { FaCloudflare, FaGithub } from 'react-icons/fa'
import { FcGoogle } from 'react-icons/fc'
import { t } from 'i18next'
import { initI18n } from '../../shared/i18n'
import { calcTraffic } from './utils/calc'
import {
  DEFAULT_LATENCY_TARGETS,
  IP_ENDPOINTS,
  parseProvider,
  type IPInfo,
  type IPProvider
} from './utils/network-info'
import {
  fetchIPInfo,
  fetchNetworkExit,
  getAppConfig,
  getControledMihomoConfig,
  measureLatency,
  showMainWindow
} from './utils/ipc'
import './assets/panel.css'

type Sample = IMihomoTrafficInfo & { time: number }
let history: Sample[] = []
let updateChart: ((points: Sample[]) => void) | undefined
window.electron.ipcRenderer.on('panelTraffic', (_, points) => {
  history = points as Sample[]
  updateChart?.(history)
})

function Traffic(): React.JSX.Element {
  const [samples, setSamples] = useState(history)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    updateChart = setSamples
    setSamples(history)
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      updateChart = undefined
      clearInterval(timer)
    }
  }, [])
  const recent = samples.filter((p) => now - p.time < 30000)
  const latest = recent.at(-1)
  const active = latest && now - latest.time < 4000
  const peak = Math.max(1024, ...recent.flatMap((p) => [p.down, p.up]))
  return (
    <section className="traffic">
      <div className="readouts">
        {(['down', 'up'] as const).map((key) => {
          const [value, unit] = active ? calcTraffic(latest[key]).split(' ') : ['—', '']
          return (
            <div key={key} className={key}>
              <span>
                {key === 'down' ? <FiArrowDown /> : <FiArrowUp />}
                {t(key === 'down' ? 'traffic.download' : 'traffic.upload')}
              </span>
              <b>{value}</b>
              <small>{unit && unit + '/s'}</small>
            </div>
          )
        })}
      </div>
      <svg className="chart" viewBox="0 0 312 68" aria-hidden="true">
        {[12, 36, 60].map((y) => (
          <path key={y} d={'M0 ' + y + 'h312'} stroke="var(--line)" strokeDasharray="3 4" />
        ))}
        {(['down', 'up'] as const).map((key) => {
          if (!recent.length) return null
          const start = ((30 - recent.length) * 312) / 29
          const line = recent
            .map(
              (p, i) =>
                (i ? 'L' : 'M') + (start + (i * 312) / 29) + ' ' + (63 - (p[key] / peak) * 57)
            )
            .join(' ')
          return (
            <g key={key} className={key}>
              <defs>
                <linearGradient id={key} x1="0" y1="0" x2="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".28" />
                  <stop offset="1" stopColor="currentColor" stopOpacity=".01" />
                </linearGradient>
              </defs>
              <path d={line + ' L312 68 H' + start + 'Z'} fill={'url(#' + key + ')'} />
              <path
                d={line}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
                fill="none"
              />
            </g>
          )
        })}
      </svg>
    </section>
  )
}

function Panel({ provider, mode }: { provider: IPProvider; mode?: string }): React.JSX.Element {
  const [ip, setIp] = useState<IPInfo | null>()
  const [masked, setMasked] = useState(() => localStorage.getItem('panelHideIP') === 'true')
  const [tick, setTick] = useState(0)
  const [latency, setLatency] = useState<(number | null | undefined)[]>([])
  useEffect(() => {
    let alive = true
    setIp(undefined)
    setLatency([])
    void fetchNetworkExit('public', provider)
      .then((result) =>
        result.status === 'unavailable' ? fetchIPInfo(IP_ENDPOINTS[provider]) : (result.data ?? {})
      )
      .then((result) => {
        const data = parseProvider(provider, result as Record<string, unknown>)
        if (alive) setIp(data.ip ? data : null)
      })
      .catch(() => {
        if (alive) setIp(null)
      })
    DEFAULT_LATENCY_TARGETS.forEach(({ url }, i) => {
      void measureLatency(url)
        .catch(() => null)
        .then((value) => {
          if (alive)
            setLatency((list) => {
              const next = [...list]
              next[i] = value
              return next
            })
        })
    })
    return () => {
      alive = false
    }
  }, [provider, tick])
  const pending =
    ip === undefined || DEFAULT_LATENCY_TARGETS.some((_, i) => latency[i] === undefined)
  const location = [ip?.city, ip?.country].filter(Boolean).join(' · ')
  return (
    <main>
      <header>
        <h1>{t('network.title')}</h1>
        {mode && <span className="mode">{t('outbound.modes.' + mode)}</span>}
        <button
          title={t('common.refresh')}
          disabled={pending}
          onClick={() => setTick((n) => n + 1)}
        >
          <FiRefreshCw />
        </button>
      </header>
      <div className="address">
        <strong>
          {masked
            ? '•••.•••.•••.•••'
            : (ip?.ip ?? t(ip === null ? 'network.fetchFailed' : 'common.loading'))}
        </strong>
        {ip && (
          <button
            aria-label={t('network.ipAddress')}
            aria-pressed={masked}
            onClick={() => {
              localStorage.setItem('panelHideIP', String(!masked))
              setMasked(!masked)
            }}
          >
            {masked ? <FiEyeOff /> : <FiEye />}
          </button>
        )}
      </div>
      <div className="location">
        <FiMapPin />
        {masked ? '—' : location || ip?.org || '—'}
      </div>
      <Traffic />
      <section className="delays" aria-busy={pending}>
        <h2>{t('network.latency.title')}</h2>
        {DEFAULT_LATENCY_TARGETS.map(({ name }, i) => {
          const ms = latency[i]
          const bars = ms == null ? 0 : ms < 100 ? 4 : ms < 200 ? 3 : ms < 400 ? 2 : 1
          return (
            <div key={name} className="target">
              {i === 0 ? <FcGoogle /> : i === 1 ? <FaCloudflare color="#f68a26" /> : <FaGithub />}
              {name}
              <span>
                {ms === undefined ? '…' : ms === null ? t('network.latency.timeout') : ms + ' ms'}
              </span>
              <i className={'bars level-' + bars}>
                {[1, 2, 3, 4].map((n) => (
                  <i key={n} style={{ height: n * 3 + 1, opacity: n <= bars ? 1 : 0.2 }} />
                ))}
              </i>
            </div>
          )
        })}
      </section>
      <button className="open" onClick={() => void showMainWindow().then(() => window.close())}>
        Clash ZXA <FiArrowUpRight />
      </button>
    </main>
  )
}

async function start(): Promise<void> {
  const [config, core] = await Promise.all([
    getAppConfig().catch(() => undefined),
    getControledMihomoConfig().catch(() => undefined)
  ])
  document.documentElement.dataset.theme =
    config?.appTheme && config.appTheme !== 'system'
      ? config.appTheme
      : matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
  await initI18n({ lng: config?.language ?? 'zh-CN' })
  const root = document.getElementById('root')
  if (!root) return
  createRoot(root).render(
    <Panel provider={config?.networkIPProvider ?? 'ip.sb'} mode={core?.mode} />
  )
}
void start()
