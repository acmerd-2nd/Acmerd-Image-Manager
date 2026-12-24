import { useEffect, useRef, useState } from 'react'
import type { UiLocale } from '@/i18n'
import { cn } from '@/lib/utils'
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
} from './evolution/hooks'

interface NextChapterCopy {
  eyebrow: string
  theme: string
  openingLabel: string
  openingQuote: string
  answerLead: string
  answerStrong: string
  paragraphs: string[]
  highlightLine: string
  quoteLines: [string, string]
  quoteSub: string
  motto: string
  mottoEn: string
  navAria: string
}

const ZH: NextChapterCopy = {
  eyebrow: 'NEXT CHAPTER / 2027',
  theme: '2026 不是终点，而是下一轮探索的起点。',
  openingLabel: '开篇 · OPENING',
  openingQuote: 'GPT 大人来了，美工的天塌了？',
  answerLead: '天或许真的变了，',
  answerStrong: '但我想，故事才刚刚开始。',
  paragraphs: [
    '这一年的故事，暂时告一段落。',
    '但对于设计而言，似乎永远没有真正的完成。',
    '新的工具还在出现，新的工作方式还在形成，新的可能性也在不断被打开。',
    '下一年，我希望不只是把手头的工作完成得更好。',
  ],
  highlightLine: '2027，继续探索那些尚未发生的可能。',
  quoteLines: ['THE FUTURE IS NOT SOMETHING WE WAIT FOR.', "IT'S SOMETHING WE CREATE."],
  quoteSub: '未来不是等待到来的，而是亲手创造出来的。',
  motto: '保持好奇，持续进化。',
  mottoEn: 'STAY CURIOUS. KEEP EVOLVING.',
  navAria: '终章：下一章，继续探索',
}

const EN: NextChapterCopy = {
  eyebrow: 'NEXT CHAPTER / 2027',
  theme: '2026 is not the end — it is the starting point of the next exploration.',
  openingLabel: 'OPENING',
  openingQuote: 'GPT is here — has the ground collapsed beneath designers?',
  answerLead: 'The ground may truly have shifted —',
  answerStrong: 'but the story, I believe, has only just begun.',
  paragraphs: [
    'This year’s story pauses here — for now.',
    'Yet in design, there is never truly a final version.',
    'New tools keep appearing, new ways of working are taking shape, and new possibilities keep opening up.',
    'Next year, I don’t want only to do the work at hand better.',
  ],
  highlightLine: 'In 2027, keep exploring what has not yet happened.',
  quoteLines: ['THE FUTURE IS NOT SOMETHING WE WAIT FOR.', "IT'S SOMETHING WE CREATE."],
  quoteSub: 'STAY CURIOUS. KEEP EVOLVING.',
  motto: 'Stay curious. Keep evolving.',
  mottoEn: 'STAY CURIOUS. KEEP EVOLVING.',
  navAria: 'Final chapter: Next Chapter, Keep Exploring',
}

// 第二段补充句单独存放，中英文顺序与原稿一致（插在 paragraphs[3] 与 highlightLine 之间）
const ZH_MIDDLE_EXTRA =
  '还希望继续探索 AI 与设计的结合，完善自动化工作流程，建立更加系统的视觉规范，并尝试把更多想法真正变成现实。'
const EN_MIDDLE_EXTRA =
  'I want to keep exploring the union of AI and design, refine automated workflows, build a more systematic visual language, and turn more ideas into reality.'

function getCopy(locale: UiLocale): NextChapterCopy & { middleExtra: string } {
  return locale === 'en' ? { ...EN, middleExtra: EN_MIDDLE_EXTRA } : { ...ZH, middleExtra: ZH_MIDDLE_EXTRA }
}

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true,
  )
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return desktop
}

