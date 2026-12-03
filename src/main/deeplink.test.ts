import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { findDeepLink, handleDeepLink, setDefaultSubscriptionLinkHandler } from './deeplink'
const protocolClient = vi.hoisted(() => ({
  isPackaged: true,
  isDefaultProtocolClient: vi.fn(),
  setAsDefaultProtocolClient: vi.fn()
}))
const notificationShow = vi.fn()
const addProfileItem = vi.fn()
const installRemotePlugin = vi.fn()
const loginPlugin = vi.fn()
const safeShowErrorBox = vi.fn()

vi.mock('electron', () => ({
  app: protocolClient,
  Notification: class {
    show(): void {
      notificationShow()
    }
  }
}))
vi.mock('i18next', () => ({ default: { t: (key: string) => key } }))
vi.mock('./config', () => ({
  addProfileItem: (...args: unknown[]) => addProfileItem(...args)
}))
vi.mock('./resolve/plugin', () => ({
  installRemotePlugin: (...args: unknown[]) => installRemotePlugin(...args),
  loginPlugin: (...args: unknown[]) => loginPlugin(...args)
}))
vi.mock('./window', () => ({ mainWindow: null }))
vi.mock('./utils/init', () => ({
  safeShowErrorBox: (...args: unknown[]) => safeShowErrorBox(...args)
}))

beforeEach(() => {
  notificationShow.mockReset()
  addProfileItem.mockReset().mockResolvedValue(undefined)
  installRemotePlugin.mockReset().mockResolvedValue({ id: 'plugin-id' })
  loginPlugin.mockReset().mockResolvedValue(undefined)
  safeShowErrorBox.mockReset()
})

describe('findDeepLink', () => {
  it('finds a supported scheme anywhere in the command line', () => {
    expect(findDeepLink(['app', '--flag', 'clash://install-config?url=x'])).toBe(
      'clash://install-config?url=x'
    )
    expect(findDeepLink(['app', 'MIHOMO://install-plugin?url=x'])).toBe(
      'MIHOMO://install-plugin?url=x'
    )
  })

  it('ignores unrelated arguments', () => {
    expect(findDeepLink(['app', '--flag'])).toBeUndefined()
  })
})

describe('setDefaultSubscriptionLinkHandler', () => {
  beforeEach(() => {
    vi.stubGlobal('process', { ...process, platform: 'darwin' })
    protocolClient.isPackaged = true
    protocolClient.isDefaultProtocolClient.mockReset().mockReturnValue(false)
    protocolClient.setAsDefaultProtocolClient.mockReset().mockReturnValue(true)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('sets both standard protocols, skipping any already handled by the app', async () => {
    protocolClient.isDefaultProtocolClient.mockImplementation((scheme) => scheme === 'clash')
    await setDefaultSubscriptionLinkHandler()
    expect(protocolClient.isDefaultProtocolClient.mock.calls).toEqual([['clash'], ['mihomo']])
    expect(protocolClient.setAsDefaultProtocolClient.mock.calls).toEqual([['mihomo']])
  })

  it('reports a registration failure after trying both standard protocols', async () => {
    protocolClient.setAsDefaultProtocolClient.mockReturnValueOnce(false)
    await expect(setDefaultSubscriptionLinkHandler()).rejects.toThrow(
      'settings.subscriptionLinks.failed'
    )
    expect(protocolClient.setAsDefaultProtocolClient.mock.calls).toEqual([['clash'], ['mihomo']])
  })

  it('requires the installed macOS app', async () => {
    protocolClient.isPackaged = false
    await expect(setDefaultSubscriptionLinkHandler()).rejects.toThrow(
      'settings.subscriptionLinks.packagedOnly'
    )
    expect(protocolClient.setAsDefaultProtocolClient).not.toHaveBeenCalled()
  })
})

describe('install-config deep link', () => {
  it.each(['clash', 'mihomo', 'clash-zxa', 'mihomo-zxa'])(
    'imports an encoded subscription URL with the %s protocol',
    async (scheme) => {
      const profileUrl = 'https://provider.example/subscription?plan=test&value=example'
      await handleDeepLink(
        `${scheme}://install-config?url=${encodeURIComponent(profileUrl)}&name=Example`
      )
      expect(addProfileItem).toHaveBeenCalledWith({
        type: 'remote',
        name: 'Example',
        url: profileUrl
      })
      expect(notificationShow).toHaveBeenCalledOnce()
    }
  )
})

describe('install-plugin deep link', () => {
  it('downloads, installs and starts login', async () => {
    const remoteUrl = 'https://provider.example/app.cpx?channel=stable'
    await handleDeepLink(`clash://install-plugin?url=${encodeURIComponent(remoteUrl)}`)

    expect(installRemotePlugin).toHaveBeenCalledWith(remoteUrl)
    expect(loginPlugin).toHaveBeenCalledWith('plugin-id')
    expect(notificationShow).toHaveBeenCalledTimes(2)
    expect(safeShowErrorBox).not.toHaveBeenCalled()
  })

  it('reports an install failure and does not start login', async () => {
    installRemotePlugin.mockRejectedValue(new Error('bad descriptor'))
    await handleDeepLink('mihomo://install-plugin?url=https%3A%2F%2Fprovider.example%2Fapp.cpx')

    expect(loginPlugin).not.toHaveBeenCalled()
    expect(safeShowErrorBox).toHaveBeenCalledWith(
      'plugins.installFailed',
      expect.stringContaining('bad descriptor')
    )
  })

  it('keeps the installed plugin when login fails and reports the login error', async () => {
    loginPlugin.mockRejectedValue(new Error('PLUGIN_LOGIN_FAILED'))
    await handleDeepLink('clash://install-plugin?url=https%3A%2F%2Fprovider.example%2Fapp.cpx')

    expect(installRemotePlugin).toHaveBeenCalledOnce()
    expect(notificationShow).toHaveBeenCalledOnce()
    expect(safeShowErrorBox).toHaveBeenCalledWith(
      'plugins.loginFailed',
      expect.stringContaining('PLUGIN_LOGIN_FAILED')
    )
  })

  it('requires the url parameter', async () => {
    await handleDeepLink('clash://install-plugin')
    expect(installRemotePlugin).not.toHaveBeenCalled()
    expect(safeShowErrorBox).toHaveBeenCalledWith(
      'plugins.installFailed',
      expect.stringContaining('profiles.error.urlParamMissing')
    )
  })
})
