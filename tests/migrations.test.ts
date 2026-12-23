import fs from 'fs'
import path from 'path'

import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/** Runs every migration on a real (in-process) Postgres, then checks the new behaviour. */
const DIR = 'supabase/migrations'
const ANA = '11111111-1111-4111-8111-111111111111'
const LEO = '22222222-2222-4222-8222-222222222222'
const VIDEO = '33333333-3333-4333-8333-333333333333'

describe('migrations', () => {
  let pg: PGlite
  const run = (file: string) => pg.exec(fs.readFileSync(path.join(DIR, file), 'utf8'))
  const video = async () =>
    (await pg.query<Record<string, unknown>>('select * from videos where id = $1', [VIDEO])).rows[0]

  beforeAll(async () => {
    pg = new PGlite({ extensions: { pgcrypto } })
    // What Supabase provides before any migration
    await pg.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth;
      create table auth.users (id uuid primary key);
      create function auth.uid() returns uuid language sql as 'select null::uuid';
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    `)
    const files = fs.readdirSync(DIR).sort()
    for (const file of files.filter(f => f < '006')) await run(file)
    // Left over from the Firebase login, with the email its owner will sign up with again
    await pg.query(`insert into profiles (id, email) values ('FirebaseUid123', 'ana@movbe.test')`)
    for (const file of files.filter(f => f >= '006')) await run(file)

    await pg.query(
      `insert into profiles (id, email, display_name) values ($1, 'ana@movbe.test', 'Ana'), ($2, 'leo@movbe.test', 'Leo')`,
      [ANA, LEO]
    )
    await pg.query(
      `insert into videos (id, uploader_id, title, description, category, video_url)
       values ($1, $2, 'Receta 100% fácil', 'cocina', 'Música', 'https://x.test/v.mp4')`,
      [VIDEO, ANA]
    )
  }, 60_000)
  afterAll(() => pg.close())

  it('can be repeated', async () => {
    await run('005_billing_and_teams.sql')
    await run('006_platform_on_supabase.sql')
    await run('008_payments.sql')
    await run('007_profile_locale.sql')
  })

  it('stores only a supported language on the profile', async () => {
    await pg.query(`update profiles set locale = 'en' where id = $1`, [ANA])
    await pg.query(`update profiles set locale = null where id = $1`, [ANA])
    await expect(
      pg.query(`update profiles set locale = 'fr' where id = $1`, [ANA])
    ).rejects.toThrow()
  })

  it('frees the email of Firebase-era profiles but keeps the profile', async () => {
    const { rows } = await pg.query(`select email from profiles where id = 'FirebaseUid123'`)
    expect(rows).toEqual([{ email: null }])
  })

  it('counts likes, ratings, comments and views by itself', async () => {
    const react = (user: string, like: boolean) =>
      pg.query(
        `insert into video_reactions (video_id, user_id, is_like) values ($1, $2, $3)
         on conflict (video_id, user_id) do update set is_like = excluded.is_like`,
        [VIDEO, user, like]
      )
    await react(ANA, true)
    await react(LEO, true)
    expect(await video()).toMatchObject({ like_count: 2, dislike_count: 0 })
    await react(LEO, false)
    expect(await video()).toMatchObject({ like_count: 1, dislike_count: 1 })
    await pg.query('delete from video_reactions where user_id = $1', [ANA])
    expect(await video()).toMatchObject({ like_count: 0, dislike_count: 1 })

    await pg.query('insert into video_ratings values ($1, $2, 5), ($1, $3, 2)', [VIDEO, ANA, LEO])
    expect(await video()).toMatchObject({ rating: '3.50', rating_count: 2 })
    await expect(
      pg.query('update video_ratings set rating = 50 where user_id = $1', [ANA])
    ).rejects.toThrow()

    await pg.query('insert into video_comments (video_id, user_id, body) values ($1, $2, $3)', [
      VIDEO,
      LEO,
      'hola',
    ])
    await pg.query('insert into video_views (video_id, viewer_id) values ($1, $2), ($1, null)', [
      VIDEO,
      LEO,
    ])
    expect(await video()).toMatchObject({ comment_count: 1, view_count: 2 })
  })

  it('reports views per day, including days without any', async () => {
    const { rows } = await pg.query<{ views: number; viewers: number }>(
      'select * from channel_view_stats($1, 7)',
      [ANA]
    )
    expect(rows).toHaveLength(7)
    expect(rows[6]).toMatchObject({ views: 2, viewers: 1 })
    expect(rows.slice(0, 6).every(r => r.views === 0)).toBe(true)
  })

  it('searches text literally and only in public videos', async () => {
    const search = async (q: string) =>
      (await pg.query('select id from search_videos($1, 10)', [q])).rows.length
    expect(await search('FÁCIL')).toBe(1)
    expect(await search('100%')).toBe(1)
    expect(await search('%zzz%')).toBe(0)
    await pg.query(`update videos set visibility = 'private' where id = $1`, [VIDEO])
    expect(await search('receta')).toBe(0)
    await pg.query(`update videos set visibility = 'public' where id = $1`, [VIDEO])
  })

  it('gives browsers no direct access to any table', async () => {
    const { rows } = await pg.query<{ relname: string }>(
      `select relname from pg_class where relnamespace = 'public'::regnamespace
       and relkind = 'r' and not relrowsecurity`
    )
    expect(rows).toEqual([])
    await pg.exec('set role anon')
    await expect(pg.query('select * from videos')).rejects.toThrow(/permission denied/)
    await expect(pg.query(`select * from search_videos('a', 1)`)).rejects.toThrow(
      /permission denied/
    )
    expect((await pg.query('select * from profiles')).rows).toEqual([])
    await pg.exec('reset role')
  })

  it('lets the server work with the service role', async () => {
    await pg.exec('set role service_role')
    await pg.query('insert into video_views (video_id) values ($1)', [VIDEO])
    await pg.query(`select * from channel_view_stats($1, 1)`, [ANA])
    await pg.query(`select * from search_videos('a', 1)`)
    await pg.exec('reset role')
  })

  it("deleting a profile removes that person's content and corrects the counters", async () => {
    await pg.query('insert into channel_followers values ($1, $2)', [ANA, LEO])
    await pg.query('delete from profiles where id = $1', [LEO])
    expect(await video()).toMatchObject({ comment_count: 0, dislike_count: 0, rating_count: 1 })
    expect((await pg.query('select * from channel_followers')).rows).toEqual([])
    await pg.query('delete from profiles where id = $1', [ANA])
    expect((await pg.query('select * from videos')).rows).toEqual([])
  })
})