/** 深空星轨 + 地平线光弧 + 透视网格（纯 CSS/SVG 装饰，零图片请求） */
function CosmicBackdrop({ p, reduced }: { p: number; reduced: boolean }) {
  const progress = reduced ? 0.5 : p
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* 底部地平线主光弧 */}
      <div
        className="absolute inset-x-[-20%] bottom-[-24%] h-[62%] rounded-[50%]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 50%, rgba(56,189,248,0.24) 0%, rgba(99,102,241,0.14) 34%, rgba(168,85,247,0.06) 52%, transparent 72%)',
          opacity: lerp(0.55, 1, progress),
        }}
      />
      {/* 地平线亮线 */}
      <div
        className="absolute inset-x-[8%] bottom-[12%] h-px"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(125,211,252,0.05) 20%, rgba(125,211,252,0.45) 50%, rgba(167,139,250,0.05) 80%, transparent 100%)',
          boxShadow: '0 0 28px rgba(56,189,248,0.45)',
          opacity: lerp(0.4, 0.95, progress),
        }}
      />
      {/* 透视网格地面 */}
      <div
        className="absolute inset-x-[-30%] bottom-0 h-[32%] origin-bottom"
        style={{
          backgroundImage:
            'linear-gradient(rgba(125,211,252,0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(125,211,252,0.11) 1px, transparent 1px)',
          backgroundSize: '64px 44px',
          transform: 'perspective(520px) rotateX(66deg)',
          maskImage: 'linear-gradient(to bottom, transparent 0%, black 55%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 55%, transparent 100%)',
          opacity: 0.5,
        }}
      />
      {/* 远景星轨圆环（缓慢自转） */}
      <div className="absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2">
        <svg
          viewBox="0 0 600 600"
          className={cn('h-[560px] w-[560px] sm:h-[760px] sm:w-[760px]', !reduced && 'animate-[spin_120s_linear_infinite]')}
          style={{ opacity: lerp(0.12, 0.3, smooth(progress)) }}
        >
          <defs>
            <linearGradient id="nc-orbit-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.7" />
              <stop offset="50%" stopColor="#818cf8" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.65" />
            </linearGradient>
          </defs>
          <circle cx="300" cy="300" r="286" fill="none" stroke="url(#nc-orbit-stroke)" strokeWidth="1" />
          <circle
            cx="300"
            cy="300"
            r="250"
            fill="none"
            stroke="rgba(148,163,184,0.22)"
            strokeWidth="1"
            strokeDasharray="2 10"
          />
          <circle cx="300" cy="14" r="3.5" fill="#7dd3fc" />
          <circle cx="550" cy="300" r="2.5" fill="#c4b5fd" />
        </svg>
      </div>
      {/* 顶部细光束 */}
      <div
        className="absolute left-1/2 top-0 h-40 w-[70%] -translate-x-1/2"
        style={{
          background: 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.14) 0%, transparent 70%)',
        }}
      />
    </div>
  )
}

/** 小胶囊眉标 */
function EyebrowBadge({ label }: { label: string }) {
  return (
    <div className="inline-flex items-center gap-2.5 rounded-full border border-sky-300/25 bg-sky-400/[0.06] px-4 py-1.5 font-mono text-[11px] font-medium tracking-[0.32em] text-sky-200/90 backdrop-blur-md sm:text-xs">
      <span className="h-1.5 w-1.5 rounded-full bg-sky-300 shadow-[0_0_10px_2px_rgba(125,211,252,0.8)]" aria-hidden="true" />
      {label}
    </div>
  )
}

