import { useMemo, useRef, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock3, Sparkles, Zap } from 'lucide-react'
import { useLocale } from '@/i18n'
import { cn } from '@/lib/utils'
import { getCaseStudyCopy, type CaseStudyCopy } from './config'
import { AutoDemo, ManualDemo, ReviewDemo } from './WorkflowDemo'
import {
  clamp01,
  stickyStageStyle,
  useBottomBarHeight,
  useHeaderHeight,
  usePrefersReducedMotion,
  useTrackProgress,
} from '../evolution/hooks'

const CASE_CSS = `
.case-study .cs-act-enter { animation: cs-act-in 0.48s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes cs-act-in {
  from { opacity: 0; transform: translate3d(0, 18px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
.case-study .cs-pipeline-dot { animation: cs-pipeline-travel 5.5s linear infinite; }
@keyframes cs-pipeline-travel {
  0% { left: 0%; opacity: 0; }
  8% { opacity: 1; }
  92% { opacity: 1; }
  100% { left: 100%; opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .case-study .cs-act-enter, .case-study .cs-pipeline-dot { animation: none !important; }
}
`

/** 三幕进度边界（每幕等宽，进入第一幕立即可读，不在入口处淡出） */
function resolveActiveAct(p: number): number {
  if (p < 1 / 3) return 0
  if (p < 2 / 3) return 1
  return 2
}

function DemoForAct({ index, copy, active }: { index: number; copy: CaseStudyCopy; active: boolean }) {
  if (index === 0) return <ManualDemo copy={copy} active={active} />
  if (index === 1) return <AutoDemo copy={copy} active={active} />
  return <ReviewDemo copy={copy} active={active} />
}

