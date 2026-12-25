import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AnnualReviewText } from './config'
import type { WallImageItem } from './api'

/**
 * 年度作品墙：长按球体 3 秒炸开后出现的扁平无限轮播墙。
 * - 列数：桌面 5 列、窄屏 4 列（约 4–5 排，每列可视约 4–5 张）；
 * - 每列独立上下无限滚动（奇偶列反向、速度微差，悬停该列暂停便于点击）；
 * - 无黑边自然渐隐：外层不设深色底盒/边框/阴影，卡片无边框直接浮在页面流光背景上；
 *   上下与左右通过嵌套双层 CSS alpha mask 做四向透明度渐隐（alpha 相乘，天然无矩形硬边）。
 * - 自适应补齐：卡片宽度固定占满列宽，高度按原图宽高比（收敛到 0.62–1.75 区间）推导，
 *   img 用 object-cover 铺满卡片，原图尺寸不一也不会留下空洞或露白。
 */

const MIN_ASPECT = 0.62
const MAX_ASPECT = 1.75

function useColumnCount(): number {
  const [count, setCount] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px)').matches ? 5 : 4,
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const update = () => setCount(mq.matches ? 5 : 4)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return count
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false,
  )
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

interface ColumnItem {
  key: string
  item: WallImageItem
}

