import { Suspense, lazy, useState } from 'react'
import { Gamepad2, ArrowUpRight } from 'lucide-react'
import { useLocale } from '@/i18n'
import frogPosterUrl from './game/assets/frog-portal-poster.webp'

// 点击或悬停预取时才加载 3D 游戏分包（Three.js 与引擎代码不进年度页初始包）
const AnnualGame = lazy(() => import('./game/AnnualGame').then((m) => ({ default: m.AnnualGame })))

function PixelForbiddenSkyline() {
  return (
    <svg viewBox="0 0 760 340" className="h-full w-full" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id="pg-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0f1730" />
          <stop offset="55%" stopColor="#2a2350" />
          <stop offset="100%" stopColor="#9a4d4f" />
        </linearGradient>
        <linearGradient id="pg-roof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f8cf5b" />
          <stop offset="100%" stopColor="#b87912" />
        </linearGradient>
        <linearGradient id="pg-wall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#b92d29" />
          <stop offset="100%" stopColor="#6e1719" />
        </linearGradient>
      </defs>
      <rect width="760" height="340" fill="url(#pg-sky)" />
      {/* 像素星星 */}
      {[
        [60, 34], [140, 62], [228, 26], [318, 52], [410, 22], [512, 48], [620, 30], [704, 66], [650, 104], [92, 98], [260, 84],
      ].map(([x, y], i) => (
        <rect key={i} x={x} y={y} width={i % 3 === 0 ? 5 : 3} height={i % 3 === 0 ? 5 : 3} fill="#fde68a" opacity={0.55 + (i % 3) * 0.15} />
      ))}
      {/* 月亮 */}
      <rect x="604" y="38" width="38" height="38" fill="#fde68a" opacity="0.9" />
      <rect x="612" y="30" width="38" height="38" fill="#2a2350" />

      {/* 远景重檐殿顶群 */}
      <g opacity="0.85">
        <polygon points="30,190 95,150 160,190" fill="url(#pg-roof)" />
        <polygon points="40,182 95,146 150,182" fill="url(#pg-roof)" />
        <rect x="48" y="190" width="94" height="48" fill="url(#pg-wall)" />
        <rect x="48" y="204" width="94" height="6" fill="#e2b13c" opacity="0.6" />

        <polygon points="590,184 670,138 750,184" fill="url(#pg-roof)" />
        <rect x="606" y="184" width="128" height="54" fill="url(#pg-wall)" />
      </g>

      {/* 中央大殿：三层汉白玉台基 + 重檐庑殿顶 */}
      <rect x="238" y="294" width="284" height="12" fill="#e5e0d5" />
      <rect x="252" y="284" width="256" height="10" fill="#d3cdc0" />
      <rect x="266" y="274" width="228" height="10" fill="#ebe7de" />
      <rect x="284" y="218" width="192" height="56" fill="url(#pg-wall)" />
      {[292, 318, 344, 386, 412, 438].map((x) => (
        <rect key={x} x={x} y={218} width="9" height="56" fill="#d43b34" />
      ))}
      <rect x="354" y="234" width="52" height="40" fill="#2c1515" />
      <rect x="354" y="234" width="52" height="5" fill="#e2b13c" />
      {/* 下檐 */}
      <polygon points="248,218 304,182 456,182 512,218" fill="url(#pg-roof)" />
      <rect x="248" y="214" width="264" height="6" fill="#f8cf5b" />
      {/* 中层斗拱 */}
      <rect x="296" y="166" width="168" height="18" fill="#9c2420" />
      {/* 上檐大屋顶 */}
      <polygon points="272,166 330,118 430,118 488,166" fill="url(#pg-roof)" />
      <polygon points="300,154 340,124 420,124 460,154" fill="#f4c542" opacity="0.55" />
      <rect x="322" y="112" width="116" height="8" fill="#d9a12e" />
      <rect x="316" y="104" width="12" height="14" fill="#f4c542" />
      <rect x="432" y="104" width="12" height="14" fill="#f4c542" />
      {/* 匾额 */}
      <rect x="356" y="192" width="48" height="12" fill="#1c4d4a" stroke="#e2b13c" strokeWidth="2" />

      {/* 城墙与宫灯 */}
      <rect x="0" y="236" width="760" height="104" fill="#7a1b1d" opacity="0.55" />
      <rect x="0" y="234" width="760" height="6" fill="#d39c27" opacity="0.75" />
      {[46, 186, 574, 714].map((x) => (
        <g key={x}>
          <rect x={x} y="248" width="4" height="44" fill="#2b1810" />
          <rect x={x - 8} y="254" width="20" height="24" fill="#ff4d2e" />
          <rect x={x - 5} y="250" width="14" height="4" fill="#f4c542" />
          <rect x={x - 5} y="278" width="14" height="4" fill="#f4c542" />
        </g>
      ))}
      {/* 前景像素广场砖 */}
      <rect x="0" y="306" width="760" height="34" fill="#181c30" />
      {[0, 40, 80, 120, 160, 200, 240, 280, 320, 360, 400, 440, 480, 520, 560, 600, 640, 680, 720].map((x) => (
        <rect key={x} x={x} y="306" width="2" height="34" fill="#232a45" />
      ))}
    </svg>
  )
}

