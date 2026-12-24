import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type MutableRefObject } from 'react'
// Three.js 几何通过 <mesh geometry={...}> 挂载
import { Link } from 'react-router-dom'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { cn } from '@/lib/utils'
import type { AnnualReviewText } from './config'
import type { SphereWork } from './api'
import { getMotionControl } from './motionControl'

/**
 * 年度作品 3D 球体（Three.js + React Three Fiber，二十面体测地线球 / 六边形+五边形 Voronoi 拼合）。
 * - 位置：在细分二十面体（icosphere）顶点候选池上做最远点采样（FPS），按作品数 N 选出恰好 N 个
 *   均匀球面测地线点（天然呈六边形+12个五边形的测地网格分布，无南北极极点聚拢/拉伸）。
 * - 拼合：对每个测地线点求球面 Voronoi 凸多边形（在切平面 gnomonic 投影下半平面裁剪，大圆边界映射为直线），
 *   所有格子无缝瓜分整个球面（任意 N 都成立），格子间按统一比例内缩形成细缝。
 * - 自适应：N 增大时位置由 FPS 自动均匀重排、格子随 Voronoi 间距自动缩小；贴图 UV 采用切平面投影，
 *   封面保持原始长宽比，不会像经纬 UV 那样在两极横向拉宽。
 * - 名字含「旧图」的作品已在 api.ts 数据源层排除。
 */

const SPHERE_RADIUS = 4.2
const TILT_LIMIT = 1.05
const AUTO_SPIN_Y = -0.08
const CAMERA_FOV = 42
const CAMERA_BASE_Z = 11.8
const CAMERA_FOCUS_FACTOR = 0.86
const CLICK_DELAY_MS = 300
/** 格子向内收缩比例（留出露芯细缝） */
const CELL_SHRINK = 0.925
/** 每个扇形四边形的细分段数（使多边形片贴合球面曲率） */
const CELL_SUBDIV = 7

interface RotationState {
  x: number
  y: number
  vx: number
  vy: number
  dragging: boolean
  moved: boolean
  hovered: boolean
}

interface TileLayout {
  work: SphereWork
  geometry: THREE.BufferGeometry
}

/** 生成二十面体细分频率 freq 后的单位球面顶点池（去重） */
function buildIcospherePool(freq: number): THREE.Vector3[] {
  const t = (1 + Math.sqrt(5)) / 2
  const raw = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ]
  const verts = raw.map((v) => new THREE.Vector3(v[0], v[1], v[2]).normalize())
  const faces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ]
  const seen = new Set<string>()
  const pool: THREE.Vector3[] = []
  for (const [ia, ib, ic] of faces) {
    const a = verts[ia]
    const b = verts[ib]
    const c = verts[ic]
    for (let i = 0; i <= freq; i++) {
      for (let j = 0; j <= freq - i; j++) {
        const wa = (freq - i - j) / freq
        const wb = i / freq
        const wc = j / freq
        const p = new THREE.Vector3(
          a.x * wa + b.x * wb + c.x * wc,
          a.y * wa + b.y * wb + c.y * wc,
          a.z * wa + b.z * wb + c.z * wc,
        ).normalize()
        const key = `${p.x.toFixed(4)},${p.y.toFixed(4)},${p.z.toFixed(4)}`
        if (!seen.has(key)) {
          seen.add(key)
          pool.push(p)
        }
      }
    }
  }
  return pool
}

/** 最远点采样：从测地线候选池中选出 n 个彼此尽量远离的均匀分布点 */
function selectGeodesicPoints(n: number): THREE.Vector3[] {
  if (n <= 0) return []
  const freq = Math.min(22, Math.max(6, Math.ceil(Math.sqrt((Math.max(n, 12) * 30) / 10))))
  const pool = buildIcospherePool(freq)
  const m = pool.length
  if (n >= m) return pool.slice(0, n)

  const minD2 = new Float64Array(m).fill(Infinity)
  const chosen: THREE.Vector3[] = []
  let current = 0
  for (let k = 0; k < n; k++) {
    const p = pool[current]
    chosen.push(p)
    let bestIdx = current
    let bestD2 = -1
    for (let j = 0; j < m; j++) {
      const d2 = pool[j].distanceToSquared(p)
      if (d2 < minD2[j]) minD2[j] = d2
      if (minD2[j] > bestD2) {
        bestD2 = minD2[j]
        bestIdx = j
      }
    }
    current = bestIdx
  }
  return chosen
}

