import { supabase } from '@/lib/supabase/client'
import { imageSrcOf, THUMB_COVER, type ImageVariant } from '@/features/assets/api'
import { searchAssetsPaged } from '@/features/search/api'
import type { ImageRow, PublishedAssetRow } from '@/types/database'
import {
  ANNUAL_REVIEW_SETTING_KEY,
  ANNUAL_SPHERE_MAX_WORKS,
  ANNUAL_WALL_COLLECTION_SETTING_KEY,
  ANNUAL_WALL_MAX_COLLECTIONS,
} from './config'

/** 球体上的一件作品（封面已解析为展示 URL；点击跳 /asset/{slug}） */
export interface SphereWork {
  id: string
  slug: string
  name: string
  coverUrl: string
}

/** 解析 site_settings 里的勾选 slug 列表（容错：非法/空 → []） */
export function parseSlugList(raw: unknown): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return []
    const out: string[] = []
    for (const v of arr) {
      if (typeof v === 'string' && v.trim() && !out.includes(v.trim())) out.push(v.trim())
      if (out.length >= ANNUAL_SPHERE_MAX_WORKS) break
    }
    return out
  } catch {
    return []
  }
}

/** 读公开 site_settings 里的勾选结果（anon 可读，0011 grants）；读失败按「未勾选」处理 */
export async function getSelectedSlugs(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', ANNUAL_REVIEW_SETTING_KEY)
      .maybeSingle()
    if (error) return []
    return parseSlugList((data as { value?: unknown } | null)?.value)
  } catch {
    return []
  }
}

function coverUrlOf(row: PublishedAssetRow): string {
  if (!row.cover_provider) return ''
  return imageSrcOf(
    {
      provider: row.cover_provider as ImageRow['provider'],
      storage_path: row.cover_storage_path,
      source_path: row.cover_source_path,
    },
    THUMB_COVER,
  )
}

/** 名字含「旧图」的作品不参与球体拼合（也不进入后台球体候选列表） */
export function isSphereExcludedName(name: string): boolean {
  return name.includes('旧图')
}

function toSphereWork(row: PublishedAssetRow): SphereWork | null {
  if (isSphereExcludedName(row.name)) return null
  const coverUrl = coverUrlOf(row)
  if (!coverUrl) return null
  return { id: row.id, slug: row.slug, name: row.name, coverUrl }
}

/**
 * 球体数据源：
 * - 后台勾选了作品 → 按勾选顺序取这些 slug（仅保留仍公开可见且有封面的）；
 * - 未勾选（或勾选项全部失效）→ 回落最新已发布且带封面的作品（最多 MAX 件）。
 */
export async function listSphereWorks(): Promise<SphereWork[]> {
  const slugs = await getSelectedSlugs()
  if (slugs.length > 0) {
    const { data, error } = await supabase
      .from('published_assets')
      .select('*')
      .in('slug', slugs)
    if (error) throw new Error(error.message)
    const bySlug = new Map<string, PublishedAssetRow>()
    for (const row of (data ?? []) as PublishedAssetRow[]) bySlug.set(row.slug, row)
    const works: SphereWork[] = []
    for (const slug of slugs) {
      const row = bySlug.get(slug)
      if (!row) continue
      const work = toSphereWork(row)
      if (work) works.push(work)
      if (works.length >= ANNUAL_SPHERE_MAX_WORKS) break
    }
    if (works.length > 0) return works
  }

  // 兜底：分页拉取，跳过名字含「旧图」的作品，尽量凑满 MAX 件
  const out: SphereWork[] = []
  const perPage = Math.max(20, Math.min(100, ANNUAL_SPHERE_MAX_WORKS))
  for (let page = 1; page <= 6 && out.length < ANNUAL_SPHERE_MAX_WORKS; page++) {
    const { rows, total } = await searchAssetsPaged('', [], page, perPage)
    for (const row of rows) {
      const work = toSphereWork(row)
      if (work) out.push(work)
      if (out.length >= ANNUAL_SPHERE_MAX_WORKS) break
    }
    if (page * perPage >= total || rows.length === 0) break
  }
  return out
}

/** 后台候选列表：全部已发布且带封面的作品（分页拉取，最多取前 500 件） */
export async function listSphereCandidates(): Promise<SphereWork[]> {
  const out: SphereWork[] = []
  const perPage = 100
  for (let page = 1; page <= 5; page++) {
    const { rows, total } = await searchAssetsPaged('', [], page, perPage)
    for (const row of rows) {
      const work = toSphereWork(row)
      if (work) out.push(work)
    }
    if (page * perPage >= total || rows.length === 0) break
  }
  return out
}

