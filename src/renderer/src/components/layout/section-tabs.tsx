import { cn } from '@heroui/react'
import type { SectionDef } from '@renderer/utils/sections'
import { getActiveTab } from '@renderer/utils/sections'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'

interface Props {
  section: SectionDef
}

/** 分区内的二级标签（目前仅“网络信息”使用） */
const SectionTabs = (props: Props): React.JSX.Element | null => {
  const { section } = props
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const activeTab = getActiveTab(section, pathname)

  const onNavigate = useCallback(
    (path: string): void => {
      if (path !== pathname) navigate(path)
    },
    [navigate, pathname]
  )

  if (!section.tabs?.length) return null

  return (
    <div className="app-drag relative z-20 flex h-10 shrink-0 items-center gap-1 border-b border-foreground/10 bg-background/60 px-4">
      {section.tabs.map((tab) => {
        const on = tab.id === activeTab?.id
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onNavigate(tab.path)}
            className={cn(
              'app-nodrag relative flex h-full items-center px-3 text-[13px] transition-colors',
              on ? 'font-semibold text-foreground' : 'text-foreground/55 hover:text-foreground'
            )}
          >
            {t(tab.labelKey)}
            <span
              className={cn(
                'absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary transition-opacity',
                on ? 'opacity-100' : 'opacity-0'
              )}
            />
          </button>
        )
      })}
    </div>
  )
}

export default SectionTabs