export function CaseStudySection() {
  const { locale } = useLocale()
  const copy = useMemo(() => getCaseStudyCopy(locale), [locale])
  const reduced = usePrefersReducedMotion()

  const trackRef = useRef<HTMLDivElement>(null)
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)
  const [manualTab, setManualTab] = useState<number | null>(null)

  const activeAct = manualTab !== null ? manualTab : resolveActiveAct(p)

  const jumpToAct = (idx: number) => {
    const track = trackRef.current
    if (!track || reduced || window.innerWidth < 1024) {
      setManualTab(idx)
      return
    }
    setManualTab(null)
    const headerEl = document.querySelector('header')
    const hh = headerEl ? headerEl.getBoundingClientRect().height : headerH
    const rect = track.getBoundingClientRect()
    const trackTopAbs = rect.top + window.scrollY
    const stageH = Math.min(rect.height, window.innerHeight - hh - bottomBarH)
    const distance = Math.max(1, rect.height - stageH)
    const target = clamp01((idx + 0.04) / 3)
    window.scrollTo({ top: trackTopAbs - hh + target * distance, behavior: 'smooth' })
  }

  return (
    <section aria-label={copy.code} className="case-study relative mx-auto mt-20 w-full max-w-6xl px-4 sm:mt-28 sm:px-6">
      <style>{CASE_CSS}</style>

      {/* ---------- 案例头部 ---------- */}
      <div className="relative overflow-hidden rounded-[28px] border border-sky-300/15 bg-gradient-to-br from-sky-500/[0.08] via-indigo-500/[0.05] to-transparent px-6 py-9 sm:px-10 sm:py-12">
        <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-indigo-400/15 blur-3xl" aria-hidden="true" />
        <p className="relative font-mono text-xs font-semibold tracking-[0.26em] text-sky-200/90 sm:text-sm">{copy.code}</p>
        <h3 className="relative mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl">{copy.title}</h3>
        <p className="relative mt-3 text-base text-white/70 sm:text-xl">{copy.subtitle}</p>
      </div>

      {/* ---------- MULTI-LANGUAGE WORKFLOW BEFORE / AFTER ---------- */}
      <div className="mt-10 sm:mt-14">
        <div className="mb-4 flex items-center justify-between px-1">
          <span className="font-mono text-xs font-semibold tracking-[0.24em] text-white/55">{copy.compareCode}</span>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[10px] tracking-widest text-white/50">
            {copy.compareBadge}
          </span>
        </div>

        <div className="grid items-stretch gap-3 sm:gap-5 lg:grid-cols-[1fr_auto_1fr]">
          {/* BEFORE */}
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-white/[0.03] p-5 backdrop-blur-sm sm:p-7">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold tracking-[0.22em] text-amber-200/70">{copy.beforeLabel}</span>
              <Clock3 className="h-4 w-4 text-amber-200/50" aria-hidden="true" />
            </div>
            <h4 className="mt-4 text-xl font-semibold text-white sm:text-2xl">{copy.beforeTitle}</h4>
            <p className="mt-2 font-mono text-sm text-amber-100/85 sm:text-base">{copy.beforeTarget}</p>
            <p className="mt-3 text-sm leading-relaxed text-white/60 sm:text-base">{copy.beforeDesc}</p>
            <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-amber-300/20 bg-amber-400/[0.08] px-3 py-1 text-xs font-medium text-amber-100/90">
              {copy.beforeTag}
            </span>
          </div>

          {/* 中央箭头 */}
          <div className="flex items-center justify-center lg:px-1" aria-hidden="true">
            <div className="flex h-11 w-11 items-center justify-center rounded-full border border-sky-300/25 bg-sky-400/10 text-sky-200 shadow-[0_0_30px_rgba(56,189,248,0.2)]">
              <ArrowRight className="h-5 w-5 rotate-90 lg:rotate-0" />
            </div>
          </div>

          {/* AFTER */}
          <div className="relative overflow-hidden rounded-3xl border border-emerald-300/25 bg-emerald-400/[0.05] p-5 backdrop-blur-sm sm:p-7">
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-400/15 blur-3xl" aria-hidden="true" />
            <div className="relative flex items-center justify-between">
              <span className="font-mono text-xs font-bold tracking-[0.22em] text-emerald-300">{copy.afterLabel}</span>
              <Zap className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            </div>
            <h4 className="relative mt-4 text-xl font-semibold text-white sm:text-2xl">{copy.afterTitle}</h4>
            <p className="relative mt-2 font-mono text-sm text-emerald-100/90 sm:text-base">{copy.afterTarget}</p>
            <p className="relative mt-3 text-sm leading-relaxed text-white/70 sm:text-base">{copy.afterDesc}</p>
            <span className="relative mt-5 inline-flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-400/15 px-3 py-1 text-xs font-medium text-emerald-100">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {copy.afterTag}
            </span>
          </div>
        </div>
      </div>

      {/* ---------- 三幕叙事 + 交互演示 ---------- */}
      {/* 移动端 / 减少动效：顺序卡片，全部文案与动画完整展示 */}
      <div className={cn('mt-12 space-y-10', reduced ? 'block' : 'block lg:hidden')}>
        {copy.acts.map((act, i) => (
          <article key={act.eyebrow} className="rounded-3xl border border-white/10 bg-white/[0.02] p-5 sm:p-7">
            <p className="font-mono text-xs font-semibold tracking-[0.2em] text-sky-200/80">{act.eyebrow}</p>
            <h4 className="mt-3 text-2xl font-semibold tracking-tight text-white">{act.title}</h4>
            <div className="mt-4 space-y-3 text-sm leading-[1.85] text-white/70 sm:text-[15px]">
              {act.paragraphs.map((para, pi) => (
                <p key={pi}>{para}</p>
              ))}
            </div>
            <div className="mt-6">
              <DemoForAct index={i} copy={copy} active />
            </div>
          </article>
        ))}
      </div>

      {/* 桌面端：粘性舞台滚动三幕 */}
      {!reduced && (
        <div className="hidden lg:block">
          <div ref={trackRef} className="relative h-[340vh] w-full">
            <div className="sticky flex w-full flex-col justify-center overflow-hidden" style={stickyStageStyle(headerH, bottomBarH)}>
              <div className="mx-auto w-full max-w-6xl px-6">
                {/* 幕导航标签 */}
                <div className="mb-6 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    {copy.acts.map((act, i) => (
                      <button
                        key={act.eyebrow}
                        type="button"
                        onClick={() => jumpToAct(i)}
                        className={cn(
                          'rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all',
                          activeAct === i
                            ? 'border-sky-300/50 bg-sky-400/15 text-white shadow-[0_0_24px_rgba(56,189,248,0.2)]'
                            : 'border-white/10 bg-white/[0.03] text-white/50 hover:text-white/80',
                        )}
                      >
                        <span className="mr-1.5 font-mono text-sky-300/80">0{i + 1}</span>
                        {act.tab}
                      </button>
                    ))}
                  </div>
                  <span className="font-mono text-xs text-white/35">0{activeAct + 1} <span className="text-white/20">/ 03</span></span>
                </div>

                {/* 当前幕：左文案 + 右动画 */}
                <div key={activeAct} className="cs-act-enter grid grid-cols-12 items-center gap-10">
                  <div className="col-span-5">
                    <p className="font-mono text-xs font-semibold tracking-[0.22em] text-sky-200/85">{copy.acts[activeAct].eyebrow}</p>
                    <h4 className="mt-3 text-3xl font-semibold leading-snug tracking-tight text-white xl:text-4xl">
                      {copy.acts[activeAct].title}
                    </h4>
                    <div className="mt-5 space-y-3 text-[13.5px] leading-[1.8] text-white/70 xl:text-sm">
                      {copy.acts[activeAct].paragraphs.map((para, pi) => (
                        <p key={pi}>{para}</p>
                      ))}
                    </div>
                  </div>
                  <div className="col-span-7">
                    <DemoForAct index={activeAct} copy={copy} active />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- AUTOMATION PIPELINE ---------- */}
      <div className="mt-16 sm:mt-24">
        <div className="mb-6 flex items-center gap-3 px-1">
          <Sparkles className="h-4 w-4 text-sky-300/80" aria-hidden="true" />
          <h4 className="font-mono text-xs font-semibold tracking-[0.26em] text-sky-200/90 sm:text-sm">{copy.pipelineCode}</h4>
        </div>

        <div className="relative">
          {/* 桌面连接线 + 流动光点 */}
          <div className="pointer-events-none absolute left-[8%] right-[8%] top-8 hidden h-px bg-gradient-to-r from-sky-400/30 via-sky-300/40 to-emerald-400/40 lg:block" aria-hidden="true">
            <span className="cs-pipeline-dot absolute -top-1 h-2 w-2 rounded-full bg-sky-200 shadow-[0_0_14px_rgba(125,211,252,1)]" />
          </div>

          <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
            {copy.pipelineSteps.map((step, i) => {
              const isHumanStep = i === 3
              return (
                <li
                  key={step.title}
                  className={cn(
                    'relative rounded-2xl border p-5 backdrop-blur-sm transition-colors sm:p-6',
                    isHumanStep
                      ? 'border-emerald-300/30 bg-emerald-400/[0.06]'
                      : 'border-white/10 bg-white/[0.03]',
                  )}
                >
                  <div
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-bold',
                      isHumanStep ? 'bg-emerald-400 text-emerald-950' : 'bg-sky-400/20 text-sky-100 ring-1 ring-sky-300/40',
                    )}
                  >
                    {i + 1}
                  </div>
                  <h5 className="mt-4 text-base font-semibold text-white sm:text-lg">{step.title}</h5>
                  <p className="mt-2 text-xs leading-relaxed text-white/55 sm:text-sm">{step.desc}</p>
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {/* ---------- 结尾收束大字 ---------- */}
      <div className="relative mt-24 overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-b from-indigo-500/[0.08] via-sky-500/[0.04] to-transparent px-6 py-16 text-center sm:mt-32 sm:px-10 sm:py-24">
        <div className="pointer-events-none absolute left-1/2 top-0 h-64 w-[520px] -translate-x-1/2 rounded-full bg-sky-400/10 blur-3xl" aria-hidden="true" />
        <p className="relative font-mono text-xs font-semibold tracking-[0.32em] text-sky-200/80 sm:text-sm">{copy.closingEyebrow}</p>
        <p className="relative mt-6 text-balance text-3xl font-semibold leading-[1.25] tracking-tight text-white sm:text-6xl">
          {copy.closingLine1}
          <br />
          <span className="bg-gradient-to-r from-sky-200 via-cyan-100 to-emerald-200 bg-clip-text text-transparent">{copy.closingLine2}</span>
        </p>
        <p className="relative mx-auto mt-7 max-w-2xl text-pretty text-sm leading-relaxed text-white/65 sm:text-lg">
          {copy.closingBody}
        </p>
      </div>
    </section>
  )
}
