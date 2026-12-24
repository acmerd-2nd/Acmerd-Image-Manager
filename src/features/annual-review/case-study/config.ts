/**
 * CASE 01 / WORKFLOW AUTOMATION —— 文案与示例数据唯一配置源。
 * 中文文案严格对应 Owner 提供的原稿；英文文案供语言切换使用。
 * 修改示例翻译数据只影响动画演示，不触碰任何线上作品。
 */

export const LANGS = [
  { code: 'EN', zh: '英语', en: 'English' },
  { code: 'DE', zh: '德语', en: 'German' },
  { code: 'FR', zh: '法语', en: 'French' },
  { code: 'ES', zh: '西语', en: 'Spanish' },
  { code: 'IT', zh: '意语', en: 'Italian' },
] as const

/** 演示用翻译表：4 个文本图层 × 5 种语言（贴合电商海报场景） */
export const TRANSLATION_ROWS = [
  { key: '主标题', values: ['Light Up Your Night', 'Erleuchte deine Nacht', 'Illuminez votre nuit', 'Ilumina tu noche', 'Illumina la tua notte'] },
  { key: '副标题', values: ['Ultra Bright LED Camping Lantern', 'Extrem helle LED-Campinglampe', 'Lampe de camping LED ultra lumineuse', 'Linterna LED de camping ultrabrillante', 'Lanterna da campeggio LED super luminosa'] },
  { key: '卖点 01', values: ['50H Long Battery Life', '50 Std. lange Akkulaufzeit', 'Batterie longue durée 50h', 'Batería de larga duración 50h', 'Batteria a lunga durata 50 ore'] },
  { key: '规格标签', values: ['IPX4 Waterproof · USB-C', 'IPX4 wasserdicht · USB-C', 'Étanche IPX4 · USB-C', 'Impermeable IPX4 · USB-C', 'Impermeabile IPX4 · USB-C'] },
] as const

export interface CaseStudyCopy {
  code: string
  title: string
  subtitle: string
  compareCode: string
  compareBadge: string
  beforeLabel: string
  beforeTitle: string
  beforeTarget: string
  beforeDesc: string
  beforeTag: string
  afterLabel: string
  afterTitle: string
  afterTarget: string
  afterDesc: string
  afterTag: string
  acts: Array<{
    eyebrow: string
    tab: string
    title: string
    paragraphs: string[]
  }>
  demo: {
    excelTitle: string
    psTitle: string
    pluginName: string
    manualStatus: string
    manualSwitch: string
    autoStatus: string
    reviewWarning1: string
    reviewWarning2: string
    reviewFixing: string
    reviewDone: string
    reviewPosterAlt: string
  }
  pipelineCode: string
  pipelineSteps: Array<{ title: string; desc: string }>
  closingEyebrow: string
  closingLine1: string
  closingLine2: string
  closingBody: string
}

const ZH: CaseStudyCopy = {
  code: 'CASE 01 / WORKFLOW AUTOMATION',
  title: '把重复劳动，交给自动化。',
  subtitle: '五国语言图片批量替换工作流。',
  compareCode: 'MULTI-LANGUAGE WORKFLOW',
  compareBadge: 'CASE STUDY',
  beforeLabel: 'BEFORE',
  beforeTitle: '人工操作',
  beforeTarget: 'Excel ↔ Photoshop',
  beforeDesc: '反复查找、复制、粘贴、核对',
  beforeTag: '耗时 · 重复',
  afterLabel: 'AFTER',
  afterTitle: '自动化流程',
  afterTarget: '插件批量识别替换',
  afterDesc: '自动匹配、自动替换、人工复核',
  afterTag: '自动化 · 可核对',
  acts: [
    {
      eyebrow: '01 — THE OLD WAY',
      tab: '过去',
      title: '五种语言，逐个修改。',
      paragraphs: [
        '一张图片需要适配五国语言版本时，真正耗费时间的，往往不是设计本身，而是大量重复的文字替换工作。',
        '过去，每次修改都需要一边对照 Excel 翻译表，一边在 Photoshop 中查找对应的文本图层，再逐条复制、粘贴、替换。',
        '面对多个文件、多个语言版本，这个过程不仅繁琐，也很容易因为重复操作而出现遗漏或错位。',
        '一项看似简单的工作，往往需要花费数小时才能完成。',
      ],
    },
    {
      eyebrow: '02 — THE SOLUTION',
      tab: '现在',
      title: '从逐个修改，到批量自动替换。',
      paragraphs: [
        '为了解决这个问题，我尝试将系统自动化能力引入日常设计流程，并自主开发了一套系统操作插件。',
        '它能够自动识别 Photoshop 中的文本图层，根据翻译表匹配对应语言内容，并完成文本替换。',
        '原本需要人工反复查找、复制、粘贴的步骤，现在可以交由系统批量执行。',
        '不再需要逐个寻找图层，也不必在多个窗口之间反复切换。',
        '让重复的操作自动完成，让设计工作回归设计本身。',
      ],
    },
    {
      eyebrow: '03 — HUMAN REVIEW',
      tab: '人工复核',
      title: '自动完成操作，不代表可以跳过检查。',
      paragraphs: [
        '当然，目前这套流程还不是完全无人化的解决方案。',
        '由于不同语言之间存在明显的文本长度差异，同一句话在不同语言版本中，可能会出现字符数量、排版宽度和换行结构的变化。',
        '自动替换虽然解决了大量重复操作，但并不能保证每一个文本框都能在替换后保持理想的视觉状态。',
        '因此，在批量替换完成后，仍然需要人工逐一核对，对文字溢出、排版错位和视觉细节进行必要的调整。',
        '让系统负责效率，让人工把控品质。',
        '这不是自动化的缺陷，而是当前工作流程中合理的人机协作边界。',
      ],
    },
  ],
  demo: {
    excelTitle: '翻译对照表.xlsx',
    psTitle: 'Photoshop · 图层面板',
    pluginName: 'TextFlow 自动化插件',
    manualStatus: '人工逐条替换中',
    manualSwitch: '窗口来回切换',
    autoStatus: '插件自动识别 · 批量替换中',
    reviewWarning1: '文字溢出',
    reviewWarning2: '需要检查行距',
    reviewFixing: '人工调整字号与排版…',
    reviewDone: '人工核对完成 ✓',
    reviewPosterAlt: '多语言海报排版复核预览',
  },
  pipelineCode: 'AUTOMATION PIPELINE',
  pipelineSteps: [
    { title: '读取翻译表', desc: '获取五国语言对应的文本内容' },
    { title: '识别文本图层', desc: '自动读取 Photoshop 中的文字对象' },
    { title: '匹配并批量替换', desc: '将对应语言内容写入目标图层' },
    { title: '人工检查排版', desc: '检查文字长度、溢出和视觉呈现' },
  ],
  closingEyebrow: 'MY APPROACH TO EFFICIENCY',
  closingLine1: '把重复交给系统，',
  closingLine2: '把判断留给自己。',
  closingBody:
    '自动化的意义，不是让人退出工作，而是让人从低价值的重复操作中释放出来，把时间留给更需要创造力和判断力的事情。',
}

