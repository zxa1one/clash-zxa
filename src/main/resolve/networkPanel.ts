import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { BrowserWindow, screen } from 'electron'
import { trayLogger } from '../utils/logger'

let panel: BrowserWindow | null = null
let blurredAt = 0
const samples: (IMihomoTrafficInfo & { time: number })[] = []

export function recordPanelTraffic({ up, down }: IMihomoTrafficInfo): void {
  if (!Number.isFinite(up) || !Number.isFinite(down)) return
  samples.push({ up, down, time: Date.now() })
  if (samples.length > 30) samples.shift()
  if (panel?.isVisible()) panel.webContents.send('panelTraffic', samples)
}

export function closeNetworkPanel(): void {
  panel?.destroy()
  panel = null
}

export function toggleNetworkPanel(anchor: Electron.Rectangle): void {
  // On macOS a second click on the menu extra may blur the panel before the click arrives.
  if (panel || Date.now() - blurredAt < 180) {
    closeNetworkPanel()
    return
  }
  const area = screen.getDisplayMatching(anchor).workArea
  const width = 360
  const height = Math.min(452, area.height - 12)
  const x = Math.max(
    area.x + 6,
    Math.min(Math.round(anchor.x + (anchor.width - width) / 2), area.x + area.width - width - 6)
  )
  const y = Math.min(
    Math.max(area.y, anchor.y + anchor.height) + 5,
    area.y + area.height - height - 5
  )
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    fullscreenable: false,
    minimizable: false,
    maximizable: false,
    transparent: true,
    hasShadow: true,
    roundedCorners: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })
  panel = win
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
  win.on('closed', () => {
    if (panel === win) panel = null
  })
  win.on('blur', () => {
    if (panel === win) {
      blurredAt = Date.now()
      closeNetworkPanel()
    }
  })
  win.webContents.on('before-input-event', (_, input) => {
    if (input.key === 'Escape' && panel === win) closeNetworkPanel()
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.once('did-finish-load', () => {
    if (panel !== win) return
    win.webContents.send('panelTraffic', samples)
    win.show()
    win.focus()
  })
  const url = process.env.ELECTRON_RENDERER_URL
  const ready =
    is.dev && url
      ? win.loadURL(url + '/panel.html')
      : win.loadFile(join(__dirname, '../renderer/panel.html'))
  void ready.catch((error) => {
    if (panel !== win) return
    closeNetworkPanel()
    void trayLogger.warn('Failed to open network panel', error)
  })
}
