import { useTheme } from 'next-themes'
import { Suspense, useCallback, useEffect, useRef, type CSSProperties } from 'react'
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
import { getSectionByPath } from './utils/sections'
import { PageChromeContext, type PageChrome } from './components/layout/page-chrome'
import TopNav from './components/layout/top-nav'
import SectionTabs from './components/layout/section-tabs'
import TrayTraffic from './components/layout/tray-traffic'
/** 不同路由对应的页面外框：分区落地页自己画标题，复用页面只保留操作栏 */
function getPageChrome(pathname: string): PageChrome {
  if (pathname === '/mode' || pathname === '/others') return 'none'
  if (['/profiles', '/proxies', '/rules', '/network', '/settings'].includes(pathname)) {
    return 'no-title'
  }
  return 'full'
}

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
  const section = getSectionByPath(location.pathname)
  const chrome = getPageChrome(location.pathname)
  const topOffset = 56 + (section.tabs?.length ? 40 : 0)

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
    <PageChromeContext.Provider value={chrome}>
      <div
        className="flex h-screen w-full flex-col overflow-hidden"
        style={{ '--app-top-offset': `${topOffset}px` } as CSSProperties}
      >
        <TopNav />
        <TrayTraffic />
        {section.tabs?.length ? <SectionTabs section={section} /> : null}
        <div className="relative min-h-0 flex-1 overflow-hidden bg-background">
          <div className="mx-auto h-full w-full max-w-[960px]">
            <Suspense fallback={<div className="h-full w-full bg-content1" />}>
              {page}
              <FirstContentReady />
            </Suspense>
          </div>
        </div>
      </div>
    </PageChromeContext.Provider>
  )
}

export default App
