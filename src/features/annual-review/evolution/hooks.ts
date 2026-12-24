import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

export function smooth(t: number): number {
  const x = clamp01(t)
  return x * x * (3 - 2 * x)
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * 读取 AppShell 顶栏真实高度（移动端两行时约 88px，桌面 56px），
 * 供 sticky 舞台 top 偏移与滚动距离计算使用，避免遮挡。
 */
export function useHeaderHeight(): number {
  const [h, setH] = useState(56)
  useLayoutEffect(() => {
    const header = document.querySelector('header')
    if (!header) return
    const update = () => setH(Math.round(header.getBoundingClientRect().height) || 56)
    update()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    ro?.observe(header)
    window.addEventListener('resize', update)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [])
  return h
}

/** 移动端底部固定导航栏高度（<640px 显示，桌面为 0） */
export function useBottomBarHeight(): number {
  const [h, setH] = useState(() => (typeof window !== 'undefined' && window.innerWidth < 640 ? 60 : 0))
  useLayoutEffect(() => {
    const update = () => {
      if (window.innerWidth >= 640) {
        setH(0)
        return
      }
      const bar = document.querySelector('nav[class*="fixed"][class*="bottom-0"]')
      setH(Math.round(bar?.getBoundingClientRect().height || 60))
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return h
}

/**
 * 长轨道 sticky 进度：0（轨道顶到达顶栏下沿）→ 1（轨道底离开粘性舞台底）。
 * rAF 节流，原生滚动驱动，不劫持滚轮。
 */
export function useTrackProgress(
  trackRef: RefObject<HTMLDivElement | null>,
  headerH: number,
  bottomBarH = 0,
): number {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    let raf = 0
    const measure = () => {
      raf = 0
      const track = trackRef.current
      if (!track) return
      const rect = track.getBoundingClientRect()
      // 舞台高度 = min(轨道高度, 视口高度 - 顶栏 - 移动端底栏)，与实际 CSS 一致
      const stageH = Math.min(rect.height, window.innerHeight - headerH - bottomBarH)
      const distance = rect.height - stageH
      if (distance <= 0) return
      const p = clamp01((headerH - rect.top) / distance)
      setProgress((prev) => (Math.abs(prev - p) > 0.0004 || p === 0 || p === 1 ? p : prev))
    }
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      if (raf) window.cancelAnimationFrame(raf)
    }
  }, [trackRef, headerH, bottomBarH])
  return progress
}

/** 段落/分幕窗口透明度 + 位移（fadeIn/fadeOut 为窗口内的比例宽） */
export function windowStyle(
  p: number,
  start: number,
  end: number,
  fadeIn: number,
  fadeOut: number,
  isLast = false,
): { opacity: number; transform: string; visibility: 'visible' | 'hidden' } {
  const span = end - start
  const local = clamp01((p - start) / span)
  const inT = fadeIn > 0 ? smooth(local / fadeIn) : 1
  const outT = !isLast && fadeOut > 0 ? 1 - smooth((local - (1 - fadeOut)) / fadeOut) : 1
  const alpha = clamp01(inT * outT)
  const dy = (1 - inT) * 26 - (1 - outT) * 26
  return {
    opacity: alpha,
    transform: `translate3d(0, ${dy.toFixed(1)}px, 0)`,
    visibility: alpha > 0.004 ? 'visible' : 'hidden',
  }
}

/** 按 sticky 舞台 top 与视口高（扣除移动端底栏）计算内联样式 */
export function stickyStageStyle(headerH: number, bottomBarH = 0) {
  return {
    top: `${headerH}px`,
    height: `calc(100svh - ${headerH + bottomBarH}px)`,
  } as const
}