/** 幕 0：开篇回响 → 天变了，故事才刚刚开始 */
function EchoScene({ copy, p, staticMode }: { copy: NextChapterCopy; p: number; staticMode: boolean }) {
  const local = staticMode ? 1 : clamp01((p - 0.005) / 0.18)
  const answerIn = smooth(clamp01((local - 0.25) / 0.4))
  const quoteStyle = staticMode
    ? { opacity: 1, transform: 'none' }
    : {
        opacity: lerp(1, 0.38, answerIn),
        transform: `translate3d(0, ${lerp(0, -28, answerIn).toFixed(1)}px, 0) scale(${lerp(1, 0.76, answerIn).toFixed(3)})`,
      }
  const answerStyle = staticMode
    ? { opacity: 1, transform: 'none' }
    : {
        opacity: answerIn,
        transform: `translate3d(0, ${lerp(34, 0, answerIn).toFixed(1)}px, 0) scale(${lerp(0.94, 1, answerIn).toFixed(3)})`,
      }

  return (
    <div className="mx-auto flex max-w-4xl flex-col items-center text-center">
      <EyebrowBadge label={copy.eyebrow} />
      <p className="mt-5 text-base font-medium tracking-wide text-white/70 sm:text-xl">{copy.theme}</p>

      {/* 开篇原句（回声位） */}
      <div className="mt-10 origin-center transition-none sm:mt-14" style={quoteStyle}>
        <p className="font-mono text-[10px] tracking-[0.3em] text-white/35 sm:text-xs">{copy.openingLabel}</p>
        <p className="mt-3 text-xl font-medium text-white/80 sm:text-3xl">“{copy.openingQuote}”</p>
      </div>

      {/* 回应宣言 */}
      <div className="mt-8 sm:mt-12" style={answerStyle}>
        <h3 className="text-3xl font-semibold leading-[1.25] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
          {copy.answerLead}
        </h3>
        <p className="mt-2 max-w-[16em] text-balance bg-gradient-to-r from-sky-200 via-cyan-100 to-violet-200 bg-clip-text text-2xl font-semibold leading-[1.3] tracking-tight text-transparent drop-shadow-[0_0_36px_rgba(56,189,248,0.25)] sm:mt-3 sm:max-w-none sm:text-5xl lg:text-[3.4rem]">
          {copy.answerStrong}
        </p>
      </div>
    </div>
  )
}

/** 幕 1：六段宣言正文（非汇报卡片，疏朗段落 + 逐段浮现） */
function ManifestoScene({ copy, p, staticMode }: { copy: ReturnType<typeof getCopy>; p: number; staticMode: boolean }) {
  const items = [copy.paragraphs[0], copy.paragraphs[1], copy.paragraphs[2], copy.paragraphs[3], copy.middleExtra]
  const local = staticMode ? 1 : clamp01((p - 0.225) / 0.22)
  return (
    <div className="mx-auto max-w-3xl text-left sm:text-center">
      <p className="mb-6 text-center font-mono text-[11px] tracking-[0.3em] text-sky-200/60 sm:mb-8">
        {copy.eyebrow}
      </p>
      <div className="space-y-3 sm:space-y-4">
        {items.map((text, i) => {
          const t = staticMode ? 1 : smooth(clamp01(local * 1.5 - i * 0.1))
          return (
            <p
              key={i}
              className="text-base leading-[1.75] text-white/85 sm:text-xl sm:leading-[1.85]"
              style={{
                opacity: lerp(0.25, 1, t),
                transform: staticMode ? undefined : `translate3d(0, ${lerp(14, 0, t).toFixed(1)}px, 0)`,
              }}
            >
              {text}
            </p>
          )
        })}
      </div>
      <p
        className="mt-7 bg-gradient-to-r from-sky-200 via-cyan-200 to-violet-200 bg-clip-text text-xl font-semibold leading-snug text-transparent sm:mt-10 sm:text-3xl"
        style={{
          opacity: staticMode ? 1 : lerp(0.15, 1, smooth(clamp01((local - 0.45) / 0.35))),
        }}
      >
        {copy.highlightLine}
      </p>
    </div>
  )
}

