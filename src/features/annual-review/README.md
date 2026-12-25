# 年度总结（临时活动页）— 一键移除说明

临时功能，全部代码集中在本目录，不涉及数据库迁移 / schema；仅复用现有 `site_settings` KV 存一条勾选记录。
球体上的每件作品直接链接站内既有作品页 `/asset/{slug}`，不新建作品页。

## 文件清单

| 文件 | 作用 |
| --- | --- |
| `config.ts` | 唯一配置源：开关 `ANNUAL_REVIEW_ENABLED`、路由 `/annual`、横幅图床路径、zh/en 文案、`site_settings` key |
| `useAnnualReviewText.ts` | 跟随界面语言的文案 hook（不写全局 i18n 字典） |
| `AnnualReviewNavLink.tsx` | 桌面顶栏「年度总结」按钮 |
| `AnnualReviewBanner.tsx` | 首页导航栏下方 3:2 横幅（2160×1440 素材；图缺失自动渐变占位；叠加同款流光 + 光标跟随聚光 / 图片放大 / 边框发光等 hover 交互） |
| `AnnualAurora.tsx` | 黑底流光背景组件（`variant="page"` 供 `/annual` 整页、`variant="banner"` 供首页横幅叠加，共用 `index.css` Annual Review 段样式） |
| `AnnualReviewPage.tsx` | `/annual` 页：黑底流光背景 + 首屏模块 + 序章（THE TOOLMAKERS）+ 五幕滚动叙事 + 作品球体 + 视觉进化模块 + 页脚（`overflow-x-clip` 以保证内部 sticky 生效） |
| `ToolmakersPrologue.tsx` + `assets/toolmakers-*.webp` | 序章（首屏年份与 SCENE 01 之间的历史引子，`PROLOGUE / THE NEXT EVOLUTION`）：同源对齐图层 + 羽化蒙版让 4 个进化角色随滚动从左到右一个个从全透明淡入显现（未出现完全透明无剪影，不切断长矛杆），末角色完全显示后漫画气泡弹出；4 段文字节拍（人类与工具共同进化 → 过去一年加速：3月 OpenClaw / 7月 Chat→Work / 12月边界模糊 → 镜头转向自己的学习进化，收束金句「工具会迭代，使用工具的人也需要进化。」）后交棒 SCENE 01；`prefers-reduced-motion` 静态全文。**单独去掉方式：删本文件与两张 webp + 移除 `AnnualReviewPage.tsx` 中 `ToolmakersPrologue` lazy 声明与 `<Suspense>` 块** |
| `AnnualNarrative.tsx` / `narrativeCopy.ts` | 五幕滚动叙事（首屏下方、球体上方；单独去掉方式：删这两个文件 + 移除 `AnnualReviewPage.tsx` 里 `AnnualNarrative` lazy 声明与 `<Suspense>…</Suspense>` 块） |
| `evolution/` 子目录 | 作品球体下方的 **02 / VISUAL EVOLUTION（视觉表达的进化）** 模块：01 过去/现在对比拉开 + 滚动增长 +77.4% + 磨砂玻璃评估弹窗；02 从随意到标准化（三阶段滚动视差 + Before/After 对照卡）；03 工作流程对比（过去折线路径 vs 现在直线路径滚动点亮 + 核心概念横幅）；收束视觉矩阵 + 金句。**单独去掉方式：删除 `evolution/` 目录 + 删掉 `AnnualReviewPage.tsx` 里的 `VisualEvolutionSection` lazy 声明、`fallbackCovers` memo 与对应 `<Suspense>` 块**。 |
| `YearGlassHero.tsx` | 首屏模块：玻璃质感 3D 年份字（正面 2026 / 背面 2027，拖拽旋转 + 惯性阻尼 + 自动自转）+ 每 2 秒上下滚动切换的标题（2026年度报告 ⇄ 2027年度计划） |
| `assets/helvetiker_bold.typeface.json` | 3D 数字用的 three.js 字体（离线随包构建，不依赖外网） |
| `ArtworkSphere.tsx` | Three.js + React Three Fiber 球体（封面铺球面 / 按数量自适应划分网格 / 拖动旋转 + 惯性 / 点击进作品页；**左键按住不动 3 秒 → 倒计时进度环 → 球面炸开 → 展开作品墙**，也可点底部「立即炸开」按钮；无 WebGL 降级为作品链接列表；收回时 explodeRef 用 1.6s 反向插值回 0，球片飞回拼合） |
| `SphereHandsBackdrop.tsx` | 球体背景角色层（`assets/naiwa-cradle.webp` 透明底抠图，奶娃高头低手托举球体）：WebGL 画布之下、pointer-events 穿透；按球体像素圆心/半径动态摆位（掌心在两侧约 ±1.42R 对应标注红框、头顶探出球顶上方露出整张脸）；随滚动在球体出现之后才渐显（p 0.36→0.92）；状态纯函数于 explodeRef——炸开时缩小、下沉、模糊、变透明远去，收回时反向缩小渐隐的逆过程（从小放大回原尺寸 + 渐显 + 去模糊）形成闭环 |
| `ArtworkWall.tsx` | 作品墙：读取后台勾选资产集内每件已发布资产的所有图片（扁平展示，非封面），5 列（窄屏 4 列）上下无限滚动、奇偶列反向、悬停列暂停、**无深色底盒/无边框/无卡片边框，嵌套双层 alpha mask 四向（上下左右）自然渐隐**、按图片 natural 宽高比自适应卡片高度（0.62–1.75 收敛）+ `object-cover` 不留空白；Esc / 右上角按钮收起回球体；点击卡片进 `/asset/{slug}`。对应 `site_settings` key：`annual_review_wall_collection_ids`（后台保存需 Worker 白名单支持） |
| `AdminAnnualWallCard.tsx` | 后台仪表盘「年度总结 · 作品墙资产集」勾选卡（列 `collections` 全部资产集及已发布资产数，保存 UUID 列表到 `annual_review_wall_collection_ids`） |
| `api.ts` | 球体数据源（读 `site_settings.annual_review_asset_slugs`，未勾选回落最新已发布）、后台候选列表与保存 |
| `AdminAnnualReviewCard.tsx` | 后台仪表盘「年度总结 · 球体展示作品」勾选卡 |
| `README.md` | 本文件 |

