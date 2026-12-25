import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pause, Play, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useLocale } from '@/i18n'
import type { AnnualReviewText } from './config'
import type { WallImageItem } from './api'

/**
 * 年度作品墙：长按球体 3 秒炸开后出现的扁平无限轮播墙。
 * - 轮播是背景氛围，作品才是主角：慢速轮播（12–16 px/s）、悬停暂停、触屏按住暂停、
 *   提供手动暂停/播放开关；切后台自动暂停；尊重系统减少动态效果偏好。
 * - 图片点击优先：不劫持滚轮/触摸拖拽；手指按住先停轮播再点图，手指滑移超过 8px 不触发详情跳转。
 * - 支持离开到作品详情后返回时恢复每列滚动偏移（sessionStorage 持久化 offsetRef）。
 * - 无黑边自然渐隐：无深色底盒/边框/卡片阴影，嵌套双层 alpha mask 实现四向透明渐隐。
 */

const MIN_ASPECT = 0.62
const MAX_ASPECT = 1.75

export const WALL_RESUME_STORAGE_KEY = 'annual.wallResume.v1'
/** 浏览器后退（POP）自动恢复作品墙的时间窗口：30 分钟 */
export const WALL_RESUME_MAX_AGE_MS = 30 * 60 * 1000

export interface WallResumeSnapshot {
  offsets: number[]
  savedAt: number
}