// ---------------- 后台读写（self-contained：复用 Worker /api/admin/settings，不依赖 admin api 类型） ----------------

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const jwt = data.session?.access_token
  if (!jwt) throw new Error('Unauthorized')
  const headers: Record<string, string> = { Authorization: `Bearer ${jwt}` }
  if (init.body) headers['Content-Type'] = 'application/json'
  const res = await fetch(path, { ...init, headers })
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error(body?.error?.message || `Request failed (${res.status})`)
  }
  return (await res.json()) as T
}

/** 后台读取已保存的 slug 列表（经 admin 端点，返回当前勾选；未配置 → []） */
export async function getAdminSelectedSlugs(): Promise<string[]> {
  const payload = await adminRequest<{ ok: boolean; settings: Record<string, unknown> }>(
    '/api/admin/settings',
  )
  return parseSlugList(payload.settings?.[ANNUAL_REVIEW_SETTING_KEY])
}

/** 后台保存勾选结果：数组 → JSON 字符串；空数组传空串（= 恢复默认，不删除 DB 行） */
export async function saveAdminSelectedSlugs(slugs: string[]): Promise<void> {
  const clean = Array.from(new Set(slugs.map((s) => s.trim()).filter(Boolean))).slice(
    0,
    ANNUAL_SPHERE_MAX_WORKS,
  )
  await adminRequest<{ ok: boolean }>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      settings: { [ANNUAL_REVIEW_SETTING_KEY]: clean.length ? JSON.stringify(clean) : '' },
    }),
  })
}

// ---------------- 作品墙（长按球体 3 秒炸开后的无限滚动墙） ----------------

const WALL_VARIANT: ImageVariant = { width: 720, height: 540, quality: 82 }
const UUID_STRICT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** 作品墙里的一张扁平图片卡（指向具体图片，而非资产封面） */
export interface WallImageItem {
  id: string
  assetId: string
  slug: string
  assetName: string
  src: string
  /** 原始宽高比（width / height；缺失时 4:3） */
  aspect: number
}

function parseUuidList(raw: unknown, max = ANNUAL_WALL_MAX_COLLECTIONS): string[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return []
    const out: string[] = []
    for (const v of arr) {
      if (typeof v === 'string' && UUID_STRICT_RE.test(v) && !out.includes(v)) out.push(v)
      if (out.length >= max) break
    }
    return out
  } catch {
    return []
  }
}

/** 前台读勾选的作品墙资产集（site_settings anon 可读） */
export async function getWallCollectionIds(): Promise<string[]> {
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', ANNUAL_WALL_COLLECTION_SETTING_KEY)
      .maybeSingle()
    if (error) return []
    return parseUuidList((data as { value?: unknown } | null)?.value)
  } catch {
    return []
  }
}

/**
 * 作品墙图片数据：
 * - 只取勾选资产集内「已发布资产」（published_assets RLS 保证）；
 * - 每个资产取一个已发布语言（优先 en，避免多语言同构图重复铺满整墙），拉取其下全部 ready 图片；
 * - 按资产 sort_order 优先、图片 sort_order 其次做跨资产轮询混排，避免整列都是同一个资产。
 */
export interface WallProjectItem {
  id: string
  slug: string
  name: string
}

/**
 * 作品墙对应的项目（资产）序列，供详情页「NEXT PROJECT」连续浏览：
 * - 优先取后台勾选的作品墙资产集（按 sort_order 排序）；
 * - 若后台未勾选资产集，则退化为全部已发布作品，保证详情页闭环入口依然可用。
 */
export async function listWallProjects(): Promise<WallProjectItem[]> {
  const ids = await getWallCollectionIds()
  let query = supabase
    .from('published_assets')
    .select('id, name, slug')
    .order('sort_order', { ascending: true })
    .limit(200)
  if (ids.length > 0) query = query.in('collection_id', ids)
  const { data, error } = await query
  if (error) throw new Error(error.message)
  const rows = (data ?? []) as Array<{ id: string; name: string; slug: string }>
  return rows.map((r) => ({ id: r.id, slug: r.slug, name: r.name }))
}

