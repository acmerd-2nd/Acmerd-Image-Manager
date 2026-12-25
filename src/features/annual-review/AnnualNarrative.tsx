import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocale } from '@/i18n'
import { cn } from '@/lib/utils'
import { getNarrativeCopy, type NarrativeBlock, type NarrativeSceneCopy } from './narrativeCopy'
import einsteinMascotUrl from './assets/einstein-mascot.webp'
import masterYiSwordUrl from './assets/master-yi-sword.webp'

/**
 * 年度总结第一模块：五幕滚动叙事「AI来了，设计师的价值还剩下什么？」
 * - 原生文档滚动驱动（不劫持滚轮/触摸）：外层长轨道 + 内层 sticky 舞台，按滚动进度映射各幕与幕内文案段落。
 * - 五幕：01 THE QUESTION → 02 THE COLLAPSE → 03 THE AMPLIFIER → 04 THE HUMAN FACTOR → 05 STAY HUNGRY。
 * - 纯 CSS / DOM GPU 变换（无额外 Three.js 开销）；系统开启减少动效时自动退化为顺序静态全文。
 * - 自包含：移除时删除本文件、narrativeCopy.ts，并去掉 AnnualReviewPage.tsx 中的引用即可。
 */

const SCENE_VH = [135, 310, 320, 285, 300] as const
const TOTAL_VH = SCENE_VH.reduce((a, b) => a + b, 0)
const SCENE_WEIGHTS = SCENE_VH.map((v) => v / TOTAL_VH)

const SCENE_BOUNDS = (() => {
  const starts: number[] = []
  const ends: number[] = []
  let acc = 0
  for (const w of SCENE_WEIGHTS) {
    starts.push(acc)
    acc += w
    ends.push(acc)
  }
  return { starts, ends }
})()

/** 相邻两幕边界交叉淡入淡出的半宽（占总滚动进度比例） */
const CROSSFADE_HALF = 0.014

const AMBIENT_COLORS = [
  'radial-gradient(70% 55% at 50% 46%, rgba(62,96,210,0.18) 0%, rgba(30,45,110,0.07) 42%, transparent 72%)',
  'radial-gradient(72% 58% at 50% 50%, rgba(150,34,72,0.22) 0%, rgba(86,28,110,0.12) 46%, transparent 74%)',
  'radial-gradient(72% 60% at 50% 48%, rgba(64,148,255,0.24) 0%, rgba(64,90,220,0.12) 48%, transparent 76%)',
  'radial-gradient(75% 60% at 50% 50%, rgba(96,120,235,0.16) 0%, rgba(50,64,140,0.07) 48%, transparent 76%)',
  'radial-gradient(60% 50% at 50% 50%, rgba(70,100,180,0.08) 0%, transparent 72%)',
] as const

const NARRATIVE_CSS = `
.annual-narrative .an-orbit { animation: an-orbit 34s linear infinite; }
.annual-narrative .an-orbit-rev { animation: an-orbit 48s linear infinite reverse; }
.annual-narrative .an-breathe { animation: an-breathe 7s ease-in-out infinite; }
.annual-narrative .an-scan {
  background-image: repeating-linear-gradient(0deg, rgba(255,255,255,0.045) 0px, rgba(255,255,255,0.045) 1px, transparent 1px, transparent 4px);
}
@keyframes an-orbit { to { transform: rotate(360deg); } }
@keyframes an-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
.annual-narrative .an-pair-grid { transition: transform 900ms cubic-bezier(0.22, 1, 0.36, 1); }
@media (min-width: 640px) {
  .annual-narrative .an-pair-grid.is-einstein-active { transform: translate3d(min(7vw, 104px), 0, 0); }
}
.an-einstein-fade {
  -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 44%, rgba(0,0,0,0.62) 63%, rgba(0,0,0,0.2) 82%, transparent 100%);
  mask-image: linear-gradient(180deg, #000 0%, #000 44%, rgba(0,0,0,0.62) 63%, rgba(0,0,0,0.2) 82%, transparent 100%);
}
.an-master-fade {
  -webkit-mask-image: linear-gradient(180deg, #000 0%, #000 46%, rgba(0,0,0,0.62) 64%, rgba(0,0,0,0.2) 82%, transparent 97%);
  mask-image: linear-gradient(180deg, #000 0%, #000 46%, rgba(0,0,0,0.62) 64%, rgba(0,0,0,0.2) 82%, transparent 97%);
}
@media (prefers-reduced-motion: reduce) {
  .annual-narrative .an-orbit, .annual-narrative .an-orbit-rev, .annual-narrative .an-breathe { animation: none !important; }
}
`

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

