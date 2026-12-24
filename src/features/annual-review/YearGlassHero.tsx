import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { Font, type FontData } from 'three/examples/jsm/loaders/FontLoader.js'
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js'
import { cn } from '@/lib/utils'
import type { AnnualReviewText } from './config'
import { useMotionControl } from './motionControl'
import helvetikerBold from './assets/helvetiker_bold.typeface.json'

/**
 * 年度总结页首屏：玻璃质感的 3D 年份字 + 上下滚动切换的标题。
 *
 * - 3D 雕塑：正面「2026」、背面「2027」（同一块玻璃字绕 Y 轴旋转 180° 后背面可读）。
 *   可拖拽旋转（带惯性阻尼），松手后惯性滑行并逐渐回落到自动慢速自转；不拖拽也会一直自己转。
 * - 标题：每 2 秒在「2026年度报告」与「2027年度计划」之间切换，仅「6/7」与「报告/计划」
 *   两个槽位做上下滑动，其余文字保持不动。
 * - 无 WebGL / 减少动效偏好均有降级。
 */

const YEAR_FRONT = '2026'
const YEAR_BACK = '2027'

/** 模型按宽度归一化（世界单位），相机据此自适应取景 */
const MODEL_WIDTH = 5.9
const CAMERA_FOV = 30

const TILT_BASE = 0.2
/** 水平拖拽灵敏度（弧度 / 像素） */
const DRAG_YAW = 0.0072
/** 垂直拖拽带来的俯仰摆动范围 */
const DRAG_TILT = 0.0028
const TILT_LIMIT = 0.34
/** 自动自转角速度（弧度 / 秒），整圈约 18 秒 */
const AUTO_SPIN_SPEED = 0.34
/** 标题滚动切换间隔（毫秒） */
const TITLE_TOGGLE_MS = 2000

interface YearSpinState {
  rotY: number
  rotX: number
  velY: number
  tiltTarget: number
  autoSpeed: number
  dragging: boolean
  lastX: number
  lastY: number
  lastT: number
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

// ---------------------------- 字体 / 环境 / 材质 ----------------------------

const YEAR_FONT = new Font(helvetikerBold as unknown as FontData)

/**
 * 自定义「影棚」环境贴图：深色背景 + 若干高亮柔光板 / 灯带。
 * 玻璃材质的通透感与高光边缘主要来自 environment（而非灯光），
 * 不需要联网加载 HDR，构建期零外部资源。
 */
const environmentCache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>()

function getStudioEnvironment(gl: THREE.WebGLRenderer): THREE.Texture {
  const cached = environmentCache.get(gl)
  if (cached) return cached

  const pmrem = new THREE.PMREMGenerator(gl)
  const envScene = new THREE.Scene()
  // 环境底噪保持接近纯黑：平整表面反射到暗色 → 玻璃体通透偏暗，只有转折/边缘/高光条处发亮
  envScene.background = new THREE.Color('#010208')

  const plane = new THREE.PlaneGeometry(1, 1)
  const panels: Array<{
    color: string
    power: number
    position: [number, number, number]
    scale: [number, number]
    roll?: number
  }> = [
    // 顶部柔光箱（压低亮度，避免顶面整片死白）+ 中央高亮灯芯
    { color: '#eef3ff', power: 2.4, position: [0, 8, -1], scale: [11, 3.5] },
    { color: '#ffffff', power: 6, position: [0, 8.3, 1.5], scale: [4, 1.2] },
    // 左侧竖向灯带（主轮廓高光）
    { color: '#f2f6ff', power: 5.5, position: [-8, 1.5, 2.5], scale: [1.4, 11] },
    // 右侧冷蓝竖向灯带
    { color: '#b8d2ff', power: 3.6, position: [8.5, 0.5, 2], scale: [1.1, 10] },
    // 背部轮廓光
    { color: '#ffffff', power: 3.4, position: [0, 2, -8.5], scale: [9, 1.6] },
    // 底部紫色流光
    { color: '#7a6bff', power: 3.2, position: [-4, -6, 3.5], scale: [5, 1.1], roll: 0.3 },
    // 正面斜向细高光条（只在倒角/曲面与倾斜面拉出白色高光丝）
    { color: '#ffffff', power: 6, position: [-4.5, 4.5, 6.5], scale: [0.8, 6.5], roll: 0.55 },
    { color: '#cfe2ff', power: 5, position: [5.5, -1.5, 6.5], scale: [0.7, 7], roll: -0.25 },
    { color: '#ffffff', power: 4.5, position: [0, 6.5, 5], scale: [7, 0.45] },
    // 大面积极弱补光：给正面一点灰蓝渐变，而不是死黑
    { color: '#5f6d92', power: 0.4, position: [-6, 3, 7], scale: [10, 10] },
  ]

  for (const panel of panels) {
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(panel.color).multiplyScalar(panel.power),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(plane, material)
    mesh.position.set(...panel.position)
    mesh.scale.set(panel.scale[0], panel.scale[1], 1)
    mesh.lookAt(0, 0, 0)
    if (panel.roll) mesh.rotateZ(panel.roll)
    envScene.add(mesh)
  }

  const target = pmrem.fromScene(envScene, 0.02)

  // 仅清理构建期临时对象；渲染目标贴图由 environmentCache 持有
  plane.dispose()
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) (obj.material as THREE.Material).dispose()
  })
  pmrem.dispose()

  const texture = target.texture
  environmentCache.set(gl, texture)
  return texture
}