export async function listWallImages(collectionIds?: string[]): Promise<WallImageItem[]> {
  const ids = collectionIds ?? (await getWallCollectionIds())
  if (ids.length === 0) return []

  const { data: assetData, error: assetErr } = await supabase
    .from('published_assets')
    .select('id, name, slug, collection_id, sort_order')
    .in('collection_id', ids)
    .order('sort_order', { ascending: true })
  if (assetErr) throw new Error(assetErr.message)
  const assets = (assetData ?? []) as Array<{ id: string; name: string; slug: string }>
  if (assets.length === 0) return []
  const assetIds = assets.map((a) => a.id)

  const { data: langData, error: langErr } = await supabase
    .from('asset_languages')
    .select('id, asset_id, language_code')
    .in('asset_id', assetIds)
    .eq('status', 'published')
  if (langErr) throw new Error(langErr.message)
  const langs = (langData ?? []) as Array<{ id: string; asset_id: string; language_code: string }>
  if (langs.length === 0) return []

  // 每资产挑一个语言：优先 en
  const langByAsset = new Map<string, string>()
  for (const a of assets) {
    const own = langs.filter((l) => l.asset_id === a.id)
    const chosen = own.find((l) => l.language_code === 'en') ?? own[0]
    if (chosen) langByAsset.set(a.id, chosen.id)
  }
  const langIds = Array.from(langByAsset.values())
  const { data: imgData, error: imgErr } = await supabase
    .from('images')
    .select('id, asset_language_id, provider, storage_path, source_path, width, height, sort_order')
    .in('asset_language_id', langIds)
    .eq('status', 'ready')
    .order('sort_order', { ascending: true })
    .limit(3000)
  if (imgErr) throw new Error(imgErr.message)
  const rows = (imgData ?? []) as unknown as Array<
    ImageRow & { asset_language_id: string }
  >

  const assetByLangId = new Map<string, { id: string; name: string; slug: string }>()
  for (const [assetId, langId] of langByAsset) {
    const a = assets.find((x) => x.id === assetId)
    if (a) assetByLangId.set(langId, a)
  }

  const byAsset = new Map<string, WallImageItem[]>()
  for (const im of rows) {
    const asset = assetByLangId.get(im.asset_language_id)
    if (!asset) continue
    const src = imageSrcOf(im, WALL_VARIANT)
    if (!src) continue
    const w = im.width && im.width > 0 ? im.width : 4
    const h = im.height && im.height > 0 ? im.height : 3
    const item: WallImageItem = {
      id: im.id,
      assetId: asset.id,
      slug: asset.slug,
      assetName: asset.name,
      src,
      aspect: w / h,
    }
    const arr = byAsset.get(asset.id) ?? []
    arr.push(item)
    byAsset.set(asset.id, arr)
  }

  // 跨资产轮询混排
  const out: WallImageItem[] = []
  const pools = assets.map((a) => byAsset.get(a.id) ?? []).filter((p) => p.length > 0)
  for (let round = 0; pools.some((p) => round < p.length); round++) {
    for (const pool of pools) {
      if (round < pool.length) out.push(pool[round])
    }
  }
  return out
}

/** 后台：全部资产集候选 + 已发布资产数统计 */
export interface WallCollectionCandidate {
  id: string
  name: string
  slug: string
  status: string
  parent_id: string | null
  totalAssets: number
  publishedAssets: number
}

export async function listWallCollectionCandidates(): Promise<WallCollectionCandidate[]> {
  const [{ data: cols, error: colErr }, { data: assetRows, error: aErr }] = await Promise.all([
    supabase.from('collections').select('id, name, slug, status, parent_id, sort_order').order('sort_order', { ascending: true }),
    supabase.from('assets').select('id, collection_id, status'),
  ])
  if (colErr) throw new Error(colErr.message)
  if (aErr) throw new Error(aErr.message)
  const counts = new Map<string, { total: number; published: number }>()
  for (const a of (assetRows ?? []) as Array<{ collection_id: string | null; status: string }>) {
    if (!a.collection_id) continue
    const cur = counts.get(a.collection_id) ?? { total: 0, published: 0 }
    cur.total += 1
    if (a.status === 'published') cur.published += 1
    counts.set(a.collection_id, cur)
  }
  return ((cols ?? []) as Array<{ id: string; name: string; slug: string; status: string; parent_id: string | null }>).map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    status: c.status,
    parent_id: c.parent_id,
    totalAssets: counts.get(c.id)?.total ?? 0,
    publishedAssets: counts.get(c.id)?.published ?? 0,
  }))
}

export async function getAdminWallCollectionIds(): Promise<string[]> {
  const payload = await adminRequest<{ ok: boolean; settings: Record<string, unknown> }>(
    '/api/admin/settings',
  )
  return parseUuidList(payload.settings?.[ANNUAL_WALL_COLLECTION_SETTING_KEY])
}

export async function saveAdminWallCollectionIds(ids: string[]): Promise<void> {
  const clean = Array.from(new Set(ids.map((s) => s.trim()).filter(Boolean))).slice(
    0,
    ANNUAL_WALL_MAX_COLLECTIONS,
  )
  await adminRequest<{ ok: boolean }>('/api/admin/settings', {
    method: 'PATCH',
    body: JSON.stringify({
      settings: { [ANNUAL_WALL_COLLECTION_SETTING_KEY]: clean.length ? JSON.stringify(clean) : '' },
    }),
  })
}
