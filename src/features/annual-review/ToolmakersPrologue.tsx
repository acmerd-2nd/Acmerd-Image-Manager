import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocale } from '@/i18n'
import evolutionStripUrl from './assets/toolmakers-base.webp'
import toolmakersBubbleUrl from './assets/toolmakers-bubble.webp'

/**
 * 年度总结「序章 / THE TOOLMAKERS」（位于 YearGlassHero 之后、SCENE 01 之前）
 * - 定位：五幕故事正式开始前的历史引子（文字过场，不占 SCENE 编号、不增加第六幕）。
 * - 交互：原生文档滚动 + sticky 舞台（不劫持滚轮）；随滚动从左到右依次点亮 4 个进化角色
 *   （对齐叠加同源图层 + 羽化蒙版，不切断长矛杆与脚部），末角色点亮后漫画气泡弹出，再自然交棒给 SCENE 01。
 * - 减少动效（prefers-reduced-motion）：退化为全点亮静态图文顺序排版。
 * - 自包含移除：删除本文件与两张 toolmakers-*.webp，并移除 AnnualReviewPage.tsx 中对应 lazy 与 Suspense 块。
 */

const TRACK_VH = 265

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v))
}
function range(p: number, a: number, b: number): number {
  return clamp01((p - a) / (b - a))
}
function smooth(t: number): number {
  return t * t * (3 - 2 * t)
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** 每个角色的点亮进度（p ∈ [0,1] 内的局部时间窗） */
const CHAR_LIGHT_WINDOWS = [
  [0.02, 0.13],
  [0.14, 0.25],
  [0.3, 0.41],
  [0.43, 0.53],
] as const

/** 4 个角色的羽化列蒙版（均作用于同一张 3:2 对齐底图；相邻边界有重叠，叠合后恢复完整原图） */
const CHAR_MASKS = [
  'linear-gradient(90deg, #000 0%, #000 28.6%, transparent 29.4%)',
  'linear-gradient(90deg, transparent 28.8%, #000 29.6%, #000 48.5%, transparent 49.3%)',
  'linear-gradient(90deg, transparent 48.7%, #000 49.5%, #000 71.3%, transparent 72.0%)',
  'linear-gradient(90deg, transparent 71.5%, #000 72.2%, #000 100%)',
] as const

/** 角色中心水平位置（用于地面暖光/冷光晕） */
const CHAR_GLOW_X = [14.5, 39, 60.5, 81] as const

interface PrologueCopy {
  code: string
  label: string
  srTitle: string
  title: string
  beat1Body: string
  beat2Lead: string
  beat2Body: string
  keyQuote: string
  question: string
  scrollHint: string
}

const COPY: Record<'zh-CN' | 'en', PrologueCopy> = {
  'zh-CN': {
    code: 'PROLOGUE',
    label: 'THE TOOLMAKERS',
    srTitle: '序章：人类与工具，一直在共同进化。',
    title: '人类与工具，一直在共同进化。',
    beat1Body:
      '从拾起石块，到有意识地敲制、打磨石器，工具一次次延伸人的能力，也改变了人类适应环境、获取资源和创造的方式。',
    beat2Lead: '从石器、机器，到计算机，每一次工具的跃迁，都在重新定义「人能做到什么」。',
    beat2Body: '今天，AI 正把这条边界推向新的地方。它不只帮助我们执行，也开始参与信息整理、方案生成与创意探索。',
    keyQuote: '正在结束的，不是人的创造时代，而是一种把熟练执行当作核心优势的旧工作方式。',
    question: '当执行越来越容易，设计师的价值还剩下什么？',
    scrollHint: '继续滚动 · 进入 SCENE 01',
  },
  en: {
    code: 'PROLOGUE',
    label: 'THE TOOLMAKERS',
    srTitle: 'Prologue: Humans and tools have evolved together.',
    title: 'Humans and tools have evolved together.',
    beat1Body:
      'From picking up stones to deliberately shaping and refining them, tools have repeatedly extended human capability — changing how we adapt, gather resources and create.',
    beat2Lead: 'From stone tools to machines to computers, every leap in technology has redefined what humans can do.',
    beat2Body:
      'Today, AI is pushing that boundary further. It no longer just helps us execute — it now takes part in organizing information, generating options and exploring ideas.',
    keyQuote: 'What is ending is not human creativity, but a way of working built primarily on execution.',
    question: "When execution becomes easier, what is the designer's value?",
    scrollHint: 'Keep scrolling · Scene 01',
  },
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/** 角色条（同源对齐多图层点亮：底色暗影 + 各角色点亮层 + 地面光晕 + 末角色气泡） */
function EvolutionStrip({
  lit,
  bubbleT,
  staticFull = false,
}: {
  lit: number[]
  bubbleT: number
  staticFull?: boolean
}) {
  const allLit = staticFull || lit.every((v) => v > 0.98)
  return (
    <div className="relative mx-auto w-full max-w-[540px] md:max-w-none" style={{ aspectRatio: '2496 / 1664' }}>
      {/* 环境底光：随点亮数量与冷色推进 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-8%] rounded-full bg-[radial-gradient(55%_45%_at_50%_65%,rgba(251,191,36,0.14)_0%,rgba(56,189,248,0.10)_52%,transparent_78%)]"
        style={{ opacity: staticFull ? 1 : 0.25 + 0.75 * (lit[0] + lit[1] + lit[2] + lit[3]) / 4 }}
      />

      {/* 地面角色聚光 */}
      {!staticFull &&
        CHAR_GLOW_X.map((x, i) => (
          <div
            key={i}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 h-[26%] w-[30%] -translate-x-1/2 rounded-full blur-md"
            style={{
              left: `${x}%`,
              background:
                i < 3
                  ? 'radial-gradient(closest-side, rgba(251,191,36,0.34), rgba(251,191,36,0.06) 60%, transparent)'
                  : 'radial-gradient(closest-side, rgba(56,189,248,0.36), rgba(56,189,248,0.07) 60%, transparent)',
              opacity: lit[i],
            }}
          />
        ))}

      {/* 底层：未点亮时的灰调暗影剪影 */}
      {!staticFull && (
        <img
          src={evolutionStripUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="absolute inset-0 block h-full w-full select-none"
          style={{
            opacity: 0.36,
            filter: 'grayscale(0.95) brightness(0.6) contrast(0.95)',
          }}
        />
      )}

      {/* 各角色点亮层（全部点亮后由完整原色层收口，彻底消除接缝） */}
      {!allLit &&
        CHAR_MASKS.map((mask, i) => {
          const a = staticFull ? 1 : smooth(clamp01(lit[i]))
          if (a <= 0.002) return null
          return (
            <img
              key={i}
              src={evolutionStripUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="absolute inset-0 block h-full w-full select-none will-change-[opacity]"
              style={{
                opacity: a,
                WebkitMaskImage: mask,
                maskImage: mask,
                filter:
                  i < 3
                    ? `brightness(${lerp(0.85, 1.06, a).toFixed(3)}) drop-shadow(0 0 22px rgba(251,191,36,${(0.24 * a).toFixed(3)}))`
                    : `brightness(${lerp(0.85, 1.06, a).toFixed(3)}) drop-shadow(0 0 26px rgba(56,189,248,${(0.3 * a).toFixed(3)}))`,
              }}
            />
          )
        })}

      {(staticFull || allLit) && (
        <img
          src={evolutionStripUrl}
          alt={staticFull ? COPY_ZH_ALT : ''}
          aria-hidden={!staticFull}
          draggable={false}
          className="absolute inset-0 block h-full w-full select-none"
          style={{ opacity: 1 }}
        />
      )}

      {/* 漫画气泡（最后一个人点亮完成后弹出，缩放原点对准气泡尾巴） */}
      <img
        src={toolmakersBubbleUrl}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none absolute select-none"
        style={{
          left: `${(955 / 2496) * 100}%`,
          top: `${(55 / 1664) * 100}%`,
          width: `${(1215 / 2496) * 100}%`,
          opacity: staticFull ? 1 : smooth(bubbleT),
          transformOrigin: '78% 100%',
          transform: `translate3d(0, ${((1 - bubbleT) * 12).toFixed(2)}px, 0) scale(${lerp(0.86, 1, smooth(bubbleT)).toFixed(3)})`,
          filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.45))',
          visibility: staticFull || bubbleT > 0.004 ? 'visible' : 'hidden',
        }}
      />
    </div>
  )
}

const COPY_ZH_ALT = '从左到右：黑猩猩、直立古猿、持石器的原始人与持长矛的现代人，象征人类与工具共同演进'

/** 幕内单段文字的透明度/位移 */
function beatVisibility(p: number, start: number, end: number, fadeIn: number, fadeOut: number, first = false, last = false) {
  const aIn = smooth(first ? range(p, -0.12, 0.015) : range(p, start, start + fadeIn))
  const aOut = last ? 1 : 1 - smooth(range(p, end - fadeOut, end))
  const opacity = aIn * aOut
  const y = lerp(22, 0, aIn) + (last ? 0 : lerp(0, -20, 1 - aOut))
  return {
    opacity,
    transform: `translate3d(0, ${y.toFixed(2)}px, 0)`,
    visibility: opacity > 0.004 ? ('visible' as const) : ('hidden' as const),
  }
}

/** 减少动效模式：静态全点亮 + 完整文案顺序展示 */
function PrologueStatic({ copy }: { copy: PrologueCopy }) {
  return (
    <div className="relative z-10 mx-auto w-full max-w-5xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.24em] text-white/45 sm:text-xs">
        <span className="text-white/85">{copy.code}</span>
        <span className="h-px w-6 bg-white/25" aria-hidden="true" />
        <span>{copy.label}</span>
      </div>
      <h2 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-white sm:text-4xl">{copy.title}</h2>
      <p className="mt-5 max-w-3xl text-pretty text-[15px] leading-[1.9] text-white/75 sm:text-lg">{copy.beat1Body}</p>
      <p className="mt-5 max-w-3xl text-pretty text-base font-medium leading-[1.85] text-white/90 sm:text-xl">{copy.beat2Lead}</p>
      <p className="mt-4 max-w-3xl text-pretty text-[15px] leading-[1.9] text-white/75 sm:text-lg">{copy.beat2Body}</p>

      <div className="mt-10">
        <EvolutionStrip lit={[1, 1, 1, 1]} bubbleT={1} staticFull />
      </div>

      <div className="mt-10 rounded-2xl border border-white/12 bg-white/[0.05] px-5 py-4 text-base font-medium leading-[1.85] text-white/95 shadow-[0_0_50px_-18px_rgba(110,150,255,0.45)] sm:text-xl">
        {copy.keyQuote}
      </div>
      <p className="mt-6 bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-xl font-semibold leading-snug text-transparent sm:text-3xl">
        {copy.question}
      </p>
    </div>
  )
}

export function ToolmakersPrologue() {
  const { locale } = useLocale()
  const copy = COPY[locale === 'en' ? 'en' : 'zh-CN']
  const reducedMotion = usePrefersReducedMotion()

  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)
  const [headerH, setHeaderH] = useState(56)

  useLayoutEffect(() => {
    if (reducedMotion) return
    let raf = 0
    const headerEl = document.querySelector('header')

    const measure = () => {
      raf = 0
      const track = trackRef.current
      const stage = stageRef.current
      if (!track || !stage) return
      const hh = headerEl ? headerEl.getBoundingClientRect().height : 56
      setHeaderH((prev) => (Math.abs(prev - hh) > 0.5 ? hh : prev))
      const trackTopAbs = track.getBoundingClientRect().top + window.scrollY
      const stageH = Math.max(120, window.innerHeight - hh)
      const distance = track.offsetHeight - stageH
      if (distance <= 0) return
      const next = clamp01((window.scrollY + hh - trackTopAbs) / distance)
      setProgress((prev) => (Math.abs(prev - next) > 0.0004 || next === 0 || next === 1 ? next : prev))
    }

    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(measure)
    }

    measure()
    const ro = typeof ResizeObserver !== 'undefined' && headerEl ? new ResizeObserver(schedule) : null
    if (ro && headerEl) ro.observe(headerEl)
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      ro?.disconnect()
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [reducedMotion])

  if (reducedMotion) {
    return (
      <section aria-label={copy.srTitle} className="annual-prologue relative mt-4 sm:mt-8">
        <PrologueStatic copy={copy} />
      </section>
    )
  }

  const p = progress
  const lit = CHAR_LIGHT_WINDOWS.map(([a, b]) => range(p, a, b))
  const bubbleT = range(p, 0.53, 0.62)

  const b1 = beatVisibility(p, 0, 0.29, 0.045, 0.05, true, false)
  const b2 = beatVisibility(p, 0.29, 0.58, 0.05, 0.05, false, false)
  const b3 = beatVisibility(p, 0.58, 1, 0.05, 0, false, true)
  const hintAlpha = smooth(range(p, 0.8, 0.9))

  // 交棒给 SCENE 01：末尾整体轻微上浮并淡出
  const exitT = smooth(range(p, 0.94, 1))
  const stageExitStyle = {
    opacity: 1 - exitT,
    transform: `translate3d(0, ${(-18 * exitT).toFixed(1)}px, 0)`,
  }

  return (
    <section aria-label={copy.srTitle} className="annual-prologue relative mt-6 sm:mt-12">
      <div ref={trackRef} className="relative" style={{ height: `${TRACK_VH}vh` }}>
        <div
          ref={stageRef}
          className="sticky w-full overflow-hidden bg-transparent"
          style={{ top: `${headerH}px`, height: `calc(100svh - ${headerH}px)` }}
        >
          <div className="flex h-full w-full flex-col" style={stageExitStyle}>
            {/* 顶部 PROLOGUE 标识 + 4 格点亮进度（与五幕 SCENE 编号区分） */}
            <div className="mx-auto w-full max-w-6xl shrink-0 px-5 pt-4 sm:px-8 sm:pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 font-mono text-[10px] tracking-[0.22em] sm:text-xs sm:tracking-[0.24em]">
                  <span className="font-medium text-white/85">{copy.code}</span>
                  <span className="text-white/25">·</span>
                  <span className="text-white/45">{copy.label}</span>
                </div>
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {lit.map((v, i) => (
                    <span
                      key={i}
                      className="block h-1 rounded-full transition-colors duration-300"
                      style={{
                        width: i === 3 ? '20px' : '14px',
                        backgroundColor:
                          v > 0.5 ? (i === 3 ? 'rgba(125,211,252,0.9)' : 'rgba(251,191,36,0.85)') : 'rgba(255,255,255,0.14)',
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="mt-3 h-px w-full bg-white/[0.07]">
                <div
                  className="h-full origin-left bg-gradient-to-r from-amber-200/60 via-amber-100/80 to-sky-300/90"
                  style={{ transform: `scaleX(${p.toFixed(4)})` }}
                />
              </div>
            </div>

            {/* 主区：桌面左文右图，移动端上文下图（移动端 pb 避开底部 56px Tab 导航） */}
            <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-3 px-5 pb-[76px] pt-1 sm:px-8 md:grid-cols-12 md:gap-8 md:px-10 md:py-8 lg:gap-12">
              <div className="relative order-1 h-[204px] w-full sm:h-[226px] md:order-1 md:col-span-6 md:h-[300px] lg:col-span-5">
                {/* Beat 1：标题 + 石器时代 */}
                <div
                  aria-hidden={b1.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b1, visibility: b1.visibility }}
                >
                  <h3 className="text-balance bg-gradient-to-b from-white to-white/85 bg-clip-text text-[23px] font-semibold leading-[1.3] tracking-tight text-transparent sm:text-3xl md:text-[32px] lg:text-4xl">
                    {copy.title}
                  </h3>
                  <p className="mt-3.5 max-w-xl text-pretty text-[13.5px] leading-[1.85] text-white/75 sm:text-[15px] md:mt-5 md:text-base">
                    {copy.beat1Body}
                  </p>
                </div>

                {/* Beat 2：石器 → 机器 → 计算机 → AI */}
                <div
                  aria-hidden={b2.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b2, visibility: b2.visibility }}
                >
                  <p className="text-balance text-[15px] font-medium leading-[1.8] text-white/95 sm:text-lg md:text-xl">
                    {copy.beat2Lead}
                  </p>
                  <p className="mt-3 max-w-xl text-pretty text-[13px] leading-[1.8] text-white/70 sm:text-[15px] md:mt-4 md:text-base">
                    {copy.beat2Body}
                  </p>
                </div>

                {/* Beat 3：定调金句 + 交给 SCENE 01 的问题 */}
                <div
                  aria-hidden={b3.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b3, visibility: b3.visibility }}
                >
                  <div className="rounded-xl border border-amber-200/20 bg-amber-100/[0.06] px-4 py-3 text-[13.5px] font-semibold leading-[1.75] text-amber-50 shadow-[0_0_45px_-16px_rgba(251,191,36,0.45)] sm:text-base md:rounded-2xl md:px-5 md:py-4 md:text-lg">
                    {copy.keyQuote}
                  </div>
                  <p className="mt-4 text-balance bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-lg font-semibold leading-[1.35] text-transparent sm:text-2xl md:mt-5">
                    {copy.question}
                  </p>
                  <p
                    className="mt-3 font-mono text-[10px] tracking-[0.2em] text-white/40 md:mt-4"
                    style={{ opacity: hintAlpha }}
                  >
                    {copy.scrollHint}
                  </p>
                </div>
              </div>

              <div className="order-2 flex w-full items-center justify-center md:order-2 md:col-span-6 lg:col-span-7">
                <div className="w-full max-w-[min(88vw,350px)] sm:max-w-[420px] md:max-w-none">
                  <EvolutionStrip lit={lit} bubbleT={bubbleT} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 屏幕阅读器顺序全文 */}
      <div className="sr-only">
        <h3>{copy.title}</h3>
        <p>{copy.beat1Body}</p>
        <p>{copy.beat2Lead}</p>
        <p>{copy.beat2Body}</p>
        <p>{copy.keyQuote}</p>
        <p>{copy.question}</p>
      </div>
    </section>
  )
}
