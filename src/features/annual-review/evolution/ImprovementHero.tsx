import { useCallback, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { VISUAL_INCREASE_PCT, type EvolutionCopy } from './config'
import {
  clamp01,
  lerp,
  smooth,
  stickyStageStyle,
  useBottomBarHeight,
  useHeaderHeight,
  usePrefersReducedMotion,
  useTrackProgress,
} from './hooks'
import { ScoreModal } from './ScoreModal'

/** 噪点纹理（SVG feTurbulence 内联 data URI），叠加在过去图片上营造粗糙质感 */
const NOISE_BG =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")"

function PairCard({
  url,
  tag,
  variant,
  sep,
  pairIndex,
}: {
  url: string
  tag: string
  variant: 'before' | 'after'
  /** 0=紧贴重叠 1=完全拉开 */
  sep: number
  pairIndex: number
}) {
  const isBefore = variant === 'before'
  return (
    <figure
      className={cn(
        'relative aspect-[4/3] w-full overflow-hidden rounded-2xl border transition-shadow',
        isBefore
          ? 'border-white/10 shadow-[0_18px_45px_rgba(0,0,0,0.45)]'
          : 'border-sky-300/25 shadow-[0_20px_60px_rgba(56,189,248,0.14)]',
      )}
      style={{
        transform: `rotate(${((isBefore ? -5 : 5) * (1 - sep) + (isBefore ? -1 : 1) * sep * 0.6 * (pairIndex % 2 === 0 ? 1 : -1)).toFixed(2)}deg)`,
      }}
    >
      {url && (
        <img
          src={url}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover"
          style={{
            filter: isBefore
              ? `saturate(${lerp(0.22, 0.42, sep).toFixed(2)}) contrast(${lerp(0.82, 0.92, sep).toFixed(2)}) brightness(0.82) sepia(0.16)`
              : `saturate(1.08) contrast(1.04)`,
          }}
        />
      )}
      {isBefore && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-overlay"
          style={{ backgroundImage: NOISE_BG, opacity: lerp(0.32, 0.48, sep) }}
          aria-hidden="true"
        />
      )}
      {!isBefore && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-transparent via-transparent to-white/[0.06]" aria-hidden="true" />
      )}
      <figcaption
        className={cn(
          'absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[10px] font-medium tracking-wide backdrop-blur-md sm:left-3 sm:top-3 sm:text-xs',
          isBefore ? 'bg-black/55 text-white/70' : 'bg-sky-950/65 text-sky-100 ring-1 ring-sky-300/30',
        )}
      >
        {tag}
      </figcaption>
    </figure>
  )
}

