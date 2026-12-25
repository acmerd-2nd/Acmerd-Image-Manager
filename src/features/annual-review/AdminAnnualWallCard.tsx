import { useCallback, useEffect, useState } from 'react'
import { Check, Layers } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/spinner'
import { cn } from '@/lib/utils'
import {
  getAdminWallCollectionIds,
  listWallCollectionCandidates,
  saveAdminWallCollectionIds,
  type WallCollectionCandidate,
} from './api'
import { ANNUAL_WALL_MAX_COLLECTIONS } from './config'
import { useAnnualReviewText } from './useAnnualReviewText'

/**
 * 后台「年度总结 · 作品墙资产集」勾选卡（挂在 AdminDashboardPage、球体选品卡下方）。
 * 勾选结果保存到 site_settings.annual_review_wall_collection_ids（UUID 数组 JSON 字符串）；
 * 前台长按球体 3 秒炸开后展示所选资产集内每件已发布资产的每张图片。
 */
export function AdminAnnualWallCard() {
  const text = useAnnualReviewText()
  const [candidates, setCandidates] = useState<WallCollectionCandidate[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    Promise.all([listWallCollectionCandidates(), getAdminWallCollectionIds()])
      .then(([cands, saved]) => {
        if (cancelled) return
        const validIds = new Set(cands.map((c) => c.id))
        setCandidates(cands)
        setSelected(saved.filter((id) => validIds.has(id)))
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

  const toggle = (id: string) => {
    setError(null)
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= ANNUAL_WALL_MAX_COLLECTIONS) {
        setError(text.adminLimit.replace('{n}', String(ANNUAL_WALL_MAX_COLLECTIONS)))
        return prev
      }
      return [...prev, id]
    })
  }

  const persist = async (ids: string[]) => {
    setSaving(true)
    setError(null)
    try {
      await saveAdminWallCollectionIds(ids)
      setSelected(ids)
      flash(text.adminSaved)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const statusLabel = (status: string) =>
    status === 'published'
      ? text.adminWallStatusPublished
      : status === 'archived'
        ? text.adminWallStatusArchived
        : text.adminWallStatusDraft

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {text.adminWallTitle}
          <span className="rounded-full border bg-accent/60 px-2.5 py-0.5 text-[11px] font-normal text-muted-foreground">
            {text.adminSelected.replace('{n}', String(selected.length))}
          </span>
        </CardTitle>
        <CardDescription>{text.adminWallDesc}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
            <Spinner className="h-4 w-4" />
          </div>
        ) : candidates && candidates.length === 0 && !error ? (
          <p className="text-sm text-muted-foreground">{text.adminWallEmpty}</p>
        ) : (
          <div className="grid max-h-[360px] grid-cols-1 gap-3 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
            {(candidates ?? []).map((col) => {
              const isSelected = selected.includes(col.id)
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => toggle(col.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'flex items-center gap-3 rounded-lg border bg-card p-3 text-left transition',
                    isSelected ? 'ring-2 ring-primary' : 'hover:border-foreground/30',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center rounded border',
                      isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background',
                    )}
                    aria-hidden="true"
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{col.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      /{col.slug} · {col.publishedAssets}/{col.totalAssets} 已发布资产
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2 py-0.5 text-[11px]',
                      col.status === 'published'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : col.status === 'archived'
                          ? 'bg-zinc-500/15 text-zinc-500'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
                    )}
                  >
                    {statusLabel(col.status)}
                  </span>
                </button>
              )
            })}
          </div>
        )}

        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={saving || loading} onClick={() => persist(selected)}>
            <Layers className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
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
