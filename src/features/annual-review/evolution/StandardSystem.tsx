import { useMemo, useRef } from 'react'
import { ArrowRight, ArrowUpRight, Layers, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EvolutionCopy } from './config'
import {
  clamp01,
  lerp,
  smooth,
  stickyStageStyle,
  useBottomBarHeight,
  useHeaderHeight,
  usePrefersReducedMotion,
  useTrackProgress,
  windowStyle,
} from './hooks'

/** 确定性伪随机（保证每次渲染一致） */
function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface CardSpec {
  ax: number
  ay: number
  aw: number
  aspect: number
  rot: number
  bx: number
  by: number
  brot: number
  gx: number
  gy: number
}

const CARD_COUNT = 8
/** 过去层滤镜保持克制：真实旧图轻微降饱和即可，不破坏原图色相 */
const PAST_FILTER = 'saturate(0.76) brightness(0.92) contrast(0.96)'

function useCardSpecs(): CardSpec[] {
  return useMemo(() => {
    const rand = mulberry(202607)
    return Array.from({ length: CARD_COUNT }, (_, i) => {
      // 网格目标位置（4 列 × 2 行）
      const col = i % 4
      const row = Math.floor(i / 4)
      const gx = 15.5 + col * 23
      const gy = 28 + row * 44
      return {
        ax: 14 + rand() * 72,
        ay: 14 + rand() * 72,
        aw: 24 + rand() * 10,
        aspect: 0.85 + rand() * 0.9,
        rot: (rand() - 0.5) * 44,
        // 问题幕：向中心靠拢、相互重叠碰撞
        bx: 40 + (rand() - 0.5) * 26,
        by: 44 + (rand() - 0.5) * 26,
        brot: (rand() - 0.5) * 76,
        gx,
        gy,
      }
    })
  }, [])
}

