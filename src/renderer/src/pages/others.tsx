import BasePage from '@renderer/components/base/base-page'
import { useTranslation } from 'react-i18next'
import { TOOL_GROUPS } from '@renderer/utils/sections'
import { FiChevronRight } from 'react-icons/fi'
import { useNavigate } from 'react-router-dom'

const OthersPage: React.FC = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()

  return (
    <BasePage>
      <div className="silver-home">
        <header className="silver-heading app-drag">
          <h1>{t('nav.others')}</h1>
          <p>{t('others.subtitle')}</p>
        </header>
        {TOOL_GROUPS.map((group) => (
          <section key={group.titleKey} className="silver-card tool-group">
            <h2>{t(group.titleKey)}</h2>
            {group.entries.map(({ icon: Icon, labelKey, path }) => (
              <button key={path} type="button" onClick={() => navigate(path)}>
                <Icon />
                <span>{t(labelKey)}</span>
                <FiChevronRight className="ml-auto" size={17} />
              </button>
            ))}
          </section>
        ))}
      </div>
    </BasePage>
  )
}

export default OthersPage
