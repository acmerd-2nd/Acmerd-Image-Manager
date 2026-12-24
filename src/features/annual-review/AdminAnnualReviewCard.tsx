import { useCallback, useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/spinner'
import { cn } from '@/lib/utils'
import {
  getAdminSelectedSlugs,
  listSphereCandidates,
  saveAdminSelectedSlugs,
  type SphereWork,
} from './api'
import { ANNUAL_SPHERE_MAX_WORKS } from './config'
import { useAnnualReviewText } from './useAnnualReviewText'

/**
 * 后台「年度总结 · 球体作品」选品卡（挂在 AdminDashboardPage）。
 * 勾选已发布且带封面的作品 → 保存到 site_settings.annual_review_asset_slugs；
 * 不勾选（清空）→ /annual 球体自动展示最新已发布作品。
 * 自包含：自写 admin fetch，不入侵现有 PlatformSettings / i18n 字典，便于整模块移除。
 */
export function AdminAnnualReviewCard() {
  const text = useAnnualReviewText()
  const [candidates, setCandidates] = useState<SphereWork[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([listSphereCandidates(), getAdminSelectedSlugs()])
      .then(([cands, saved]) => {
        if (cancelled) return
        const available = new Set(cands.map((c) => c.slug))
        setCandidates(cands)
        setSelected(saved.filter((slug) => available.has(slug)).slice(0, ANNUAL_SPHERE_MAX_WORKS))
      })
      .catch((e) => {
        if (cancelled) return
        setCandidates([])
        setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const flash = useCallback((msg: string) => {
    setNotice(msg)
    window.setTimeout(() => setNotice(null), 2500)
  }, [])

  const toggle = (slug: string) => {
    setError(null)
    setSelected((prev) => {
      if (prev.includes(slug)) return prev.filter((s) => s !== slug)
      if (prev.length >= ANNUAL_SPHERE_MAX_WORKS) {
        setError(text.adminLimit.replace('{n}', String(ANNUAL_SPHERE_MAX_WORKS)))
        return prev
      }
      return [...prev, slug]
    })
  }

  const persist = async (slugs: string[]) => {
    setSaving(true)
    setError(null)
    try {
      await saveAdminSelectedSlugs(slugs)
      setSelected(slugs)
      flash(text.adminSaved)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {text.adminTitle}
          <span className="rounded-full border bg-accent/60 px-2.5 py-0.5 text-[11px] font-normal text-muted-foreground">
            {text.adminSelected.replace('{n}', String(selected.length))}
          </span>
        </CardTitle>
        <CardDescription>{text.adminDesc}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Spinner className="h-4 w-4" />
          </div>
        ) : candidates && candidates.length === 0 && !error ? (
          <p className="text-sm text-muted-foreground">{text.adminEmpty}</p>
        ) : (
          <>
            {selected.length === 0 && (
              <p className="rounded-md border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {text.adminDefaultNote}
              </p>
            )}
            <div className="grid max-h-[420px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-5">
              {(candidates ?? []).map((work) => {
                const isSelected = selected.includes(work.slug)
                return (
                  <button
                    key={work.id}
                    type="button"
                    onClick={() => toggle(work.slug)}
                    aria-pressed={isSelected}
                    className={cn(
                      'group relative overflow-hidden rounded-lg border bg-card text-left transition',
                      isSelected ? 'ring-2 ring-primary' : 'hover:border-foreground/30',
                    )}
                  >
                    <div className="aspect-[4/3] bg-muted">
                      <img
                        src={work.coverUrl}
                        alt={work.name}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="truncate px-2 py-1.5 text-xs">{work.name}</div>
                    <span
                      className={cn(
                        'absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full border',
                        isSelected
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border bg-background/85',
                      )}
                      aria-hidden="true"
                    >
                      {isSelected && <Check className="h-3 w-3" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={saving || loading} onClick={() => persist(selected)}>
            {saving ? text.adminSaving : text.adminSave}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={saving || loading || selected.length === 0}
            onClick={() => persist([])}
          >
            {text.adminReset}
          </Button>
          {notice && <span className="text-xs text-success">{notice}</span>}
        </div>
      </CardContent>
    </Card>
  )
}
