import type { UiLocale } from '@/i18n'

/**
 * 模块 02 / VISUAL EVOLUTION（视觉表达的进化）—— 独立配置源。
 * 自包含在 src/features/annual-review/evolution/ 内；移除方式见上级 README.md。
 */

/** 评估分数：改动后页面大数字、弹窗与公式会自动重算保持一致 */
export const VISUAL_SCORES = {
  past: 52.6,
  current: 93.3,
  max: 100,
} as const

/** 涨幅百分比（由分数推导，保留 1 位小数： (93.3-52.6)/52.6*100 ≈ 77.4） */
export const VISUAL_INCREASE_PCT = Number(
  (((VISUAL_SCORES.current - VISUAL_SCORES.past) / VISUAL_SCORES.past) * 100).toFixed(1),
)

export interface VisualDimension {
  key: string
  weight: number
}

/** 评估维度与权重（合计 100%） */
export const VISUAL_DIMENSIONS: VisualDimension[] = [
  { key: 'style', weight: 30 },
  { key: 'composition', weight: 25 },
  { key: 'lighting', weight: 25 },
  { key: 'clarity', weight: 20 },
]

/**
 * 对比图片自定义覆盖（可选）：
 * - 留空 [] → 自动从站内已发布且带封面的作品中取图（经同源 /api/img 代理）。
 * - 想换成真实「过去 / 现在」照片：填图床相对路径（如 'assets/xxx/en/before-1.jpg' 或 'branding/evolution/before-1.jpg'，
 *   会走 /api/img 代理），或直接填完整 https / 站内 / 开头的图片 URL。
 *   数组按第 1 组、第 2 组… 配对使用；不足的张数由自动封面补齐。
 */
export const VISUAL_BEFORE_IMAGES: string[] = []
export const VISUAL_AFTER_IMAGES: string[] = []

/** 真实效率记录（可选）：无真实记录时保持空数组，页面只展示流程变化、不编造效率数字 */
export interface EfficiencyMetric {
  value: string
  label: string
}
export const EFFICIENCY_METRICS: Record<'zh' | 'en', EfficiencyMetric[]> = {
  zh: [],
  en: [],
}

export interface EvolutionCopy {
  code: string
  title: string
  subtitle: string
  // Part 1
  p1Code: string
  p1Title: string
  beforeTag: string
  afterTag: string
  indexCaption: string
  indexSub: string
  indexSourceLine: string
  indexCta: string
  modalAria: string
  modalTitle: string
  modalEyebrow: string
  modalBadge: string
  modalLead: string
  dimensionsTitle: string
  dimensions: Record<string, string>
  pastMethod: string
  currentMethod: string
  scoreUnit: string
  formulaLabel: string
  noteLabel: string
  closeLabel: string
  // Part 2
  p2Code: string
  stages: Array<{
    eyebrow: string
    title: string
    paragraphs: string[]
    highlight?: string
  }>
  systemTitle: string
  beforeHead: string
  beforeTags: string[]
  afterHead: string
  afterTags: string[]
  systemClosing: string
  // Part 3
  p3Code: string
  p3Title: string
  p3Paragraphs: string[]
  p3Highlight: string
  pastWorkflow: string
  currentWorkflow: string
  pastSteps: string[]
  currentSteps: string[]
  convergeLabel: string
  coreConcept: string
  // Final
  finalQuote: string
  finalSignature: string
}

