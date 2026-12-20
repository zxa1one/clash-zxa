import { createHash } from 'crypto'
import { mkdtemp, readFile, realpath, rm, stat } from 'fs/promises'
import { tmpdir } from 'os'
import { basename, dirname, join, relative, isAbsolute, sep } from 'path'
import { dialog } from 'electron'
import { parseDocument, isMap } from 'yaml'
import { isLocalProfile } from '../../shared/local-config'
import {
  exportRulesYaml,
  parseRuleInput,
  validateRuleChange,
  type ProfileRuleChange,
  type ProfileRules,
  type RuleLayer
} from '../../shared/profile-rules'
import { generateProfile, getRuleBase, mergeProfileRules, type RuleFile } from '../core/factory'
import { checkProfileConfig } from '../core/manager'
import { mihomoHotReloadConfig } from '../core/mihomoApi'
import { readSelectedRules, writeSelectedRules } from '../local/service'
import { dataDir, rulePath } from '../utils/dirs'
import { atomicWriteFile, WriteQueue } from '../utils/safeFile'
import { getAppConfig } from './app'
import { getProfileConfig } from './profile'
import { runtimeConfigWriteQueue } from './runtimeConfigQueue'

export const ruleWriteQueue = new WriteQueue()
const stale = '订阅或规则已变化，请刷新后重试'

interface RuleState {
  item: IProfileItem
  snapshot: ProfileRules
  targets: string[]
  raw?: string
  layer?: RuleLayer
}

async function readOverlay(id: string): Promise<string | undefined> {
  try {
    return await readFile(rulePath(id), 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

function overlayDocument(raw?: string) {
  const doc = parseDocument(raw?.trim() ? raw : '{}', { merge: true })
  if (doc.errors.length || !isMap(doc.contents)) throw new Error('请先修复已有规则覆写文件')
  doc.contents.flow = false
  return doc
}

async function readState(id: string, revision?: string): Promise<RuleState> {
  const item = (await getProfileConfig(true)).items.find((p) => p.id === id)
  if (!item || !id || /[\\/\0]/.test(id) || id === '.' || id === '..')
    throw new Error('找不到所选订阅')
  const local = isLocalProfile(item)
  let raw: string | undefined, layer: RuleLayer | undefined
  let rules: string[], groups: string[], providers: string[], subRules: string[], targets: string[]
  try {
    if (local) {
      const editor = await readSelectedRules(id)
      ;({ rules, groups, subRules, outbounds: targets } = editor)
      providers = Object.keys(editor.ruleProviders)
    } else {
      const profile = (await getRuleBase(item)) as unknown as Record<string, unknown>
      raw = await readOverlay(id)
      const overlay = overlayDocument(raw).toJS() as RuleFile
      layer = overlay.zxaRules
      const names = (key: string): string[] =>
        Array.isArray(profile[key])
          ? profile[key].map((entry) => entry?.name).filter((n) => typeof n === 'string')
          : []
      rules = mergeProfileRules((profile.rules ?? []) as string[], overlay).map((r) =>
        Array.isArray(r) ? r.join(',') : r
      )
      if (rules.some((r) => typeof r !== 'string')) throw new Error()
      groups = names('proxy-groups')
      targets = names('proxies')
      providers = Object.keys(profile['rule-providers'] ?? {})
      subRules = Object.keys(profile['sub-rules'] ?? {})
    }
  } catch {
    throw new Error('无法读取规则，请检查订阅内容和覆写文件')
  }
  const data = { rules, groups, providers, subRules, local, custom: Boolean(layer) }
  const hash = createHash('sha256')
    .update(JSON.stringify([id, data, raw, targets, item.updated, item.override]))
    .digest('hex')
  if (revision !== undefined && hash !== revision) throw new Error(stale)
  return { item, snapshot: { ...data, revision: hash }, targets, raw, layer }
}

export async function getProfileRules(id: string): Promise<ProfileRules> {
  return (await readState(id)).snapshot
}

async function checkCandidate(item: IProfileItem, ruleFileContent: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'zxa-rules-'))
  const outputPath = join(dir, 'config.yaml')
  try {
    const { core } = await getAppConfig()
    await generateProfile(undefined, {
      profileId: item.id,
      ruleFileContent,
      outputPath,
      updateRuntimeConfig: false
    })
    await checkProfileConfig(outputPath, core, item.ageSecretKey, { timeoutMs: 30000 })
  } catch {
    throw new Error('内核校验未通过，请检查规则语法、策略名称和规则集。原规则未变。')
  } finally {
    await rm(dir, { force: true, recursive: true })
  }
}

export async function saveProfileRules(
  id: string,
  revision: string,
  change: ProfileRuleChange
): Promise<ProfileRules> {
  return ruleWriteQueue.run(async () => {
    if (!revision) throw new Error(stale)
    const { snapshot, item, raw, targets, layer } = await readState(id, revision)
    validateRuleChange(change, snapshot, targets)
    if (snapshot.local) {
      if (change.action === 'reset') throw new Error('本地配置没有订阅原规则')
      const rules = change.action === 'add' ? [...change.rules, ...snapshot.rules] : change.rules
      await writeSelectedRules({ action: 'replace', rules }, snapshot.rules, id)
      return getProfileRules(id)
    }
    const doc = overlayDocument(raw)
    if (change.action === 'reset') doc.delete('zxaRules')
    else
      doc.set(
        'zxaRules',
        change.action === 'replace'
          ? { replace: change.rules }
          : { ...layer, prepend: [...change.rules, ...(layer?.prepend ?? [])] }
      )
    const content = doc.toString({ lineWidth: 0 })
    await checkCandidate(item, content)
    const path = rulePath(id)
    const active = await runtimeConfigWriteQueue.run(async () => {
      await readState(id, revision)
      await atomicWriteFile(path, content, { mode: 0o600 })
      return (await getProfileConfig()).current === id
    })
    if (active) {
      try {
        await mihomoHotReloadConfig()
      } catch {
        if (raw === undefined) await rm(path, { force: true })
        else await atomicWriteFile(path, raw, { mode: 0o600 })
        try {
          await mihomoHotReloadConfig()
        } catch {
          throw new Error('原规则已恢复，内核重载失败，请重启内核')
        }
        throw new Error('应用失败，已恢复原规则')
      }
    }
    return getProfileRules(id)
  })
}

export async function importProfileRules(): Promise<string[] | null> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    title: '导入分流规则',
    properties: ['openFile'],
    filters: [{ name: '规则文件', extensions: ['yaml', 'yml', 'txt'] }]
  })
  if (canceled || !filePaths[0]) return null
  const info = await stat(filePaths[0])
  if (!info.isFile() || info.size > 5_000_000) throw new Error('请选择不超过 5 MB 的规则文件')
  return parseRuleInput(await readFile(filePaths[0], 'utf8'))
}

export async function exportProfileRules(id: string, revision: string): Promise<boolean> {
  const { item, snapshot } = await readState(id, revision)
  const name = item.name.replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 80)
  const { canceled, filePath } = await dialog.showSaveDialog({
    title: '导出分流规则',
    defaultPath: name + '-规则.yaml',
    filters: [{ name: 'YAML', extensions: ['yaml', 'yml'] }]
  })
  if (canceled || !filePath) return false
  const destination = join(await realpath(dirname(filePath)), basename(filePath))
  const rel = relative(await realpath(dataDir()), destination)
  if (!isAbsolute(rel) && !rel.startsWith('..' + sep))
    throw new Error('请将规则导出到应用数据目录之外')
  await atomicWriteFile(destination, exportRulesYaml(snapshot), { mode: 0o600 })
  return true
}
