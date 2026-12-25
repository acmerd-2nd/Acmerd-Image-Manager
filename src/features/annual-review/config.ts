import type { UiLocale } from '@/i18n'

/**
 * 年度总结（临时活动页）—— 全站唯一配置源。
 *
 * 【快速移除】三种方式，任选其一：
 *   1) 只隐藏：把 ANNUAL_REVIEW_ENABLED 改为 false（导航按钮 / 横幅 / 移动端入口 / 后台选品卡同时消失）。
 *   2) 彻底移除：删除本目录 src/features/annual-review/，并按 README.md 撤销
 *      AppShell.tsx / App.tsx / AdminDashboardPage.tsx / worker/index.ts 中的引用即可。
 *   3) 数据与图床清理（可选）：删除 site_settings 中 annual_review_asset_slugs 行 +
 *      GitHub 图床仓内 ANNUAL_BANNER_GITHUB_PATH 指向的文件。
 */

export const ANNUAL_REVIEW_ENABLED = true

/** 站内年度总结页路由（App.tsx 注册） */
export const ANNUAL_REVIEW_PATH = '/annual'

/** 横幅仅在首页（/ 与 /explore）导航栏下方展示 */
export const ANNUAL_REVIEW_HOME_PATHS = ['/', '/explore']

/**
 * 横幅图片在 GitHub 图床仓内（acmerd-2nd/-Photo-Acmerd-Image-Manager）的相对路径。
 * 必须位于 /api/img 白名单前缀 `branding/` 下（worker 的 IMG_ALLOWED_PREFIXES），
 * 这样才可走同源图片代理（大陆可达）。
 * 目标素材尺寸：2160 × 1440（3:2）。
 */
export const ANNUAL_BANNER_GITHUB_PATH = 'branding/annual-review-2026-2160x1440.jpg'

/** 横幅素材原始尺寸（用于 <img width/height> 与 3:2 容器比例） */
export const ANNUAL_BANNER_WIDTH = 2160
export const ANNUAL_BANNER_HEIGHT = 1440

export const ANNUAL_REVIEW_YEAR = '2026'

/**
 * site_settings KV 中保存「球体展示作品」勾选结果的 key（值为 JSON 字符串数组，元素为作品 slug）。
 * 空串 / 缺失 = 未勾选 → 球体自动取最新已发布且带封面的作品。
 * 写入口：后台 /admin → 年度总结 · 球体作品卡 → Worker PATCH /api/admin/settings。
 */
export const ANNUAL_REVIEW_SETTING_KEY = 'annual_review_asset_slugs'

/** 球体最多展示作品数（与 Worker 校验上限、后台勾选上限一致） */
export const ANNUAL_SPHERE_MAX_WORKS = 60

/** 作品墙：勾选资产集（合集）UUID 数组的 site_settings key（空串/缺失 = 未勾选） */
export const ANNUAL_WALL_COLLECTION_SETTING_KEY = 'annual_review_wall_collection_ids'
/** 作品墙最多勾选资产集个数（与 Worker 校验一致） */
export const ANNUAL_WALL_MAX_COLLECTIONS = 30
/** 长按触发炸开的时长（毫秒）：左键按住不动满此时长 */
export const ANNUAL_WALL_HOLD_MS = 3000
/** 长按判定的最大位移容差（像素）：超出视为拖拽旋转，取消长按 */
export const ANNUAL_WALL_MOVE_TOLERANCE_PX = 10
/** 球体炸开动画时长（毫秒） */
export const ANNUAL_WALL_EXPLODE_MS = 950
/** 收回作品墙时球体与奶蛙反向回聚（缩小渐隐的逆过程：放大渐显）动画时长（毫秒） */
export const ANNUAL_WALL_RETRACT_MS = 1600

