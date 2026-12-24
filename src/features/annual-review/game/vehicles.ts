import * as THREE from 'three'

export interface VehicleVisual {
  group: THREE.Group
  wheels: THREE.Object3D[]
  /** 前轮独立转向枢轴（汽车用）：绕各轮中心的 Y 轴转向，不干扰 wheels 绕 X 自转 */
  frontSteer?: THREE.Object3D[]
  steerGroup?: THREE.Group
  handlebarGroup?: THREE.Group
  steeringWheel?: THREE.Object3D
  headlightMat: THREE.MeshBasicMaterial
  bodyMaterials: THREE.Material[]
  /** 轮胎半径（米），用于精确车轮角速度 */
  wheelRadius?: number
  /** 奶蛙在车上局部坐标的位置与非等比坐姿缩放（x 为车左/驾驶员侧） */
  seat?: { x: number; y: number; z: number; scale: [number, number, number] }
}

function box(w: number, h: number, d: number, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
  m.position.set(x, y, z)
  m.castShadow = false
  m.receiveShadow = false
  return m
}

function makeVoxelWheel(radius: number, width: number): THREE.Group {
  const pivot = new THREE.Group()
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x1c1f26 })
  const hubMat = new THREE.MeshLambertMaterial({ color: 0xd9a838 })
  const hubInner = new THREE.MeshLambertMaterial({ color: 0x30343d })
  const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, width, 8), tireMat)
  tire.rotation.z = Math.PI / 2
  pivot.add(tire)
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 8), hubMat)
  hub.rotation.z = Math.PI / 2
  pivot.add(hub)
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.25, radius * 0.25, width + 0.05, 8), hubInner)
  cap.rotation.z = Math.PI / 2
  pivot.add(cap)
  // 轮毂辐条，便于看出转动
  const spoke = box(width + 0.06, radius * 0.92, radius * 0.16, hubInner)
  pivot.add(spoke)
  return pivot
}

/** 故宫红金配色敞篷越野吉普（车头朝 +Z，车底在 y=0） */
export function buildVoxelJeep(): VehicleVisual {
  const group = new THREE.Group()
  const bodyRed = new THREE.MeshLambertMaterial({ color: 0xb42320 })
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x232730 })
  const goldMat = new THREE.MeshLambertMaterial({ color: 0xe5b642, emissive: 0x2b1d00 })
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x5a341e })
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x9be4ff, transparent: true, opacity: 0.38 })
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff4c2 })
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a2a })
  const bodyMaterials = [bodyRed, darkMat, goldMat, seatMat]

  // 底盘与车身（离地间隙 0.42）
  group.add(box(1.9, 0.22, 3.7, darkMat, 0, 0.38, 0))
  group.add(box(2.05, 0.62, 3.55, bodyRed, 0, 0.78, 0))
  // 引擎盖与金色装饰条
  group.add(box(1.88, 0.16, 1.25, bodyRed, 0, 1.15, 1.12))
  group.add(box(0.28, 0.03, 1.26, goldMat, 0, 1.24, 1.12))
  // 前脸进气格栅
  group.add(box(1.45, 0.36, 0.06, darkMat, 0, 0.86, 1.79))
  for (let x = -0.56; x <= 0.56; x += 0.22) group.add(box(0.06, 0.32, 0.08, goldMat, x, 0.86, 1.8))
  // 保险杠
  group.add(box(2.2, 0.2, 0.24, darkMat, 0, 0.46, 1.88))
  group.add(box(2.2, 0.2, 0.22, darkMat, 0, 0.46, -1.86))

  // 车门腰线金条
  group.add(box(2.09, 0.07, 2.1, goldMat, 0, 0.98, -0.35))

  // 开放式座舱内饰与座椅
  group.add(box(1.7, 0.1, 1.75, darkMat, 0, 0.88, -0.4))
  group.add(box(0.8, 0.22, 0.72, seatMat, 0, 0.98, -0.15))
  group.add(box(0.8, 0.62, 0.18, seatMat, 0, 1.26, -0.52))
  // 后排双人座
  group.add(box(1.6, 0.2, 0.56, seatMat, 0, 0.98, -1.18))
  group.add(box(1.6, 0.56, 0.16, seatMat, 0, 1.24, -1.48))

  // 挡风玻璃框（A 柱 + 横梁 + 玻璃）
  group.add(box(0.1, 0.78, 0.1, darkMat, -0.94, 1.52, 0.55))
  group.add(box(0.1, 0.78, 0.1, darkMat, 0.94, 1.52, 0.55))
  group.add(box(1.98, 0.1, 0.12, darkMat, 0, 1.92, 0.55))
  group.add(box(1.8, 0.66, 0.04, glassMat, 0, 1.53, 0.55))
  // 防滚架后架
  group.add(box(0.1, 0.85, 0.1, darkMat, -0.94, 1.5, -1.5))
  group.add(box(0.1, 0.85, 0.1, darkMat, 0.94, 1.5, -1.5))
  group.add(box(1.98, 0.1, 0.12, darkMat, 0, 1.92, -1.5))

  // 方向盘（转向时绕 Z 旋转）
  const steeringWheel = new THREE.Group()
  steeringWheel.position.set(0, 1.34, 0.36)
  steeringWheel.rotation.x = -0.55
  const swRing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.035, 6, 12), darkMat)
  steeringWheel.add(swRing)
  steeringWheel.add(box(0.44, 0.05, 0.05, darkMat))
  group.add(steeringWheel)
  group.add(box(0.08, 0.36, 0.08, darkMat, 0, 1.14, 0.44))

  // 车灯
  group.add(box(0.28, 0.26, 0.08, headlightMat, -0.76, 0.96, 1.79))
  group.add(box(0.28, 0.26, 0.08, headlightMat, 0.76, 0.96, 1.79))
  group.add(box(0.26, 0.2, 0.06, tailMat, -0.78, 0.86, -1.79))
  group.add(box(0.26, 0.2, 0.06, tailMat, 0.78, 0.86, -1.79))

  // 排气管
  group.add(box(0.14, 0.14, 0.4, darkMat, 0.88, 0.36, -1.98))

  const wheels: THREE.Object3D[] = []
  for (const [x, z] of [[-1.04, 1.18], [1.04, 1.18], [-1.04, -1.2], [1.04, -1.2]]) {
    const w = makeVoxelWheel(0.46, 0.36)
    w.position.set(x, 0.46, z)
    group.add(w)
    wheels.push(w)
    // 轮眉
    group.add(box(0.42, 0.12, 1.12, darkMat, x * 0.98, 0.98, z))
  }

  return { group, wheels, steeringWheel, headlightMat, bodyMaterials }
}

