import { Button } from '@heroui/react'
import { getSectionByPath } from '@renderer/utils/sections'
import { FiChevronLeft } from 'react-icons/fi'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { platform } from '@renderer/utils/init'
import { isAlwaysOnTop, setAlwaysOnTop } from '@renderer/utils/ipc'
import React, { forwardRef, useLayoutEffect, useImperativeHandle, useRef, useState } from 'react'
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
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const section = getSectionByPath(pathname)
  const showBack = section.path !== pathname && !section.tabs
  const { appConfig } = useAppConfig()
  const { useWindowFrame = false } = appConfig || {}
  const [overlayWidth, setOverlayWidth] = React.useState(0)
  const [onTop, setOnTop] = useState(saveOnTop)

  const updateAlwaysOnTop = async (): Promise<void> => {
    setOnTop(await isAlwaysOnTop())
    saveOnTop = await isAlwaysOnTop()
  }

  const contentRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const pane = contentRef.current
    const overlay = (
      navigator as Navigator & {
        windowControlsOverlay?: { getTitlebarAreaRect: () => DOMRect }
      }
    ).windowControlsOverlay
    if (!pane || !overlay || platform === 'darwin' || useWindowFrame) {
      setOverlayWidth(0)
      return
    }

    // Only reserve the part of the toolbar that intersects the native caption buttons.
    const measureOverlap = (): void => {
      const width = overlay.getTitlebarAreaRect().width
      setOverlayWidth(width > 0 ? Math.max(0, pane.getBoundingClientRect().right - width) : 0)
    }
    measureOverlap()
    window.addEventListener('resize', measureOverlap)
    return () => window.removeEventListener('resize', measureOverlap)
  }, [useWindowFrame])

  useImperativeHandle(ref, () => {
    return contentRef.current as HTMLDivElement
  })

  return (
    <div ref={contentRef} className="silver-page">
      {props.title && (
        <header className="silver-bar app-drag">
          {showBack && (
            <Button
              className="app-nodrag"
              size="sm"
              variant="flat"
              isIconOnly
              title={t(section.labelKey)}
              aria-label={t(section.labelKey)}
              onPress={() => navigate(section.path)}
            >
              <FiChevronLeft size={20} />
            </Button>
          )}
          <h1 className="title truncate">{props.title}</h1>
          <div
            style={{ marginRight: overlayWidth }}
            className="header app-nodrag flex gap-1 items-center"
          >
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
        </header>
      )}
      <div
        className={`content min-h-0 flex-1 overflow-y-auto custom-scrollbar ${props.contentClassName ?? ''}`}
      >
        {props.children}
      </div>
    </div>
  )
})

BasePage.displayName = 'BasePage'
export default BasePage
