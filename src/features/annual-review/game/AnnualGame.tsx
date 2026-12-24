import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  Bike,
  Car,
  ChevronLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Footprints,
  Gamepad2,
  HelpCircle,
  MapPin,
  Moon,
  Shuffle,
  Sparkles,
  Sun,
  Sunset,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react'
import { useLocale } from '@/i18n'
import { cn } from '@/lib/utils'
import { listGameArtworks } from './gameApi'
import {
  ForbiddenCityGame,
  type ArtworkPayload,
  type GameMode,
  type GameSnapshot,
  type LightingPreset,
} from './gameEngine'

interface AnnualGameProps {
  onClose: () => void
}

export function AnnualGame({ onClose }: AnnualGameProps) {
  const { locale } = useLocale()
  const isEn = locale === 'en'

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const minimapRef = useRef<HTMLCanvasElement>(null)
  const engineRef = useRef<ForbiddenCityGame | null>(null)
  const joystickPointer = useRef<number | null>(null)
  const noticeTimer = useRef<number | null>(null)
  const toastTimer = useRef<number | null>(null)

  const [snap, setSnap] = useState<GameSnapshot | null>(null)
  const [progress, setProgress] = useState<{ text: string; pct: number }>({ text: '正在初始化 3D 引擎…', pct: 4 })
  const [dataReady, setDataReady] = useState(false)
  const [fatal, setFatal] = useState<string | null>(null)
  const [minimapOpen, setMinimapOpen] = useState(() => window.innerWidth >= 640)
  const [teleportOpen, setTeleportOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [activeArtwork, setActiveArtwork] = useState<ArtworkPayload | null>(null)
  const [landmarks, setLandmarks] = useState<Array<{ id: string; label: string }>>([])
  const [discoverToast, setDiscoverToast] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showTouchPad, setShowTouchPad] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
  )
  const [knob, setKnob] = useState({ x: 0, y: 0 })

  const pushNotice = useCallback((msg: string) => {
    setNotice(msg)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2800)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    let game: ForbiddenCityGame | null = null
    try {
      game = new ForbiddenCityGame(canvas, {
        onSnapshot: (s) => setSnap(s),
        onOpenArtwork: (p) => setActiveArtwork(p),
        onDiscover: (title, count, total) => {
          setDiscoverToast(`✨ 发现作品 · ${title}（${count}/${total}）`)
          if (toastTimer.current) window.clearTimeout(toastTimer.current)
          toastTimer.current = window.setTimeout(() => setDiscoverToast(null), 3200)
        },
        onProgress: (text, pct) => setProgress({ text, pct }),
        onToast: (msg) => pushNotice(msg),
      })
    } catch (e) {
      console.error('[game] init failed', e)
      setFatal(isEn ? 'Your browser could not start WebGL. Please try Chrome / Edge / Safari with hardware acceleration enabled.' : '当前浏览器无法启动 WebGL 3D 渲染，请使用开启硬件加速的 Chrome / Edge / Safari 打开。')
      document.body.style.overflow = prevOverflow
      return
    }

    engineRef.current = game
    setLandmarks(game.getLandmarks())
    const debugWindow = window as unknown as { __ACMERD_GAME?: ForbiddenCityGame }
    debugWindow.__ACMERD_GAME = game

    // 作品列表拉取最多等 12s：即使数据接口异常也照常放行进入城市，绝不卡死在加载页
    const timeoutGuard = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('artwork fetch timeout')), 12000),
    )
    Promise.race([listGameArtworks(), timeoutGuard])
      .then((data) => {
        if (!game) return
        setDataReady(true)
        setProgress({ text: '数据就绪，作品与奶蛙进场中…', pct: 55 })
        return game.loadArtworks(data)
      })
      .catch((e) => {
        console.error('[game] artwork fetch failed', e)
        setDataReady(true)
        pushNotice(isEn ? 'Artworks unavailable right now — free-roam mode is ready!' : '作品数据暂未拉到，已开启自由游览模式，可先开车逛故宫！')
      })

    const mmTimer = window.setInterval(() => {
      const canvas2d = minimapRef.current
      if (!canvas2d || !game) return
      const ctx = canvas2d.getContext('2d')
      if (ctx) game.drawMinimap(ctx, canvas2d.width)
    }, 110)

    return () => {
      window.clearInterval(mmTimer)
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
      delete debugWindow.__ACMERD_GAME
      game?.dispose()
      engineRef.current = null
      document.body.style.overflow = prevOverflow
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 查看作品弹窗打开时暂停角色控制
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.setInputEnabled(!activeArtwork && !helpOpen)
  }, [activeArtwork, helpOpen])

  // Esc 关闭弹窗或退出游戏
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      if (activeArtwork) setActiveArtwork(null)
      else if (helpOpen) setHelpOpen(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [activeArtwork, helpOpen, onClose])

  const setMode = (m: GameMode) => engineRef.current?.setMode(m)

  const cycleLightingUI = () => engineRef.current?.cycleLighting()

  const updateJoystick = (clientX: number, clientY: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const maxR = rect.width * 0.36
    let dx = clientX - cx
    let dy = clientY - cy
    const len = Math.hypot(dx, dy)
    if (len > maxR) {
      dx = (dx / len) * maxR
      dy = (dy / len) * maxR
    }
    setKnob({ x: dx, y: dy })
    engineRef.current?.setJoystick(dx / maxR, -dy / maxR)
  }

  const modes: Array<{ id: GameMode; label: string; hint: string; key: string; Icon: typeof Car }> = [
    { id: 'run', label: isEn ? 'Run' : '跑步', hint: isEn ? 'Jump & explore' : '跳跃探索', key: '1', Icon: Footprints },
    { id: 'fly', label: isEn ? 'Fly' : '飞行', hint: isEn ? 'Space up / C down' : '空格升 C 降', key: '2', Icon: Wind },
    { id: 'car', label: isEn ? 'Drive' : '开车', hint: isEn ? 'Lamborghini' : '兰博基尼', key: '3', Icon: Car },
    { id: 'moto', label: isEn ? 'Moto' : '摩托', hint: isEn ? 'Stunt racing' : '极速压弯', key: '4', Icon: Bike },
  ]

  const lightingMeta: Record<LightingPreset, { label: string; Icon: typeof Sun }> = {
    day: { label: isEn ? 'Day' : '白昼晴空', Icon: Sun },
    sunset: { label: isEn ? 'Sunset' : '黄昏金光', Icon: Sunset },
    night: { label: isEn ? 'Lantern Night' : '上元灯会', Icon: Moon },
  }
  const curLight = lightingMeta[snap?.lighting ?? 'sunset']
  const LightIcon = curLight.Icon

  // 简易罗盘角度
  const compassDeg = (((-(snap?.camYaw ?? Math.PI) * 180) / Math.PI) % 360 + 360) % 360

  return createPortal(
    <div className="fixed inset-0 z-[9999] select-none overflow-hidden bg-[#0b1224] font-sans text-white">
      <div className="absolute inset-0">
        <canvas ref={canvasRef} className="block h-full w-full touch-none cursor-grab active:cursor-grabbing" />
      </div>

      {/* ---------- 左上角：标题与探索进度 ---------- */}
      <div className="pointer-events-none absolute left-2.5 top-3 z-10 w-[202px] sm:left-5 sm:top-5 sm:w-[320px]">
        <div className="pointer-events-auto rounded-2xl border border-amber-200/20 bg-slate-950/65 px-3 py-2.5 shadow-2xl backdrop-blur-md sm:px-4 sm:py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-mono text-[9px] tracking-[0.22em] text-amber-300/85 sm:text-[10px] sm:tracking-[0.28em]">ACMERD WORLD</p>
              <h2 className="mt-0.5 truncate text-base font-semibold tracking-tight sm:text-xl">{isEn ? 'Forbidden City' : '紫禁城 · 寻图记'}</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 transition hover:bg-white/15 hover:text-white"
              aria-label={isEn ? 'Exit game' : '退出游戏'}
              title="Esc"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-[11px] text-white/70">
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3 text-amber-300" />
              {isEn ? `Found ${snap?.discovered ?? 0}/${snap?.totalArtworks ?? 0}` : `已探索 ${snap?.discovered ?? 0}/${snap?.totalArtworks ?? 0}`}
            </span>
            <span className="font-mono text-white/85">{snap?.speed ?? 0} km/h</span>
            <span className="font-mono text-white/60">H {(snap?.altitude ?? 0).toFixed(1)}m</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-400 to-emerald-300 transition-all duration-300"
              style={{ width: `${snap && snap.totalArtworks > 0 ? Math.min(100, (snap.discovered / snap.totalArtworks) * 100) : 0}%` }}
            />
          </div>
          {snap && snap.totalTextures > 0 && snap.loadedTextures < snap.totalTextures && (
            <p className="mt-1.5 text-[10px] text-sky-200/70">
              {isEn ? `Loading textures ${snap.loadedTextures}/${snap.totalTextures}` : `单图贴图加载中 ${snap.loadedTextures}/${snap.totalTextures}…`}
            </p>
          )}
        </div>

        {/* 移动端顶部小功能按钮 */}
        <div className="pointer-events-auto mt-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={cycleLightingUI}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-[11px] font-medium text-amber-100 backdrop-blur-md hover:bg-slate-900/80"
          >
            <LightIcon className="h-3.5 w-3.5" />
            {curLight.label}
          </button>
          <button
            type="button"
            onClick={() => setMinimapOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-[11px] font-medium text-sky-100 backdrop-blur-md hover:bg-slate-900/80"
          >
            <Compass className="h-3.5 w-3.5" />
            {isEn ? 'Map' : '地图'}
          </button>
          <button
            type="button"
            onClick={() => setTeleportOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-[11px] font-medium text-sky-100 backdrop-blur-md hover:bg-slate-900/80"
          >
            <MapPin className="h-3.5 w-3.5" />
            {isEn ? 'Teleport' : '传送'}
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-white/80 backdrop-blur-md hover:bg-slate-900/80"
            title={isEn ? 'Controls' : '操作说明'}
          >
            <HelpCircle className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.toggleMute()}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-slate-950/65 text-white/80 backdrop-blur-md hover:bg-slate-900/80"
            title={isEn ? 'Sound' : '音效开关'}
          >
            {snap?.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* ---------- 顶部中央罗盘 ---------- */}
      <div className="pointer-events-none absolute left-1/2 top-4 z-10 hidden -translate-x-1/2 items-center gap-3 rounded-full border border-white/15 bg-slate-950/60 px-4 py-1.5 backdrop-blur-md md:flex">
        <Compass className="h-3.5 w-3.5 text-amber-300" style={{ transform: `rotate(${compassDeg}deg)` }} />
        <span className="font-mono text-[11px] tracking-[0.2em] text-white/80">
          {Math.abs(snap?.heading ? ((180 - ((snap.heading * 180) / Math.PI) % 360) + 360) % 360 : 180).toFixed(0)}°
        </span>
        <span className="text-[11px] text-white/50">
          {snap?.autoFollow ? (isEn ? 'Follow cam' : '跟随镜头') : (isEn ? 'Free cam' : '自由镜头')}
        </span>
      </div>

      {/* ---------- 右上角：小地图与桌面工具条 ---------- */}
      <div className="absolute right-3 top-3 z-10 flex flex-col items-end gap-2 sm:right-5 sm:top-5">
        {minimapOpen && (
          <div className="overflow-hidden rounded-2xl border border-white/15 bg-slate-950/75 shadow-2xl backdrop-blur-md">
            <div className="flex items-center justify-between px-3 pt-2 text-[10px] text-white/55">
              <span>{isEn ? 'PALACE MAP' : '紫禁城舆图'}</span>
              <span className="font-mono">{snap ? `${snap.x.toFixed(0)}, ${snap.z.toFixed(0)}` : ''}</span>
            </div>
            <canvas ref={minimapRef} width={190} height={190} className="block h-[124px] w-[124px] sm:h-[190px] sm:w-[190px]" />
            <div className="flex items-center justify-between gap-2 px-3 pb-2 text-[10px] text-white/60">
              <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-sm bg-amber-400" />A+</span>
              <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sky-400" />{isEn ? 'Single' : '单图'}</span>
              <span className="inline-flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-emerald-400" />{isEn ? 'Found' : '已探索'}</span>
            </div>
          </div>
        )}

        {teleportOpen && (
          <div className="max-h-[42vh] w-[210px] overflow-y-auto rounded-2xl border border-amber-200/20 bg-slate-950/85 p-2 shadow-2xl backdrop-blur-md">
            <p className="px-2 pb-1.5 pt-1 text-[11px] font-medium text-amber-200">{isEn ? 'Teleport to landmark' : '瞬移到地标'}</p>
            <div className="grid grid-cols-1 gap-1">
              {landmarks.map((lm) => (
                <button
                  key={lm.id}
                  type="button"
                  onClick={() => {
                    engineRef.current?.teleport(lm.id)
                    setTeleportOpen(false)
                  }}
                  className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-white/80 transition hover:bg-amber-400/15 hover:text-amber-100"
                >
                  <span>{lm.label}</span>
                  <MapPin className="h-3 w-3 text-amber-300/60" />
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="hidden flex-wrap justify-end gap-1.5 sm:flex">
          <button
            type="button"
            onClick={() => engineRef.current?.rerollArtworks()}
            className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/65 px-2.5 py-1.5 text-[11px] text-sky-100 backdrop-blur-md hover:bg-sky-500/20"
            title={isEn ? 'Shuffle single image positions' : '随机重排单图位置'}
          >
            <Shuffle className="h-3.5 w-3.5" />
            {isEn ? 'Shuffle' : '换批位置'}
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.toggleAutoFollow()}
            className={cn(
              'inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] backdrop-blur-md transition',
              snap?.autoFollow ? 'border-white/15 bg-slate-950/65 text-white/75' : 'border-amber-300/40 bg-amber-400/15 text-amber-100',
            )}
            title="快捷键 V"
          >
            {isEn ? 'Camera: ' : '镜头:'}
            {snap?.autoFollow ? (isEn ? 'Follow' : '跟随') : isEn ? 'Free' : '自由'}
          </button>
          <button
            type="button"
            onClick={() => setShowTouchPad((v) => !v)}
            className={cn(
              'inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] backdrop-blur-md transition',
              showTouchPad ? 'border-sky-300/40 bg-sky-400/15 text-sky-100' : 'border-white/15 bg-slate-950/65 text-white/70',
            )}
            title="显示/隐藏虚拟摇杆"
          >
            <Gamepad2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* ---------- 提示 Toast ---------- */}
      {discoverToast && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full border border-amber-300/40 bg-amber-400/15 px-5 py-2 text-xs font-semibold text-amber-100 shadow-[0_0_40px_rgba(251,191,36,0.25)] backdrop-blur-md sm:top-16 sm:text-sm">
          {discoverToast}
        </div>
      )}
      {notice && (
        <div className="pointer-events-none absolute left-1/2 top-32 z-20 -translate-x-1/2 rounded-full border border-sky-300/30 bg-slate-950/80 px-4 py-1.5 text-xs text-sky-100 backdrop-blur-md">
          {notice}
        </div>
      )}

      {/* ---------- 靠近作品交互提示 ---------- */}
      {snap?.nearby && !activeArtwork && (
        <div className="pointer-events-auto absolute bottom-[132px] left-1/2 z-20 -translate-x-1/2 sm:bottom-[118px]">
          <button
            type="button"
            onClick={() => engineRef.current?.openNearby()}
            className="flex items-center gap-3 rounded-2xl border border-amber-300/45 bg-slate-950/85 px-4 py-2.5 text-left shadow-[0_0_36px_rgba(251,191,36,0.25)] backdrop-blur-md transition hover:scale-[1.03] hover:bg-slate-900/95"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/20 font-mono text-xs font-bold text-amber-200">
              E
            </span>
            <span>
              <span className="block max-w-[210px] truncate text-xs font-semibold text-white sm:max-w-xs sm:text-sm">
                {snap.nearby.kind === 'aplus' ? 'A+ 无缝长卷 · ' : ''}{snap.nearby.subtitle}
              </span>
              <span className="block text-[11px] text-amber-200/80">{isEn ? 'Click or press E to view artwork' : '点击或按 E 查看完整作品'}</span>
            </span>
          </button>
        </div>
      )}

      {/* ---------- 底部模式切换坞 ---------- */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 w-full max-w-[620px] -translate-x-1/2 px-3 sm:bottom-5">
        <div className="pointer-events-auto grid grid-cols-4 gap-2 rounded-3xl border border-white/15 bg-slate-950/75 p-2 shadow-2xl backdrop-blur-xl">
          {modes.map((m) => {
            const active = snap?.mode === m.id
            const Icon = m.Icon
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={cn(
                  'group relative flex flex-col items-center rounded-2xl border px-2 py-2.5 transition-all sm:py-3',
                  active
                    ? 'border-amber-300/70 bg-gradient-to-b from-amber-400/25 to-amber-500/10 text-amber-100 shadow-[0_0_28px_rgba(251,191,36,0.25)]'
                    : 'border-white/10 bg-white/[0.04] text-white/75 hover:border-sky-300/40 hover:bg-sky-400/10 hover:text-white',
                )}
              >
                <span className="absolute left-2 top-1.5 font-mono text-[10px] text-white/35 group-hover:text-white/60">{m.key}</span>
                <Icon className={cn('h-5 w-5 sm:h-6 sm:w-6', active ? 'text-amber-200' : 'text-sky-200/80')} />
                <span className="mt-1 text-xs font-semibold sm:text-sm">{m.label}</span>
                <span className="hidden text-[10px] text-white/45 sm:block">{m.hint}</span>
              </button>
            )
          })}
        </div>
        <p className="mt-2 hidden text-center text-[11px] text-white/55 drop-shadow sm:block">
          {isEn
            ? 'WASD move · Space jump (hold higher / double-tap mid-air to fly) · F fly · Shift boost · C descend in fly · Drag to orbit · Scroll zoom · 1-4 modes · E view'
            : 'WASD 移动 · Space 跳跃（按住跳更高） · 下落时双击空格或按 F 起飞 · Shift 冲刺 · 飞行 Space/C 升降 · 拖拽转视角 · 1–4 切模式 · E 看作品'}
        </p>
      </div>

      {/* ---------- 触屏虚拟摇杆与动作键 ---------- */}
      {showTouchPad && (
        <>
          <div
            className="pointer-events-auto absolute bottom-24 left-4 z-20 flex h-32 w-32 touch-none items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/55 backdrop-blur-md sm:bottom-28 sm:left-8"
            onPointerDown={(e) => {
              joystickPointer.current = e.pointerId
              e.currentTarget.setPointerCapture(e.pointerId)
              updateJoystick(e.clientX, e.clientY, e.currentTarget)
            }}
            onPointerMove={(e) => {
              if (joystickPointer.current !== e.pointerId) return
              updateJoystick(e.clientX, e.clientY, e.currentTarget)
            }}
            onPointerUp={(e) => {
              if (joystickPointer.current !== e.pointerId) return
              joystickPointer.current = null
              setKnob({ x: 0, y: 0 })
              engineRef.current?.setJoystick(0, 0)
            }}
            onPointerCancel={() => {
              joystickPointer.current = null
              setKnob({ x: 0, y: 0 })
              engineRef.current?.setJoystick(0, 0)
            }}
            onLostPointerCapture={() => {
              if (joystickPointer.current === null) return
              joystickPointer.current = null
              setKnob({ x: 0, y: 0 })
              engineRef.current?.setJoystick(0, 0)
            }}
          >
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full border border-amber-200/50 bg-amber-400/35 shadow-lg"
              style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
            >
              <div className="h-3 w-3 rounded-full bg-amber-100" />
            </div>
          </div>

          <div className="pointer-events-auto absolute bottom-24 right-4 z-20 flex flex-col items-end gap-2 sm:bottom-28 sm:right-8">
            <div className="flex gap-2">
              <button
                type="button"
                onPointerDown={() => engineRef.current?.setTouchAction('boost', true)}
                onPointerUp={() => engineRef.current?.setTouchAction('boost', false)}
                onPointerLeave={() => engineRef.current?.setTouchAction('boost', false)}
                onPointerCancel={() => engineRef.current?.setTouchAction('boost', false)}
                onContextMenu={(e) => e.preventDefault()}
                className="h-12 w-14 touch-none rounded-2xl border border-sky-300/40 bg-sky-500/25 text-xs font-bold text-sky-100 backdrop-blur-md active:bg-sky-400/50"
              >
                {isEn ? 'BOOST' : '加速'}
              </button>
              {snap?.mode === 'fly' && (
                <button
                  type="button"
                  onPointerDown={() => engineRef.current?.setTouchAction('down', true)}
                  onPointerUp={() => engineRef.current?.setTouchAction('down', false)}
                  onPointerLeave={() => engineRef.current?.setTouchAction('down', false)}
                  onPointerCancel={() => engineRef.current?.setTouchAction('down', false)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="h-12 w-14 touch-none rounded-2xl border border-violet-300/40 bg-violet-500/25 text-xs font-bold text-violet-100 backdrop-blur-md active:bg-violet-400/50"
                >
                  {isEn ? 'DOWN' : '下降'}
                </button>
              )}
            </div>
            <button
              type="button"
              onPointerDown={() => engineRef.current?.setTouchAction('jump', true)}
              onPointerUp={() => engineRef.current?.setTouchAction('jump', false)}
              onPointerLeave={() => engineRef.current?.setTouchAction('jump', false)}
              onPointerCancel={() => engineRef.current?.setTouchAction('jump', false)}
              onContextMenu={(e) => e.preventDefault()}
              className="flex h-16 w-20 touch-none items-center justify-center rounded-2xl border border-amber-300/50 bg-amber-400/30 text-sm font-bold text-amber-100 backdrop-blur-md active:bg-amber-400/60"
            >
              {snap?.mode === 'fly' ? (isEn ? 'UP' : '上升') : (isEn ? 'JUMP' : '跳跃')}
            </button>
          </div>
        </>
      )}

      {/* ---------- 作品详情弹窗（A+ 零间距竖向拼接） ---------- */}
      {activeArtwork && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-6"
          onClick={() => setActiveArtwork(null)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-white/15 bg-[#0e1526] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={cn(
                    'rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider',
                    activeArtwork.kind === 'aplus' ? 'bg-amber-400/20 text-amber-200' : 'bg-sky-400/20 text-sky-200',
                  )}>
                    {activeArtwork.kind === 'aplus' ? (isEn ? 'A+ SEAMLESS SCROLL' : 'A+ 无缝长卷') : (isEn ? 'SINGLE IMAGE' : '单图作品')}
                  </span>
                  <span className="truncate text-xs text-white/50">{activeArtwork.subtitle}</span>
                </div>
                <h3 className="mt-1 truncate text-lg font-semibold text-white">{activeArtwork.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveArtwork(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-white/80 hover:bg-white/15"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto bg-black/50 p-4 sm:p-6">
              {activeArtwork.kind === 'main' ? (
                <img
                  src={activeArtwork.urls[0]}
                  alt={activeArtwork.title}
                  className="mx-auto max-h-[66vh] w-auto max-w-full rounded-lg shadow-lg"
                />
              ) : (
                <div className="mx-auto max-w-[860px]">
                  <p className="mb-3 text-center text-xs text-amber-200/80">
                    {isEn ? `${activeArtwork.urls.length} slices stitched seamlessly (zero gap)` : `${activeArtwork.urls.length} 张 A+ 图零间距竖向无缝拼接预览`}
                  </p>
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      width: '100%',
                      lineHeight: 0,
                      fontSize: 0,
                    }}
                  >
                    {activeArtwork.urls.map((u, i) => (
                      <img
                        key={`${u}-${i}`}
                        src={u}
                        alt=""
                        loading={i < 2 ? 'eager' : 'lazy'}
                        style={{
                          display: 'block',
                          width: '100%',
                          height: 'auto',
                          margin: 0,
                          padding: 0,
                          border: 0,
                          verticalAlign: 'top',
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => engineRef.current?.openAdjacent(-1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  {isEn ? 'Prev' : '上一幅'}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.openAdjacent(1)}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white/80 hover:bg-white/10"
                >
                  {isEn ? 'Next' : '下一幅'}
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  to={`/asset/${activeArtwork.slug}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-amber-300"
                >
                  {isEn ? 'Open asset page' : '进入作品详情页'}
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => setActiveArtwork(null)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs text-white hover:bg-white/10"
                >
                  {isEn ? 'Keep exploring' : '继续探索'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- 操作帮助弹窗 ---------- */}
      {helpOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setHelpOpen(false)}>
          <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-[#0e1526] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">{isEn ? 'How to play' : '游戏操作指南'}</h3>
              <button type="button" onClick={() => setHelpOpen(false)} className="text-white/60 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 space-y-2.5 text-xs leading-relaxed text-white/80 sm:text-sm">
              <p><span className="font-mono text-amber-200">W A S D / 方向键</span>：移动 / 驾驶（开车与摩托 W/S 油门倒车、A/D 转向）</p>
              <p><span className="font-mono text-amber-200">Space</span>：跑步跳跃（轻点小跳、按住大跳）；飞行按住上升；<b>下落过程中连按两下 Space 或按 F</b> 起飞（上升/地面连跳绝不会误触飞行）</p>
              <p><span className="font-mono text-amber-200">C</span>：飞行下降 · <span className="font-mono text-amber-200">Shift</span>：冲刺 / 飞行加速 / 氮气 · 飞行时镜头朝下按 W 会顺着视线俯冲</p>
              <p><span className="font-mono text-amber-200">1 / 2 / 3 / 4</span>：切换 跑步 / 飞行 / 开车 / 摩托</p>
              <p><span className="font-mono text-amber-200">鼠标左/右键拖拽</span>：任意旋转相机角度 · <span className="font-mono text-amber-200">滚轮 / 双指捏合</span>：缩放距离 · <span className="font-mono text-amber-200">Q / R</span>：键盘转镜头</p>
              <p><span className="font-mono text-amber-200">V</span>：切换 自动跟随镜头 / 完全自由视角 · <span className="font-mono text-amber-200">E</span> 或直接点击相框：查看作品大图</p>
              <p><span className="font-mono text-amber-200">L</span>：切换 白昼 / 黄昏 / 上元灯会 · <span className="font-mono text-amber-200">M</span>：静音 · <span className="font-mono text-amber-200">Esc</span>：退出游戏</p>
              <div className="mt-3 rounded-2xl border border-amber-300/20 bg-amber-400/5 p-3 text-xs text-amber-100/90">
                玩法小贴士：金色方块标记是 <b>A+ 无缝竖拼长卷巨幕</b>，蓝色圆点是散落在庭院、长街、殿内和浮空仙岛上的单图。试着开摩托冲上金色坡道，或者飞到三大殿金顶与浮空仙岛看看！
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------- 初始加载遮罩 ---------- */}
      {(!dataReady || fatal) && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-gradient-to-b from-[#0b1224] via-[#121a33] to-[#1d1630] p-6">
          <div className="w-full max-w-md text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl border border-amber-300/30 bg-amber-400/10 text-4xl shadow-[0_0_50px_rgba(251,191,36,0.2)]">
              🐸
            </div>
            <p className="font-mono text-xs tracking-[0.32em] text-amber-300/80">ACMERD WORLD · 3D</p>
            <h2 className="mt-2 text-2xl font-semibold text-white">{isEn ? 'Forbidden City Quest' : '紫禁城 · 寻图记'}</h2>
            {fatal ? (
              <>
                <p className="mt-5 text-sm leading-relaxed text-rose-200/90">{fatal}</p>
                <button type="button" onClick={onClose} className="mt-6 rounded-2xl bg-white/10 px-6 py-3 text-sm text-white hover:bg-white/15">
                  {isEn ? 'Back' : '返回年度页'}
                </button>
              </>
            ) : (
              <>
                <div className="mt-7 h-2 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-amber-300 via-yellow-300 to-sky-300 transition-all duration-500" style={{ width: `${Math.max(6, progress.pct)}%` }} />
                </div>
                <p className="mt-3 text-xs text-white/65">{progress.text}</p>
                <p className="mt-6 text-[11px] leading-relaxed text-white/40">
                  {isEn ? 'Minecraft-style Forbidden City · Naiwa character · Single images & seamless A+ scrolls' : 'Minecraft 风故宫大世界 · 奶蛙角色控制 · 单图散布寻宝 · A+ 无缝竖拼长卷'}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}
