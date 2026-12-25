import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/spinner'
import { ArtworkSphere } from './ArtworkSphere'
import { loadWallResume, WALL_RESUME_MAX_AGE_MS } from './ArtworkWall'
import { listSphereWorks, type SphereWork } from './api'
import { ANNUAL_REVIEW_YEAR } from './config'
import { useAnnualReviewText } from './useAnnualReviewText'
import { useLocale } from '@/i18n'
import { YearGlassHero } from './YearGlassHero'
import { AnnualAurora } from './AnnualAurora'
import { EmojiSnow } from './EmojiSnow'

// 单独懒加载：确保序章、五幕叙事与视觉进化模块只打进年度页异步分包，不进首屏主包
const ToolmakersPrologue = lazy(() =>
  import('./ToolmakersPrologue').then((m) => ({ default: m.ToolmakersPrologue })),
)
const AnnualNarrative = lazy(() => import('./AnnualNarrative').then((m) => ({ default: m.AnnualNarrative })))
const VisualEvolutionSection = lazy(() =>
  import('./evolution/VisualEvolutionSection').then((m) => ({ default: m.VisualEvolutionSection })),
)
const NextChapterSection = lazy(() =>
  import('./NextChapterSection').then((m) => ({ default: m.NextChapterSection })),
)
const GamePortalSection = lazy(() =>
  import('./GamePortalSection').then((m) => ({ default: m.GamePortalSection })),
)

/**
 * 年度总结页（/annual）—— 整页黑底流光背景。
 * 第一模块：3D 玻璃年份字（正面 2026 / 背面 2027，可拖拽旋转、自动自转）+ 上下滚动标题。
 * 第二模块：年度作品 3D 球体（封面铺满球面、拖动旋转、点击进入既有作品页 /asset/{slug}）。
 * 整页始终使用暗色视觉（根节点带 .dark），移除说明见同目录 README.md。
 */