/** 方块风复古巡航摩托（车头朝 +Z，车底在 y=0） */
export function buildVoxelMotorcycle(): VehicleVisual {
  const group = new THREE.Group()
  const blackMat = new THREE.MeshLambertMaterial({ color: 0x1e2128 })
  const redMat = new THREE.MeshLambertMaterial({ color: 0xc02822 })
  const chromeMat = new THREE.MeshLambertMaterial({ color: 0xc8d0da })
  const goldMat = new THREE.MeshLambertMaterial({ color: 0xe8bc4a })
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x2c1d16 })
  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff6d6 })
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2626 })
  const bodyMaterials = [blackMat, redMat, chromeMat]

  // 发动机与车架
  group.add(box(0.48, 0.42, 0.62, chromeMat, 0, 0.58, 0.02))
  group.add(box(0.54, 0.1, 0.7, blackMat, 0, 0.36, 0))
  // 油箱（红金拉花）
  group.add(box(0.56, 0.34, 0.72, redMat, 0, 0.98, 0.3))
  group.add(box(0.58, 0.07, 0.6, goldMat, 0, 1.12, 0.3))
  // 座垫与后尾座
  group.add(box(0.46, 0.12, 0.72, seatMat, 0, 0.86, -0.34))
  group.add(box(0.42, 0.18, 0.56, redMat, 0, 0.92, -0.92))
  // 排气筒（两侧镀铬）
  group.add(box(0.12, 0.12, 1.25, chromeMat, -0.32, 0.42, -0.62))
  group.add(box(0.12, 0.12, 1.25, chromeMat, 0.32, 0.42, -0.62))

  // 后挡泥板与尾灯
  group.add(box(0.38, 0.08, 0.66, blackMat, 0, 0.88, -1.06))
  group.add(box(0.22, 0.14, 0.08, tailMat, 0, 0.94, -1.38))

  // 后轮
  const rearWheel = makeVoxelWheel(0.42, 0.28)
  rearWheel.position.set(0, 0.42, -1.05)
  group.add(rearWheel)

  // 前轮 + 前叉 + 车把转向总成（steerGroup 绕 Y 转动）
  const steerGroup = new THREE.Group()
  steerGroup.position.set(0, 0.42, 0.82)
  group.add(steerGroup)
  const frontWheel = makeVoxelWheel(0.42, 0.24)
  frontWheel.position.set(0, 0, 0.22)
  steerGroup.add(frontWheel)

  // 前叉斜杆
  const forkL = box(0.06, 1.05, 0.08, chromeMat, -0.16, 0.5, 0.08)
  forkL.rotation.x = 0.36
  steerGroup.add(forkL)
  const forkR = box(0.06, 1.05, 0.08, chromeMat, 0.16, 0.5, 0.08)
  forkR.rotation.x = 0.36
  steerGroup.add(forkR)
  // 前挡泥板
  const fender = box(0.32, 0.08, 0.72, redMat, 0, 0.42, 0.22)
  fender.rotation.x = -0.15
  steerGroup.add(fender)
  // 车头灯壳
  steerGroup.add(box(0.34, 0.32, 0.3, blackMat, 0, 1.02, 0.22))
  steerGroup.add(box(0.28, 0.26, 0.06, headlightMat, 0, 1.02, 0.38))
  // 车把与后视镜
  steerGroup.add(box(0.96, 0.06, 0.06, chromeMat, 0, 1.26, -0.02))
  steerGroup.add(box(0.06, 0.16, 0.06, chromeMat, -0.4, 1.36, -0.02))
  steerGroup.add(box(0.06, 0.16, 0.06, chromeMat, 0.4, 1.36, -0.02))

  return {
    group,
    wheels: [frontWheel, rearWheel],
    steerGroup,
    handlebarGroup: steerGroup,
    headlightMat,
    bodyMaterials,
  }
}