/** 幕 2：英文金句流光 + 中文翻译 */
function QuoteScene({ copy, p, staticMode }: { copy: NextChapterCopy; p: number; staticMode: boolean }) {
  const local = staticMode ? 1 : clamp01((p - 0.515) / 0.21)
  const t1 = staticMode ? 1 : smooth(clamp01(local / 0.3))
  const t2 = staticMode ? 1 : smooth(clamp01((local - 0.16) / 0.32))
  const t3 = staticMode ? 1 : smooth(clamp01((local - 0.36) / 0.34))
  return (
    <div className="mx-auto max-w-5xl text-center">
      <div
        className="font-bold tracking-tight text-white sm:tracking-[-0.02em]"
        style={{ opacity: lerp(0.15, 1, t1), transform: staticMode ? undefined : `translate3d(0, ${lerp(20, 0, t1).toFixed(1)}px, 0)` }}
      >
        <p className="text-balance text-[17px] leading-[1.5] sm:text-3xl sm:leading-[1.35] lg:text-[2.35rem]">{copy.quoteLines[0]}</p>
      </div>
      <div
        className="mt-2 font-bold tracking-tight sm:mt-3 sm:tracking-[-0.02em]"
        style={{ opacity: lerp(0.15, 1, t2), transform: staticMode ? undefined : `translate3d(0, ${lerp(24, 0, t2).toFixed(1)}px, 0)` }}
      >
        <p className="text-balance bg-gradient-to-r from-sky-300 via-cyan-200 to-violet-300 bg-clip-text text-xl leading-[1.35] text-transparent drop-shadow-[0_0_42px_rgba(56,189,248,0.3)] sm:text-4xl sm:leading-[1.3] lg:text-[3.1rem]">
          {copy.quoteLines[1]}
        </p>
      </div>
      <div
        className="mx-auto mt-8 h-px w-24 bg-gradient-to-r from-transparent via-sky-300/60 to-transparent sm:mt-10"
        style={{ opacity: t3 }}
        aria-hidden="true"
      />
      <p
        className="mt-5 text-lg font-medium tracking-wide text-white/90 sm:mt-7 sm:text-2xl"
        style={{ opacity: t3, transform: staticMode ? undefined : `translate3d(0, ${lerp(16, 0, t3).toFixed(1)}px, 0)` }}
      >
        {copy.quoteSub}
      </p>
    </div>
  )
}

/** 幕 3：终版落版 2026 → 2027 / 保持好奇，持续进化 */
function FinaleLockup({ copy, p, staticMode }: { copy: NextChapterCopy; p: number; staticMode: boolean }) {
  const local = staticMode ? 1 : clamp01((p - 0.765) / 0.16)
  const tYear = staticMode ? 1 : smooth(clamp01(local / 0.4))
  const tMotto = staticMode ? 1 : smooth(clamp01((local - 0.25) / 0.4))
  const arrowGlow = staticMode ? 1 : smooth(clamp01((local - 0.2) / 0.4))
  return (
    <div className="mx-auto flex flex-col items-center text-center">
      <div className="flex items-center gap-3 font-mono text-xs tracking-[0.4em] text-sky-200/70 sm:gap-5 sm:text-sm">
        <span className="h-px w-8 bg-gradient-to-r from-transparent to-sky-300/60 sm:w-14" aria-hidden="true" />
        NEXT CHAPTER
        <span className="h-px w-8 bg-gradient-to-l from-transparent to-sky-300/60 sm:w-14" aria-hidden="true" />
      </div>

      <div
        className="mt-7 flex flex-wrap items-center justify-center gap-x-4 font-bold tracking-tighter sm:mt-10 sm:gap-x-7"
        style={{ opacity: lerp(0.2, 1, tYear), transform: staticMode ? undefined : `scale(${lerp(0.92, 1, tYear).toFixed(3)})` }}
      >
        <span className="text-5xl text-white/45 sm:text-7xl lg:text-8xl">2026</span>
        <span
          className="bg-gradient-to-r from-sky-300 to-violet-300 bg-clip-text text-4xl text-transparent sm:text-6xl lg:text-7xl"
          style={{ opacity: lerp(0.35, 1, arrowGlow), textShadow: '0 0 32px rgba(125,211,252,0.45)' }}
          aria-hidden="true"
        >
          →
        </span>
        <span className="bg-gradient-to-br from-white via-sky-100 to-violet-200 bg-clip-text text-6xl text-transparent drop-shadow-[0_0_50px_rgba(56,189,248,0.38)] sm:text-8xl lg:text-[7rem]">
          2027
        </span>
      </div>

      <p
        className="mt-8 text-xl font-semibold tracking-[0.18em] text-white sm:mt-10 sm:text-3xl"
        style={{ opacity: tMotto, transform: staticMode ? undefined : `translate3d(0, ${lerp(16, 0, tMotto).toFixed(1)}px, 0)` }}
      >
        {copy.motto}
      </p>
      <p
        className="mt-3 font-mono text-[10px] tracking-[0.42em] text-sky-200/65 sm:mt-4 sm:text-xs"
        style={{ opacity: tMotto }}
      >
        {copy.mottoEn}
      </p>
    </div>
  )
}

