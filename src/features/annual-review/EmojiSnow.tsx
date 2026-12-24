import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, Pause, Play, Zap } from 'lucide-react'
import {
  cycleMotionSpeed,
  getMotionControl,
  resetMotionControl,
  toggleBadgeHidden,
  toggleMotionPause,
  useMotionControl,
} from './motionControl'

const PHRASE = '🤓☝️欸！俺有个法儿！'
const EMOJI_CHOICES = ['🤓☝️', '🤓☝️', '🤓☝️', '🤓', '☝️']

interface FlakeSpec {
  text: string
  isPhrase: boolean
  xVw: number
  y0Vh: number
  fontSize: number
  fallPxPerSec: number
  swayAmp: number
  swayFreq: number
  phase: number
  rotAmp: number
  opacity: number
}

interface FlakeRuntime {
  y: number
  t: number
}

function mulberry(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildFlakes(count: number): FlakeSpec[] {
  const rand = mulberry(20261223)
  return Array.from({ length: count }, (_, i) => {
    // 每 3 个里约 1 个完整梗句，其余为 🤓☝️ 等 emoji，既有梗句又像雪花
    const isPhrase = i % 3 === 1
    return {
      text: isPhrase ? PHRASE : EMOJI_CHOICES[Math.floor(rand() * EMOJI_CHOICES.length)],
      isPhrase,
      xVw: (i / count) * 100 + (rand() * (90 / count) - 4),
      y0Vh: rand() * 108 - 8,
      fontSize: isPhrase ? 13 + rand() * 4 : 18 + rand() * 13,
      fallPxPerSec: 46 + rand() * 58,
      swayAmp: 16 + rand() * 30,
      swayFreq: 0.45 + rand() * 0.7,
      phase: rand() * Math.PI * 2,
      rotAmp: isPhrase ? 8 + rand() * 10 : 12 + rand() * 22,
      opacity: 0.5 + rand() * 0.36,
    }
  })
}

const MENU_WIDTH = 236
const MENU_HEIGHT = 192

/**
 * 「🤓☝️欸！俺有个法儿！」emoji 雪花飘落层。
 * - 表情与梗句像雪花一样从屏幕顶部持续飘落、左右轻摆；无任何常驻悬浮按钮。
 * - 在 /annual 页面任意位置右键打开专属菜单：暂停 / 加速 / 隐藏。
 * - 快捷键：P 暂停/继续，F 加速（1x/2x/3x），H 隐藏/显示雪花，Esc 关闭菜单。
 */
export function EmojiSnow() {
  const { paused, speed, hidden } = useMotionControl()
  const flakes = useMemo(() => buildFlakes(32), [])
  const nodeRefs = useRef<Array<HTMLDivElement | null>>([])
  const runtimeRef = useRef<FlakeRuntime[]>([])
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  const closeMenu = useCallback(() => setMenu(null), [])

  const openMenuAt = useCallback((clientX: number, clientY: number) => {
    const x = Math.max(8, Math.min(clientX, window.innerWidth - MENU_WIDTH - 8))
    let y = clientY
    if (y + MENU_HEIGHT > window.innerHeight - 8) {
      y = Math.max(8, clientY - MENU_HEIGHT)
    }
    setMenu({ x, y })
  }, [])

  // 页面级右键特殊菜单（组件只挂在 /annual）
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, [contenteditable="true"]')) return
      e.preventDefault()
      openMenuAt(e.clientX, e.clientY)
    }
    window.addEventListener('contextmenu', onContextMenu)
    return () => window.removeEventListener('contextmenu', onContextMenu)
  }, [openMenuAt])

  // 菜单外部点击 / Esc / 滚动 / 缩放关闭
  useEffect(() => {
    if (!menu) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-trickster-menu]')) return
      closeMenu()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', closeMenu, true)
    window.addEventListener('resize', closeMenu)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', closeMenu, true)
      window.removeEventListener('resize', closeMenu)
    }
  }, [menu, closeMenu])

  // 快捷键（离开年度页自动卸载监听；reset 状态）
  useEffect(() => {
    runtimeRef.current = flakes.map((f) => ({
      y: (f.y0Vh / 100) * window.innerHeight,
      t: (f.phase * 10) / Math.max(f.swayFreq, 0.01),
    }))

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) {
        return
      }
      const k = e.key.toLowerCase()
      if (k === 'p') {
        e.preventDefault()
        toggleMotionPause()
        setMenu(null)
      } else if (k === 'f') {
        e.preventDefault()
        cycleMotionSpeed()
        setMenu(null)
      } else if (k === 'h') {
        e.preventDefault()
        toggleBadgeHidden()
        setMenu(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      resetMotionControl()
    }
  }, [flakes])

  // 飘雪 rAF 主循环：直接写 transform，不触发 React 重渲染；暂停/倍速即时生效无跳帧
  useEffect(() => {
    if (hidden) return
    let raf = 0
    let last = performance.now()

    const tick = (now: number) => {
      const rawDt = Math.min((now - last) / 1000, 0.05)
      last = now
      const m = getMotionControl()
      const dt = m.paused ? 0 : rawDt * m.speed
      const vh = window.innerHeight
      const vw = window.innerWidth

      for (let i = 0; i < flakes.length; i++) {
        const el = nodeRefs.current[i]
        if (!el) continue
        let rt = runtimeRef.current[i]
        if (!rt) {
          rt = { y: (flakes[i].y0Vh / 100) * vh, t: flakes[i].phase }
          runtimeRef.current[i] = rt
        }
        const f = flakes[i]
        rt.t += dt
        rt.y += f.fallPxPerSec * dt
        if (rt.y > vh + 56) rt.y = -56

        const x = ((f.xVw % 100) / 100) * vw + Math.sin(rt.t * f.swayFreq + f.phase) * f.swayAmp
        const rot = Math.sin(rt.t * f.swayFreq * 0.8 + f.phase) * f.rotAmp
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${rt.y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`
      }
      raf = window.requestAnimationFrame(tick)
    }

    raf = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(raf)
  }, [flakes, hidden])

  return (
    <>
      {!hidden &&
        createPortal(
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[45] overflow-hidden">
            {flakes.map((f, i) => (
              <div
                key={i}
                ref={(el) => {
                  nodeRefs.current[i] = el
                }}
                className="absolute left-0 top-0 whitespace-nowrap will-change-transform"
                style={{
                  transform: `translate3d(${f.xVw.toFixed(2)}vw, ${f.y0Vh.toFixed(2)}vh, 0)`,
                  fontSize: f.fontSize,
                  opacity: f.opacity,
                  color: '#ffffff',
                  textShadow: '0 2px 14px rgba(0,0,0,0.65)',
                  fontWeight: f.isPhrase ? 500 : undefined,
                  letterSpacing: f.isPhrase ? '0.04em' : undefined,
                }}
              >
                {f.text}
              </div>
            ))}
          </div>,
          document.body,
        )}

      {menu &&
        createPortal(
          <div
            data-trickster-menu
            role="menu"
            aria-label="俺有个法儿 · 特殊菜单"
            style={{ left: menu.x, top: menu.y, width: MENU_WIDTH }}
            className="fixed z-[80] rounded-2xl border border-white/15 bg-[#0a0c16]/92 p-1.5 text-sm text-white shadow-[0_24px_70px_rgba(0,0,0,0.65)] backdrop-blur-2xl"
            onContextMenu={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-2.5 pb-1.5 pt-1 text-[11px] font-medium text-white/45">
              <span>🤓☝️ 俺有个法儿</span>
              <span className="font-mono">
                {hidden ? '已隐藏' : paused ? '已暂停' : `飘雪中 · ${speed}x`}
              </span>
            </div>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleMotionPause()
                closeMenu()
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-white/10"
            >
              <span className="flex items-center gap-2.5">
                {paused ? <Play className="h-4 w-4 text-emerald-300" /> : <Pause className="h-4 w-4 text-white/80" />}
                <span>{paused ? '继续' : '暂停'}</span>
                {paused && <span className="text-xs text-emerald-300/80">✓</span>}
              </span>
              <kbd className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-white/70">P</kbd>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                cycleMotionSpeed()
                closeMenu()
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-white/10"
            >
              <span className="flex items-center gap-2.5">
                <Zap className={`h-4 w-4 ${speed > 1 ? 'text-amber-300' : 'text-white/80'}`} />
                <span>加速</span>
                <span className="rounded bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">{speed}x</span>
              </span>
              <kbd className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-white/70">F</kbd>
            </button>

            <div className="mx-2 my-1 h-px bg-white/10" />

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleBadgeHidden()
                closeMenu()
              }}
              className="flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left transition hover:bg-white/10"
            >
              <span className="flex items-center gap-2.5">
                {hidden ? <Eye className="h-4 w-4 text-white/80" /> : <EyeOff className="h-4 w-4 text-white/80" />}
                <span>{hidden ? '显示' : '隐藏'}</span>
              </span>
              <kbd className="rounded-md border border-white/15 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-white/70">H</kbd>
            </button>
          </div>,
          document.body,
        )}
    </>
  )
}
