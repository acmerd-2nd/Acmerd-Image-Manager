import { useRef, useState, type PointerEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { githubThumbUrl } from '@/lib/image-source'
import { cn } from '@/lib/utils'
import {
  ANNUAL_BANNER_GITHUB_PATH,
  ANNUAL_BANNER_HEIGHT,
  ANNUAL_BANNER_WIDTH,
  ANNUAL_REVIEW_ENABLED,
  ANNUAL_REVIEW_HOME_PATHS,
  ANNUAL_REVIEW_PATH,
  ANNUAL_REVIEW_YEAR,
} from './config'
import { useAnnualReviewText } from './useAnnualReviewText'
import { AnnualAurora } from './AnnualAurora'

/**
 * 首页导航栏下方的年度总结横幅（2160×1440 → 3:2 自适应）。
 * - 图片走 GitHub 图床同源代理 /api/img（branding/ 前缀）：大陆可达 + 30 天强缓存。
 * - 图床尚未上传该素材 / 加载失败时，自动回落同比例渐变占位（不出现破图），
 *   素材上传到 ANNUAL_BANNER_GITHUB_PATH 后无需改代码即自动显示。
 * - 与 /annual 同源的流光背景（AnnualAurora variant="banner"）叠在图片之上，
 *   图片加载前后都有流动光线；光标 hover 有跟随聚光 + 图片放大 + 流光提亮 + 按钮位移。
 */
const SRCSET_WIDTHS = [640, 1080, 1600, 2000] as const
const BANNER_SRCSET = SRCSET_WIDTHS.map(
  (w) => `${githubThumbUrl(ANNUAL_BANNER_GITHUB_PATH, w, 85)} ${w}w`,
).join(', ')
const BANNER_FALLBACK_SRC = githubThumbUrl(ANNUAL_BANNER_GITHUB_PATH, 1600, 85)

export function AnnualReviewBanner() {
  const { pathname } = useLocation()
  const text = useAnnualReviewText()
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const frameRef = useRef<HTMLDivElement | null>(null)

  if (!ANNUAL_REVIEW_ENABLED) return null
  if (!ANNUAL_REVIEW_HOME_PATHS.includes(pathname)) return null

  // 光标位置写 CSS 变量供 .annual-banner-spotlight 使用，不触发 React 重渲染
  const handlePointerMove = (e: PointerEvent<HTMLAnchorElement>) => {
    const el = frameRef.current
    if (!el || e.pointerType === 'touch') return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    el.style.setProperty('--spot-x', `${x.toFixed(2)}%`)
    el.style.setProperty('--spot-y', `${y.toFixed(2)}%`)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6">
      <Link
        to={ANNUAL_REVIEW_PATH}
        viewTransition
        aria-label={text.bannerAria}
        onPointerMove={handlePointerMove}
        className="group block overflow-hidden rounded-2xl border bg-[#060814] shadow-sm transition-[box-shadow,border-color,transform] duration-300 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-xl hover:shadow-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div
          ref={frameRef}
          className="relative isolate w-full"
          style={{ aspectRatio: `${ANNUAL_BANNER_WIDTH} / ${ANNUAL_BANNER_HEIGHT}` }}
        >
          {/* 回落占位 / 加载前底色（同 3:2 比例，主题感知配色） */}
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-br from-primary via-primary/85 to-primary/60 px-6 text-center text-primary-foreground">
            <div className="text-xs font-semibold uppercase tracking-[0.35em] opacity-80">
              {ANNUAL_REVIEW_YEAR}
            </div>
            <div className="text-3xl font-bold tracking-tight sm:text-5xl">{text.bannerTitle}</div>
            <div className="max-w-md text-sm opacity-90 sm:text-base">{text.bannerSubtitle}</div>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-4 py-1.5 text-xs font-medium text-foreground transition-transform duration-300 group-hover:translate-x-1 sm:text-sm">
              {text.bannerCta}
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </div>

          {/* 实际横幅图片（加载成功后淡入；失败保持占位） */}
          {status !== 'failed' && (
            <img
              src={BANNER_FALLBACK_SRC}
              srcSet={BANNER_SRCSET}
              sizes="(min-width: 1280px) 1280px, 100vw"
              width={ANNUAL_BANNER_WIDTH}
              height={ANNUAL_BANNER_HEIGHT}
              alt={text.bannerAlt}
              decoding="async"
              onLoad={() => setStatus('loaded')}
              onError={() => setStatus('failed')}
              className={cn(
                'absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-500 ease-out group-hover:scale-[1.03]',
                status === 'loaded' ? 'opacity-100' : 'opacity-0',
              )}
            />
          )}

          {/* 流光叠加层（盖在图片上方，mix-blend screen；hover 时亮度略升） */}
          <AnnualAurora
            variant="banner"
            className="transition-[filter] duration-500 group-hover:brightness-125"
          />

          {/* 光标跟随聚光 */}
          <div className="annual-banner-spotlight" />
        </div>
      </Link>
    </div>
  )
}
