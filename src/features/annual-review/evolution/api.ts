import { imageSrcOf, listImagesByLanguage, listPublishedLanguages, type ImageVariant } from '@/features/assets/api'
import { searchAssetsPaged } from '@/features/search/api'
import { supabase } from '@/lib/supabase/client'
import { githubThumbUrl } from '@/lib/image-source'
import type { ImageRow, PublishedAssetRow } from '@/types/database'
import { VISUAL_AFTER_IMAGES, VISUAL_BEFORE_IMAGES } from './config'

const VARIANT: ImageVariant = { width: 960, height: 720, quality: 85 }

/** 对比中「过去做的图」的作品名识别关键字（与球体排除规则一致：名字含「旧图」） */
const LEGACY_NAME_KEYWORD = '旧图'

function coverUrlOf(row: PublishedAssetRow): string {
  if (!row.cover_provider) return ''
  return imageSrcOf(
    {
      provider: row.cover_provider as ImageRow['provider'],
      storage_path: row.cover_storage_path,
      source_path: row.cover_source_path,
    },
    VARIANT,
  )
}

/** 覆盖项支持完整 URL / 站内绝对路径 / GitHub 图床相对路径（走 /api/img 代理） */
function resolveOverride(src: string): string {
  const s = src.trim()
  if (!s) return ''
  if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('/')) return s
  return githubThumbUrl(s, 960, 85)
}

/**
 * 拉取名字含「旧图」的作品里的公开图片，作为「过去做的图」对比素材：
 * - 查 published_assets（RLS 只放行 published 作品）；
 * - 每套旧图只取第一个有公开 ready 图的已发布语言，避免多语言同构图重复；
 * - 保持图片 sort_order 顺序。
 */
async function listLegacyImages(): Promise<string[]> {
  const { data, error } = await supabase
    .from('published_assets')
    .select('*')
    .ilike('name', `%${LEGACY_NAME_KEYWORD}%`)
  if (error) return []

  const legacyAssets = (data ?? []) as PublishedAssetRow[]
  const out: string[] = []
  for (const asset of legacyAssets) {
    try {
      const langs = await listPublishedLanguages(asset.id)
      for (const lang of langs) {
        // listImagesByLanguage 经公开 RLS 只返回 ready 图片（与作品详情页同一数据层）
        const imgs = await listImagesByLanguage(lang.id)
        const urls = imgs.map((im) => imageSrcOf(im, VARIANT)).filter(Boolean)
        if (urls.length > 0) {
          out.push(...urls)
          break
        }
      }
    } catch {
      // 单套旧图读取失败不影响其余旧图
    }
  }
  return Array.from(new Set(out))
}

export interface EvolutionImages {
  before: string[]
  after: string[]
  /** 用于视差漂浮 / 收束矩阵的全部封面池（只含非旧图作品封面） */
  pool: string[]
}

/**
 * 拉取对比与视差展示图片：
 * - before（之前做的图）：优先 config.ts 覆盖项 → 站内名字含「旧图」的作品图片 → 非旧图封面兜底；
 * - after（现在做的图）与 pool（收束矩阵池）：只从非旧图作品选取，绝不混入「旧图」。
 */
export async function listEvolutionImages(): Promise<EvolutionImages> {
  const [{ rows }, legacyUrls] = await Promise.all([
    searchAssetsPaged('', [], 1, 60),
    listLegacyImages(),
  ])

  const urls: string[] = []
  for (const r of rows as PublishedAssetRow[]) {
    if (r.name.includes(LEGACY_NAME_KEYWORD)) continue
    const u = coverUrlOf(r)
    if (u && !urls.includes(u)) urls.push(u)
  }

  const customBefore = VISUAL_BEFORE_IMAGES.map(resolveOverride).filter(Boolean)
  const customAfter = VISUAL_AFTER_IMAGES.map(resolveOverride).filter(Boolean)

  // 之前做的图：旧图优先；旧图拉不到时才用非旧图池兜底，绝不留白
  const before: string[] =
    customBefore.length > 0
      ? customBefore
      : legacyUrls.length > 0
        ? legacyUrls
        : urls.slice(0, 8)
  const after: string[] = customAfter.length > 0 ? customAfter : urls.slice(0, 12)

  const pool = urls.slice(0, 12)
  return { before, after, pool }
}
