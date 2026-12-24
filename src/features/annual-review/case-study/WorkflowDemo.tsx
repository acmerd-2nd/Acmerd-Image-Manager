import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, CheckCircle2, MousePointer2, Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LANGS, TRANSLATION_ROWS, type CaseStudyCopy } from './config'
import { clamp01, lerp, smooth } from '../evolution/hooks'

/** 可见时在 rAF 中推进秒表；不可见或切后台时暂停，省电且回到屏幕时状态连续 */
function useDemoClock(active: boolean): number {
  const [sec, setSec] = useState(0)
  const secRef = useRef(0)
  const hostRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const el = hostRef.current
    if (!el || !active) return
    let inView = true
    let raf = 0
    let last = performance.now()
    let acc = 0

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            inView = entries[0]?.isIntersecting ?? true
          })
        : null
    io?.observe(el)

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1)
      last = now
      if (inView && !document.hidden) {
        secRef.current += dt
        acc += dt
        // 约 30fps 更新 UI，足够顺滑且不空耗
        if (acc >= 0.033) {
          acc = 0
          setSec(secRef.current)
        }
      }
      raf = window.requestAnimationFrame(tick)
    }
    raf = window.requestAnimationFrame(tick)
    return () => {
      window.cancelAnimationFrame(raf)
      io?.disconnect()
    }
  }, [active])

  return sec
}

// ---------------- 通用小组件 ----------------

function WindowChrome({ title, tone = 'neutral', right }: { title: string; tone?: 'excel' | 'ps' | 'neutral'; right?: React.ReactNode }) {
  const bg = tone === 'excel' ? 'bg-emerald-950/80' : tone === 'ps' ? 'bg-[#2a2a30]' : 'bg-white/[0.06]'
  return (
    <div className={cn('flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5', bg)}>
      <div className="flex min-w-0 items-center gap-1.5">
        <span className="h-2 w-2 shrink-0 rounded-full bg-white/25" />
        <span className="truncate text-[10px] font-medium text-white/75 sm:text-[11px]">{title}</span>
      </div>
      {right}
    </div>
  )
}

/** 翻译表：窄屏只显示当前语言列 + 源语言列，sm 起显示全部 5 列 */
const KEY_LABELS_EN = ['Title', 'Sub', 'Spec 01', 'Tag']