const ZH: EvolutionCopy = {
  code: '02 / VISUAL EVOLUTION',
  title: '视觉表达的进化',
  subtitle: '从完成一张图，到呈现一种更专业的视觉体验。',
  p1Code: '01 / VISUAL IMPROVEMENT',
  p1Title: '视觉表现的提升',
  beforeTag: 'PAST · 过去的制作方式',
  afterTag: 'NOW · 现在的视觉表达',
  indexCaption: '视觉呈现综合评分提升',
  indexSub: '从过去的制作方式，到现在的视觉表达',
  indexSourceLine: 'VISUAL PRESENTATION IMPROVEMENT',
  indexCta: '点击数字，查看评估依据',
  modalAria: '77.4% 评估依据说明',
  modalTitle: `${VISUAL_INCREASE_PCT.toFixed(1)}% 是如何得出的？`,
  modalEyebrow: 'VISUAL INDEX',
  modalBadge: '评估说明',
  modalLead: '这并不是某个 AI 工具给出的官方数据，而是基于同类视觉作品建立的内部对比评分。',
  dimensionsTitle: '评估维度',
  dimensions: {
    style: '视觉风格统一性',
    composition: '构图与画面完成度',
    lighting: '光影与材质表现',
    clarity: '细节与信息清晰度',
  },
  pastMethod: '过去的制作方式',
  currentMethod: '现在的制作方式',
  scoreUnit: `/ ${VISUAL_SCORES.max} 分`,
  formulaLabel: '计算方式',
  noteLabel: `注：以上分值是展示方案中的示例测算。正式发布前，建议依据实际对比图片按统一标准评分后替换。`,
  closeLabel: '关闭',
  p2Code: '02 / FROM RANDOM TO SYSTEMATIC',
  stages: [
    {
      eyebrow: 'PAST · 过去',
      title: '曾经，我们更关注把图做出来。',
      paragraphs: [
        '在过去的制作过程中，视觉呈现往往依赖单张图片的临时处理。',
        '素材来源不统一，图片风格各不相同，光影、色调、构图之间缺少统一的标准。',
        '为了让产品看起来更完整，常常需要通过抠图、拼接、修饰等方式进行后期处理。',
        '虽然也能完成展示需求，但最终呈现出来的效果，往往缺少整体感。',
        '有时候，一张图片看起来还不错，但放在整个系列里，却很难形成统一的视觉语言。',
      ],
    },
    {
      eyebrow: 'THE PROBLEM · 问题',
      title: '图片做出来了，不代表视觉表达完成了。',
      paragraphs: [
        '一张好的视觉作品，不只是把产品放进画面里。',
        '产品的比例、空间关系、环境氛围、光影方向，以及不同图片之间的协调性，都会影响最终的展示效果。',
        '过去缺少统一的视觉规范，导致不同场景下的作品容易出现风格偏差。',
        '有些画面过于依赖后期修饰，有些画面则因为素材本身的限制，难以达到理想的表现效果。',
      ],
      highlight: '真正的问题不是不会做图，而是缺少一套能够持续复用的视觉标准。',
    },
    {
      eyebrow: 'NOW · 现在',
      title: '从单张图片，到统一的视觉体系。',
      paragraphs: [
        '随着 AI 工具和工作流程的不断完善，视觉制作的方式也在发生改变。',
        '在创作前期，就可以更主动地规划画面风格、光影氛围、构图方式和材质表现。',
        '通过统一的视觉方向，让不同图片之间建立联系。',
        '从色彩倾向、画面比例，到产品表现、背景氛围，都尽可能遵循统一的视觉标准。',
        '不再只是追求单张图片的完成度，而是让每一张图片都成为整体视觉体系的一部分。',
      ],
    },
  ],
  systemTitle: '视觉体系的建立',
  beforeHead: '随意、混乱',
  beforeTags: ['素材拼接', '风格不一', '标准缺失', '依赖后期'],
  afterHead: '标准化、专业化',
  afterTags: ['风格统一', '规范制作', '视觉协调', '高效迭代'],
  systemClosing: '从完成一张图片，到建立一套能够持续输出高质量视觉的标准。',
  p3Code: '03 / WORKFLOW EVOLUTION',
  p3Title: '不只是效果更好，也让创作变得更高效。',
  p3Paragraphs: [
    '过去，一张视觉作品从构思到落地，往往需要经历素材搜集、图片处理、构图尝试、反复修改等多个环节。',
    '每一个环节都可能消耗大量时间。',
    '而现在，通过 AI 辅助生成、素材拓展、画面优化和多方案探索，许多原本耗时的工作得到了简化。',
    '过去需要反复尝试才能看到的画面，现在可以更快地呈现出来。',
    '过去受限于素材和制作成本而难以实现的创意，现在也有了更多探索的可能。',
  ],
  p3Highlight: '把时间从重复劳动中释放出来，把精力留给真正值得思考的创意。',
  pastWorkflow: 'PAST WORKFLOW',
  currentWorkflow: 'CURRENT WORKFLOW',
  pastSteps: ['寻找素材', '手动处理图片', '尝试不同构图', '反复修改细节', '完成最终展示'],
  currentSteps: ['明确创意方向', 'AI辅助探索方案', '筛选并优化视觉', '统一标准与细节', '完成最终呈现'],
  convergeLabel: '流程收敛 · 精力聚焦',
  coreConcept: '不是 AI 让我做得更快，而是我开始有更多精力，把设计做得更好。',
  finalQuote: '技术改变了制作方式，标准提升了视觉品质，而真正决定作品方向的，始终是人的思考。',
  finalSignature: 'VISUALS EVOLVE. THINKING REMAINS.',
}