const EN: CaseStudyCopy = {
  code: 'CASE 01 / WORKFLOW AUTOMATION',
  title: 'Hand repetitive work to automation.',
  subtitle: 'A batch text-replacement workflow for five language versions.',
  compareCode: 'MULTI-LANGUAGE WORKFLOW',
  compareBadge: 'CASE STUDY',
  beforeLabel: 'BEFORE',
  beforeTitle: 'Manual Process',
  beforeTarget: 'Excel ↔ Photoshop',
  beforeDesc: 'Repeatedly search, copy, paste, check',
  beforeTag: 'Time-consuming · Repetitive',
  afterLabel: 'AFTER',
  afterTitle: 'Automated Workflow',
  afterTarget: 'Plugin batch detect & replace',
  afterDesc: 'Auto match, auto replace, human review',
  afterTag: 'Automated · Verifiable',
  acts: [
    {
      eyebrow: '01 — THE OLD WAY',
      tab: 'Past',
      title: 'Five languages, edited one by one.',
      paragraphs: [
        'When a single image needs five language versions, what eats up time is rarely the design itself — it is the sheer repetition of text replacement.',
        'In the past, every edit meant checking an Excel translation sheet on one side, hunting down the matching text layer in Photoshop on the other, and copying, pasting, and replacing one line at a time.',
        'Across multiple files and languages, this process is tedious — and easy to miss or misplace a layer through sheer repetition.',
        'A seemingly simple task could easily take hours to finish.',
      ],
    },
    {
      eyebrow: '02 — THE SOLUTION',
      tab: 'Present',
      title: 'From one-by-one edits to batch replacement.',
      paragraphs: [
        'To solve this, I brought system-level automation into my daily design workflow and built a custom automation plugin.',
        'It automatically detects text layers in Photoshop, matches each layer with the corresponding entry in the translation sheet, and replaces the text.',
        'Steps that once required endless searching, copying, and pasting are now executed in batch by the system.',
        'No more hunting for layers one by one, no more switching back and forth between windows.',
        'Let repetitive actions run on their own — and let design work return to design.',
      ],
    },
    {
      eyebrow: '03 — HUMAN REVIEW',
      tab: 'Human Review',
      title: 'Automating the work does not mean skipping the check.',
      paragraphs: [
        'Of course, this workflow is not yet a fully hands-off solution.',
        'Different languages vary greatly in text length: the same sentence can change character count, layout width, and line breaks from one language to another.',
        'While auto-replacement eliminates massive repetition, it cannot guarantee every text box keeps its ideal visual balance after replacement.',
        'That is why, after batch replacement, a human still checks each version — adjusting text overflow, misaligned blocks, and visual details.',
        'Let the system handle speed; let humans guard quality.',
        'This is not a flaw of automation, but a sensible human–machine boundary in a real workflow.',
      ],
    },
  ],
  demo: {
    excelTitle: 'translations.xlsx',
    psTitle: 'Photoshop · Layers',
    pluginName: 'TextFlow Automation Plugin',
    manualStatus: 'Manual layer-by-layer editing',
    manualSwitch: 'Switching windows',
    autoStatus: 'Auto-detecting & replacing in batch',
    reviewWarning1: 'Text overflow',
    reviewWarning2: 'Check line spacing',
    reviewFixing: 'Adjusting font size & layout…',
    reviewDone: 'Human review complete ✓',
    reviewPosterAlt: 'Multilingual poster layout review preview',
  },
  pipelineCode: 'AUTOMATION PIPELINE',
  pipelineSteps: [
    { title: 'Read translation sheet', desc: 'Load text content for all five languages' },
    { title: 'Detect text layers', desc: 'Read text objects inside Photoshop automatically' },
    { title: 'Match & batch replace', desc: 'Write matched language strings into target layers' },
    { title: 'Human layout review', desc: 'Check text length, overflow, and visual balance' },
  ],
  closingEyebrow: 'MY APPROACH TO EFFICIENCY',
  closingLine1: 'Leave repetition to the system.',
  closingLine2: 'Keep judgment for yourself.',
  closingBody:
    'The point of automation is not to remove people from the work — it is to free people from low-value repetition, leaving time for what demands creativity and judgment.',
}

export function getCaseStudyCopy(locale: string): CaseStudyCopy {
  return locale === 'en' ? EN : ZH
}