export interface AnnualReviewText {
  navLabel: string
  bannerAlt: string
  bannerAria: string
  bannerTitle: string
  bannerSubtitle: string
  bannerCta: string
  /** 首屏 3D 玻璃年份字 + 滚动标题 */
  heroCanvasLabel: string
  heroTitlePrefix: string
  heroTitleDigitReport: string
  heroTitleDigitPlan: string
  heroTitleMiddle: string
  heroTitleWordReport: string
  heroTitleWordPlan: string
  backHome: string
  sphereTitle: string
  sphereCount: string
  sphereLoading: string
  sphereEmpty: string
  sphereLoadFailed: string
  sphereNoWebgl: string
  sphereListLabel: string
  adminTitle: string
  adminDesc: string
  adminSelected: string
  adminDefaultNote: string
  adminSave: string
  adminSaving: string
  adminReset: string
  adminSaved: string
  adminEmpty: string
  adminLimit: string
  adminNeedCover: string
  /** 年度页顶部导航折叠提示（鼠标移至顶部展开 / 触屏点击展开） */
  navPeekHint: string
  /** 作品墙（长按球体炸开） */
  wallHoldHint: string
  wallHoldCancel: string
  wallBurstButton: string
  wallCloseButton: string
  wallAriaLabel: string
  wallBadge: string
  wallEmptyTitle: string
  wallEmptyDesc: string
  adminWallTitle: string
  adminWallDesc: string
  adminWallEmpty: string
  adminWallStatusPublished: string
  adminWallStatusDraft: string
  adminWallStatusArchived: string
}

