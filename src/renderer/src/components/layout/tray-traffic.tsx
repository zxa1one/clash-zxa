import React, { useCallback, useEffect, useRef } from 'react'
import { useAppConfig } from '@renderer/hooks/use-app-config'
import { useControledMihomoConfig } from '@renderer/hooks/use-controled-mihomo-config'
import { calcTraffic } from '@renderer/utils/calc'
import { getTrayTrafficStyle, updateTrayIcon } from '@renderer/utils/ipc'
import { platform } from '@renderer/utils/init'
import trayIconBase64 from '../../../../../resources/paimon-idle.png?inline'

// 固定宽高，同步渲染避免闪烁
const ICON_W = 156
const ICON_H = 36
let trafficCanvas: HTMLCanvasElement | null = null
let trafficCtx: CanvasRenderingContext2D | null = null
const trafficIcon = new Image()
let trafficIconLoaded = false
trafficIcon.onload = () => {
  trafficIconLoaded = true
}
trafficIcon.src = trayIconBase64

// 主进程下发的托盘样式（见 getTrayTrafficStyle）。拿不到时退回内置图标和黑色文字，
// 也就是原来的 template image 行为。
let trayLogo: HTMLImageElement | null = null
let trayTextColor = 'black'
let trayIconColored = true

function renderTrafficIcon(upload: number, download: number): string {
  if (!trafficCanvas) {
    trafficCanvas = document.createElement('canvas')
    trafficCanvas.width = ICON_W
    trafficCanvas.height = ICON_H
    trafficCtx = trafficCanvas.getContext('2d')
  }
  if (!trafficCtx) {
    return trayIconBase64
  }
  const ctx = trafficCtx
  ctx.clearRect(0, 0, ICON_W, ICON_H)
  const logo = trayLogo ?? (trafficIconLoaded ? trafficIcon : null)
  if (logo) {
    ctx.drawImage(logo, 0, 0, ICON_H, ICON_H)
  }
  ctx.font = 'bold 18px "PingFang SC"'
  ctx.fillStyle = trayTextColor
  ctx.textAlign = 'right'
  ctx.fillText(`${calcTraffic(upload)}/s`, ICON_W, 15)
  ctx.fillText(`${calcTraffic(download)}/s`, ICON_W, 34)
  return trafficCanvas.toDataURL('image/png')
}

/**
 * macOS 菜单栏网速。原来挂在侧栏的连接卡片上，改版去掉侧栏后需要常驻挂载，
 * 否则「在状态栏显示网速」这个开关不生效。
 */
const TrayTraffic: React.FC = () => {
  const { appConfig } = useAppConfig()
  const { controledMihomoConfig } = useControledMihomoConfig()
  const {
    showTraffic = false,
    disableTrayIconColor = false,
    trayTrafficTextColor = 'auto'
  } = appConfig || {}
  const sysProxyEnabled = appConfig?.sysProxy?.enable
  const tunEnabled = controledMihomoConfig?.tun?.enable

  const currentUploadRef = useRef<number | undefined>(undefined)
  const currentDownloadRef = useRef<number | undefined>(undefined)
  const hasShowTrafficRef = useRef(false)
  const showTrafficRef = useRef(showTraffic)
  showTrafficRef.current = showTraffic

  const handleTraffic = useCallback((_e: unknown, ...args: unknown[]) => {
    const info = args[0] as IMihomoTrafficInfo
    if (platform !== 'darwin' || !showTrafficRef.current) return
    const { up, down } = info
    if (up !== currentUploadRef.current || down !== currentDownloadRef.current) {
      currentUploadRef.current = up
      currentDownloadRef.current = down
      const png = renderTrafficIcon(up, down)
      window.electron.ipcRenderer.send('trayIconUpdate', png, true, trayIconColored)
    }
  }, [])

  useEffect(() => {
    return window.electron.ipcRenderer.on('mihomoTraffic', handleTraffic)
  }, [handleTraffic])

  // 开关切换时同步托盘图标状态
  useEffect(() => {
    if (platform !== 'darwin') return
    if (showTraffic) {
      currentUploadRef.current = undefined
      currentDownloadRef.current = undefined
      const png = renderTrafficIcon(0, 0)
      window.electron.ipcRenderer.send('trayIconUpdate', png, true, trayIconColored)
      hasShowTrafficRef.current = true
    } else if (hasShowTrafficRef.current) {
      window.electron.ipcRenderer.send('trayIconUpdate', trayIconBase64, false, false)
      hasShowTrafficRef.current = false
      updateTrayIcon().catch(() => {})
    }
  }, [showTraffic])

  // 系统代理 / 虚拟网卡状态色、文字颜色变化时重绘
  useEffect(() => {
    if (platform !== 'darwin' || !showTraffic) return
    let cancelled = false
    const syncTrayStyle = async (): Promise<void> => {
      const style = await getTrayTrafficStyle()
      let logo: HTMLImageElement | null = null
      if (style.icon) {
        const image = new Image()
        image.src = style.icon
        try {
          await image.decode()
          logo = image
        } catch {
          logo = null
        }
      }
      if (cancelled) return
      trayLogo = logo
      trayTextColor = style.textColor
      trayIconColored = style.colored
      const png = renderTrafficIcon(currentUploadRef.current ?? 0, currentDownloadRef.current ?? 0)
      window.electron.ipcRenderer.send('trayIconUpdate', png, true, style.colored)
    }
    syncTrayStyle().catch(() => {})
    return (): void => {
      cancelled = true
    }
  }, [showTraffic, sysProxyEnabled, tunEnabled, disableTrayIconColor, trayTrafficTextColor])

  return null
}

export default TrayTraffic
