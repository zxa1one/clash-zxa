import { Button, Switch } from '@heroui/react'
import BasePage from '@renderer/components/base/base-page'
import { toast } from '@renderer/components/base/toast'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { useGroups } from '@renderer/hooks/use-groups'
import {
  mihomoCloseAllConnections,
  patchMihomoConfig,
  triggerSysProxy,
  updateTrayIcon,
  updateTrayIconImmediate
} from '@renderer/utils/ipc'
import { motion, useReducedMotion } from 'motion/react'
import { useTranslation } from 'react-i18next'
import { AiOutlineGlobal } from 'react-icons/ai'
import { FiChevronRight, FiCheck, FiZap } from 'react-icons/fi'
import { TbDeviceIpadHorizontalBolt, TbRoute } from 'react-icons/tb'
import { useNavigate } from 'react-router-dom'

interface ToggleCardProps {
  icon: React.ReactNode
  title: string
  description: string
  enabled: boolean
  onToggle: (enabled: boolean) => void | Promise<void>
  detailPath: string
  detailLabel: string
  details: { label: string; value: string }[]
}

const ToggleCard = (props: ToggleCardProps): React.JSX.Element => {
  const { icon, title, description, enabled, onToggle, detailPath, detailLabel, details } = props
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <section className="silver-card mode-toggle" data-enabled={enabled}>
      <div className="mode-summary">
        <div className="mode-emblem">{icon}</div>
        <div>
          <div className="mode-label">
            <h2>{title}</h2>
            <span>{t(enabled ? 'mode.status.on' : 'mode.status.off')}</span>
          </div>
          <p>{description}</p>
        </div>
        <Switch
          color="primary"
          aria-label={title}
          isSelected={enabled}
          onValueChange={onToggle}
          classNames={{ base: 'ml-auto', wrapper: 'mr-0 mode-track' }}
        />
      </div>
      <div className="mode-details">
        <dl>
          {details.map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd className="truncate" title={item.value}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          size="sm"
          variant="light"
          className="mode-detail-button"
          endContent={<FiChevronRight size={16} />}
          onPress={() => navigate(detailPath)}
        >
          {detailLabel}
        </Button>
      </div>
    </section>
  )
}