/** 幕内某一段（beat）的透明度与位移；last 段不在内部淡出（交给整幕交叉淡出） */
function beatStyle(lp: number, start: number, end: number, fadeIn: number, fadeOut: number, isLast: boolean) {
  const aIn = smooth(range(lp, start, start + fadeIn))
  const aOut = isLast ? 1 : 1 - smooth(range(lp, end - fadeOut, end))
  const opacity = aIn * aOut
  const yIn = lerp(26, 0, aIn)
  const yOut = isLast ? 0 : lerp(0, -22, 1 - aOut)
  return {
    opacity,
    transform: `translate3d(0, ${(yIn + yOut).toFixed(2)}px, 0)`,
    visibility: opacity > 0.004 ? ('visible' as const) : ('hidden' as const),
  }
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const SHATTER_CARDS = (() => {
  const rand = mulberry32(20261223)
  return Array.from({ length: 24 }, (_, i) => ({
    id: i,
    hue: 195 + Math.round(rand() * 125),
    dx: (rand() - 0.5) * 2,
    dy: (rand() - 0.5) * 2,
    rot: (rand() - 0.5) * 140,
    delay: rand(),
    shape: rand() > 0.5 ? 'circle' : 'bar',
  }))
})()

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

interface EinsteinControl {
  active: boolean
  onChange: (v: boolean) => void
}

function renderBlock(block: NarrativeBlock, key: number, einstein?: EinsteinControl) {
  switch (block.kind) {
    case 'heading':
      return (
        <h3 key={key} className="text-2xl font-semibold tracking-tight text-white sm:text-4xl">
          {block.text}
        </h3>
      )
    case 'lead':
      return (
        <p key={key} className="text-balance text-base font-medium leading-[1.8] text-white/95 sm:text-xl">
          {block.text}
        </p>
      )
    case 'p':
      return (
        <p key={key} className="text-pretty text-[15px] leading-[1.85] text-white/80 sm:text-lg">
          {block.text}
        </p>
      )
    case 'highlight':
      return (
        <div
          key={key}
          className="rounded-2xl border border-white/12 bg-white/[0.05] px-5 py-4 text-base font-medium leading-[1.8] text-white/95 shadow-[0_0_50px_-18px_rgba(110,150,255,0.45)] sm:text-lg"
        >
          {block.text}
        </div>
      )
    case 'quote':
      return (
        <p
          key={key}
          className="text-balance bg-gradient-to-r from-white via-sky-100 to-indigo-200 bg-clip-text text-[26px] font-semibold leading-[1.35] tracking-tight text-transparent sm:text-5xl"
        >
          {block.text}
        </p>
      )
    case 'pair':
      return (
        <div
          key={key}
          className={cn('an-pair-grid grid w-full grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6', einstein?.active && 'is-einstein-active')}
        >
          {block.items.map((item, idx) => {
            const sep = item.indexOf('，')
            const first = sep > 0 ? item.slice(0, sep + 1) : ''
            const second = sep > 0 ? item.slice(sep + 1) : item
            const isEinsteinCard = idx === 0 && Boolean(einstein)
            const activeCls = idx === 0 && einstein?.active
            return (
              <div
                key={idx}
                tabIndex={isEinsteinCard ? 0 : undefined}
                onPointerEnter={isEinsteinCard ? (e) => { if (e.pointerType === 'mouse') einstein?.onChange(true) } : undefined}
                onPointerLeave={isEinsteinCard ? (e) => { if (e.pointerType === 'mouse') einstein?.onChange(false) } : undefined}
                onFocus={isEinsteinCard ? (e) => { if (e.currentTarget.matches(':focus-visible')) einstein?.onChange(true) } : undefined}
                onBlur={isEinsteinCard ? () => einstein?.onChange(false) : undefined}
                onClick={isEinsteinCard ? () => einstein?.onChange(!einstein?.active) : undefined}
                className={cn(
                  'relative overflow-hidden rounded-2xl border border-white/12 bg-white/[0.04] p-5 text-left backdrop-blur-sm transition-all duration-500 sm:p-7',
                  isEinsteinCard && 'cursor-pointer outline-none focus-visible:border-amber-200/50',
                  idx === 0
                    ? activeCls
                      ? 'border-amber-200/40 bg-white/[0.07] shadow-[0_0_70px_-20px_rgba(251,191,36,0.55)]'
                      : 'shadow-[0_0_60px_-24px_rgba(251,191,36,0.35)]'
                    : 'shadow-[0_0_60px_-24px_rgba(56,189,248,0.35)]',
                )}
              >
                <span
                  className={cn(
                    'absolute inset-x-0 top-0 h-0.5',
                    idx === 0
                      ? 'bg-gradient-to-r from-amber-300/70 to-transparent'
                      : 'bg-gradient-to-r from-sky-300/70 to-transparent',
                  )}
                  aria-hidden="true"
                />
                {first && <span className="block text-sm text-white/55 sm:text-base">{first}</span>}
                <span className="mt-2 block text-lg font-semibold leading-snug text-white sm:text-2xl">{second}</span>
              </div>
            )
          })}
        </div>
      )
    case 'triad':
      return (
        <div key={key} className="grid w-full grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
          {block.items.map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-sky-300/20 bg-sky-400/[0.07] px-4 py-4 text-base font-semibold tracking-wide text-white sm:py-5 sm:text-lg"
            >
              <span className="mx-auto mb-2.5 block h-0.5 w-8 rounded-full bg-gradient-to-r from-sky-300 to-indigo-300" aria-hidden="true" />
              {item}
            </div>
          ))}
        </div>
      )
  }
}