type Pt2 = [number, number]

/** Sutherland–Hodgman 半平面裁剪：保留 a*u + b*v + c <= 0 的凸多边形部分 */
function clipHalfPlane(poly: Pt2[], a: number, b: number, c: number): Pt2[] {
  const out: Pt2[] = []
  const len = poly.length
  if (len === 0) return out
  const f = (p: Pt2) => a * p[0] + b * p[1] + c
  for (let i = 0; i < len; i++) {
    const cur = poly[i]
    const next = poly[(i + 1) % len]
    const fc = f(cur)
    const fn = f(next)
    const curIn = fc <= 1e-9
    const nextIn = fn <= 1e-9
    if (curIn) out.push(cur)
    if (curIn !== nextIn) {
      const t = fc / (fc - fn)
      out.push([cur[0] + (next[0] - cur[0]) * t, cur[1] + (next[1] - cur[1]) * t])
    }
  }
  return out
}

/** 生成单个测地线 Voronoi 格子的曲面 BufferGeometry（切平面 UV 投影，无拉伸） */
function buildVoronoiGeometry(p: THREE.Vector3, neighbors: THREE.Vector3[], nTotal: number): THREE.BufferGeometry {
  const helper = Math.abs(p.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
  const t1 = new THREE.Vector3().crossVectors(helper, p).normalize()
  const t2 = new THREE.Vector3().crossVectors(p, t1).normalize()

  // 初始外接多边形（覆盖该点周边区域，随后被所有邻居半平面裁成精确 Voronoi 多边形）
  const r0 = nTotal <= 3 ? 2.4 : Math.min(1.45, Math.sqrt((2 * Math.PI) / nTotal) * 1.45)
  const initSides = 12
  let poly: Pt2[] = Array.from({ length: initSides }, (_, k) => {
    const ang = (k * 2 * Math.PI) / initSides
    return [r0 * Math.cos(ang), r0 * Math.sin(ang)]
  })

  for (const q of neighbors) {
    // 球面 Voronoi 边界：与 p 的夹角等于与 q 的夹角 ⟺ d·(q - p) <= 0
    // 切平面点 x = p + u*t1 + v*t2，代入得线性半平面：(q·p - 1) + u*(q·t1) + v*(q·t2) <= 0
    const a = q.dot(t1)
    const b = q.dot(t2)
    if (Math.abs(a) < 1e-8 && Math.abs(b) < 1e-8) continue
    const c = p.dot(q) - 1
    poly = clipHalfPlane(poly, a, b, c)
    if (poly.length < 3) break
  }

  const geometry = new THREE.BufferGeometry()
  if (poly.length < 3) return geometry

  // 外接半径（未收缩）：决定 UV 缩放，让封面完整铺满多边形内接区域
  let uExtent = 0.05
  for (const [u, v] of poly) uExtent = Math.max(uExtent, Math.hypot(u, v))
  const uvSpan = 2 * uExtent

  const pos: number[] = []
  const uv: number[] = []
  const indices: number[] = []
  const vTmp = new THREE.Vector3()

  const emitVertex = (u: number, v: number) => {
    const su = u * CELL_SHRINK
    const sv = v * CELL_SHRINK
    vTmp.set(
      p.x + su * t1.x + sv * t2.x,
      p.y + su * t1.y + sv * t2.y,
      p.z + su * t1.z + sv * t2.z,
    ).normalize().multiplyScalar(SPHERE_RADIUS)
    pos.push(vTmp.x, vTmp.y, vTmp.z)
    uv.push(0.5 + u / uvSpan, 0.5 + v / uvSpan)
    return pos.length / 3 - 1
  }

  // 扇形四边形网格：第 i 行位于 O→A 与 O→B 之间 t=i/subdiv 处的截线段上，每行固定 subdiv+1 个顶点
  const subdiv = CELL_SUBDIV
  for (let k = 0; k < poly.length; k++) {
    const A = poly[k]
    const B = poly[(k + 1) % poly.length]
    const grid: number[][] = []
    for (let i = 0; i <= subdiv; i++) {
      const t = i / subdiv
      const row: number[] = []
      for (let j = 0; j <= subdiv; j++) {
        const s = j / subdiv
        const u = t * ((1 - s) * A[0] + s * B[0])
        const v = t * ((1 - s) * A[1] + s * B[1])
        row.push(emitVertex(u, v))
      }
      grid.push(row)
    }
    // 中心根节点仅取一个代表索引，避免零面积退化三角
    const centerIdx = grid[0][0]
    for (let j = 0; j < subdiv; j++) {
      indices.push(centerIdx, grid[1][j], grid[1][j + 1])
    }
    for (let i = 1; i < subdiv; i++) {
      for (let j = 0; j < subdiv; j++) {
        const a = grid[i][j]
        const b = grid[i + 1][j]
        const c = grid[i + 1][j + 1]
        const d = grid[i][j + 1]
        indices.push(a, b, c, a, c, d)
      }
    }
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(indices)
  geometry.computeBoundingSphere()
  return geometry
}

function buildLayout(works: SphereWork[]): TileLayout[] {
  const n = works.length
  if (n === 0) return []
  const points = selectGeodesicPoints(n)
  const tiles: TileLayout[] = []
  for (let i = 0; i < points.length && i < works.length; i++) {
    const p = points[i]
    const neighbors = points.filter((_, j) => j !== i)
    const geometry = buildVoronoiGeometry(p, neighbors, n)
    tiles.push({ work: works[i], geometry })
  }
  return tiles
}

// ---------------------------- 封面纹理（圆角裁切，带缓存） ----------------------------

const textureCache = new Map<string, THREE.Texture>()
const fallbackTextureCache = new Map<string, THREE.Texture>()

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + w - r, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + r)
  ctx.lineTo(x + w, y + h - r)
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  ctx.lineTo(x + r, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.decoding = 'async'
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('cover image load failed'))
    img.src = url
  })
}

