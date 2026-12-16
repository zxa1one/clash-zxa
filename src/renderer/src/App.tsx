import { useTheme } from 'next-themes'
import { Suspense, useCallback, useEffect, useRef } from 'react'
import { useLocation, useNavigate, useRoutes } from 'react-router-dom'
import routes, { useDeferredRoutePreload } from '@renderer/routes'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { applyTheme, setNativeTheme, setTitleBarOverlay } from '@renderer/utils/ipc'
import { platform } from '@renderer/utils/init'
import { TitleBarOverlayOptions } from 'electron'
import { useTrafficLogger } from '@renderer/hooks/use-traffic-logger'
import { useDnsOverrideAutoDisabledNotice } from '@renderer/hooks/use-dns-override-notice'
import { hasPendingPluginFile, subscribePluginFile } from '@renderer/utils/plugin-file-open'
import { DEFAULT_ENABLE_TRAFFIC_LOGGER } from '../../shared/appConfig'
import { markInitialContentPartReady } from './utils/startup'
import SideNav from './components/layout/side-nav'
import TrayTraffic from './components/layout/tray-traffic'
import './assets/silver.css'

const FirstContentReady: React.FC = () => {
  const { appConfig } = useAppConfig()
  const location = useLocation()
  const sent = useRef(false)

  useEffect(() => {
    const ready = Boolean(appConfig) && location.pathname !== '/'
    if (!ready || sent.current) return
    sent.current = true
    markInitialContentPartReady('route')
  }, [appConfig, location.pathname])

  return null
}

const App: React.FC = () => {
  const { appConfig } = useAppConfig()
  const {
    enableTrafficLogger = DEFAULT_ENABLE_TRAFFIC_LOGGER,
    appTheme = 'system',
    customTheme,
    useWindowFrame = false
  } = appConfig || {}
  useTrafficLogger(enableTrafficLogger)
  useDnsOverrideAutoDisabledNotice()
  useDeferredRoutePreload()

  const navigate = useNavigate()
  const location = useLocation()
  const page = useRoutes(routes)
  const { systemTheme, setTheme } = useTheme()

  useEffect(() => {
    const openPluginImport = (): void => {
      navigate('/profiles')
    }
    const unsubscribe = subscribePluginFile(openPluginImport)
    if (hasPendingPluginFile()) openPluginImport()
    return unsubscribe
  }, [navigate])

  const setTitlebar = useCallback((): void => {
    if (!useWindowFrame && platform !== 'darwin') {
      const options = { height: 47 } as TitleBarOverlayOptions
      try {
        options.color = window.getComputedStyle(document.documentElement).backgroundColor
        options.symbolColor = window.getComputedStyle(document.documentElement).color
        setTitleBarOverlay(options)
      } catch {
        // ignore
      }
    }
  }, [useWindowFrame])

  useEffect(() => {
    setNativeTheme(appTheme)
    setTheme(appTheme)
    setTitlebar()
  }, [appTheme, systemTheme, setTheme, setTitlebar])

  useEffect(() => {
    applyTheme(customTheme || 'default.css').then(() => {
      setTitlebar()
    })
  }, [customTheme, setTitlebar])

  return (
    <div
      className="silver-shell"
      data-page={location.pathname.slice(1)}
      data-frame={useWindowFrame ? 'native' : platform}
      data-theme={customTheme || 'default.css'}
    >
      <SideNav />
      <TrayTraffic />
      <main className="silver-stage">
        <div className="silver-sky" aria-hidden="true">
          <div className="silver-aura" />
          <div className="silver-portrait" />
        </div>
        <div className="silver-pane">
          <Suspense fallback={null}>
            {page}
            <FirstContentReady />
          </Suspense>
        </div>
      </main>
    </div>
  )
}

export default App