function SceneHeader({ scene, index }: { scene: NarrativeSceneCopy; index: number }) {
  return (
    <div className="flex items-center gap-3 font-mono text-[11px] tracking-[0.24em] text-white/40 sm:text-xs">
      <span className="text-white/75">{scene.code}</span>
      <span className="h-px w-6 bg-white/20" aria-hidden="true" />
      <span>{scene.label}</span>
      <span className="sr-only">（第 {index + 1} 幕，共 5 幕）</span>
    </div>
  )
}

/** 第二幕背景：整齐素材矩阵 → 碎裂解构 → 被 AI 生成光流吞没 */
function CollapseField({ lp }: { lp: number }) {
  const swallow = smooth(range(lp, 0.56, 0.96))
  const sweep = range(lp, 0.42, 1)
  const scanOpacity = 0.25 + 0.6 * smooth(range(lp, 0.2, 0.55)) * (1 - 0.4 * swallow)

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 flex items-center justify-center">
        <div className="grid w-[94%] max-w-5xl grid-cols-4 gap-3 sm:grid-cols-6 sm:gap-4">
          {SHATTER_CARDS.map((c) => {
            const local = smooth(clamp01((lp - 0.12 - c.delay * 0.24) / 0.42))
            const scale = 1 - 0.32 * local - 0.38 * swallow
            const opacity = (1 - 0.96 * swallow) * (1 - 0.12 * local)
            return (
              <div
                key={c.id}
                className="aspect-[4/3] overflow-hidden rounded-lg border border-white/15 bg-white/[0.04] p-1.5 shadow-lg will-change-transform sm:rounded-xl sm:p-2"
                style={{
                  opacity,
                  transform: `translate3d(${(c.dx * local * 240).toFixed(1)}px, ${(c.dy * local * 190).toFixed(1)}px, 0) rotate(${(c.rot * local).toFixed(1)}deg) scale(${scale.toFixed(3)})`,
                }}
              >
                <div
                  className="relative h-[68%] overflow-hidden rounded sm:rounded-md"
                  style={{ background: `linear-gradient(135deg, hsl(${c.hue} 62% 42%), hsl(${c.hue + 38} 68% 20%))` }}
                >
                  {c.shape === 'circle' ? (
                    <span className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/25 sm:h-12 sm:w-12" />
                  ) : (
                    <span className="absolute left-1/2 top-1/2 h-2.5 w-12 -translate-x-1/2 -translate-y-1/2 rotate-[-22deg] rounded-full bg-white/25 sm:h-3 sm:w-16" />
                  )}
                </div>
                <div className="mt-1.5 h-1 w-3/4 rounded-full bg-white/20 sm:mt-2" />
                <div className="mt-1 h-1 w-1/2 rounded-full bg-white/10" />
              </div>
            )
          })}
        </div>
      </div>

      {/* AI 生成光流横扫 */}
      <div
        className="absolute inset-[-15%] mix-blend-screen"
        style={{
          background:
            'linear-gradient(115deg, transparent 36%, rgba(99,102,241,0.34) 45%, rgba(56,189,248,0.42) 50%, rgba(217,70,239,0.30) 56%, transparent 66%)',
          transform: `translate3d(${lerp(-75, 75, sweep).toFixed(2)}%, 0, 0)`,
          opacity: smooth(range(lp, 0.38, 0.62)),
        }}
      />
      <div className="an-scan absolute inset-0" style={{ opacity: scanOpacity }} />
      <div className="absolute inset-0 bg-[radial-gradient(58%_50%_at_50%_50%,rgba(3,4,10,0.9)_0%,rgba(3,4,10,0.76)_55%,rgba(3,4,10,0.45)_100%)]" />
    </div>
  )
}