const EN: EvolutionCopy = {
  code: '02 / VISUAL EVOLUTION',
  title: 'Visual Evolution',
  subtitle: 'From finishing a single image to delivering a more professional visual experience.',
  p1Code: '01 / VISUAL IMPROVEMENT',
  p1Title: 'Visual Presentation Improvement',
  beforeTag: 'PAST · Previous approach',
  afterTag: 'NOW · Current expression',
  indexCaption: 'Composite visual presentation score increase',
  indexSub: 'From the previous workflow to today’s visual expression',
  indexSourceLine: 'VISUAL PRESENTATION IMPROVEMENT',
  indexCta: 'Click the number to see how it is scored',
  modalAria: 'How 77.4% is derived',
  modalTitle: `How is ${VISUAL_INCREASE_PCT.toFixed(1)}% derived?`,
  modalEyebrow: 'VISUAL INDEX',
  modalBadge: 'Methodology',
  modalLead:
    'This is not an official figure from any AI tool, but an internal comparative score built across comparable visual works.',
  dimensionsTitle: 'Evaluation dimensions',
  dimensions: {
    style: 'Style consistency',
    composition: 'Composition & completeness',
    lighting: 'Lighting & materiality',
    clarity: 'Detail & clarity',
  },
  pastMethod: 'Previous approach',
  currentMethod: 'Current approach',
  scoreUnit: `/ ${VISUAL_SCORES.max}`,
  formulaLabel: 'Formula',
  noteLabel:
    'Note: the scores above are illustrative estimates for this presentation. Before formal publication, replace them with ratings scored under a consistent rubric on real comparison images.',
  closeLabel: 'Close',
  p2Code: '02 / FROM RANDOM TO SYSTEMATIC',
  stages: [
    {
      eyebrow: 'PAST',
      title: 'Back then, we focused on getting the image made.',
      paragraphs: [
        'Visual output used to rely on ad-hoc editing of single images.',
        'Asset sources, styles, lighting, color tones and compositions lacked a shared standard.',
        'Cutting out, compositing and retouching were often needed to make a product feel complete.',
        'The result met basic display needs, yet often lacked a sense of wholeness.',
        'An image might look fine on its own, but struggle to form a coherent visual language within a series.',
      ],
    },
    {
      eyebrow: 'THE PROBLEM',
      title: 'Making an image is not the same as completing its visual expression.',
      paragraphs: [
        'A strong visual is more than placing a product into a frame.',
        'Proportion, spatial relationships, atmosphere, light direction and cross-image harmony all shape the result.',
        'Without unified visual guidelines, works produced for different contexts drift in style.',
        'Some rely too heavily on post-processing; others are constrained by the source material itself.',
      ],
      highlight: 'The real problem was never knowing how to edit — it was lacking a reusable visual standard.',
    },
    {
      eyebrow: 'NOW',
      title: 'From single images to a unified visual system.',
      paragraphs: [
        'As AI tools and workflows mature, the way visuals are produced is changing.',
        'Style, lighting, composition and materiality can now be planned upfront, before creation begins.',
        'A shared visual direction connects otherwise separate images.',
        'Color tendency, aspect ratio, product presentation and background mood follow one standard.',
        'Instead of polishing isolated images, each image becomes part of a larger visual system.',
      ],
    },
  ],
  systemTitle: 'Building the visual system',
  beforeHead: 'Ad-hoc & chaotic',
  beforeTags: ['Composited assets', 'Mixed styles', 'No standard', 'Heavy retouching'],
  afterHead: 'Systematic & professional',
  afterTags: ['Unified style', 'Standardized', 'Harmonious', 'Fast iteration'],
  systemClosing:
    'From finishing one image to building a standard that keeps producing high-quality visuals.',
  p3Code: '03 / WORKFLOW EVOLUTION',
  p3Title: 'Better results — and a more efficient way to create.',
  p3Paragraphs: [
    'Previously, taking a visual from idea to final delivery meant sourcing assets, manual editing, composition trials and repeated revisions.',
    'Every step consumed significant time.',
    'Today, AI-assisted generation, outpainting, enhancement and multi-option exploration simplify much of that work.',
    'Compositions that once took repeated trials can now be previewed much sooner.',
    'Ideas once limited by asset availability or production cost are now open to exploration.',
  ],
  p3Highlight: 'Free time from repetitive labor — and give it to the ideas that truly matter.',
  pastWorkflow: 'PAST WORKFLOW',
  currentWorkflow: 'CURRENT WORKFLOW',
  pastSteps: ['Source assets', 'Manual editing', 'Composition trials', 'Repeated revisions', 'Final delivery'],
  currentSteps: ['Define creative direction', 'AI-assisted exploration', 'Curate & refine', 'Unify standard & detail', 'Final delivery'],
  convergeLabel: 'Shorter path · Sharper focus',
  coreConcept:
    'AI did not simply make me faster — it gave me more energy to make design better.',
  finalQuote:
    'Technology changed how we make. Standards raised visual quality. Human thinking still decides where the work goes.',
  finalSignature: 'VISUALS EVOLVE. THINKING REMAINS.',
}

export function getEvolutionCopy(locale: UiLocale): EvolutionCopy {
  return locale === 'en' ? EN : ZH
}
