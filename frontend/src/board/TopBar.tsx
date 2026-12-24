import {
  ChevronDown,
  Download,
  Globe,
  History,
  House,
  Keyboard,
  KeyRound,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Search,
  Share2,
  Settings,
  SquareChevronRight,
  AlarmClock,
  Sun,
  SunMoon,
  Timer,
  Trash2,
  UserPlus,
  Vote,
} from 'lucide-react'
import { getVotes, votesKey } from '@/api/votes'
import { OPEN_VOTES_EVENT } from '@/voting/useVoting'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getAuthStatus, signOut } from '@/api/auth'
import { canEdit, copiesKey, downloadBoard, listCopies, type BoardSummary } from '@/api/boards'
import { RenameBoardForm, TrashBoardDialog } from '@/board/BoardActions'
import { DemoMark } from '@/board/DemoMark'
import { SignUpDialog } from '@/auth/SignUp'
import { SavedCopiesDialog } from '@/board/SavedCopies'
import { ShareDialog } from '@/board/ShareDialog'
import { Faces } from '@/live/Avatar'
import { useBoardPeople } from '@/live/presence'
import { ShortcutsDialog } from '@/board/ShortcutsDialog'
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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { setFocusVisible, useFocusVisible } from '@/focus/store'
import { useCommands } from '@/search/commands'
import { COMMANDS_PREFIX, setSearchOpen } from '@/search/palette'
import { setTimerPanelOpen } from '@/timers/panel'
import { formatShortcut, useShortcut } from '@/lib/shortcuts'
import { useTheme, type Theme } from '@/lib/theme'
import { openSettings } from '@/settings/store'
import { useNewBoard } from '@/home/actions'
import { clearRename, goTo } from '@/lib/navigation'
import { topOverlay } from '@/lib/overlays'
import { Scroller } from '@/components/Scroller'
import { useT } from '@/lib/i18n'

// Boards owned by someone else name the owner, so shared ones stand apart from your own.
function BoardItem({ board }: { board: BoardSummary }) {
  const me = useQuery({ queryKey: ['auth'], queryFn: getAuthStatus }).data?.me
  const foreign = me && board.owner && board.owner.id !== me.id
  return (
    <DropdownMenuRadioItem value={board.id} className="min-w-0">
      <span className="min-w-0 truncate">{board.name}</span>
      {board.public && (
        <Globe className="text-muted-foreground size-3.5 shrink-0" strokeWidth={1.75} />
      )}
      {foreign && (
        <span className="text-muted-foreground ml-auto max-w-24 shrink-0 truncate pl-3 text-[12px]">
          {board.owner?.name}
        </span>
      )}
    </DropdownMenuRadioItem>
  )
}

type Props = {
  boards: BoardSummary[]
  /** Admins only: boards nobody shared with them. */
  others?: BoardSummary[]
  current?: BoardSummary
  /** The board was just made: its name opens for typing. */
  renameOnOpen?: boolean
}

