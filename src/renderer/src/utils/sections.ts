import type { IconType } from 'react-icons'
import { FiActivity, FiGrid, FiList, FiPower, FiSettings } from 'react-icons/fi'
import {
  TbActivity,
  TbArrowsExchange,
  TbCloudDownload,
  TbCpu,
  TbWorld,
  TbFileText,
  TbLayersSubtract,
  TbRadar2,
  TbAdjustmentsHorizontal
} from 'react-icons/tb'

interface Entry {
  path: string
  labelKey: string
  icon: IconType
}

interface Group {
  titleKey: string
  entries: Entry[]
}

export const TOOL_GROUPS: Group[] = [
  {
    titleKey: 'others.group.monitor',
    entries: [
      { path: '/connections', labelKey: 'sider.cards.connections', icon: TbArrowsExchange },
      { path: '/logs', labelKey: 'sider.cards.logs', icon: TbFileText },
      { path: '/traffic', labelKey: 'sider.cards.traffic', icon: TbActivity }
    ]
  },
  {
    titleKey: 'others.group.config',
    entries: [
      { path: '/dns', labelKey: 'sider.cards.dns', icon: TbWorld },
      { path: '/sniffer', labelKey: 'sider.cards.sniff', icon: TbRadar2 },
      { path: '/override', labelKey: 'sider.cards.override', icon: TbAdjustmentsHorizontal },
      { path: '/resources', labelKey: 'sider.cards.resources', icon: TbCloudDownload },
      { path: '/substore', labelKey: 'sider.cards.substore', icon: TbLayersSubtract },
      { path: '/mihomo', labelKey: 'sider.cards.core', icon: TbCpu }
    ]
  }
]

export type SectionId = 'mode' | 'subs' | 'network' | 'others' | 'settings'

export interface SectionTab {
  id: string
  path: string
  labelKey: string
}

export interface SectionDef {
  id: SectionId
  /** 点击该分区时跳转的落地页 */
  path: string
  labelKey: string
  icon: IconType
  /** 属于该分区的所有路由（用于高亮与二级导航判定） */
  paths: string[]
  tabs?: SectionTab[]
}

export const SECTIONS: SectionDef[] = [
  {
    id: 'mode',
    path: '/mode',
    labelKey: 'nav.mode',
    icon: FiPower,
    paths: ['/mode', '/sysproxy', '/tun']
  },
  {
    id: 'subs',
    path: '/profiles',
    labelKey: 'profiles.title',
    icon: FiList,
    paths: ['/profiles']
  },
  {
    id: 'network',
    path: '/network',
    labelKey: 'nav.network',
    icon: FiActivity,
    paths: ['/network', '/proxies', '/rules'],
    tabs: [
      { id: 'network', path: '/network', labelKey: 'network.title' },
      { id: 'proxies', path: '/proxies', labelKey: 'nav.proxies' },
      { id: 'rules', path: '/rules', labelKey: 'nav.rules' }
    ]
  },
  {
    id: 'others',
    path: '/others',
    labelKey: 'nav.others',
    icon: FiGrid,
    paths: ['/others', ...TOOL_GROUPS.flatMap((group) => group.entries.map((entry) => entry.path))]
  },
  {
    id: 'settings',
    path: '/settings',
    labelKey: 'common.settings',
    icon: FiSettings,
    paths: ['/settings']
  }
]

export const DEFAULT_SECTION_PATH = SECTIONS[0].path

export function getSectionByPath(pathname: string): SectionDef {
  return (
    SECTIONS.find((section) => section.paths.includes(pathname)) ?? SECTIONS[SECTIONS.length - 1]
  )
}

export function getActiveTab(section: SectionDef, pathname: string): SectionTab | undefined {
  return section.tabs?.find((tab) => tab.path === pathname)
}
