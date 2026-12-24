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
        subtitle: '“这句话，我既赞同，也不完全赞同。”',
        beats: [
          {
            blocks: [
              { kind: 'quote', text: 'GPT 大人来了，美工的天塌了？' },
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
              { kind: 'lead', text: '因为有些事情，确实不再需要我们亲力亲为。' },
              {
                kind: 'p',
                text: '曾经，为了完成一张视觉作品，我们可能需要花费大量时间寻找素材、抠图、修图、调整构图，甚至为了一个合适的元素反复折腾。',
              },
            ],
          },
          {
            blocks: [
              {
                kind: 'p',
                text: '而现在，AI正在把其中越来越多的标准化、重复性工作变得简单。',
              },
              {
                kind: 'lead',
                text: '找素材、扩展画面、生成初稿、尝试不同风格……过去需要耗费大量时间的事情，如今可能只需要几句话。',
              },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: '这并不意味着AI已经无所不能，也不意味着它能完美解决每一个设计问题。' },
              { kind: 'lead', text: '但有一点是确定的：' },
              { kind: 'highlight', text: '那些只依赖熟练操作、缺少独立思考的工作，正在变得越来越没有门槛。' },
              {
                kind: 'p',
                text: '如果一个设计师始终停留在过去的工作方式里，不愿意学习、不愿意改变，那么被取代，或许真的只是时间问题。',
              },
            ],
          },
        ],
      },
      {
        code: 'SCENE 03',
        label: 'THE AMPLIFIER',
        beats: [
          {
            blocks: [
              { kind: 'heading', text: '为什么又不完全赞同？' },
              { kind: 'lead', text: '因为在我看来，现阶段的AI，与其说是替代者，不如说是一个放大器。' },
              { kind: 'p', text: '它能放大效率，放大执行力，也能放大一个人的想象力。' },
              { kind: 'lead', text: '但它未必能替你决定，究竟应该想象什么。' },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: '有人说，所谓天才，是1%的灵感，加上99%的汗水。' },
              { kind: 'p', text: '放在今天，或许也可以换一种说法：' },
              { kind: 'quote', text: '1%的灵感，加上99%的Token。' },
              { kind: 'p', text: '当然，这只是一个玩笑。' },
              { kind: 'lead', text: '但我始终认为，设计师真正的价值，往往就藏在那1%的灵感里。' },
            ],
          },
          {
            blocks: [
              {
                kind: 'lead',
                text: '知道什么值得做，知道什么才是好的，知道如何从无数种可能中找到最合适的那一种。',
              },
              {
                kind: 'p',
                text: 'AI可以给你一万种方案，但最终选择哪一种、为什么选择它，以及如何让它真正服务于目标，这些依然需要人的判断。',
              },
            ],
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
        subtitle: '“I agree with it — and I don’t fully agree with it.”',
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
              { kind: 'lead', text: 'Because some things genuinely no longer need our hands on them.' },
              {
                kind: 'p',
                text: 'A single visual used to mean hours hunting for assets, cutting out backgrounds, retouching and refining composition — repeating the whole loop just to find one right element.',
              },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: 'Today, AI is turning more and more standardized, repetitive work into simple tasks.' },
              {
                kind: 'lead',
                text: 'Finding assets, extending canvases, drafting concepts, exploring styles — what once took days can now take a few sentences.',
              },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: 'That does not mean AI can do everything, or solve every design problem perfectly.' },
              { kind: 'lead', text: 'But one thing is certain:' },
              { kind: 'highlight', text: 'Work that relies only on practiced execution, without independent thought, is becoming easier and easier to enter.' },
              {
                kind: 'p',
                text: 'If a designer stays locked in old ways of working, refusing to learn or change, replacement may truly only be a matter of time.',
              },
            ],
          },
        ],
      },
      {
        code: 'SCENE 03',
        label: 'THE AMPLIFIER',
        beats: [
          {
            blocks: [
              { kind: 'heading', text: 'Then why do I only partly agree?' },
              { kind: 'lead', text: 'Because to me, at this stage AI is less a replacement than an amplifier.' },
              { kind: 'p', text: 'It amplifies efficiency, execution — and imagination.' },
              { kind: 'lead', text: 'What it cannot decide for you is what to imagine in the first place.' },
            ],
          },
          {
            blocks: [
              { kind: 'p', text: 'They say genius is 1% inspiration and 99% perspiration.' },
              { kind: 'p', text: 'Today, perhaps we could put it differently:' },
              { kind: 'quote', text: '1% inspiration, 99% tokens.' },
              { kind: 'p', text: 'Of course, that is just a joke.' },
              { kind: 'lead', text: 'But I have always believed a designer’s real value lives in that 1% of inspiration.' },
            ],
          },
          {
            blocks: [
              { kind: 'lead', text: 'Knowing what is worth making. Knowing what is good. Knowing how to find the right one among countless possibilities.' },
              {
                kind: 'p',
                text: 'AI can hand you ten thousand options — which one to choose, why, and how to make it truly serve the goal still depends on human judgment.',
              },
            ],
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
