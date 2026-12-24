import { useState } from 'react'
import { usePrefixQuestion } from '@/canvas/prefixQuestion'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { openSettings } from '@/settings/store'
import { SourceMark } from '@/sources/SourceMark'
import { prefixNoun, sourceLabel, sourceName } from '@/sources/registry'
import { getLang, useT } from '@/lib/i18n'

function listed(parts: string[]) {
  return parts.length < 3
    ? parts.join(' and ')
    : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

// What the prefix names, without the English article of `prefixNoun`.
const NOUNS: Record<string, string> = { 'a project': '项目', 'a team': '团队', 'a prefix': '前缀' }

/** Asks which tracker a bare key comes from when two of the person's trackers know its prefix. */
export function PrefixDialog() {
  const question = usePrefixQuestion()
  const t = useT()
  const [remember, setRemember] = useState(false)
  if (!question) return null
  const { prefix, key, sources, answer } = question
  const pick = (source: string) => {
    answer({ source, remember })
    setRemember(false)
  }
  const cancel = () => {
    answer(null)
    setRemember(false)
  }
  return (
    <Dialog open onOpenChange={(open) => !open && cancel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t('Where is {k} from?', '{k} 来自哪里？').replace('{k}', key)}</DialogTitle>
          <DialogDescription>
            {getLang() === 'zh'
              ? `${prefix} 是${sources
                  .map(
                    (source) =>
                      `${sourceName(source)}的${NOUNS[prefixNoun(source)] ?? prefixNoun(source)}`,
                  )
                  .join('，')}。`
              : `${prefix} is ${listed(sources.map((source) => `${prefixNoun(source)} in ${sourceName(source)}`))}.`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-2">
          {sources.map((source) => (
            <Button key={source} variant="outline" onClick={() => pick(source)}>
              <SourceMark source={source} />
              {sourceLabel(source)}
            </Button>
          ))}
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px]">
          <Checkbox checked={remember} onCheckedChange={(value) => setRemember(value === true)} />
          {t('Remember for {p}', '记住 {p} 的选择').replace('{p}', prefix)}
        </label>
        <p className="text-muted-foreground text-[13px]">
          {t('Change a remembered choice in ', '可在')}
          {getLang() !== 'zh' && ' '}
          <button
            type="button"
            className="hover:text-foreground underline underline-offset-3"
            onClick={() => {
              cancel()
              openSettings('tracker')
            }}
          >
            {t('Settings → My tracker', '设置 → 我的 tracker')}
          </button>
          {t('.', '中更改已记住的选择。')}
        </p>
      </DialogContent>
    </Dialog>
  )
}
