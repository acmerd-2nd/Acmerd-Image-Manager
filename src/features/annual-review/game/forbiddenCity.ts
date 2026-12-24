import * as THREE from 'three'
import { createCityMaterials, type CityMaterials } from './voxelMaterials'

export interface AABB {
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

export interface MapFootprint {
  x: number
  z: number
  w: number
  d: number
  kind: 'wall' | 'roof' | 'water' | 'garden' | 'island'
}

export interface ArtworkSpot {
  x: number
  z: number
  rotY: number
  fixedY?: number
}

export interface Landmark {
  id: string
  label: string
  x: number
  z: number
  yaw: number
}

export interface CityBuildResult {
  group: THREE.Group
  colliders: AABB[]
  footprints: MapFootprint[]
  groundSpots: ArtworkSpot[]
  skySpots: ArtworkSpot[]
  landmarks: Landmark[]
  aplusSpots: ArtworkSpot[]
  materials: CityMaterials
  lanternLights: THREE.PointLight[]
  skyLanterns: THREE.Object3D[]
  clouds: THREE.Object3D[]
}

type MatKey = keyof CityMaterials

class VoxelBuilder {
  private buckets = new Map<MatKey, THREE.Matrix4[]>()
  readonly colliders: AABB[] = []
  readonly footprints: MapFootprint[] = []
  private tmpM = new THREE.Matrix4()
  private tmpQ = new THREE.Quaternion()
  private tmpP = new THREE.Vector3()
  private tmpS = new THREE.Vector3()
  private yAxis = new THREE.Vector3(0, 1, 0)

  constructor(private materials: CityMaterials) {}

  box(mat: MatKey, cx: number, bottomY: number, cz: number, sx: number, sy: number, sz: number, solid = false, mapKind?: MapFootprint['kind']) {
    if (!this.buckets.has(mat)) this.buckets.set(mat, [])
    this.tmpP.set(cx, bottomY + sy / 2, cz)
    this.tmpQ.setFromAxisAngle(this.yAxis, 0)
    this.tmpS.set(sx, sy, sz)
    this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS)
    this.buckets.get(mat)!.push(this.tmpM.clone())

    if (solid) {
      this.colliders.push({
        minX: cx - sx / 2,
        maxX: cx + sx / 2,
        minY: bottomY,
        maxY: bottomY + sy,
        minZ: cz - sz / 2,
        maxZ: cz + sz / 2,
      })
    }
    if (mapKind && sx >= 4 && sz >= 4) {
      this.footprints.push({ x: cx, z: cz, w: sx, d: sz, kind: mapKind })
    }
  }

  /** 任意朝向装饰块（不加碰撞，用于曲线河道等） */
  tiltedBox(mat: MatKey, cx: number, bottomY: number, cz: number, sx: number, sy: number, sz: number, rotY: number) {
    if (!this.buckets.has(mat)) this.buckets.set(mat, [])
    this.tmpP.set(cx, bottomY + sy / 2, cz)
    this.tmpQ.setFromAxisAngle(this.yAxis, rotY)
    this.tmpS.set(sx, sy, sz)
    this.tmpM.compose(this.tmpP, this.tmpQ, this.tmpS)
    this.buckets.get(mat)!.push(this.tmpM.clone())
  }

  buildInto(group: THREE.Group) {
    const geo = new THREE.BoxGeometry(1, 1, 1)
    for (const [key, mats] of this.buckets) {
      if (mats.length === 0) continue
      const mesh = new THREE.InstancedMesh(geo, this.materials[key], mats.length)
      for (let i = 0; i < mats.length; i++) mesh.setMatrixAt(i, mats[i])
      mesh.instanceMatrix.needsUpdate = true
      mesh.computeBoundingSphere()
      mesh.frustumCulled = true
      group.add(mesh)
    }
  }
}

function addHipRoof(b: VoxelBuilder, mat: 'goldRoof' | 'greenRoof', cx: number, baseY: number, cz: number, w: number, d: number, height: number) {
  const ow = w + 4.4
  const od = d + 4.4
  b.box(mat, cx, baseY, cz, ow, 0.55, od)

  const layers = Math.max(4, Math.round(height / 0.75))
  const layerH = height / layers
  const minSpan = Math.max(1.8, Math.min(2.6, Math.min(ow, od) * 0.16))
  for (let i = 1; i <= layers; i++) {
    const t = i / layers
    const lw = Math.max(minSpan, ow - (ow - minSpan) * t)
    const ld = Math.max(minSpan, od - (od - minSpan) * t)
    b.box(mat, cx, baseY + i * layerH, cz, lw, layerH + 0.04, ld)
  }

  // 正脊沿长轴方向
  const alongX = ow >= od
  const ridgeLen = Math.max(2.6, Math.abs(ow - od) + minSpan + 1)
  const topY = baseY + height + layerH
  if (alongX) {
    b.box('goldTrim', cx, topY - 0.1, cz, ridgeLen, 0.72, 1.05)
    b.box('goldTrim', cx - ridgeLen / 2 + 0.25, topY + 0.3, cz, 0.7, 1.2, 1.1)
    b.box('goldTrim', cx + ridgeLen / 2 - 0.25, topY + 0.3, cz, 0.7, 1.2, 1.1)
  } else {
    b.box('goldTrim', cx, topY - 0.1, cz, 1.05, 0.72, ridgeLen)
    b.box('goldTrim', cx, topY + 0.3, cz - ridgeLen / 2 + 0.25, 1.1, 1.2, 0.7)
    b.box('goldTrim', cx, topY + 0.3, cz + ridgeLen / 2 - 0.25, 1.1, 1.2, 0.7)
  }

  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    for (let k = 0; k < 3; k++) {
      b.box(mat, cx + sx * (ow / 2 - 0.6 - k * 0.35), baseY + 0.2 + k * 0.38, cz + sz * (od / 2 - 0.6 - k * 0.35), 1.6 - k * 0.25, 0.42, 1.6 - k * 0.25)
    }
  }
  return topY + 1.4
}