export function GamePortalSection() {
  const { locale } = useLocale()
  const isEn = locale === 'en'
  const [open, setOpen] = useState(false)
  const [preloaded, setPreloaded] = useState(false)

  const preloadGame = () => {
    if (preloaded) return
    setPreloaded(true)
    void import('./game/AnnualGame')
  }

  const enterGame = () => {
    preloadGame()
    setOpen(true)
  }

  return (
    <section className="relative z-10 mx-auto mt-10 w-full max-w-6xl px-4 pb-16 sm:mt-14 sm:px-6 sm:pb-24" aria-label="故宫寻图 3D 小游戏入口">
      <div
        role="button"
        tabIndex={0}
        aria-label={isEn ? 'Enter the 3D game world' : '进入 3D 小游戏「我在故宫铺设太阳能板」'}
        onMouseEnter={preloadGame}
        onClick={enterGame}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            enterGame()
          }
        }}
        className="group relative cursor-pointer overflow-hidden rounded-[32px] border border-amber-300/25 bg-[#0d1326] shadow-[0_30px_100px_rgba(0,0,0,0.6)] transition-shadow hover:border-amber-300/45 hover:shadow-[0_30px_110px_rgba(251,191,36,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/60"
      >
        {/* 背景像素故宫天际线 */}
        <div className="pointer-events-none absolute bottom-0 right-0 hidden h-[92%] w-[58%] opacity-95 md:block">
          <PixelForbiddenSkyline />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0d1326] via-[#0d1326]/20 to-transparent" />
        </div>
        <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full bg-amber-400/10 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-0 right-1/4 h-56 w-56 rounded-full bg-sky-400/10 blur-3xl" aria-hidden="true" />

        <div className="relative grid items-center gap-8 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1fr_290px] lg:gap-10">
          <div className="max-w-2xl">
            <p className="mb-3 font-mono text-[10px] tracking-[0.34em] text-amber-200/65 sm:text-xs">EXTRA CHAPTER</p>
            <h3 className="text-3xl font-semibold leading-tight tracking-tight text-white sm:text-5xl">
              {isEn ? 'I Laid ' : '我在故宫铺设'}
              <span className="bg-gradient-to-r from-amber-200 via-yellow-200 to-sky-200 bg-clip-text text-transparent">
                {isEn ? 'Solar Panels' : '太阳能板'}
              </span>
              {isEn ? ' in the Forbidden City' : ''}
            </h3>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                tabIndex={-1}
                onMouseEnter={preloadGame}
                onClick={(e) => { e.stopPropagation(); enterGame() }}
                className="group/btn inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-300 to-amber-400 px-7 py-4 text-base font-bold text-slate-950 shadow-[0_12px_40px_rgba(251,191,36,0.35)] transition hover:scale-[1.03] hover:shadow-[0_16px_52px_rgba(251,191,36,0.5)] active:scale-[0.99]"
              >
                <Gamepad2 className="h-5 w-5 transition-transform group-hover/btn:rotate-12" />
                {isEn ? 'Enter 3D Game World' : '进入「紫禁城 · 寻图记」'}
                <ArrowUpRight className="h-4 w-4 opacity-75 transition-transform group-hover/btn:-translate-y-0.5 group-hover/btn:translate-x-0.5" />
              </button>
            </div>
          </div>

          {/* 奶蛙展示小卡 */}
          <div className="relative mx-auto w-full max-w-[280px] lg:max-w-none">
            <div className="overflow-hidden rounded-3xl border border-amber-300/25 bg-gradient-to-b from-[#1d2544] to-[#141b32] p-3 shadow-2xl">
              <div className="relative overflow-hidden rounded-2xl bg-[#2a3550]">
                <img src={frogPosterUrl} alt="奶蛙角色预览" loading="lazy" className="block aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <span className="absolute left-2.5 top-2.5 rounded-md bg-black/55 px-2 py-1 font-mono text-[10px] tracking-widest text-amber-200 backdrop-blur">
                  PLAYER 01
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between px-1 text-xs">
                <span className="font-semibold text-amber-100">主角：奶蛙</span>
                <span className="font-mono text-[10px] text-emerald-300">● READY</span>
              </div>
            </div>
          </div>
        </div>

        {/* 手机端背景天际线 */}
        <div className="pointer-events-none relative -mt-4 h-32 w-full opacity-90 md:hidden">
          <PixelForbiddenSkyline />
        </div>
      </div>

      {open && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0b1224] text-sm text-amber-100">
              正在装载 3D 游戏引擎…
            </div>
          }
        >
          <AnnualGame onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </section>
  )
}