async function loadCoverTexture(url: string): Promise<THREE.Texture> {
  const cached = textureCache.get(url)
  if (cached) return cached
  const img = await loadImage(url)
  // 正方形纹理：与切平面 UV 方形映射对应，封面保持原比例不被拉伸
  const W = 384
  const H = 384
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2d context unavailable')
  roundedRectPath(ctx, 0, 0, W, H, 26)
  ctx.clip()
  const scale = Math.max(W / img.width, H / img.height)
  const dw = img.width * scale
  const dh = img.height * scale
  ctx.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  texture.needsUpdate = true
  textureCache.set(url, texture)
  return texture
}

function makeFallbackTexture(name: string): THREE.Texture {
  const cached = fallbackTextureCache.get(name)
  if (cached) return cached
  const W = 384
  const H = 384
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) % 360
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (ctx) {
    roundedRectPath(ctx, 0, 0, W, H, 26)
    ctx.clip()
    const grad = ctx.createLinearGradient(0, 0, W, H)
    grad.addColorStop(0, `hsl(${hash}, 32%, 38%)`)
    grad.addColorStop(1, `hsl(${(hash + 40) % 360}, 36%, 22%)`)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = 'rgba(255,255,255,0.92)'
    ctx.font = '600 96px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText((name.trim().charAt(0) || 'A').toUpperCase(), W / 2, H / 2 + 4)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  fallbackTextureCache.set(name, texture)
  return texture
}

// ---------------------------- 单块球面作品片 ----------------------------

