import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { VISUAL_DIMENSIONS, VISUAL_INCREASE_PCT, VISUAL_SCORES, type EvolutionCopy } from './config'

export function ScoreModal({ open, onClose, copy }: { open: boolean; onClose: () => void; copy: EvolutionCopy }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const prevFocus = document.activeElement as HTMLElement | null
    const timer = window.setTimeout(() => closeRef.current?.focus(), 30)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKey)
      prevFocus?.focus?.()
    }
  }, [open, onClose])

  if (!open || typeof document === 'undefined') return null

  const pctStr = VISUAL_INCREASE_PCT.toFixed(1)

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6" role="presentation">
      {/* 遮罩 */}
      <div
        className="absolute inset-0 bg-[#020308]/75 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />
      {/* 磨砂玻璃面板 */}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="evolution-modal-title"
        className="relative z-10 max-h-[86svh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/20 bg-white/[0.09] p-6 text-white shadow-[0_30px_90px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-2xl sm:p-8"
      >
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-sky-400/20 blur-3xl" aria-hidden="true" />

        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.28em] text-sky-200/80">{copy.modalEyebrow}</p>
            <h3 id="evolution-modal-title" className="mt-2 text-xl font-semibold tracking-tight text-white sm:text-2xl">
              {copy.modalTitle}
            </h3>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={copy.closeLabel}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 text-white/80 transition hover:bg-white/20 hover:text-white focus:outline-none focus:ring-2 focus:ring-sky-300/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-6 flex items-end gap-3 rounded-2xl border border-white/10 bg-black/25 px-5 py-4">
          <span className="bg-gradient-to-br from-white via-sky-100 to-indigo-300 bg-clip-text text-5xl font-bold tracking-tight text-transparent">
            {pctStr}%
          </span>
          <span className="mb-1.5 rounded-full border border-sky-300/25 bg-sky-400/10 px-2.5 py-0.5 text-xs text-sky-100/85">
            {copy.modalBadge}
          </span>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-white/75">{copy.modalLead}</p>

        <div className="mt-6">
          <h4 className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">{copy.dimensionsTitle}</h4>
          <div className="mt-3 space-y-3">
            {VISUAL_DIMENSIONS.map((d) => (
              <div key={d.key}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-white/85">{copy.dimensions[d.key]}</span>
                  <span className="font-mono text-xs font-medium text-sky-200">{d.weight}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-400 to-indigo-300"
                    style={{ width: `${d.weight * 3.2}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <p className="text-xs text-white/60">{copy.pastMethod}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white/80">{VISUAL_SCORES.past.toFixed(1)}</p>
            <p className="mt-1 text-xs text-white/45">{copy.scoreUnit}</p>
          </div>
          <div className="rounded-2xl border border-sky-300/25 bg-sky-400/10 p-4">
            <p className="text-xs text-sky-100/80">{copy.currentMethod}</p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-white">{VISUAL_SCORES.current.toFixed(1)}</p>
            <p className="mt-1 text-xs text-sky-100/60">{copy.scoreUnit}</p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-white/10 bg-black/25 px-4 py-3 text-xs leading-relaxed text-white/80 sm:text-sm">
          <span className="mr-2 text-white/55">{copy.formulaLabel}：</span>
          <span className="font-mono">
            （{VISUAL_SCORES.current.toFixed(1)} − {VISUAL_SCORES.past.toFixed(1)}）÷ {VISUAL_SCORES.past.toFixed(1)} × 100% ≈{' '}
            {pctStr}%
          </span>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-white/50">{copy.noteLabel}</p>
      </div>
    </div>,
    document.body,
  )
}
