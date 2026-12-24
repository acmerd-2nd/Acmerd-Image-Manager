import * as THREE from 'three'

function makePixelTexture(size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  draw(ctx, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.magFilter = THREE.NearestFilter
  tex.minFilter = THREE.NearestMipmapLinearFilter
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.colorSpace = THREE.SRGBColorSpace
  if (repeatX !== 1 || repeatY !== 1) tex.repeat.set(repeatX, repeatY)
  return tex
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface CityMaterials {
  groundBrick: THREE.MeshLambertMaterial
  redWall: THREE.MeshLambertMaterial
  redPillar: THREE.MeshLambertMaterial
  goldRoof: THREE.MeshLambertMaterial
  greenRoof: THREE.MeshLambertMaterial
  marble: THREE.MeshLambertMaterial
  stoneGrey: THREE.MeshLambertMaterial
  stoneCarve: THREE.MeshLambertMaterial
  lattice: THREE.MeshLambertMaterial
  woodDark: THREE.MeshLambertMaterial
  goldTrim: THREE.MeshLambertMaterial
  lantern: THREE.MeshLambertMaterial
  lanternFrame: THREE.MeshLambertMaterial
  grass: THREE.MeshLambertMaterial
  foliageDark: THREE.MeshLambertMaterial
  foliagePink: THREE.MeshLambertMaterial
  rock: THREE.MeshLambertMaterial
  water: THREE.MeshLambertMaterial
  plaque: THREE.MeshLambertMaterial
  cloud: THREE.MeshLambertMaterial
}

export function createCityMaterials(): CityMaterials {
  const rand = mulberry32(20261224)

  const groundBrickTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#6f6b64'
    ctx.fillRect(0, 0, s, s)
    const bh = 8
    for (let row = 0; row < s / bh; row++) {
      const offset = (row % 2) * 8
      for (let x = -8; x < s; x += 16) {
        const v = Math.floor(146 + rand() * 28)
        ctx.fillStyle = `rgb(${v},${v - 3},${v - 9})`
        ctx.fillRect(x + offset + 1, row * bh + 1, 14, bh - 2)
      }
    }
  })
  const groundPavingTex = groundBrickTex.clone()
  groundPavingTex.repeat.set(240, 240)
  groundPavingTex.needsUpdate = true

  const redWallTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#9e2422'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 600; i++) {
      const v = 140 + Math.floor(rand() * 40)
      ctx.fillStyle = `rgba(${v},${32 + Math.floor(rand() * 12)},30,0.45)`
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2)
    }
    ctx.fillStyle = '#7c1b1b'
    ctx.fillRect(0, s - 6, s, 6)
  })

  const goldRoofTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#c98a12'
    ctx.fillRect(0, 0, s, s)
    // 琉璃瓦竖向瓦垄
    for (let x = 0; x < s; x += 8) {
      ctx.fillStyle = '#9f6809'
      ctx.fillRect(x, 0, 2, s)
      ctx.fillStyle = '#f4c236'
      ctx.fillRect(x + 3, 0, 3, s)
      ctx.fillStyle = '#ffd95e'
      ctx.fillRect(x + 4, 0, 1, s)
      ctx.fillStyle = '#b87b10'
      ctx.fillRect(x, 0, 8, 1)
    }
    // 横向板瓦缝
    ctx.fillStyle = 'rgba(130,80,5,0.35)'
    for (let y = 0; y < s; y += 16) ctx.fillRect(0, y, s, 1)
  })

  const greenRoofTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#1d6e52'
    ctx.fillRect(0, 0, s, s)
    for (let x = 0; x < s; x += 8) {
      ctx.fillStyle = '#11503a'
      ctx.fillRect(x, 0, 2, s)
      ctx.fillStyle = '#35a87d'
      ctx.fillRect(x + 3, 0, 3, s)
      ctx.fillStyle = '#62d1a5'
      ctx.fillRect(x + 4, 0, 1, s)
    }
  })

  const marbleTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#dcd9d0'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 220; i++) {
      const g = 205 + Math.floor(rand() * 38)
      ctx.fillStyle = `rgba(${g},${g},${g - 6},0.55)`
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 2)
    }
    ctx.strokeStyle = '#b8b4aa'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, s - 1, s - 1)
    ctx.beginPath()
    ctx.moveTo(s / 2, 0)
    ctx.lineTo(s / 2, s)
    ctx.moveTo(0, s / 2)
    ctx.lineTo(s, s / 2)
    ctx.stroke()
  })

  const latticeTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#5e1515'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#2a0f0c'
    ctx.fillRect(6, 6, s - 12, s - 22)
    ctx.strokeStyle = '#c58f2a'
    ctx.lineWidth = 2
    for (let i = 12; i < s - 8; i += 8) {
      ctx.beginPath()
      ctx.moveTo(i, 6)
      ctx.lineTo(i, s - 16)
      ctx.stroke()
    }
    for (let y = 12; y < s - 16; y += 8) {
      ctx.beginPath()
      ctx.moveTo(6, y)
      ctx.lineTo(s - 6, y)
      ctx.stroke()
    }
    ctx.fillStyle = '#8c1d1d'
    ctx.fillRect(4, s - 14, s - 8, 10)
    ctx.strokeStyle = '#d9a73a'
    ctx.strokeRect(1, 1, s - 2, s - 2)
  })

  const stoneCarveTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#d6d2c6'
    ctx.fillRect(0, 0, s, s)
    ctx.strokeStyle = '#a9a395'
    ctx.lineWidth = 2
    ctx.strokeRect(2, 2, s - 4, s - 4)
    ctx.beginPath()
    ctx.moveTo(s / 2, 8)
    ctx.bezierCurveTo(10, 16, 54, 24, s / 2, 32)
    ctx.bezierCurveTo(10, 40, 54, 48, s / 2, 56)
    ctx.stroke()
    ctx.strokeRect(8, 8, s - 16, s - 16)
  })

  const grassTex = makePixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#4e8c3a'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#5fa344' : '#3f7630'
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 1, 1)
    }
  })

  const waterTex = makePixelTexture(64, (ctx, s) => {
    ctx.fillStyle = '#1d5d78'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(110,205,235,0.35)' : 'rgba(18,74,102,0.4)'
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 8 + Math.floor(rand() * 10), 2)
    }
  }, 24, 24)

  const rockTex = makePixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#767b80'
    ctx.fillRect(0, 0, s, s)
    for (let i = 0; i < 140; i++) {
      const v = 90 + Math.floor(rand() * 60)
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 4})`
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 2)
    }
  })

  const woodTex = makePixelTexture(32, (ctx, s) => {
    ctx.fillStyle = '#4b2b18'
    ctx.fillRect(0, 0, s, s)
    ctx.fillStyle = '#3a2010'
    for (let x = 2; x < s; x += 6) ctx.fillRect(x, 0, 1, s)
  })

  goldRoofTex.repeat.set(2, 2)
  greenRoofTex.repeat.set(2, 2)
  return {
    groundBrick: new THREE.MeshLambertMaterial({ map: groundPavingTex }),
    redWall: new THREE.MeshLambertMaterial({ map: redWallTex }),
    redPillar: new THREE.MeshLambertMaterial({ color: 0xa92420 }),
    goldRoof: new THREE.MeshLambertMaterial({ map: goldRoofTex }),
    greenRoof: new THREE.MeshLambertMaterial({ map: greenRoofTex }),
    marble: new THREE.MeshLambertMaterial({ map: marbleTex }),
    stoneGrey: new THREE.MeshLambertMaterial({ color: 0x8f9299, map: groundBrickTex }),
    stoneCarve: new THREE.MeshLambertMaterial({ map: stoneCarveTex }),
    lattice: new THREE.MeshLambertMaterial({ map: latticeTex }),
    woodDark: new THREE.MeshLambertMaterial({ map: woodTex }),
    goldTrim: new THREE.MeshLambertMaterial({ color: 0xe2b13c, emissive: 0x2a1c00 }),
    lantern: new THREE.MeshLambertMaterial({ color: 0xd92b22, emissive: 0xff4d1a, emissiveIntensity: 0.18 }),
    lanternFrame: new THREE.MeshLambertMaterial({ color: 0xd8a028, emissive: 0x664400, emissiveIntensity: 0.15 }),
    grass: new THREE.MeshLambertMaterial({ map: grassTex }),
    foliageDark: new THREE.MeshLambertMaterial({ color: 0x2f6b33 }),
    foliagePink: new THREE.MeshLambertMaterial({ color: 0xe58aa5 }),
    rock: new THREE.MeshLambertMaterial({ map: rockTex }),
    water: new THREE.MeshLambertMaterial({ map: waterTex, color: 0x8fd4f0, transparent: true, opacity: 0.88 }),
    plaque: new THREE.MeshLambertMaterial({ color: 0x1c4d4a, emissive: 0x061818 }),
    cloud: new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 }),
  }
}

/** 生成文字标牌 Sprite（带缓存复用由调用方管理） */
export function createLabelSprite(text: string, opts: { bg?: string; border?: string; color?: string; scale?: number } = {}): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 144
  const ctx = canvas.getContext('2d')!
  const bg = opts.bg ?? 'rgba(12,16,28,0.86)'
  const border = opts.border ?? 'rgba(244,196,72,0.85)'
  const color = opts.color ?? '#fff7df'

  const r = 36
  ctx.fillStyle = bg
  ctx.strokeStyle = border
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.roundRect(4, 4, canvas.width - 8, canvas.height - 8, r)
  ctx.fill()
  ctx.stroke()

  ctx.font = '600 48px "PingFang SC", "Microsoft YaHei", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  let content = text
  while (ctx.measureText(content).width > canvas.width - 64 && content.length > 4) {
    content = content.slice(0, -2) + '…'
  }
  ctx.fillText(content, canvas.width / 2, canvas.height / 2 + 2)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }))
  const w = opts.scale ?? 6.4
  sprite.scale.set(w, (w * canvas.height) / canvas.width, 1)
  return sprite
}
