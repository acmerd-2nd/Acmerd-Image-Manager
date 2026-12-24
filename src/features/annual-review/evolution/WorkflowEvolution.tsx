import { useRef } from 'react'
import { ArrowRight, Check, GitBranch, Sparkles, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { EFFICIENCY_METRICS, type EvolutionCopy } from './config'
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

/** 节点纵向位置（%）与过去流程横向偏移（%）——SVG 折线与节点位置严格一致 */
const NODE_Y = [10, 30, 50, 70, 90]
const PAST_DX = [0, 11, -10, 9, 0]
const PAST_LINE = PAST_DX.map((dx, i) => `${50 + dx},${NODE_Y[i]}`).join(' ')
const CURRENT_LINE = `50,${NODE_Y[0]} 50,${NODE_Y[4]}`

function WorkflowColumn({
  title,
  steps,
  variant,
  activeCount,
  dimmed,
}: {
  title: string
  steps: string[]
  variant: 'past' | 'current'
  activeCount: number
  dimmed?: number
}) {
  const isPast = variant === 'past'
  return (
    <div
      className={cn(
        'relative flex flex-col rounded-3xl border p-3.5 backdrop-blur-md sm:p-6',
        isPast ? 'border-white/10 bg-white/[0.03]' : 'border-sky-300/20 bg-sky-400/[0.04]',
      )}
    >
      <div className="mb-3 flex items-center justify-center gap-2 text-center">
        {isPast ? (
          <GitBranch className="hidden h-4 w-4 text-amber-200/60 sm:block" aria-hidden="true" />
        ) : (
          <Zap className="hidden h-4 w-4 text-sky-300 sm:block" aria-hidden="true" />
        )}
        <span
          className={cn(
            'font-mono text-[10px] font-semibold tracking-[0.18em] sm:text-xs',
            isPast ? 'text-white/55' : 'text-sky-200',
          )}
        >
          {title}
        </span>
      </div>

      <div className="relative h-[260px] sm:h-[340px]">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          <polyline
            points={isPast ? PAST_LINE : CURRENT_LINE}
            fill="none"
            stroke={isPast ? 'rgba(251,191,36,0.35)' : 'rgba(56,189,248,0.6)'}
            strokeWidth={isPast ? 2 : 2.4}
            strokeDasharray={isPast ? '4 4' : undefined}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ opacity: 0.3 + 0.7 * clamp01(activeCount / steps.length) }}
          />
        </svg>

        {steps.map((label, i) => {
          const active = i < activeCount
          const x = isPast ? 50 + PAST_DX[i] : 50
          return (
            <div
              key={i}
              className="absolute flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition-all duration-300 sm:gap-2 sm:px-4 sm:py-2 sm:text-sm"
              style={{
                left: `${x}%`,
                top: `${NODE_Y[i]}%`,
                borderColor: active
                  ? isPast
                    ? 'rgba(251,191,36,0.4)'
                    : 'rgba(125,211,252,0.45)'
                  : 'rgba(255,255,255,0.08)',
                backgroundColor: active
                  ? isPast
                    ? 'rgba(251,191,36,0.12)'
                    : 'rgba(56,189,248,0.14)'
                  : 'rgba(10,12,22,0.9)',
                color: active ? (isPast ? '#fef3c7' : '#e0f2fe') : 'rgba(255,255,255,0.35)',
                boxShadow: active
                  ? isPast
                    ? '0 0 22px rgba(251,191,36,0.12)'
                    : '0 0 26px rgba(56,189,248,0.2)'
                  : 'none',
              }}
            >
              <span
                className={cn(
                  'flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold sm:h-5 sm:w-5 sm:text-[10px]',
                  active
                    ? isPast
                      ? 'bg-amber-300/25 text-amber-100'
                      : 'bg-sky-400/30 text-sky-50'
                    : 'bg-white/10 text-white/40',
                )}
              >
                {active ? <Check className="h-2.5 w-2.5 sm:h-3 sm:w-3" /> : i + 1}
              </span>
              <span>{label}</span>
            </div>
          )
        })}
      </div>
      {dimmed !== undefined && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-3xl bg-[#04050c]"
          style={{ opacity: dimmed }}
        />
      )}
    </div>
  )
}

