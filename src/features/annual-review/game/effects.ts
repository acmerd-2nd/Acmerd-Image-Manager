import * as THREE from 'three'

/** 单 Draw Call 的轻量粒子池（尘土、尾焰、金星、氮气） */
export class ParticleSystem {
  readonly points: THREE.Points
  private positions: Float32Array
  private colors: Float32Array
  private velocities: Float32Array
  private life: Float32Array
  private maxLife: Float32Array
  private gravity: Float32Array
  private cursor = 0
  private readonly max: number

  constructor(max = 420) {
    this.max = max
    this.positions = new Float32Array(max * 3)
    this.colors = new Float32Array(max * 3)
    this.velocities = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.maxLife = new Float32Array(max)
    this.gravity = new Float32Array(max)
    for (let i = 0; i < max; i++) this.positions[i * 3 + 1] = -9999

    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
    // 径向渐隐圆点贴图，避免默认方块点精灵
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 64
    const ctx = c.getContext('2d')!
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.35, 'rgba(255,255,255,0.85)')
    grad.addColorStop(0.7, 'rgba(255,255,255,0.25)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 64, 64)
    const spriteTex = new THREE.CanvasTexture(c)
    const mat = new THREE.PointsMaterial({
      size: 0.62,
      map: spriteTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
    this.points = new THREE.Points(geo, mat)
    this.points.frustumCulled = false
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life = 0.9, gravity = 9) {
    const i = this.cursor
    this.cursor = (this.cursor + 1) % this.max
    this.positions[i * 3] = x
    this.positions[i * 3 + 1] = y
    this.positions[i * 3 + 2] = z
    this.velocities[i * 3] = vx
    this.velocities[i * 3 + 1] = vy
    this.velocities[i * 3 + 2] = vz
    const c = new THREE.Color(color)
    this.colors[i * 3] = c.r
    this.colors[i * 3 + 1] = c.g
    this.colors[i * 3 + 2] = c.b
    this.life[i] = life
    this.maxLife[i] = life
    this.gravity[i] = gravity
  }

  burst(pos: THREE.Vector3, count: number, color: number, speed = 7, life = 1.1, gravity = 4) {
    for (let k = 0; k < count; k++) {
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      const sp = speed * (0.35 + Math.random() * 0.65)
      this.spawn(
        pos.x,
        pos.y,
        pos.z,
        Math.sin(phi) * Math.cos(theta) * sp,
        Math.cos(phi) * sp + 2,
        Math.sin(phi) * Math.sin(theta) * sp,
        color,
        life * (0.7 + Math.random() * 0.5),
        gravity,
      )
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        this.positions[i * 3 + 1] = -9999
        continue
      }
      this.velocities[i * 3 + 1] -= this.gravity[i] * dt
      this.positions[i * 3] += this.velocities[i * 3] * dt
      this.positions[i * 3 + 1] += this.velocities[i * 3 + 1] * dt
      this.positions[i * 3 + 2] += this.velocities[i * 3 + 2] * dt
      const ratio = Math.max(0, this.life[i] / this.maxLife[i])
      const fade = 0.25 + ratio * 0.75
      // 颜色直接乘以衰减系数（加色混合下越暗越透明）
      if (ratio < 0.35) {
        this.colors[i * 3] *= 0.985
        this.colors[i * 3 + 1] *= 0.985
        this.colors[i * 3 + 2] *= 0.985
      }
      void fade
    }
    const posAttr = this.points.geometry.getAttribute('position') as THREE.BufferAttribute
    const colAttr = this.points.geometry.getAttribute('color') as THREE.BufferAttribute
    posAttr.needsUpdate = true
    colAttr.needsUpdate = true
  }

  dispose() {
    this.points.geometry.dispose()
    ;(this.points.material as THREE.Material).dispose()
  }
}

/** 纯 WebAudio 合成音效（零外部音频文件） */
export class SoundSynth {
  private ctx: AudioContext | null = null
  muted = false

  private ensure(): AudioContext | null {
    if (this.muted) return null
    try {
      if (this.ctx && this.ctx.state === 'closed') this.ctx = null
      if (!this.ctx) {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) return null
        this.ctx = new Ctor()
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return this.ctx
    } catch {
      return null
    }
  }

  private tone(freq: number, startOffset: number, duration: number, type: OscillatorType, gainPeak: number, endFreq?: number) {
    const ctx = this.ensure()
    if (!ctx) return
    const t0 = ctx.currentTime + startOffset
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t0)
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + duration)
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(gainPeak, t0 + 0.018)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t0)
    osc.stop(t0 + duration + 0.03)
  }

  jump() {
    this.tone(280, 0, 0.18, 'sine', 0.12, 620)
  }

  switchMode() {
    this.tone(420, 0, 0.11, 'triangle', 0.1, 560)
    this.tone(640, 0.07, 0.14, 'triangle', 0.09, 820)
  }

  discover() {
    this.tone(523.25, 0, 0.22, 'sine', 0.11)
    this.tone(659.25, 0.09, 0.24, 'sine', 0.11)
    this.tone(783.99, 0.18, 0.32, 'sine', 0.12)
    this.tone(1046.5, 0.28, 0.42, 'triangle', 0.08)
  }

  land() {
    this.tone(140, 0, 0.1, 'sine', 0.08, 70)
  }

  footstep() {
    this.tone(95, 0, 0.05, 'sine', 0.024, 60)
  }

  impact(strength = 0.6) {
    const s = Math.min(1, Math.max(0.2, strength))
    this.tone(110, 0, 0.16, 'triangle', 0.12 * s, 42)
    this.tone(210, 0, 0.08, 'sawtooth', 0.035 * s, 90)
  }

  dispose() {
    const ctx = this.ctx
    this.ctx = null
    if (ctx && ctx.state !== 'closed') {
      try {
        void ctx.close().catch(() => {})
      } catch {
        // 已关闭的 AudioContext 重复 close 可能同步抛 InvalidStateError，静默忽略
      }
    }
  }
}

/** 天穹渐变 + 太阳光晕 Shader */
export function createSkyDome(): { mesh: THREE.Mesh; uniforms: { uTop: { value: THREE.Color }; uBottom: { value: THREE.Color }; uSunDir: { value: THREE.Vector3 }; uSunColor: { value: THREE.Color }; uSunStrength: { value: number } } } {
  const uniforms = {
    uTop: { value: new THREE.Color(0x4a5598) },
    uBottom: { value: new THREE.Color(0xf5b476) },
    uSunDir: { value: new THREE.Vector3(-0.6, 0.32, 0.45).normalize() },
    uSunColor: { value: new THREE.Color(0xffcf87) },
    uSunStrength: { value: 1.0 },
  }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunStrength;
      varying vec3 vWorldPos;
      void main() {
        vec3 d = normalize(vWorldPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uBottom, uTop, pow(h, 0.52));
        float s = max(dot(d, normalize(uSunDir)), 0.0);
        col += uSunColor * (pow(s, 160.0) * 1.2 + pow(s, 14.0) * 0.22) * uSunStrength;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1100, 32, 20), mat)
  mesh.frustumCulled = false
  return { mesh, uniforms }
}
