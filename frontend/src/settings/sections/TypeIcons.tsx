import { useMutation, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { saveSettings, type Settings } from '@/api/settings'
import { ICONS, iconNamed } from '@/canvas/nodes/TaskBits'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { Group } from '@/settings/sections/Section'

const MAX = 50

function IconPicker({
  value,
  label,
  onPick,
  disabled = false,
}: {
  value: string
  label: string
  onPick: (icon: string) => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const Icon = iconNamed(value) ?? ICONS['circle-check']
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label={label}
          disabled={disabled}
        >
          <Icon className="size-4" strokeWidth={1.75} />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-auto grid-cols-6 gap-1 p-2">
        {Object.entries(ICONS).map(([name, Each]) => (
          <button
            key={name}
            type="button"
            aria-label={name}
            aria-pressed={name === value}
            onClick={() => {
              onPick(name)
              setOpen(false)
            }}
            className={cn(
              'hover:bg-muted flex size-8 items-center justify-center rounded-md',
              name === value && 'bg-muted ring-primary ring-1',
            )}
          >
            <Each className="size-4" strokeWidth={1.75} />
          </button>
        ))}
      </PopoverContent>
    </Popover>
  )
}

/** Icons for task types the built-in ones do not know, such as a team's own Hypothesis. */
export function TypeIcons({ settings }: { settings: Settings }) {
  const t = useT()
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (type_icons: Record<string, string>) => saveSettings({ type_icons }),
    onSuccess: (saved) => queryClient.setQueryData(['settings'], saved),
    onError: toastError,
  })
  const icons = settings.type_icons
  const [name, setName] = useState('')
  const [icon, setIcon] = useState('lightbulb')
  const typed = name.trim().toLowerCase()
  const full = Object.keys(icons).length >= MAX
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!typed || full) return
    save.mutate({ ...icons, [typed]: icon }, { onSuccess: () => setName('') })
  }
  const without = (key: string) =>
    Object.fromEntries(Object.entries(icons).filter(([k]) => k !== key))

  return (
    <Group title={t('Task type icons', '任务类型图标')}>
      <p className="text-muted-foreground text-[13px]">
        {t(
          'Cards and Gantt rows show a task type with this icon, such as your own Hypothesis or Initiative. Type the name as your tracker shows it; case does not matter.',
          '卡片和甘特图行会用此图标显示任务类型，例如你们自己的 Hypothesis 或 Initiative。请按跟踪器中显示的名称填写，不区分大小写。',
        )}
      </p>
      {Object.keys(icons).length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {Object.entries(icons)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([type, chosen]) => (
              <li key={type} className="flex items-center gap-2">
                <IconPicker
                  value={chosen}
                  label={t('Icon for {type}', '{type} 的图标').replace('{type}', type)}
                  disabled={save.isPending}
                  onPick={(next) => save.mutate({ ...icons, [type]: next })}
                />
                <span className="flex-1 truncate">{type}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('Remove {type}', '移除 {type}').replace('{type}', type)}
                  disabled={save.isPending}
                  onClick={() => save.mutate(without(type))}
                >
                  <X className="size-4" />
                </Button>
              </li>
            ))}
        </ul>
      )}
      <form onSubmit={add} className="flex items-center gap-2">
        <IconPicker
          value={icon}
          label={t('Icon for the new type', '新类型的图标')}
          onPick={setIcon}
        />
        <Input
          aria-label={t('Task type', '任务类型')}
          placeholder={t('Task type, such as Hypothesis', '任务类型，例如 Hypothesis')}
          value={name}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          className="flex-1"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={!typed || full || save.isPending}
        >
          {typed in icons ? t('Change', '更改') : t('Add', '添加')}
        </Button>
      </form>
    </Group>
  )
}