export function WorkflowEvolution({ locale, copy }: { locale: 'zh' | 'en'; copy: EvolutionCopy }) {
  const trackRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)

  const pastLit = reduced ? 5 : Math.min(5, Math.max(0, Math.floor((p - 0.04) / 0.095) + 1))
  const currentLit = reduced ? 5 : Math.min(5, Math.max(0, Math.floor((p - 0.08) / 0.085) + 1))
  const converge = reduced ? 1 : smooth(clamp01((p - 0.55) / 0.25))
  const metrics = EFFICIENCY_METRICS[locale] ?? []

  return (
    <section className="mx-auto mt-24 max-w-6xl sm:mt-32" aria-labelledby="evolution-workflow-heading">
      <div className="px-4 sm:px-6">
        <span className="inline-block rounded-full border border-indigo-300/25 bg-indigo-400/[0.08] px-3 py-1 font-mono text-[11px] tracking-[0.2em] text-indigo-200">
          {copy.p3Code}
        </span>
        <h3 id="evolution-workflow-heading" className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
          {copy.p3Title}
        </h3>

        <div className="mt-6 grid gap-6 rounded-3xl border border-white/10 bg-white/[0.025] p-5 sm:p-7 lg:grid-cols-2">
          <div className="space-y-3 text-sm leading-relaxed text-white/70 sm:text-base">
            <p>{copy.p3Paragraphs[0]}</p>
            <p className="text-white/55">{copy.p3Paragraphs[1]}</p>
            <p>{copy.p3Paragraphs[2]}</p>
          </div>
          <div className="flex flex-col justify-between gap-4 text-sm leading-relaxed text-white/70 sm:text-base">
            <div className="space-y-3">
              <p>{copy.p3Paragraphs[3]}</p>
              <p>{copy.p3Paragraphs[4]}</p>
            </div>
            <p className="border-l-2 border-sky-300/60 pl-3.5 font-medium text-sky-100">{copy.p3Highlight}</p>
          </div>
        </div>
      </div>

      {/* 滚动点亮两列流程节点：左侧曲折路径、右侧直线聚焦，中间箭头汇聚 */}
      <div ref={trackRef} className={cn('relative mt-10 w-full', reduced ? '' : 'h-[230vh]')}>
        <div
          className={cn('w-full overflow-hidden', reduced ? '' : 'sticky')}
          style={reduced ? undefined : stickyStageStyle(headerH, bottomBarH)}
        >
          <div className="mx-auto flex h-full max-w-5xl flex-col justify-center px-4 sm:px-6">
            <div className="grid grid-cols-[1fr_auto_1fr] items-stretch gap-2 sm:gap-6">
              <WorkflowColumn title={copy.pastWorkflow} steps={copy.pastSteps} variant="past" activeCount={pastLit} />
              <div className="flex flex-col items-center justify-center gap-3 px-0.5 sm:px-2">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-sky-300/30 bg-sky-400/10 text-sky-200 transition-all duration-500 sm:h-14 sm:w-14"
                  style={{
                    boxShadow: `0 0 ${lerp(8, 40, converge).toFixed(0)}px rgba(56,189,248,${lerp(0.15, 0.45, converge).toFixed(2)})`,
                    transform: `scale(${lerp(0.92, 1.08, converge).toFixed(3)})`,
                  }}
                >
                  <ArrowRight className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                </div>
                <div
                  className="hidden flex-col items-center text-center sm:flex"
                  style={{ opacity: 0.35 + 0.65 * converge }}
                >
                  <Sparkles className="mb-1.5 h-4 w-4 text-sky-300/80" aria-hidden="true" />
                  <span className="max-w-[110px] text-xs leading-snug text-sky-100/80">{copy.convergeLabel}</span>
                </div>
              </div>
              <WorkflowColumn title={copy.currentWorkflow} steps={copy.currentSteps} variant="current" activeCount={currentLit} />
            </div>

            {metrics.length > 0 && (
              <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                {metrics.map((m) => (
                  <div key={m.label} className="rounded-2xl border border-sky-300/20 bg-sky-400/[0.06] px-4 py-3 text-center">
                    <p className="text-2xl font-bold text-sky-100">{m.value}</p>
                    <p className="mt-1 text-xs text-white/65">{m.label}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 核心概念收束 */}
      <div className="px-4 sm:px-6">
        <div className="relative mt-10 overflow-hidden rounded-[28px] border border-sky-300/20 bg-gradient-to-br from-indigo-500/[0.14] via-sky-500/[0.07] to-transparent px-6 py-10 text-center sm:mt-14 sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-px w-2/3 bg-gradient-to-r from-transparent via-sky-200/60 to-transparent" aria-hidden="true" />
          <div className="pointer-events-none absolute left-1/2 top-0 h-32 w-96 -translate-x-1/2 rounded-full bg-sky-400/15 blur-3xl" aria-hidden="true" />
          <p className="relative mx-auto max-w-4xl text-xl font-semibold leading-snug tracking-tight text-white sm:text-3xl lg:text-[2.1rem]">
            {copy.coreConcept}
          </p>
        </div>
      </div>
    </section>
  )
}
