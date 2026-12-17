import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { closeNetworkPanel, recordPanelTraffic, toggleNetworkPanel } from './networkPanel'

const windows: PanelWindow[] = []
class PanelWindow extends EventEmitter {
  visible = false
  webContents = Object.assign(new EventEmitter(), { send: vi.fn(), setWindowOpenHandler: vi.fn() })
  constructor(readonly bounds: Electron.Rectangle) {
    super()
    windows.push(this)
  }
  loadFile = vi.fn().mockResolvedValue(undefined)
  setVisibleOnAllWorkspaces = vi.fn()
  focus = vi.fn()
  show = (): void => {
    this.visible = true
  }
  isVisible = (): boolean => this.visible
  destroy = (): void => {
    this.visible = false
    this.emit('closed')
  }
}
vi.mock('electron', () => ({
  get BrowserWindow() {
    return PanelWindow
  },
  screen: {
    getDisplayMatching: () => ({ workArea: { x: -1440, y: 25, width: 1440, height: 875 } })
  }
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../utils/logger', () => ({ trayLogger: { warn: vi.fn() } }))

const anchor = { x: -40, y: 0, width: 18, height: 25 }
beforeEach(() => {
  closeNetworkPanel()
  windows.length = 0
})

describe('macOS network panel', () => {
  it('fits underneath the menu extra on a secondary display and toggles closed', () => {
    toggleNetworkPanel(anchor)
    const panel = windows[0]
    panel.webContents.emit('did-finish-load')
    expect(panel.visible).toBe(true)
    expect(panel.bounds.x + panel.bounds.width).toBeLessThan(0)
    expect(panel.bounds.y).toBeGreaterThanOrEqual(25)
    toggleNetworkPanel(anchor)
    expect(panel.visible).toBe(false)
    expect(windows).toHaveLength(1)
  })
  it('keeps the latest 30 valid samples and stops delivery after Escape', () => {
    for (let i = 0; i < 32; i++) recordPanelTraffic({ down: i, up: i })
    recordPanelTraffic({ down: NaN, up: 1 })
    toggleNetworkPanel(anchor)
    const panel = windows[0]
    panel.webContents.emit('did-finish-load')
    const [channel, points] = panel.webContents.send.mock.calls[0]
    expect(channel).toBe('panelTraffic')
    expect(points).toHaveLength(30)
    expect(points[0].down).toBe(2)
    recordPanelTraffic({ down: 32, up: 32 })
    expect(panel.webContents.send).toHaveBeenCalledTimes(2)
    panel.webContents.emit('before-input-event', {}, { key: 'Escape' })
    recordPanelTraffic({ down: 33, up: 33 })
    expect(panel.webContents.send).toHaveBeenCalledTimes(2)
    expect(panel.visible).toBe(false)
  })
  it('does not reopen a dismissed panel when the same click reaches the tray', () => {
    toggleNetworkPanel(anchor)
    const panel = windows[0]
    panel.webContents.emit('did-finish-load')
    panel.emit('blur')
    toggleNetworkPanel(anchor)
    expect(panel.visible).toBe(false)
    expect(windows).toHaveLength(1)
  })
})