function addTerrace(b: VoxelBuilder, cx: number, cz: number, w: number, d: number, tiers: number, tierH: number, baseY = 0, stairW = 16) {
  let y = baseY
  for (let t = 0; t < tiers; t++) {
    const tw = w - t * 5
    const td = d - t * 5
    b.box('marble', cx, y, cz, tw, tierH - 0.3, td, true, 'wall')
    b.box('stoneGrey', cx, y + tierH - 0.3, cz, tw + 0.5, 0.3, td + 0.5)

    const halfW = tw / 2 - 0.6
    const halfD = td / 2 - 0.6
    const postY = y + tierH
    for (let x = -halfW; x <= halfW + 0.01; x += 3) {
      if (Math.abs(x) < stairW / 2 + 0.5) continue
      b.box('marble', cx + x, postY, cz + halfD, 0.5, 1.0, 0.5)
      b.box('marble', cx + x, postY, cz - halfD, 0.5, 1.0, 0.5)
    }
    for (let z = -halfD; z <= halfD + 0.01; z += 3) {
      b.box('marble', cx - halfW, postY, cz + z, 0.5, 1.0, 0.5)
      b.box('marble', cx + halfW, postY, cz + z, 0.5, 1.0, 0.5)
    }
    y += tierH
  }

  const steps = Math.ceil((y - baseY) / 0.34)
  const run = 0.9
  const dh = (y - baseY) / steps
  const sh = dh + 0.03
  const startZ = cz + d / 2
  for (let s = 0; s < steps; s++) {
    const sy = baseY + s * dh
    // 实心台阶：从台基墙根一直砌到当前踏步前沿，零空心缝隙
    const frontZ = startZ + (steps - s) * run
    const depth = frontZ - startZ
    b.box('marble', cx, sy, startZ + depth / 2, stairW, sh, depth + 0.04, true)
    b.box('stoneCarve', cx, sy + sh, frontZ - 0.48, 3.0, 0.05, 0.8)
  }
  const northStartZ = cz - d / 2
  for (let s = 0; s < steps; s++) {
    const sy = baseY + s * dh
    const frontZ = northStartZ - (steps - s) * run
    const depth = northStartZ - frontZ
    b.box('marble', cx, sy, northStartZ - depth / 2, stairW * 0.65, sh, depth + 0.04, true)
  }
  return y
}

interface HallOptions {
  cx: number
  cz: number
  baseY: number
  bays: number
  bayW: number
  depth: number
  wallH?: number
  doubleEave?: boolean
  roof?: 'goldRoof' | 'greenRoof'
  openCenter?: boolean
  floorPad?: boolean
}

