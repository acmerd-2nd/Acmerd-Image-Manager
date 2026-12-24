import { useMemo, useRef } from 'react'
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
} from './hooks'

const TILE_COUNT = 12

function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function ClosingMatrix({ images, copy }: { images: { pool: string[] }; copy: EvolutionCopy }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)

  const urls = useMemo(() => {
    const src = images.pool
    if (src.length === 0) return []
    return Array.from({ length: TILE_COUNT }, (_, i) => src[i % src.length])
  }, [images.pool])

  const scatter = useMemo(() => {
    const rand = mulberry(7788)
    return Array.from({ length: TILE_COUNT }, () => ({
      dx: (rand() - 0.5) * 90,
      dy: (rand() - 0.5) * 80,
      rot: (rand() - 0.5) * 26,
    }))
  }, [])

  const converge = reduced ? 1 : smooth(clamp01(p / 0.62))
  const quoteIn = reduced ? 1 : smooth(clamp01((p - 0.42) / 0.26))
  const veil = lerp(0.3, 0.84, smooth(clamp01((p - 0.25) / 0.35)))

  const matrixGrid = (
    <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-3">
      {urls.map((u, i) => {
        const s = scatter[i]
        return (
          <div
            key={i}
            className="aspect-[4/3] overflow-hidden rounded-xl border border-white/15 bg-white/[0.04] shadow-[0_16px_40px_rgba(0,0,0,0.45)]"
            style={{
              transform: `translate3d(${lerp(s.dx, 0, converge).toFixed(1)}px, ${lerp(s.dy, 0, converge).toFixed(1)}px, 0) scale(${lerp(1.22, 1, converge).toFixed(3)}) rotate(${lerp(s.rot, 0, converge).toFixed(2)}deg)`,
              opacity: lerp(0.75, 1, converge),
            }}
          >
            <img src={u} alt="" loading="lazy" className="h-full w-full object-cover" />
          </div>
        )
      })}
    </div>
  )

  if (reduced) {
    return (
      <section className="mx-auto mt-20 max-w-6xl px-4 sm:px-6" aria-label={copy.finalSignature}>
        <div className="relative overflow-hidden rounded-3xl border border-white/10">
          {matrixGrid}
          <div className="absolute inset-0 flex items-center justify-center bg-[#03040a]/85 p-6 text-center">
            <ClosingText copy={copy} />
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className={cn('relative mt-16 w-full sm:mt-24')} aria-label={copy.finalSignature}>
      <div ref={trackRef} className="relative h-[195vh] w-full">
        <div
          className="sticky flex w-full items-center overflow-hidden"
          style={stickyStageStyle(headerH, bottomBarH)}
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="relative flex min-h-[360px] items-center justify-center overflow-hidden rounded-3xl sm:min-h-[480px]">
              <div className="w-full p-3 sm:p-5" style={{ transform: `scale(${lerp(1.08, 1, converge).toFixed(3)})` }}>
                {matrixGrid}
              </div>
              <div className="pointer-events-none absolute inset-0 bg-[#03040a]" style={{ opacity: veil }} aria-hidden="true" />
              <div
                className="absolute inset-0 flex items-center justify-center px-6 text-center"
                style={{
                  opacity: quoteIn,
                  transform: `translate3d(0, ${lerp(28, 0, quoteIn).toFixed(1)}px, 0)`,
                  visibility: quoteIn > 0.01 ? 'visible' : 'hidden',
                }}
              >
                <ClosingText copy={copy} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function ClosingText({ copy }: { copy: EvolutionCopy }) {
  return (
    <div className="max-w-3xl">
      <p className="text-lg font-semibold leading-[1.65] tracking-tight text-white drop-shadow-[0_2px_20px_rgba(0,0,0,0.8)] sm:text-2xl lg:text-[1.85rem]">
        {copy.finalQuote}
      </p>
      <p className="mt-6 font-mono text-[11px] font-medium tracking-[0.32em] text-sky-200/85 sm:text-sm">
        {copy.finalSignature}
      </p>
    </div>
  )
}
