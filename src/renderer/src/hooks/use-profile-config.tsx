import React, { ReactNode, useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { showError } from '@renderer/utils/error-display'
import BaseConfirmModal from '@renderer/components/base/base-confirm-modal'
import {
  addProfileItem as add,
  changeCurrentProfile as change,
  getProfileConfig,
  localSwitchNeedsDnsConfirm,
  removeProfileItem as remove,
  setProfileConfig as set,
  updateProfileItem as update
} from '@renderer/utils/ipc'
import { isLocalProfile } from '../../../shared/local-config'
import { createConfigContext } from './create-config-context'

const { Provider, useConfig } = createConfigContext<IProfileConfig>({
  swrKey: 'getProfileConfig',
  fetcher: getProfileConfig,
  ipcEvent: 'profileConfigUpdated'
})

interface ProfileConfigContextType {
  profileConfig: IProfileConfig | undefined
  setProfileConfig: (config: IProfileConfig) => Promise<void>
  mutateProfileConfig: () => void
  addProfileItem: (item: Partial<IProfileItem>) => Promise<void>
  updateProfileItem: (item: IProfileItem) => Promise<void>
  removeProfileItem: (id: string) => Promise<void>
  // 只有内核成功应用配置才返回 true。
  changeCurrentProfile: (id: string) => Promise<boolean>
}

const ProfileConfigContext = React.createContext<ProfileConfigContextType | undefined>(undefined)

export const ProfileConfigProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  return (
    <Provider>
      <ProfileConfigContextWrapper>{children}</ProfileConfigContextWrapper>
    </Provider>
  )
}

const ProfileConfigContextWrapper: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { config, mutate } = useConfig()
  const { t } = useTranslation()
  const switchQueue = useRef<Promise<unknown>>(Promise.resolve())
  // 切到本地配置前的 DNS 确认，保存弹窗的结果回调。
  const [resolveDnsConfirm, setResolveDnsConfirm] = useState<((ok: boolean) => void) | null>(null)

  const withErrorHandling = useCallback(
    (action: () => Promise<void>, errorKey: string, updateTray = true) =>
      async () => {
        try {
          await action()
        } catch (e) {
          await showError(e, t(errorKey))
        } finally {
          mutate()
          if (updateTray) {
            window.electron.ipcRenderer.send('updateTrayMenu')
          }
        }
      },
    [mutate, t]
  )

  const setProfileConfig = useCallback(
    (cfg: IProfileConfig) =>
      withErrorHandling(() => set(cfg, true), 'common.error.saveProfileConfigFailed')(),
    [withErrorHandling]
  )

  const addProfileItem = useCallback(
    (item: Partial<IProfileItem>) =>
      withErrorHandling(async () => {
        await add(item)
      }, 'common.error.addProfileFailed')(),
    [withErrorHandling]
  )

  const removeProfileItem = useCallback(
    (id: string) => withErrorHandling(() => remove(id), 'common.error.deleteProfileFailed')(),
    [withErrorHandling]
  )

  const updateProfileItem = useCallback(
    (item: IProfileItem) =>
      withErrorHandling(() => update(item), 'common.error.updateProfileFailed')(),
    [withErrorHandling]
  )

  const confirmLocalSwitch = useCallback(
    async (id: string): Promise<boolean> => {
      if (!isLocalProfile(config?.items.find((item) => item.id === id))) return true
      try {
        if (!(await localSwitchNeedsDnsConfirm(id))) return true
        return await new Promise<boolean>((resolve) => setResolveDnsConfirm(() => resolve))
      } finally {
        setResolveDnsConfirm(null)
      }
    },
    [config]
  )

  const changeCurrentProfile = useCallback(
    (id: string) => {
      const task = switchQueue.current.then(async () => {
        try {
          if (!(await confirmLocalSwitch(id))) return false
          await change(id)
          return true
        } catch (error) {
          await showError(error, t('common.error.switchProfileFailed'))
          return false
        } finally {
          await mutate().catch(() => {})
          window.electron.ipcRenderer.send('updateTrayMenu')
        }
      })
      switchQueue.current = task.catch(() => {})
      return task
    },
    [confirmLocalSwitch, mutate, t]
  )

  return (
    <ProfileConfigContext.Provider
      value={{
        profileConfig: config,
        setProfileConfig,
        mutateProfileConfig: mutate,
        addProfileItem,
        removeProfileItem,
        updateProfileItem,
        changeCurrentProfile
      }}
    >
      {children}
      <BaseConfirmModal
        isOpen={resolveDnsConfirm !== null}
        title={t('dns.overrideGuard.confirmTitle')}
        content={t('dns.overrideGuard.confirmContent')}
        cancelText={t('dns.overrideGuard.keepOff')}
        confirmText={t('dns.overrideGuard.enableAnyway')}
        onCancel={() => resolveDnsConfirm?.(false)}
        onConfirm={() => resolveDnsConfirm?.(true)}
      />
    </ProfileConfigContext.Provider>
  )
}

export const useProfileConfig = (): ProfileConfigContextType => {
  const context = React.useContext(ProfileConfigContext)
  if (!context) {
    throw new Error('useProfileConfig must be used within a ProfileConfigProvider')
  }
  return context
}
