import { useEffect, useMemo, useState } from 'react'
import { useLocale } from '@/i18n'
import { getEvolutionCopy } from './config'
import { listEvolutionImages, type EvolutionImages } from './api'
import { StandardSystem } from './StandardSystem'
import { CaseStudySection } from '../case-study/CaseStudySection'
import { WorkflowEvolution } from './WorkflowEvolution'
import { ClosingMatrix } from './ClosingMatrix'

export function VisualEvolutionSection({ fallbackUrls = [] }: { fallbackUrls?: string[] }) {
  const { locale } = useLocale()
  const copy = useMemo(() => getEvolutionCopy(locale), [locale])
  const [loaded, setLoaded] = useState<EvolutionImages | null>(null)

  useEffect(() => {
    let alive = true
    listEvolutionImages()
      .then((res) => {
        if (alive) setLoaded(res)
      })
      .catch(() => {
        // 拉取失败时回落外层已加载的作品封面，绝不留白屏
      })
    return () => {
      alive = false
    }
  }, [])

  const images = useMemo<EvolutionImages>(() => {
    const fb = fallbackUrls.filter(Boolean)
    if (loaded && loaded.before.length + loaded.after.length + loaded.pool.length > 0) {
      return {
        before: loaded.before.length > 0 ? loaded.before : fb,
        after: loaded.after.length > 0 ? loaded.after : fb,
        pool: loaded.pool.length > 0 ? loaded.pool : fb,
      }
    }
    return {
      before: fb,
      after: fb,
      pool: fb,
    }
  }, [loaded, fallbackUrls])

  return (
    <section className="relative mt-24 w-full sm:mt-32" aria-labelledby="evolution-section-title">
      {/* 模块总标题 */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="relative overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-br from-indigo-500/[0.1] via-sky-500/[0.05] to-transparent px-6 py-10 sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-sky-400/15 blur-3xl" aria-hidden="true" />
          <p className="relative font-mono text-xs font-semibold tracking-[0.28em] text-sky-200/85 sm:text-sm">{copy.code}</p>
          <h2
            id="evolution-section-title"
            className="relative mt-4 text-3xl font-semibold tracking-tight text-white sm:text-5xl"
          >
            {copy.title}
          </h2>
          <p className="relative mt-4 max-w-2xl text-sm leading-relaxed text-white/60 sm:text-lg">{copy.subtitle}</p>
        </div>
      </div>

      <div className="mt-14 sm:mt-20">
        <StandardSystem images={{ pool: images.pool, before: images.before, after: images.after }} copy={copy} />
      </div>

      <CaseStudySection />

      <WorkflowEvolution locale={locale === 'en' ? 'en' : 'zh'} copy={copy} />

      <ClosingMatrix images={{ pool: images.pool }} copy={copy} />
    </section>
  )
}
