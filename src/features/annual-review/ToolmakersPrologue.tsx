import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocale } from '@/i18n'
import evolutionStripUrl from './assets/toolmakers-base.webp'
import toolmakersBubbleUrl from './assets/toolmakers-bubble.webp'

/**
 * 年度总结「序章 / THE TOOLMAKERS」（位于 YearGlassHero 之后、SCENE 01 之前）
 * - 定位：五幕故事正式开始前的历史引子（文字过场，不占 SCENE 编号、不增加第六幕）。
 * - 交互：原生文档滚动 + sticky 舞台（不劫持滚轮）；4 个进化角色未出现时完全透明（无剪影底图），
 *   随滚动从左到右一个个从全透明淡入到原色清晰（对齐叠加同源图层 + 羽化蒙版，不切断长矛杆与脚部），
 *   末角色完全显示后漫画气泡弹出，再自然交棒给 SCENE 01。
 * - 减少动效（prefers-reduced-motion）：退化为全部显示静态图文顺序排版。
 * - 自包含移除：删除本文件与两张 toolmakers-*.webp，并移除 AnnualReviewPage.tsx 中对应 lazy 与 Suspense 块。
 */

const TRACK_VH = 290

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

/** 4 个角色从全透明淡入显现的进度窗口（与四段文案节拍对齐） */
const CHAR_LIGHT_WINDOWS = [
  [0.02, 0.11],
  [0.11, 0.2],
  [0.25, 0.35],
  [0.52, 0.62],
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

interface Milestone {
  tag: string
  body: string
}

interface PrologueCopy {
  code: string
  label: string
  srTitle: string
  title: string
  lead: string
  chain1: string
  accel: string
  milestones: [Milestone, Milestone, Milestone]
  chain2: string
  selfLead: string
  selfBody: string
  keyQuote: string
  scrollHint: string
}

const COPY: Record<'zh-CN' | 'en', PrologueCopy> = {
  'zh-CN': {
    code: 'PROLOGUE',
    label: 'THE NEXT EVOLUTION',
    srTitle: '序章：人类与工具，一直在共同进化。',
    title: '人类与工具，一直在共同进化。',
    lead: '从石器到机器，从计算机到互联网，每一次工具的跃迁，都在延伸人的能力，也在重新定义人的工作方式。',
    chain1: '石器 → 机器 → 计算机 → AI',
    accel: '而过去一年，这种变化突然加快了。',
    milestones: [
      {
        tag: 'MARCH — OPENCLAW',
        body: '3 月，「小龙虾」OpenClaw 让更多人第一次直观感受到：AI 不只能回答问题，还能调用工具、执行任务。',
      },
      {
        tag: 'JULY — CHAT TO WORK',
        body: '几个月后，AI 开始从 Chat 走向 Work。它不再只是等待提问，而是能够理解目标、拆解步骤、调用工具，持续推进一项工作。',
      },
      {
        tag: 'DECEMBER — A NEW WAY TO WORK',
        body: '甚至连 Chat 与 Work 的边界，也开始逐渐消失。曾经令人惊叹的新能力，很快就成为下一轮进化的起点。',
      },
    ],
    chain2: 'Chat → Work → 新的工作方式',
    selfLead: '这一年，我也在不断学习、尝试，更新自己的工具和工作方式。',
    selfBody:
      '但我逐渐意识到，重要的不是追上每一个新工具，而是在变化不断发生时，始终保持学习和进化的能力。',
    keyQuote: '工具会迭代，使用工具的人也需要进化。',
    scrollHint: '继续滚动 · 进入 SCENE 01',
  },
  en: {
    code: 'PROLOGUE',
    label: 'THE NEXT EVOLUTION',
    srTitle: 'Prologue: Humans and tools have always evolved together.',
    title: 'Humans and tools have always evolved together.',
    lead: 'From stone tools to machines and computers, every leap has expanded human capability — and redefined how we work.',
    chain1: 'Stone tools → Machines → Computers → AI',
    accel: 'But in the past year, the pace of change has accelerated.',
    milestones: [
      {
        tag: 'MARCH — OPENCLAW',
        body: 'In March, OpenClaw showed many people for the first time that AI could do more than answer questions — it could call tools and execute tasks.',
      },
      {
        tag: 'JULY — CHAT TO WORK',
        body: 'A few months later, AI began moving from Chat to Work — understanding goals, breaking down steps, using tools and pushing work forward.',
      },
      {
        tag: 'DECEMBER — A NEW WAY TO WORK',
        body: 'Even the boundary between Chat and Work began to blur. What amazed us yesterday quickly becomes the starting point of the next evolution.',
      },
    ],
    chain2: 'Chat → Work → New ways of working',
    selfLead: 'Over the past year, I kept learning, experimenting, and updating my own tools and ways of working.',
    selfBody:
      'But I realized what matters is not chasing every new tool — it is keeping the ability to learn and evolve as change keeps happening.',
    keyQuote: 'The tools evolve. So must we.',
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
  if (staticFull) {
    return (
      <div className="relative mx-auto w-full max-w-[540px] md:max-w-none" style={{ aspectRatio: '2496 / 1664' }}>
        <img
          src={evolutionStripUrl}
          alt={COPY_ZH_ALT}
          draggable={false}
          className="absolute inset-0 block h-full w-full select-none"
        />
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
            filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.45))',
          }}
        />
      </div>
    )
  }

  const avg = (lit[0] + lit[1] + lit[2] + lit[3]) / 4
  return (
    <div className="relative mx-auto w-full max-w-[540px] md:max-w-none" style={{ aspectRatio: '2496 / 1664' }}>
      {/* 极淡环境底光：随已显示角色数量渐强（未显示任何角色时为 0） */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[-8%] rounded-full bg-[radial-gradient(55%_45%_at_50%_65%,rgba(251,191,36,0.12)_0%,rgba(56,189,248,0.09)_52%,transparent_78%)]"
        style={{ opacity: avg }}
      />

      {/* 角色脚下微光（跟随各角色自身透明度，未出现时完全不可见） */}
      {CHAR_GLOW_X.map((x, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 h-[24%] w-[30%] -translate-x-1/2 rounded-full blur-md"
          style={{
            left: `${x}%`,
            background:
              i < 3
                ? 'radial-gradient(closest-side, rgba(251,191,36,0.26), transparent 72%)'
                : 'radial-gradient(closest-side, rgba(56,189,248,0.28), transparent 72%)',
            opacity: smooth(clamp01(lit[i])) * 0.7,
          }}
        />
      ))}

      {/* 4 个角色层：未出现时完全不渲染（100% 透明），随滚动从全透明淡入到清晰原色 */}
      {CHAR_MASKS.map((mask, i) => {
        const a = smooth(clamp01(lit[i]))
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
            }}
          />
        )
      })}

      {/* 漫画气泡（最后一个人完全显示后弹出，缩放原点对准气泡尾巴） */}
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
          opacity: smooth(bubbleT),
          transformOrigin: '78% 100%',
          transform: `translate3d(0, ${((1 - bubbleT) * 12).toFixed(2)}px, 0) scale(${lerp(0.86, 1, smooth(bubbleT)).toFixed(3)})`,
          filter: 'drop-shadow(0 10px 24px rgba(0,0,0,0.45))',
          visibility: bubbleT > 0.004 ? 'visible' : 'hidden',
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