function addHall(b: VoxelBuilder, o: HallOptions) {
  const w = o.bays * o.bayW
  const d = o.depth
  const wallH = o.wallH ?? 6.4
  const roof = o.roof ?? 'goldRoof'
  const openW = o.openCenter === false ? 0 : o.bayW * 1.5

  if (o.floorPad !== false) b.box('marble', o.cx, o.baseY, o.cz, w + 2.2, 0.8, d + 2.2, true)
  const floorY = o.floorPad === false ? o.baseY : o.baseY + 0.8
  const topWallY = floorY + wallH

  const nx = o.bays + 1
  const nz = Math.max(2, Math.round(d / o.bayW))
  for (let i = 0; i < nx; i++) {
    const px = o.cx - w / 2 + i * o.bayW
    for (const pz of [o.cz - d / 2, o.cz + d / 2]) {
      b.box('marble', px, floorY, pz, 1.2, 0.32, 1.2)
      b.box('redPillar', px, floorY + 0.32, pz, 0.85, wallH - 0.32, 0.85, true)
    }
  }
  for (let j = 1; j < nz; j++) {
    const pz = o.cz - d / 2 + (j * d) / nz
    for (const px of [o.cx - w / 2, o.cx + w / 2]) {
      b.box('redPillar', px, floorY, pz, 0.85, wallH, 0.85, true)
    }
  }

  b.box('goldTrim', o.cx, topWallY - 0.9, o.cz + d / 2, w + 1, 0.45, 1.05)
  b.box('goldTrim', o.cx, topWallY - 0.9, o.cz - d / 2, w + 1, 0.45, 1.05)
  b.box('plaque', o.cx, topWallY - 2.1, o.cz + d / 2 + 0.55, 4.6, 1.3, 0.18)

  const innerW = w - 1.4
  const leftSegW = (innerW - openW) / 2
  if (openW > 0) {
    b.box('lattice', o.cx - openW / 2 - leftSegW / 2, floorY, o.cz + d / 2 - 0.2, leftSegW, wallH - 0.9, 0.4, true)
    b.box('lattice', o.cx + openW / 2 + leftSegW / 2, floorY, o.cz + d / 2 - 0.2, leftSegW, wallH - 0.9, 0.4, true)
    b.box('lattice', o.cx, floorY + 4.5, o.cz + d / 2 - 0.2, openW, wallH - 5.4, 0.4, true)
  } else {
    b.box('lattice', o.cx, floorY, o.cz + d / 2 - 0.2, innerW, wallH - 0.9, 0.4, true)
  }
  b.box('lattice', o.cx, floorY, o.cz - d / 2 + 0.2, innerW, wallH - 0.9, 0.4, true)
  b.box('lattice', o.cx - w / 2 + 0.2, floorY, o.cz, 0.4, wallH - 0.9, d - 1.4, true)
  b.box('lattice', o.cx + w / 2 - 0.2, floorY, o.cz, 0.4, wallH - 0.9, d - 1.4, true)

  if (openW > 0) {
    b.box('woodDark', o.cx, floorY, o.cz - d * 0.22, 5.2, 0.75, 3.4, true)
    b.box('goldTrim', o.cx, floorY + 0.75, o.cz - d * 0.22 - 1.4, 3.8, 3.1, 0.35)
    b.box('goldTrim', o.cx, floorY + 0.75, o.cz - d * 0.22, 2.1, 1.35, 1.2)
  }

  if (o.doubleEave) {
    const lowerH = 2.6
    b.box(roof, o.cx, topWallY - 0.4, o.cz, w + 5.2, 0.55, d + 5.2)
    addHipRoof(b, roof, o.cx, topWallY, o.cz, w + 1.6, d + 1.6, lowerH)
    const bandY = topWallY + lowerH + 0.5
    b.box('lattice', o.cx, bandY - 0.6, o.cz, w - 1, 2.2, d - 1)
    b.box('goldTrim', o.cx, bandY + 1.3, o.cz, w + 0.5, 0.32, d + 0.5)
    addHipRoof(b, roof, o.cx, bandY + 1.65, o.cz, w - 1, d - 1, 6.2)
    b.footprints.push({ x: o.cx, z: o.cz, w: w + 5.2, d: d + 5.2, kind: 'roof' })
  } else {
    addHipRoof(b, roof, o.cx, topWallY - 0.3, o.cz, w, d, Math.min(6.2, Math.max(w, d) * 0.22))
    b.footprints.push({ x: o.cx, z: o.cz, w: w + 4.4, d: d + 4.4, kind: 'roof' })
  }
}

function addWallWithGateX(b: VoxelBuilder, cx: number, cz: number, length: number, height: number, thick: number, gateW: number, gateH: number) {
  const sideW = (length - gateW) / 2
  if (sideW > 0.2) {
    b.box('redWall', cx - gateW / 2 - sideW / 2, 0, cz, sideW, height, thick, true, 'wall')
    b.box('redWall', cx + gateW / 2 + sideW / 2, 0, cz, sideW, height, thick, true, 'wall')
    b.box('goldRoof', cx - gateW / 2 - sideW / 2, height, cz, sideW + 0.5, 0.6, thick + 1.1)
    b.box('goldRoof', cx + gateW / 2 + sideW / 2, height, cz, sideW + 0.6, 0.6, thick + 1.1)
  }
  if (gateH < height) {
    b.box('redWall', cx, gateH, cz, gateW, height - gateH, thick, true, 'wall')
    b.box('goldRoof', cx, height, cz, gateW + 0.6, 0.6, thick + 1.1)
  }
}

function addWallWithGateZ(b: VoxelBuilder, cx: number, cz: number, length: number, height: number, thick: number, gateW: number, gateH: number) {
  const sideW = (length - gateW) / 2
  if (sideW > 0.2) {
    b.box('redWall', cx, 0, cz - gateW / 2 - sideW / 2, thick, height, sideW, true, 'wall')
    b.box('redWall', cx, 0, cz + gateW / 2 + sideW / 2, thick, height, sideW, true, 'wall')
    b.box('goldRoof', cx, height, cz - gateW / 2 - sideW / 2, thick + 1.1, 0.6, sideW + 0.5)
    b.box('goldRoof', cx, height, cz + gateW / 2 + sideW / 2, thick + 1.1, 0.6, sideW + 0.5)
  }
  if (gateH < height) {
    b.box('redWall', cx, gateH, cz, thick, height - gateH, gateW, true, 'wall')
    b.box('goldRoof', cx, height, cz, thick + 1.1, 0.6, gateW + 0.6)
  }
}

