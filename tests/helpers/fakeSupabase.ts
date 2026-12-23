import crypto from 'crypto'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>

const DEFAULTS: Record<string, () => Row> = {
  subscriptions: () => ({
    provider_subscription_id: null,
    team_id: null,
    next_payment_at: null,
    access_until: null,
    last_payment_at: null,
    next_plan_tier: null,
    next_seats: null,
  }),
  profiles: () => ({
    role: 'normal',
    age_verified: false,
    date_of_birth: null,
    cover_image_url: null,
    notification_settings: {},
  }),
  team_invites: () => ({
    used_by: null,
    used_at: null,
    expires_at: new Date(Date.now() + 14 * 86_400_000).toISOString(),
  }),
}

/** Just enough of the supabase-js query builder for the billing store, kept in memory. */
export class FakeSupabase {
  tables: Record<string, Row[]> = {}
  private clock = 0
  deletedLogins: string[] = []
  auth = {
    admin: {
      deleteUser: async (id: string) => {
        this.deletedLogins.push(id)
        return { error: null }
      },
    },
  }

  rows(table: string): Row[] {
    return (this.tables[table] ??= [])
  }

  insertRow(table: string, row: Row): Row {
    const full = {
      id: crypto.randomUUID(),
      // Strictly increasing, so "newest" is well defined within a test
      created_at: new Date(Date.now() - 60_000 + this.clock++).toISOString(),
      ...DEFAULTS[table]?.(),
      ...row,
    }
    this.rows(table).push(full)
    return full
  }

  from(table: string) {
    const filters: Array<(r: Row) => boolean> = []
    let run: () => Row[] = () => this.rows(table).filter(r => filters.every(f => f(r)))
    const select = run
    let order: { col: string; asc: boolean } | null = null
    let max = Infinity
    let head = false

    const result = () => {
      let data = run()
      if (order) {
        const { col, asc } = order
        data = [...data].sort((a, b) => (a[col] < b[col] ? -1 : 1) * (asc ? 1 : -1))
      }
      const count = data.length
      return { data: head ? null : data.slice(0, max).map(r => ({ ...r })), count, error: null }
    }
    const q: any = {
      select: (_cols?: string, opts?: { head?: boolean }) => {
        head = Boolean(opts?.head)
        return q
      },
      eq: (c: string, v: any) => (filters.push(r => r[c] === v), q),
      in: (c: string, v: any[]) => (filters.push(r => v.includes(r[c])), q),
      is: (c: string, v: any) => (filters.push(r => (r[c] ?? null) === v), q),
      gt: (c: string, v: any) => (filters.push(r => r[c] != null && r[c] > v), q),
      lt: (c: string, v: any) => (filters.push(r => r[c] != null && r[c] < v), q),
      order: (col: string, o: { ascending: boolean }) => ((order = { col, asc: o.ascending }), q),
      limit: (n: number) => ((max = n), q),
      insert: (row: Row) => {
        run = () => [this.insertRow(table, row)]
        return q
      },
      upsert: (
        row: Row,
        { onConflict, ignoreDuplicates }: { onConflict: string; ignoreDuplicates?: boolean }
      ) => {
        run = () => {
          const found = this.rows(table).find(r => r[onConflict] === row[onConflict])
          if (found && ignoreDuplicates) return []
          return [found ? Object.assign(found, row) : this.insertRow(table, row)]
        }
        return q
      },
      update: (changes: Row) => {
        run = () => select().map(r => Object.assign(r, changes))
        return q
      },
      delete: () => {
        run = () => {
          const gone = select()
          this.tables[table] = this.rows(table).filter(r => !gone.includes(r))
          if (table === 'teams') {
            const ids = gone.map(t => t.id)
            this.tables.team_members = this.rows('team_members').filter(
              m => !ids.includes(m.team_id)
            )
          }
          return gone
        }
        return q
      },
      maybeSingle: async () => {
        const r = result()
        return { data: r.data?.[0] ?? null, error: null }
      },
      single: async () => {
        const r = result()
        return r.data?.length === 1
          ? { data: r.data[0], error: null }
          : { data: null, error: { message: 'not exactly one row' } }
      },
      then: (ok: any, fail: any) => Promise.resolve().then(result).then(ok, fail),
    }
    return q
  }
}
