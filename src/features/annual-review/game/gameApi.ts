import { supabase } from '@/lib/supabase/client'
import { imageSrcOf, toPublicUrl } from '@/features/assets/api'
import type { ImageRow } from '@/types/database'
import { isSphereExcludedName } from '../api'

export interface GameArtworkItem {
  id: string
  title: string
  assetName: string
  slug: string
  url: string
}

export interface GameAPlusGroup {
  id: string
  assetName: string
  slug: string
  urls: string[]
}

export interface GameArtworkData {
  mainItems: GameArtworkItem[]
  aplusGroups: GameAPlusGroup[]
}

/** 3D 场景内贴图 URL：github 走同源 /api/img 按宽度等比缩放（不裁切、无跨域）；storage 用原图公开地址 */
function gameImageUrl(im: Pick<ImageRow, 'provider' | 'storage_path' | 'source_path'>, width: number): string {
  if (im.provider === 'github') {
    return imageSrcOf(im, { width, height: 0, quality: 82 })
  }
  return toPublicUrl(im)
}

function cleanFileTitle(filename: string): string {
  return (filename || '').replace(/\.(jpe?g|png|webp|avif|gif)$/i, '').trim() || '作品'
}

interface LangRow {
  id: string
  asset_id: string
  language_code: string
}

/**
 * 拉取站内公开作品图片供「故宫寻图」3D 场景探索：
 * - 单图：优先英文语言已发布主图（无英文则用该作品首个已发布语言），名字含「旧图」的作品不参与；
 * - A+：每个作品语言下的 desktop A+ 图按 sort_order 排序成组，供运行时无缝竖向拼接。
 */
export async function listGameArtworks(): Promise<GameArtworkData> {
  const { data: assetsRaw, error: assetErr } = await supabase
    .from('published_assets')
    .select('id,name,slug')
  if (assetErr) throw new Error(assetErr.message)

  const assets = ((assetsRaw ?? []) as Array<{ id: string; name: string; slug: string }>).filter(
    (a) => !isSphereExcludedName(a.name),
  )
  if (assets.length === 0) return { mainItems: [], aplusGroups: [] }

  const assetById = new Map(assets.map((a) => [a.id, a]))
  const ids = assets.map((a) => a.id)
  const { data: langsRaw, error: langErr } = await supabase
    .from('asset_languages')
    .select('id,asset_id,language_code')
    .in('asset_id', ids)
    .eq('status', 'published')
  if (langErr) throw new Error(langErr.message)

  const langs = (langsRaw ?? []) as LangRow[]
  const langToAsset = new Map<string, { id: string; name: string; slug: string }>()
  const langsByAsset = new Map<string, LangRow[]>()
  for (const l of langs) {
    const asset = assetById.get(l.asset_id)
    if (!asset) continue
    langToAsset.set(l.id, asset)
    const list = langsByAsset.get(l.asset_id) ?? []
    list.push(l)
    langsByAsset.set(l.asset_id, list)
  }

  // 每个作品挑选一个最佳语言：优先 en，其次图片会筛出非空
  const langIds = langs.map((l) => l.id)
  if (langIds.length === 0) return { mainItems: [], aplusGroups: [] }

  const { data: imgsRaw, error: imgErr } = await supabase
    .from('images')
    .select('*')
    .in('asset_language_id', langIds)
    .eq('status', 'ready')
    .order('sort_order')
  if (imgErr) throw new Error(imgErr.message)

  const allImgs = (imgsRaw ?? []) as ImageRow[]
  const imgsByLang = new Map<string, ImageRow[]>()
  for (const im of allImgs) {
    const arr = imgsByLang.get(im.asset_language_id) ?? []
    arr.push(im)
    imgsByLang.set(im.asset_language_id, arr)
  }

  const mainItems: GameArtworkItem[] = []
  const aplusGroups: GameAPlusGroup[] = []

  for (const asset of assets) {
    const candidates = langsByAsset.get(asset.id) ?? []
    candidates.sort((a, b) => (a.language_code === 'en' ? -1 : b.language_code === 'en' ? 1 : 0))
    for (const l of candidates) {
      const rows = imgsByLang.get(l.id) ?? []
      const mains = rows.filter((r) => r.category === 'main')
      const aplus = rows.filter((r) => r.category === 'aplus' && r.aplus_variant !== 'mobile')
      if (mains.length === 0 && aplus.length === 0) continue

      for (const m of mains) {
        const url = gameImageUrl(m, 960)
        if (!url) continue
        mainItems.push({
          id: m.id,
          title: cleanFileTitle(m.filename),
          assetName: asset.name,
          slug: asset.slug,
          url,
        })
      }
      if (aplus.length >= 2) {
        const urls = aplus.map((r) => gameImageUrl(r, 1200)).filter(Boolean)
        if (urls.length >= 2) {
          aplusGroups.push({
            id: `${asset.id}:${l.language_code}`,
            assetName: asset.name,
            slug: asset.slug,
            urls,
          })
        }
      }
      // 每个作品选定一个语言即可
      break
    }
  }

  return { mainItems, aplusGroups }
}
