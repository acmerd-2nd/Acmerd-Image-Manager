import { cn } from '@/lib/utils'

/**
 * 黑底流光背景（纯 CSS，样式见 index.css "Annual Review" 区块）。
 * - variant="page"：/annual 整页背景（尺寸按 vw/vh 计算，覆盖全屏，默认不变）。
 * - variant="banner"：首页 3:2 横幅内的同款流光（尺寸改按容器 % 计算，
 *   光带更细、辉光不糊成一团，作为覆盖层叠在横幅图之上，pointer-events 穿透）。
 */
export function AnnualAurora({
  variant = 'page',
  className,
}: {
  variant?: 'page' | 'banner'
  className?: string
}) {
  return (
    <div
      className={cn('annual-aurora', variant === 'banner' && 'annual-aurora--banner', className)}
      aria-hidden="true"
    >
      <div className="annual-aurora__glow annual-aurora__glow--a" />
      <div className="annual-aurora__glow annual-aurora__glow--b" />
      <div className="annual-aurora__glow annual-aurora__glow--c" />
      <div className="annual-aurora__beam annual-aurora__beam--1" />
      <div className="annual-aurora__beam annual-aurora__beam--2" />
      <div className="annual-aurora__beam annual-aurora__beam--3" />
      <div className="annual-aurora__streak annual-aurora__streak--1" />
      <div className="annual-aurora__streak annual-aurora__streak--2" />
      <div className="annual-aurora__vignette" />
    </div>
  )
}