function SphereTile({
  layout,
  hovered,
  pressed,
  spinRef,
  onHover,
  onSelect,
}: {
  layout: TileLayout
  hovered: boolean
  pressed: boolean
  spinRef: MutableRefObject<RotationState>
  onHover: (work: SphereWork | null) => void
  onSelect: (work: SphereWork) => void
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  // 初始即用占位纹理（map 从首帧就存在，避免 three.js 因 map 从无到有需要重编译材质）
  const [texture, setTexture] = useState<THREE.Texture>(() => makeFallbackTexture(layout.work.name))

  useEffect(() => {
    let alive = true
    setTexture(makeFallbackTexture(layout.work.name))
    loadCoverTexture(layout.work.coverUrl)
      .then((tex) => {
        if (alive) setTexture(tex)
      })
      .catch(() => {
        /* 保持占位纹理（封面加载失败不破图） */
      })
    return () => {
      alive = false
    }
  }, [layout.work.coverUrl, layout.work.name])

  useFrame((_, delta) => {
    const mesh = meshRef.current
    if (!mesh) return
    const target = pressed ? 1.12 : hovered ? 1.035 : 1
    const k = 1 - Math.exp(-Math.min(delta, 0.05) * 12)
    const next = mesh.scale.x + (target - mesh.scale.x) * k
    mesh.scale.setScalar(next)
  })

  return (
    <mesh
      ref={meshRef}
      geometry={layout.geometry}
      onPointerOver={(e) => {
        e.stopPropagation()
        onHover(layout.work)
      }}
      onPointerOut={(e) => {
        e.stopPropagation()
        onHover(null)
      }}
      onClick={(e) => {
        e.stopPropagation()
        if (spinRef.current.moved) return
        onSelect(layout.work)
      }}
    >
      <meshBasicMaterial
        map={texture}
        color="#ffffff"
        transparent
        toneMapped={false}
        side={THREE.FrontSide}
      />
    </mesh>
  )
}

// ---------------------------- 场景（旋转 + 镜头） ----------------------------

function SphereScene({
  works,
  spinRef,
  hoveredSlug,
  pressedSlug,
  onHover,
  onSelect,
}: {
  works: SphereWork[]
  spinRef: MutableRefObject<RotationState>
  hoveredSlug: string | null
  pressedSlug: string | null
  onHover: (work: SphereWork | null) => void
  onSelect: (work: SphereWork) => void
}) {
  const groupRef = useRef<THREE.Group>(null)
  const layout = useMemo(() => buildLayout(works), [works])
  const tileCount = layout.length

  // 作品列表变化时释放旧 BufferGeometry 显存
  useEffect(() => {
    return () => {
      layout.forEach((t) => t.geometry.dispose())
    }
  }, [layout])
  const { camera, size } = useThree()

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const s = spinRef.current
    if (!s.dragging) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      const motion = getMotionControl()
      const motionFactor = motion.paused ? 0 : motion.speed
      const autoTarget = s.hovered || pressedSlug ? 0 : AUTO_SPIN_Y * motionFactor
      const ease = 1 - Math.exp(-dt * (autoTarget === 0 ? 2.4 : 0.9))
      s.vx += (0 - s.vx) * ease
      s.vy += (autoTarget - s.vy) * ease
    }
    s.x = Math.max(-TILT_LIMIT, Math.min(TILT_LIMIT, s.x))

    const group = groupRef.current
    if (group) {
      group.rotation.x = s.x
      group.rotation.y = s.y
    }

    // 镜头随容器宽高比自适应球体取景（窄屏自动拉远）；点击作品时轻微推近
    const aspect = Math.max(size.width / Math.max(size.height, 1), 0.35)
    const fitZ = Math.max(CAMERA_BASE_Z, CAMERA_BASE_Z / aspect)
    const targetZ = pressedSlug ? fitZ * CAMERA_FOCUS_FACTOR : fitZ
    camera.position.z += (targetZ - camera.position.z) * (1 - Math.exp(-dt * 8))
    camera.lookAt(0, 0, 0)
  })

  return (
    <group ref={groupRef}>
      {/* 球芯（透过测地格子细缝可见，形成深色分隔线，同时透出暗色氛围） */}
      <mesh>
        <sphereGeometry args={[SPHERE_RADIUS - 0.22, 64, 64]} />
        <meshBasicMaterial color="#0d1526" toneMapped={false} />
      </mesh>
      {tileCount > 0 &&
        layout.map((tile) => (
          <SphereTile
            key={tile.work.id}
            layout={tile}
            hovered={hoveredSlug === tile.work.slug}
            pressed={pressedSlug === tile.work.slug}
            spinRef={spinRef}
            onHover={onHover}
            onSelect={onSelect}
          />
        ))}
    </group>
  )
}