/** 年度时间轴节点（紧凑标签 + 短正文） */
function MilestoneCard({ ms, compact = false }: { ms: Milestone; compact?: boolean }) {
  return (
    <div className={compact ? '' : 'rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 sm:p-5'}>
      <div className="font-mono text-[9.5px] tracking-[0.16em] text-sky-200/80 sm:text-xs md:text-[11px]">{ms.tag}</div>
      <p className="mt-1 text-pretty text-[11.5px] leading-[1.62] text-white/80 sm:text-[13px] sm:leading-[1.7] md:mt-1.5 md:text-[15px] md:leading-[1.8]">
        {ms.body}
      </p>
    </div>
  )
}

/** 减少动效模式：静态全部显示 + 完整文案顺序展示 */
function PrologueStatic({ copy }: { copy: PrologueCopy }) {
  return (
    <div className="relative z-10 mx-auto w-full max-w-4xl px-5 py-12 sm:px-8 sm:py-16">
      <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.24em] text-white/45 sm:text-xs">
        <span className="text-white/85">{copy.code}</span>
        <span className="h-px w-6 bg-white/25" aria-hidden="true" />
        <span>{copy.label}</span>
      </div>
      <h2 className="mt-5 text-balance text-2xl font-semibold tracking-tight text-white sm:text-4xl">{copy.title}</h2>
      <p className="mt-4 max-w-3xl text-pretty text-[15px] leading-[1.9] text-white/80 sm:text-lg">{copy.lead}</p>
      <p className="mt-3 font-mono text-xs tracking-wider text-white/45 sm:text-sm">{copy.chain1}</p>

      <div className="mt-10">
        <EvolutionStrip lit={[1, 1, 1, 1]} bubbleT={1} staticFull />
      </div>

      <p className="mt-12 text-base font-medium text-sky-100/90 sm:text-xl">{copy.accel}</p>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {copy.milestones.map((ms, i) => (
          <MilestoneCard key={i} ms={ms} />
        ))}
      </div>
      <p className="mt-5 font-mono text-xs tracking-wider text-sky-200/60 sm:text-sm">{copy.chain2}</p>

      <div className="mt-10 space-y-3">
        <p className="text-[15px] leading-[1.85] text-white/75 sm:text-lg">{copy.selfLead}</p>
        <p className="text-[15px] leading-[1.85] text-white/85 sm:text-lg">{copy.selfBody}</p>
      </div>
      <div className="mt-7 rounded-2xl border border-sky-300/25 bg-sky-400/[0.08] px-5 py-4 text-base font-semibold text-sky-50 shadow-[0_0_50px_-18px_rgba(56,189,248,0.45)] sm:text-xl">
        {copy.keyQuote}
      </div>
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
  const bubbleT = range(p, 0.62, 0.7)

  const b1 = beatVisibility(p, 0, 0.24, 0.04, 0.045, true, false)
  const b2 = beatVisibility(p, 0.24, 0.52, 0.045, 0.05, false, false)
  const b3 = beatVisibility(p, 0.52, 0.73, 0.045, 0.045, false, false)
  const b4 = beatVisibility(p, 0.73, 1, 0.045, 0, false, true)
  const hintAlpha = smooth(range(p, 0.84, 0.92))

  // 交棒给 SCENE 01：末尾整体轻微上浮并淡出
  const exitT = smooth(range(p, 0.95, 1))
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
            {/* 顶部 PROLOGUE 标识 + 角色显现进度（与五幕 SCENE 编号区分） */}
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
              <div className="relative order-1 h-[222px] w-full sm:h-[238px] md:order-1 md:col-span-6 md:h-[320px] lg:col-span-5">
                {/* Beat 1：人类与工具共同进化（石器 → 机器 → 计算机 → AI） */}
                <div
                  aria-hidden={b1.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b1, visibility: b1.visibility }}
                >
                  <h3 className="text-balance bg-gradient-to-b from-white to-white/85 bg-clip-text text-[22px] font-semibold leading-[1.3] tracking-tight text-transparent sm:text-3xl md:text-[32px] lg:text-4xl">
                    {copy.title}
                  </h3>
                  <p className="mt-2.5 max-w-xl text-pretty text-[12.5px] leading-[1.8] text-white/80 sm:text-[14px] md:mt-4 md:text-base">
                    {copy.lead}
                  </p>
                  <p className="mt-2.5 font-mono text-[10px] tracking-wider text-amber-100/55 sm:text-xs md:mt-4">{copy.chain1}</p>
                </div>

                {/* Beat 2：变化加速（3 月 OpenClaw + 7 月 Chat → Work） */}
                <div
                  aria-hidden={b2.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b2, visibility: b2.visibility }}
                >
                  <p className="mb-2 text-[12.5px] font-medium tracking-wide text-sky-100/90 sm:text-base md:mb-4 md:text-xl">
                    {copy.accel}
                  </p>
                  <div className="flex w-full flex-col gap-2 sm:gap-3 md:gap-4">
                    <MilestoneCard ms={copy.milestones[0]} compact />
                    <MilestoneCard ms={copy.milestones[1]} compact />
                  </div>
                </div>

                {/* Beat 3：12 月边界模糊（Chat → Work → 新的工作方式） */}
                <div
                  aria-hidden={b3.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b3, visibility: b3.visibility }}
                >
                  <div className="w-full">
                    <div className="font-mono text-[10px] tracking-[0.16em] text-sky-200/85 sm:text-xs md:text-sm">
                      {copy.milestones[2].tag}
                    </div>
                    <p className="mt-1.5 text-pretty text-[12.5px] leading-[1.75] text-white/85 sm:text-sm md:mt-2.5 md:text-lg md:leading-[1.85]">
                      {copy.milestones[2].body}
                    </p>
                  </div>
                  <span className="mt-3 inline-flex rounded-full border border-sky-300/20 bg-sky-400/[0.07] px-3 py-1 font-mono text-[10px] tracking-wider text-sky-100/85 sm:text-xs md:mt-5">
                    {copy.chain2}
                  </span>
                </div>

                {/* Beat 4：镜头转向自己 —— 学习、尝试、持续进化 */}
                <div
                  aria-hidden={b4.opacity < 0.5}
                  className="absolute inset-0 flex flex-col items-center justify-center text-center md:items-start md:text-left"
                  style={{ ...b4, visibility: b4.visibility }}
                >
                  <p className="text-pretty text-[12px] leading-[1.75] text-white/75 sm:text-[13.5px] md:text-[15px]">{copy.selfLead}</p>
                  <p className="mt-2 text-pretty text-[12px] leading-[1.75] text-white/88 sm:text-[13.5px] md:mt-3 md:text-[15px]">
                    {copy.selfBody}
                  </p>
                  <div className="mt-3 rounded-xl border border-sky-300/25 bg-sky-400/[0.08] px-3.5 py-2 text-[13px] font-semibold leading-snug text-sky-50 shadow-[0_0_40px_-16px_rgba(56,189,248,0.45)] sm:text-base md:mt-4 md:rounded-2xl md:px-5 md:py-3.5 md:text-xl">
                    {copy.keyQuote}
                  </div>
                  <p
                    className="mt-2.5 font-mono text-[9px] tracking-[0.2em] text-white/40 md:mt-3.5 md:text-[10px]"
                    style={{ opacity: hintAlpha }}
                  >
                    {copy.scrollHint}
                  </p>
                </div>
              </div>

              <div className="order-2 flex w-full items-center justify-center md:order-2 md:col-span-6 lg:col-span-7">
                <div className="w-full max-w-[min(88vw,340px)] sm:max-w-[420px] md:max-w-none">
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
        <p>{copy.lead}</p>
        <p>{copy.accel}</p>
        {copy.milestones.map((ms) => (
          <p key={ms.tag}>
            {ms.tag}：{ms.body}
          </p>
        ))}
        <p>{copy.selfLead}</p>
        <p>{copy.selfBody}</p>
        <p>{copy.keyQuote}</p>
      </div>
    </section>
  )
}