/** 相机按画布宽高比自适应：始终让雕塑完整、居中且占据主要画面 */
function FitCamera() {
  const { camera, size } = useThree()

  useEffect(() => {
    const aspect = Math.max(0.6, size.width / Math.max(1, size.height))
    const halfFov = Math.tan(THREE.MathUtils.degToRad(CAMERA_FOV) / 2)
    // 目标取景范围：宽 7.6、高 3.6（世界单位）
    const zByWidth = 3.8 / (halfFov * aspect)
    const zByHeight = 1.8 / halfFov
    const z = Math.max(zByWidth, zByHeight, 7.4)
    camera.position.set(0, 0.35, z)
    camera.lookAt(0, 0.02, 0)
    camera.updateProjectionMatrix()
  }, [camera, size.width, size.height])

  return null
}

// ---------------------------- 3D 场景 ----------------------------

function YearGlassScene({ spinRef }: { spinRef: MutableRefObject<YearSpinState> }) {
  const { gl, scene } = useThree()
  const groupRef = useRef<THREE.Group>(null)
  const frontRef = useRef<THREE.Group>(null)
  const backRef = useRef<THREE.Group>(null)

  const environment = useMemo(() => getStudioEnvironment(gl), [gl])
  useEffect(() => {
    scene.environment = environment
    return () => {
      scene.environment = null
    }
  }, [scene, environment])

  const { frontGeometry, backGeometry, zOffset } = useMemo(() => {
    const build = (text: string) => {
      const geometry = new TextGeometry(text, {
        font: YEAR_FONT,
        size: 2,
        depth: 0.9,
        curveSegments: 12,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.1,
        bevelOffset: 0,
        bevelSegments: 5,
      })
      geometry.computeBoundingBox()
      geometry.center()
      return geometry
    }

    const front = build(YEAR_FRONT)
    const back = build(YEAR_BACK)
    const size = new THREE.Vector3()
    front.boundingBox!.getSize(size)
    const scale = MODEL_WIDTH / size.x
    front.scale(scale, scale, scale)
    back.scale(scale, scale, scale)
    // 两块字前后错开，形成双面玻璃体（厚度约 1.3 世界单位）
    return { frontGeometry: front, backGeometry: back, zOffset: size.z * scale * 0.42 }
  }, [])

  /**
   * 玻璃质感 = 两层叠加（不依赖 transmission，跨 GPU / 无头环境表现一致）：
   * 1) 体积层：半透明蓝灰，让背后的流光背景透出来；
   * 2) 高光层：金属白 + 加色混合，只把环境里的灯带 / 柔光箱反射成明亮白色高光，
   *    平整面反射到暗色环境时几乎不增加颜色 → 得到「暗透玻璃 + 明亮边缘高光」。
   */
  const volumeMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#b3c2e2'),
        metalness: 0,
        roughness: 0.24,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        envMapIntensity: 0.55,
        clearcoat: 0.7,
        clearcoatRoughness: 0.16,
      }),
    [],
  )

  const sheenMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffffff'),
        metalness: 1,
        roughness: 0.03,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        envMapIntensity: 1.05,
      }),
    [],
  )

  useFrame((_, delta) => {
    const s = spinRef.current
    const dt = Math.min(delta, 0.05)

    if (!s.dragging) {
      // 惯性：阻尼衰减 + 逐渐回落到自动自转速度；暂停时阻尼加大（约 0.5s 平滑停住）
      const dampRate = s.autoSpeed === 0 ? 7 : 1.6
      s.velY += (s.autoSpeed - s.velY) * (1 - Math.exp(-dt * dampRate))
      s.rotY += s.velY * dt
      s.tiltTarget += (0 - s.tiltTarget) * (1 - Math.exp(-dt * 2.2))
    }

    s.rotX += (TILT_BASE + s.tiltTarget - s.rotX) * (1 - Math.exp(-dt * 8))

    const group = groupRef.current
    if (!group) return
    group.rotation.x = s.rotX
    group.rotation.y = s.rotY

    // 正面（朝向相机）显示 2026，转到反面显示 2027
    const frontFacing = Math.cos(s.rotY) >= 0
    if (frontRef.current) frontRef.current.visible = frontFacing
    if (backRef.current) backRef.current.visible = !frontFacing
  })

  return (
    <>
      <FitCamera />
      <ambientLight intensity={0.12} />
      <directionalLight position={[-6, 7, 8]} intensity={1.4} color="#f4f7ff" />
      <directionalLight position={[7, -3, 6]} intensity={0.7} color="#7fa8ff" />
      <group ref={groupRef} rotation={[TILT_BASE, -0.4, 0]}>
        <group ref={frontRef} position={[0, 0, zOffset]}>
          <mesh geometry={frontGeometry} material={volumeMaterial} renderOrder={1} />
          <mesh geometry={frontGeometry} material={sheenMaterial} renderOrder={2} />
        </group>
        <group ref={backRef} position={[0, 0, -zOffset]} rotation={[0, Math.PI, 0]} visible={false}>
          <mesh geometry={backGeometry} material={volumeMaterial} renderOrder={1} />
          <mesh geometry={backGeometry} material={sheenMaterial} renderOrder={2} />
        </group>
      </group>
    </>
  )
}

