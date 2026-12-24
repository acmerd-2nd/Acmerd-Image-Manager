import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CalendarDays, ChevronDown, Compass, LogOut, Search, Sparkles, User } from 'lucide-react'
import {
  ANNUAL_REVIEW_ENABLED,
  ANNUAL_REVIEW_PATH,
  AnnualReviewBanner,
  AnnualReviewNavLink,
  useAnnualReviewText,
} from '@/features/annual-review'
import { useAuth } from '@/features/auth/AuthProvider'
import { getSiteSettings } from '@/features/settings/api'
import { brandLogoUrl } from '@/lib/image-source'
import { useLocale } from '@/i18n'
import { LocaleSwitch } from '@/components/LocaleSwitch'
import { ThemeToggle } from '@/components/ThemeToggle'
import { CreditsBadge } from '@/components/CreditsBadge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CardGridSkeleton } from '@/components/CardSkeleton'
import { BreadcrumbProvider, Breadcrumbs } from '@/components/Breadcrumbs'

export function AppShell() {
  const { session, isAdmin, signOut, avatarUrl } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { t } = useLocale()
  const annualText = useAnnualReviewText()
  // 年度总结页为整页黑底流光视觉：顶栏 / 移动底栏 / 页脚同步切到暗色（仅该路由生效）
  const annualPageActive = ANNUAL_REVIEW_ENABLED && pathname === ANNUAL_REVIEW_PATH
  const [scheduleEnabled, setScheduleEnabled] = useState(false)
  // V1.4 站点品牌（导航文字 + 浏览器标题 + Logo；读失败回落硬编码默认）
  const [brandText, setBrandText] = useState('AcmerdImage')
  const [brandLogoPath, setBrandLogoPath] = useState('')

  // V1.1 PC-3：排期导航显隐由 site_settings.schedule_navigation_enabled 控制（anon 可读）
  useEffect(() => {
    let cancelled = false
    getSiteSettings()
      .then((s) => {
        if (cancelled) return
        setScheduleEnabled(s.schedule_navigation_enabled)
        // V1.4：品牌设置（缺省回落硬编码默认，符合产品态）
        setBrandText(s.brand_text || 'AcmerdImage')
        setBrandLogoPath(s.brand_logo_path || '')
        document.title = s.brand_title || 'AcmerdImage'
      })
      .catch(() => {
        /* 读失败按隐藏处理（默认 false 语义） */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleSignOut = async () => {
    await signOut()
    navigate('/')
  }

  // /annual 顶栏折叠：默认收起；光标进入顶部热区展开，移出后延时自动收起。
  // 仅在 annualPageActive 时挂载监听；离开路由即恢复普通 sticky 顶栏。
  const [annualNavOpen, setAnnualNavOpen] = useState(false)
  const annualHeaderRef = useRef<HTMLElement | null>(null)
  const annualHideTimerRef = useRef<number | null>(null)

  const clearAnnualHideTimer = () => {
    if (annualHideTimerRef.current !== null) {
      window.clearTimeout(annualHideTimerRef.current)
      annualHideTimerRef.current = null
    }
  }
  const openAnnualNav = () => {
    clearAnnualHideTimer()
    setAnnualNavOpen(true)
  }
  const scheduleCloseAnnualNav = () => {
    clearAnnualHideTimer()
    annualHideTimerRef.current = window.setTimeout(() => {
      setAnnualNavOpen(false)
      annualHideTimerRef.current = null
    }, 450)
  }

  useEffect(() => {
    if (!annualPageActive) {
      setAnnualNavOpen(false)
      clearAnnualHideTimer()
      return
    }
    const onMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 28) {
        openAnnualNav()
        return
      }
      if (!annualNavOpen) return
      const bottom = annualHeaderRef.current?.getBoundingClientRect().bottom ?? 56
      if (e.clientY > bottom + 12) scheduleCloseAnnualNav()
      else clearAnnualHideTimer()
    }
    const onTouchMove = () => {
      // 触屏滚动时自动收起，避免悬浮顶栏长时间遮挡内容
      setAnnualNavOpen(false)
      clearAnnualHideTimer()
    }
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('touchmove', onTouchMove)
      clearAnnualHideTimer()
    }
  }, [annualPageActive, annualNavOpen])

  return (
    <BreadcrumbProvider>
      <div className="flex min-h-screen flex-col">
        <header
          ref={annualHeaderRef}
          onMouseEnter={annualPageActive ? openAnnualNav : undefined}
          onMouseLeave={annualPageActive ? scheduleCloseAnnualNav : undefined}
          onFocusCapture={annualPageActive ? openAnnualNav : undefined}
          onBlurCapture={
            annualPageActive
              ? (e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    scheduleCloseAnnualNav()
                  }
                }
              : undefined
          }
          className={cn(
            'border-b bg-background/95 backdrop-blur',
            annualPageActive
              ? cn(
                  'fixed inset-x-0 top-0 z-50 dark border-white/10 bg-[#04050c]/85 transition-transform duration-300 ease-out',
                  annualNavOpen ? 'translate-y-0' : '-translate-y-full',
                )
              : 'sticky top-0 z-40',
          )}
        >
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link to="/" viewTransition className="flex items-center gap-2">
              {brandLogoPath ? (
                <img src={brandLogoUrl(brandLogoPath)} alt={brandText} className="h-8 w-auto" />
              ) : (
                <span className="text-lg font-bold tracking-tight">{brandText}</span>
              )}
            </Link>
            <LocaleSwitch className="hidden sm:flex" />
            <nav className="hidden items-center gap-6 text-sm font-medium text-muted-foreground sm:flex">
              <NavLink to="/" end viewTransition className={({ isActive }) => cn(isActive && 'text-foreground')}>
                {t('nav.explore')}
              </NavLink>
              <NavLink to="/search" viewTransition className={({ isActive }) => cn(isActive && 'text-foreground')}>
                {t('nav.search')}
              </NavLink>
              {scheduleEnabled && (
                <NavLink
                  to="/schedule"
                  viewTransition
                  className={({ isActive }) => cn(isActive && 'text-foreground')}
                >
                  {t('nav.schedule')}
                </NavLink>
              )}
              {/* 年度总结（临时活动入口，移除方式见 features/annual-review/README.md） */}
              {ANNUAL_REVIEW_ENABLED && <AnnualReviewNavLink />}
              {isAdmin && (
                <NavLink
                  to="/admin"
                  viewTransition
                  className={({ isActive }) =>
                    cn('font-semibold text-foreground', isActive && 'underline')
                  }
                >
                  {t('nav.admin')}
                </NavLink>
              )}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle className="mr-1" />
            {session ? (
              <>
                <CreditsBadge />
                <Button asChild variant="ghost" size="sm">
                  <Link to="/profile" viewTransition className="flex items-center gap-1.5">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-border"
                      />
                    ) : (
                      <User className="h-4 w-4" />
                    )}
                    {t('nav.profile')}
                  </Link>
                </Button>
                <Button variant="ghost" size="sm" onClick={handleSignOut}>
                  <LogOut className="h-4 w-4" />
                  {t('nav.logout')}
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login" viewTransition>{t('nav.login')}</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/register" viewTransition>{t('nav.register')}</Link>
                </Button>
              </>
            )}
          </div>
        </div>
        {/* 移动端：切换器次级位置（桌面在品牌旁） */}
        <div className="flex justify-start px-4 pb-2 sm:hidden">
          <LocaleSwitch />
        </div>
      </header>

      {/* /annual 顶部唤出热区与轻提示（顶栏收起时显示；触屏点击 / 键盘回车也可展开） */}
      {annualPageActive && !annualNavOpen && (
        <div
          className="fixed inset-x-0 top-0 z-40 flex h-6 items-start justify-center"
          onMouseEnter={openAnnualNav}
          onClick={openAnnualNav}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') openAnnualNav()
          }}
          role="button"
          tabIndex={0}
          aria-label={annualText.navPeekHint}
        >
          <span className="pointer-events-none mt-1 inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-3 py-0.5 text-[10px] tracking-wide text-white/45 backdrop-blur">
            <ChevronDown className="h-3 w-3" aria-hidden="true" />
            {annualText.navPeekHint}
          </span>
        </div>
      )}

      {/* 年度总结横幅（仅首页 / /explore 导航栏下方展示） */}
      {ANNUAL_REVIEW_ENABLED && <AnnualReviewBanner />}

      <Breadcrumbs />

      <main className="vt-app-main flex-1 pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">
        <Suspense fallback={<div className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6"><CardGridSkeleton count={8} /></div>}>
          <Outlet />
        </Suspense>
      </main>

      {/* V1.9.0 P0-3 移动端底部导航（桌面顶栏已 hidden 的部分在手机上补齐可达性） */}
      <nav
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 flex items-stretch justify-around border-t bg-background/95 backdrop-blur sm:hidden',
          annualPageActive && 'dark border-white/10 bg-[#04050c]/90',
        )}
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label={t('nav.explore')}
      >
        {[
          { to: '/', end: true, icon: Compass, label: t('nav.explore') },
          { to: '/search', end: false, icon: Search, label: t('nav.search') },
          ...(scheduleEnabled ? [{ to: '/schedule', end: false, icon: CalendarDays, label: t('nav.schedule') }] : []),
          ...(ANNUAL_REVIEW_ENABLED
            ? [{ to: ANNUAL_REVIEW_PATH, end: false, icon: Sparkles, label: annualText.navLabel }]
            : []),
          session
            ? { to: '/profile', end: false, icon: User, label: t('nav.profile') }
            : { to: '/login', end: false, icon: User, label: t('nav.login') },
        ].map(({ to, end, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            viewTransition
            className={({ isActive }) =>
              cn(
                'flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground transition-colors',
                isActive && 'text-foreground',
              )
            }
          >
            <Icon className="h-5 w-5" />
            {label}
          </NavLink>
        ))}
      </nav>

      <footer className={cn('border-t py-6', annualPageActive && 'dark border-white/10 bg-[#03040a]')}>
        <div className="mx-auto w-full max-w-7xl px-4 text-center text-xs text-muted-foreground sm:px-6">
          {t('home.footerTagline')}
        </div>
      </footer>
      </div>
    </BreadcrumbProvider>
  )
}