/**
 * 兰博基尼 Gallardo LP570-4（由 car_source.fbx 预烘焙的 GLB，车头朝 +Z、车底 y=0、单位米）。
 * 节点约定（scripts/build-lambo-glb.mjs 生成）：
 * - wheel_fl/fr/rl/rr：各自轮心处的自转节点（绕局部 X 轴滚动）
 * - steer_fl/fr：前轮转向枢轴（位于轮心，绕 Y 轴转向，子节点为对应 wheel_*）
 * - steering_wheel：座舱方向盘（局部 Z 轴旋转）
 */
export function buildLamborghiniFromGltf(root: THREE.Object3D, envMap?: THREE.Texture | null): VehicleVisual {
  const group = new THREE.Group()
  group.name = 'LamborghiniGallardo'
  group.add(root)

  const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfff8e6 })
  const bodyMaterials: THREE.Material[] = [headlightMat]

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.frustumCulled = true
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    const mapped = mats.map((m) => {
      if (m && m.name === 'Headlight_LED') return headlightMat
      const std = m as THREE.MeshStandardMaterial
      if (std && 'metalness' in std) {
        if (envMap) {
          std.envMap = envMap
          std.needsUpdate = true
        }
        if (std.name === 'Paint_GrigioTelesto') {
          std.metalness = 0.78
          std.roughness = 0.26
          std.envMapIntensity = 1.15
        } else if (std.name === 'Chrome_Titanium' || std.name === 'Rim_Gunmetal') {
          std.envMapIntensity = 1.25
        } else if (std.name === 'Tire_Rubber') {
          std.envMapIntensity = 0.3
        } else if (std.name === 'Taillight_Red') {
          std.emissiveIntensity = 1.6
          std.envMapIntensity = 0.6
        } else if (std.name === 'Glass_Tinted' || std.name === 'Lens_Clear') {
          std.transparent = true
          std.depthWrite = false
          std.opacity = std.name === 'Glass_Tinted' ? 0.2 : 0.18
          std.envMapIntensity = 1.0
        } else {
          std.envMapIntensity = 0.7
        }
      }
      return m
    })
    mesh.material = Array.isArray(mesh.material) ? mapped : mapped[0]
    for (const mm of mapped) if (!bodyMaterials.includes(mm)) bodyMaterials.push(mm)
  })

  const findAll = (names: string[]) =>
    names.map((n) => root.getObjectByName(n)).filter((o): o is THREE.Object3D => Boolean(o))

  const wheels = findAll(['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'])
  const frontSteer = findAll(['steer_fl', 'steer_fr'])
  const steeringWheel = root.getObjectByName('steering_wheel')

  return {
    group,
    wheels,
    frontSteer: frontSteer.length ? frontSteer : undefined,
    steeringWheel,
    headlightMat,
    bodyMaterials,
    wheelRadius: 0.334,
    // 奶蛙局部身高 1.72m：y 缩放 0.40 后高约 0.69m，坐垫 0.35m -> 头顶约 1.04m，低于车顶内衬 1.08m
    seat: { x: 0.34, y: 0.35, z: -0.2, scale: [0.46, 0.4, 0.46] },
  }
}