/** 第三幕背景：抽象光源 / 光球逐渐出现并变亮 */
function AmplifierOrb({ lp }: { lp: number }) {
  const appear = smooth(range(lp, 0.0, 0.5))
  const scale = lerp(0.58, 1.06, smooth(range(lp, 0, 0.8)))
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
      <div
        className="relative h-[min(88vw,680px)] w-[min(88vw,680px)]"
        style={{ opacity: lerp(0.22, 1, appear), transform: `scale(${scale.toFixed(3)})` }}
      >
        <div className="an-breathe absolute inset-0 rounded-full bg-[radial-gradient(circle,rgba(110,180,255,0.34)_0%,rgba(90,110,255,0.14)_40%,transparent_68%)]" />
        <div className="absolute inset-[14%] rounded-full bg-[radial-gradient(circle_at_38%_32%,rgba(255,255,255,0.95)_0%,rgba(214,238,255,0.7)_16%,rgba(96,170,255,0.38)_42%,rgba(44,82,196,0.14)_62%,transparent_71%)] blur-[2px]" />
        <div
          className="an-orbit absolute inset-[9%] rounded-full opacity-55"
          style={{
            background: 'conic-gradient(from 0deg, transparent 0deg, rgba(150,210,255,0.45) 55deg, transparent 120deg, transparent 200deg, rgba(165,140,255,0.4) 270deg, transparent 330deg)',
            maskImage: 'radial-gradient(circle, transparent 62%, black 63%, black 68%, transparent 69%)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 62%, black 63%, black 68%, transparent 69%)',
          }}
        />
        <div
          className="an-orbit-rev absolute inset-[2%] rounded-full opacity-40"
          style={{
            background: 'conic-gradient(from 40deg, transparent 0deg, rgba(255,255,255,0.5) 40deg, transparent 95deg, transparent 220deg, rgba(120,200,255,0.35) 275deg, transparent 340deg)',
            maskImage: 'radial-gradient(circle, transparent 76%, black 77%, black 79%, transparent 80%)',
            WebkitMaskImage: 'radial-gradient(circle, transparent 76%, black 77%, black 79%, transparent 80%)',
          }}
        />
      </div>
    </div>
  )
}

function buildSceneVisibility(p: number) {
  const alphas = [0, 0, 0, 0, 0]
  for (let k = 1; k < 5; k++) {
    const b = SCENE_BOUNDS.starts[k]
    if (p >= b - CROSSFADE_HALF && p < b + CROSSFADE_HALF) {
      const u = smooth((p - (b - CROSSFADE_HALF)) / (2 * CROSSFADE_HALF))
      alphas[k - 1] = 1 - u
      alphas[k] = u
      const active = u >= 0.5 ? k : k - 1
      return { alphas, active }
    }
  }
  let active = 0
  for (let i = 0; i < 5; i++) {
    if (p >= SCENE_BOUNDS.starts[i]) active = i
  }
  alphas[active] = 1
  return { alphas, active }
}

function sceneLocalProgress(index: number, p: number): number {
  return clamp01((p - SCENE_BOUNDS.starts[index]) / (SCENE_BOUNDS.ends[index] - SCENE_BOUNDS.starts[index]))
}

/** 通用 3 段 beat 窗口：02 / 03 / 04 幕复用 */
const BEAT_WINDOWS = [
  { start: 0, end: 0.35, fadeIn: 0.025, fadeOut: 0.06 },
  { start: 0.35, end: 0.68, fadeIn: 0.06, fadeOut: 0.06 },
  { start: 0.68, end: 1.0, fadeIn: 0.06, fadeOut: 0.06 },
] as const