export function AnnualReviewPage() {
  const text = useAnnualReviewText()
  const { locale } = useLocale()
  const isEn = locale === 'en'
  const navigate = useNavigate()
  const location = useLocation()
  const navigationType = useNavigationType()
  const [works, setWorks] = useState<SphereWork[] | null>(null)
  const [failed, setFailed] = useState(false)
  const sphereSectionRef = useRef<HTMLElement | null>(null)

  // 从作品详情「BACK TO WORKS」返回（或浏览器后退 POP 且 30 分钟内有作品墙位置快照）→ 恢复展开的作品墙与各列偏移
  const [wallRestore] = useState<{ offsets?: number[] } | undefined>(() => {
    const explicit = Boolean((location.state as { restoreWall?: boolean } | null)?.restoreWall)
    const snapshot = loadWallResume()
    const popRestore =
      navigationType === 'POP' && snapshot !== null && Date.now() - snapshot.savedAt < WALL_RESUME_MAX_AGE_MS
    if (explicit || popRestore) return { offsets: snapshot?.offsets }
    return undefined
  })

  // 消费掉路由 state 中的 restoreWall 标记，避免后续前进/后退重复触发
  useEffect(() => {
    if ((location.state as { restoreWall?: boolean } | null)?.restoreWall) {
      navigate(location.pathname + location.search, { replace: true, state: null })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 恢复作品墙时把视野定位到作品墙区域（兼容上方懒加载叙事区块高度晚到的情况）
  useEffect(() => {
    if (!wallRestore) return
    const scrollToWall = () => {
      sphereSectionRef.current?.scrollIntoView({ block: 'center', behavior: 'auto' })
    }
    const raf = requestAnimationFrame(scrollToWall)
    const t1 = window.setTimeout(scrollToWall, 250)
    const t2 = window.setTimeout(scrollToWall, 900)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [wallRestore])

  useEffect(() => {
    let cancelled = false
    listSphereWorks()
      .then((rows) => {
        if (!cancelled) setWorks(rows)
      })
      .catch(() => {
        if (!cancelled) {
          setWorks([])
          setFailed(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  const openWork = useCallback(
    (work: SphereWork) => {
      navigate(`/asset/${work.slug}`)
    },
    [navigate],
  )

  const fallbackCovers = useMemo(() => (works ? works.map((w) => w.coverUrl) : []), [works])

  return (
    <div className="annual-page dark relative isolate -mb-[calc(3.5rem+env(safe-area-inset-bottom))] min-h-[calc(100vh-3.5rem)] w-full overflow-x-clip pb-[calc(3.5rem+env(safe-area-inset-bottom))] pt-[100px] text-white sm:mb-0 sm:pb-0 sm:pt-14">
      <AnnualAurora />
      <EmojiSnow />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-2 pt-5 sm:px-6 sm:pb-6 sm:pt-8">
        <YearGlassHero text={text} />
      </div>

      {/* 序章：PROLOGUE / THE TOOLMAKERS（人类与工具的演进史引子，随滚动点亮角色后切入 SCENE 01） */}
      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-3xl" aria-hidden="true" />}>
        <ToolmakersPrologue />
      </Suspense>

      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-3xl" aria-hidden="true" />}>
        <AnnualNarrative />
      </Suspense>

      {/* SCENE 05 → 作品球体的叙事过渡：把关于 AI 的抽象思考落回实际作品 */}
      <section
        className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-6 pt-20 text-center sm:pb-10 sm:pt-28"
        aria-label={isEn ? 'Back to the work' : '回到作品本身'}
      >
        <div
          className="pointer-events-none mx-auto mb-10 h-px w-40 bg-gradient-to-r from-transparent via-sky-300/35 to-transparent"
          aria-hidden="true"
        />
        <p className="font-mono text-[11px] tracking-[0.38em] text-sky-200/70 sm:text-xs">BACK TO THE WORK</p>
        <h2 className="mt-6 text-balance text-2xl font-semibold leading-snug tracking-tight text-white sm:text-4xl">
          {isEn
            ? 'Reflections on AI must ultimately return to the work itself.'
            : '关于 AI 的思考，最终还是要回到作品本身。'}
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-pretty text-sm leading-relaxed text-white/60 sm:text-base">
          {isEn
            ? 'This year, through new tools and new methods, I completed these real creative works.'
            : '这一年，我尝试用新的工具、新的方法，完成了这些实际的创作。'}
        </p>
        <p className="mt-8 bg-gradient-to-r from-sky-200 via-white to-amber-100 bg-clip-text text-lg font-semibold tracking-wide text-transparent sm:text-2xl">
          {isEn ? 'In the end, the work answers the question.' : '观点最终要由作品回答。'}
        </p>
      </section>

      <section
        ref={sphereSectionRef}
        className="relative z-10 mt-4 w-full sm:mt-12"
        aria-label={text.sphereTitle}
      >
        {works === null ? (
          <div className="flex h-[460px] items-center justify-center sm:h-[680px] lg:h-[820px]">
            <Spinner className="h-6 w-6 text-white/50" />
          </div>
        ) : failed || works.length === 0 ? null : (
          <ArtworkSphere
            works={works}
            text={text}
            onOpen={openWork}
            initialWallRestore={wallRestore}
          />
        )}
      </section>

      {/* 02 / VISUAL EVOLUTION：位于作品球体下方、页脚上方（懒加载，整目录可独立移除） */}
      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-3xl" aria-hidden="true" />}>
        <VisualEvolutionSection fallbackUrls={fallbackCovers} />
      </Suspense>

      {/* 终章：NEXT CHAPTER / 2027（全篇宣言式收尾，位于页脚上方） */}
      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-3xl" aria-hidden="true" />}>
        <NextChapterSection locale={locale} />
      </Suspense>

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 sm:px-6">
        <footer className="mt-16 flex flex-col items-center gap-5 pb-4 text-center sm:mt-20">
          <span className="text-xs tracking-[0.3em] text-white/30">{ANNUAL_REVIEW_YEAR}</span>
          <Button
            asChild
            variant="outline"
            className="border-white/15 bg-white/[0.04] text-white hover:bg-white/10 hover:text-white"
          >
            <Link to="/" viewTransition className="inline-flex items-center gap-1.5">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {text.backHome}
            </Link>
          </Button>
        </footer>
      </div>

      {/* 最底部彩蛋入口：3D 小游戏「紫禁城 · 寻图记」 */}
      <Suspense fallback={null}>
        <GamePortalSection />
      </Suspense>
    </div>
  )
}