## 新增依赖（移除后可一并卸载）

- 运行时：`three`、`@react-three/fiber`
- 开发：`@types/three`

它们仅供本目录使用（three 只在 `/annual` 懒加载 chunk 中）；移除时执行
`npm uninstall three @react-three/fiber && npm uninstall -D @types/three` 可彻底清理。

### `evolution/` 自定义配置速查（`evolution/config.ts`）

- **真实对比图**：`VISUAL_BEFORE_IMAGES` / `VISUAL_AFTER_IMAGES` 填图床相对路径（`assets/...` 或 `branding/...`，自动走 `/api/img` 代理）或完整 URL；留空则自动用站内已发布作品封面。
- **评估分数与维度权重**：`VISUAL_SCORES`（past/current）与 `VISUAL_DIMENSIONS`；修改分数后大数字、弹窗百分比与公式会自动重算一致。
- **真实效率数字**：`EFFICIENCY_METRICS` 默认 `[]`（不编造效率数据，只展示流程对比）；填入 `{ value, label }` 后自动显示指标卡。

## 移除步骤

### 方式 A：只隐藏（改 1 行，立即生效，代码保留）

把 `config.ts` 里的 `ANNUAL_REVIEW_ENABLED` 改为 `false`，重新构建部署：
导航按钮、横幅、移动端底部入口、后台选品卡同时消失（共用同一个开关）。
注意：`/annual` 路由仍注册（`AnnualReviewPage` 的 `dark` 根节点样式仍生效），彻底移除请走方式 B。

### 方式 B：彻底移除

1. 删除目录：`src/features/annual-review/`
2. `src/components/layout/AppShell.tsx` 撤销引用：
   - `import { ... } from '@/features/annual-review'`
   - `react-router-dom` 的 `useLocation` 导入（若不再使用）
   - `const annualText = useAnnualReviewText()`
   - `const { pathname } = useLocation()` 与 `annualPageActive` 常量
   - 桌面 nav 中的 `{ANNUAL_REVIEW_ENABLED && <AnnualReviewNavLink />}`
   - `</header>` 之后的 `{ANNUAL_REVIEW_ENABLED && <AnnualReviewBanner />}`
   - 移动端底部 nav 数组中的 `...(ANNUAL_REVIEW_ENABLED ? [...] : []),` 一项
   - `<header>` 恢复原 `className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur"`（去掉 `ref` 与 `onMouseEnter/onMouseLeave/onFocusCapture/onBlurCapture` 条件 props）及 `</header>` 后的 `{annualPageActive && !annualNavOpen && (...)}` 唤出热区块
   - `<header>` 上的顶栏折叠 hooks 块（`annualNavOpen` / `annualHeaderRef` / `annualHideTimerRef` 及其函数与 `useEffect`）
   - 移动端底部 `<nav>` / `<footer>` 上的 `cn(..., annualPageActive && '...')` 暗色条件类
   - `lucide-react` 的 `Sparkles`、`ChevronDown` 图标导入（若不再使用）及 `react` 的 `useRef` 导入（若不再使用）
3. `src/App.tsx` 撤销引用：
   - `import { ANNUAL_REVIEW_PATH } from '@/features/annual-review/config'`
   - `const AnnualReviewPage = lazy(...)` 一行
   - `<Route path={ANNUAL_REVIEW_PATH} element={<AnnualReviewPage />} />` 一行
4. `src/index.css` 删除末尾 `Annual Review（/annual 临时活动页）— 黑底流光背景` 整段样式（`.annual-page` / `.annual-aurora*` / `annual-*` keyframes）
5. `src/routes/pages/admin/AdminDashboardPage.tsx` 撤销引用：
   - `import { AdminAnnualReviewCard, ANNUAL_REVIEW_ENABLED } from '@/features/annual-review'`
   - `{ANNUAL_REVIEW_ENABLED && <AdminAnnualReviewCard />}` 一行