export function ImprovementHero({ images, copy }: { images: { before: string[]; after: string[] }; copy: EvolutionCopy }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)
  const [modalOpen, setModalOpen] = useState(false)
  const closeModal = useCallback(() => setModalOpen(false), [])
  const openModal = useCallback(() => setModalOpen(true), [])

  const sep = reduced ? 1 : smooth(clamp01((p - 0.06) / 0.42))
  const numAlpha = reduced ? 1 : smooth(clamp01((p - 0.16) / 0.2))
  const countVal = reduced ? VISUAL_INCREASE_PCT : VISUAL_INCREASE_PCT * smooth(clamp01((p - 0.18) / 0.38))

  const pairCount = Math.max(1, Math.min(3, images.after.length))
  // 选第 1 组展示在主舞台（手机端仅 1 组，桌面主组清晰可读；下方另外两组静态缩略佐证）
  const mainBefore = images.before[0] ?? ''
  const mainAfter = images.after[0] ?? ''

  const numberBlock = (
    <button
      type="button"
      onClick={openModal}
      aria-label={`+${VISUAL_INCREASE_PCT.toFixed(1)}% — ${copy.indexCta}`}
      className="group relative flex flex-col items-center rounded-3xl px-5 py-3 text-center transition focus:outline-none focus:ring-2 focus:ring-sky-300/60"
    >
      <span className="text-[9px] font-semibold tracking-[0.28em] text-white/40 sm:text-[11px]">{copy.indexSourceLine}</span>
      <span className="mt-1 flex items-baseline font-bold tracking-tighter">
        <span className="bg-gradient-to-br from-white via-sky-100 to-indigo-300 bg-clip-text text-6xl text-transparent drop-shadow-[0_0_45px_rgba(125,211,252,0.32)] sm:text-8xl lg:text-[7.5rem]">
          +{countVal.toFixed(1)}
        </span>
        <span className="ml-1 bg-gradient-to-b from-sky-100 to-indigo-300 bg-clip-text text-4xl text-transparent sm:text-6xl">%</span>
      </span>
      <span className="mt-1 text-sm font-medium text-white/85 sm:text-lg">{copy.indexCaption}</span>
      <span className="mt-1 text-xs text-white/50 sm:text-sm">{copy.indexSub}</span>
      <span className="mt-3 inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs text-sky-100/85 backdrop-blur transition group-hover:border-sky-300/40 group-hover:bg-sky-400/15">
        {copy.indexCta}
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
      </span>
    </button>
  )

  if (reduced) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <PartOneHeader copy={copy} />
        <div className="mt-6 grid items-center gap-6 lg:grid-cols-2">
          <PairCard url={mainBefore} tag={copy.beforeTag} variant="before" sep={1} pairIndex={0} />
          <PairCard url={mainAfter} tag={copy.afterTag} variant="after" sep={1} pairIndex={0} />
        </div>
        <div className="mt-8 flex justify-center">{numberBlock}</div>
        <ScoreModal open={modalOpen} onClose={closeModal} copy={copy} />
      </div>
    )
  }

  return (
    <div className="relative">
      <div ref={trackRef} className="relative h-[230vh] w-full">
        <div
          className="sticky flex w-full flex-col justify-center overflow-hidden"
          style={stickyStageStyle(headerH, bottomBarH)}
        >
          {/* 环境光晕 */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background: `radial-gradient(55% 45% at 28% 42%, rgba(56,189,248,${(0.06 + 0.08 * numAlpha).toFixed(3)}) 0%, transparent 70%), radial-gradient(45% 40% at 72% 60%, rgba(99,102,241,${(0.05 + 0.08 * numAlpha).toFixed(3)}) 0%, transparent 70%)`,
            }}
          />

          <div className="relative mx-auto w-full max-w-6xl px-4 sm:px-6">
            <PartOneHeader copy={copy} />

            {/* 滚动对比舞台：两张图随滚动拉开。手机端数字卡片排在图片下方不遮挡，sm+ 悬浮居中 */}
            <div className="relative mt-4 sm:mt-8 sm:h-[410px] lg:h-[430px]">
              <div className="relative h-[130px] w-full sm:h-[320px] lg:h-[340px]">
                {/* Before */}
                <div
                  className="absolute top-1/2 w-[46%] max-w-[440px] sm:w-[44%]"
                  style={{
                    left: `${lerp(42, 25, sep).toFixed(2)}%`,
                    transform: `translate(-50%, -50%) scale(${lerp(0.9, 1, sep).toFixed(3)})`,
                  }}
                >
                  <PairCard url={mainBefore} tag={copy.beforeTag} variant="before" sep={sep} pairIndex={0} />
                </div>
                {/* After */}
                <div
                  className="absolute top-1/2 w-[46%] max-w-[440px] sm:w-[44%]"
                  style={{
                    left: `${lerp(58, 75, sep).toFixed(2)}%`,
                    transform: `translate(-50%, -50%) scale(${lerp(0.9, 1, sep).toFixed(3)})`,
                  }}
                >
                  <PairCard url={mainAfter} tag={copy.afterTag} variant="after" sep={sep} pairIndex={1} />
                </div>
              </div>

              {/* 大数字（滚动增长，可点击）：手机端在图片下方流式排列，桌面端悬浮于双图中央下方 */}
              <div className="mt-2 flex justify-center sm:pointer-events-none sm:absolute sm:inset-x-0 sm:top-[192px] sm:mt-0 lg:top-[206px]">
                <div
                  style={{
                    opacity: numAlpha,
                    transform: `translate3d(0, ${lerp(24, 0, numAlpha).toFixed(1)}px, 0) scale(${lerp(0.92, 1, numAlpha).toFixed(3)})`,
                  }}
                  className="pointer-events-auto rounded-[28px] bg-[#04050d]/85 px-2 py-0.5 backdrop-blur-xl sm:px-6 sm:py-1 sm:shadow-[0_0_60px_rgba(3,4,10,0.9)]"
                >
                  {numberBlock}
                </div>
              </div>
            </div>

            {/* 下方补充：其余两组对比缩略，随滚动轻轻显现 */}
            <div
              className="mt-8 hidden grid-cols-2 gap-5 md:grid lg:gap-8"
              style={{ opacity: clamp01((sep - 0.55) / 0.45) }}
            >
              {Array.from({ length: Math.max(0, pairCount - 1) }).map((_, idx) => {
                const i = idx + 1
                return (
                  <div key={i} className="grid grid-cols-2 items-center gap-3">
                    <PairCard url={images.before[i] ?? ''} tag={copy.beforeTag} variant="before" sep={1} pairIndex={i} />
                    <PairCard url={images.after[i] ?? ''} tag={copy.afterTag} variant="after" sep={1} pairIndex={i + 1} />
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
      <ScoreModal open={modalOpen} onClose={closeModal} copy={copy} />
    </div>
  )
}

function PartOneHeader({ copy }: { copy: EvolutionCopy }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="rounded-full border border-sky-300/20 bg-sky-400/[0.07] px-3 py-1 font-mono text-[11px] tracking-[0.2em] text-sky-200/90">
        {copy.p1Code}
      </span>
      <h3 className="text-lg font-semibold tracking-tight text-white sm:text-2xl">{copy.p1Title}</h3>
    </div>
  )
}
