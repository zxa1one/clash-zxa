import { describe, expect, it } from 'vitest'
import { publicAuto } from '../../../shared/stability'
import { exitRoutes } from '../../../shared/network-exits'
import { publicAutoFirst } from './public-auto'

const auto = { name: publicAuto, all: ['a'], now: 'a' } as IMihomoGroup
const a = { name: 'a' } as IMihomoProxy
const b = { name: 'b' } as IMihomoProxy

describe('public proxy candidate order', () => {
  it.each([exitRoutes.public.policy, '🌍 国外网站'])(
    'pins the existing automatic group in %s',
    (name) => {
      const sorted = [b, auto, a]
      expect(publicAutoFirst(name, sorted)).toEqual([auto, b, a])
      expect(sorted).toEqual([b, auto, a])
      expect(publicAutoFirst(name, [a, b, auto])).toEqual([auto, a, b])
      expect(publicAutoFirst(name, [auto, a])).toEqual([auto, a])
      expect(publicAutoFirst(name, [b, a])).toEqual([b, a])
    }
  )

  it('leaves unrelated groups and ordinary nodes unchanged', () => {
    const entries = [b, auto, a]
    expect(publicAutoFirst(exitRoutes.google.policy, entries)).toBe(entries)
    const namesake = [a, { name: publicAuto } as IMihomoProxy]
    expect(publicAutoFirst(exitRoutes.public.policy, namesake)).toBe(namesake)
  })
})