/** 第四幕爱因斯坦卡片 hover：插画浮现于画面左侧背景，下半部分渐隐 */
function EinsteinBackdrop({ visible, fixed = false }: { visible: boolean; fixed?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none flex items-center justify-start',
        fixed ? 'fixed inset-0 z-[5]' : 'absolute inset-0 z-0',
      )}
    >
      <div className="relative ml-0 w-[48vw] max-w-[210px] sm:ml-2 sm:w-[min(36vw,410px)] sm:max-w-none lg:ml-5 lg:w-[min(32vw,460px)]">
        {/* 暖色环境光晕 */}
        <div
          className="absolute inset-[-10%] rounded-full bg-[radial-gradient(closest-side,rgba(251,191,36,0.22),rgba(251,191,36,0.06)_55%,transparent_100%)] transition-opacity duration-1000"
          style={{ opacity: visible ? 1 : 0 }}
        />
        <img
          src={einsteinMascotUrl}
          alt=""
          draggable={false}
          className="an-einstein-fade relative block h-auto w-full select-none transition-all duration-[850ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            opacity: visible ? 0.96 : 0,
            transform: visible ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(-36px, 26px, 0) scale(0.95)',
            filter: visible ? 'blur(0px)' : 'blur(10px)',
          }}
        />
      </div>
    </div>
  )
}

/** 第五幕 SCENE 05「真正的大师」：易大师角色挥剑立于右侧背景，下半渐隐，随滚动渐显/渐隐 */
function MasterBackdrop({ lp }: { lp: number }) {
  const inT = smooth(range(lp, 0.03, 0.34))
  const outT = 1 - smooth(range(lp, 0.82, 0.97))
  const vis = inT * outT
  const driftX = lerp(26, -26, lp)
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 flex items-center justify-end overflow-hidden">
      <div className="relative mr-[-16%] w-[min(88vw,380px)] sm:mr-[-4%] sm:w-[min(56vw,560px)] lg:mr-[-1%] lg:w-[min(44vw,640px)]">
        {/* 剑气黄绿环境光晕 */}
        <div
          className="absolute inset-[-14%] rounded-full bg-[radial-gradient(closest-side,rgba(190,242,100,0.18),rgba(52,211,153,0.09)_52%,transparent_100%)]"
          style={{ opacity: vis }}
        />
        <div
          className="will-change-transform"
          style={{
            transform: `translate3d(${(lerp(70, 0, inT) + driftX).toFixed(1)}px, ${lerp(48, 0, inT).toFixed(1)}px, 0) scale(${lerp(0.9, 1, inT).toFixed(3)})`,
          }}
        >
          <img
            src={masterYiSwordUrl}
            alt=""
            draggable={false}
            className="an-master-fade relative block h-auto w-full select-none"
            style={{
              opacity: vis * 0.95,
              filter: `blur(${lerp(12, 0, inT).toFixed(2)}px) drop-shadow(0 18px 40px rgba(0,0,0,0.45))`,
            }}
          />
        </div>
      </div>
    </div>
  )
}