// ---------------------------- 上下滚动标题 ----------------------------

/** 单个纵向滚动槽：两个候选词上下排列，active 时整体上移一格（露出第二个词） */
function RollingSlot({ items, active }: { items: [string, string]; active: boolean }) {
  const boxStyle = { height: '1.25em', lineHeight: 1.25 }
  return (
    <span
      aria-hidden="true"
      className="relative inline-grid overflow-hidden align-baseline [mask-image:linear-gradient(to_bottom,transparent_0%,#000_12%,#000_88%,transparent_100%)]"
      style={boxStyle}
    >
      {/* 两个候选词都放一份不可见副本，撑出槽位宽度（避免切换时左右抖动） */}
      <span className="invisible col-start-1 row-start-1 block text-center" style={boxStyle}>
        {items[0]}
      </span>
      <span className="invisible col-start-1 row-start-1 block text-center" style={boxStyle}>
        {items[1]}
      </span>
      <span
        className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[720ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none"
        style={{ transform: active ? 'translate3d(0, -50%, 0)' : 'translate3d(0, 0, 0)' }}
      >
        <span className="block shrink-0 text-center" style={boxStyle}>
          {items[0]}
        </span>
        <span className="block shrink-0 text-center" style={boxStyle}>
          {items[1]}
        </span>
      </span>
    </span>
  )
}

function RollingTitle({ text, planMode }: { text: AnnualReviewText; planMode: boolean }) {
  const currentLabel = `${text.heroTitlePrefix}${planMode ? text.heroTitleDigitPlan : text.heroTitleDigitReport}${text.heroTitleMiddle}${planMode ? text.heroTitleWordPlan : text.heroTitleWordReport}`
  return (
    <h1
      id="annual-hero-title"
      aria-label={currentLabel}
      className="text-balance text-[2.1rem] font-semibold leading-none tracking-tight text-white drop-shadow-[0_0_32px_rgba(120,156,255,0.38)] sm:text-5xl md:text-6xl"
    >
      <span aria-hidden="true" className="inline-flex flex-wrap items-baseline justify-center">
        <span className="inline-flex items-baseline tabular-nums tracking-[-0.01em]">
          <span>{text.heroTitlePrefix}</span>
          <RollingSlot items={[text.heroTitleDigitReport, text.heroTitleDigitPlan]} active={planMode} />
        </span>
        <span className="whitespace-pre">{text.heroTitleMiddle}</span>
        <RollingSlot items={[text.heroTitleWordReport, text.heroTitleWordPlan]} active={planMode} />
      </span>
    </h1>
  )
}

// ---------------------------- 首屏模块 ----------------------------

export function YearGlassHero({ text }: { text: AnnualReviewText }) {
  const webgl = useMemo(supportsWebGL, [])
  const reducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )

  const spinRef = useRef<YearSpinState>({
    rotY: -0.4,
    rotX: TILT_BASE,
    velY: reducedMotion ? 0 : AUTO_SPIN_SPEED,
    tiltTarget: 0,
    autoSpeed: reducedMotion ? 0 : AUTO_SPIN_SPEED,
    dragging: false,
    lastX: 0,
    lastY: 0,
    lastT: 0,
  })

  const [dragging, setDragging] = useState(false)
  const [planMode, setPlanMode] = useState(false)

  const motion = useMotionControl()

  useEffect(() => {
    spinRef.current.autoSpeed = reducedMotion || motion.paused ? 0 : AUTO_SPIN_SPEED * motion.speed
  }, [reducedMotion, motion.paused, motion.speed])

  // 标题滚动切换（每 2 秒一次；暂停时不切换，加速时按倍速缩短间隔）
  useEffect(() => {
    if (motion.paused) return
    const id = window.setInterval(() => setPlanMode((v) => !v), TITLE_TOGGLE_MS / motion.speed)
    return () => window.clearInterval(id)
  }, [motion.paused, motion.speed])

  const handlePointerDown = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const s = spinRef.current
    s.dragging = true
    s.velY = 0
    s.lastX = e.clientX
    s.lastY = e.clientY
    s.lastT = performance.now()
    setDragging(true)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* 某些环境不支持 pointer capture，忽略即可（窗口内拖动仍可用） */
    }
  }, [])

  const handlePointerMove = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const s = spinRef.current
    if (!s.dragging) return
    const now = performance.now()
    const dx = e.clientX - s.lastX
    const dy = e.clientY - s.lastY
    const dt = clamp((now - s.lastT) / 1000, 0.008, 0.06)
    s.lastX = e.clientX
    s.lastY = e.clientY
    s.lastT = now
    s.rotY += dx * DRAG_YAW
    s.tiltTarget = clamp(s.tiltTarget + dy * DRAG_TILT, -TILT_LIMIT, TILT_LIMIT)
    s.velY = clamp(s.velY * 0.55 + ((dx * DRAG_YAW) / dt) * 0.45, -9, 9)
  }, [])

  const handlePointerEnd = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    const s = spinRef.current
    if (!s.dragging) return
    s.dragging = false
    // 松手前若已停顿，不把陈旧的速度当作甩动惯性
    if (performance.now() - s.lastT > 120) s.velY *= 0.2
    setDragging(false)
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* noop */
    }
  }, [])

  const handleKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const s = spinRef.current
    const dir = e.key === 'ArrowRight' ? 1 : -1
    s.rotY += dir * 0.5
    s.velY = dir * 1.6
  }, [])

  return (
    <section aria-labelledby="annual-hero-title" className="relative pt-1 sm:pt-4">
      {webgl ? (
        <div
          role="group"
          aria-label={text.heroCanvasLabel}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onLostPointerCapture={handlePointerEnd}
          onKeyDown={handleKeyDown}
          className={cn(
            'relative mx-auto h-[300px] w-full max-w-5xl touch-pan-y select-none outline-none sm:h-[380px] md:h-[430px]',
            dragging ? 'cursor-grabbing' : 'cursor-grab',
          )}
        >
          <Canvas
            dpr={[1, 2]}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            camera={{ fov: CAMERA_FOV, near: 0.1, far: 80, position: [0, 0.35, 9] }}
          >
            <YearGlassScene spinRef={spinRef} />
          </Canvas>

        </div>
      ) : (
        <div className="flex h-[240px] items-center justify-center">
          <span className="bg-gradient-to-b from-white via-white/80 to-white/25 bg-clip-text text-6xl font-semibold tracking-tight text-transparent sm:text-8xl">
            {YEAR_FRONT}
          </span>
        </div>
      )}

      <div className="mt-1 flex flex-col items-center text-center sm:mt-2">
        <RollingTitle text={text} planMode={planMode} />
      </div>
    </section>
  )
}