6. `worker/index.ts` 撤销 `annual_review_asset_slugs` 相关代码（可选，留着无害）：
   - `SETTING_KEYS` 里的 `'annual_review_asset_slugs'`
   - `STRING_KEYS` / `STRING_ALLOW_EMPTY` / `STRING_MAX` 里的同名 key
   - PATCH 校验分支里的 `if (k === 'annual_review_asset_slugs' ...)` 块及 `ANNUAL_SLUG_RE` / `ANNUAL_SLUGS_MAX` 常量
   - 重新部署 Worker
7. `package.json` 卸载依赖：`npm uninstall three @react-three/fiber && npm uninstall -D @types/three`
8. 数据清理（可选）：
   - Supabase SQL Editor：`delete from site_settings where key = 'annual_review_asset_slugs';`
   - GitHub 图床仓删除 `branding/annual-review-2026-2160x1440.jpg`

> 注：`site_settings` 的 select 是 0011 既有 grant（anon 可读），无需回滚任何迁移。

## 首屏模块（YearGlassHero）说明

- **3D 玻璃年份字**：Three.js + React Three Fiber；字体来自 `assets/helvetiker_bold.typeface.json`，
  自定义程序化影棚环境贴图（不联网加载 HDR）。正面字「2026」、背面字「2027」装在同一旋转组里，
  `cos(rotY)` 跨过 0 时切换显示哪一面（转向背面即自动变成 2027）。
  玻璃观感 = 半透明体积层 + 金属白加色高光层（不依赖 `transmission`，各 GPU / 无头环境表现一致）。
- **交互**：水平拖拽改 Y 角（灵敏度 `DRAG_YAW`），垂直拖拽轻微俯仰；松手后按甩动速度惯性滑行，
  再逐渐回落到自动自转速度 `AUTO_SPIN_SPEED`（约 18 秒/圈）；不拖拽时也一直自转。
  支持键盘 ←/→ 旋转；`prefers-reduced-motion` 时不做自动自转（仍可拖拽）。
- **滚动标题**：每 2 秒（`TITLE_TOGGLE_MS`）在「2026年度报告」与「2027年度计划」间切换；
  只有末位数字（6/7）和「报告/计划」两个槽位上下滑动（`translate3d(0, ∓50%)` + 720ms 缓动 + 上下渐隐遮罩），
  「202」「年度」保持不动。文案与拆分片段在 `config.ts` 的 `heroTitle*` 字段（zh/en）。
- **黑底流光背景**：`AnnualAurora.tsx`（3 团模糊辉光 + 3 条宽光带 + 2 条细亮流光丝），
  样式全部在 `index.css` 的 Annual Review 段（`.annual-aurora--banner` 为横幅小容器覆盖样式）；
  `/annual` 路由下顶栏 / 移动底栏 / 页脚同步切到暗色（`annualPageActive`）。
- **`/annual` 顶栏自动折叠**：仅该路由顶栏脱离文档流（`fixed` + `translate-y`）默认收起；
  光标进入页面顶部 28px 区域滑出，移出顶栏下方 12px 后 450ms 自动收起；键盘 Tab 聚焦顶栏亦展开；
  触屏点击顶部小提示胶囊展开、滚动页面自动收起。移动端底部导航保留常驻（无 hover 光标的兜底）。
- **首页横幅 hover**：在横幅图上叠加 `AnnualAurora variant="banner"`（容器带 `isolate` 保证 screen 混合在卡片内），
  鼠标移动写入 `--spot-x`/`--spot-y` 驱动 `.annual-banner-spotlight` 跟随聚光，另有图片 `scale(1.03)`、
  流光提亮、边框/阴影发光与 CTA 箭头位移。

## 横幅素材接入

把 2160×1440（3:2）的图片以 `branding/annual-review-2026-2160x1440.jpg` 路径上传到
GitHub 图床仓 `acmerd-2nd/-Photo-Acmerd-Image-Manager`（分支 `main`）即可，页面会自动通过
`/api/img/branding/...` 同源代理加载（无需改代码 / 重新部署）。未上传时显示同比例渐变占位。

## 球体作品数据

- 后台 `/admin` 仪表盘 →「年度总结 · 球体展示作品」卡：勾选已发布且带封面的作品 → 保存 →
  `PATCH /api/admin/settings` 写入 `site_settings.annual_review_asset_slugs`（JSON 字符串数组，≤60 件）。
- 未勾选（或该行缺失 / 清空）→ 球体自动取最新已发布且带封面的作品（最多 60 件）。
- 封面 URL 走 `imageSrcOf(..., THUMB_COVER)`，与前台卡片同一出口。
- 球面按作品数量自适应划分纬带 × 经向列（每格贴合球面、近似 4:3），数量变化自动重排。
