import { useEffect, useRef, type MutableRefObject } from 'react'
import handsUrl from './assets/naiwa-cradle.webp'
import { clamp01, smooth } from './evolution/hooks'

/**
 * 球体背景里的「奶娃托举」角色层（位于 WebGL 画布之下、pointer-events 穿透）。
 * - 使用透明底抠图（naiwa-cradle.webp，1400×768）：头抬高、双手向两侧下方张开托球，不会露出方形背景边。
 * - 按球体真实像素圆心 (cx, cy) 与投影半径 R 动态摆位（ResizeObserver + rAF 尺寸同步）：
 *   · 双手掌心落在球心两侧约 ±1.57R（对应桌面标注红框区域），窄屏自动内收避免手掌出画；
 *   · 头顶位于球顶上方（桌面约 0.5R 高度露出整张大头与眼睛，手机端约 0.22R），不再被球体挡住脸。
 * - 随滚动渐显：球体先出现，角色晚一拍浮现；上下不做生硬的图片矩形 mask，靠透明通道自然叠加。
 * - 炸开远去：跟随 explodeRef（0→1）同步缩小、下沉、模糊并变透明；收起作品墙后随 explodeRef 复位自动恢复。
 */

// naiwa-cradle.webp（1400×768）实测锚点
const IMG_ASPECT_H = 768 / 1400 // 高 / 宽
const PALM_X_FRAC = 0.087 // 左掌心质心 x 占比（右掌心 = 1 - 此值）
const HEAD_TOP_Y_FRAC = 0.008 // 头顶 y 占比

// 与 ArtworkSphere.tsx 相机参数保持一致，用于换算球体屏幕像素半径
const SPHERE_WORLD_RADIUS = 4.2
const CAMERA_BASE_Z = 11.8
const CAMERA_FOV_DEG = 42

export function SphereHandsBackdrop({ explodeRef }: { explodeRef: MutableRefObject<number> }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const animRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    let lastKey = ''
    let lastLayoutKey = ''
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const applyLayout = (boxW: number, boxH: number) => {
      const wrap = wrapRef.current
      if (!wrap || boxW <= 0 || boxH <= 0) return
      const aspect = boxW / boxH
      const fitZ = Math.max(CAMERA_BASE_Z, CAMERA_BASE_Z / aspect)
      // 球体轮廓的投影像素半径（含透视近大远小修正）
      const sinHalf = Math.min(SPHERE_WORLD_RADIUS / fitZ, 0.95)
      const rPx = (boxH / 2) * (sinHalf / Math.sqrt(1 - sinHalf * sinHalf)) / Math.tan((CAMERA_FOV_DEG / 2) * (Math.PI / 180))

      const cx = boxW / 2
      const cy = boxH / 2
      // 掌心距球心水平距离：落在用户标注红框横向区间内（红框范围约 ±1.19R~±1.86R），
      // 同时约束图片总宽让指尖不贴屏幕边缘（窄屏收敛到 0.36W，宽屏收敛到 1.38R）。
      const palmOffsetX = Math.min(1.42 * rPx, boxW * 0.36)
      const imgW = palmOffsetX / (0.5 - PALM_X_FRAC)
      const imgH = imgW * IMG_ASPECT_H

      // 头顶相对球顶的抬升高度：保证整颗头与双眼（含嘴巴贴球顶弧线）露出，同时避免球体居中取景时头顶出视口
      const headLiftRatio = boxW >= 1024 ? 0.38 : boxW >= 640 ? 0.32 : 0.26
      const headTopY = cy - rPx - rPx * headLiftRatio
      const left = cx - imgW / 2
      const top = headTopY - HEAD_TOP_Y_FRAC * imgH

      const layoutKey = `${left.toFixed(1)}|${top.toFixed(1)}|${imgW.toFixed(1)}|${imgH.toFixed(1)}`
      if (layoutKey !== lastLayoutKey) {
        lastLayoutKey = layoutKey
        wrap.style.left = `${left.toFixed(1)}px`
        wrap.style.top = `${top.toFixed(1)}px`
        wrap.style.width = `${imgW.toFixed(1)}px`
        wrap.style.height = `${imgH.toFixed(1)}px`
      }
    }

    const update = () => {
      const root = rootRef.current
      const anim = animRef.current
      if (root && anim) {
        const rect = root.getBoundingClientRect()
        applyLayout(rect.width, rect.height)

        const vh = Math.max(window.innerHeight || 1, 1)
        const inRange = rect.bottom > -vh * 0.5 && rect.top < vh * 1.5

        // 滚动显现进度：角色比球体晚一拍浮现
        const p = clamp01((vh - rect.top) / (vh * 0.78))
        const reveal = inRange || rect.top < vh ? smooth((p - 0.36) / 0.56) : 0

        // 炸开远去进度（explodeRef 在收起时复位为 0，角色随之恢复）
        const e = smooth(clamp01(explodeRef.current))
        const recedeScale = 1 - 0.56 * e
        const baseScale = 0.92 + 0.08 * reveal
        const scale = baseScale * recedeScale
        const y = (1 - reveal) * (reduced ? 0 : 36) + e * 12
        const opacity = reveal * (1 - e)
        const blur = e > 0.02 ? (e * 5).toFixed(2) : '0'
        const key = `${opacity.toFixed(4)}|${scale.toFixed(4)}|${y.toFixed(2)}|${blur}`
        if (key !== lastKey) {
          lastKey = key
          anim.style.opacity = opacity.toFixed(4)
          anim.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`
          anim.style.filter = blur === '0' ? 'none' : `blur(${blur}px)`
        }
      }
      raf = requestAnimationFrame(update)
    }
    raf = requestAnimationFrame(update)
    return () => cancelAnimationFrame(raf)
  }, [explodeRef])

  return (
    <div
      ref={rootRef}
      data-annual-hands="true"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-visible select-none"
    >
      <div ref={wrapRef} className="absolute" style={{ width: 600, height: 329, left: '50%', top: 0 }}>
        <div ref={animRef} className="h-full w-full will-change-transform" style={{ opacity: 0, transformOrigin: '50% 52%' }}>
          <img
            src={handsUrl}
            alt=""
            draggable={false}
            decoding="async"
            className="block h-full w-full select-none object-contain"
          />
        </div>
      </div>
    </div>
  )
}