function addTree(b: VoxelBuilder, x: number, z: number, kind: 'pine' | 'pink' | 'cypress') {
  const trunkH = kind === 'cypress' ? 2.2 : 3.2
  b.box('woodDark', x, 0, z, 0.75, trunkH, 0.75, true)
  const leafMat = kind === 'pink' ? 'foliagePink' : 'foliageDark'
  if (kind === 'cypress') {
    b.box(leafMat, x, trunkH - 0.4, z, 2.6, 3.2, 2.6)
    b.box(leafMat, x, trunkH + 2.6, z, 1.7, 2.2, 1.7)
    b.box(leafMat, x, trunkH + 4.6, z, 0.9, 1.4, 0.9)
  } else {
    const clusters: Array<[number, number, number, number, number, number]> = [
      [0, 0, 0, 4.6, 2.2, 4.6],
      [-1.7, 0, 1.0, 3.0, 2.0, 3.0],
      [1.6, 0, 0.9, 3.2, 2.1, 3.2],
      [0.2, 0, -1.7, 3.2, 1.9, 3.0],
      [0.5, 0, 1.8, 2.8, 1.8, 2.8],
    ]
    for (const [dx, , dz, w, h, d] of clusters) {
      b.box(leafMat, x + dx, trunkH - 0.5, z + dz, w, h, d)
    }
  }
}

function addLanternPole(b: VoxelBuilder, x: number, z: number) {
  b.box('redPillar', x, 0, z, 0.32, 7.5, 0.32, true)
  b.box('goldTrim', x, 7.5, z, 0.5, 0.35, 0.5)
  b.box('woodDark', x + 0.85, 6.8, z, 1.8, 0.16, 0.16)
  b.box('lanternFrame', x + 1.5, 6.4, z, 0.28, 0.42, 0.28)
  b.box('lantern', x + 1.5, 5.35, z, 0.92, 1.05, 0.92)
  b.box('lanternFrame', x + 1.5, 5.05, z, 0.3, 0.3, 0.3)
}

function addLion(b: VoxelBuilder, x: number, z: number) {
  b.box('marble', x, 0, z, 2.4, 1.3, 2.8, true)
  b.box('stoneGrey', x, 1.3, z, 1.3, 1.2, 2.0)
  b.box('stoneGrey', x, 2.3, z + 0.55, 1.25, 1.2, 1.2)
  b.box('stoneGrey', x - 0.55, 1.3, z + 0.75, 0.36, 0.7, 0.5)
  b.box('stoneGrey', x + 0.55, 1.3, z + 0.75, 0.36, 0.7, 0.5)
}

function addPavilion(b: VoxelBuilder, x: number, z: number, baseY: number, size: number, green = false) {
  b.box('marble', x, baseY, z, size + 1.6, 0.7, size + 1.6, true)
  const fy = baseY + 0.7
  const off = size / 2 - 1
  for (const [dx, dz] of [[-off, -off], [off, -off], [-off, off], [off, off]]) {
    b.box('redPillar', x + dx, fy, z + dz, 0.7, 5.2, 0.7, true)
  }
  addHipRoof(b, green ? 'greenRoof' : 'goldRoof', x, fy + 5.2, z, size, size, size * 0.45)
  b.footprints.push({ x, z, w: size + 4, d: size + 4, kind: 'roof' })
}