export function StandardSystem({
  images,
  copy,
}: {
  images: { pool: string[]; before: string[]; after: string[] }
  copy: EvolutionCopy
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)
  const specs = useCardSpecs()

  // 过去层用「旧图」作品图片，现在层用非旧图新作品封面，滚动到 NOW 时真实新旧切换
  const cards = useMemo(() => {
    const beforeSrc = images.before.length > 0 ? images.before : images.pool
    const afterSrc = images.after.length > 0 ? images.after : images.pool
    if (beforeSrc.length === 0 && afterSrc.length === 0) return []
    const len = Math.max(beforeSrc.length, afterSrc.length, CARD_COUNT)
    return Array.from({ length: len }, (_, i) => ({
      beforeUrl: beforeSrc.length ? beforeSrc[i % beforeSrc.length] : '',
      afterUrl: afterSrc.length ? afterSrc[i % afterSrc.length] : '',
    }))
  }, [images.before, images.after, images.pool])

  // A → B（0.22~0.44），B → C（0.54~0.76）
  const tAB = reduced ? 1 : smooth(clamp01((p - 0.2) / 0.22))
  const tBC = reduced ? 1 : smooth(clamp01((p - 0.54) / 0.22))

  const visualField = (heightClass: string) => (
    <div
      className={cn('relative w-full overflow-hidden rounded-3xl border border-white/10 bg-[#050711]/90', heightClass)}
      aria-hidden="true"
    >
      {/* 舞台氛围：从压抑灰紫逐步转向明亮青蓝 */}
      <div
        className="pointer-events-none absolute inset-0 transition-none"
        style={{
          background: `radial-gradient(70% 60% at 50% 50%, rgba(56,189,248,${(0.04 + 0.2 * tBC).toFixed(3)}) 0%, rgba(79,70,229,${(0.12 * (1 - tBC) + 0.06).toFixed(3)}) 45%, transparent 80%)`,
        }}
      />
      {cards.slice(0, CARD_COUNT).map((pair, i) => {
        const s = specs[i]
        // A → B 插值，再 B → C 插值
        const x1 = lerp(s.ax, s.bx, tAB)
        const y1 = lerp(s.ay, s.by, tAB)
        const w1 = lerp(s.aw, 28, tAB)
        const r1 = lerp(s.rot, s.brot, tAB)
        const a1 = lerp(s.aspect, 1.12, tAB)

        const x = lerp(x1, s.gx, tBC)
        const y = lerp(y1, s.gy, tBC)
        const w = lerp(w1, 20.5, tBC)
        const r = lerp(r1, 0, tBC)
        const aspect = lerp(a1, 4 / 3, tBC)

        return (
          <div
            key={i}
            className="absolute overflow-hidden rounded-xl shadow-[0_14px_34px_rgba(0,0,0,0.5)]"
            style={{
              left: `${x.toFixed(2)}%`,
              top: `${y.toFixed(2)}%`,
              width: `${w.toFixed(2)}%`,
              aspectRatio: aspect.toFixed(3),
              transform: `translate(-50%, -50%) rotate(${r.toFixed(2)}deg)`,
              zIndex: tBC > 0.5 ? 10 : i,
              boxShadow: tBC > 0.5 ? '0 8px 26px rgba(14,165,233,0.16)' : '0 16px 38px rgba(0,0,0,0.58)',
              outline: tBC > 0.5 ? `1px solid rgba(125,211,252,${(0.35 * tBC).toFixed(2)})` : '1px solid rgba(255,255,255,0.08)',
            }}
          >
            <img src={pair.beforeUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" style={{ filter: PAST_FILTER, opacity: 1 - tBC }} />
            <img
              src={pair.afterUrl}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover"
              style={{ opacity: tBC, filter: 'saturate(1.05) contrast(1.03)' }}
            />
          </div>
        )
      })}
      {/* 混乱期轻微暗角 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: 'radial-gradient(80% 80% at 50% 50%, transparent 50%, rgba(3,4,10,0.75) 100%)', opacity: 1 - tBC * 0.7 }}
      />
    </div>
  )

  const stageWindows = [
    { start: 0.0, end: 0.365, isLast: false },
    { start: 0.315, end: 0.695, isLast: false },
    { start: 0.645, end: 1.0, isLast: true },
  ]

  if (reduced) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <p className="font-mono text-xs tracking-[0.2em] text-sky-200/80">{copy.p2Code}</p>
        <div className="mt-8 space-y-14">
          {copy.stages.map((st, si) => (
            <article key={si} className="grid items-center gap-6 lg:grid-cols-2">
              <div>
                <p className="text-xs font-semibold tracking-[0.2em] text-sky-200/70">{st.eyebrow}</p>
                <h4 className="mt-3 text-2xl font-semibold text-white">{st.title}</h4>
                <StageParagraphs paragraphs={st.paragraphs} highlight={st.highlight} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {cards.slice(0, 4).map((pair, i) => (
                  <img
                    key={i}
                    src={si === 2 ? pair.afterUrl : pair.beforeUrl}
                    alt=""
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                    style={si === 2 ? undefined : { filter: si === 0 ? 'saturate(0.4)' : 'saturate(0.8)' }}
                  />
                ))}
              </div>
            </article>
          ))}
        </div>
        <BeforeAfterSummary before={images.before} after={images.after} copy={copy} />
      </div>
    )
  }

  return (
    <div className="relative">
      <div ref={trackRef} className="relative h-[330vh] w-full">
        <div
          className="sticky flex w-full items-center overflow-hidden"
          style={stickyStageStyle(headerH, bottomBarH)}
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="flex items-center justify-between">
              <p className="font-mono text-xs tracking-[0.2em] text-sky-200/80 sm:text-sm">{copy.p2Code}</p>
              <div className="flex items-center gap-1.5" aria-hidden="true">
                {copy.stages.map((_, i) => {
                  const active = (i === 0 && p < 0.33) || (i === 1 && p >= 0.33 && p < 0.66) || (i === 2 && p >= 0.66)
                  return (
                    <span
                      key={i}
                      className={cn(
                        'h-1 rounded-full transition-all duration-300',
                        active ? 'w-7 bg-sky-300' : 'w-2.5 bg-white/20',
                      )}
                    />
                  )
                })}
              </div>
            </div>

            {/* 移动端：上方视觉场（紧凑）、下方文字；桌面：左文右场 */}
            <div className="mt-4 flex flex-col-reverse gap-4 sm:mt-6 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10">
              <div className="relative h-[350px] w-full sm:h-[380px] lg:col-span-5 lg:h-[430px]">
                {copy.stages.map((st, si) => {
                  const w = stageWindows[si]
                  const stStyle = windowStyle(p, w.start, w.end, 0.13, 0.13, w.isLast)
                  return (
                    <div
                      key={si}
                      aria-hidden={stStyle.opacity < 0.5}
                      style={{ ...stStyle, visibility: stStyle.visibility }}
                      className="absolute inset-0 flex flex-col justify-center"
                    >
                      <p className="text-[11px] font-semibold tracking-[0.22em] text-sky-200/75">{st.eyebrow}</p>
                      <h4 className="mt-2.5 text-xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
                        {st.title}
                      </h4>
                      <StageParagraphs paragraphs={st.paragraphs} highlight={st.highlight} />
                    </div>
                  )
                })}
              </div>
              <div className="lg:col-span-7">{visualField('h-[126px] sm:h-[240px] lg:aspect-[16/11] lg:h-auto')}</div>
            </div>
          </div>
        </div>
      </div>

      <BeforeAfterSummary before={images.before} after={images.after} copy={copy} />
    </div>
  )
}

function StageParagraphs({ paragraphs, highlight }: { paragraphs: string[]; highlight?: string }) {
  return (
    <div className="mt-2.5 space-y-1 sm:mt-4 sm:space-y-2.5">
      {paragraphs.map((text, i) => (
        <p key={i} className="text-xs leading-[1.6] text-white/70 sm:text-sm sm:leading-[1.75]">
          {text}
        </p>
      ))}
      {highlight && (
        <p className="pt-0.5 text-xs font-semibold leading-[1.6] text-sky-200 sm:pt-1 sm:text-base">{highlight}</p>
      )}
    </div>
  )
}

function BeforeAfterSummary({
  before,
  after,
  copy,
}: {
  before: string[]
  after: string[]
  copy: EvolutionCopy
}) {
  const beforeThumbs = before.slice(0, 3)
  const afterThumbs = after.slice(0, 3)
  return (
    <div className="mx-auto mt-14 max-w-6xl px-4 sm:mt-20 sm:px-6">
      <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-b from-white/[0.05] to-white/[0.015] p-6 sm:p-10">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-sky-400/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Layers className="h-5 w-5 text-sky-300" aria-hidden="true" />
            <h4 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">{copy.systemTitle}</h4>
          </div>
          <ArrowUpRight className="h-6 w-6 text-sky-200/70" aria-hidden="true" />
        </div>

        <div className="relative mt-7 grid items-stretch gap-4 md:grid-cols-[1fr_auto_1fr] md:gap-6">
          {/* BEFORE：真实旧图预览 */}
          <div className="rounded-2xl border border-white/10 bg-black/30 p-5 sm:p-6">
            <span className="font-mono text-xs tracking-[0.24em] text-white/45">BEFORE</span>
            <p className="mt-2 text-xl font-semibold text-white/80 sm:text-2xl">{copy.beforeHead}</p>
            {beforeThumbs.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {beforeThumbs.map((u, i) => (
                  <img
                    key={i}
                    src={u}
                    alt=""
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-lg object-cover ring-1 ring-white/10"
                    style={{ filter: 'saturate(0.88)' }}
                  />
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {copy.beforeTags.map((t) => (
                <span key={t} className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-white/55">
                  {t}
                </span>
              ))}
            </div>
          </div>

          {/* 中间箭头 */}
          <div className="flex items-center justify-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-sky-300/30 bg-sky-400/10 text-sky-200 shadow-[0_0_30px_rgba(56,189,248,0.25)]">
              <ArrowRight className="h-5 w-5 rotate-90 md:rotate-0" aria-hidden="true" />
            </div>
          </div>

          {/* AFTER：现在的正式作品 */}
          <div className="rounded-2xl border border-sky-300/25 bg-sky-400/[0.07] p-5 sm:p-6">
            <span className="font-mono text-xs tracking-[0.24em] text-sky-200/80">AFTER</span>
            <p className="mt-2 text-xl font-semibold text-white sm:text-2xl">{copy.afterHead}</p>
            {afterThumbs.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                {afterThumbs.map((u, i) => (
                  <img
                    key={i}
                    src={u}
                    alt=""
                    loading="lazy"
                    className="aspect-[4/3] w-full rounded-lg object-cover ring-1 ring-sky-300/20"
                    style={{ filter: 'saturate(1.05)' }}
                  />
                ))}
              </div>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {copy.afterTags.map((t) => (
                <span key={t} className="rounded-full border border-sky-300/25 bg-sky-400/10 px-2.5 py-1 text-xs text-sky-100/90">
                  {t}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="relative mt-8 flex items-start gap-3 border-t border-white/10 pt-6 sm:items-center">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-sky-300 sm:mt-0" aria-hidden="true" />
          <p className="text-base font-medium leading-relaxed text-white/90 sm:text-xl">{copy.systemClosing}</p>
        </div>
      </div>
    </div>
  )
}
