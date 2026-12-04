import { createContext, useContext } from 'react'

/**
 * 页面外框模式：
 * - full：标题栏 + 操作按钮（默认，详情页使用）
 * - no-title：只有操作按钮，标题由顶层导航/二级标签承担
 * - none：不渲染标题栏，页面自行负责标题与滚动（分区落地页使用）
 */
export type PageChrome = 'full' | 'no-title' | 'none'

export const PageChromeContext = createContext<PageChrome>('full')

export function usePageChrome(): PageChrome {
  return useContext(PageChromeContext)
}
