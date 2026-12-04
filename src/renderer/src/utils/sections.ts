import type { IconType } from 'react-icons'
import { FiActivity, FiGrid, FiList, FiPower, FiSettings } from 'react-icons/fi'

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
    path: '/proxies',
    labelKey: 'network.title',
    icon: FiActivity,
    paths: ['/proxies', '/rules', '/network'],
    tabs: [
      { id: 'proxies', path: '/proxies', labelKey: 'nav.proxies' },
      { id: 'rules', path: '/rules', labelKey: 'nav.rules' },
      { id: 'network', path: '/network', labelKey: 'nav.network' }
    ]
  },
  {
    id: 'others',
    path: '/others',
    labelKey: 'nav.others',
    icon: FiGrid,
    paths: ['/others']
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