export function buildForbiddenCity(): CityBuildResult {
  const materials = createCityMaterials()
  const b = new VoxelBuilder(materials)
  const group = new THREE.Group()

  // ---------------- 大地基 + 筒子河护城河 ----------------
  b.box('groundBrick', 0, -2, 0, 1400, 2, 1400)
  const moatInner = 202
  const moatOuter = 222
  const moatSpan = moatOuter - moatInner
  const moatMid = (moatInner + moatOuter) / 2
  b.box('water', 0, 0.04, -moatMid, moatOuter * 2, 0.12, moatSpan, false, 'water')
  b.box('water', 0, 0.04, moatMid, moatOuter * 2, 0.12, moatSpan, false, 'water')
  b.box('water', -moatMid, 0.04, 0, moatSpan, 0.12, moatInner * 2, false, 'water')
  b.box('water', moatMid, 0.04, 0, moatSpan, 0.12, moatInner * 2, false, 'water')
  for (const r of [moatInner - 0.6, moatOuter + 0.6]) {
    b.box('stoneGrey', 0, 0, -r, r * 2, 0.5, 1.1, true)
    b.box('stoneGrey', 0, 0, r, r * 2, 0.5, 1.1, true)
    b.box('stoneGrey', -r, 0, 0, 1.1, 0.5, r * 2, true)
    b.box('stoneGrey', r, 0, 0, 1.1, 0.5, r * 2, true)
  }
  // 四座跨护城河御路桥
  b.box('marble', 0, 0.1, moatMid, 22, 0.85, moatSpan + 8, true)
  b.box('marble', 0, 0.1, -moatMid, 22, 0.85, moatSpan + 8, true)
  b.box('marble', -moatMid, 0.1, 0, moatSpan + 8, 0.85, 22, true)
  b.box('marble', moatMid, 0.1, 0, moatSpan + 8, 0.85, 22, true)

  // ---------------- 紫禁城四周红墙与四座角楼 ----------------
  // 北墙（神武门洞 x∈[-7,7]）、东/西墙（东华门/西华门洞 z∈[34,44]）、南墙午门两侧
  addWallWithGateX(b, 0, -186, 372, 11, 4.5, 14, 9)
  addWallWithGateZ(b, 186, 0, 372, 11, 4.5, 10, 8)
  addWallWithGateZ(b, -186, 0, 372, 11, 4.5, 10, 8)
  // 南墙避开午门平台（午门平台占 x∈[-46,46], z∈[171,189]）
  b.box('redWall', -116, 0, 186, 140, 11, 4.5, true, 'wall')
  b.box('redWall', 116, 0, 186, 140, 11, 4.5, true, 'wall')
  b.box('goldRoof', -116, 11, 186, 140.6, 0.6, 5.6)
  b.box('goldRoof', 116, 11, 186, 140.6, 0.6, 5.6)
  // 墙顶雉堞
  for (let v = -180; v <= 180; v += 6) {
    b.box('redWall', v, 11.6, -188, 3.2, 1.3, 0.6)
    b.box('redWall', v, 11.6, 188, 3.2, 1.3, 0.6)
    b.box('redWall', -188, 11.6, v, 0.6, 1.3, 3.2)
    b.box('redWall', 188, 11.6, v, 0.6, 1.3, 3.2)
  }

  for (const [cx, cz] of [[-186, -186], [186, -186], [-186, 186], [186, 186]]) {
    b.box('marble', cx, 11.6, cz, 17, 0.5, 17)
    addPavilion(b, cx, cz, 12.1, 13, true)
    b.box('redWall', cx, 17.8, cz, 10, 1.4, 10)
    addHipRoof(b, 'goldRoof', cx, 19.2, cz, 11, 11, 5.2)
  }
  // 神武门城楼（北）
  addHall(b, { cx: 0, cz: -186, baseY: 11.6, bays: 5, bayW: 6.2, depth: 11, wallH: 6, roof: 'goldRoof', openCenter: false, floorPad: false })

  // ---------------- 午门（五凤楼，三道券洞可穿车） ----------------
  {
    const z = 180
    const w = 88
    const d = 16
    const h = 13
    // 三段墩台留出 3 个南北向门洞：x=0(w12,h9)、x=±25(w7,h7.5)
    b.box('redWall', -36.5, 0, z, 15, h, d, true, 'wall') // -44..-29
    b.box('redWall', -14.75, 0, z, 14.5, h, d, true, 'wall') // -22..-7.5
    b.box('redWall', 14.75, 0, z, 14.5, h, d, true, 'wall') // 7.5..22
    b.box('redWall', 36.5, 0, z, 15, h, d, true, 'wall') // 29..44
    // 门洞上方过梁（北侧券洞高 7.5，中央 9）
    b.box('redWall', -25, 7.5, z, 7, h - 7.5, d, true)
    b.box('redWall', 25, 7.5, z, 7, h - 7.5, d, true)
    b.box('redWall', 0, 9, z, 15, h - 9, d, true)
    // 墩台顶面与腰线
    b.box('marble', 0, h - 0.4, z, w, 0.4, d)
    // 中央主楼 + 四角方亭 = 五凤楼
    addHall(b, { cx: 0, cz: z, baseY: h, bays: 7, bayW: 6.2, depth: 12, wallH: 6.8, doubleEave: true, roof: 'goldRoof', openCenter: false, floorPad: false })
    addPavilion(b, -38, z - 4.5, h, 10.5, false)
    addPavilion(b, 38, z - 4.5, h, 10.5, false)
    addPavilion(b, -38, z + 4.5, h, 10.5, false)
    addPavilion(b, 38, z + 4.5, h, 10.5, false)
  }

  // ---------------- 内金水河 + 五座金水桥 ----------------
  for (let x = -96; x <= 96; x += 3.5) {
    const z = 126 + 7 * Math.sin(x / 42)
    const dz = (7 * Math.cos(x / 42)) / 42
    const angle = -Math.atan2(dz, 1) * 3.5
    b.tiltedBox('water', x, 0.05, z, 3.9, 0.1, 7.2, angle * 0.6)
    b.tiltedBox('stoneGrey', x, 0.06, z - 4, 3.8, 0.22, 0.8, angle * 0.6)
    b.tiltedBox('stoneGrey', x, 0.06, z + 4, 3.8, 0.22, 0.8, angle * 0.6)
  }
  for (const bx of [-32, -16, 0, 16, 32]) {
    const bz = 126 + 7 * Math.sin(bx / 42)
    const bw = bx === 0 ? 10 : 6.5
    b.box('marble', bx, 0, bz, bw, 0.85, 13, true)
    b.box('stoneCarve', bx, 0.85, bz, bw * 0.45, 0.06, 13)
    for (let s = 0; s < 4; s++) {
      b.box('marble', bx, s * 0.2, bz + 6.5 + (4 - s) * 0.7, bw, 0.22, 0.8, true)
      b.box('marble', bx, s * 0.2, bz - 6.5 - (4 - s) * 0.7, bw, 0.22, 0.8, true)
    }
    for (let dz = -6; dz <= 6; dz += 2) {
      b.box('marble', bx - bw / 2 + 0.25, 0.85, bz + dz, 0.45, 0.95, 0.45)
      b.box('marble', bx + bw / 2 - 0.25, 0.85, bz + dz, 0.45, 0.95, 0.45)
    }
  }

  // ---------------- 太和门 + 体仁阁 / 弘义阁 ----------------
  {
    const top = addTerrace(b, 0, 94, 54, 24, 1, 2.4, 0, 14)
    addHall(b, { cx: 0, cz: 94, baseY: top, bays: 7, bayW: 6.2, depth: 15, wallH: 7.2, roof: 'goldRoof', openCenter: true })
    addLion(b, -14, 112)
    addLion(b, 14, 112)
  }
  addHall(b, { cx: -72, cz: 92, baseY: 0, bays: 5, bayW: 5.6, depth: 13, wallH: 7, doubleEave: true, roof: 'goldRoof', openCenter: true })
  addHall(b, { cx: 72, cz: 92, baseY: 0, bays: 5, bayW: 5.6, depth: 13, wallH: 7, doubleEave: true, roof: 'goldRoof', openCenter: true })

  // ---------------- 三大殿三层汉白玉高台 ----------------
  const threeTop = addTerrace(b, 0, -12, 106, 124, 3, 2.7, 0, 18)
  addHall(b, { cx: 0, cz: 4, baseY: threeTop, bays: 9, bayW: 6, depth: 30, wallH: 8.2, doubleEave: true, roof: 'goldRoof', openCenter: true })
  addHall(b, { cx: 0, cz: -28, baseY: threeTop, bays: 5, bayW: 5, depth: 18, wallH: 7, doubleEave: false, roof: 'goldRoof', openCenter: true })
  addHall(b, { cx: 0, cz: -56, baseY: threeTop, bays: 7, bayW: 5.8, depth: 22, wallH: 7.8, doubleEave: true, roof: 'goldRoof', openCenter: true })

  // 香炉鼎
  for (const x of [-18, -9, 9, 18]) {
    b.box('woodDark', x, threeTop + 0.8, 24, 1.4, 0.8, 1.4)
    b.box('goldTrim', x, threeTop + 1.6, 24, 1.9, 1.3, 1.9)
    b.box('goldTrim', x, threeTop + 2.9, 24, 1.4, 0.6, 1.4)
  }

  // ---------------- 乾清门 + 乾清宫 ----------------
  {
    const top = addTerrace(b, 0, -90, 42, 14, 1, 2.4, 0, 12)
    addHall(b, { cx: 0, cz: -90, baseY: top, bays: 5, bayW: 5.6, depth: 11, wallH: 6.6, roof: 'goldRoof', openCenter: true })
  }
  {
    const top = addTerrace(b, 0, -118, 64, 34, 2, 2.2, 0, 14)
    addHall(b, { cx: 0, cz: -118, baseY: top, bays: 9, bayW: 5.4, depth: 20, wallH: 7.4, doubleEave: true, roof: 'goldRoof', openCenter: true })
  }

  // ---------------- 东西六宫（红墙院落与长街） ----------------
  for (const side of [-1, 1]) {
    for (const colX of [94, 138]) {
      for (const rowZ of [-8, -46, -84]) {
        const cx = side * colX
        const cw = 34
        const cd = 30
        // 南墙留 5.5m 门洞、北墙留 4m 小门
        addWallWithGateX(b, cx, rowZ + cd / 2, cw, 4.8, 1, 5.5, 4.2)
        addWallWithGateX(b, cx, rowZ - cd / 2, cw, 4.8, 1, 4, 3.8)
        addWallWithGateZ(b, cx - cw / 2, rowZ, cd, 4.8, 1, 3.5, 3.5)
        addWallWithGateZ(b, cx + cw / 2, rowZ, cd, 4.8, 1, 3.5, 3.5)
        // 正殿
        addHall(b, {
          cx,
          cz: rowZ - 4,
          baseY: 0,
          bays: 5,
          bayW: 5,
          depth: 11,
          wallH: 5.4,
          roof: colX === 94 ? 'goldRoof' : 'greenRoof',
          openCenter: true,
        })
      }
    }
    // 东西长街宫灯
    for (let z = 64; z >= -124; z -= 18) {
      addLanternPole(b, side * 64, z)
      addLanternPole(b, side * 115.5, z + 6)
    }
  }

  // ---------------- 御花园 ----------------
  for (const gx of [-66, -44, -22, 22, 44, 66]) {
    for (const gz of [-142, -168]) {
      b.box('stoneGrey', gx, 0.02, gz, 17.5, 0.06, 14.5)
      b.box('grass', gx, 0.08, gz, 16.6, 0.08, 13.6, false, 'garden')
      // 花圃点缀
      b.box(gx % 4 === 0 ? 'foliagePink' : 'goldTrim', gx + 3, 0.16, gz + 2, 2.2, 0.5, 2.2)
    }
  }
  for (let x = -80; x <= 80; x += 9) {
    if (Math.abs(x) < 11 || Math.abs(Math.abs(x) - 22) < 7 || Math.abs(Math.abs(x) - 44) < 7 || Math.abs(Math.abs(x) - 66) < 7) continue
    addTree(b, x, -140, (x % 3 === 0 ? 'pink' : 'pine'))
    addTree(b, x + 3, -170, (x % 2 === 0 ? 'cypress' : 'pink'))
  }
  for (const tz of [-148, -156, -163]) {
    addTree(b, -74, tz, 'cypress')
    addTree(b, 74, tz, 'pink')
    addTree(b, -34, tz, 'pink')
    addTree(b, 34, tz, 'pine')
  }
  // 钦安殿与四角亭
  {
    const top = addTerrace(b, 0, -156, 34, 20, 1, 2, 0, 12)
    addHall(b, { cx: 0, cz: -156, baseY: top, bays: 5, bayW: 5.2, depth: 12, wallH: 6, doubleEave: true, roof: 'goldRoof', openCenter: true })
  }
  addPavilion(b, -52, -155, 0, 9, true)
  addPavilion(b, 52, -155, 0, 9, true)
  // 堆秀山（叠石假山 + 登山台阶）
  for (const rx of [-28, 28]) {
    b.box('rock', rx, 0, -162, 12, 4.5, 11, true)
    b.box('rock', rx - 1, 4.5, -162.5, 9, 4, 8, true)
    b.box('rock', rx + 0.5, 8.5, -162, 6, 3.5, 5.5, true)
    for (let s = 0; s < 22; s++) {
      b.box('marble', rx + 6.4, s * 0.52, -156 - s * 0.55, 2.4, 0.56, 0.65, true)
    }
    addPavilion(b, rx + 0.5, -162, 12, 4.5, true)
  }

  // ---------------- 中央御道石板与长街宫灯 ----------------
  for (let z = 196; z >= -176; z -= 4) {
    b.box('stoneCarve', 0, 0.03, z, 8.5, 0.05, 3.8)
  }
  for (let z = 160; z >= -168; z -= 16) {
    if ((z > 66 && z < 130) || (z > -74 && z < 58) || (z < -80 && z > -130)) continue
    addLanternPole(b, -13, z)
    addLanternPole(b, 13, z)
  }
  // 太和殿广场宫灯阵
  for (const x of [-40, -28, 28, 40]) {
    for (const z of [36, 48]) addLanternPole(b, x, z)
  }

  // ---------------- 飞跃坡道（体素阶梯坡，车/摩托可冲上高空） ----------------
  const addRamp = (cx: number, cz: number, facingYaw = 0) => {
    const steps = 12
    for (let i = 0; i < steps; i++) {
      const dist = -7 + i * 1.25
      const wx = cx + Math.sin(facingYaw) * dist
      const wz = cz + Math.cos(facingYaw) * dist
      // 坡朝 -Z 方向抬升（facingYaw = PI 时沿北上升）
      const rise = (i + 1) * 0.36
      b.box('stoneGrey', wx, 0, wz, 8.5, rise, 1.3, true)
      b.box(i % 2 === 0 ? 'goldTrim' : 'plaque', wx, rise - 0.01, wz, 8.5, 0.05, 0.5)
    }
  }
  addRamp(0, 160, Math.PI)
  addRamp(-64, 12, Math.PI)
  addRamp(64, 12, Math.PI)
  addRamp(0, -168, Math.PI)

  // ---------------- 浮空仙岛（飞行奖励 + 高空取景位） ----------------
  const islandDefs: Array<[number, number, number]> = [
    [-76, 30, 36], [76, 30, 36], [-76, 34, -62], [76, 34, -62],
    [-122, 26, 28], [122, 26, 28], [-118, 30, -136], [118, 30, -136],
    [0, 54, 4], [0, 26, 152], [-42, 26, 138], [42, 26, 138],
    [-166, 22, 0], [166, 22, 0], [-28, 24, -156], [28, 24, -156],
  ]
  const skySpots: ArtworkSpot[] = []
  for (const [ix, iy, iz] of islandDefs) {
    b.box('grass', ix, iy - 0.8, iz, 11, 0.8, 11, true, 'island')
    b.box('rock', ix, iy - 2.6, iz, 8.5, 1.8, 8.5)
    b.box('rock', ix, iy - 4.2, iz, 5.5, 1.6, 5.5)
    b.box('stoneGrey', ix, iy - 5.6, iz, 2.8, 1.4, 2.8)
    // 四角金灯柱
    for (const [dx, dz] of [[-4.5, -4.5], [4.5, -4.5], [-4.5, 4.5], [4.5, 4.5]]) {
      b.box('goldTrim', ix + dx, iy, iz + dz, 0.45, 2.2, 0.45)
      b.box('lantern', ix + dx, iy + 2.2, iz + dz, 0.85, 0.9, 0.85)
    }
    // 传送光柱环底座
    b.box('goldTrim', ix, iy - 0.05, iz, 5.2, 0.12, 5.2)
    skySpots.push({ x: ix, z: iz, rotY: Math.atan2(-ix, -iz), fixedY: iy })
  }

  // ---------------- 文字展示牌点位（地面散布候选） ----------------
  const groundSpots: ArtworkSpot[] = []
  // 午门外御路桥畔 & 午门内广场
  for (const [x, z, rot] of [
    [-24, 196, 0.3], [24, 196, -0.3], [-38, 160, 0.5], [38, 160, -0.5],
    [-20, 142, 0], [20, 142, 0], [-44, 128, 0.7], [44, 128, -0.7],
    [-28, 110, 0], [28, 110, 0], [-48, 74, 0.4], [48, 74, -0.4],
    [-22, 62, 0], [22, 62, 0], [-36, 42, 0], [36, 42, 0],
    // 太和殿广场高台边缘、殿内宝座旁
    [-34, 26, 0.3], [34, 26, -0.3], [-38, -18, 0], [38, -18, 0],
    [-22, 10, 0], [22, 10, 0],
    // 乾清宫与御花园
    [-20, -102, 0], [20, -102, 0], [-44, -104, 0.4], [44, -104, -0.4],
    [-22, -138, 0], [22, -138, 0], [-44, -146, 0.8], [44, -146, -0.8],
    [-62, -158, 0], [62, -158, 0], [-14, -172, 0], [14, -172, 0],
  ] as Array<[number, number, number]>) {
    groundSpots.push({ x, z, rotY: rot })
  }
  // 东西六宫院内/长街随机散布池
  for (const side of [-1, 1]) {
    for (const colX of [66, 94, 115.5, 138, 162]) {
      for (let z = 56; z >= -118; z -= 14) {
        groundSpots.push({ x: side * (colX + ((z * 13) % 5) - 2), z: z + ((colX * 7) % 5), rotY: side > 0 ? -Math.PI / 2 + 0.3 : Math.PI / 2 - 0.3 })
      }
    }
  }

  // A+ 无缝长卷巨幕点位（四处标志性广场，正对主要来向）
  const aplusSpots: ArtworkSpot[] = [
    { x: -34, z: 70, rotY: 0 },
    { x: 34, z: 70, rotY: 0 },
    { x: -24, z: 166, rotY: 0 },
    { x: 24, z: 166, rotY: 0 },
  ]

  const landmarks: Landmark[] = [
    { id: 'spawn', label: '午门外', x: 0, z: 196, yaw: Math.PI },
    { id: 'meridianCourt', label: '午门广场', x: 0, z: 148, yaw: Math.PI },
    { id: 'bridges', label: '金水桥', x: 0, z: 116, yaw: Math.PI },
    { id: 'supremeSquare', label: '太和门广场', x: 0, z: 70, yaw: Math.PI },
    { id: 'threeHalls', label: '三大殿高台', x: 0, z: 36, yaw: Math.PI },
    { id: 'eastStreet', label: '东六宫长街', x: 66, z: 40, yaw: Math.PI },
    { id: 'westStreet', label: '西六宫长街', x: -66, z: 40, yaw: Math.PI },
    { id: 'garden', label: '御花园', x: -18, z: -142, yaw: Math.PI },
    { id: 'moatBridge', label: '筒子河御桥', x: 0, z: 212, yaw: Math.PI },
    { id: 'skyIsland', label: '浮空仙岛', x: -76, z: 36, yaw: Math.PI / 2 },
  ]

  b.buildInto(group)

  // 夜景点光源（默认关闭，仅夜晚开启）
  const lanternLights: THREE.PointLight[] = []
  const lightDefs: Array<[number, number, number]> = [
    [0, 12, 70], [0, 22, 24], [0, 12, -102], [-66, 9, -20], [66, 9, -20], [-94, 8, -46], [94, 8, -46], [0, 10, -150],
  ]
  for (const [x, y, z] of lightDefs) {
    const pl = new THREE.PointLight(0xff8b3d, 0, 70, 1.4)
    pl.position.set(x, y, z)
    pl.visible = false
    group.add(pl)
    lanternLights.push(pl)
  }

  // 夜间放飞的孔明灯（小发光体素块，缓缓升空）
  const skyLanterns: THREE.Object3D[] = []
  const skyLanternMat = new THREE.MeshBasicMaterial({ color: 0xffb347 })
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1, 0.75), skyLanternMat)
    const angle = (i / 42) * Math.PI * 2
    const r = 20 + ((i * 37) % 150)
    m.position.set(Math.cos(angle) * r, 12 + ((i * 13) % 45), Math.sin(angle) * r - 20)
    m.userData.baseY = m.position.y
    m.userData.phase = i * 0.7
    m.visible = false
    group.add(m)
    skyLanterns.push(m)
  }

  // 天空体素云
  const clouds: THREE.Object3D[] = []
  const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 })
  for (let i = 0; i < 24; i++) {
    const cg = new THREE.Group()
    const n = 3 + (i % 3)
    for (let k = 0; k < n; k++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(14 + (k % 2) * 8, 4.5, 10 + ((k + i) % 3) * 4), cloudMat)
      m.position.set((k - n / 2) * 10, (k % 2) * 1.8, (k % 3) * 3)
      cg.add(m)
    }
    cg.position.set(-320 + i * 28, 95 + (i % 5) * 12, -260 + ((i * 53) % 520))
    cg.userData.speed = 1.4 + (i % 4) * 0.5
    group.add(cg)
    clouds.push(cg)
  }

  return {
    group,
    colliders: b.colliders,
    footprints: b.footprints,
    groundSpots,
    skySpots,
    landmarks,
    aplusSpots,
    materials,
    lanternLights,
    skyLanterns,
    clouds,
  }
}
