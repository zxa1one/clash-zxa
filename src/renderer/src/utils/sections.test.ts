import { describe, expect, it } from 'vitest'
import { getActiveTab, getSectionByPath, SECTIONS, TOOL_GROUPS } from './sections'

describe('sidebar navigation', () => {
  it('assigns each page to one section and selects its parent on detail pages', () => {
    const paths = SECTIONS.flatMap((section) => section.paths)
    expect(new Set(paths).size).toBe(paths.length)
    for (const section of SECTIONS) {
      expect(getSectionByPath(section.path)).toBe(section)
    }
    expect(getSectionByPath('/sysproxy').path).toBe('/mode')
    expect(getSectionByPath('/tun').path).toBe('/mode')
    for (const group of TOOL_GROUPS) {
      for (const tool of group.entries) {
        expect(getSectionByPath(tool.path).path).toBe('/others')
      }
    }
  })

  it('opens Network Info as the first tab when Network is selected', () => {
    const section = getSectionByPath('/network')
    expect(section.labelKey).toBe('nav.network')
    expect(section.path).toBe('/network')
    expect(section.tabs?.[0]).toMatchObject({ path: section.path, labelKey: 'network.title' })
  })

  it.each(['/network', '/proxies', '/rules'])('keeps the network submenu open for %s', (path) => {
    const section = getSectionByPath(path)
    expect(section.id).toBe('network')
    expect(getActiveTab(section, path)?.path).toBe(path)
  })
})