const TEXTS: Record<UiLocale, AnnualReviewText> = {
  'zh-CN': {
    navLabel: '年度总结',
    bannerAlt: 'AcmerdImage 2026 年度总结',
    bannerAria: '前往 AcmerdImage 2026 年度总结页面',
    bannerTitle: `${ANNUAL_REVIEW_YEAR} 年度总结`,
    bannerSubtitle: '回顾这一年走过的每一帧画面',
    bannerCta: '查看年度总结',
    heroCanvasLabel: '玻璃质感 3D 年份字：可拖拽旋转，正面为 2026，背面为 2027',
    heroTitlePrefix: '202',
    heroTitleDigitReport: '6',
    heroTitleDigitPlan: '7',
    heroTitleMiddle: '年度',
    heroTitleWordReport: '报告',
    heroTitleWordPlan: '计划',
    backHome: '返回首页',
    sphereTitle: '年度作品 · 旋转球体',
    sphereCount: '{n} 件作品',
    sphereLoading: '正在加载作品…',
    sphereEmpty: '暂无可展示的作品（请在后台勾选作品或先发布带封面的作品）',
    sphereLoadFailed: '作品加载失败，请稍后重试',
    sphereNoWebgl: '当前浏览器不支持 3D 展示，以下为作品列表：',
    sphereListLabel: '年度总结作品列表',
    adminTitle: '年度总结 · 球体展示作品',
    adminDesc: '勾选要在 /annual 旋转球体上展示的作品（仅已发布且带封面的作品可选）；不勾选则默认展示最新已发布作品。',
    adminSelected: '已勾选 {n} 件',
    adminDefaultNote: '当前未勾选：球体自动展示最新已发布且带封面的作品。',
    adminSave: '保存选择',
    adminSaving: '保存中…',
    adminReset: '清空选择（恢复默认）',
    adminSaved: '已保存',
    adminEmpty: '暂无已发布且带封面的作品。',
    adminLimit: '最多只能勾选 {n} 件作品',
    adminNeedCover: '仅已发布且带封面的作品可在球体展示',
    navPeekHint: '移至顶部展开导航',
    wallHoldHint: '按住左键不动 3 秒，炸开看作品墙',
    wallHoldCancel: '松开取消',
    wallBurstButton: '立即炸开',
    wallCloseButton: '收起作品墙 · 返回球体',
    wallAriaLabel: '年度作品墙：多列上下无限滚动展示资产集内作品图片',
    wallBadge: 'WORKS WALL',
    wallEmptyTitle: '作品墙还没有配置图片',
    wallEmptyDesc: '请在后台「年度总结 · 作品墙资产集」勾选要展示的资产集（合集），保存后重新炸开即可。',
    adminWallTitle: '年度总结 · 作品墙资产集',
    adminWallDesc:
      '勾选「长按球体 3 秒炸开」后作品墙展示的数据来源（资产集即合集 Collection）。作品墙展示选中资产集内每件已发布资产的所有图片（不是封面），按图片原始比例自适应补齐、不留空白；不勾选则作品墙显示空态提示。',
    adminWallEmpty: '暂无资产集（可先在左侧「合集」管理中创建）',
    adminWallStatusPublished: '已发布',
    adminWallStatusDraft: '草稿',
    adminWallStatusArchived: '已归档',
  },
  en: {
    navLabel: 'Annual Review',
    bannerAlt: `AcmerdImage ${ANNUAL_REVIEW_YEAR} Annual Review`,
    bannerAria: `Open AcmerdImage ${ANNUAL_REVIEW_YEAR} Annual Review`,
    bannerTitle: `${ANNUAL_REVIEW_YEAR} Annual Review`,
    bannerSubtitle: 'Looking back at every frame of the year',
    bannerCta: 'View Annual Review',
    heroCanvasLabel: 'Glass 3D year numerals: drag to rotate, 2026 on the front and 2027 on the back',
    heroTitlePrefix: '202',
    heroTitleDigitReport: '6',
    heroTitleDigitPlan: '7',
    heroTitleMiddle: '\u2009',
    heroTitleWordReport: 'Annual Report',
    heroTitleWordPlan: 'Annual Plan',
    backHome: 'Back to home',
    sphereTitle: 'Works · Rotating Sphere',
    sphereCount: '{n} works',
    sphereLoading: 'Loading works…',
    sphereEmpty: 'No works to display (select works in admin, or publish works with covers first)',
    sphereLoadFailed: 'Failed to load works. Please try again later.',
    sphereNoWebgl: 'Your browser does not support 3D. Here is the work list:',
    sphereListLabel: 'Annual review works',
    adminTitle: 'Annual Review · Sphere Works',
    adminDesc: 'Tick works to show on the /annual rotating sphere (published works with covers only). Leave empty to show the latest published works by default.',
    adminSelected: '{n} selected',
    adminDefaultNote: 'Nothing selected: the sphere automatically shows the latest published works with covers.',
    adminSave: 'Save selection',
    adminSaving: 'Saving…',
    adminReset: 'Clear selection (use default)',
    adminSaved: 'Saved',
    adminEmpty: 'No published works with covers yet.',
    adminLimit: 'You can select at most {n} works',
    adminNeedCover: 'Only published works with covers can be shown on the sphere',
    navPeekHint: 'Move to top for navigation',
    wallHoldHint: 'Hold left mouse button still for 3s to burst into the works wall',
    wallHoldCancel: 'Release to cancel',
    wallBurstButton: 'Burst now',
    wallCloseButton: 'Close wall · Back to sphere',
    wallAriaLabel: 'Annual works wall: infinite vertical scrolling columns of images from selected collections',
    wallBadge: 'WORKS WALL',
    wallEmptyTitle: 'No images configured for the wall',
    wallEmptyDesc:
      'Select collections in Admin → Annual Review · Wall Collections, save, and burst again.',
    adminWallTitle: 'Annual Review · Wall Collections',
    adminWallDesc:
      'Pick the collections that feed the wall shown after holding on the sphere for 3 seconds. The wall displays every image of each published asset (not just covers), adapting to native aspect ratios to fill slots without gaps. Leave empty to show an empty-state notice.',
    adminWallEmpty: 'No collections yet (create one under Collections)',
    adminWallStatusPublished: 'Published',
    adminWallStatusDraft: 'Draft',
    adminWallStatusArchived: 'Archived',
  },
}

export function getAnnualReviewText(locale: UiLocale): AnnualReviewText {
  return TEXTS[locale] ?? TEXTS['zh-CN']
}
