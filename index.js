/**
 * Host half of dsh-token-usage-widget.
 *
 * Aggregates today's (and recent days') model token usage across every
 * session by folding committed `assistant/message` events, which carry
 * `usage` (TokenUsage) and `message.source` ({ kind: 'model', provider,
 * model }). Live commits arrive on the `session/event` feed; usage from
 * sessions that ran before this plugin activated is backfilled once from
 * durable session logs (`sessionPersistence`). Per-session sequence
 * watermarks keep the two paths from double counting.
 *
 * The aggregate is served to the browser half as JSON over a Web route
 * (`/token-usage/summary`) and persisted to a small JSON store so restarts
 * keep history.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

const STORE_VERSION = 1
const RETENTION_DAYS = 400
/** Hourly buckets kept for the by-hour charts (今天 / 近24小时). */
const HOURS_RETENTION_MS = 48 * 3600 * 1000
/** Backfill every stored session created within the retention window. */
const BACKFILL_MAX_SESSIONS = 2000
const BACKFILL_MAX_BYTES = 512 * 1024 * 1024
const ROUTE_PREFIX = '/token-usage'

function pad2(n) {
  return n < 10 ? '0' + n : String(n)
}

/** Local (host machine) calendar day key, e.g. "2026-11-05". */
function dayKey(time) {
  const d = new Date(time)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Local hour bucket key, e.g. "2026-11-05T21" (lexicographically sortable). */
function hourKey(time) {
  return `${dayKey(time)}T${pad2(new Date(time).getHours())}`
}

function emptyStats() {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, requests: 0 }
}

function addUsage(stats, usage) {
  stats.input += usage.inputTokens || 0
  stats.output += usage.outputTokens || 0
  stats.cacheRead += usage.cacheReadTokens || 0
  stats.cacheWrite += usage.cacheWriteTokens || 0
  stats.reasoning += usage.reasoningTokens || 0
  stats.requests += 1
}

/** Billable total: input + output (cache and reasoning are informational sub-counts). */
function statsTotal(stats) {
  return stats.input + stats.output
}