export function NextChapterSection({ locale }: { locale: UiLocale }) {
  const copy = getCopy(locale)
  const trackRef = useRef<HTMLDivElement>(null)
  const reduced = usePrefersReducedMotion()
  const isDesktop = useIsDesktop()
  const headerH = useHeaderHeight()
  const bottomBarH = useBottomBarHeight()
  const p = useTrackProgress(trackRef, headerH, bottomBarH)

  const stickyMode = isDesktop && !reduced

  // 四幕窗口：回响 / 正文 / 金句 / 落版
  const windows = [
    { start: 0.0, end: 0.275, fadeIn: 0.06, fadeOut: 0.18, isLast: false },
    { start: 0.22, end: 0.565, fadeIn: 0.16, fadeOut: 0.16, isLast: false },
    { start: 0.51, end: 0.815, fadeIn: 0.16, fadeOut: 0.17, isLast: false },
    { start: 0.76, end: 1.0, fadeIn: 0.2, fadeOut: 0, isLast: true },
  ]

  return (
    <section className="relative mt-20 w-full sm:mt-28" aria-label={copy.navAria}>
      {stickyMode ? (
        <div ref={trackRef} className="relative h-[410vh] w-full">
          <div
            className="sticky flex w-full items-center overflow-hidden"
            style={stickyStageStyle(headerH, bottomBarH)}
          >
            <CosmicBackdrop p={p} reduced={reduced} />

            {/* 顶部章节指示 */}
            <div className="pointer-events-none absolute inset-x-0 top-6 mx-auto flex max-w-6xl items-center justify-between px-8 font-mono text-[11px] tracking-[0.28em] text-white/30">
              <span>{copy.eyebrow}</span>
              <span>{String(Math.min(4, Math.floor(p * 4) + 1)).padStart(2, '0')} / 04</span>
            </div>

            <div className="relative mx-auto w-full max-w-6xl px-8">
              <div className="relative h-[540px] w-full xl:h-[580px]">
                {windows.map((w, i) => {
                  const st = windowStyle(p, w.start, w.end, w.fadeIn, w.fadeOut, w.isLast)
                  return (
                    <div
                      key={i}
                      aria-hidden={st.opacity < 0.5}
                      className="absolute inset-0 flex items-center justify-center"
                      style={{ ...st, visibility: st.visibility, pointerEvents: st.opacity < 0.5 ? 'none' : 'auto' }}
                    >
                      {i === 0 && <EchoScene copy={copy} p={p} staticMode={false} />}
                      {i === 1 && <ManifestoScene copy={copy} p={p} staticMode={false} />}
                      {i === 2 && <QuoteScene copy={copy} p={p} staticMode={false} />}
                      {i === 3 && <FinaleLockup copy={copy} p={p} staticMode={false} />}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* 手机端 / 减少动态效果：纵向流式，内容全部可读 */
        <div className="relative mx-auto max-w-4xl overflow-hidden px-5 py-12 sm:px-8 sm:py-16">
          <CosmicBackdrop p={0.5} reduced={reduced} />
          <div className="relative space-y-20 py-6 sm:space-y-24 sm:py-10">
            <EchoScene copy={copy} p={0.18} staticMode={true} />
            <ManifestoScene copy={copy} p={0.4} staticMode={true} />
            <QuoteScene copy={copy} p={0.65} staticMode={true} />
            <FinaleLockup copy={copy} p={1} staticMode={true} />
          </div>
        </div>
      )}
    </section>
  )
}
