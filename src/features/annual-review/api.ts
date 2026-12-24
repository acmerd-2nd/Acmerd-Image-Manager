import { supabase } from '@/lib/supabase/client'
import { imageSrcOf, THUMB_COVER } from '@/features/assets/api'
import { searchAssetsPaged } from '@/features/search/api'
import type { ImageRow, PublishedAssetRow } from '@/types/database'
import {
  ANNUAL_REVIEW_SETTING_KEY,
  ANNUAL_SPHERE_MAX_WORKS,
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
