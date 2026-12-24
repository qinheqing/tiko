import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Copy, Ellipsis, UserPlus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Me } from '@/api/auth'
import {
  changeRole,
  createInvite,
  listPeople,
  removePerson,
  revokeInvite,
  type Invite,
  type Person,
} from '@/api/people'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { copyLink } from '@/lib/copy'
import { t, useT } from '@/lib/i18n'
import { toastError } from '@/lib/toast'
import { Group, SectionHeader } from '@/settings/sections/Section'
import { formatDue } from '@/timers/time'

const PEOPLE = ['people']

export type Link = { invite: Invite; url: string }

export function LinkBox({ link, onDone }: { link: Link; onDone: () => void }) {
  const tr = useT()
  const [copied, setCopied] = useState(false)
  const full = new URL(link.url, window.location.origin).toString()
  const what =
    link.invite.kind === 'invite'
      ? String(link.invite.role) === 'admin'
        ? tr('Invite link for a new admin.', '新管理员的邀请链接。')
        : tr('Invite link for a new member.', '新成员的邀请链接。')
      : tr('Password reset link for {name}.', '{name} 的密码重置链接。').replace(
          '{name}',
          link.invite.username ?? '',
        )
  const field = useRef<HTMLInputElement>(null)
  // The box sits at the top of a long list: focus brings it into view. Already focused, the
  // field gets no focus event for a new link, so it is selected here too.
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [full])
  const copy = async () => {
    if (await copyLink(full, field.current)) setCopied(true)
  }
  return (
    <div className="bg-accent/60 flex flex-col gap-2 rounded-md border p-3">
      <p className="text-[13px]">
        {what}{' '}
        {tr('Send it in a chat. It works once, until', '请在聊天中发送给它。链接只能使用一次，')}
        {formatDue(Date.parse(link.invite.expires_at))}
        {tr(', and is not shown again.', '前有效，之后不会再次显示。')}
      </p>
      <div className="flex gap-2">
        <Input
          ref={field}
          readOnly
          value={full}
          aria-label={tr('Link', '链接')}
          onFocus={(event) => event.target.select()}
          className="font-mono text-[12px]"
        />
        <Button type="button" size="sm" variant="outline" onClick={() => void copy()}>
          {copied ? <Check strokeWidth={1.75} /> : <Copy strokeWidth={1.75} />}
          {copied ? tr('Copied', '已复制') : tr('Copy', '复制')}
        </Button>
      </div>
      <div>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {tr('Done', '完成')}
        </Button>
      </div>
    </div>
  )
}

export function lastSeen(person: { last_sign_in_at: string | null }) {
  if (!person.last_sign_in_at) return t('Never signed in', '从未登录')
  return t('Last signed in {when}', '上次登录：{when}').replace(
    '{when}',
    formatDue(Date.parse(person.last_sign_in_at)),
  )
}