export function TopBar({ boards, others = [], current, renameOnOpen = false }: Props) {
  const t = useT()
  const { theme, setTheme } = useTheme()
  const themes = [
    { value: 'light', label: t('Light', '浅色'), Icon: Sun },
    { value: 'dark', label: t('Dark', '深色'), Icon: Moon },
    { value: 'system', label: t('System', '跟随系统'), Icon: Monitor },
  ] as const
  const focusVisible = useFocusVisible()
  const newBoard = useNewBoard()
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [sharing, setSharing] = useState(false)
  const people = useBoardPeople()
  const [deleting, setDeleting] = useState<BoardSummary | null>(null)

  useEffect(() => {
    if (!renameOnOpen || !current) return
    if (canEdit(current.my_role)) setRenaming(true)
    clearRename()
  }, [renameOnOpen, current])

  const me = useQuery({ queryKey: ['auth'], queryFn: getAuthStatus }).data?.me
  // The same query as the board's: shown once the board has a vote to look back at.
  const boardId = current?.id ?? ''
  const votes = useQuery({
    queryKey: votesKey(boardId),
    queryFn: () => getVotes(boardId),
    enabled: Boolean(current),
  }).data
  const hasVotes = Boolean(votes?.past.length)
  // Copies exist only on boards a key with full access touched: no item for everyone else.
  const copiesQuery = useQuery({
    queryKey: copiesKey(boardId),
    queryFn: () => listCopies(boardId),
    enabled: Boolean(current && canEdit(current.my_role)),
  })
  const copies = copiesQuery.data
  const [copiesOpen, setCopiesOpen] = useState(false)
  // A demo visitor has no account yet: nothing to share with, no password to come back by.
  const demoUntil = me?.demo_expires_at
  const [leaving, setLeaving] = useState(false)
  const [signingUp, setSigningUp] = useState(false)
  // A reload drops every cached board and task along with the session.
  const logout = useMutation({ mutationFn: signOut, onSuccess: () => window.location.reload() })

  useShortcut('help', () => setShortcutsOpen(true))
  useShortcut('settings', () => openSettings())
  useCommands([
    ...(current
      ? [
          {
            id: 'app:timers',
            title: t('Show reminders', '显示提醒'),
            group: 'Commands' as const,
            Icon: AlarmClock,
            keywords: 'timers alarms',
            run: () => setTimerPanelOpen(true),
          },
        ]
      : []),
    {
      id: 'app:focus',
      title: focusVisible
        ? t('Hide focus timer', '隐藏专注计时器')
        : t('Show focus timer', '显示专注计时器'),
      group: 'Commands',
      Icon: Timer,
      keywords: 'pomodoro music lofi',
      run: () => setFocusVisible(!focusVisible),
    },
    ...themes.map(({ value, label, Icon }) => ({
      id: `app:theme:${value}`,
      title: t('Switch to {name} theme', '切换到{name}主题').replace('{name}', label.toLowerCase()),
      group: 'Commands' as const,
      Icon,
      keywords: 'appearance mode',
      run: () => setTheme(value),
    })),
    {
      id: 'app:shortcuts',
      title: t('Keyboard shortcuts', '键盘快捷键'),
      group: 'Commands',
      Icon: Keyboard,
      shortcut: 'help',
      keywords: 'hotkeys keys help',
      run: () => setShortcutsOpen(true),
    },
    {
      id: 'app:settings',
      title: t('Open settings', '打开设置'),
      group: 'Commands',
      Icon: Settings,
      shortcut: 'settings',
      keywords: 'jira token connection preferences profile account',
      run: () => openSettings(),
    },
    ...(demoUntil
      ? []
      : [
          {
            id: 'app:password',
            title: t('Change password', '修改密码'),
            group: 'Commands' as const,
            Icon: KeyRound,
            keywords: 'security account',
            run: () => openSettings('security'),
          },
        ]),
    ...(current && !demoUntil
      ? [
          {
            id: 'app:share-board',
            title: t('Share board', '分享画板'),
            group: 'Commands' as const,
            Icon: Share2,
            keywords: 'access people members invite',
            run: () => setSharing(true),
          },
        ]
      : []),
    {
      id: 'app:new-board',
      title: t('New board', '新建画板'),
      group: 'Commands',
      Icon: Plus,
      keywords: 'create add',
      run: () => newBoard.mutate(),
    },
    ...(current
      ? [
          {
            id: 'app:home',
            title: t('Go to Home', '前往首页'),
            group: 'Commands' as const,
            Icon: House,
            keywords: 'all boards list',
            run: () => goTo(null),
          },
        ]
      : []),
    ...(current && canEdit(current.my_role)
      ? [
          {
            id: 'app:rename-board',
            title: t('Rename board', '重命名画板'),
            group: 'Commands' as const,
            Icon: Pencil,
            run: () => setRenaming(true),
          },
        ]
      : []),
    ...[...boards, ...others]
      .filter((board) => board.id !== current?.id)
      .map((board) => ({
        id: `board:${board.id}`,
        title: t('Go to board {name}', '前往画板 {name}').replace('{name}', board.name),
        group: 'Boards' as const,
        Icon: LayoutDashboard,
        keywords: 'open switch',
        run: () => goTo(board.id),
      })),
  ])

  return (
    <div
      ref={topOverlay}
      className="bg-card absolute top-4 left-4 z-10 flex items-center gap-1 rounded-lg border p-1 shadow-md"
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('Main menu', '主菜单')}
            data-tour="main-menu"
          >
            <Menu className="size-[18px]" strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {me && (
            <>
              <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
                <span className="truncate font-medium">{me.name}</span>
                {!demoUntil && (
                  <span className="text-muted-foreground truncate text-[12px]">{me.username}</span>
                )}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
            </>
          )}
          {current && (
            <DropdownMenuItem onSelect={() => setSearchOpen(true)}>
              <Search strokeWidth={1.75} />
              {t('Search', '搜索')}
              <DropdownMenuShortcut>{formatShortcut('search')[0]}</DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          {current && (
            <DropdownMenuItem onSelect={() => setSearchOpen(true, COMMANDS_PREFIX)}>
              <SquareChevronRight strokeWidth={1.75} />
              {t('Commands', '命令')}
              <DropdownMenuShortcut>{formatShortcut('commands')[0]}</DropdownMenuShortcut>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => openSettings()}>
            <Settings strokeWidth={1.75} />
            {t('Settings', '设置')}
            <DropdownMenuShortcut>{formatShortcut('settings')[0]}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setShortcutsOpen(true)}>
            <Keyboard strokeWidth={1.75} />
            {t('Keyboard shortcuts', '键盘快捷键')}
            <DropdownMenuShortcut>{formatShortcut('help')[0]}</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <SunMoon strokeWidth={1.75} />
              {t('Theme', '主题')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => setTheme(value as Theme)}
              >
                {themes.map(({ value, label, Icon }) => (
                  <DropdownMenuRadioItem key={value} value={value}>
                    <Icon strokeWidth={1.75} />
                    {label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          {current && (
            <DropdownMenuItem onSelect={() => setTimerPanelOpen(true)}>
              <AlarmClock strokeWidth={1.75} />
              {t('Reminders', '提醒')}
            </DropdownMenuItem>
          )}
          <DropdownMenuCheckboxItem checked={focusVisible} onCheckedChange={setFocusVisible}>
            <Timer strokeWidth={1.75} />
            {t('Focus timer', '专注计时器')}
          </DropdownMenuCheckboxItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => (demoUntil ? setLeaving(true) : logout.mutate())}
            disabled={logout.isPending}
          >
            <LogOut strokeWidth={1.75} />
            {t('Sign out', '退出登录')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <TrashBoardDialog board={deleting} onOpenChange={(open) => !open && setDeleting(null)} />
      <Dialog open={leaving} onOpenChange={setLeaving}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('Leave the demo?', '退出演示？')}</DialogTitle>
            <DialogDescription>
              {t(
                'Without an account your boards cannot be opened again after you sign out. They are deleted in a week. Sign up first to keep them.',
                '没有账号，退出登录后你的画板将无法再次打开，并会在一周后删除。请先注册以保留它们。',
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaving(false)}>
              {t('Cancel', '取消')}
            </Button>
            <Button
              variant="destructive"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
            >
              {t('Sign out', '退出登录')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {current && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('Home', '首页')}
          title={t('Home', '首页')}
          onClick={() => goTo(null)}
        >
          <House className="size-[18px]" strokeWidth={1.75} />
        </Button>
      )}
      {renaming && current ? (
        <RenameBoardForm board={current} onDone={() => setRenaming(false)} />
      ) : (
        current && (
          // A key may save the first copy while the board is open: asked again on every open.
          <DropdownMenu onOpenChange={(open) => open && void copiesQuery.refetch()}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="max-w-64 text-[14px] font-normal">
                <span className="truncate">{current.name}</span>
                <ChevronDown strokeWidth={1.75} data-icon="inline-end" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-72">
              <Scroller viewportClassName="max-h-80 overflow-x-hidden">
                <DropdownMenuRadioGroup value={current.id} onValueChange={(id) => goTo(id)}>
                  {boards.map((board) => (
                    <BoardItem key={board.id} board={board} />
                  ))}
                  {others.length > 0 && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel className="text-muted-foreground text-[12px] font-medium">
                        {t('Other boards', '其他画板')}
                      </DropdownMenuLabel>
                      {others.map((board) => (
                        <BoardItem key={board.id} board={board} />
                      ))}
                    </>
                  )}
                </DropdownMenuRadioGroup>
              </Scroller>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => goTo(null)}>
                <LayoutGrid strokeWidth={1.75} />
                {t('All boards', '全部画板')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => newBoard.mutate()} disabled={newBoard.isPending}>
                <Plus strokeWidth={1.75} />
                {t('New board', '新建画板')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => window.dispatchEvent(new Event(OPEN_VOTES_EVENT))}>
                <Vote strokeWidth={1.75} />
                {t('Votes', '投票')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => downloadBoard(current.id)}>
                <Download strokeWidth={1.75} />
                {t('Export board', '导出画板')}
              </DropdownMenuItem>
              {canEdit(current.my_role) && (
                <DropdownMenuItem onSelect={() => setRenaming(true)}>
                  <Pencil strokeWidth={1.75} />
                  {t('Rename board', '重命名画板')}
                </DropdownMenuItem>
              )}
              {copies && copies.length > 0 && (
                <DropdownMenuItem onSelect={() => setCopiesOpen(true)}>
                  <History strokeWidth={1.75} />
                  {t('Saved copies…', '已保存副本……')}
                </DropdownMenuItem>
              )}
              {current.my_role === 'owner' && (
                <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(current)}>
                  <Trash2 strokeWidth={1.75} />
                  {t('Move to trash…', '移入回收站……')}
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      )}
      {current && current.my_role === 'viewer' && (
        <Badge variant="outline" className="text-muted-foreground mx-1">
          {t('View only', '仅可查看')}
        </Badge>
      )}
      {current?.public && (
        <Badge variant="outline" className="text-muted-foreground mx-1">
          {t('Public', '公开')}
        </Badge>
      )}
      {demoUntil && (
        <>
          <DemoMark expiresAt={demoUntil} />
          <Button
            variant="ghost"
            size="sm"
            className="text-[14px] font-normal"
            onClick={() => setSigningUp(true)}
          >
            <UserPlus strokeWidth={1.75} />
            {t('Sign up to keep it', '注册以保留')}
          </Button>
        </>
      )}
      <SignUpDialog open={signingUp} onOpenChange={setSigningUp} />
      {current && copies && (
        <SavedCopiesDialog
          key={current.id}
          board={current}
          copies={copies}
          open={copiesOpen}
          onOpenChange={setCopiesOpen}
        />
      )}
      {current && hasVotes && (
        <Button
          variant="ghost"
          size="sm"
          className="text-[14px] font-normal"
          onClick={() => window.dispatchEvent(new Event(OPEN_VOTES_EVENT))}
        >
          <Vote strokeWidth={1.75} />
          {t('Votes', '投票')}
        </Button>
      )}
      {current && !demoUntil && (
        <>
          <Button
            variant="ghost"
            size="sm"
            className="text-[14px] font-normal"
            onClick={() => setSharing(true)}
          >
            <Share2 strokeWidth={1.75} />
            {t('Share', '分享')}
          </Button>
          <ShareDialog board={current} open={sharing} onOpenChange={setSharing} />
          <Faces people={people} />
        </>
      )}
    </div>
  )
}