function ExcelTable({
  copy,
  activeRow,
  activeLang,
  filledUpToRow,
}: {
  copy: CaseStudyCopy
  activeRow: number
  activeLang: number
  filledUpToRow?: number
}) {
  const isEn = localeIsEn(copy)
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#101914]/90">
      <WindowChrome
        title={copy.demo.excelTitle}
        tone="excel"
        right={<span className="font-mono text-[9px] text-emerald-300/70">xlsx</span>}
      />
      <div className="p-1.5">
        {/* 表头 */}
        <div className="grid grid-cols-[1.05fr_1.4fr] gap-1 sm:grid-cols-[1.15fr_repeat(5,1fr)]">
          <div className="truncate rounded bg-white/[0.05] px-1 py-1 text-[9px] font-semibold text-white/50">{isEn ? 'Layer' : '图层'}</div>
          {LANGS.map((l, ci) => {
            const shownMobile = ci === 0 || ci === activeLang
            return (
              <div
                key={l.code}
                className={cn(
                  'truncate rounded px-1 py-1 text-center font-mono text-[9px] font-semibold',
                  shownMobile ? 'block' : 'hidden sm:block',
                  ci === activeLang ? 'bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/50' : 'bg-white/[0.05] text-white/50',
                )}
              >
                {l.code}
              </div>
            )
          })}
        </div>
        {/* 数据行 */}
        {TRANSLATION_ROWS.map((row, ri) => {
          const isActive = ri === activeRow
          const isFilled = filledUpToRow !== undefined && ri < filledUpToRow
          return (
            <div key={row.key} className="mt-1 grid grid-cols-[1.05fr_1.4fr] gap-1 sm:grid-cols-[1.15fr_repeat(5,1fr)]">
              <div className={cn('truncate rounded px-1 py-1 text-[9px] sm:text-[10px]', isActive ? 'bg-emerald-500/20 font-medium text-emerald-100' : 'bg-white/[0.03] text-white/55')}>
                {isEn ? KEY_LABELS_EN[ri] : row.key}
              </div>
              {row.values.map((val, ci) => {
                const shownMobile = ci === 0 || ci === activeLang
                const isActiveCell = isActive && ci === activeLang
                return (
                  <div
                    key={ci}
                    title={val}
                    className={cn(
                      'truncate rounded px-1 py-1 font-mono text-[9px]',
                      shownMobile ? 'block' : 'hidden sm:block',
                      isActiveCell
                        ? 'bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/80'
                        : isFilled && ci === activeLang
                          ? 'bg-emerald-400/10 text-emerald-200/80'
                          : 'bg-white/[0.03] text-white/40',
                    )}
                  >
                    {val}
                  </div>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function PsLayers({
  copy,
  activeRow,
  textLang,
  progressRows,
}: {
  copy: CaseStudyCopy
  activeRow: number
  textLang: number
  /** 前 progressRows 行已写入 textLang 对应翻译，其余保持英文原文 */
  progressRows: number
}) {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#1d1d22]/95">
      <WindowChrome
        title={copy.demo.psTitle}
        tone="ps"
        right={<span className="rounded bg-[#31a8ff]/20 px-1 font-mono text-[9px] text-[#7cc8ff]">Ps</span>}
      />
      <div className="space-y-1 p-1.5">
        {TRANSLATION_ROWS.map((row, ri) => {
          const isActive = ri === activeRow
          const done = ri < progressRows
          const label = done ? row.values[textLang] : row.values[0]
          return (
            <div
              key={row.key}
              className={cn(
                'flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 transition-colors duration-150',
                isActive ? 'border-[#31a8ff]/70 bg-[#31a8ff]/15' : 'border-transparent bg-white/[0.03]',
              )}
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-gradient-to-br from-amber-300/40 to-sky-500/30 text-[10px] font-bold text-white/85">
                T
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-medium leading-tight text-white/85 sm:text-[11px]">{label}</div>
                <div className="truncate text-[9px] leading-tight text-white/35">文本图层 · {row.key}</div>
              </div>
              {done && <Check className="h-3 w-3 shrink-0 text-emerald-400" aria-hidden="true" />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------- 动画 1：Excel 与 PS 人工往返 ----------------

export function ManualDemo({ copy, active }: { copy: CaseStudyCopy; active: boolean }) {
  const sec = useDemoClock(active)
  // 每一轮 3.2s：去 Excel 复制 → 移光标到 PS 粘贴 → 切下一行
  const cycleLen = 3.2
  const cycleIdx = Math.floor(sec / cycleLen)
  const u = (sec % cycleLen) / cycleLen
  const activeRow = cycleIdx % TRANSLATION_ROWS.length

  // 光标归一化坐标（0–1）：Excel 单元格 ≈ (0.22, 0.58)，PS 图层面板 ≈ (0.78, 0.48)
  const moveAB = smooth(clamp01((u - 0.08) / 0.28))
  const moveBA = smooth(clamp01((u - 0.58) / 0.26))
  const forward = moveAB * (1 - moveBA)
  const cx = lerp(0.2, 0.76, forward)
  const cy = lerp(0.56, 0.5, forward) + Math.sin(u * Math.PI * 2) * 0.025
  const showCopyTag = u > 0.34 && u < 0.56
  const showPasteTag = u > 0.84 || u < 0.06

  const slowProgress = ((cycleIdx % 12) + activeRow / 4) / 12

  return (
    <div className="relative rounded-2xl border border-white/10 bg-white/[0.025] p-3 backdrop-blur-sm sm:p-4">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-200/90">
          <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
          {copy.demo.manualStatus}
        </span>
        <span className="rounded-full border border-amber-300/20 bg-amber-400/10 px-2 py-0.5 font-mono text-[10px] text-amber-200/85">LANG 1 / 5</span>
      </div>

      <div className="relative grid grid-cols-2 gap-2 sm:gap-2.5">
        <ExcelTable copy={copy} activeRow={activeRow} activeLang={0} />
        <PsLayers copy={copy} activeRow={activeRow} textLang={0} progressRows={activeRow} />

        {/* 模拟鼠标光标：在两窗口间反复移动 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute z-20 transition-none"
          style={{ left: `${(cx * 100).toFixed(2)}%`, top: `${(cy * 100).toFixed(2)}%`, transform: 'translate(-10%, -10%)' }}
        >
          <MousePointer2 className="h-5 w-5 fill-white text-black drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)] sm:h-6 sm:w-6" />
          {showCopyTag && (
            <span className="ml-4 -mt-1 block w-max rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-black shadow-lg">Ctrl+C</span>
          )}
          {showPasteTag && (
            <span className="ml-4 -mt-1 block w-max rounded bg-sky-400 px-1.5 py-0.5 font-mono text-[10px] font-bold text-black shadow-lg">Ctrl+V</span>
          )}
        </div>
      </div>

      <div className="mt-2.5">
        <div className="flex items-center justify-between text-[10px] text-white/45">
          <span>{copy.beforeDesc}</span>
          <span className="font-mono text-amber-200/70">{copy.demo.manualSwitch}</span>
        </div>
        <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/[0.07]">
          <div className="h-full rounded-full bg-gradient-to-r from-amber-500/60 to-amber-300/80" style={{ width: `${(slowProgress * 100).toFixed(1)}%` }} />
        </div>
      </div>
    </div>
  )
}

// ---------------- 动画 2：插件批量执行 + 五语依次点亮 ----------------

export function AutoDemo({ copy, active }: { copy: CaseStudyCopy; active: boolean }) {
  const sec = useDemoClock(active)
  // 10s 一轮：5 种语言，每种 2s；每种语言内 4 个图层依次点亮并写入译文
  const langSpan = 2
  const langIdx = Math.floor((sec % (langSpan * LANGS.length)) / langSpan)
  const langT = (sec % langSpan) / langSpan
  const writtenInLang = Math.min(TRANSLATION_ROWS.length, Math.floor(langT * (TRANSLATION_ROWS.length + 1)))
  const currentRow = langT < 0.8 ? Math.min(TRANSLATION_ROWS.length - 1, writtenInLang) : -1

  const totalCells = LANGS.length * TRANSLATION_ROWS.length
  const writtenCells = langIdx * TRANSLATION_ROWS.length + writtenInLang
  const pct = (writtenCells / totalCells) * 100

  return (
    <div className="relative overflow-hidden rounded-2xl border border-sky-300/20 bg-sky-500/[0.04] p-3 backdrop-blur-sm sm:p-4">
      <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-sky-400/15 blur-3xl" aria-hidden="true" />

      <div className="relative mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-100">
          <Sparkles className="h-3.5 w-3.5 text-sky-300" />
          {copy.demo.pluginName}
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-emerald-300" />
          {copy.demo.autoStatus}
        </span>
      </div>

      {/* 五国语言标签依次点亮 */}
      <div className="mb-3 grid grid-cols-5 gap-1.5 sm:gap-2">
        {LANGS.map((l, i) => {
          const isCurrent = i === langIdx
          const isDone = i < langIdx || (isCurrent && langT >= 0.95)
          return (
            <div
              key={l.code}
              className={cn(
                'flex flex-col items-center rounded-xl border py-1.5 transition-all duration-200',
                isCurrent
                  ? 'scale-[1.03] border-sky-300/70 bg-sky-400/20 shadow-[0_0_24px_rgba(56,189,248,0.35)]'
                  : isDone
                    ? 'border-emerald-400/35 bg-emerald-400/[0.08]'
                    : 'border-white/10 bg-white/[0.03]',
              )}
            >
              <span className={cn('font-mono text-xs font-bold sm:text-sm', isCurrent ? 'text-white' : isDone ? 'text-emerald-200' : 'text-white/40')}>
                {l.code}
              </span>
              <span className={cn('text-[9px] sm:text-[10px]', isCurrent ? 'text-sky-100' : isDone ? 'text-emerald-200/70' : 'text-white/30')}>
                {isDone ? '✓' : localeIsEn(copy) ? l.en : l.zh}
              </span>
            </div>
          )
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
        <ExcelTable copy={copy} activeRow={currentRow < 0 ? 0 : currentRow} activeLang={langIdx} filledUpToRow={writtenInLang} />
        {/* 图层文字实时切换为当前语言译文 */}
        <PsAutoLayers copy={copy} langIdx={langIdx} filledRows={writtenInLang} activeRow={currentRow} />
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between font-mono text-[10px] text-sky-200/75">
          <span>{LANGS[langIdx].code} · {writtenInLang}/{TRANSLATION_ROWS.length}</span>
          <span>{Math.round(pct)}%</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
          <div className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-emerald-300 transition-[width] duration-150" style={{ width: `${pct.toFixed(1)}%` }} />
        </div>
      </div>
    </div>
  )
}

function localeIsEn(copy: CaseStudyCopy): boolean {
  return copy.acts[0].tab === 'Past'
}

function PsAutoLayers({ copy, langIdx, filledRows, activeRow }: { copy: CaseStudyCopy; langIdx: number; filledRows: number; activeRow: number }) {
  const isEn = localeIsEn(copy)
  // 已写入及正在写入的行立即显示当前目标语言译文；尚未轮到的行保留上一轮语言
  const prevLang = (langIdx - 1 + LANGS.length) % LANGS.length
  const prevText = (ri: number) =>
    ri < filledRows || ri === activeRow ? TRANSLATION_ROWS[ri].values[langIdx] : TRANSLATION_ROWS[ri].values[prevLang]
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#1d1d22]/95">
      <WindowChrome
        title={copy.demo.psTitle}
        tone="ps"
        right={<span className="rounded bg-emerald-400/15 px-1.5 font-mono text-[9px] text-emerald-200">{LANGS[langIdx].code}</span>}
      />
      <div className="space-y-1 p-1.5">
        {TRANSLATION_ROWS.map((row, ri) => {
          const isWriting = ri === activeRow
          const isWritten = ri < filledRows
          return (
            <div
              key={row.key}
              className={cn(
                'flex items-center gap-1.5 rounded-lg border px-1.5 py-1.5 transition-all duration-150',
                isWriting
                  ? 'border-sky-300/80 bg-sky-400/20 shadow-[0_0_20px_rgba(56,189,248,0.3)]'
                  : isWritten
                    ? 'border-emerald-400/25 bg-emerald-400/[0.07]'
                    : 'border-transparent bg-white/[0.03]',
              )}
            >
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-gradient-to-br from-sky-400/40 to-indigo-500/30 text-[10px] font-bold text-white">
                T
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-medium leading-tight text-white sm:text-[11px]">{prevText(ri)}</div>
                <div className="truncate text-[9px] leading-tight text-white/40">
                  {isEn ? KEY_LABELS_EN[ri] : row.key} ·{' '}
                  {isWriting
                    ? isEn
                      ? 'Writing…'
                      : '写入中…'
                    : isWritten
                      ? isEn
                        ? 'Matched ✓'
                        : '已匹配 ✓'
                      : isEn
                        ? 'Pending'
                        : '待匹配'}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------------- 动画 3：人工复核（橙色提示 → 人工修正 → 完成） ----------------

export function ReviewDemo({ copy, active }: { copy: CaseStudyCopy; active: boolean }) {
  const sec = useDemoClock(active)
  // 12s 一轮：0–4.5s 警告出现；4.5–8.4s 人工逐项修正；8.4–12s 全部完成
  const u = (sec % 12) / 12
  const warn1Visible = u < 0.42
  const warn2Visible = u < 0.64
  const fixing = u >= 0.38 && u < 0.72
  const allDone = u >= 0.64

  // 文字溢出修复度（0=溢出状态，1=已调整合适）
  const fix1 = smooth(clamp01((u - 0.38) / 0.2))
  const fix2 = smooth(clamp01((u - 0.56) / 0.2))

  const fontSize = lerp(21, 16.5, fix1)
  const subLineHeight = lerp(1.05, 1.35, fix2)

  // 复核光标轨迹：从右下进入 → 停在副标题框 → 移到规格行 → 离开
  const c1 = smooth(clamp01((u - 0.28) / 0.12))
  const c2 = smooth(clamp01((u - 0.46) / 0.12))
  const c3 = smooth(clamp01((u - 0.7) / 0.12))
  const cx = lerp(0.88, 0.48, c1) * (1 - c2) + lerp(0.48, 0.56, c2) * c2
  const finalX = lerp(lerp(0.88, 0.48, c1), 0.56, c2) * (1 - c3) + 0.92 * c3
  const cy = lerp(lerp(0.85, 0.44, c1), 0.68, c2) * (1 - c3) + 0.95 * c3
  void cx

  return (
    <div className="relative rounded-2xl border border-white/10 bg-white/[0.025] p-3 backdrop-blur-sm sm:p-4">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {LANGS.map((l, i) => (
            <span
              key={l.code}
              className={cn(
                'rounded px-1.5 py-0.5 font-mono text-[10px]',
                i === 1 ? 'bg-sky-400/25 font-bold text-sky-100 ring-1 ring-sky-300/50' : 'bg-white/[0.04] text-white/40',
              )}
            >
              {l.code}
            </span>
          ))}
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors',
            allDone
              ? 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200'
              : fixing
                ? 'border-sky-300/40 bg-sky-400/10 text-sky-100'
                : 'border-orange-400/40 bg-orange-400/15 text-orange-200',
          )}
        >
          {allDone ? <CheckCircle2 className="h-3 w-3" /> : fixing ? <Sparkles className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
          {allDone ? copy.demo.reviewDone : fixing ? copy.demo.reviewFixing : `${warn1Visible && warn2Visible ? 2 : 1} 处待调整`}
        </span>
      </div>

      {/* 模拟海报画布（DE 德语版） */}
      <div
        role="img"
        aria-label={copy.demo.reviewPosterAlt}
        className="relative h-[250px] w-full overflow-hidden rounded-xl border border-white/10 sm:h-[270px]"
        style={{
          background: 'radial-gradient(65% 60% at 50% 62%, rgba(245,158,11,0.28) 0%, rgba(120,53,15,0.22) 38%, rgba(8,15,32,0.95) 82%), linear-gradient(180deg,#0b1528 0%,#101b30 100%)',
        }}
      >
        {/* 装饰星空/网格与灯笼主体 */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/50 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-7 left-1/2 -translate-x-1/2">
          <div className="mx-auto h-3 w-16 rounded-full bg-amber-200/30 blur-[6px]" />
          <div className="mx-auto h-20 w-24 rounded-[26px_26px_18px_18px] border border-amber-200/45 bg-gradient-to-b from-amber-200/35 via-amber-400/25 to-amber-600/20 shadow-[0_0_45px_rgba(251,191,36,0.45)] backdrop-blur-sm">
            <div className="mx-auto mt-3 h-11 w-10 rounded-full bg-amber-100/60 blur-[4px]" />
          </div>
          <div className="mx-auto -mt-2 h-2.5 w-28 rounded-full bg-slate-800 ring-1 ring-white/15" />
          <div className="mx-auto -mt-[92px] h-4 w-16 rounded-t-full border-2 border-slate-500/60 border-b-0" />
        </div>

        {/* 文本框 1：主标题 */}
        <div className="absolute inset-x-5 top-4 sm:inset-x-8 sm:top-5">
          <div className="border border-emerald-400/0 px-1 text-[15px] font-bold tracking-wide text-white/95 sm:text-lg">
            Erleuchte deine Nacht
          </div>
        </div>

        {/* 文本框 2：副标题 —— 修复前溢出虚线框 */}
        <div className="absolute inset-x-5 top-[52px] sm:inset-x-8 sm:top-[64px]">
          <div
            className={cn(
              'relative px-1 py-0.5 transition-colors',
              warn1Visible
                ? 'border border-dashed border-orange-400 bg-orange-400/[0.07] ring-1 ring-orange-400/20'
                : allDone || fix1 >= 1
                  ? 'border border-emerald-400/50 bg-emerald-400/[0.04]'
                  : 'border border-white/15',
            )}
          >
            <div className="whitespace-nowrap font-semibold text-sky-100" style={{ fontSize: `${fontSize.toFixed(1)}px` }}>
              Ultra Bright LED Camping Lantern
            </div>
          </div>
          {warn1Visible && (
            <span className="absolute -top-3 right-0 inline-flex items-center gap-1 rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-semibold text-black shadow-lg">
              <AlertTriangle className="h-2.5 w-2.5" />
              {copy.demo.reviewWarning1}
            </span>
          )}
          {!warn1Visible && fix1 > 0.6 && (
            <span className="absolute -top-3 right-0 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-semibold text-black">✓ 已修正</span>
          )}
        </div>

        {/* 底部规格文案框（叠加在灯笼下部）：行距过密提示 */}
        <div className="absolute inset-x-5 bottom-3 sm:inset-x-8 sm:bottom-4">
          <div
            className={cn(
              'rounded px-1.5 py-1',
              warn2Visible
                ? 'border border-dashed border-orange-400 bg-black/45'
                : allDone || fix2 >= 1
                  ? 'border border-emerald-400/50 bg-black/45'
                  : 'border border-white/10 bg-black/45',
            )}
            style={{ lineHeight: subLineHeight.toFixed(2) }}
          >
            <p className="text-[11px] font-semibold text-white/90 sm:text-xs">{TRANSLATION_ROWS[2].values[1]}</p>
            <p className="text-[10px] text-sky-200/80 sm:text-[11px]">{TRANSLATION_ROWS[3].values[1]}</p>
          </div>
          {warn2Visible && (
            <span className="absolute -top-3 left-0 inline-flex items-center gap-1 rounded-md bg-orange-500 px-1.5 py-0.5 text-[10px] font-semibold text-black shadow-lg">
              <AlertTriangle className="h-2.5 w-2.5" />
              {copy.demo.reviewWarning2}
            </span>
          )}
        </div>

        {/* 人工调整光标 */}
        {u >= 0.28 && u < 0.82 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20"
            style={{ left: `${(finalX * 100).toFixed(1)}%`, top: `${(cy * 100).toFixed(1)}%` }}
          >
            <MousePointer2 className="h-5 w-5 fill-white text-black drop-shadow" />
          </div>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-between text-[10px] text-white/45">
        <span>{copy.afterDesc}</span>
        <span className={cn('font-mono', allDone ? 'text-emerald-300' : 'text-orange-200/80')}>
          {allDone ? 'PASS 100%' : `${(allDone ? 2 : warn2Visible && warn1Visible ? 0 : 1)}/2`}
        </span>
      </div>
    </div>
  )
}
