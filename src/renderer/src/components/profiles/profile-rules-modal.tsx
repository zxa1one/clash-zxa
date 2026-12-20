import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner
} from '@heroui/react'
import { useEffect, useMemo, useState, type ReactElement } from 'react'
import {
  FiDownload,
  FiUpload,
  FiPlus,
  FiSearch,
  FiList,
  FiRotateCcw,
  FiArrowRight
} from 'react-icons/fi'
import { Virtuoso } from 'react-virtuoso'
import {
  getProfileRules,
  saveProfileRules,
  importProfileRules,
  exportProfileRules
} from '@renderer/utils/ipc'
import {
  parseRuleInput,
  type ProfileRuleChange,
  type ProfileRules
} from '../../../../shared/profile-rules'
import { parseLocalRule } from '../../../../shared/local-rules'
import BaseConfirmModal from '../base/base-confirm-modal'

interface Props {
  id: string
  name: string
  source: boolean
  onClose: () => void
}

export default function ProfileRulesModal({ id, name, source, onClose }: Props): ReactElement {
  const [data, setData] = useState<ProfileRules>()
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<string | null>(null)
  const [confirmation, setConfirmation] = useState<ProfileRuleChange>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (!notice) return
    const timeout = setTimeout(() => setNotice(''), 3200)
    return () => clearTimeout(timeout)
  }, [notice])
  const editing = draft !== null
  const rows = useMemo(() => {
    const key = query.trim().toLowerCase()
    return (
      data?.rules.flatMap((line, i) =>
        line.toLowerCase().includes(key) ? [{ line, number: i + 1 }] : []
      ) ?? []
    )
  }, [data, query])

  async function run(action: () => Promise<void>): Promise<void> {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await action()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let live = true
    getProfileRules(id)
      .then((result) => {
        if (live) setData(result)
      })
      .catch((e) => {
        if (live) setError(String(e))
      })
    return () => {
      live = false
    }
  }, [id])
  function edit(value: string | null): void {
    setNotice('')
    setDraft(value)
    setError('')
    setQuery('')
  }
  function save(change: ProfileRuleChange): void {
    if (!data) return
    void run(async () => {
      try {
        const result = await saveProfileRules(id, data.revision, change)
        setData(result)
        edit(null)
        setNotice(
          change.action === 'reset' ? '已恢复订阅规则' : '已保存 ' + result.rules.length + ' 条规则'
        )
      } finally {
        setConfirmation(undefined)
      }
    })
  }
  function submit(action: 'replace' | 'add'): void {
    try {
      const change = { action, rules: parseRuleInput(draft ?? '') }
      setError('')
      if (action === 'replace') setConfirmation(change)
      else save(change)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }
  const restore = confirmation?.action === 'reset'
  return (
    <>
      <Modal
        isOpen
        placement="center"
        size="2xl"
        backdrop="blur"
        isDismissable={!busy && !editing}
        isKeyboardDismissDisabled={busy || !!confirmation}
        hideCloseButton={busy}
        onClose={onClose}
      >
        <ModalContent className="my-0! h-[min(600px,calc(100vh-64px))] overflow-hidden border border-primary/20 bg-background">
          <ModalHeader className="flex items-center gap-3 bg-gradient-to-r from-primary/10 to-transparent pr-12">
            <span className="rounded-xl bg-primary/15 p-2 text-primary">
              <FiList size={21} />
            </span>
            <div className="min-w-0">
              <div className="truncate">
                {name} · {editing ? '编辑规则' : '规则'}
              </div>
              <div className="text-xs font-normal text-foreground/70">
                {data && (
                  <>
                    {[
                      data.local ? '本地配置' : data.custom ? '已自定义' : '订阅规则',
                      data.rules.length + ' 条规则',
                      data.groups.length + ' 个策略组',
                      data.providers.length + ' 个规则集'
                    ].join(' · ')}
                  </>
                )}
              </div>
            </div>
          </ModalHeader>
          <ModalBody className="min-h-0 gap-3 pt-3 pb-0">
            {!data && !error && <Spinner className="m-auto" />}
            {data &&
              (editing ? (
                <>
                  <div className="text-sm">
                    每行一条规则，也可粘贴仅含 rules 的 YAML。添加时请去掉 MATCH。
                  </div>
                  <textarea
                    aria-label="编辑分流规则"
                    autoFocus
                    spellCheck={false}
                    value={draft}
                    disabled={busy}
                    onChange={(e) => {
                      setDraft(e.target.value)
                      setError('')
                    }}
                    placeholder={'DOMAIN-SUFFIX,example.com,DIRECT\nDOMAIN,ads.example.org,REJECT'}
                    className="min-h-0 flex-1 resize-none rounded-xl border border-primary/25 bg-primary/5 p-3 font-mono text-sm leading-6 outline-none focus:border-primary"
                  />
                  <div className="max-h-16 overflow-auto text-xs leading-5 text-foreground/75 break-all select-text">
                    可用策略组 · {data.groups.join('、') || '无'}
                    <br />
                    规则集 · {data.providers.join('、') || '无'}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Input
                      aria-label="搜索规则"
                      className="flex-1 min-w-0"
                      size="sm"
                      isClearable
                      startContent={<FiSearch />}
                      placeholder="搜索域名、类型或策略"
                      value={query}
                      onValueChange={setQuery}
                      onClear={() => setQuery('')}
                    />
                    <Button
                      size="sm"
                      color="primary"
                      className="text-primary! font-medium shrink-0"
                      variant="flat"
                      isDisabled={busy}
                      startContent={<FiDownload size={15} className="shrink-0" />}
                      onPress={() =>
                        void run(async () => {
                          const lines = await importProfileRules()
                          if (lines) edit(lines.join('\n'))
                        })
                      }
                    >
                      导入
                    </Button>
                    <Button
                      size="sm"
                      color="primary"
                      className="text-primary! font-medium shrink-0"
                      variant="flat"
                      isDisabled={busy || !data.rules.length}
                      startContent={<FiUpload size={15} className="shrink-0" />}
                      onPress={() =>
                        void run(async () => {
                          if (await exportProfileRules(id, data.revision))
                            setNotice('已导出 YAML 规则文件')
                        })
                      }
                    >
                      导出
                    </Button>
                    <Button
                      size="sm"
                      color="primary"
                      isDisabled={busy}
                      className="shrink-0"
                      startContent={<FiPlus size={15} className="shrink-0" />}
                      onPress={() => edit('')}
                    >
                      添加规则
                    </Button>
                  </div>
                  <div className="min-h-0 flex-1 flex flex-col rounded-xl border border-primary/20 overflow-hidden">
                    <div className="grid grid-cols-[42px_140px_1fr_30%] bg-primary/10 px-3 py-2 text-xs font-medium text-foreground/75">
                      <span>顺序</span>
                      <span>类型</span>
                      <span>匹配条件</span>
                      <span>出站策略</span>
                    </div>
                    {rows.length ? (
                      <Virtuoso
                        key={query}
                        data={rows}
                        className="flex-1"
                        itemContent={(_, row) => {
                          const { type, payload, target, options } = parseLocalRule(row.line)
                          return (
                            <div
                              title={row.line}
                              className="grid grid-cols-[42px_140px_1fr_30%] items-center border-t border-primary/10 px-3 py-2.5 text-sm select-text break-all hover:bg-primary/5"
                            >
                              <span className="text-xs tabular-nums text-foreground/55">
                                {row.number}
                              </span>
                              <span className="mr-2 text-xs font-semibold text-primary">
                                {type}
                              </span>
                              <span className="pr-3">
                                {payload || '其余流量'}
                                {options.length > 0 && (
                                  <span className="ml-1 text-xs text-foreground/65">
                                    {options.join(',')}
                                  </span>
                                )}
                              </span>
                              <span className="flex items-center gap-2 font-medium">
                                <FiArrowRight className="shrink-0 text-primary/70" />
                                {target}
                              </span>
                            </div>
                          )
                        }}
                      />
                    ) : (
                      <p className="m-auto text-sm text-foreground/70">
                        {query ? '未找到匹配的规则' : '暂无规则，可导入或添加'}
                      </p>
                    )}
                  </div>
                </>
              ))}
            {error && (
              <div role="alert" className="flex items-center gap-2 text-sm text-danger">
                <span className="max-h-16 overflow-auto break-all">{error}</span>
                <Button
                  size="sm"
                  variant="flat"
                  isDisabled={busy}
                  onPress={() => void run(async () => setData(await getProfileRules(id)))}
                >
                  刷新
                </Button>
              </div>
            )}
          </ModalBody>
          <ModalFooter className="items-center gap-2">
            {editing ? (
              <>
                <Button size="sm" variant="light" isDisabled={busy} onPress={() => edit(null)}>
                  取消
                </Button>
                <span className="mr-auto text-xs text-foreground/65">
                  {busy ? '正在校验…' : '新增规则优先匹配'}
                </span>
                <Button
                  size="sm"
                  color="danger"
                  variant="flat"
                  className="text-danger!"
                  isDisabled={busy || !draft.trim()}
                  onPress={() => submit('replace')}
                >
                  覆盖全部
                </Button>
                <Button
                  size="sm"
                  color="primary"
                  isDisabled={busy || !draft.trim()}
                  onPress={() => submit('add')}
                >
                  添加到最前
                </Button>
              </>
            ) : (
              <>
                <span role="status" className="mr-auto text-xs text-foreground/70">
                  {notice ||
                    (query
                      ? '匹配 ' + rows.length + ' 条'
                      : source
                        ? '仅用于此订阅独立运行时的分流'
                        : '按顺序匹配，导出仅含主规则和名称注释')}
                </span>
                {data?.custom && (
                  <Button
                    size="sm"
                    variant="light"
                    color="primary"
                    startContent={<FiRotateCcw />}
                    isDisabled={busy}
                    onPress={() => setConfirmation({ action: 'reset' })}
                  >
                    恢复订阅规则
                  </Button>
                )}
                <Button size="sm" isDisabled={busy} variant="flat" onPress={onClose}>
                  关闭
                </Button>
              </>
            )}
          </ModalFooter>
        </ModalContent>
      </Modal>
      {confirmation && data && (
        <BaseConfirmModal
          isOpen
          title={restore ? '恢复订阅规则？' : '确认覆盖全部规则？'}
          content={
            confirmation.action === 'reset'
              ? '将移除「' + name + '」的自定义规则，恢复为订阅最新规则。'
              : '将用 ' +
                confirmation.rules.length +
                ' 条新规则替换「' +
                name +
                '」现有的 ' +
                data.rules.length +
                ' 条规则。' +
                (data.local
                  ? '建议先导出原规则备份。'
                  : '后续订阅更新将沿用这套规则，直到你恢复订阅规则。')
          }
          isLoading={busy}
          confirmText={restore ? '确认恢复' : '确认覆盖'}
          onConfirm={() => save(confirmation)}
          onCancel={() => setConfirmation(undefined)}
        />
      )}
    </>
  )
}
