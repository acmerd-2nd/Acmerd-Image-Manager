import { NavLink } from 'react-router-dom'
import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ANNUAL_REVIEW_PATH } from './config'
import { useAnnualReviewText } from './useAnnualReviewText'

/** 桌面端顶栏「年度总结」入口（胶囊高亮，与普通文字导航区分） */
export function AnnualReviewNavLink() {
  const text = useAnnualReviewText()
  return (
    <NavLink
      to={ANNUAL_REVIEW_PATH}
      viewTransition
      className={({ isActive }) =>
        cn(
          'inline-flex items-center gap-1 rounded-full border border-border bg-accent/70 px-2.5 py-1 text-foreground transition-colors hover:bg-accent',
          isActive && 'ring-1 ring-ring',
        )
      }
    >
      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
      {text.navLabel}
    </NavLink>
  )
}