export function ArtworkWall({
  active,
  items,
  loading,
  text,
  onClose,
}: {
  /** 是否处于展开状态（控制淡入与滚动时钟） */
  active: boolean
  items: WallImageItem[]
  loading: boolean
  text: AnnualReviewText
  onClose: () => void
}) {
  const columnCount = useColumnCount()
  const reduced = usePrefersReducedMotion()
  // DB 中 images.width/height 可能为空 → 图片加载后用 naturalWidth/Height 实测真实宽高比
  const [naturalAspects, setNaturalAspects] = useState<Record<string, number>>({})
  const naturalRef = useRef<Map<string, number>>(new Map())
  const trackRefs = useRef<Array<HTMLDivElement | null>>([])
  const hoverRef = useRef<boolean[]>([])
  const offsetRef = useRef<number[]>([])

  // 分配到各列：round-robin 保证每列混合多个资产；不足时循环补齐，让单列一圈足够长
  const columns = useMemo<ColumnItem[][]>(() => {
    if (items.length === 0) return []
    const cols: ColumnItem[][] = Array.from({ length: columnCount }, () => [])
    items.forEach((item, i) => {
      cols[i % columnCount].push({ key: `${item.id}-${i}`, item })
    })
    return cols.map((col) => {
      if (col.length === 0) return []
      const targetLen = Math.max(col.length, 12)
      const out: ColumnItem[] = []
      let round = 0
      while (out.length < targetLen) {
        for (const entry of col) {
          if (out.length >= targetLen) break
          out.push({ key: `${entry.item.id}-r${round}-${out.length}`, item: entry.item })
        }
        round++
      }
      return out
    })
  }, [items, columnCount])

  // 单列无缝滚动：两份相同内容拼接，位移对 halfHeight 取模，循环无跳变
  useEffect(() => {
    if (!active || reduced || columns.length === 0) return
    let raf = 0
    let last = performance.now()
    // 每列基础速度（px/s）与方向（-1 向上滚，+1 向下滚）交错
    const speeds = columns.map((_, i) => (i % 2 === 0 ? 1 : -1) * (30 + (i * 7) % 14))

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      columns.forEach((col, i) => {
        const track = trackRefs.current[i]
        if (!track || col.length === 0) return
        if (hoverRef.current[i] || document.hidden) return
        const half = track.scrollHeight / 2
        if (half <= 0) return
        const next = (offsetRef.current[i] ?? 0) + speeds[i] * dt
        offsetRef.current[i] = next
        // 向上（speed>0）：从 0 到 -half；向下（speed<0）：从 -half 到 0
        const phase = ((next % half) + half) % half
        const y = speeds[i] > 0 ? -phase : -(half - phase)
        track.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, reduced, columns])

  const fadeY =
    'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 6%, rgba(0,0,0,0.8) 13%, #000 22%, #000 78%, rgba(0,0,0,0.8) 87%, rgba(0,0,0,0.35) 94%, transparent 100%)'
  const fadeX =
    'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 3%, #000 10%, #000 90%, rgba(0,0,0,0.45) 97%, transparent 100%)'

  return (
    <div
      data-annual-wall="true"
      className={cn(
        'absolute inset-0 z-30 transition-opacity duration-700',
        active ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
      )}
      aria-hidden={!active}
      aria-label={text.wallAriaLabel}
    >
      {/* 无底色、无边框、无阴影：图片直接浮在页面背景上，边缘全靠 alpha 透明渐隐 */}
      <div className="relative h-full w-full overflow-hidden">
        {/* 顶部角标 + 收起按钮 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 p-3 sm:p-4">
          <span className="shrink-0 rounded-full border border-white/15 bg-slate-950/65 px-3 py-1 font-mono text-[10px] tracking-[0.22em] text-sky-200/90 backdrop-blur-md sm:text-xs">
            {text.wallBadge}
          </span>
          <button
            type="button"
            onClick={onClose}
            tabIndex={active ? 0 : -1}
            aria-label={text.wallCloseButton}
            title={text.wallCloseButton}
            className="pointer-events-auto inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition hover:border-sky-300/50 hover:bg-slate-900 hover:text-white sm:px-3.5"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{text.wallCloseButton}</span>
          </button>
        </div>

        {loading ? (
          <div className="flex h-full items-center justify-center gap-3 text-sm text-white/60">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-sky-300" aria-hidden="true" />
            {text.sphereLoading}
          </div>
        ) : columns.length === 0 || columns.every((c) => c.length === 0) ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-base font-medium text-white/85">{text.wallEmptyTitle}</p>
            <p className="max-w-md text-xs leading-relaxed text-white/55">{text.wallEmptyDesc}</p>
          </div>
        ) : (
          <div
            className="h-full w-full"
            style={{ maskImage: fadeX, WebkitMaskImage: fadeX }}
          >
          <div
            className="grid h-full gap-3 px-3 pb-4 pt-14 sm:gap-4 sm:px-5 sm:pb-6 sm:pt-16"
            style={{
              gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
              maskImage: fadeY,
              WebkitMaskImage: fadeY,
            }}
          >
            {columns.map((col, colIdx) => (
              <div
                key={`col-${columnCount}-${colIdx}`}
                className="relative min-h-0 overflow-hidden"
                onMouseEnter={() => {
                  hoverRef.current[colIdx] = true
                }}
                onMouseLeave={() => {
                  hoverRef.current[colIdx] = false
                }}
              >
                <div
                  ref={(el) => {
                    trackRefs.current[colIdx] = el
                  }}
                  className="flex flex-col will-change-transform"
                >
                  {/* 两份相同序列：与 scrollHeight/2 取模配合实现无缝循环（间距挂在卡片下 margin 上，保证两份等高） */}
                  {[0, 1].map((copy) => (
                    <div key={copy} className="flex flex-col" aria-hidden={copy === 1}>
                      {col.map((entry) => {
                        const rawAspect = naturalAspects[entry.item.src] ?? entry.item.aspect ?? 1.3
                        const ratio = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, rawAspect))
                        return (
                          <Link
                            key={`${copy}-${entry.key}`}
                            to={`/asset/${entry.item.slug}`}
                            tabIndex={active ? 0 : -1}
                            title={entry.item.assetName}
                            className="group relative mb-3 block w-full overflow-hidden rounded-xl sm:mb-4"
                            style={{ aspectRatio: `${ratio.toFixed(4)}` }}
                          >
                            <img
                              src={entry.item.src}
                              alt={entry.item.assetName}
                              loading="eager"
                              decoding="async"
                              draggable={false}
                              onLoad={(e) => {
                                const img = e.currentTarget
                                if (!img.naturalWidth || !img.naturalHeight) return
                                const a = img.naturalWidth / img.naturalHeight
                                const prev = naturalRef.current.get(entry.item.src)
                                if (prev === undefined || Math.abs(prev - a) > 0.01) {
                                  naturalRef.current.set(entry.item.src, a)
                                  setNaturalAspects({ ...Object.fromEntries(naturalRef.current) })
                                }
                              }}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06]"
                            />
                            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 pb-1.5 pt-6 text-[11px] font-medium text-white/90 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
                              {entry.item.assetName}
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          </div>
        )}
      </div>
    </div>
  )
}
