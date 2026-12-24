import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/spinner'
import { ArtworkSphere } from './ArtworkSphere'
import { listSphereWorks, type SphereWork } from './api'
import { ANNUAL_REVIEW_YEAR } from './config'
import { useAnnualReviewText } from './useAnnualReviewText'
import { useLocale } from '@/i18n'
import { YearGlassHero } from './YearGlassHero'
import { AnnualAurora } from './AnnualAurora'
import { EmojiSnow } from './EmojiSnow'

// 单独懒加载：确保五幕叙事与视觉进化模块只打进年度页异步分包，不进首屏主包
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
  const navigate = useNavigate()
  const [works, setWorks] = useState<SphereWork[] | null>(null)
  const [failed, setFailed] = useState(false)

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

      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-3xl" aria-hidden="true" />}>
        <AnnualNarrative />
      </Suspense>

      <section className="relative z-10 mt-10 w-full sm:mt-14" aria-label={text.sphereTitle}>
        {works === null ? (
          <div className="flex h-[460px] items-center justify-center sm:h-[680px] lg:h-[820px]">
            <Spinner className="h-6 w-6 text-white/50" />
          </div>
        ) : failed || works.length === 0 ? null : (
          <ArtworkSphere works={works} text={text} onOpen={openWork} />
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