function renderSceneStage(
  index: number,
  scene: NarrativeSceneCopy,
  lp: number,
  alpha: number,
  einstein?: EinsteinControl,
): ReactNode {
  let body: ReactNode = null

  if (index === 0) {
    // 进场即第一模块：正文在 lp=0 时直接可见，随滚动做轻微上浮完成落定
    const t1 = smooth(range(lp, -0.16, 0.08))
    const t2 = smooth(range(lp, -0.04, 0.26))
    const drift = lerp(0, -18, range(lp, 0.72, 1))
    body = (
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center px-5 text-center" style={{ transform: `translate3d(0, ${drift.toFixed(1)}px, 0)` }}>
        <div
          style={{
            opacity: t1,
            filter: `blur(${lerp(12, 0, t1).toFixed(2)}px)`,
            transform: `translate3d(0, ${lerp(20, 0, t1).toFixed(1)}px, 0)`,
          }}
        >
          <h2 className="bg-gradient-to-b from-white via-white/95 to-white/60 bg-clip-text text-[32px] font-semibold leading-[1.25] tracking-tight text-transparent sm:text-6xl">
            {scene.beats[0].blocks[0].kind === 'quote' ? scene.beats[0].blocks[0].text : ''}
          </h2>
        </div>
        {scene.subtitle && (
          <p
            className="mt-7 text-base tracking-wide text-white/50 sm:mt-9 sm:text-xl"
            style={{ opacity: t2, transform: `translate3d(0, ${lerp(14, 0, t2).toFixed(1)}px, 0)` }}
          >
            {scene.subtitle}
          </p>
        )}
      </div>
    )
  } else if (index === 4) {
    const bigIn = smooth(range(lp, 0.06, 0.3))
    const bigOut = 1 - smooth(range(lp, 0.73, 0.83))
    const bigOpacity = bigIn * bigOut
    const smallOut = 1 - smooth(range(lp, 0.75, 0.84))
    const finalIn = smooth(range(lp, 0.85, 0.97))
    const smallBlocks = scene.beats[1].blocks
    body = (
      <div className="relative z-10 mx-auto flex w-full max-w-4xl flex-col items-center px-5 text-center">
        <p
          className="text-balance bg-gradient-to-b from-white to-white/85 bg-clip-text text-[25px] font-semibold leading-[1.4] tracking-tight text-transparent drop-shadow-[0_3px_20px_rgba(3,4,10,0.95)] sm:text-5xl"
          style={{
            opacity: bigOpacity,
            visibility: bigOpacity > 0.004 ? 'visible' : 'hidden',
            transform: `translate3d(0, ${lerp(18, -10, range(lp, 0.06, 0.83)).toFixed(1)}px, 0)`,
          }}
        >
          {scene.beats[0].blocks[0].kind === 'quote' ? scene.beats[0].blocks[0].text : ''}
        </p>
        <div className="mt-8 flex max-w-2xl flex-col items-center gap-3 sm:mt-10 sm:gap-3.5" style={{ opacity: smallOut > 0.004 ? 1 : 0 }}>
          {smallBlocks.map((block, i) => {
            const itemIn = smooth(range(lp, 0.38 + i * 0.05, 0.48 + i * 0.05))
            const opacity = itemIn * smallOut
            return (
              <div
                key={i}
                className={cn(
                  'leading-[1.85]',
                  block.kind === 'lead' ? 'text-base font-medium text-white/90 drop-shadow-[0_2px_12px_rgba(3,4,10,0.95)] sm:text-lg' : 'text-sm text-white/70 drop-shadow-[0_2px_10px_rgba(3,4,10,0.95)] sm:text-base',
                )}
                style={{ opacity, transform: `translate3d(0, ${lerp(14, 0, itemIn).toFixed(1)}px, 0)` }}
              >
                {'text' in block ? block.text : null}
              </div>
            )
          })}
        </div>
        {scene.beats[2].blocks[0].kind === 'quote' && (
          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-5"
            style={{
              opacity: finalIn,
              visibility: finalIn > 0.004 ? 'visible' : 'hidden',
              transform: `translate3d(0, -50%, 0) scale(${lerp(0.95, 1, finalIn).toFixed(3)})`,
            }}
          >
            <p className="bg-gradient-to-r from-sky-200 via-white to-indigo-200 bg-clip-text text-3xl font-semibold tracking-[0.06em] text-transparent drop-shadow-[0_0_35px_rgba(125,211,252,0.35)] sm:text-6xl">
              {scene.beats[2].blocks[0].text}
            </p>
          </div>
        )}
      </div>
    )
  } else {
    const beats = scene.beats.slice(0, 3)
    body = (
      <div className="relative z-10 h-full w-full">
        {beats.map((beat, bi) => {
          const w = BEAT_WINDOWS[bi]
          const isLast = bi === beats.length - 1
          const st = beatStyle(lp, w.start, w.end, w.fadeIn, w.fadeOut, isLast)
          const isWide = beat.blocks.some((b) => b.kind === 'pair' || b.kind === 'triad')
          return (
            <div
              key={bi}
              aria-hidden={st.opacity < 0.5}
              className="absolute inset-0 flex items-center justify-center px-5 pb-16 pt-16 sm:px-6 sm:pb-10 sm:pt-16"
              style={{ visibility: st.visibility }}
            >
              <div
                className={cn(
                  'relative isolate flex w-full flex-col items-center gap-3.5 text-center will-change-transform sm:gap-5',
                  isWide ? 'max-w-4xl' : 'max-w-2xl',
                )}
                style={{ opacity: st.opacity, transform: st.transform }}
              >
                {index === 2 && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute -inset-x-8 -inset-y-10 -z-10 rounded-full bg-[radial-gradient(closest-side,rgba(3,4,10,0.78)_0%,rgba(3,4,10,0.55)_62%,transparent_100%)]"
                  />
                )}
                {beat.blocks.map((block, i) =>
                  renderBlock(block, i, index === 3 && bi === 0 ? einstein : undefined),
                )}
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  const beat0Visible = beatStyle(lp, BEAT_WINDOWS[0].start, BEAT_WINDOWS[0].end, BEAT_WINDOWS[0].fadeIn, BEAT_WINDOWS[0].fadeOut, false).opacity > 0.5

  return (
    <div
      className="absolute inset-0 flex items-center justify-center pb-16 pt-16 sm:pb-10 sm:pt-16"
      style={{ opacity: alpha, visibility: alpha > 0.003 ? 'visible' : 'hidden', pointerEvents: alpha > 0.6 ? 'auto' : 'none' }}
      aria-hidden={alpha < 0.5}
    >
      {index === 1 && <CollapseField lp={lp} />}
      {index === 2 && <AmplifierOrb lp={lp} />}
      {index === 2 && scene.sideJoke && (
        <div className="pointer-events-none absolute bottom-20 right-5 z-20 rotate-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-right backdrop-blur-sm sm:bottom-24 sm:right-10 lg:bottom-24 lg:right-16">
          <p className="text-xs font-medium text-white/55 sm:text-sm">{scene.sideJoke.text}</p>
          <p className="mt-0.5 font-mono text-[9px] tracking-widest text-white/30 sm:text-[10px]">{scene.sideJoke.note}</p>
        </div>
      )}
      {index === 3 && <EinsteinBackdrop visible={Boolean(einstein?.active) && beat0Visible} />}
      {index === 4 && <MasterBackdrop lp={lp} />}
      {body}
    </div>
  )
}

/** 减少动效模式：五幕全文顺序静态排版 */
function NarrativeStatic({
  copy,
  einstein,
}: {
  copy: ReturnType<typeof getNarrativeCopy>
  einstein?: EinsteinControl
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-24 px-5 py-16 sm:px-6">
      {einstein && <EinsteinBackdrop visible={einstein.active} fixed />}
      {copy.scenes.map((scene, si) => (
        <article key={scene.code} className="space-y-6">
          <SceneHeader scene={scene} index={si} />
          {si === 4 && (
            <img src={masterYiSwordUrl} alt="" draggable={false} className="an-master-fade mx-auto block h-auto w-full max-w-md select-none" />
          )}
          {si === 0 ? (
            <div className="space-y-5 text-center">
              {scene.beats[0].blocks.map((b, i) => renderBlock(b, i))}
              {scene.subtitle && <p className="text-base text-white/50 sm:text-lg">{scene.subtitle}</p>}
            </div>
          ) : si === 4 ? (
            <div className="space-y-6 text-center">
              {scene.beats[0].blocks.map((b, i) => renderBlock(b, i))}
              {scene.beats[1].blocks.map((b, i) => renderBlock(b, i + 10))}
              {scene.beats[2].blocks.map((b, i) => renderBlock(b, i + 20))}
            </div>
          ) : (
            scene.beats.map((beat, bi) => (
              <div key={bi} className="space-y-4 text-center">
                {beat.blocks.map((b, i) => renderBlock(b, bi * 10 + i, einstein && si === 3 && bi === 0 ? einstein : undefined))}
              </div>
            ))
          )}
        </article>
      ))}
    </div>
  )
}

export function AnnualNarrative() {
  const { locale } = useLocale()
  const copy = useMemo(() => getNarrativeCopy(locale), [locale])
  const reducedMotion = usePrefersReducedMotion()

  const trackRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState(0)
  // AppShell 顶栏桌面 56px、移动端含语言切换器次行约 88px → 动态测量，避免遮挡 SCENE 标签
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
      const rect = track.getBoundingClientRect()
      const trackTopAbs = rect.top + window.scrollY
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

  const jumpToScene = useCallback((index: number) => {
    const track = trackRef.current
    const stage = stageRef.current
    if (!track || !stage) return
    const headerEl = document.querySelector('header')
    const hh = headerEl ? headerEl.getBoundingClientRect().height : 56
    const trackTopAbs = track.getBoundingClientRect().top + window.scrollY
    const stageH = Math.max(120, window.innerHeight - hh)
    const distance = track.offsetHeight - stageH
    const target = SCENE_BOUNDS.starts[index] + 0.012
    window.scrollTo({ top: trackTopAbs - hh + target * distance, behavior: 'smooth' })
  }, [])

  const { alphas, active } = buildSceneVisibility(progress)
  const [einsteinHover, setEinsteinHover] = useState(false)
  useEffect(() => {
    if (active !== 3 && einsteinHover) setEinsteinHover(false)
  }, [active, einsteinHover])
  const einsteinControl = useMemo<EinsteinControl>(
    () => ({ active: einsteinHover, onChange: setEinsteinHover }),
    [einsteinHover],
  )
  const activeScene = copy.scenes[active]

  return (
    <section aria-label={copy.regionLabel} className="annual-narrative relative mt-2 sm:mt-4">
      <style>{NARRATIVE_CSS}</style>

      {!reducedMotion && (
        <div className="flex items-center justify-center px-5 pb-6 pt-2 text-center sm:pb-8">
          <span className="h-px w-10 bg-gradient-to-r from-transparent to-white/20 sm:w-16" aria-hidden="true" />
          <h2 className="mx-4 text-sm font-medium tracking-[0.12em] text-white/55 sm:text-base">{copy.topic}</h2>
          <span className="h-px w-10 bg-gradient-to-l from-transparent to-white/20 sm:w-16" aria-hidden="true" />
        </div>
      )}
      {reducedMotion && (
        <h2 className="px-5 pt-6 text-center text-xl font-semibold text-white sm:text-2xl">{copy.topic}</h2>
      )}

      {reducedMotion ? (
        <NarrativeStatic copy={copy} einstein={einsteinControl} />
      ) : (
        <div ref={trackRef} className="relative" style={{ height: `${TOTAL_VH}vh` }}>
          <div
            ref={stageRef}
            className="sticky w-full overflow-hidden bg-transparent"
            style={{ top: `${headerH}px`, height: `calc(100svh - ${headerH}px)` }}
          >
            {/* 幕间环境光过渡 */}
            {AMBIENT_COLORS.map((bg, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 transition-opacity duration-150"
                style={{ background: bg, opacity: alphas[i] }}
              />
            ))}

            {/* 顶部 SCENE 标签 + 总进度线 */}
            <div className="absolute inset-x-0 top-0 z-20 mx-auto max-w-6xl px-5 pt-5 sm:px-8 sm:pt-6">
              <div className="flex items-center justify-between">
                <div className="relative h-4 w-64 sm:w-80">
                  {copy.scenes.map((s, i) => (
                    <div
                      key={s.code}
                      className="absolute inset-0 flex items-center gap-2.5 font-mono text-[11px] tracking-[0.2em] sm:text-xs"
                      style={{ opacity: alphas[i], visibility: alphas[i] > 0.5 ? 'visible' : 'hidden' }}
                    >
                      <span className="font-medium text-white/80">{s.code}</span>
                      <span className="text-white/25">·</span>
                      <span className="text-white/45">{s.label}</span>
                    </div>
                  ))}
                </div>
                <div className="font-mono text-[11px] tracking-[0.2em] text-white/35">
                  {activeScene.code.slice(-2)} <span className="text-white/20">/ 05</span>
                </div>
              </div>
              <div className="mt-3 h-px w-full bg-white/[0.07]">
                <div
                  className="h-full origin-left bg-gradient-to-r from-white/35 via-sky-300/70 to-indigo-300/80"
                  style={{ transform: `scaleX(${progress.toFixed(4)})` }}
                />
              </div>
            </div>

            {/* 五幕舞台 */}
            <div className="relative h-full w-full">
              {copy.scenes.map((scene, i) =>
                alphas[i] > 0.002 ? (
                  <div key={scene.code} className="absolute inset-0">
                    {renderSceneStage(i, scene, sceneLocalProgress(i, progress), alphas[i], einsteinControl)}
                  </div>
                ) : null,
              )}
            </div>

            {/* 右侧幕间快速跳转点（桌面宽屏可见） */}
            <div className="absolute right-5 top-1/2 z-20 hidden -translate-y-1/2 flex-col gap-3 xl:flex">
              {copy.scenes.map((s, i) => (
                <button
                  key={s.code}
                  type="button"
                  onClick={() => jumpToScene(i)}
                  aria-label={`${s.code} · ${s.label}`}
                  className="group flex items-center justify-end py-1 focus:outline-none"
                >
                  <span
                    className={cn(
                      'block rounded-full transition-all duration-300',
                      active === i ? 'h-5 w-1 bg-white/80' : 'h-1.5 w-1 bg-white/25 group-hover:bg-white/50',
                    )}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 屏幕阅读器顺序全文（减少动效模式下页面已是顺序静态全文，避免重复） */}
      {!reducedMotion && (
        <div className="sr-only">
          <p>{copy.topic}</p>
          <NarrativeStatic copy={copy} />
        </div>
      )}
    </section>
  )
}
