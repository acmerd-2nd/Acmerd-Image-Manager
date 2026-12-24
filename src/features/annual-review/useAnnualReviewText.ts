import { useLocale } from '@/i18n'
import { getAnnualReviewText, type AnnualReviewText } from './config'

/** 年度总结文案 hook（跟随界面语言 zh-CN / en；不写入全局 i18n 字典，便于整模块移除） */
export function useAnnualReviewText(): AnnualReviewText {
  const { locale } = useLocale()
  return getAnnualReviewText(locale)
}
