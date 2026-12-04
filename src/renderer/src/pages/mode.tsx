import { Button, Chip, Switch, cn } from '@heroui/react'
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
import { useTranslation } from 'react-i18next'
import { AiOutlineGlobal } from 'react-icons/ai'
import { FiChevronRight } from 'react-icons/fi'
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
    <section className="flex min-h-[200px] flex-col rounded-2xl border border-foreground/10 bg-content1 p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary">
            {icon}
          </div>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold">{title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-foreground/50">{description}</p>
          </div>
        </div>
        <Switch
          color="primary"
          size="md"
          aria-label={title}
          isSelected={enabled}
          onValueChange={onToggle}
        />
      </div>
      <dl className="mt-4 space-y-1.5 border-t border-foreground/5 pt-4 text-[11.5px]">
        {details.map((item) => (
          <div key={item.label} className="flex items-center justify-between gap-3">
            <dt className="shrink-0 text-foreground/40">{item.label}</dt>
            <dd className="truncate font-medium text-foreground/70">{item.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto flex items-center justify-between pt-4">
        <Chip
          size="sm"
          variant="flat"
          color={enabled ? 'success' : 'default'}
          classNames={{ content: 'text-[11px] font-medium' }}
        >
          {t(enabled ? 'mode.status.on' : 'mode.status.off')}
        </Chip>
        <Button
          size="sm"
          variant="light"
          className="h-7 min-w-0 gap-0.5 px-2 text-xs text-foreground/60"
          endContent={<FiChevronRight className="text-[13px]" />}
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
    { id: 'rule', icon: <TbRoute className="text-[16px]" /> },
    { id: 'global', icon: <AiOutlineGlobal className="text-[16px]" /> },
    { id: 'direct', icon: <TbDeviceIpadHorizontalBolt className="text-[16px]" /> }
  ]

  return (
    <BasePage>
      <div className="w-full px-6 py-6">
        <header>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.mode')}</h1>
          <p className="mt-1 text-sm text-foreground/50">{t('mode.subtitle')}</p>
        </header>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <ToggleCard
            icon={<AiOutlineGlobal className="text-[20px]" />}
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
            icon={<TbDeviceIpadHorizontalBolt className="text-[20px]" />}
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

        <section className="mt-4 rounded-2xl border border-foreground/10 bg-content1 p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-semibold">{t('outbound.title')}</h2>
              <p className="mt-0.5 text-xs text-foreground/50">{t('mode.outbound.desc')}</p>
            </div>
            <Chip size="sm" variant="flat" color="primary" classNames={{ content: 'text-[11px]' }}>
              {mode ? t(`outbound.modes.${mode}`) : '-'}
            </Chip>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {outboundModes.map((item) => {
              const on = mode === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeMode(item.id)}
                  className={cn(
                    'rounded-xl border p-3.5 text-left transition-colors',
                    on
                      ? 'border-primary/60 bg-primary/10'
                      : 'border-foreground/10 hover:border-foreground/25 hover:bg-default-100/40'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'flex items-center gap-1.5 text-[13px]',
                        on ? 'font-semibold text-foreground' : 'text-foreground/80'
                      )}
                    >
                      {item.icon}
                      {t(`outbound.modes.${item.id}`)}
                    </span>
                    <span
                      className={cn(
                        'grid h-4 w-4 place-items-center rounded-full border',
                        on ? 'border-primary' : 'border-foreground/30'
                      )}
                    >
                      <span
                        className={cn(
                          'h-2 w-2 rounded-full bg-primary transition-opacity',
                          on ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                    </span>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-foreground/45">
                    {t(`mode.outbound.${item.id}.desc`)}
                  </p>
                </button>
              )
            })}
          </div>
        </section>

        <p className="mt-4 text-center text-[11px] text-foreground/35">{t('mode.hint')}</p>
      </div>
    </BasePage>
  )
}

export default ModePage
