import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, cn } from '@heroui/react'
import { calcTraffic } from '@renderer/utils/calc'
import UpdaterButton from '@renderer/components/updater/updater-button'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { version } from '@renderer/utils/init'
import { SECTIONS, getSectionByPath } from '@renderer/utils/sections'
import { markInitialContentPartReady } from '@renderer/utils/startup'
import { motion, useReducedMotion } from 'motion/react'
import { Key, useEffect, useLayoutEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FiArrowDown, FiArrowUp, FiChevronDown, FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import { useLocation, useNavigate } from 'react-router-dom'
import SectionTabs from './section-tabs'

const THEME_OPTIONS: { key: AppTheme; labelKey: string }[] = [
  { key: 'system', labelKey: 'settings.backgroundAuto' },
  { key: 'light', labelKey: 'settings.backgroundLight' },
  { key: 'dark', labelKey: 'settings.backgroundDark' }
]

const ThemeSwitcher: React.FC = () => {
  const { t } = useTranslation()
  const { appConfig, patchAppConfig } = useAppConfig()
  const appTheme = appConfig?.appTheme ?? 'system'
  const Icon = appTheme === 'light' ? FiSun : appTheme === 'dark' ? FiMoon : FiMonitor

  return (
    <Dropdown
      placement="top-start"
      classNames={{ content: 'z-[60] border border-foreground/10 shadow-lg' }}
    >
      <DropdownTrigger>
        <Button
          size="sm"
          variant="light"
          className="silver-switcher"
          title={t('settings.theme')}
          aria-label={t('settings.theme')}
        >
          <Icon size={18} />
          {t('settings.theme')}
          <FiChevronDown size={16} className="ml-auto" />
        </Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t('settings.theme')}
        selectionMode="single"
        selectedKeys={[appTheme]}
        onAction={(key: Key) => {
          void patchAppConfig({ appTheme: key as AppTheme })
        }}
      >
        {THEME_OPTIONS.map((option) => (
          <DropdownItem key={option.key}>{t(option.labelKey)}</DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  )
}

const TrafficMeter: React.FC = () => {
  const { t } = useTranslation()
  const [traffic, setTraffic] = useState<IMihomoTrafficInfo>()
  useEffect(
    () =>
      window.electron.ipcRenderer.on('mihomoTraffic', (_event, info) => {
        setTraffic(info as IMihomoTrafficInfo)
      }),
    []
  )

  return (
    <div className="silver-speed">
      <div title={t('traffic.download')}>
        <FiArrowDown aria-label={t('traffic.download')} />
        {traffic ? `${calcTraffic(traffic.down)}/s` : '—'}
      </div>
      <div title={t('traffic.upload')}>
        <FiArrowUp aria-label={t('traffic.upload')} />
        {traffic ? `${calcTraffic(traffic.up)}/s` : '—'}
      </div>
    </div>
  )
}

const SideNav: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const reduceMotion = useReducedMotion()
  const activeSection = getSectionByPath(pathname)

  useLayoutEffect(() => {
    markInitialContentPartReady('sider')
  }, [])

  return (
    <aside className="silver-side app-drag">
      <div className="silver-brand">
        <span aria-hidden="true" />
        <strong>Clash ZXA</strong>
      </div>
      <div className="silver-divider" aria-hidden="true" />
      <nav className="silver-nav app-nodrag">
        {SECTIONS.map((section) => {
          const Icon = section.icon
          const on = section.id === activeSection.id
          return (
            <div key={section.id}>
              <button
                type="button"
                className={cn('silver-nav-item', on && 'is-active')}
                aria-current={pathname === section.path && !section.tabs ? 'page' : undefined}
                aria-expanded={section.tabs ? on : undefined}
                onClick={() => navigate(section.path)}
              >
                {on && (
                  <motion.i
                    aria-hidden="true"
                    className="silver-selection"
                    layoutId={reduceMotion ? undefined : 'section-marker'}
                    transition={{ type: 'spring', stiffness: 460, damping: 37 }}
                  />
                )}
                <Icon aria-hidden="true" />
                <span>{t(section.labelKey)}</span>
                {section.tabs && <FiChevronDown className="silver-chevron" />}
              </button>
              {on && <SectionTabs section={section} />}
            </div>
          )
        })}
      </nav>
      <footer>
        <TrafficMeter />
        <div className="silver-divider" aria-hidden="true" />
        <div className="app-nodrag">
          <ThemeSwitcher />
        </div>
        <div className="silver-version">
          v{version}
          <UpdaterButton iconOnly />
        </div>
      </footer>
    </aside>
  )
}

export default SideNav