const ModePage: React.FC = () => {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const { appConfig, patchAppConfig } = useAppConfig()
  const { controledMihomoConfig, patchControledMihomoConfig } = useControledMihomoConfig()
  const { mutate: mutateGroups } = useGroups()
  const { autoCloseConnection = true } = appConfig || {}
  const { sysProxy } = appConfig || {}
  const sysProxyEnabled = sysProxy?.enable ?? false
  const { tun, mode } = controledMihomoConfig || {}
  const tunEnabled = tun?.enable ?? false
  const sysProxyHost = sysProxy?.host || '127.0.0.1:7890'
  const sysProxyMode =
    sysProxy?.mode === 'auto' ? t('settings.backgroundAuto') : t('sysproxy.mode.manual')
  const tunStack = tun?.stack ? tun.stack.charAt(0).toUpperCase() + tun.stack.slice(1) : '-'
  const tunDevice = tun?.device || 'utun'

  const onToggleSysproxy = async (enable: boolean): Promise<void> => {
    const previousState = !enable
    const tunState = tun?.enable ?? false
    updateTrayIconImmediate(enable, tunState)
    try {
      await patchAppConfig({ sysProxy: { enable } })
      await triggerSysProxy(enable)
      window.electron.ipcRenderer.send('updateFloatingWindow')
      window.electron.ipcRenderer.send('updateTrayMenu')
    } catch (e) {
      await patchAppConfig({ sysProxy: { enable: previousState } })
      updateTrayIconImmediate(previousState, tunState)
      toast.error(String(e))
    }
  }

  const onToggleTun = async (enable: boolean): Promise<void> => {
    updateTrayIconImmediate(sysProxyEnabled, enable)
    if (!enable) {
      await patchControledMihomoConfig({ tun: { enable } })
      window.electron.ipcRenderer.send('updateFloatingWindow')
      window.electron.ipcRenderer.send('updateTrayMenu')
      return
    }

    try {
      // 开启 TUN 需要内核具备管理员权限
      const hasPermissions = await window.electron.ipcRenderer.invoke('checkMihomoCorePermissions')
      if (!hasPermissions) {
        if (window.electron.process.platform === 'win32') {
          const confirmed = await window.electron.ipcRenderer.invoke('showTunPermissionDialog')
          if (!confirmed) {
            updateTrayIconImmediate(sysProxyEnabled, false)
            return
          }
          try {
            await window.electron.ipcRenderer.invoke('restartAsAdmin')
          } catch (error) {
            await window.electron.ipcRenderer.invoke(
              'showErrorDialog',
              t('tun.permissions.failed'),
              String(error)
            )
          }
          updateTrayIconImmediate(sysProxyEnabled, false)
          return
        }
        try {
          await window.electron.ipcRenderer.invoke('requestTunPermissions')
        } catch (error) {
          await window.electron.ipcRenderer.invoke(
            'showErrorDialog',
            t('tun.permissions.failed'),
            String(error)
          )
          updateTrayIconImmediate(sysProxyEnabled, false)
          return
        }
      }
    } catch (error) {
      console.warn('Permission check failed:', error)
    }

    await patchControledMihomoConfig({ tun: { enable }, dns: { enable: true } })
    if (enable) {
      const autoRunEnabled = await window.electron.ipcRenderer.invoke('checkAutoRun')
      if (autoRunEnabled) await window.electron.ipcRenderer.invoke('enableAutoRun')
    }
    window.electron.ipcRenderer.send('updateFloatingWindow')
    window.electron.ipcRenderer.send('updateTrayMenu')
  }

  const onChangeMode = async (nextMode: OutboundMode): Promise<void> => {
    if (nextMode === mode) return
    await patchControledMihomoConfig({ mode: nextMode })
    await patchMihomoConfig({ mode: nextMode })
    if (autoCloseConnection) await mihomoCloseAllConnections()
    mutateGroups()
    window.electron.ipcRenderer.send('updateTrayMenu')
    await updateTrayIcon()
  }

  const outboundModes: { id: OutboundMode; icon: React.ReactNode }[] = [
    { id: 'rule', icon: <TbRoute size={19} /> },
    { id: 'global', icon: <AiOutlineGlobal size={19} /> },
    { id: 'direct', icon: <TbDeviceIpadHorizontalBolt size={19} /> }
  ]

  return (
    <BasePage>
      <div className="silver-home">
        <header className="silver-heading app-drag">
          <h1>{t('nav.mode')}</h1>
          <p>{t('mode.subtitle')}</p>
        </header>

        <div className="mode-stack">
          <ToggleCard
            icon={<AiOutlineGlobal size={26} />}
            title={t('sysproxy.title')}
            description={t('mode.systemProxy.desc')}
            enabled={sysProxyEnabled}
            onToggle={onToggleSysproxy}
            detailPath="/sysproxy"
            detailLabel={t('mode.detail')}
            details={[
              { label: t('sysproxy.host.title'), value: sysProxyHost },
              { label: t('sysproxy.mode.title'), value: sysProxyMode }
            ]}
          />
          <ToggleCard
            icon={<TbDeviceIpadHorizontalBolt size={26} />}
            title={t('tun.title')}
            description={t('mode.tun.desc')}
            enabled={tunEnabled}
            onToggle={onToggleTun}
            detailPath="/tun"
            detailLabel={t('mode.detail')}
            details={[
              { label: t('tun.stack.title'), value: tunStack },
              { label: t('tun.device.title'), value: tunDevice }
            ]}
          />
        </div>

        <section className="silver-card mode-outbound">
          <div className="mode-label">
            <h2>{t('outbound.title')}</h2>
            <p>{t('mode.outbound.desc')}</p>
          </div>
          <div className="mode-options">
            {outboundModes.map((item) => {
              const on = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onChangeMode(item.id)}
                >
                  {on && (
                    <motion.div
                      aria-hidden="true"
                      className="silver-selection"
                      layoutId={reduceMotion ? undefined : 'mode-marker'}
                      transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    />
                  )}
                  <span>
                    {item.icon}
                    {t(`outbound.modes.${item.id}`)}
                    <i>{on && <FiCheck size={13} strokeWidth={3} />}</i>
                  </span>
                  <p>{t(`mode.outbound.${item.id}.desc`)}</p>
                </button>
              )
            })}
          </div>
        </section>
        <p className="mode-hint">
          <FiZap size={15} />
          {t('mode.hint')}
        </p>
      </div>
    </BasePage>
  )
}

export default ModePage