function RemoveDialog({
  person,
  onOpenChange,
}: {
  person: Person | null
  onOpenChange: (open: boolean) => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: (id: string) => removePerson(id),
    onSuccess: () => {
      toast.success(t('{name} removed', '已移除 {name}').replace('{name}', person?.name ?? ''))
      onOpenChange(false)
      // Their boards are the admin's now.
      void queryClient.invalidateQueries({ queryKey: ['boards'] })
    },
    onError: toastError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PEOPLE }),
  })
  return (
    <Dialog open={person !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t('Remove {name} from the workspace?', '将 {name} 移出工作区？').replace(
              '{name}',
              person?.name ?? '',
            )}
          </DialogTitle>
          <DialogDescription>
            {t(
              'They keep their account and can come back with an invite link. Boards they own move to you; their other members stay.',
              '对方保留自己的账户，可通过邀请链接重新加入。对方拥有的画板转给你，其他成员不变。',
            )}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('Cancel', '取消')}
          </Button>
          <Button
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => person && remove.mutate(person.id)}
          >
            {t('Remove', '移除')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PersonRow({
  person,
  me,
  onRemove,
}: {
  person: Person
  me: Me
  onRemove: (person: Person) => void
}) {
  const t = useT()
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: (role: Person['role']) => changeRole(person.id, role),
    onSuccess: (_, role) =>
      toast.success(
        (role === 'admin'
          ? t('{name} is now an admin', '{name} 现在是管理员')
          : t('{name} is now a member', '{name} 现在是成员')
        ).replace('{name}', person.name),
      ),
    onError: toastError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PEOPLE }),
  })
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className={person.disabled ? 'text-muted-foreground truncate' : 'truncate'}>
          <span className="font-medium">{person.name}</span>
          {person.id === me.id && (
            <span className="text-muted-foreground"> {t('(you)', '（你）')}</span>
          )}
        </span>
        <span className="text-muted-foreground truncate text-[12px]">
          {person.username} · {lastSeen(person)}
        </span>
      </div>
      {person.disabled && <Badge variant="outline">{t('Disabled', '已禁用')}</Badge>}
      {person.role === 'admin' && <Badge variant="secondary">{t('Admin', '管理员')}</Badge>}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {/* Pulled out by its inner padding, so the dots line up with the Invite button. */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="-mr-1.5"
            aria-label={t('Actions for {name}', '{name} 的操作').replace('{name}', person.name)}
          >
            <Ellipsis strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => change.mutate(person.role === 'admin' ? 'member' : 'admin')}
          >
            {person.role === 'admin' ? t('Make member', '设为成员') : t('Make admin', '设为管理员')}
          </DropdownMenuItem>
          {person.id !== me.id && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onRemove(person)}>
                {t('Remove from workspace', '移出工作区')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

function InviteRow({ invite }: { invite: Invite }) {
  const t = useT()
  const queryClient = useQueryClient()
  const revoke = useMutation({
    mutationFn: () => revokeInvite(invite.id),
    onSuccess: () => toast.success(t('Link revoked', '链接已撤销')),
    onError: toastError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: PEOPLE }),
  })
  const what =
    invite.kind === 'invite'
      ? invite.role === 'admin'
        ? t('Invite as admin', '邀请为管理员')
        : t('Invite as member', '邀请为成员')
      : t('Password reset for {name}', '{name} 的密码重置').replace('{name}', invite.username ?? '')
  return (
    <li className="flex items-center gap-3 py-2">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate">{what}</span>
        <span className="text-muted-foreground text-[12px]">
          {t('Expires {when}', '{when}过期').replace(
            '{when}',
            formatDue(Date.parse(invite.expires_at)),
          )}
        </span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="-mr-2.5"
        onClick={() => revoke.mutate()}
        disabled={revoke.isPending}
      >
        {t('Revoke', '撤销')}
      </Button>
    </li>
  )
}

export function People({ me }: { me: Me }) {
  const t = useT()
  const queryClient = useQueryClient()
  const people = useQuery({ queryKey: PEOPLE, queryFn: listPeople })
  const [link, setLink] = useState<Link | null>(null)
  const [removing, setRemoving] = useState<Person | null>(null)
  const invite = useMutation({
    mutationFn: createInvite,
    onSuccess: (created) => {
      setLink(created)
      void queryClient.invalidateQueries({ queryKey: PEOPLE })
    },
    onError: toastError,
  })
  return (
    <div className="flex flex-col gap-5">
      <SectionHeader
        title={t('People', '成员')}
        description={t(
          'Who works in this workspace. Invite people with a link; no mail needed.',
          '在此工作区工作的人。通过链接邀请，无需邮件。',
        )}
        action={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" disabled={invite.isPending}>
                <UserPlus strokeWidth={1.75} />
                {t('Invite', '邀请')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => invite.mutate('member')}>
                {t('As member', '邀请为成员')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => invite.mutate('admin')}>
                {t('As admin', '邀请为管理员')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />
      {link && <LinkBox link={link} onDone={() => setLink(null)} />}
      {people.isPending && <p className="text-muted-foreground">{t('Loading…', '加载中……')}</p>}
      {people.isError && (
        <Alert variant="destructive">
          <AlertDescription>{people.error.message}</AlertDescription>
        </Alert>
      )}
      {people.isSuccess && (
        <>
          <ul className="divide-y">
            {people.data.people.map((person) => (
              <PersonRow key={person.id} person={person} me={me} onRemove={setRemoving} />
            ))}
          </ul>
          {people.data.invites.length > 0 && (
            <Group title={t('Open links', '未使用的链接')}>
              <ul className="divide-y">
                {people.data.invites.map((item) => (
                  <InviteRow key={item.id} invite={item} />
                ))}
              </ul>
            </Group>
          )}
        </>
      )}
      <RemoveDialog person={removing} onOpenChange={(open) => !open && setRemoving(null)} />
    </div>
  )
}
