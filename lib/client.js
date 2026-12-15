/**
 * dsh-connect-dumate-pro — Client UI (rewritten).
 *
 * 设计稿：E:\下载\dsh_connect_dumate.html（毛玻璃主题，四 tab）
 * 数据契约沿用原插件的 Host 路由（/api/dsh-connect-dumate-pro/*），Host 半未改动。
 * 主题：使用 DSH 宿主 --dsw-alias-* 令牌，自动跟随明暗；毛玻璃用 backdrop-filter。
 */
window.__ModuleLoader__.load({
  id: 'dsh-connect-dumate-pro',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React

    const BASE = '/api/dsh-connect-dumate-pro'
    const CATALOG_ROUTE = BASE + '/catalog'
    const STATUS_ROUTE = BASE + '/status'
    const SAVE_ROUTE = BASE + '/save'
    const CONNECT_ROUTE = BASE + '/connect'
    const DRAW_ROUTE = BASE + '/draw'
    const POINTS_ROUTE = BASE + '/points'
    const LOGIN_ROUTE = BASE + '/login'
    const F = {
      enabled: 'enabledModelIds',
      budgets: 'contextBudgets',
      auto: 'autoLevels',
      refresh: 'accountRefreshSeconds',
    }
    // Host 契约（index.js selectedBudget/effectiveContextWindow/strictContextBudgets）：
    //   - 预算值是正整数（字节），不是 "200K" 字符串；
    //   - 原生 <=200K 的模型没有选择控件，固定为原生值；
    //   - 原生 >200K 的模型两档：默认 200000，或模型原生 contextWindow。
    const DEFAULT_BUDGET = 200000

    const T = {
      zh: {
        title: 'DuMate 设置', clean: '已配置 · 无修改', dirty: '有修改 · 待保存',
        tabAccount: '账号', tabModels: '模型', tabCaps: '能力', tabDiag: '诊断',
        refresh: '从 DuMate 刷新', save: '保存', discard: '放弃修改',
        balance: '积分余额', searching: '筛选模型名称...', selectAll: '全选当前', clearAll: '取消全选',
        enabled: '启用', model: '模型', maxCtx: '最大上下文', budget: 'DSH 上下文预算', fixed: '固定',
        enabledCount: (a, b) => `已启用 ${a} / ${b}`, errors: '加载失败', retry: '重试',
        noAccount: '未检测到账号，请使用「添加账号」或在插件中导入本机登录态。',
        addAccount: '+ 添加账号', accountPool: '云端账号池', notes: '签到与抽奖相互独立，需分别点击；实物奖品需自行领取。',
        active: '活跃账号', autoCheckin: '自动签到', autoDraw: '自动抽奖', checkin: '立即签到', draw: '立即抽奖',
        remove: '移除', schedule: '调度模式', manual: '手动选号', manualSub: '始终使用指定的活跃账号',
        roundrobin: '自动轮询', roundrobinSub: '在账号池之间自动轮询',
        caps: '能力', capsDesc: '本插件基于 DuMate 官方 cloud gateway，支持模型选择、tools 转发、思考档位与多账号池。',
        diag: '诊断', diagDesc: '提供方与账号状态', provider: '提供方', status: '状态', accounts: '账号数',
        modelsLoaded: '已加载模型', loading: '加载中…', saved: '已保存', discarded: '已放弃修改',
        doRefresh: '目录已刷新', needLogin: '登录态失效，请重新登录',
      },
      en: {
        title: 'DuMate settings', clean: 'Configured · no changes', dirty: 'Modified · unsaved',
        tabAccount: 'Account', tabModels: 'Models', tabCaps: 'Capabilities', tabDiag: 'Diagnostics',
        refresh: 'Refresh from DuMate', save: 'Save', discard: 'Discard',
        balance: 'Balance', searching: 'Filter model name...', selectAll: 'Select visible', clearAll: 'Clear visible',
        enabled: 'Enable', model: 'Model', maxCtx: 'Max context', budget: 'DSH context budget', fixed: 'Fixed',
        enabledCount: (a, b) => `${a} / ${b} enabled`, errors: 'Load failed', retry: 'Retry',
        noAccount: 'No account detected. Use "Add account" or import the local login state.',
        addAccount: '+ Add account', accountPool: 'Cloud account pool', notes: 'Check-in and draw are independent; claim physical prizes yourself.',
        active: 'Active', autoCheckin: 'Auto check-in', autoDraw: 'Auto draw', checkin: 'Check in', draw: 'Draw now',
        remove: 'Remove', schedule: 'Scheduling', manual: 'Manual', manualSub: 'Always use the chosen active account',
        roundrobin: 'Round robin', roundrobinSub: 'Rotate across the account pool',
        caps: 'Capabilities', capsDesc: 'Powered by the DuMate cloud gateway: model picker, tools passthrough, reasoning levels and account pool.',
        diag: 'Diagnostics', diagDesc: 'Provider and account status', provider: 'Provider', status: 'Status', accounts: 'Accounts',
        modelsLoaded: 'Models loaded', loading: 'Loading…', saved: 'Saved', discarded: 'Changes discarded',
        doRefresh: 'Catalog refreshed', needLogin: 'Session expired, please sign in again',
      },
    }

    async function api(path, options) {
      const res = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...(options || {}) })
      const doc = await res.json().catch(() => null)
      if (!res.ok) throw new Error((doc && doc.error) || ('HTTP ' + res.status))
      return doc || {}
    }
    const write = (path, body) => api(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-dsh-dumate-write': '1' },
      body: JSON.stringify(body || {}),
    })
    const enabledIdsOf = (s) => Array.isArray(s && s[F.enabled]) ? s[F.enabled] : []
    // 读磁盘/回读时清洗：只保留「非空 id → 正整数」，非法条目丢弃。
    const budgetsOf = (s) => {
      const raw = (s && s[F.budgets] && typeof s[F.budgets] === 'object' && !Array.isArray(s[F.budgets])) ? s[F.budgets] : {}
      const out = {}
      for (const k of Object.keys(raw)) {
        const v = raw[k]
        if (k && typeof v === 'number' && Number.isInteger(v) && v > 0) out[k] = v
      }
      return out
    }
    // 某模型的预算档位：原生 <=200K 固定为原生值；>200K 两档（默认 200000 / 原生上限）。
    const budgetOptions = (m) => {
      const native = m && typeof m.contextWindow === 'number' && m.contextWindow > 0 ? m.contextWindow : null
      if (native !== null && native <= DEFAULT_BUDGET) return [{ value: native, label: fmtTokens(native) }]
      const opts = [{ value: DEFAULT_BUDGET, label: fmtTokens(DEFAULT_BUDGET) }]
      if (native !== null && native > DEFAULT_BUDGET) opts.push({ value: native, label: fmtTokens(native) + ' (max)' })
      return opts
    }
    const fmtTokens = (n) => n >= 1000000 ? (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M'
      : n >= 1000 ? Math.round(n / 1000) + 'K' : String(n)
    const accountsOf = (s) => Array.isArray(s && s.accounts) ? s.accounts : []
    const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
    const sameObj = (a, b) => {
      const ka = Object.keys(a).sort(), kb = Object.keys(b).sort()
      return sameSet(ka, kb) && ka.every((k) => a[k] === b[k])
    }

    function Card(props) {
      const [lang, setLang] = useState(() => (navigator.language || '').toLowerCase().startsWith('zh') ? 'zh' : 'en')
      const t = T[lang]
      const [tab, setTab] = useState('models')
      const [catalog, setCatalog] = useState([])
      const [savedIds, setSavedIds] = useState([])
      const [draftIds, setDraftIds] = useState([])
      const [savedBudgets, setSavedBudgets] = useState({})
      const [draftBudgets, setDraftBudgets] = useState({})
      const [search, setSearch] = useState('')
      const [accounts, setAccounts] = useState([])
      const [status, setStatus] = useState({})
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [scheduleMode, setScheduleMode] = useState('manual')
      const toastTimer = useRef(null)

      const flash = useCallback((msg) => {
        setNotice(msg)
        if (toastTimer.current) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setNotice(''), 2200)
      }, [])

      const load = useCallback(async () => {
        setLoading(true)
        setError('')
        try {
          const [cat, st] = await Promise.all([api(CATALOG_ROUTE), api(STATUS_ROUTE)])
          const models = Array.isArray(cat.models) ? cat.models : []
          const ids = enabledIdsOf(st)
          const budgets = budgetsOf(st)
          setCatalog(models)
          setStatus(st)
          setAccounts(accountsOf(st))
          setSavedIds(ids)
          setDraftIds((prev) => prev.length ? prev : ids)
          setSavedBudgets(budgets)
          setDraftBudgets((prev) => Object.keys(prev).length ? prev : budgets)
          const sm = st.scheduleMode === 'auto' ? 'auto' : 'manual'
          setScheduleMode(sm)
        } catch (e) {
          setError(String(e && e.message || e))
        } finally {
          setLoading(false)
        }
      }, [])

      useEffect(() => { load() }, [load])

      const dirty = !sameSet(draftIds, savedIds) || !sameObj(draftBudgets, savedBudgets)
      const visible = catalog.filter((m) => !search || String(m.id).toLowerCase().includes(search.toLowerCase()))
      const isFixed = (m) => m.fixed === true || m.autoGroup != null || budgetOptions(m).length === 1

      const toggle = (id) => setDraftIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
      const toggleAll = (on) => {
        const ids = visible.map((m) => m.id)
        setDraftIds((prev) => on ? Array.from(new Set([...prev, ...ids])) : prev.filter((x) => !ids.includes(x)))
      }
      const setBudget = (id, v) => setDraftBudgets((prev) => ({ ...prev, [id]: v }))

      const save = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
          const res = await write(SAVE_ROUTE, {
            [F.enabled]: draftIds,
            [F.budgets]: draftBudgets,
            [F.refresh]: status[F.refresh] || 60,
          })
          const committed = enabledIdsOf(res.value)
          setSavedIds(committed)
          setDraftIds([...committed])
          setSavedBudgets(budgetsOf(res.value))
          setDraftBudgets({ ...budgetsOf(res.value) })
          flash(t.saved)
        } catch (e) {
          const msg = String(e && e.message || e)
          setError(msg)
          flash((lang === 'zh' ? '保存失败：' : 'Save failed: ') + msg)
        } finally {
          setBusy(false)
        }
      }, [draftIds, draftBudgets, status, scheduleMode, flash, t, lang])

      const discard = () => {
        setDraftIds([...savedIds])
        setDraftBudgets({ ...savedBudgets })
        flash(t.discarded)
      }

      const changeSchedule = useCallback(async (mode) => {
        setScheduleMode(mode)
        try {
          await write(CONNECT_ROUTE, { setSchedule: true, scheduleMode: mode })
        } catch (e) {
          setError(String(e && e.message || e))
        }
      }, [])

      const refreshCatalog = useCallback(async () => {
        setBusy(true)
        setError('')
        try {
          const res = await write(CATALOG_ROUTE, { refreshCatalog: true })
          if (res.refreshed === false) throw new Error(res.refreshFailure === 'no-account' ? t.noAccount : t.needLogin)
          await load()
          flash(t.doRefresh)
        } catch (e) {
          setError(String(e && e.message || e))
        } finally {
          setBusy(false)
        }
      }, [load, flash, t])

      const ACTION_LABEL = {
        setActive: '已切换活跃账号', autoCheckIn: '自动签到设置已更新', autoDraw: '自动抽奖设置已更新',
        checkin: '签到已触发', remove: '账号已移除', enable: '账号状态已更新', draw: '抽奖已触发',
      }
      const accountAction = useCallback(async (id, action, value) => {
        setBusy(true)
        setError('')
        try {
          const body = { id }
          if (action === 'setActive') body.setActive = true
          else if (action === 'autoCheckIn') { body.setAutoCheckIn = true; body.enabled = value === true }
          else if (action === 'autoDraw') { body.setAutoDraw = true; body.enabled = value === true }
          else if (action === 'checkin') { body.checkInNow = true }
          else if (action === 'remove') { body.removeAccount = true }
          else if (action === 'enable') { body.enableAccount = true; body.enabled = value === true }
          else return
          await write(CONNECT_ROUTE, body)
          await load()
          flash(ACTION_LABEL[action] || (lang === 'zh' ? '操作成功' : 'Done'))
        } catch (e) {
          const msg = String(e && e.message || e)
          setError(msg)
          flash((lang === 'zh' ? '失败：' : 'Failed: ') + msg)
        } finally {
          setBusy(false)
        }
      }, [load, flash, lang])

      const startLogin = useCallback(async () => {
        setBusy(true)
        try {
          await write(LOGIN_ROUTE, { login: true })
          flash(t.loading)
          setTimeout(load, 1500)
        } catch (e) {
          setError(String(e && e.message || e))
        } finally {
          setBusy(false)
        }
      }, [load, flash, t])

      // ---- style: DSH theme tokens + glassmorphism ----
      const S = {
        root: {
          fontFamily: 'inherit', color: 'var(--dsw-alias-label-primary, #0f172a)',
          background: 'linear-gradient(135deg, rgba(99,102,241,.07), rgba(14,165,233,.06))',
          backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
          border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))',
          borderRadius: 18, padding: 20, fontSize: 13, lineHeight: 1.5,
          boxShadow: '0 16px 40px rgba(30,41,59,.08)', maxWidth: 900,
        },
        header: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 16 },
        title: { margin: 0, fontSize: 18, fontWeight: 700 },
        badge: { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 10px', borderRadius: 999, fontSize: 12,
          background: dirty ? 'rgba(245,158,11,.16)' : 'var(--dsw-alias-bg-hover, rgba(148,163,184,.12))',
          color: dirty ? 'var(--dsw-alias-state-warning-primary, #b45309)' : 'var(--dsw-alias-label-secondary, #334155)',
          border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))' },
        dot: { width: 7, height: 7, borderRadius: '50%', background: dirty ? '#f59e0b' : '#10b981' },
        tabs: { display: 'flex', gap: 6, padding: 4, borderRadius: 12, marginBottom: 18, flexWrap: 'wrap',
          background: 'var(--dsw-alias-bg-hover, rgba(148,163,184,.1))', border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))', width: 'fit-content' },
        btn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, height: 32, padding: '0 12px',
          borderRadius: 10, fontSize: 12, fontWeight: 500, cursor: 'pointer',
          border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))',
          background: 'var(--dsw-alias-bg-hover, rgba(255,255,255,.6))', color: 'var(--dsw-alias-label-primary, #0f172a)' },
        primary: { background: 'var(--dsw-alias-brand-primary, #4f46e5)', borderColor: 'var(--dsw-alias-brand-primary, #4f46e5)', color: '#fff' },
        danger: { color: 'var(--dsw-alias-state-error-primary, #dc2626)' },
        panel: { background: 'var(--dsw-alias-bg-hover, rgba(255,255,255,.5))', border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.35))', borderRadius: 14, padding: 14 },
        input: { height: 32, padding: '0 10px', borderRadius: 10, fontSize: 12, color: 'var(--dsw-alias-label-primary, #0f172a)',
          border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))', background: 'var(--dsw-alias-bg-body, rgba(255,255,255,.85))', outline: 'none' },
        pill: { display: 'inline-flex', alignItems: 'center', padding: '5px 12px', borderRadius: 999, fontSize: 12, fontWeight: 600,
          background: 'rgba(99,102,241,.12)', border: '1px solid rgba(99,102,241,.25)', color: 'var(--dsw-alias-brand-primary, #4f46e5)' },
        th: { textAlign: 'left', fontSize: 11, fontWeight: 600, color: 'var(--dsw-alias-label-secondary, #64748b)', padding: '8px 12px', borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))', whiteSpace: 'nowrap' },
        td: { padding: '7px 12px', borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(148,163,184,.2))' },
        mono: { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 12 },
        muted: { color: 'var(--dsw-alias-label-secondary, #64748b)', fontSize: 12 },
        section: { marginTop: 20, paddingTop: 18, borderTop: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))' },
        avatar: { width: 34, height: 34, borderRadius: '50%', background: 'linear-gradient(135deg,#8b5cf6,#3b82f6)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600 },
        toast: { position: 'fixed', bottom: 24, right: 24, zIndex: 200, padding: '10px 16px', borderRadius: 10, fontSize: 12, color: '#fff', background: '#0f172a', boxShadow: '0 10px 25px rgba(0,0,0,.2)' },
      }
      const tabBtn = (key, label) => h('button', {
        type: 'button', key,
        onClick: () => setTab(key),
        style: { ...S.btn, border: 'none', background: tab === key ? 'var(--dsw-alias-bg-surface, rgba(255,255,255,.92))' : 'transparent',
          fontWeight: tab === key ? 700 : 500, boxShadow: tab === key ? '0 2px 6px rgba(15,23,42,.08)' : 'none' },
      }, label)
      const actionBtn = (label, onClick, opts) => h('button', {
        type: 'button', onClick, disabled: opts && opts.disabled || busy,
        style: { ...S.btn, ...(opts && opts.primary ? S.primary : {}), ...(opts && opts.danger ? S.danger : {}),
          opacity: (opts && opts.disabled || busy) ? 0.45 : 1, cursor: (opts && opts.disabled || busy) ? 'not-allowed' : 'pointer' },
      }, label)

      return h('div', { style: S.root, lang },
        h('div', { style: S.header },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
            h('h2', { style: S.title }, t.title),
            h('span', { style: S.badge }, h('span', { style: S.dot }), dirty ? t.dirty : t.clean),
          ),
          h('button', { type: 'button', onClick: () => setLang(lang === 'zh' ? 'en' : 'zh'), style: { ...S.btn, border: 'none' } }, lang === 'zh' ? 'EN' : '中文')
        ),
        h('div', { style: S.tabs, role: 'tablist' },
          tabBtn('models', t.tabModels), tabBtn('account', t.tabAccount),
          tabBtn('caps', t.tabCaps), tabBtn('diag', t.tabDiag)
        ),
        error ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary, #dc2626)', marginBottom: 12 } }, error) : null,
        tab === 'models' ? h('div', { role: 'tabpanel' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 } },
            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
              actionBtn(t.refresh, refreshCatalog),
              actionBtn(t.save, save, { primary: true, disabled: !dirty }),
              actionBtn(t.discard, discard, { disabled: !dirty }),
            ),
            h('span', { style: S.pill }, t.enabledCount(draftIds.length, catalog.length))
          ),
          h('div', { style: { ...S.panel, marginBottom: 12, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' } },
            h('input', { type: 'search', value: search, onChange: (e) => setSearch(e.target.value), placeholder: t.searching, style: { ...S.input, minWidth: 200 } }),
            actionBtn(t.selectAll, () => toggleAll(true)),
            actionBtn(t.clearAll, () => toggleAll(false)),
          ),
          h('div', { style: { ...S.panel, padding: 0, overflow: 'hidden' } },
            h('table', { style: { width: '100%', borderCollapse: 'collapse' } },
              h('thead', null, h('tr', null,
                h('th', { style: S.th }, t.enabled),
                h('th', { style: S.th }, t.model),
                h('th', { style: { ...S.th, width: 110 } }, t.maxCtx),
                h('th', { style: { ...S.th, width: 170 } }, t.budget),
              )),
              h('tbody', null,
                loading ? h('tr', null, h('td', { colSpan: 4, style: { ...S.td, textAlign: 'center', padding: 24 } }, t.loading)) :
                visible.length === 0 ? h('tr', null, h('td', { colSpan: 4, style: { ...S.td, textAlign: 'center', padding: 24 } }, t.noAccount)) :
                visible.map((m) => {
                  const on = draftIds.includes(m.id)
                  const opts = budgetOptions(m)
                  const current = (draftBudgets[m.id] != null && opts.some((o) => o.value === draftBudgets[m.id]))
                    ? draftBudgets[m.id] : opts[0].value
                  return h('tr', { key: m.id, style: { background: on ? 'rgba(99,102,241,.06)' : 'transparent' } },
                    h('td', { style: S.td }, h('input', { type: 'checkbox', checked: on, onChange: () => toggle(m.id), style: { accentColor: '#6366f1', width: 16, height: 16 } })),
                    h('td', { style: S.td }, h('span', { style: S.mono }, m.id)),
                    h('td', { style: S.td }, h('span', { style: { ...S.mono, padding: '2px 8px', borderRadius: 6, border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))' } },
                      m.contextWindow > 0 ? fmtTokens(m.contextWindow) : '—')),
                    h('td', { style: S.td }, opts.length === 1
                      ? h('span', { style: { ...S.muted, fontStyle: 'italic' } }, t.fixed + ' · ' + opts[0].label)
                      : h('select', { value: current, onChange: (e) => setBudget(m.id, Number(e.target.value)), style: { ...S.input, height: 30 } },
                          opts.map((o) => h('option', { key: o.value, value: o.value }, o.label))))
                  )
                })
              )
            ),
            h('div', { style: { ...S.muted, marginTop: 10 } }, `${catalog.length} models · ${t.enabledCount(draftIds.length, catalog.length)}`)
          )
        ) : null,
        tab === 'account' ? h('div', { role: 'tabpanel' },
          h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 } },
            h('div', null,
              h('h3', { style: { margin: '0 0 4px', fontSize: 15 } }, t.accountPool),
              h('p', { style: S.muted }, t.notes),
            ),
            actionBtn(t.addAccount, startLogin, { primary: true })
          ),
          accounts.length === 0 ? h('div', { style: { ...S.panel, textAlign: 'center', padding: 24 } }, t.noAccount) :
          accounts.map((a) => {
            const id = a.id
            const name = a.nickname || a.name || '—'
            const pts = a.points
            const balance = pts && (pts.balance != null ? pts.balance : (pts.left != null ? pts.left : pts.total))
            return h('div', { key: id, style: { ...S.panel, marginBottom: 12 } },
              h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 } },
                h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } },
                  h('div', { style: S.avatar }, String(name).slice(0, 1)),
                  h('div', null, h('div', { style: { fontWeight: 600 } }, name), h('div', { style: S.muted }, id))
                ),
                balance != null ? h('span', { style: S.pill }, t.balance + ': ' + balance) : null
              ),
              h('div', { style: { display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12 } },
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                  h('input', { type: 'radio', name: 'dumate-active', checked: id === status.activeAccountId, onChange: () => accountAction(id, 'setActive') }), t.active),
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                  h('input', { type: 'checkbox', checked: a.autoCheckIn === true, onChange: (e) => accountAction(id, 'autoCheckIn', e.target.checked) }), t.autoCheckin),
                h('label', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
                  h('input', { type: 'checkbox', checked: a.autoDraw === true, onChange: (e) => accountAction(id, 'autoDraw', e.target.checked) }), t.autoDraw),
              ),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12, justifyContent: 'space-between' } },
                h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
                  actionBtn(t.checkin, () => accountAction(id, 'checkin')),
                  actionBtn(t.draw, () => { setBusy(true); write(DRAW_ROUTE, { id }).then(() => load()).then(() => flash(ACTION_LABEL.draw)).catch((e) => { const m = String(e && e.message || e); setError(m); flash((lang === 'zh' ? '失败：' : 'Failed: ') + m) }).finally(() => setBusy(false)) }),
                ),
                actionBtn(t.remove, () => accountAction(id, 'remove'), { danger: true })
              )
            )
          }),
          h('div', { style: S.section },
            h('h3', { style: { margin: '0 0 4px', fontSize: 15 } }, t.schedule),
            h('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 10 } },
              h('label', { style: { ...S.panel, display: 'flex', gap: 8, alignItems: 'flex-start', minWidth: 220, borderColor: scheduleMode === 'manual' ? '#6366f1' : undefined } },
                h('input', { type: 'radio', name: 'dumate-sched', checked: scheduleMode === 'manual', onChange: () => changeSchedule('manual') }),
                h('span', null, h('div', { style: { fontWeight: 600 } }, t.manual), h('div', { style: S.muted }, t.manualSub))),
              h('label', { style: { ...S.panel, display: 'flex', gap: 8, alignItems: 'flex-start', minWidth: 220, borderColor: scheduleMode === 'auto' ? '#6366f1' : undefined } },
                h('input', { type: 'radio', name: 'dumate-sched', checked: scheduleMode === 'auto', onChange: () => changeSchedule('auto') }),
                h('span', null, h('div', { style: { fontWeight: 600 } }, t.roundrobin), h('div', { style: S.muted }, t.roundrobinSub))),
            )
          )
        ) : null,
        tab === 'caps' ? h('div', { style: S.panel, role: 'tabpanel' },
          h('h3', { style: { margin: '0 0 8px', fontSize: 15 } }, t.caps),
          h('p', { style: S.muted }, t.capsDesc),
          h('ul', { style: { margin: '12px 0 0', paddingLeft: 20, lineHeight: 1.9 } },
            h('li', null, '✓ 模型选择器 / Model picker'),
            h('li', null, '✓ tools / tool_calls passthrough'),
            h('li', null, '✓ 思考档位 / reasoning levels'),
            h('li', null, '✓ 多账号池 / account pool'),
            h('li', null, '✓ 本机登录态自动抓取 / local login auto-capture'),
          )
        ) : null,
        tab === 'diag' ? h('div', { style: S.panel, role: 'tabpanel' },
          h('h3', { style: { margin: '0 0 8px', fontSize: 15 } }, t.diag),
          h('p', { style: S.muted }, t.diagDesc),
          h('div', { style: { marginTop: 12, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '8px 16px', fontSize: 12 } },
            h('span', { style: S.muted }, t.provider), h('span', { style: S.mono }, status.provider || 'dumate'),
            h('span', { style: S.muted }, t.status), h('span', null, status.configured ? '✅ configured' : '⚠️ not configured'),
            h('span', { style: S.muted }, t.accounts), h('span', null, String(accounts.length)),
            h('span', { style: S.muted }, t.modelsLoaded), h('span', null, String(catalog.length)),
            h('span', { style: S.muted }, 'source'), h('span', { style: S.mono }, status.source || '—'),
          )
        ) : null,
        notice ? h('div', { style: S.toast }, notice) : null,
      )
    }

    function Entry(props) {
      const [open, setOpen] = useState(false)
      return h('div', null,
        h('button', { type: 'button', onClick: () => setOpen(!open),
          style: { padding: '6px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 12,
            border: '1px solid var(--dsw-alias-border-l1, rgba(148,163,184,.42))',
            background: 'var(--dsw-alias-bg-hover, transparent)', color: 'var(--dsw-alias-label-primary, #0f172a)' } }, 'DuMate Pro'),
        open ? h('div', { style: { position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }, onClick: () => setOpen(false) },
          h('div', { onClick: (e) => e.stopPropagation(), style: { maxHeight: '86vh', overflowY: 'auto', maxWidth: 920, width: '100%' } }, h(Card, props))
        ) : null
      )
    }

    function Chip(props) {
      const [pts, setPts] = useState(null)
      useEffect(() => {
        api(STATUS_ROUTE).then((s) => {
          const a = accountsOf(s)
          const p = a.map((x) => x.points).find(Boolean)
          if (p) setPts(p)
        }).catch(() => {})
      }, [])
      const balance = pts && (pts.balance != null ? pts.balance : (pts.left != null ? pts.left : pts.total))
      if (balance == null) return null
      return h('span', { style: { padding: '2px 8px', borderRadius: 999, fontSize: 11, background: 'rgba(99,102,241,.12)', color: 'var(--dsw-alias-brand-primary, #4f46e5)' } }, '搭子 ' + balance)
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const reg = (slot, key, comp, inject) => ctx.slots.inject(slot, () => ctx.slots.register(
          { name: slot, [slot === 'settings.models.footer' || slot === 'conversation.input.right' ? 'id' : 'key']: key, order: 40, inject }, comp
        ))
        reg('plugins.bundle.config', 'dsh-connect-dumate-pro', Card, () => ({}))
        reg('plugins.row.config', 'dsh-connect-dumate-pro#dsh-connect-dumate-pro', Card, () => ({}))
        reg('settings.models.footer', 'dsh-connect-dumate-pro', Entry, () => ({}))
        reg('conversation.input.right', 'dsh-connect-dumate-pro', Chip, () => ({}))
      },
    }
  },
})
