import { relayGroup } from './stability'

export const IP_ENDPOINTS = {
  'ip.sb': 'https://api.ip.sb/geoip',
  'ipwho.is': 'https://ipwho.is/',
  'ipapi.is': 'https://api.ipapi.is/',
  internetdata: 'https://api.internetdata.io/myip'
} as const
export type IPProvider = keyof typeof IP_ENDPOINTS
export const exitKeys = ['public', 'google', 'relay', 'chat', 'media', 'home', 'local'] as const
export type ExitKey = (typeof exitKeys)[number]
export type ExitResult = {
  status: 'ok' | 'unavailable' | 'failed'
  node?: string
  data?: Record<string, unknown>
}
export const exitRoutes = {
  local: { policy: 'DIRECT', port: 19310 },
  public: { policy: '🚀 节点选择', port: 19320 },
  google: { policy: 'Google AI · 美国专线', port: 19330 },
  relay: { policy: relayGroup, port: 19340 },
  chat: { policy: '💬 ChatGPT 与 Claude', port: 19350 },
  media: { policy: '🎬 视频与下载', port: 19360 },
  home: { policy: '🏠 家宽与原生 IP', port: 19370 }
} as const
export const probeSlots = 8
