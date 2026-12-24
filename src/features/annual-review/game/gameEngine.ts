import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import frogModelUrl from './assets/naiwa-frog.glb?url'
import lamboModelUrl from './assets/lamborghini-gallardo.glb?url'
import type { GameAPlusGroup, GameArtworkData } from './gameApi'
import { buildForbiddenCity, type AABB, type ArtworkSpot, type CityBuildResult } from './forbiddenCity'
import { buildLamborghiniFromGltf, buildVoxelJeep, buildVoxelMotorcycle, type VehicleVisual } from './vehicles'
import { createLabelSprite } from './voxelMaterials'
import { ParticleSystem, SoundSynth, createSkyDome } from './effects'

export type GameMode = 'run' | 'fly' | 'car' | 'moto'
export type LightingPreset = 'day' | 'sunset' | 'night'

export interface ArtworkPayload {
  kind: 'main' | 'aplus'
  id: string
  title: string
  subtitle: string
  slug: string
  urls: string[]
}

export interface GameSnapshot {
  ready: boolean
  modelLoaded: boolean
  mode: GameMode
  lighting: LightingPreset
  autoFollow: boolean
  muted: boolean
  speed: number
  altitude: number
  discovered: number
  totalArtworks: number
  loadedTextures: number
  totalTextures: number
  nearby: { id: string; title: string; subtitle: string; kind: 'main' | 'aplus' } | null
  x: number
  y: number
  z: number
  heading: number
  camYaw: number
}

export interface EngineCallbacks {
  onSnapshot: (s: GameSnapshot) => void
  onOpenArtwork: (p: ArtworkPayload) => void
  onDiscover: (title: string, discovered: number, total: number) => void
  onProgress: (text: string, pct: number) => void
  onToast: (msg: string) => void
}

interface ArtworkRecord {
  id: string
  kind: 'main' | 'aplus'
  title: string
  subtitle: string
  slug: string
  urls: string[]
  group: THREE.Group
  picture: THREE.Mesh
  backPicture?: THREE.Mesh
  pictureMat: THREE.MeshBasicMaterial
  backing: THREE.Mesh
  pedestal: THREE.Mesh
  trimBars: THREE.Mesh[]
  beacon: THREE.Mesh
  label: THREE.Sprite
  ring: THREE.Mesh
  beaconBaseY: number
  phase: number
  discovered: boolean
  aspect: number
  isAplusReady: boolean
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI
  return a + d * t
}

function isMotoRollTarget(isCar: boolean, turnLeft: number, absSpeed: number): number {
  return isCar
    ? turnLeft * Math.min(1, absSpeed / 34) * 0.032
    : -turnLeft * Math.min(1, absSpeed / 23) * 0.52
}