export function saveWallResume(offsets: number[]) {
  try {
    const snapshot: WallResumeSnapshot = { offsets: [...offsets], savedAt: Date.now() }
    window.sessionStorage.setItem(WALL_RESUME_STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // 隐私模式或存储已满时静默跳过
  }
}

export function loadWallResume(): WallResumeSnapshot | null {
  try {
    const raw = window.sessionStorage.getItem(WALL_RESUME_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<WallResumeSnapshot> | null
    if (!parsed || !Array.isArray(parsed.offsets)) return null
    const offsets = parsed.offsets.filter((v) => typeof v === 'number' && Number.isFinite(v))
    return { offsets, savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : 0 }
  } catch {
    return null
  }
}

export function clearWallResume() {
  try {
    window.sessionStorage.removeItem(WALL_RESUME_STORAGE_KEY)
  } catch {
    // ignore
  }
}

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
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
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
  initialOffsets,
}: {
  /** 是否处于展开状态（控制淡入与滚动时钟） */
  active: boolean
  items: WallImageItem[]
  loading: boolean
  text: AnnualReviewText
  onClose: () => void
  /** 从作品详情返回时恢复每列初始位移 */
  initialOffsets?: number[]
}) {
  const { locale } = useLocale()
  const isEn = locale === 'en'
  const columnCount = useColumnCount()
  const reduced = usePrefersReducedMotion()
  const [manualPaused, setManualPaused] = useState(false)
  const [touchPaused, setTouchPaused] = useState(false)
  const [pageHidden, setPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  )

  // DB 中 images.width/height 可能为空 → 图片加载后用 naturalWidth/Height 实测真实宽高比
  const [naturalAspects, setNaturalAspects] = useState<Record<string, number>>({})
  const naturalRef = useRef<Map<string, number>>(new Map())
  const trackRefs = useRef<Array<HTMLDivElement | null>>([])
  const hoverRef = useRef<boolean[]>([])
  const offsetRef = useRef<number[]>(initialOffsets ? [...initialOffsets] : [])
  const pointerStartRef = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const touchActiveRef = useRef(false)

  const pausedRef = useRef(false)
  pausedRef.current = manualPaused || touchPaused || reduced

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

  const speeds = useMemo(
    // 慢速氛围漂移（12/14/16 px/s）：轮播退到背景，作品是主角
    () => columns.map((_, i) => (i % 2 === 0 ? 1 : -1) * (12 + (i % 3) * 2)),
    [columns],
  )

  const applyColumnTransforms = useCallback(() => {
    columns.forEach((col, i) => {
      const track = trackRefs.current[i]
      if (!track || col.length === 0) return
      const half = track.scrollHeight / 2
      if (half <= 0) return
      const next = offsetRef.current[i] ?? 0
      const phase = ((next % half) + half) % half
      const y = speeds[i] > 0 ? -phase : -(half - phase)
      track.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
    })
  }, [columns, speeds])

  // 立即应用初始/暂停位移（包含 reduced-motion 与恢复场景，首帧即还原位置）
  useLayoutEffect(() => {
    applyColumnTransforms()
  }, [applyColumnTransforms, active, items])

  // 单列无缝滚动：两份相同内容拼接，位移对 halfHeight 取模，循环无跳变
  useEffect(() => {
    if (!active || reduced || columns.length === 0) return
    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (!pausedRef.current && !document.hidden) {
        columns.forEach((_, i) => {
          offsetRef.current[i] = (offsetRef.current[i] ?? 0) + speeds[i] * dt
        })
        applyColumnTransforms()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, reduced, columns, speeds, applyColumnTransforms])

  // 页面切后台显式暂停并恢复时钟，避免切回时跳帧
  useEffect(() => {
    const onVisibility = () => setPageHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  // 位置持久化：展开期间定期保存 + 离开页面时保存（支持浏览器后退恢复）
  useEffect(() => {
    if (!active) return
    const persist = () => saveWallResume(offsetRef.current)
    const timer = window.setInterval(persist, 1500)
    window.addEventListener('pagehide', persist)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pagehide', persist)
      persist()
    }
  }, [active])

  // 全局松开手指/指针 → 结束触屏暂停，并延迟清空位移判定供紧随的 click 判断
  useEffect(() => {
    let clearTimer: number | null = null
    const onEnd = () => {
      if (touchActiveRef.current) {
        touchActiveRef.current = false
        setTouchPaused(false)
      }
      if (clearTimer !== null) window.clearTimeout(clearTimer)
      clearTimer = window.setTimeout(() => {
        pointerStartRef.current = null
      }, 80)
    }
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    window.addEventListener('blur', onEnd)
    return () => {
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      window.removeEventListener('blur', onEnd)
      if (clearTimer !== null) window.clearTimeout(clearTimer)
    }
  }, [])

  const fadeY =
    'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.35) 6%, rgba(0,0,0,0.8) 13%, #000 22%, #000 78%, rgba(0,0,0,0.8) 87%, rgba(0,0,0,0.35) 94%, transparent 100%)'
  const fadeX =
    'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 3%, #000 10%, #000 90%, rgba(0,0,0,0.45) 97%, transparent 100%)'

  const isEffectivelyPaused = manualPaused || touchPaused || reduced || pageHidden

  return (
    <div
      data-annual-wall="true"
      data-wall-paused={isEffectivelyPaused ? 'true' : 'false'}
      className={cn(
        'absolute inset-0 z-30 transition-opacity duration-700 motion-reduce:transition-none',
        active ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0',
      )}
      aria-hidden={!active}
      aria-label={text.wallAriaLabel}
    >
      {/* 无底色、无边框、无阴影：图片直接浮在页面背景上，边缘全靠 alpha 透明渐隐 */}
      <div className="relative h-full w-full overflow-hidden">
        {/* 顶部角标 + 轮播暂停/播放 + 收起按钮 */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 p-3 sm:p-4">
          <span className="shrink-0 rounded-full border border-white/15 bg-slate-950/65 px-3 py-1 font-mono text-[10px] tracking-[0.22em] text-sky-200/90 backdrop-blur-md sm:text-xs">
            {text.wallBadge}
          </span>
          <div className="pointer-events-auto flex shrink-0 items-center gap-2">
            {!reduced && (
              <button
                type="button"
                onClick={() => setManualPaused((v) => !v)}
                tabIndex={active ? 0 : -1}
                aria-pressed={manualPaused}
                aria-label={manualPaused ? (isEn ? 'Resume carousel' : '继续轮播') : (isEn ? 'Pause carousel' : '暂停轮播')}
                title={manualPaused ? (isEn ? 'Resume carousel' : '继续轮播') : (isEn ? 'Pause carousel' : '暂停轮播')}
                className={cn(
                  'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border p-1.5 text-xs font-medium backdrop-blur-md transition sm:px-3',
                  manualPaused
                    ? 'border-sky-300/60 bg-sky-400/20 text-sky-100'
                    : 'border-white/20 bg-slate-950/70 text-white/85 hover:border-sky-300/50 hover:text-white',
                )}
              >
                {manualPaused ? <Play className="h-3.5 w-3.5" aria-hidden="true" /> : <Pause className="h-3.5 w-3.5" aria-hidden="true" />}
                <span className="hidden md:inline">{manualPaused ? (isEn ? 'Play' : '播放') : (isEn ? 'Pause' : '暂停')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              tabIndex={active ? 0 : -1}
              aria-label={text.wallCloseButton}
              title={text.wallCloseButton}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-slate-950/75 px-2.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition hover:border-sky-300/50 hover:bg-slate-900 hover:text-white sm:px-3.5"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{text.wallCloseButton}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex h-full items-center justify-center gap-3 text-sm text-white/60">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-sky-300 motion-reduce:animate-none" aria-hidden="true" />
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
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') hoverRef.current[colIdx] = true
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') hoverRef.current[colIdx] = false
                }}
                onPointerDown={(e) => {
                  pointerStartRef.current = { x: e.clientX, y: e.clientY, moved: false }
                  if (e.pointerType !== 'mouse') {
                    touchActiveRef.current = true
                    setTouchPaused(true)
                  }
                }}
                onPointerMove={(e) => {
                  const st = pointerStartRef.current
                  if (!st) return
                  if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) st.moved = true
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
                            state={{ fromAnnualWall: true }}
                            tabIndex={active ? 0 : -1}
                            title={entry.item.assetName}
                            onClick={(e) => {
                              // 手指/鼠标拖滑超过阈值 → 不触发作品跳转，优先保证浏览手势不误跳
                              if (pointerStartRef.current?.moved) {
                                e.preventDefault()
                                e.stopPropagation()
                                return
                              }
                              saveWallResume(offsetRef.current)
                            }}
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
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                            />
                            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 via-black/35 to-transparent px-2.5 pb-1.5 pt-6 text-[11px] font-medium text-white/90 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none">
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
