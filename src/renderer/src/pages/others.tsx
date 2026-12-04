import { cn } from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import { useTranslation } from 'react-i18next'
import type { IconType } from 'react-icons'
import { FiChevronRight } from 'react-icons/fi'
import {
  TbActivity,
  TbArrowsExchange,
  TbCloudDownload,
  TbCpu,
  TbWorld,
  TbFileText,
  TbLayersSubtract,
  TbRadar2,
  TbAdjustmentsHorizontal
} from 'react-icons/tb'
import { useNavigate } from 'react-router-dom'

interface Entry {
  path: string
  labelKey: string
  icon: IconType
}

interface Group {
  titleKey: string
  entries: Entry[]
}

const GROUPS: Group[] = [
  {
    titleKey: 'others.group.monitor',
    entries: [
      { path: '/connections', labelKey: 'sider.cards.connections', icon: TbArrowsExchange },
      { path: '/logs', labelKey: 'sider.cards.logs', icon: TbFileText },
      { path: '/traffic', labelKey: 'sider.cards.traffic', icon: TbActivity }
    ]
  },
  {
    titleKey: 'others.group.config',
    entries: [
      { path: '/dns', labelKey: 'sider.cards.dns', icon: TbWorld },
      { path: '/sniffer', labelKey: 'sider.cards.sniff', icon: TbRadar2 },
      { path: '/override', labelKey: 'sider.cards.override', icon: TbAdjustmentsHorizontal },
      { path: '/resources', labelKey: 'sider.cards.resources', icon: TbCloudDownload },
      { path: '/substore', labelKey: 'sider.cards.substore', icon: TbLayersSubtract },
      { path: '/mihomo', labelKey: 'sider.cards.core', icon: TbCpu }
    ]
  }
]

const OthersPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <BasePage>
      <div className="w-full px-6 py-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.others')}</h1>
          <p className="mt-1 text-sm text-foreground/50">{t('others.subtitle')}</p>
        </header>

        {GROUPS.map((group) => (
          <section key={group.titleKey} className="mt-6">
            <h2 className="px-1 text-[11px] font-semibold tracking-[0.12em] text-foreground/40 uppercase">
              {t(group.titleKey)}
            </h2>
            <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {group.entries.map((entry) => {
                const Icon = entry.icon
                return (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => navigate(entry.path)}
                    className={cn(
                      'group flex min-h-[112px] flex-col items-start justify-between gap-3 rounded-2xl border border-foreground/10 bg-content1 p-4 text-left transition-colors',
                      'hover:border-foreground/20 hover:bg-default-100/50'
                    )}
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-default-100 text-foreground/70 transition-colors group-hover:text-primary">
                      <Icon className="text-[20px]" />
                    </span>
                    <span className="flex w-full items-center justify-between gap-2">
                      <span className="min-w-0 truncate text-[13.5px] font-medium">
                        {t(entry.labelKey)}
                      </span>
                      <FiChevronRight className="shrink-0 text-[15px] text-foreground/30 transition-colors group-hover:text-foreground/60" />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </BasePage>
  )
}

export default OthersPage