export function apply(ctx) {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const storeDir = join(home, 'token-usage-widget')
  const storeFile = join(storeDir, 'store.json')

  /** @type {Record<string, { providers: Record<string, { models: Record<string, any>, total: any }>, total: any }>} */
  let days = Object.create(null)
  /** @type {Record<string, any>} hour bucket key ("YYYY-MM-DDTHH") -> stats */
  let hours = Object.create(null)
  /** @type {Record<string, number>} session id -> highest folded seq (day aggregates) */
  let watermarks = Object.create(null)
  /** @type {Record<string, number>} session id -> highest folded seq (hour buckets) */
  let hoursWatermarks = Object.create(null)
  let dirty = false
  let persistTimer = null
  let backfillDone = false

  // ---------- store ----------

  function loadStore() {
    try {
      if (!existsSync(storeFile)) return
      const raw = JSON.parse(readFileSync(storeFile, 'utf8'))
      if (!raw || raw.version !== STORE_VERSION || typeof raw.days !== 'object' || raw.days === null) return
      const cutoff = dayKey(Date.now() - (RETENTION_DAYS - 1) * 86400000)
      for (const [key, day] of Object.entries(raw.days)) {
        if (key < cutoff) continue
        if (!day || typeof day !== 'object' || typeof day.providers !== 'object' || day.providers === null) continue
        days[key] = day
      }
      if (typeof raw.watermarks === 'object' && raw.watermarks !== null) {
        for (const [id, seq] of Object.entries(raw.watermarks)) {
          if (typeof seq === 'number' && Number.isFinite(seq)) watermarks[id] = seq
        }
      }
      if (typeof raw.hours === 'object' && raw.hours !== null) {
        for (const [key, stats] of Object.entries(raw.hours)) {
          if (stats && typeof stats === 'object') hours[key] = stats
        }
      }
      if (typeof raw.hoursWatermarks === 'object' && raw.hoursWatermarks !== null) {
        for (const [id, seq] of Object.entries(raw.hoursWatermarks)) {
          if (typeof seq === 'number' && Number.isFinite(seq)) hoursWatermarks[id] = seq
        }
      }
      pruneHours()
    } catch (error) {
      ctx.logger.warn(`token-usage-widget: could not read store, starting fresh: ${String(error)}`)
    }
  }

  function persist() {
    if (persistTimer !== null) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    try {
      mkdirSync(storeDir, { recursive: true })
      const tmp = storeFile + '.tmp'
      writeFileSync(
        tmp,
        JSON.stringify({ version: STORE_VERSION, savedAt: Date.now(), days, hours, watermarks, hoursWatermarks }),
      )
      renameSync(tmp, storeFile)
      dirty = false
    } catch (error) {
      ctx.logger.warn(`token-usage-widget: could not persist store: ${String(error)}`)
    }
  }

  function schedulePersist() {
    dirty = true
    if (persistTimer !== null) return
    persistTimer = setTimeout(persist, 1500)
  }

  function pruneOldDays() {
    const cutoff = dayKey(Date.now() - (RETENTION_DAYS - 1) * 86400000)
    for (const key of Object.keys(days)) {
      if (key < cutoff) {
        delete days[key]
        dirty = true
      }
    }
  }

  function pruneHours() {
    const cutoff = hourKey(Date.now() - HOURS_RETENTION_MS)
    for (const key of Object.keys(hours)) {
      if (key < cutoff) {
        delete hours[key]
        dirty = true
      }
    }
  }

  // ---------- folding ----------

  function foldEvent(event) {
    if (event.type !== 'assistant/message') return false
    const data = event.data
    if (!data || typeof data !== 'object') return false
    const usage = data.usage
    const source = data.message && data.message.source
    if (!usage || typeof usage !== 'object' || !source || source.kind !== 'model') return false
    const when = typeof event.time === 'number' ? event.time : Date.now()
    const key = dayKey(when)
    let day = days[key]
    if (!day) day = days[key] = { providers: Object.create(null), total: emptyStats() }
    const providerKey = typeof source.provider === 'string' && source.provider ? source.provider : 'unknown'
    const modelKey = typeof source.model === 'string' && source.model ? source.model : 'unknown'
    let provider = day.providers[providerKey]
    if (!provider) provider = day.providers[providerKey] = { models: Object.create(null), total: emptyStats() }
    let model = provider.models[modelKey]
    if (!model) model = provider.models[modelKey] = emptyStats()
    addUsage(model, usage)
    addUsage(provider.total, usage)
    addUsage(day.total, usage)
    return true
  }

  /**
   * Fold one usage-bearing event into its hour bucket. Only the rolling
   * 48-hour window is kept; older events fall back to the day aggregate.
   */
  function foldHour(event) {
    if (event.type !== 'assistant/message') return false
    const data = event.data
    if (!data || typeof data !== 'object') return false
    const usage = data.usage
    if (!usage || typeof usage !== 'object') return false
    const when = typeof event.time === 'number' ? event.time : Date.now()
    if (when < Date.now() - HOURS_RETENTION_MS) return false
    const key = hourKey(when)
    let bucket = hours[key]
    if (!bucket) bucket = hours[key] = emptyStats()
    addUsage(bucket, usage)
    return true
  }

  /** Fold one committed event if it is new for its session; updates both watermarks. */
  function consumeEvent(sessionId, event) {
    const prevDay = watermarks[sessionId] ?? -1
    const seq = typeof event.seq === 'number' ? event.seq : prevDay + 1
    let changed = false
    if (seq > prevDay) {
      watermarks[sessionId] = seq
      if (foldEvent(event)) changed = true
      else if (seq % 50 === 0) schedulePersist() // keep watermarks fresh on busy sessions
    }
    const prevHour = hoursWatermarks[sessionId] ?? -1
    if (seq > prevHour) {
      hoursWatermarks[sessionId] = seq
      if (foldHour(event)) changed = true
    }
    if (changed) schedulePersist()
  }

  // ---------- live feed ----------

  ctx.on('session/event', (session, event) => {
    try {
      if (!session || !event) return
      consumeEvent(session.id, event)
    } catch (error) {
      ctx.logger.warn(`token-usage-widget: session/event fold failed: ${String(error)}`)
    }
  })

  ctx.on('session/flush', () => {
    if (dirty) persist()
  })

  // ---------- backfill ----------

  async function backfill() {
    if (backfillDone) return
    const persistence = ctx.get('sessionPersistence')
    if (persistence === undefined || typeof persistence.list !== 'function') return
    backfillDone = true
    try {
      // 全量回填：保留窗口内创建的所有会话，按创建时间倒序（新会话优先），总量受上限保护。
      const cutoff = Date.now() - RETENTION_DAYS * 86400000
      const listed = await persistence.list()
      const candidates = listed
        .filter((snapshot) => snapshot && snapshot.header && typeof snapshot.header.createdAt === 'number' && snapshot.header.createdAt >= cutoff)
        .filter((snapshot) => (snapshot.eventCount ?? 1) > 0)
        .sort((a, b) => b.header.createdAt - a.header.createdAt)
      let sessions = 0
      let bytes = 0
      for (const snapshot of candidates) {
        if (sessions >= BACKFILL_MAX_SESSIONS || bytes >= BACKFILL_MAX_BYTES) break
        sessions += 1
        bytes += snapshot.sizeBytes ?? 1024 * 1024
        try {
          const handle = await persistence.open(snapshot.header.id, 'read')
          try {
            const result = await handle.read()
            const events = result && result.events ? result.events : []
            const id = snapshot.header.id
            const prevDay = watermarks[id] ?? -1
            const prevHour = hoursWatermarks[id] ?? -1
            let maxDay = prevDay
            let maxHour = prevHour
            let counted = false
            for (const event of events) {
              const seq = typeof event.seq === 'number' ? event.seq : maxDay + 1
              if (seq > maxDay) {
                maxDay = seq
                if (foldEvent(event)) counted = true
              }
              if (seq > maxHour) {
                maxHour = seq
                if (foldHour(event)) counted = true
              }
            }
            if (maxDay > prevDay) watermarks[id] = maxDay
            if (maxHour > prevHour) hoursWatermarks[id] = maxHour
            if (counted) dirty = true
          } finally {
            await handle.close()
          }
        } catch (error) {
          ctx.logger.warn(`token-usage-widget: backfill of ${snapshot.header.id} failed: ${String(error)}`)
        }
      }
      pruneOldDays()
      pruneHours()
      if (dirty) persist()
    } catch (error) {
      ctx.logger.warn(`token-usage-widget: backfill failed: ${String(error)}`)
    }
  }

  // ---------- snapshot + route ----------

  function buildSnapshot() {
    pruneOldDays()
    pruneHours()
    const today = dayKey(Date.now())
    const day = days[today]
    const providers = []
    if (day) {
      for (const [key, provider] of Object.entries(day.providers)) {
        const models = Object.entries(provider.models)
          .map(([modelKey, stats]) => ({ key: modelKey, total: stats }))
          .sort((a, b) => statsTotal(b.total) - statsTotal(a.total))
        providers.push({ key, total: provider.total, models })
      }
      providers.sort((a, b) => statsTotal(b.total) - statsTotal(a.total))
    }
    // Slim day totals for the by-day chart (provider/model detail only for today).
    const slimDays = Object.create(null)
    for (const [key, value] of Object.entries(days)) slimDays[key] = value.total
    return {
      today,
      generatedAt: Date.now(),
      total: day ? day.total : emptyStats(),
      providers,
      hours,
      days: slimDays,
    }
  }

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () =>
        webCtx.webServer.register({
          kind: 'prefix',
          path: ROUTE_PREFIX,
          resource: () =>
            new Response(JSON.stringify(buildSnapshot()), {
              headers: {
                'content-type': 'application/json; charset=utf-8',
                'cache-control': 'no-store',
              },
            }),
        }),
      'token-usage-widget: summary route',
    )
  })

  // ---------- lifecycle ----------

  loadStore()
  pruneOldDays()

  const backfillTimer = setTimeout(() => {
    backfill().catch((error) => ctx.logger.warn(`token-usage-widget: backfill error: ${String(error)}`))
  }, 1000)

  ctx.effect(() => () => {
    clearTimeout(backfillTimer)
    persist()
  })
}
