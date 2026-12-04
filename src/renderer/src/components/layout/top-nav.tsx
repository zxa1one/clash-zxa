import { Button, Dropdown, DropdownItem, DropdownMenu, DropdownTrigger, cn } from '@heroui/react'
import DinoIcon from '@renderer/components/layout/dino-icon'
import UpdaterButton from '@renderer/components/updater/updater-button'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { platform } from '@renderer/utils/init'
import { SECTIONS, getSectionByPath } from '@renderer/utils/sections'
import { markInitialContentPartReady } from '@renderer/utils/startup'
import { Key, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { FiMonitor, FiMoon, FiSun } from 'react-icons/fi'
import { useLocation, useNavigate } from 'react-router-dom'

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
      placement="bottom-start"
      classNames={{ content: 'z-[60] border border-foreground/10 shadow-lg' }}
    >
      <DropdownTrigger>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          className="text-foreground/70"
          title={t('settings.theme')}
          aria-label={t('settings.theme')}
        >
          <Icon className="text-[17px] text-foreground/75" />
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

/** 顶部一级导航：代理模式 / 订阅管理 / 网络信息 / 其他 / 设置 */
const TopNav: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { appConfig } = useAppConfig()
  const { useWindowFrame = false } = appConfig || {}
  const activeSection = getSectionByPath(pathname)

  const macInset = platform === 'darwin' && !useWindowFrame
  const winControls = platform === 'win32' && !useWindowFrame

  useLayoutEffect(() => {
    // 首屏门控沿用原有分区名，避免启动逻辑改动
    markInitialContentPartReady('sider')
  }, [])

  return (
    <header
      className={cn(
        'app-drag relative z-30 grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 border-b border-foreground/10 bg-content1/70 backdrop-blur',
        macInset ? 'pl-[76px]' : 'pl-4',
        winControls ? 'pr-[140px]' : 'pr-3'
      )}
    >
      <div className="app-nodrag flex min-w-0 items-center gap-2">
        <DinoIcon className="h-8 w-8 shrink-0 text-foreground" />
        <span className="hidden truncate text-[15px] font-bold tracking-tight min-[900px]:inline">
          Clash ZXA
        </span>
        <ThemeSwitcher />
      </div>

      <nav className="app-nodrag flex items-center gap-0.5 rounded-xl bg-default-100/70 p-1">
        {SECTIONS.map((section) => {
          const Icon = section.icon
          const on = section.id === activeSection.id
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => navigate(section.path)}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] transition-colors',
                on
                  ? 'bg-content1 font-semibold text-foreground shadow-sm'
                  : 'text-foreground/70 hover:text-foreground'
              )}
            >
              <Icon className="hidden text-[15px] lg:block" />
              <span className="whitespace-nowrap">{t(section.labelKey)}</span>
            </button>
          )
        })}
      </nav>

      <div className="app-nodrag flex min-w-0 items-center justify-end gap-1">
        <UpdaterButton />
      </div>
    </header>
  )
}

export default TopNav