// ---------------------------- WebGL 探测 + 降级列表 ----------------------------

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

function WorkLinkList({ works, label }: { works: SphereWork[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-2">
      {works.map((work) => (
        <li key={work.id}>
          <Link
            to={`/asset/${work.slug}`}
            viewTransition
            className="inline-flex rounded-full border bg-background px-3 py-1 text-xs text-foreground transition-colors hover:bg-accent"
          >
            {work.name}
          </Link>
        </li>
      ))}
    </ul>
  )
}

// ---------------------------- 对外组件 ----------------------------

export function ArtworkSphere({
  works,
  text,
  onOpen,
}: {
  works: SphereWork[]
  text: AnnualReviewText
  onOpen: (work: SphereWork) => void
}) {
  const webgl = useMemo(() => supportsWebGL(), [])
  const spinRef = useRef<RotationState>({
    x: -0.16,
    y: 0.4,
    vx: 0,
    vy: 0,
    dragging: false,
    moved: false,
    hovered: false,
  })
  const [hovered, setHovered] = useState<SphereWork | null>(null)
  const [pressedSlug, setPressedSlug] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    const prev = document.body.style.cursor
    if (hovered) document.body.style.cursor = 'pointer'
    else if (dragging) document.body.style.cursor = 'grabbing'
    return () => {
      document.body.style.cursor = prev
    }
  }, [hovered, dragging])

  const handleHover = useCallback((work: SphereWork | null) => {
    spinRef.current.hovered = work !== null
    setHovered(work)
  }, [])

  const handleSelect = useCallback(
    (work: SphereWork) => {
      if (pressedSlug) return
      setPressedSlug(work.slug)
      spinRef.current.hovered = false
      timerRef.current = window.setTimeout(() => {
        onOpen(work)
      }, CLICK_DELAY_MS)
    },
    [pressedSlug, onOpen],
  )

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    if (pressedSlug) return
    const s = spinRef.current
    s.dragging = true
    s.moved = false
    setDragging(true)
    const startX = e.clientX
    const startY = e.clientY
    let lastX = startX
    let lastY = startY

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - lastX
      const dy = ev.clientY - lastY
      lastX = ev.clientX
      lastY = ev.clientY
      const st = spinRef.current
      st.x += dy * 0.006
      st.y += dx * 0.006
      st.vx = Math.max(-5, Math.min(5, dy * 0.006 * 30))
      st.vy = Math.max(-5, Math.min(5, dx * 0.006 * 30))
      if (Math.abs(ev.clientX - startX) + Math.abs(ev.clientY - startY) > 6) st.moved = true
    }
    const onUp = () => {
      spinRef.current.dragging = false
      setDragging(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  return (
    <div>
      {webgl ? (
        <div
          className={cn(
            'relative h-[460px] w-full touch-none select-none bg-transparent sm:h-[680px] lg:h-[820px]',
            dragging ? 'cursor-grabbing' : 'cursor-grab',
          )}
          onPointerDown={handlePointerDown}
        >
          <Canvas
            dpr={[1, 2]}
            camera={{ position: [0, 0, CAMERA_BASE_Z], fov: CAMERA_FOV, near: 0.1, far: 60 }}
            gl={{ antialias: true, alpha: true }}
          >
            <SphereScene
              works={works}
              spinRef={spinRef}
              hoveredSlug={hovered?.slug ?? null}
              pressedSlug={pressedSlug}
              onHover={handleHover}
              onSelect={handleSelect}
            />
          </Canvas>
        </div>
      ) : (
        <div className="px-4 py-6">
          <WorkLinkList works={works} label={text.sphereListLabel} />
        </div>
      )}

      {/* 无障碍 / 无 3D 时的等价入口（视觉隐藏） */}
      {webgl && (
        <div className="sr-only">
          <WorkLinkList works={works} label={text.sphereListLabel} />
        </div>
      )}
    </div>
  )
}
