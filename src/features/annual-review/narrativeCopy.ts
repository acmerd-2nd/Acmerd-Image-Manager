import type { UiLocale } from '@/i18n'

/**
 * 年度总结 · 五幕滚动叙事文案（AI 与设计师的价值）
 * 独立于 config.ts，随 src/features/annual-review/ 目录整体移除。
 */

export type NarrativeBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'lead'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'highlight'; text: string }
  | { kind: 'quote'; text: string }
  | { kind: 'pair'; items: [string, string] }
  | { kind: 'triad'; items: [string, string, string] }

export interface NarrativeBeat {
  blocks: NarrativeBlock[]
}

export interface NarrativeSceneCopy {
  code: string
  label: string
  /** 第一幕副行 / 备用副文案 */
  subtitle?: string
  /** 视觉侧边玩笑小注（非本幕核心论点），如 SCENE 03 的「1% 灵感 + 99% Token」 */
  sideJoke?: { text: string; note: string }
  beats: NarrativeBeat[]
}

export interface NarrativeCopy {
  topic: string
  regionLabel: string
  scenes: [NarrativeSceneCopy, NarrativeSceneCopy, NarrativeSceneCopy, NarrativeSceneCopy, NarrativeSceneCopy]
}

const COPY: Record<UiLocale, NarrativeCopy> = {
  'zh-CN': {
    topic: 'AI来了，设计师的价值还剩下什么？',
    regionLabel: 'AI 与设计师的价值：五幕滚动叙事',
    scenes: [
      {
        code: 'SCENE 01',
        label: 'THE QUESTION',
        subtitle: 'AI 的出现，是否意味着设计师原有的价值正在消失？',
        beats: [
          {
            blocks: [
              { kind: 'quote', text: 'GPT 大人来了，设计的天塌了？' },
            ],
          },
        ],
      },
      {
        code: 'SCENE 02',
        label: 'THE COLLAPSE',
        beats: [
          {
            blocks: [
              { kind: 'heading', text: '为什么说天塌了？' },
              { kind: 'p', text: '过去，很多时间花在素材寻找、抠图、修图和反复调整上。' },
              { kind: 'lead', text: '现在，AI 能快速提供素材、初稿和多种视觉方向。' },
            ],
          },
          {
            blocks: [
              { kind: 'lead', text: '一些依赖熟练操作的工作，正在变得越来越容易。' },
              { kind: 'highlight', text: '但制作门槛降低，并不意味着设计本身变简单。' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: '执行正在变简单，判断从未变得廉价。' }],
          },
        ],
      },
      {
        code: 'SCENE 03',
        label: 'THE AMPLIFIER',
        sideJoke: { text: '“1% 的灵感，加上 99% 的 Token”', note: '* 开个玩笑' },
        beats: [
          {
            blocks: [
              { kind: 'heading', text: '为什么又不完全赞同？' },
              { kind: 'lead', text: 'AI 可以提供大量可能，但它不知道哪个方向真正适合当前项目。' },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: '我需要做的，是明确目标、筛选方案、建立标准，再把合适的方向打磨成最终作品。' },
              { kind: 'lead', text: 'AI 扩大了探索范围，而人的判断决定了探索的方向。' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: '生成决定可能性，判断决定最终答案。' }],
          },
        ],
      },
      {
        code: 'SCENE 04',
        label: 'THE HUMAN FACTOR',
        beats: [
          {
            blocks: [
              {
                kind: 'pair',
                items: [
                  '每个人都有大脑，但不是每个人都能成为爱因斯坦。',
                  '每个人都有双腿，但不是每个人都能成为刘翔。',
                ],
              },
            ],
          },
          {
            blocks: [
              { kind: 'lead', text: '工具本身并不会自动赋予我们天赋。' },
              {
                kind: 'p',
                text: '同样的AI，同样的模型，同样的提示词，有人得到的是一张普通的图片，有人却能借此创造出令人惊艳的作品。',
              },
              {
                kind: 'p',
                text: '差距或许不在于谁拥有更强大的工具，而在于谁拥有更好的审美、更丰富的经验，以及更清晰的思考。',
              },
            ],
          },
          {
            blocks: [
              { kind: 'triad', items: ['工具决定效率', '思考决定方向', '审美决定上限'] },
              { kind: 'p', text: '这也是我认为，AI时代的设计师更应该不断提升自己的原因。' },
            ],
          },
        ],
      },
      {
        code: 'SCENE 05',
        label: 'STAY HUNGRY',
        beats: [
          {
            blocks: [{ kind: 'quote', text: '真正的大师，永远怀着一颗学徒的心。' }],
          },
          {
            blocks: [
              { kind: 'lead', text: '技术在迭代，工具在进化，行业的边界也在不断变化。' },
              { kind: 'p', text: '与其焦虑自己会不会被取代，不如始终保持好奇，保持学习，保持对新事物的探索。' },
              { kind: 'p', text: '不迷信工具，也不抗拒变化。' },
              { kind: 'p', text: '让AI成为自己的助手，而不是思考的替代品。' },
              { kind: 'p', text: '毕竟，真正重要的从来不是我们会使用多少工具，而是我们还能创造出多少可能。' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: '保持好奇，持续进化。' }],
          },
        ],
      },
    ],
  },
  en: {
    topic: 'With AI here, what value is left for designers?',
    regionLabel: 'AI and the value of designers: a five-scene scroll narrative',
    scenes: [
      {
        code: 'SCENE 01',
        label: 'THE QUESTION',
        subtitle: 'Does the arrival of AI mean the value designers once had is disappearing?',
        beats: [
          {
            blocks: [{ kind: 'quote', text: 'GPT is here — has the ground collapsed beneath designers?' }],
          },
        ],
      },
      {
        code: 'SCENE 02',
        label: 'THE COLLAPSE',
        beats: [
          {
            blocks: [
              { kind: 'heading', text: 'Why does it feel like the sky is falling?' },
              { kind: 'p', text: 'Much of our time used to go into hunting for assets, cutting out backgrounds, retouching and endless readjusting.' },
              { kind: 'lead', text: 'Now AI can quickly provide assets, first drafts and multiple visual directions.' },
            ],
          },
          {
            blocks: [
              { kind: 'lead', text: 'Work that relied on practiced execution is becoming easier to enter.' },
              { kind: 'highlight', text: 'But lower production barriers do not make design itself simpler.' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: 'Execution is getting simpler. Judgment never gets cheap.' }],
          },
        ],
      },
      {
        code: 'SCENE 03',
        label: 'THE AMPLIFIER',
        sideJoke: { text: '“1% inspiration, 99% tokens”', note: '* just a joke' },
        beats: [
          {
            blocks: [
              { kind: 'heading', text: 'Then why do I only partly agree?' },
              { kind: 'lead', text: 'AI can offer countless possibilities — but it does not know which direction truly fits this project.' },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: 'My job is to define the goal, screen the options, set the standard, and refine the right direction into a finished piece.' },
              { kind: 'lead', text: 'AI expands the scope of exploration; human judgment sets its direction.' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: 'Generation decides what is possible. Judgment decides the final answer.' }],
          },
        ],
      },
      {
        code: 'SCENE 04',
        label: 'THE HUMAN FACTOR',
        beats: [
          {
            blocks: [
              {
                kind: 'pair',
                items: [
                  'Everyone has a brain; not everyone becomes an Einstein.',
                  'Everyone has legs; not everyone becomes a Liu Xiang.',
                ],
              },
            ],
          },
          {
            blocks: [
              { kind: 'lead', text: 'A tool never automatically bestows talent on its user.' },
              {
                kind: 'p',
                text: 'Same AI, same model, same prompt — one person gets an ordinary image; another creates something extraordinary.',
              },
              { kind: 'p', text: 'The difference lies less in who holds the stronger tool, and more in who brings better taste, deeper experience and clearer thinking.' },
            ],
          },
          {
            blocks: [
              { kind: 'triad', items: ['Tools set efficiency', 'Thought sets direction', 'Taste sets the ceiling'] },
              { kind: 'p', text: 'That is why designers in the AI era must keep pushing themselves further.' },
            ],
          },
        ],
      },
      {
        code: 'SCENE 05',
        label: 'STAY HUNGRY',
        beats: [
          {
            blocks: [{ kind: 'quote', text: 'A true master always keeps the heart of an apprentice.' }],
          },
          {
            blocks: [
              { kind: 'lead', text: 'Technology iterates, tools evolve, and the boundaries of our industry keep shifting.' },
              { kind: 'p', text: 'Rather than worrying about being replaced, stay curious, keep learning, and keep exploring what is new.' },
              { kind: 'p', text: 'Neither worship tools, nor resist change.' },
              { kind: 'p', text: 'Let AI be your assistant — not a substitute for thinking.' },
              { kind: 'p', text: 'What matters in the end is never how many tools we can use, but how many possibilities we can still create.' },
            ],
          },
          {
            blocks: [{ kind: 'quote', text: 'Stay curious. Keep evolving.' }],
          },
        ],
      },
    ],
  },
}

export function getNarrativeCopy(locale: UiLocale): NarrativeCopy {
  return COPY[locale] ?? COPY['zh-CN']
}
