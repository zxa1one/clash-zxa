import { Button, Divider } from '@heroui/react'
import { usePageChrome } from '@renderer/components/layout/page-chrome'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { platform } from '@renderer/utils/init'
import { isAlwaysOnTop, setAlwaysOnTop } from '@renderer/utils/ipc'
import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { RiPushpin2Fill, RiPushpin2Line } from 'react-icons/ri'
import { useTranslation } from 'react-i18next'

interface Props {
  title?: React.ReactNode
  header?: React.ReactNode
  children?: React.ReactNode
  contentClassName?: string
}
let saveOnTop = false

const BasePage = forwardRef<HTMLDivElement, Props>((props, ref) => {
  const { t } = useTranslation()
  const chrome = usePageChrome()
  const { appConfig } = useAppConfig()
  const { useWindowFrame = false } = appConfig || {}
  const [overlayWidth, setOverlayWidth] = React.useState(0)
  const [onTop, setOnTop] = useState(saveOnTop)

  const updateAlwaysOnTop = async (): Promise<void> => {
    setOnTop(await isAlwaysOnTop())
    saveOnTop = await isAlwaysOnTop()
  }

  useEffect(() => {
    if (platform !== 'darwin' && !useWindowFrame) {
      try {
        // @ts-ignore windowControlsOverlay
        const windowControlsOverlay = window.navigator.windowControlsOverlay
        const width = window.innerWidth - windowControlsOverlay.getTitlebarAreaRect().width
        // 某些环境（如普通浏览器）会返回 0 宽标题栏，此时不做偏移
        setOverlayWidth(width > 0 && width < 200 ? width : 0)
      } catch {
        // ignore
      }
    }
  }, [useWindowFrame])

  const contentRef = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => {
    return contentRef.current as HTMLDivElement
  })

  const showBar = chrome !== 'none'
  const showTitle = chrome === 'full'
  // 顶层导航会占掉一部分视口高度，内容区按 --app-top-offset 扣除
  const contentHeight =
    chrome === 'none'
      ? 'calc(100vh - var(--app-top-offset, 0px))'
      : 'calc(100vh - 49px - var(--app-top-offset, 0px))'

  return (
    <div ref={contentRef} className="w-full h-full overflow-hidden">
      {showBar && (
        <div className="z-40 h-12.25 w-full bg-background">
          <div className="app-drag p-2 flex justify-between h-12">
            {showTitle ? (
              <div className="title min-w-0 h-full truncate whitespace-nowrap text-lg leading-8">
                {props.title}
              </div>
            ) : (
              <div className="min-w-0 flex-1" />
            )}
            <div style={{ marginRight: overlayWidth }} className="header flex gap-1 h-full">
              {props.header}
              <Button
                size="sm"
                className="app-nodrag"
                isIconOnly
                title={t('common.pinWindow')}
                variant="light"
                color={onTop ? 'primary' : 'default'}
                onPress={async () => {
                  await setAlwaysOnTop(!onTop)
                  await updateAlwaysOnTop()
                }}
                startContent={
                  onTop ? (
                    <RiPushpin2Fill className="text-lg" />
                  ) : (
                    <RiPushpin2Line className="text-lg" />
                  )
                }
              />
            </div>
          </div>
          <Divider />
        </div>
      )}
      <div
        className={`content ${props.contentClassName ?? ''} overflow-y-auto custom-scrollbar`}
        style={{ height: contentHeight }}
      >
        {props.children}
      </div>
    </div>
  )
})

BasePage.displayName = 'BasePage'
export default BasePage