function seededRandom(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class ForbiddenCityGame {
  private renderer: THREE.WebGLRenderer
  private scene: THREE.Scene
  private camera: THREE.PerspectiveCamera
  private city: CityBuildResult
  private sunLight: THREE.DirectionalLight
  private hemiLight: THREE.HemisphereLight
  private sky: ReturnType<typeof createSkyDome>

  // 碰撞空间哈希网格
  private cellSize = 16
  private grid = new Map<string, number[]>()
  private stamps: Int32Array
  private stampCounter = 1

  // 角色与载具
  private frogRoot = new THREE.Group()
  private frogSeat = new THREE.Group()
  private frogBob = new THREE.Group()
  private modelInner: THREE.Object3D | null = null
  private jetRing: THREE.Mesh
  private car: VehicleVisual
  private moto: VehicleVisual
  private carModelLoaded = false
  private carEnvMap: THREE.Texture | null = null

  // 物理与相机状态
  private pos = new THREE.Vector3(0, 0.95, 195)
  private vy = 0
  private onGround = false
  private heading = Math.PI
  private velXZ = new THREE.Vector2(0, 0)
  private vehicleSpeed = 0
  private vehicleSteer = 0
  private slopePitch = 0
  private motoRoll = 0
  private runPhase = 0
  private landSquash = 0
  private landSpringVel = 0
  private camShake = 0
  private impactCooldown = 0
  private physicsAccum = 0
  private readonly fixedDt = 1 / 120
  private frameFwdIn = 0
  private frameRightIn = 0
  private frameBoost = false
  private mode: GameMode = 'run'
  private lighting: LightingPreset = 'sunset'
  private autoFollow = true
  private camYaw = Math.PI
  private camPitch = 0.3
  private camDist = 9
  private curCamDist = 9
  private pivotPos = new THREE.Vector3(0, 2.6, 195)
  private lastUserOrbit = 0

  // 输入
  private keys = new Set<string>()
  private jumpHeld = false
  private jumpBufferTimer = 0
  private coyoteTimer = 0
  private lastSpaceTap = 0
  private joyX = 0
  private joyY = 0
  private touchJump = false
  private touchDown = false
  private touchBoost = false
  private inputEnabled = true
  private destroyed = false
  private pausedByVisibility = false

  // 指针拖拽与射线
  private pointers = new Map<number, { x: number; y: number }>()
  private dragMoved = 0
  private downTime = 0
  private pinchDist = 0
  private raycaster = new THREE.Raycaster()
  private clickTargets: THREE.Object3D[] = []

  // 作品与粒子
  private artworks: ArtworkRecord[] = []
  private artworkGroup = new THREE.Group()
  private nearby: ArtworkRecord | null = null
  private discoveredCount = 0
  private loadedTextures = 0
  private totalTextures = 0
  private groundSpots: ArtworkSpot[]
  private skySpots: ArtworkSpot[]
  private spotRerollSeed = 2026
  private particles: ParticleSystem
  private sound = new SoundSynth()

  // 纹理共享材质
  private ringIdleMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })
  private ringDoneMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.9 })
  private frameDarkMat = new THREE.MeshLambertMaterial({ color: 0x5c1d1a })
  private frameGoldMat = new THREE.MeshLambertMaterial({ color: 0xe5b542, emissive: 0x2b1d00 })
  private pedestalMat = new THREE.MeshLambertMaterial({ color: 0xd9d5ca })

  private rafId = 0
  private clock = new THREE.Clock()
  private elapsed = 0
  private lastSnapshotTime = 0
  private lastNearCheck = 0
  private resizeObserver: ResizeObserver

  constructor(private canvas: HTMLCanvasElement, private cb: EngineCallbacks) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.08

    this.scene = new THREE.Scene()
    this.scene.fog = new THREE.Fog(0xeab07e, 150, 680)
    this.camera = new THREE.PerspectiveCamera(56, 1, 1, 1800)

    this.sky = createSkyDome()
    this.scene.add(this.sky.mesh)

    this.hemiLight = new THREE.HemisphereLight(0xffe4c4, 0x4b3d54, 1.25)
    this.scene.add(this.hemiLight)
    this.sunLight = new THREE.DirectionalLight(0xffb868, 2.2)
    this.sunLight.position.set(-90, 70, 80)
    this.scene.add(this.sunLight)

    this.cb.onProgress('正在铺设故宫金砖与琉璃瓦…', 10)
    this.city = buildForbiddenCity()
    this.scene.add(this.city.group)
    this.groundSpots = this.city.groundSpots
    this.skySpots = this.city.skySpots

    // 构建空间哈希网格
    this.stamps = new Int32Array(this.city.colliders.length)
    this.city.colliders.forEach((c, idx) => {
      const ix0 = Math.floor(c.minX / this.cellSize)
      const ix1 = Math.floor(c.maxX / this.cellSize)
      const iz0 = Math.floor(c.minZ / this.cellSize)
      const iz1 = Math.floor(c.maxZ / this.cellSize)
      for (let ix = ix0; ix <= ix1; ix++) {
        for (let iz = iz0; iz <= iz1; iz++) {
          const k = `${ix},${iz}`
          const arr = this.grid.get(k)
          if (arr) arr.push(idx)
          else this.grid.set(k, [idx])
        }
      }
    })

    this.scene.add(this.artworkGroup)
    this.scene.add(this.frogRoot)
    this.frogRoot.add(this.frogSeat)
    this.frogSeat.add(this.frogBob)

    // 飞行尾焰光环
    this.jetRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.1, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.85 }),
    )
    this.jetRing.rotation.x = Math.PI / 2
    this.jetRing.position.y = 0.18
    this.jetRing.visible = false
    this.frogRoot.add(this.jetRing)

    // 简易体素兜底模型（GLB 加载完成后移除）
    const fallback = this.buildFallbackFrog()
    fallback.name = '__fallbackFrog'
    this.frogBob.add(fallback)

    this.car = buildVoxelJeep()
    this.moto = buildVoxelMotorcycle()
    this.car.group.rotation.order = 'YXZ'
    this.moto.group.rotation.order = 'YXZ'
    this.car.group.visible = false
    this.moto.group.visible = false
    this.scene.add(this.car.group)
    this.scene.add(this.moto.group)

    this.particles = new ParticleSystem(520)
    this.scene.add(this.particles.points)

    this.setLighting('sunset')

    // 初始相机
    this.updateCamera(1, true)
    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(canvas.parentElement ?? canvas)
    this.resize()

    this.bindEvents()
    this.clock.start()
    this.loop()

    // 异步加载奶蛙与兰博基尼模型（不阻塞场景先呈现；车模型未就绪前用体素吉普兜底）
    this.loadFrogModel()
    this.loadLamborghiniModel()
  }

  /** 生成一次性摄影棚环境反射贴图，让金属车漆、镀铬与轮毂有真实高光（不影响故宫其他材质） */
  private buildCarEnvMap(): THREE.Texture {
    const envScene = new THREE.Scene()
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(30, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vP;
          void main(){
            float h = normalize(vP).y;
            vec3 ground = vec3(0.045, 0.05, 0.065);
            vec3 horizon = vec3(0.72, 0.75, 0.82);
            vec3 zenith = vec3(0.45, 0.62, 0.95);
            vec3 c = h < 0.0 ? mix(ground, horizon, smoothstep(-0.35, 0.0, h)) : mix(horizon, zenith, smoothstep(0.0, 0.75, h));
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    )
    envScene.add(dome)
    const stripMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(18, 3.2), stripMat)
      strip.position.set(Math.cos(a) * 15, 10 + (i % 2) * 3, Math.sin(a) * 15)
      strip.lookAt(0, 0, 0)
      envScene.add(strip)
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    const rt = pmrem.fromScene(envScene, 0.035)
    pmrem.dispose()
    envScene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()) }
    })
    return rt.texture
  }

  private async loadLamborghiniModel() {
    try {
      const gltf = await new GLTFLoader().loadAsync(lamboModelUrl)
      if (this.destroyed) return
      if (!this.carEnvMap) this.carEnvMap = this.buildCarEnvMap()
      const next = buildLamborghiniFromGltf(gltf.scene, this.carEnvMap)
      next.group.rotation.order = 'YXZ'
      next.group.position.copy(this.car.group.position)
      next.group.rotation.copy(this.car.group.rotation)
      next.group.visible = this.mode === 'car'
      this.scene.add(next.group)
      this.scene.remove(this.car.group)
      this.car = next
      next.headlightMat.color.set(this.lighting === 'day' ? 0xe8e4d0 : this.lighting === 'sunset' ? 0xfff1b8 : 0xffffff)
      this.carModelLoaded = true
    } catch (e) {
      console.error('[game] Lamborghini GLB load failed, keeping fallback jeep', e)
    }
  }

  private buildFallbackFrog(): THREE.Group {
    const g = new THREE.Group()
    const yellow = new THREE.MeshLambertMaterial({ color: 0xf7d054 })
    const belly = new THREE.MeshLambertMaterial({ color: 0xfff9e8 })
    const green = new THREE.MeshBasicMaterial({ color: 0x16a34a })
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 1.1), yellow)
    body.position.y = 0.95
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.2), belly)
    b.position.set(0, 0.95, 0.55)
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1), yellow)
    head.position.y = 1.9
    const e1 = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.12), green)
    e1.position.set(-0.26, 2.05, 0.52)
    const e2 = e1.clone()
    e2.position.x = 0.26
    g.add(body, b, head, e1, e2)
    return g
  }

  private async loadFrogModel() {
    try {
      this.cb.onProgress('正在唤醒奶蛙角色…', 24)
      const gltf = await new GLTFLoader().loadAsync(frogModelUrl)
      if (this.destroyed) return
      const raw = gltf.scene
      const box = new THREE.Box3().setFromObject(raw)
      const center = box.getCenter(new THREE.Vector3())
      const size = box.getSize(new THREE.Vector3())
      const scale = 1.72 / Math.max(0.1, size.y)

      const pivot = new THREE.Group()
      raw.position.set(-center.x, -box.min.y, -center.z)
      // 模型原始面朝本地 -X；旋转 +90° 后朝向本地 +Z（与引擎 heading 约定一致）
      raw.rotation.y = Math.PI / 2
      pivot.add(raw)

      const scaler = new THREE.Group()
      scaler.scale.setScalar(scale)
      scaler.add(pivot)
      scaler.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh
          mesh.frustumCulled = true
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
          for (const m of mats) {
            const std = m as THREE.MeshStandardMaterial
            if (std && 'metalness' in std) {
              std.metalness = 0.04
              std.roughness = 0.64
            }
          }
        }
      })

      const oldFallback = this.frogBob.getObjectByName('__fallbackFrog')
      if (oldFallback) this.frogBob.remove(oldFallback)
      this.frogBob.add(scaler)
      this.modelInner = scaler
      this.cb.onProgress('奶蛙已就位，正在生成站内作品相框与 A+ 长卷…', 42)
      this.emitSnapshot()
    } catch (e) {
      console.error('[game] GLB load failed', e)
      // 兜底体素蛙仍可正常玩
      this.cb.onProgress('角色模型加载异常，已启用方块替身…', 50)
    }
  }

  /** 作品数据加载：单图随机散布在庭院/长街/殿内/浮空仙岛；A+ 像素级无缝竖拼成长卷 */
  async loadArtworks(data: GameArtworkData) {
    if (this.destroyed) return
    const rnd = seededRandom(this.spotRerollSeed)
    const items = data.mainItems.slice(0, 72)
    const skyCount = Math.min(this.skySpots.length, Math.min(16, Math.floor(items.length * 0.28)))
    const chosenSky = this.pickShuffled(this.skySpots, skyCount, rnd)
    const chosenGround = this.pickShuffled(this.groundSpots, items.length - skyCount, rnd)
    const spots: ArtworkSpot[] = []
    for (let i = 0; i < items.length; i++) {
      spots.push(i < skyCount ? chosenSky[i] : chosenGround[i - skyCount])
    }

    const placeholderTex = this.makePlaceholderTexture('作品加载中')
    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const spot = spots[i]
      const y = spot.fixedY ?? this.groundHeightAt(spot.x, spot.z, 40)
      this.createMainArtworkRecord(
        {
          kind: 'main',
          id: item.id,
          title: item.title,
          subtitle: item.assetName,
          slug: item.slug,
          urls: [item.url],
        },
        new THREE.Vector3(spot.x, y, spot.z),
        spot.rotY,
        placeholderTex,
      )
    }

    // 创建 A+ 长卷碑座与画幅（初始先用占位，再异步拼接）
    const aplusSpots = this.city.aplusSpots
    const groups = data.aplusGroups.slice(0, Math.max(aplusSpots.length, data.aplusGroups.length))
    for (let i = 0; i < Math.min(groups.length, 8); i++) {
      const spot = aplusSpots[i % aplusSpots.length]
      const extraOffset = i >= aplusSpots.length ? (Math.floor(i / aplusSpots.length) % 2 === 0 ? 16 : -16) : 0
      const x = spot.x + extraOffset
      const y = this.groundHeightAt(x, spot.z, 40)
      const payload: ArtworkPayload = {
        kind: 'aplus',
        id: groups[i].id,
        title: groups[i].assetName,
        subtitle: `A+ 无缝长卷 · ${groups[i].urls.length} 张竖向拼接`,
        slug: groups[i].slug,
        urls: groups[i].urls,
      }
      const rec = this.createAplusTowerRecord(payload, new THREE.Vector3(x, y, spot.z), spot.rotY, placeholderTex)
      void this.stitchAPlus(rec, groups[i])
    }

    this.totalTextures = items.length
    this.emitSnapshot()
    this.cb.onProgress('作品陆续进场中，奶蛙随时可以出发！', 88)

    // 限制并发 6 加载单图贴图
    let cursor = 0
    const mainRecords = this.artworks.filter((r) => r.kind === 'main')
    const workers = Array.from({ length: 6 }, async () => {
      while (cursor < mainRecords.length) {
        if (this.destroyed) return
        const idx = cursor++
        const rec = mainRecords[idx]
        try {
          const tex = await this.loadTexture(rec.urls[0])
          if (this.destroyed) return
          const img = tex.image as { width?: number; height?: number } | undefined
          const aspect = img && img.width && img.height ? img.width / img.height : 1
          rec.aspect = aspect
          this.fitPictureInFrame(rec, 4.8, 5.4)
          rec.pictureMat.map = tex
          rec.pictureMat.needsUpdate = true
          this.loadedTextures++
          this.emitSnapshot()
        } catch {
          this.loadedTextures++
        }
      }
    })
    await Promise.all(workers)
    if (this.destroyed) return
    this.emitSnapshot()
  }

  private pickShuffled<T>(arr: T[], count: number, rnd: () => number): T[] {
    const copy = arr.slice()
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      const tmp = copy[i]
      copy[i] = copy[j]
      copy[j] = tmp
    }
    return copy.slice(0, Math.min(count, copy.length))
  }

  private makePlaceholderTexture(text: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')!
    const g = ctx.createLinearGradient(0, 0, 512, 512)
    g.addColorStop(0, '#1e3a5f')
    g.addColorStop(1, '#312a5a')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 512, 512)
    ctx.strokeStyle = 'rgba(251,191,36,0.7)'
    ctx.lineWidth = 12
    ctx.strokeRect(18, 18, 476, 476)
    ctx.fillStyle = '#fde68a'
    ctx.font = '700 52px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(text, 256, 256)
    ctx.font = '400 30px sans-serif'
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillText('ACMERD GALLERY', 256, 315)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return tex
  }

  private loadTexture(url: string): Promise<THREE.Texture> {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
          resolve(tex)
        },
        undefined,
        reject,
      )
    })
  }

  private createMainArtworkRecord(payload: ArtworkPayload, pos: THREE.Vector3, rotY: number, placeholder: THREE.Texture): ArtworkRecord {
    const group = new THREE.Group()
    group.position.copy(pos)
    group.rotation.y = rotY

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 1.9), this.pedestalMat)
    pedestal.position.set(0, 0.55, 0)
    group.add(pedestal)

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 6, 24), this.ringIdleMat)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.08
    group.add(ring)

    const backing = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.28), this.frameDarkMat)
    backing.position.set(0, 3.4, 0)
    group.add(backing)

    const pictureMat = new THREE.MeshBasicMaterial({ map: placeholder, toneMapped: false })
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pictureMat)
    picture.position.set(0, 3.4, 0.34)
    group.add(picture)

    const trimBars: THREE.Mesh[] = []
    for (let i = 0; i < 4; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.34), this.frameGoldMat)
      group.add(t)
      trimBars.push(t)
    }

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }))
    group.add(beacon)

    const label = createLabelSprite(`${payload.subtitle}`, { scale: 5.8 })
    group.add(label)

    backing.userData.artId = payload.id
    picture.userData.artId = payload.id
    this.clickTargets.push(backing, picture)

    this.artworkGroup.add(group)
    const rec: ArtworkRecord = {
      id: payload.id,
      kind: 'main',
      title: payload.title,
      subtitle: payload.subtitle,
      slug: payload.slug,
      urls: payload.urls,
      group,
      picture,
      pictureMat,
      backing,
      pedestal,
      trimBars,
      beacon,
      label,
      ring,
      beaconBaseY: 6.6,
      phase: Math.random() * Math.PI * 2,
      discovered: false,
      aspect: 1,
      isAplusReady: false,
    }
    this.fitPictureInFrame(rec, 4.8, 5.4)
    this.artworks.push(rec)
    return rec
  }

  private fitPictureInFrame(rec: ArtworkRecord, maxW: number, maxH: number) {
    let h = maxH
    let w = h * rec.aspect
    if (w > maxW) {
      w = maxW
      h = w / rec.aspect
    }
    const bottomOffset = 1.15
    const centerY = bottomOffset + h / 2
    rec.picture.scale.set(w, h, 1)
    rec.picture.position.y = centerY
    rec.backing.scale.set(w + 0.32, h + 0.32, 1)
    rec.backing.position.y = centerY
    // 四根金色框条
    const [top, bottom, left, right] = rec.trimBars
    top.scale.set(w + 0.52, 0.22, 1)
    top.position.set(0, bottomOffset + h + 0.12, 0)
    bottom.scale.set(w + 0.52, 0.22, 1)
    bottom.position.set(0, bottomOffset - 0.12, 0)
    left.scale.set(0.22, h + 0.2, 1)
    left.position.set(-(w / 2 + 0.12), centerY, 0)
    right.scale.set(0.22, h + 0.2, 1)
    right.position.set(w / 2 + 0.12, centerY, 0)
    rec.beaconBaseY = bottomOffset + h + 0.95
    rec.label.position.set(0, rec.beaconBaseY + 1.35, 0)
  }

  private createAplusTowerRecord(payload: ArtworkPayload, pos: THREE.Vector3, rotY: number, placeholder: THREE.Texture): ArtworkRecord {
    const group = new THREE.Group()
    group.position.copy(pos)
    group.rotation.y = rotY

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(12, 1.1, 8), this.pedestalMat)
    pedestal.position.set(0, 0.55, 0)
    group.add(pedestal)

    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.14, 6, 32), this.ringIdleMat)
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.1
    group.add(ring)

    const backing = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.45), this.frameDarkMat)
    group.add(backing)

    const pictureMat = new THREE.MeshBasicMaterial({ map: placeholder, toneMapped: false })
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pictureMat)
    picture.position.z = 0.5
    group.add(picture)

    const backPicture = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), pictureMat)
    backPicture.position.z = -0.5
    backPicture.rotation.y = Math.PI
    group.add(backPicture)

    // 4 根侧柱/框条 + 上下卷轴杆（索引 4、5 为卷轴杆）
    const trimBars: THREE.Mesh[] = []
    for (let i = 0; i < 6; i++) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.62), i >= 4 ? this.pedestalMat : this.frameGoldMat)
      group.add(t)
      trimBars.push(t)
    }

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshBasicMaterial({ color: 0xfbbf24 }))
    group.add(beacon)

    const label = createLabelSprite(`A+ 长卷 · ${payload.title}`, { bg: 'rgba(32,18,6,0.9)', border: 'rgba(251,191,36,0.95)', scale: 11 })
    group.add(label)

    backing.userData.artId = payload.id
    picture.userData.artId = payload.id
    backPicture.userData.artId = payload.id
    this.clickTargets.push(backing, picture, backPicture)

    this.artworkGroup.add(group)
    const rec: ArtworkRecord = {
      id: payload.id,
      kind: 'aplus',
      title: payload.title,
      subtitle: payload.subtitle,
      slug: payload.slug,
      urls: payload.urls,
      group,
      picture,
      backPicture,
      pictureMat,
      backing,
      pedestal,
      trimBars,
      beacon,
      label,
      ring,
      beaconBaseY: 24,
      phase: Math.random() * Math.PI * 2,
      discovered: false,
      aspect: 0.34,
      isAplusReady: false,
    }
    this.layoutAplusTower(rec, 8.4, 24)
    this.artworks.push(rec)
    return rec
  }

  private layoutAplusTower(rec: ArtworkRecord, worldW: number, worldH: number) {
    const baseY = 1.2
    const centerY = baseY + worldH / 2
    rec.picture.scale.set(worldW, worldH, 1)
    rec.picture.position.y = centerY
    if (rec.backPicture) {
      rec.backPicture.scale.set(worldW, worldH, 1)
      rec.backPicture.position.y = centerY
    }
    rec.backing.scale.set(worldW + 0.6, worldH + 0.5, 1)
    rec.backing.position.y = centerY

    // trimBars[0..3] 为左右两根高柱（上下通长）
    const [left, right] = rec.trimBars
    left.scale.set(0.65, worldH + 1.6, 1)
    left.position.set(-(worldW / 2 + 0.35), centerY, 0)
    right.scale.set(0.65, worldH + 1.6, 1)
    right.position.set(worldW / 2 + 0.35, centerY, 0)
    // trimBars[4] 上卷轴杆、trimBars[5] 下卷轴杆
    const [, , , , topRoller, bottomRoller] = rec.trimBars
    topRoller.scale.set(worldW + 2.8, 0.85, 1.35)
    topRoller.position.set(0, baseY + worldH + 0.35, 0)
    bottomRoller.scale.set(worldW + 2.8, 0.85, 1.35)
    bottomRoller.position.set(0, baseY - 0.32, 0)

    rec.beaconBaseY = baseY + worldH + 2.4
    rec.label.position.set(0, rec.beaconBaseY + 2.3, 0)
    rec.subtitle = rec.subtitle.replace(/\d+ 张/, `${rec.urls.length} 张`)
  }

  private loadHtmlImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error(`img failed: ${url}`))
      img.src = url
    })
  }

  private async stitchAPlus(rec: ArtworkRecord, group: GameAPlusGroup) {
    try {
      this.cb.onProgress(`正在无缝拼接 A+ 长卷「${group.assetName}」…`, 64)
      const loaded = await Promise.all(group.urls.map((u) => this.loadHtmlImage(u).catch(() => null)))
      if (this.destroyed) return
      const imgs = loaded.filter((im): im is HTMLImageElement => im !== null && im.naturalWidth > 0)
      if (imgs.length === 0) return

      const W = 1200
      let totalH = 0
      const sliceHs = imgs.map((im) => {
        const h = Math.max(1, Math.round((W * im.naturalHeight) / im.naturalWidth))
        totalH += h
        return h
      })
      // 浏览器画布高度安全上限
      const maxCanvasH = 8192
      let scaleFix = 1
      if (totalH > maxCanvasH) {
        scaleFix = maxCanvasH / totalH
        totalH = maxCanvasH
      }
      const canvas = document.createElement('canvas')
      canvas.width = W
      canvas.height = Math.round(totalH)
      const ctx = canvas.getContext('2d')!
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(0, 0, W, canvas.height)

      // 逐像素紧贴绘制：无 margin、无间隔 = 真正无缝竖向拼接
      let y = 0
      for (let i = 0; i < imgs.length; i++) {
        const h = Math.round(sliceHs[i] * scaleFix)
        ctx.drawImage(imgs[i], 0, y, W, h)
        y += h
      }

      const tex = new THREE.CanvasTexture(canvas)
      tex.colorSpace = THREE.SRGBColorSpace
      tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      tex.needsUpdate = true

      const aspect = W / totalH
      rec.aspect = aspect
      const worldW = 8.4
      const worldH = worldW / aspect
      this.layoutAplusTower(rec, worldW, worldH)
      rec.pictureMat.map = tex
      rec.pictureMat.needsUpdate = true
      rec.isAplusReady = true
      rec.subtitle = `A+ 无缝长卷 · ${imgs.length} 张竖向拼接`
    } catch (e) {
      console.error('[game] A+ stitch failed', e)
    }
  }

  /** 换一批随机位置：重新随机分布全部单图 */
  rerollArtworks() {
    this.spotRerollSeed = (this.spotRerollSeed + 9973) >>> 0
    const rnd = seededRandom(this.spotRerollSeed)
    const mainRecs = this.artworks.filter((r) => r.kind === 'main')
    const skyCount = Math.min(this.skySpots.length, Math.min(16, Math.floor(mainRecs.length * 0.28)))
    const chosenSky = this.pickShuffled(this.skySpots, skyCount, rnd)
    const chosenGround = this.pickShuffled(this.groundSpots, mainRecs.length - skyCount, rnd)
    mainRecs.forEach((rec, i) => {
      const spot = i < skyCount ? chosenSky[i] : chosenGround[i - skyCount]
      const y = spot.fixedY ?? this.groundHeightAt(spot.x, spot.z, 40)
      rec.group.position.set(spot.x, y, spot.z)
      rec.group.rotation.y = spot.rotY
      this.particles.burst(new THREE.Vector3(spot.x, y + 3, spot.z), 12, 0x38bdf8, 6, 0.9, 2)
    })
    this.nearby = null
    this.cb.onToast('已随机重排单图位置，新一轮寻宝开始！')
    this.sound.switchMode()
  }

  setMode(mode: GameMode) {
    if (this.mode === mode) return
    const prevMode = this.mode
    this.mode = mode
    this.jumpBufferTimer = 0
    this.coyoteTimer = 0
    this.vehicleSteer = 0
    this.slopePitch = 0

    const defaultDist: Record<GameMode, number> = { run: 9, fly: 12, car: 13.5, moto: 11.5 }
    this.camDist = defaultDist[mode]

    if (mode === 'fly') {
      // 进入飞行：给一个柔和托举，避免从高处切换时突然下坠
      this.vy = clamp(Math.max(this.vy * 0.35, 2.2), 2.2, 9)
      this.pos.y += 0.45
      this.onGround = false
    } else if (prevMode === 'fly') {
      // 退出飞行：限制继承的下落速度，避免高速砸地手感突兀
      this.vy = clamp(this.vy, -12, 8)
      this.velXZ.multiplyScalar(0.6)
      this.vehicleSpeed = 0
    } else if (mode === 'car' || mode === 'moto') {
      if (prevMode === 'car' || prevMode === 'moto') {
        // 车与摩托互换保留 70% 惯性
        this.vehicleSpeed *= 0.7
      } else {
        this.vehicleSpeed = clamp(Math.hypot(this.velXZ.x, this.velXZ.y) * 0.5, 0, 12)
      }
    } else {
      this.vehicleSpeed = 0
      if (prevMode === 'run') this.vy = clamp(this.vy, -12, 12)
    }

    this.car.group.visible = mode === 'car'
    this.moto.group.visible = mode === 'moto'
    this.jetRing.visible = mode === 'fly'
    this.sound.switchMode()
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 16, 0x67e8f9, 5, 0.7, 3)
    this.emitSnapshot()
  }

  setLighting(preset: LightingPreset) {
    this.lighting = preset
    const m = this.city.materials
    if (preset === 'day') {
      this.sky.uniforms.uTop.value.set(0x3d84e6)
      this.sky.uniforms.uBottom.value.set(0xc6e8ff)
      this.sky.uniforms.uSunColor.value.set(0xfff8e6)
      this.sky.uniforms.uSunStrength.value = 0.9
      this.scene.fog = new THREE.Fog(0xcbe8ff, 180, 760)
      this.sunLight.color.set(0xfff6e5)
      this.sunLight.intensity = 2.5
      this.sunLight.position.set(60, 140, 50)
      this.sky.uniforms.uSunDir.value.copy(this.sunLight.position).normalize()
      this.hemiLight.color.set(0xeef8ff)
      this.hemiLight.groundColor.set(0x6b655c)
      this.hemiLight.intensity = 1.35
      m.lantern.emissiveIntensity = 0.1
      m.lanternFrame.emissiveIntensity = 0.1
      this.car.headlightMat.color.set(0xe8e4d0)
      this.moto.headlightMat.color.set(0xe8e4d0)
      for (const l of this.city.lanternLights) { l.visible = false; l.intensity = 0 }
      for (const l of this.city.skyLanterns) l.visible = false
    } else if (preset === 'sunset') {
      this.sky.uniforms.uTop.value.set(0x454d99)
      this.sky.uniforms.uBottom.value.set(0xf8b072)
      this.sky.uniforms.uSunColor.value.set(0xffc678)
      this.sky.uniforms.uSunStrength.value = 1.15
      this.scene.fog = new THREE.Fog(0xe9ad79, 150, 660)
      this.sunLight.color.set(0xffb063)
      this.sunLight.intensity = 2.5
      this.sunLight.position.set(-110, 62, 72)
      this.sky.uniforms.uSunDir.value.copy(this.sunLight.position).normalize()
      this.hemiLight.color.set(0xffd6b3)
      this.hemiLight.groundColor.set(0x4a3b5c)
      this.hemiLight.intensity = 1.2
      m.lantern.emissiveIntensity = 0.55
      m.lanternFrame.emissiveIntensity = 0.4
      this.car.headlightMat.color.set(0xfff1b8)
      this.moto.headlightMat.color.set(0xfff1b8)
      for (const l of this.city.lanternLights) { l.visible = true; l.intensity = 120 }
      for (const l of this.city.skyLanterns) l.visible = false
    } else {
      this.sky.uniforms.uTop.value.set(0x050a1c)
      this.sky.uniforms.uBottom.value.set(0x1a2a56)
      this.sky.uniforms.uSunColor.value.set(0x8fb8ff)
      this.sky.uniforms.uSunStrength.value = 0.35
      this.scene.fog = new THREE.Fog(0x101b38, 140, 600)
      this.sunLight.color.set(0x8fb6ff)
      this.sunLight.intensity = 0.75
      this.sunLight.position.set(80, 120, -60)
      this.sky.uniforms.uSunDir.value.copy(this.sunLight.position).normalize()
      this.hemiLight.color.set(0x5d7ec4)
      this.hemiLight.groundColor.set(0x1b1d33)
      this.hemiLight.intensity = 0.55
      m.lantern.emissiveIntensity = 2.4
      m.lanternFrame.emissiveIntensity = 1.5
      this.car.headlightMat.color.set(0xffffff)
      this.moto.headlightMat.color.set(0xffffff)
      for (const l of this.city.lanternLights) { l.visible = true; l.intensity = 480 }
      for (const l of this.city.skyLanterns) l.visible = true
    }
    this.emitSnapshot()
  }

  cycleLighting() {
    const next: LightingPreset = this.lighting === 'day' ? 'sunset' : this.lighting === 'sunset' ? 'night' : 'day'
    this.setLighting(next)
  }

  toggleAutoFollow() {
    this.autoFollow = !this.autoFollow
    this.cb.onToast(this.autoFollow ? '已开启镜头自动跟随' : '已切换自由视角（拖拽画面任意调整相机角度）')
    this.emitSnapshot()
  }

  toggleMute() {
    this.sound.muted = !this.sound.muted
    this.emitSnapshot()
  }

  setInputEnabled(enabled: boolean) {
    this.inputEnabled = enabled
    if (!enabled) {
      this.keys.clear()
      this.joyX = 0
      this.joyY = 0
      this.touchJump = false
      this.touchDown = false
      this.touchBoost = false
      this.jumpHeld = false
      this.jumpBufferTimer = 0
      this.coyoteTimer = 0
      this.pointers.clear()
    }
  }

  setJoystick(x: number, y: number) {
    // 径向死区 + 平滑曲线：防止摇杆回中微漂导致角色自走，推到底给满速
    const mag = Math.hypot(x, y)
    const dead = 0.12
    if (mag < dead) {
      this.joyX = 0
      this.joyY = 0
      return
    }
    const scaled = Math.pow(Math.min(1, (mag - dead) / (1 - dead)), 1.15)
    const k = scaled / Math.max(mag, 1e-5)
    this.joyX = clamp(x * k, -1, 1)
    this.joyY = clamp(y * k, -1, 1)
  }

  setTouchAction(action: 'jump' | 'down' | 'boost', pressed: boolean) {
    if (action === 'jump') {
      if (pressed && !this.touchJump && this.mode !== 'fly') {
        this.jumpBufferTimer = 0.16
      }
      this.touchJump = pressed
      this.jumpHeld = pressed
    } else if (action === 'down') {
      this.touchDown = pressed
    } else {
      this.touchBoost = pressed
    }
  }

  openNearby() {
    if (this.nearby) this.openArtworkRecord(this.nearby)
  }

  openAdjacent(offset: number) {
    if (this.artworks.length === 0) return
    const current = this.artworks.findIndex((a) => a.id === this.lastOpenedId)
    const base = current >= 0 ? current : 0
    const next = (base + offset + this.artworks.length * 4) % this.artworks.length
    this.openArtworkRecord(this.artworks[next])
  }

  private lastOpenedId: string | null = null

  teleport(landmarkId: string) {
    const lm = this.city.landmarks.find((l) => l.id === landmarkId)
    if (!lm) return
    const y = this.groundHeightAt(lm.x, lm.z, 60)
    this.pos.set(lm.x, y + 0.05, lm.z)
    this.vy = 0
    this.vehicleSpeed = 0
    this.velXZ.set(0, 0)
    this.jumpBufferTimer = 0
    this.coyoteTimer = 0
    this.heading = lm.yaw
    this.camYaw = lm.yaw
    this.curCamDist = this.camDist
    this.pivotPos.set(lm.x, y + 2, lm.z)
    this.updateCamera(0.016, true)
    this.particles.burst(this.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 28, 0xfbbf24, 8, 1, 3)
    this.sound.switchMode()
    this.emitSnapshot()
  }

  getLandmarks() {
    return this.city.landmarks
  }

  /** 供自动化测试或调试读取内部状态 */
  getDebugState() {
    return {
      elapsed: this.elapsed,
      pos: this.pos.toArray(),
      vx: this.velXZ.x,
      vz: this.velXZ.y,
      vy: this.vy,
      vehicleSpeed: this.vehicleSpeed,
      heading: this.heading,
      mode: this.mode,
      onGround: this.onGround,
      modelLoaded: Boolean(this.modelInner),
      carModelLoaded: this.carModelLoaded,
      artworks: this.artworks.length,
      aplusReady: this.artworks.filter((r) => r.kind === 'aplus' && r.isAplusReady).length,
      discovered: this.discoveredCount,
      camYaw: this.camYaw,
      camPitch: this.camPitch,
      camDist: this.camDist,
      curCamDist: this.curCamDist,
      cameraPos: this.camera.position.toArray(),
      inputEnabled: this.inputEnabled,
    }
  }

  // ---------------- 空间碰撞查询 ----------------

  private queryColliders(minX: number, maxX: number, minZ: number, maxZ: number): number[] {
    const out: number[] = []
    const stamp = ++this.stampCounter
    const ix0 = Math.floor(minX / this.cellSize)
    const ix1 = Math.floor(maxX / this.cellSize)
    const iz0 = Math.floor(minZ / this.cellSize)
    const iz1 = Math.floor(maxZ / this.cellSize)
    for (let ix = ix0; ix <= ix1; ix++) {
      for (let iz = iz0; iz <= iz1; iz++) {
        const arr = this.grid.get(`${ix},${iz}`)
        if (!arr) continue
        for (const idx of arr) {
          if (this.stamps[idx] === stamp) continue
          this.stamps[idx] = stamp
          out.push(idx)
        }
      }
    }
    return out
  }

  private groundHeightAt(x: number, z: number, feetY: number, stepH = 0.75, radius = 0.5): number {
    let best = 0
    const footR = radius * 0.82
    const candidates = this.queryColliders(x - footR, x + footR, z - footR, z + footR)
    for (const idx of candidates) {
      const c: AABB = this.city.colliders[idx]
      // 圆形脚盘检测，避免在方形角外沿“悬空站立”
      const cx = clamp(x, c.minX, c.maxX)
      const cz = clamp(z, c.minZ, c.maxZ)
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) > footR * footR) continue
      if (c.maxY <= feetY + stepH + 0.06 && c.maxY > best) best = c.maxY
    }
    return best
  }

  /**
   * 圆形碰撞体对 AABB 墙体做精确推离（圆柱-方块最近点法）：
   * 绕过柱子和墙角是顺滑滑动而不是卡死在最小轴上。
   * 返回归一化碰撞法线与本次累计推出位移。
   */
  private collideCircle(pos: THREE.Vector3, radius: number, height: number, stepH: number): { nx: number; nz: number; push: number; hit: boolean } {
    const lowY = pos.y + stepH
    const highY = pos.y + height
    const ids = this.queryColliders(pos.x - radius - 2, pos.x + radius + 2, pos.z - radius - 2, pos.z + radius + 2)
    let nxSum = 0
    let nzSum = 0
    let pushTotal = 0
    let hit = false

    for (let pass = 0; pass < 2; pass++) {
      let moved = false
      for (const idx of ids) {
        const c: AABB = this.city.colliders[idx]
        if (c.maxY <= lowY + 0.002 || c.minY >= highY - 0.002) continue
        const cx = clamp(pos.x, c.minX, c.maxX)
        const cz = clamp(pos.z, c.minZ, c.maxZ)
        const dx = pos.x - cx
        const dz = pos.z - cz
        const d2 = dx * dx + dz * dz
        if (d2 >= radius * radius) continue

        let nx = 0
        let nz = 0
        let pen = 0
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2)
          nx = dx / d
          nz = dz / d
          pen = radius - d
        } else {
          // 圆心落在盒内部（极少见的穿透兜底），沿最浅穿透轴推出
          const leftPen = pos.x - c.minX
          const rightPen = c.maxX - pos.x
          const nearPen = pos.z - c.minZ
          const farPen = c.maxZ - pos.z
          const mx = Math.min(leftPen, rightPen)
          const mz = Math.min(nearPen, farPen)
          if (mx < mz) {
            nx = leftPen < rightPen ? -1 : 1
            pen = mx + radius
          } else {
            nz = nearPen < farPen ? -1 : 1
            pen = mz + radius
          }
        }
        const amount = pen + 0.0015
        pos.x += nx * amount
        pos.z += nz * amount
        nxSum += nx
        nzSum += nz
        pushTotal += amount
        hit = true
        moved = true
      }
      if (!moved) break
    }

    const len = Math.hypot(nxSum, nzSum)
    return len > 1e-6
      ? { nx: nxSum / len, nz: nzSum / len, push: pushTotal, hit }
      : { nx: 0, nz: 0, push: pushTotal, hit }
  }

  /** 头顶碰撞（跳高/飞行上升时不再穿屋顶天花板） */
  private clampCeiling(pos: THREE.Vector3, prevY: number, height: number, radius: number): boolean {
    if (this.vy <= 0) return false
    const prevHead = prevY + height
    const newHead = pos.y + height
    const r = radius * 0.78
    const ids = this.queryColliders(pos.x - r, pos.x + r, pos.z - r, pos.z + r)
    let ceiling = Infinity
    for (const idx of ids) {
      const c: AABB = this.city.colliders[idx]
      if (c.minY < prevHead - 0.06 || c.minY > newHead + 0.02) continue
      const cx = clamp(pos.x, c.minX, c.maxX)
      const cz = clamp(pos.z, c.minZ, c.maxZ)
      if ((pos.x - cx) * (pos.x - cx) + (pos.z - cz) * (pos.z - cz) > r * r) continue
      if (c.minY < ceiling) ceiling = c.minY
    }
    if (ceiling < Infinity) {
      pos.y = ceiling - height - 0.01
      this.vy = 0
      return true
    }
    return false
  }

  /** 相机视线防遮挡：返回 pivot → 目标相机位置射线上的最近碰撞比例 (0..1) */
  private cameraLineClearance(fromX: number, fromY: number, fromZ: number, toX: number, toY: number, toZ: number, pad: number): number {
    const dx = toX - fromX
    const dy = toY - fromY
    const dz = toZ - fromZ
    const minX = Math.min(fromX, toX) - pad
    const maxX = Math.max(fromX, toX) + pad
    const minZ = Math.min(fromZ, toZ) - pad
    const maxZ = Math.max(fromZ, toZ) + pad
    const ids = this.queryColliders(minX, maxX, minZ, maxZ)
    let bestT = 1
    for (const idx of ids) {
      const c: AABB = this.city.colliders[idx]
      // 地面台基本身不算遮挡（相机通常高于地面，配合 camPitch 下限与落地保护）
      if (c.maxY <= 0.5) continue
      const bMinX = c.minX - pad, bMaxX = c.maxX + pad
      const bMinY = c.minY - pad, bMaxY = c.maxY + pad
      const bMinZ = c.minZ - pad, bMaxZ = c.maxZ + pad

      let tMin = 0
      let tMax = bestT
      // X slab
      if (Math.abs(dx) < 1e-8) {
        if (fromX < bMinX || fromX > bMaxX) continue
      } else {
        let t1 = (bMinX - fromX) / dx
        let t2 = (bMaxX - fromX) / dx
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
        tMin = Math.max(tMin, t1)
        tMax = Math.min(tMax, t2)
        if (tMin > tMax) continue
      }
      // Y slab
      if (Math.abs(dy) < 1e-8) {
        if (fromY < bMinY || fromY > bMaxY) continue
      } else {
        let t1 = (bMinY - fromY) / dy
        let t2 = (bMaxY - fromY) / dy
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
        tMin = Math.max(tMin, t1)
        tMax = Math.min(tMax, t2)
        if (tMin > tMax) continue
      }
      // Z slab
      if (Math.abs(dz) < 1e-8) {
        if (fromZ < bMinZ || fromZ > bMaxZ) continue
      } else {
        let t1 = (bMinZ - fromZ) / dz
        let t2 = (bMaxZ - fromZ) / dz
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
        tMin = Math.max(tMin, t1)
        tMax = Math.min(tMax, t2)
        if (tMin > tMax) continue
      }
      if (tMin < bestT) bestT = Math.max(0, tMin)
    }
    return bestT
  }

  // ---------------- 事件绑定 ----------------

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.inputEnabled) return
    const target = e.target as HTMLElement | null
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return

    const code = e.code
    const handled = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyF', 'KeyC', 'KeyE', 'KeyQ', 'KeyR', 'KeyV', 'KeyL', 'KeyM', 'Digit1', 'Digit2', 'Digit3', 'Digit4']
    if (!handled.includes(code)) return
    e.preventDefault()
    e.stopPropagation()

    if (code === 'Space') {
      this.jumpHeld = true
      if (!e.repeat) {
        const now = performance.now()
        // 地面双击与起跳上升段连点绝不误触飞行；只有“下落中（vy<0）连按空格”才触发救援飞行
        const isFalling = this.mode === 'run' && !this.onGround && this.coyoteTimer <= 0 && this.vy < 0
        if (isFalling && now - this.lastSpaceTap < 350) {
          this.setMode('fly')
          this.jumpHeld = true
          this.jumpBufferTimer = 0
          this.lastSpaceTap = 0
        } else {
          if (this.mode !== 'fly') this.jumpBufferTimer = 0.16
          this.lastSpaceTap = now
        }
      }
    }
    if (!e.repeat) {
      if (code === 'Digit1') this.setMode('run')
      else if (code === 'Digit2') this.setMode('fly')
      else if (code === 'Digit3') this.setMode('car')
      else if (code === 'Digit4') this.setMode('moto')
      else if (code === 'KeyF') this.setMode(this.mode === 'fly' ? 'run' : 'fly')
      else if (code === 'KeyE') this.openNearby()
      else if (code === 'KeyV') this.toggleAutoFollow()
      else if (code === 'KeyL') this.cycleLighting()
      else if (code === 'KeyM') this.toggleMute()
    }
    this.keys.add(code)
  }

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code)
    if (e.code === 'Space') this.jumpHeld = false
  }

  private onWindowBlur = () => {
    this.keys.clear()
    this.joyX = 0
    this.joyY = 0
    this.touchJump = false
    this.touchDown = false
    this.touchBoost = false
    this.jumpHeld = false
    this.jumpBufferTimer = 0
    this.pointers.clear()
  }

  private onVisibilityChange = () => {
    this.pausedByVisibility = document.hidden
    if (!document.hidden) this.clock.getDelta()
  }

  private onPointerDown = (e: PointerEvent) => {
    this.canvas.setPointerCapture?.(e.pointerId)
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (this.pointers.size === 2) {
      const [p1, p2] = Array.from(this.pointers.values())
      this.pinchDist = Math.hypot(p1.x - p2.x, p1.y - p2.y)
    }
    this.dragMoved = 0
    this.downTime = performance.now()
  }

  private onPointerMove = (e: PointerEvent) => {
    const prev = this.pointers.get(e.pointerId)
    if (!prev) return
    const dx = e.clientX - prev.x
    const dy = e.clientY - prev.y
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    this.dragMoved += Math.abs(dx) + Math.abs(dy)

    if (this.pointers.size === 2) {
      const [p1, p2] = Array.from(this.pointers.values())
      const d = Math.hypot(p1.x - p2.x, p1.y - p2.y)
      if (this.pinchDist > 0 && d > 0) {
        this.camDist = clamp(this.camDist * (this.pinchDist / d), 3.2, 72)
      }
      this.pinchDist = d
      this.lastUserOrbit = performance.now()
      return
    }
    if (e.buttons !== 0 || e.pointerType === 'touch') {
      const sens = e.pointerType === 'touch' ? 0.0064 : 0.0046
      this.camYaw -= dx * sens
      this.camPitch = clamp(this.camPitch + dy * sens * 0.86, -0.48, 1.46)
      this.lastUserOrbit = performance.now()
    }
  }

  private onPointerUp = (e: PointerEvent) => {
    const wasSingle = this.pointers.size === 1
    this.pointers.delete(e.pointerId)
    if (wasSingle && e.button === 0 && this.dragMoved < 8 && performance.now() - this.downTime < 420) {
      this.handleSceneClick(e.clientX, e.clientY)
    }
    if (this.pointers.size < 2) this.pinchDist = 0
  }

  private onWheel = (e: WheelEvent) => {
    e.preventDefault()
    this.camDist = clamp(this.camDist * (1 + e.deltaY * 0.0011), 3.2, 72)
  }

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }

  private bindEvents() {
    document.addEventListener('keydown', this.onKeyDown, true)
    document.addEventListener('keyup', this.onKeyUp, true)
    window.addEventListener('blur', this.onWindowBlur)
    document.addEventListener('visibilitychange', this.onVisibilityChange)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    this.canvas.addEventListener('pointermove', this.onPointerMove)
    this.canvas.addEventListener('pointerup', this.onPointerUp)
    this.canvas.addEventListener('pointercancel', this.onPointerUp)
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false })
    this.canvas.addEventListener('contextmenu', this.onContextMenu)
  }

  private handleSceneClick(clientX: number, clientY: number) {
    if (!this.inputEnabled) return
    const rect = this.canvas.getBoundingClientRect()
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(ndc, this.camera)
    const hits = this.raycaster.intersectObjects(this.clickTargets, false)
    if (hits.length > 0) {
      const artId = hits[0].object.userData.artId as string | undefined
      const rec = this.artworks.find((a) => a.id === artId)
      if (rec) this.openArtworkRecord(rec)
    }
  }

  private openArtworkRecord(rec: ArtworkRecord) {
    this.lastOpenedId = rec.id
    this.markDiscovered(rec, false)
    this.cb.onOpenArtwork({ kind: rec.kind, id: rec.id, title: rec.title, subtitle: rec.subtitle, slug: rec.slug, urls: rec.urls })
  }

  private markDiscovered(rec: ArtworkRecord, withEffect: boolean) {
    if (rec.discovered) return
    rec.discovered = true
    rec.ring.material = this.ringDoneMat
    ;(rec.beacon.material as THREE.MeshBasicMaterial).color.set(0x34d399)
    this.discoveredCount++
    if (withEffect) {
      const center = rec.group.position.clone().add(new THREE.Vector3(0, rec.kind === 'aplus' ? 5 : 3.5, 0))
      this.particles.burst(center, 34, 0xfbbf24, 9, 1.4, 4)
      this.sound.discover()
      this.cb.onDiscover(rec.title, this.discoveredCount, this.artworks.length)
    }
  }

  // ---------------- 主循环与物理 ----------------

  private loop = () => {
    if (this.destroyed) return
    this.rafId = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.1)
    if (this.pausedByVisibility) return
    this.elapsed += dt

    if (this.inputEnabled) this.stepPhysics(dt)
    else {
      this.velXZ.multiplyScalar(Math.max(0, 1 - dt * 8))
      this.vehicleSpeed *= Math.max(0, 1 - dt * 4)
    }
    this.updateVisuals(dt)
    this.updateCamera(dt, false)
    this.particles.update(dt)
    this.updateEnvironment(dt)

    this.renderer.render(this.scene, this.camera)

    if (this.elapsed - this.lastNearCheck > 0.15) {
      this.lastNearCheck = this.elapsed
      this.checkProximity()
    }
    if (this.elapsed - this.lastSnapshotTime > 0.1) {
      this.lastSnapshotTime = this.elapsed
      this.emitSnapshot()
    }
  }

  private stepPhysics(dt: number) {
    // 键盘 + 摇杆输入合成（键盘斜向归一化，避免对角线快 41%）
    let forwardIn = 0
    let rightIn = 0
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forwardIn += 1
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forwardIn -= 1
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) rightIn += 1
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) rightIn -= 1
    const kLen = Math.hypot(forwardIn, rightIn)
    if (kLen > 1) { forwardIn /= kLen; rightIn /= kLen }
    forwardIn = clamp(forwardIn + this.joyY, -1, 1)
    rightIn = clamp(rightIn + this.joyX, -1, 1)
    const jLen = Math.hypot(forwardIn, rightIn)
    if (jLen > 1) { forwardIn /= jLen; rightIn /= jLen }
    const boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchBoost
    this.frameFwdIn = forwardIn
    this.frameRightIn = rightIn
    this.frameBoost = boost

    // 键盘镜头旋转
    if (this.keys.has('KeyQ')) {
      this.camYaw += dt * 2.2
      this.lastUserOrbit = performance.now()
    }
    if (this.keys.has('KeyR')) {
      this.camYaw -= dt * 2.2
      this.lastUserOrbit = performance.now()
    }

    // 固定 120Hz 子步积分：任何帧率下手感一致，高速也不会穿墙穿地板
    this.physicsAccum = Math.min(this.physicsAccum + dt, this.fixedDt * 12)
    while (this.physicsAccum >= this.fixedDt) {
      this.stepFixed(this.fixedDt)
      this.physicsAccum -= this.fixedDt
    }

    // 场地边界保护（护城河外仍可游玩至 ±235m）
    this.pos.x = clamp(this.pos.x, -235, 235)
    this.pos.z = clamp(this.pos.z, -235, 235)
    if (this.pos.y < -10 || Number.isNaN(this.pos.y)) {
      this.pos.set(0, 1, 195)
      this.vy = 0
      this.velXZ.set(0, 0)
      this.vehicleSpeed = 0
    }
  }

  private stepFixed(h: number) {
    this.impactCooldown = Math.max(0, this.impactCooldown - h)
    if (this.mode === 'car' || this.mode === 'moto') {
      this.stepVehicle(h, this.frameFwdIn, this.frameRightIn, this.frameBoost)
    } else if (this.mode === 'fly') {
      this.stepFly(h, this.frameFwdIn, this.frameRightIn, this.frameBoost)
    } else {
      this.stepRun(h, this.frameFwdIn, this.frameRightIn, this.frameBoost)
    }
  }

  private triggerLanding(impactV: number, x: number, y: number, z: number) {
    this.landSpringVel = -Math.min(10, impactV * 0.5)
    this.landSquash = Math.min(0.3, impactV * 0.011)
    this.sound.land()
    const count = Math.min(20, Math.round(impactV * 0.6))
    this.particles.burst(new THREE.Vector3(x, y + 0.08, z), count, 0xd6d3cd, 4.5, 0.55, 8)
    if (impactV > 24) this.camShake = Math.min(0.24, (impactV - 24) * 0.012)
  }

  private stepRun(h: number, fwdIn: number, rightIn: number, boost: boolean) {
    const camFwdX = Math.sin(this.camYaw)
    const camFwdZ = Math.cos(this.camYaw)
    const rightX = -Math.cos(this.camYaw)
    const rightZ = Math.sin(this.camYaw)
    const mx = camFwdX * fwdIn + rightX * rightIn
    const mz = camFwdZ * fwdIn + rightZ * rightIn
    const rawLen = Math.hypot(mx, mz)
    const moveLen = Math.min(1, rawLen)
    const nx = rawLen > 1e-4 ? mx / rawLen : 0
    const nz = rawLen > 1e-4 ? mz / rawLen : 0

    const maxSpeed = boost ? 23.5 : 13.5
    const tvx = nx * maxSpeed * moveLen
    const tvz = nz * maxSpeed * moveLen
    // 起步快、松手立停、空中保惯性：消除“冰面打滑”感
    const rate = moveLen > 0.05 ? (this.onGround ? 30 : 12) : (this.onGround ? 34 : 3.5)
    const k = 1 - Math.exp(-rate * h)
    this.velXZ.x += (tvx - this.velXZ.x) * k
    this.velXZ.y += (tvz - this.velXZ.y) * k

    // 朝向跟随“输入意图方向”而非速度向量：急停反向不原地打转，斜走横移更利落
    if (moveLen > 0.08) {
      const targetH = Math.atan2(nx, nz)
      this.heading = lerpAngle(this.heading, targetH, 1 - Math.exp(-(this.onGround ? 24 : 16) * h))
    }

    // 跳跃缓冲 + 土狼时间
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - h)
    this.coyoteTimer = this.onGround ? 0.12 : Math.max(0, this.coyoteTimer - h)

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.vy = boost ? 18.6 : 16.4
      this.onGround = false
      this.coyoteTimer = 0
      this.jumpBufferTimer = 0
      this.landSpringVel = 4.5 // 起跳轻微拉伸
      this.sound.jump()
      this.particles.burst(new THREE.Vector3(this.pos.x, this.pos.y + 0.15, this.pos.z), 10, 0xe7e2d6, 3.5, 0.45, 8)
    }

    const prevY = this.pos.y
    this.pos.x += this.velXZ.x * h
    this.pos.z += this.velXZ.y * h
    const col = this.collideCircle(this.pos, 0.58, 1.8, 0.68)
    if (col.hit) {
      // 将速度投影到墙面切线：贴墙斜跑顺滑滑行不掉速
      const vn = this.velXZ.x * col.nx + this.velXZ.y * col.nz
      if (vn < 0) {
        this.velXZ.x -= vn * col.nx
        this.velXZ.y -= vn * col.nz
      }
    }

    const groundY = this.groundHeightAt(this.pos.x, this.pos.z, prevY, 0.72, 0.58)
    if (this.onGround && prevY - groundY <= 0.85 && this.vy <= 0) {
      // 地面贴附（台阶上下平顺跟地）
      this.pos.y = groundY
      this.vy = 0
    } else {
      // 可变跳跃高度：按住 Space 重力小跳得高，轻点松手重力大跳得低
      const grav = this.jumpHeld && this.vy > 0 ? 30 : 58
      this.vy = Math.max(this.vy - grav * h, -62)
      this.pos.y += this.vy * h
      this.clampCeiling(this.pos, prevY, 1.8, 0.58)
      const support = this.groundHeightAt(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y), 0.08, 0.58)
      if (this.pos.y <= support && this.vy <= 0) {
        const impactV = -this.vy
        const wasAir = !this.onGround
        this.pos.y = support
        this.vy = 0
        this.onGround = true
        if (wasAir && impactV > 5.5) this.triggerLanding(impactV, this.pos.x, support, this.pos.z)
      } else {
        this.onGround = false
      }
    }
  }

  private stepFly(h: number, fwdIn: number, rightIn: number, boost: boolean) {
    // 视线方向三维前进：低头俯视浮岛按 W 直接向视线下方俯冲
    const cp = Math.cos(this.camPitch)
    const fwd3X = Math.sin(this.camYaw) * cp
    const fwd3Y = -Math.sin(this.camPitch)
    const fwd3Z = Math.cos(this.camYaw) * cp
    const rightX = -Math.cos(this.camYaw)
    const rightZ = Math.sin(this.camYaw)

    const speed = boost ? 46 : 24
    const ascend = (this.jumpHeld || this.touchJump || this.keys.has('Space') ? 1 : 0) - (this.keys.has('KeyC') || this.touchDown ? 1 : 0)
    const tvx = (fwd3X * fwdIn + rightX * rightIn) * speed
    const tvz = (fwd3Z * fwdIn + rightZ * rightIn) * speed
    const tvy = fwd3Y * fwdIn * speed + ascend * (boost ? 27 : 16)

    const k = 1 - Math.exp(-(boost ? 9.5 : 8) * h)
    this.velXZ.x += (tvx - this.velXZ.x) * k
    this.velXZ.y += (tvz - this.velXZ.y) * k
    this.vy += (tvy - this.vy) * k
    this.jumpBufferTimer = 0
    this.coyoteTimer = 0

    const prevY = this.pos.y
    this.pos.x += this.velXZ.x * h
    this.pos.z += this.velXZ.y * h
    const col = this.collideCircle(this.pos, 0.62, 1.7, 0.34)
    if (col.hit) {
      const vn = this.velXZ.x * col.nx + this.velXZ.y * col.nz
      if (vn < 0) {
        this.velXZ.x -= vn * col.nx
        this.velXZ.y -= vn * col.nz
      }
    }
    this.pos.y += this.vy * h
    this.clampCeiling(this.pos, prevY, 1.75, 0.6)

    const support = this.groundHeightAt(this.pos.x, this.pos.z, this.pos.y, 0.22, 0.55)
    if (this.pos.y < support + 0.2) {
      this.pos.y = support + 0.2
      this.vy = Math.max(0, this.vy)
    }
    this.pos.y = Math.min(this.pos.y, 195)
    this.onGround = false

    if (Math.hypot(this.velXZ.x, this.velXZ.y) > 1.2) {
      const targetH = Math.atan2(this.velXZ.x, this.velXZ.y)
      this.heading = lerpAngle(this.heading, targetH, 1 - Math.exp(-11 * h))
    }
  }

  private stepVehicle(h: number, throttle: number, steerIn: number, boost: boolean) {
    const isCar = this.mode === 'car'
    const maxFwd = isCar ? (boost ? 54 : 36) : boost ? 62 : 43
    const maxRev = isCar ? 15 : 17
    const accel = isCar ? 31 : 45

    // 油门 / 刹车 / 倒车 / 滑行阻力
    if (throttle > 0.05) {
      this.vehicleSpeed += accel * throttle * (boost ? 1.6 : 1) * h
      if (this.vehicleSpeed > maxFwd) this.vehicleSpeed += (maxFwd - this.vehicleSpeed) * (1 - Math.exp(-4.5 * h))
    } else if (throttle < -0.05) {
      if (this.vehicleSpeed > 1) this.vehicleSpeed += 64 * throttle * h
      else this.vehicleSpeed += accel * 0.82 * throttle * h
      if (this.vehicleSpeed < -maxRev) this.vehicleSpeed = -maxRev
    } else {
      this.vehicleSpeed *= Math.exp(-1.05 * h)
      const drag = 2.8 * h
      if (Math.abs(this.vehicleSpeed) <= drag) this.vehicleSpeed = 0
      else this.vehicleSpeed -= Math.sign(this.vehicleSpeed) * drag
    }

    // 转向：低速转向权更足（窄巷掉头不憋屈），极速不过敏（高速不发飘）
    this.vehicleSteer += (steerIn - this.vehicleSteer) * (1 - Math.exp(-13 * h))
    const turnLeft = -this.vehicleSteer
    const absSpeed = Math.abs(this.vehicleSpeed)
    const lowSpeedAuthority = 0.4 + 0.6 * Math.min(1, absSpeed / 11)
    const highSpeedStability = 1 / (1 + Math.max(0, absSpeed - 20) * 0.024)
    const turnRate = (isCar ? 2.05 : 2.8) * lowSpeedAuthority * highSpeedStability
    if (absSpeed > 0.25) {
      this.heading += turnLeft * turnRate * (this.vehicleSpeed >= 0 ? 1 : -1) * h
    } else if (Math.abs(steerIn) > 0.1) {
      // 原地轻揉方向（仅极低速微调朝向）
      this.heading += turnLeft * turnRate * 0.35 * h
    }

    const fx = Math.sin(this.heading)
    const fz = Math.cos(this.heading)
    this.pos.x += fx * this.vehicleSpeed * h
    this.pos.z += fz * this.vehicleSpeed * h
    const radius = isCar ? 1.3 : 0.7
    const col = this.collideCircle(this.pos, radius, 1.95, 0.9)
    if (col.hit) {
      // 撞墙切向滑行 + 按撞击分量损失动量（不再贴墙满油门空转）
      let vx = fx * this.vehicleSpeed
      let vz = fz * this.vehicleSpeed
      const into = vx * col.nx + vz * col.nz
      if (into < 0) {
        vx -= col.nx * into
        vz -= col.nz * into
        const impactLoss = -into
        // 切向速度投影到“墙面切线”方向（而非仍斜指墙内的车头方向，避免二次投影 cos²θ 连乘衰减）
        let tx = -col.nz
        let tz = col.nx
        if (tx * fx + tz * fz < 0) { tx = -tx; tz = -tz }
        const wallAngle = Math.atan2(tx, tz)
        const tangentSpeed = Math.max(0, vx * tx + vz * tz)
        this.vehicleSpeed = tangentSpeed * (impactLoss > 10 ? 0.7 : 1)
        // 蹭墙自动顺墙回正车头（街机滑墙手感：擦墙不会把车头顶死）
        if (impactLoss < 28 && tangentSpeed > 0.3) {
          this.heading = lerpAngle(this.heading, wallAngle, 1 - Math.exp(-12 * h))
        }
        if (impactLoss > 7 && this.impactCooldown <= 0) {
          this.impactCooldown = 0.24
          this.sound.impact(impactLoss / 30)
          this.camShake = Math.min(0.3, impactLoss * 0.006)
          this.particles.burst(
            new THREE.Vector3(this.pos.x + fx * radius, this.pos.y + 0.85, this.pos.z + fz * radius),
            Math.min(18, Math.round(impactLoss)),
            0xfbbf24,
            8,
            0.45,
            2,
          )
        }
      }
    }

    // 小弹跳（飞跃台阶更有弹性）
    this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - h)
    this.coyoteTimer = this.onGround ? 0.12 : Math.max(0, this.coyoteTimer - h)
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && absSpeed > 3) {
      this.vy = isCar ? 10.5 : 13
      this.onGround = false
      this.coyoteTimer = 0
      this.jumpBufferTimer = 0
      this.sound.jump()
    }

    const prevY = this.pos.y
    const groundY = this.groundHeightAt(this.pos.x, this.pos.z, prevY, 0.92, radius)
    if (this.onGround && prevY - groundY <= 1.05 && this.vy <= 0) {
      this.pos.y = groundY
      this.vy = 0
    } else {
      this.vy = Math.max(this.vy - 38 * h, -60)
      this.pos.y += this.vy * h
      this.clampCeiling(this.pos, prevY, 2.0, radius)
      const support = this.groundHeightAt(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y), 0.1, radius)
      if (this.pos.y <= support && this.vy <= 0) {
        const impactV = -this.vy
        const wasAir = !this.onGround
        this.pos.y = support
        this.vy = 0
        this.onGround = true
        if (wasAir && impactV > 6) this.triggerLanding(impactV, this.pos.x, support, this.pos.z)
      } else {
        this.onGround = false
      }
    }

    // 坡道俯仰贴合地形：爬坡抬头、下坡低头、落地自动回正
    const targetSlope = this.onGround
      ? -Math.atan2(
          this.groundHeightAt(this.pos.x + fx * 1.7, this.pos.z + fz * 1.7, this.pos.y, 1.0, 0.45) -
            this.groundHeightAt(this.pos.x - fx * 1.7, this.pos.z - fz * 1.7, this.pos.y, 1.0, 0.45),
          3.4,
        )
      : clamp(-this.vy * 0.02, -0.3, 0.22)
    this.slopePitch += (targetSlope - this.slopePitch) * (1 - Math.exp(-11 * h))

    const targetRoll = isMotoRollTarget(isCar, turnLeft, absSpeed)
    this.motoRoll += (targetRoll - this.motoRoll) * (1 - Math.exp(-11 * h))
  }

  private updateVisuals(dt: number) {
    const speedXZ = Math.hypot(this.velXZ.x, this.velXZ.y)
    const isCar = this.mode === 'car'
    const isMoto = this.mode === 'moto'
    const boost = this.frameBoost && this.inputEnabled

    if (isCar || isMoto) {
      const v = isCar ? this.car : this.moto
      v.group.position.copy(this.pos)
      v.group.rotation.y = this.heading
      v.group.rotation.x = this.slopePitch
      v.group.rotation.z = this.motoRoll
      v.group.updateMatrixWorld()

      const wheelRot = (this.vehicleSpeed * dt) / (v.wheelRadius ?? 0.44)
      for (const w of v.wheels) w.rotation.x += wheelRot
      if (v.steeringWheel) v.steeringWheel.rotation.z = -this.vehicleSteer * 0.9
      if (v.steerGroup && isMoto) v.steerGroup.rotation.y = -this.vehicleSteer * 0.38
      if (v.frontSteer) for (const sg of v.frontSteer) sg.rotation.y = -this.vehicleSteer * 0.32

      // 奶蛙随座椅精确贴合（含坡道俯仰与摩托压弯侧倾）
      const seatCfg = isCar
        ? (v.seat ?? { x: 0, y: 0.78, z: -0.2, scale: [1, 0.76, 1] as [number, number, number] })
        : { x: 0, y: 0.84, z: -0.22, scale: [1, 0.8, 1] as [number, number, number] }
      const seatWorld = v.group.localToWorld(new THREE.Vector3(seatCfg.x, seatCfg.y, seatCfg.z))
      this.frogRoot.position.copy(seatWorld)
      this.frogRoot.rotation.set(isMoto ? 0.3 + this.slopePitch : this.slopePitch, this.heading, isMoto ? this.motoRoll * 0.85 : this.motoRoll, 'YXZ')
      this.frogSeat.scale.set(seatCfg.scale[0], seatCfg.scale[1], seatCfg.scale[2])
      this.frogBob.position.y = 0
      this.frogBob.rotation.set(isMoto ? 0.3 : isCar ? 0.08 : 0.12, 0, 0)
      this.jetRing.visible = false

      // 尾气与氮气火焰粒子（按渲染帧发放，不被 120Hz 子步放大）
      const absV = Math.abs(this.vehicleSpeed)
      if (absV > 5) {
        const fx = Math.sin(this.heading)
        const fz = Math.cos(this.heading)
        const emitProb = Math.min(1, (boost ? 1.5 : 0.55) * dt * 60)
        if (Math.random() < emitProb) {
          const backX = this.pos.x - fx * (isCar ? 2.15 : 1.4)
          const backZ = this.pos.z - fz * (isCar ? 2.15 : 1.4)
          this.particles.spawn(
            backX + (Math.random() - 0.5) * 0.5,
            this.pos.y + 0.42,
            backZ + (Math.random() - 0.5) * 0.5,
            -fx * 5 + (Math.random() - 0.5) * 2,
            1 + Math.random() * 2,
            -fz * 5,
            boost ? 0x38bdf8 : 0x9ca3af,
            boost ? 0.45 : 0.6,
            -1,
          )
        }
      }
    } else {
      this.frogRoot.position.copy(this.pos)
      if (this.mode === 'fly') {
        this.frogRoot.position.y += 0.32 + Math.sin(this.elapsed * 3.6) * 0.1
        this.jetRing.visible = true
        this.jetRing.scale.setScalar(1 + Math.sin(this.elapsed * 14) * 0.12)
      } else {
        this.jetRing.visible = false
      }

      // 横向速度驱动的过弯侧倾（右倾方向 = -X 为右，对应正 rotation.z 抬头顶向 -X？用局部右向量验证后取负号）
      const rightX = -Math.cos(this.heading)
      const rightZ = Math.sin(this.heading)
      const lateralVel = this.velXZ.x * rightX + this.velXZ.y * rightZ
      const bankRoll = clamp(-lateralVel * 0.016, -0.22, 0.22)
      this.frogRoot.rotation.set(0, this.heading, this.mode === 'fly' ? bankRoll * 1.4 : 0, 'YXZ')

      if (this.mode === 'run' && this.onGround && speedXZ > 0.6) {
        const prevPhase = this.runPhase
        this.runPhase += dt * (9 + speedXZ * 0.55)
        this.frogBob.position.y = Math.abs(Math.sin(this.runPhase)) * 0.2
        this.frogBob.rotation.set(0.1 + Math.min(0.14, speedXZ * 0.005), Math.sin(this.runPhase) * 0.06, bankRoll * 0.6)
        // 跨步脚步声与轻尘
        if (Math.floor(prevPhase / Math.PI) !== Math.floor(this.runPhase / Math.PI) && speedXZ > 3.5) {
          this.sound.footstep()
          if (speedXZ > 10) {
            this.particles.spawn(this.pos.x, this.pos.y + 0.05, this.pos.z, 0, 0.8, 0, 0xd6d3cd, 0.35, 2)
          }
        }
      } else if (this.mode === 'run') {
        this.frogBob.position.y = 0
        this.frogBob.rotation.set(!this.onGround ? clamp(-this.vy * 0.012, -0.18, 0.14) : 0, Math.sin(this.elapsed * 0.8) * 0.06, 0)
      } else {
        this.frogBob.position.y = 0
        this.frogBob.rotation.set(clamp(speedXZ * 0.02 - this.vy * 0.006, 0.05, 0.6), 0, 0)
      }

      // 弹簧阻尼挤压拉伸：落地回弹干脆利落不硬跳
      const stiffness = 190
      const damping = 15
      this.landSpringVel += (-stiffness * this.landSquash - damping * this.landSpringVel) * dt
      this.landSquash = clamp(this.landSquash + this.landSpringVel * dt, -0.2, 0.34)
      const idleBreathe = this.mode === 'run' && speedXZ < 0.5 && this.onGround ? Math.sin(this.elapsed * 2.6) * 0.018 : 0
      const squashY = 1 - this.landSquash + idleBreathe
      this.frogSeat.scale.set(1 + this.landSquash * 0.45, squashY, 1 + this.landSquash * 0.45)

      // 飞行尾焰粒子
      if (this.mode === 'fly' && Math.random() < Math.min(1, dt * 55)) {
        this.particles.spawn(
          this.pos.x + (Math.random() - 0.5) * 0.9,
          this.frogRoot.position.y + 0.1,
          this.pos.z + (Math.random() - 0.5) * 0.9,
          (Math.random() - 0.5) * 2,
          -3 - Math.random() * 3,
          (Math.random() - 0.5) * 2,
          Math.random() > 0.4 ? 0x22d3ee : 0xa78bfa,
          0.6,
          -2,
        )
      }
    }

    // 相框信标上下浮动与自转
    for (const rec of this.artworks) {
      rec.beacon.position.y = rec.beaconBaseY + Math.sin(this.elapsed * 2.2 + rec.phase) * 0.25
      rec.beacon.rotation.y += dt * 1.6
      rec.beacon.rotation.x += dt * 0.5
    }
  }

  private updateCamera(dt: number, instant: boolean) {
    const isVehicle = this.mode === 'car' || this.mode === 'moto'
    const speed = isVehicle ? Math.abs(this.vehicleSpeed) : this.velXZ.length()
    const now = performance.now()

    // 自动跟随：拖拽中绝不抢镜头；车辆轻转后迅速归位到车尾，短延时告别“镜头发呆 2.4 秒”
    if (this.autoFollow && this.pointers.size === 0 && now - this.lastUserOrbit > (isVehicle ? 520 : 1100)) {
      const targetYaw = isVehicle
        ? (Math.abs(this.vehicleSpeed) > 2 ? (this.vehicleSpeed >= 0 ? this.heading : this.heading + Math.PI) : null)
        : this.mode === 'run'
          ? (this.velXZ.lengthSq() > 2.5 ? this.heading : null)
          : (this.velXZ.lengthSq() > 9 ? this.heading : null)
      if (targetYaw !== null) {
        const followRate = isVehicle ? 4.6 : this.mode === 'fly' ? 2.6 : 3.8
        this.camYaw = lerpAngle(this.camYaw, targetYaw, 1 - Math.exp(-followRate * dt))
      }
    }

    const pivotOffsetY = this.mode === 'fly' ? 1.5 : isVehicle ? 1.85 : 1.7
    if (instant) {
      this.pivotPos.set(this.pos.x, this.pos.y + pivotOffsetY, this.pos.z)
      this.curCamDist = this.camDist
    } else {
      // 仅平滑锚点，不平滑角度：转视角指哪打哪，彻底消除“橡皮筋甩镜头”
      const px = 1 - Math.exp(-(this.onGround ? 28 : 20) * dt)
      const py = 1 - Math.exp(-(this.onGround ? 14 : 11) * dt)
      this.pivotPos.x += (this.pos.x - this.pivotPos.x) * px
      this.pivotPos.z += (this.pos.z - this.pivotPos.z) * px
      this.pivotPos.y += (this.pos.y + pivotOffsetY - this.pivotPos.y) * py
    }

    const fullDist = this.camDist + Math.max(0, speed - 26) * 0.13
    const cp = Math.cos(this.camPitch)
    const dirX = -Math.sin(this.camYaw) * cp
    const dirY = Math.sin(this.camPitch)
    const dirZ = -Math.cos(this.camYaw) * cp

    // 墙体/立柱遮挡检测：沿视线把球心相机拉近，不再钻进红墙黑屏
    const clearT = this.cameraLineClearance(
      this.pivotPos.x, this.pivotPos.y, this.pivotPos.z,
      this.pivotPos.x + dirX * fullDist, this.pivotPos.y + dirY * fullDist, this.pivotPos.z + dirZ * fullDist,
      0.38,
    )
    const allowedDist = Math.max(1.7, fullDist * clearT - 0.22)
    if (instant) this.curCamDist = allowedDist
    else if (allowedDist < this.curCamDist) this.curCamDist += (allowedDist - this.curCamDist) * (1 - Math.exp(-30 * dt))
    else this.curCamDist += (allowedDist - this.curCamDist) * (1 - Math.exp(-5.5 * dt))

    const camPos = new THREE.Vector3(
      this.pivotPos.x + dirX * this.curCamDist,
      this.pivotPos.y + dirY * this.curCamDist,
      this.pivotPos.z + dirZ * this.curCamDist,
    )
    // 只取相机“下方”的地面高度，避免把下方地面当障碍而顶飞相机
    const camGround = this.groundHeightAt(camPos.x, camPos.z, camPos.y, 0.6, 0.45)
    if (camPos.y < camGround + 0.7) camPos.y = camGround + 0.7

    this.camera.position.copy(camPos)
    if (this.camShake > 0.003 && !instant) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShake
      this.camera.position.y += (Math.random() - 0.5) * this.camShake
      this.camera.position.z += (Math.random() - 0.5) * this.camShake
    }
    this.camShake *= Math.exp(-9 * dt)

    // 车速带来轻微前视点，过弯视野更开阔
    const lookAheadSec = isVehicle ? 0.11 : 0.04
    const lookX = this.pivotPos.x + (isVehicle ? Math.sin(this.heading) * this.vehicleSpeed * lookAheadSec : this.velXZ.x * lookAheadSec)
    const lookZ = this.pivotPos.z + (isVehicle ? Math.cos(this.heading) * this.vehicleSpeed * lookAheadSec : this.velXZ.y * lookAheadSec)
    this.camera.lookAt(lookX, this.pivotPos.y + (isVehicle ? 0.3 : 0.2), lookZ)

    const targetFov = 58 + clamp((speed - 22) * 0.32, 0, 14) + (this.frameBoost && speed > 8 && this.inputEnabled ? 4 : 0)
    if (Math.abs(this.camera.fov - targetFov) > 0.03) {
      this.camera.fov += (targetFov - this.camera.fov) * (instant ? 1 : 1 - Math.exp(-7 * dt))
      this.camera.updateProjectionMatrix()
    }
  }

  private updateEnvironment(dt: number) {
    this.sky.mesh.position.set(this.camera.position.x, 0, this.camera.position.z)
    for (const c of this.city.clouds) {
      c.position.x += (c.userData.speed as number) * dt
      if (c.position.x > 380) c.position.x = -380
    }
    if (this.lighting === 'night') {
      for (const l of this.city.skyLanterns) {
        l.position.y += dt * 1.4
        l.position.x += Math.sin(this.elapsed * 0.5 + (l.userData.phase as number)) * dt * 0.8
        if (l.position.y > 120) l.position.y = 10
      }
    }
  }

  private checkProximity() {
    let best: ArtworkRecord | null = null
    let bestDist = Infinity
    for (const rec of this.artworks) {
      const dx = rec.group.position.x - this.pos.x
      const dz = rec.group.position.z - this.pos.z
      const dy = rec.group.position.y - this.pos.y
      const limit = rec.kind === 'aplus' ? 14 : 9.5
      if (Math.abs(dy) > limit + 3) continue
      const d = Math.hypot(dx, dz)
      if (d < limit && d < bestDist) {
        bestDist = d
        best = rec
      }
    }
    this.nearby = best
    if (best && !best.discovered) this.markDiscovered(best, true)
  }

  private emitSnapshot() {
    const speed = this.mode === 'car' || this.mode === 'moto' ? Math.abs(this.vehicleSpeed) : this.mode === 'fly' ? this.velXZ.length() : this.velXZ.length()
    this.cb.onSnapshot({
      ready: true,
      modelLoaded: Boolean(this.modelInner),
      mode: this.mode,
      lighting: this.lighting,
      autoFollow: this.autoFollow,
      muted: this.sound.muted,
      speed: Math.round(speed * 3.6),
      altitude: Math.round(this.pos.y * 10) / 10,
      discovered: this.discoveredCount,
      totalArtworks: this.artworks.length,
      loadedTextures: this.loadedTextures,
      totalTextures: this.totalTextures,
      nearby: this.nearby
        ? { id: this.nearby.id, title: this.nearby.title, subtitle: this.nearby.subtitle, kind: this.nearby.kind }
        : null,
      x: Math.round(this.pos.x * 10) / 10,
      y: Math.round(this.pos.y * 10) / 10,
      z: Math.round(this.pos.z * 10) / 10,
      heading: this.heading,
      camYaw: this.camYaw,
    })
  }

  // ---------------- 小地图绘制 ----------------

  drawMinimap(ctx: CanvasRenderingContext2D, size: number) {
    ctx.clearRect(0, 0, size, size)
    ctx.fillStyle = 'rgba(10,16,30,0.86)'
    ctx.fillRect(0, 0, size, size)

    const halfRange = 228
    const scale = size / (halfRange * 2)
    const toX = (wx: number) => size / 2 + wx * scale
    const toY = (wz: number) => size / 2 + wz * scale

    // 护城河
    ctx.strokeStyle = 'rgba(56,189,248,0.45)'
    ctx.lineWidth = Math.max(2, 18 * scale)
    ctx.strokeRect(toX(-212), toY(-212), 424 * scale, 424 * scale)

    // 建筑轮廓
    for (const f of this.city.footprints) {
      if (f.kind === 'roof') ctx.fillStyle = 'rgba(232,184,64,0.82)'
      else if (f.kind === 'wall') ctx.fillStyle = 'rgba(185,52,48,0.55)'
      else if (f.kind === 'garden') ctx.fillStyle = 'rgba(74,163,90,0.5)'
      else if (f.kind === 'island') ctx.fillStyle = 'rgba(103,232,249,0.4)'
      else continue
      ctx.fillRect(toX(f.x - f.w / 2), toY(f.z - f.d / 2), Math.max(1, f.w * scale), Math.max(1, f.d * scale))
    }

    // 作品点位
    for (const rec of this.artworks) {
      const x = toX(rec.group.position.x)
      const y = toY(rec.group.position.z)
      if (rec.kind === 'aplus') {
        ctx.fillStyle = rec.discovered ? '#6ee7b7' : '#fbbf24'
        ctx.fillRect(x - 3.2, y - 3.2, 6.4, 6.4)
      } else {
        ctx.fillStyle = rec.discovered ? 'rgba(52,211,153,0.75)' : '#38bdf8'
        ctx.beginPath()
        ctx.arc(x, y, 1.9, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // 玩家箭头 + 相机朝向线
    const px = toX(this.pos.x)
    const py = toY(this.pos.z)
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px + Math.sin(this.camYaw) * 16, py + Math.cos(this.camYaw) * 16)
    ctx.stroke()

    ctx.save()
    ctx.translate(px, py)
    const dx = Math.sin(this.heading)
    const dz = Math.cos(this.heading)
    ctx.rotate(Math.atan2(dz, dx))
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(7, 0)
    ctx.lineTo(-5, -5)
    ctx.lineTo(-2.5, 0)
    ctx.lineTo(-5, 5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  private resize() {
    const parent = this.canvas.parentElement
    const w = parent ? parent.clientWidth : window.innerWidth
    const h = parent ? parent.clientHeight : window.innerHeight
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / Math.max(1, h)
    this.camera.updateProjectionMatrix()
  }

  dispose() {
    if (this.destroyed) return
    this.destroyed = true
    cancelAnimationFrame(this.rafId)
    this.resizeObserver.disconnect()
    document.removeEventListener('keydown', this.onKeyDown, true)
    document.removeEventListener('keyup', this.onKeyUp, true)
    window.removeEventListener('blur', this.onWindowBlur)
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
    this.canvas.removeEventListener('wheel', this.onWheel)
    this.canvas.removeEventListener('contextmenu', this.onContextMenu)

    this.sound.dispose()
    this.particles.dispose()
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (mesh.isMesh) {
        mesh.geometry?.dispose?.()
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
        for (const m of mats) {
          if (!m) continue
          const std = m as THREE.MeshStandardMaterial
          if (std.map) std.map.dispose()
          m.dispose()
        }
      }
    })
    this.carEnvMap?.dispose()
    this.renderer.dispose()
  }
}
