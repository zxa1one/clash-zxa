import type { SectionDef } from '@renderer/utils/sections'
import { getActiveTab } from '@renderer/utils/sections'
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

  if (!section.tabs?.length) return null

  return (
    <div className="silver-subnav">
      {section.tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-current={tab.id === activeTab?.id ? 'page' : undefined}
          onClick={() => navigate(tab.path)}
        >
          {t(tab.labelKey)}
        </button>
      ))}
    </div>
  )
}

export default SectionTabs
