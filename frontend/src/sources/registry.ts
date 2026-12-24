import githubMarkDark from '@/sources/marks/github-dark.svg'
import githubMark from '@/sources/marks/github.svg'
import jiraMark from '@/sources/marks/jira.svg'
import linearMarkDark from '@/sources/marks/linear-dark.svg'
import linearMark from '@/sources/marks/linear.svg'
import { t } from '@/lib/i18n'

type TokenSay = { label: Say; intro: Say; none: Say; guide: string; guideLabel: Say }

/** What a person connects in My tracker when the tracker is read with one token of their own. */
type TokenForm = {
  /** The field's label: "GitHub token". */
  label: string
  /** What the token gives, said above the field. */
  intro: string
  /** The hint while no token is stored. */
  none: string
  /** A page that says which token to create, and the link's text. */
  guide: string
  guideLabel: string
}

type Say = [en: string, zh: string]

// Each sentence is read in the language of the moment, as the form shows it.
function tokenForm(form: TokenSay, base: object = {}): TokenForm {
  const say = ([en, zh]: Say) => ({
    get: () => t(en, zh),
    enumerable: true,
  })
  return Object.defineProperties(
    { ...base, guide: form.guide },
    {
      label: say(form.label),
      intro: say(form.intro),
      none: say(form.none),
      guideLabel: say(form.guideLabel),
    },
  ) as TokenForm
}

type Source = {
  /** The tracker's name inside a sentence: "Open in Jira". */
  name: string
  /** The tracker's own logo file, shown as it is and never recolored; the demo has none. */
  mark?: string
  /** The owner's own file for dark backgrounds, when one file does not suit both themes. */
  markDark?: string
  /** The key as a card shows it, when it is not the key itself. */
  shortKey?: (key: string, listName?: string) => string
  /** A key only this tracker uses, as a regular expression without anchors; typed or pasted
   *  on any instance it is this tracker's. Its last part is the number, for ranges. */
  keyPattern?: { prefix: string; number: string }
  /** A link to one of its tasks, as a regular expression without anchors. */
  linkPattern?: string
  /** What a person connects to read it: an account, or a token of their own. */
  credential?: 'account' | 'key'
  /** What the prefix of a bare key like `ENG-12` names in it, said in the prefix dialog. */
  prefixNoun?: string
  token?: TokenForm
}

const GITHUB_REPO = '[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9._-]+'
const LINEAR_ID = '[A-Za-z][A-Za-z0-9_]*-[1-9]\\d*'

/** The trackers tiko reads tasks from, as the web app names and marks them. */
const SOURCES: Record<string, Source> = {
  jira: { name: 'Jira', mark: jiraMark, prefixNoun: 'a project' },
  github: {
    name: 'GitHub',
    mark: githubMark,
    markDark: githubMarkDark,
    // Without its owner: `repo#12`.
    shortKey: (key) => key.slice(key.indexOf('/') + 1),
    keyPattern: { prefix: `${GITHUB_REPO}#`, number: '[1-9]\\d*' },
    linkPattern: `https?://(www\\.)?github\\.com/${GITHUB_REPO}/(issues|pull)/[1-9]\\d*([/?#]\\S*)?`,
    token: tokenForm({
      label: ['GitHub token', 'GitHub 令牌'],
      intro: [
        'With your own token you see issues and pull requests of private repositories it can read, ' +
          'and your GitHub cards refresh on your own request limit. Other people on a board see a ' +
          'private task only with a token of their own. A fine-grained token needs the repositories ' +
          'picked and read-only access to Issues and Pull requests.',
        '使用你自己的令牌，可以读取它有权限访问的私有仓库的议题和拉取请求，你的 GitHub 卡片也按你自己的请求额度刷新。画板上的其他人只有用自己的令牌才能看到私有任务。细粒度令牌需要勾选仓库，并对 Issues 和 Pull requests 授予只读权限。',
      ],
      none: [
        'No token yet. Public issues and pull requests work without one.',
        '还没有令牌。公开的议题和拉取请求无需令牌即可使用。',
      ],
      guide: 'https://docs.tiko.run/github-issues/#your-own-token',
      guideLabel: ['Which token to create', '该创建哪种令牌'],
    }),
  },
  caldav: {
    name: 'CalDAV',
    // By its list: a CalDAV id is long and means nothing to people.
    shortKey: (_key, listName) => listName || 'Task',
    credential: 'account',
  },
  linear: {
    name: 'Linear',
    mark: linearMark,
    markDark: linearMarkDark,
    credential: 'key',
    prefixNoun: 'a team',
    // Without its workspace: `ENG-12`.
    shortKey: (key) => key.slice(key.indexOf('/') + 1),
    keyPattern: { prefix: '[a-z0-9][a-z0-9-]*/[A-Z][A-Z0-9_]*-', number: '[1-9]\\d*' },
    linkPattern: `https?://linear\\.app/[A-Za-z0-9-]+/issue/${LINEAR_ID}([/?#]\\S*)?`,
    token: tokenForm({
      label: ['Linear API key', 'Linear API 密钥'],
      intro: [
        'With your own API key your Linear issues become live cards, read with what your key ' +
          'can see in your workspace. Other people on a board see them only with a key of their own.',
        '使用你自己的 API 密钥，你的 Linear 议议会成为实时卡片，读取范围以密钥在工作区中可见的内容为准。画板上的其他人只有用自己的密钥才能看到。',
      ],
      none: [
        'No key yet. Linear cards show only their keys until you connect one.',
        '还没有密钥。连接密钥之前，Linear 卡片只显示键。',
      ],
      guide: 'https://docs.tiko.run/linear/#your-api-key',
      guideLabel: ['How to create a key', '如何创建密钥'],
    }),
  },
  demo: { name: 'the demo tracker' },
}

export function sourceName(id: string) {
  return SOURCES[id]?.name ?? 'the tracker'
}

/** The name on its own, as on a button: "The demo tracker". */
export function sourceLabel(id: string) {
  const name = sourceName(id)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** What a key prefix names in the tracker: "a project" in Jira, "a team" in Linear. */
export function prefixNoun(id: string) {
  return SOURCES[id]?.prefixNoun ?? 'a prefix'
}

export function sourceMark(id: string) {
  return Object.hasOwn(SOURCES, id) ? SOURCES[id] : undefined
}

/** The key as a card shows it. */
export function shortKey(source: string | undefined, key: string, listName?: string) {
  const found = source && Object.hasOwn(SOURCES, source) ? SOURCES[source] : undefined
  return found?.shortKey ? found.shortKey(key, listName) : key
}

/** What a person connects to read the tracker: an account for CalDAV, a key for Linear, a token elsewhere. */
export function credentialName(id: string) {
  return SOURCES[id]?.credential ?? 'token'
}

/** Whether this version knows the tracker; a board from a newer tiko may name one it does not. */
export function isKnownSource(id: string) {
  return Object.hasOwn(SOURCES, id)
}

/** The keys of trackers read on any instance, as a regular expression without anchors. */
export const OWN_KEY_PATTERNS = Object.values(SOURCES).flatMap((s) =>
  s.keyPattern ? [`${s.keyPattern.prefix}${s.keyPattern.number}`] : [],
)

/** Their key prefixes, for ranges like `owner/repo#3 – #9`. */
export const OWN_KEY_PREFIXES = Object.values(SOURCES).flatMap((s) =>
  s.keyPattern ? [s.keyPattern.prefix] : [],
)

/** Links to their tasks. */
export const OWN_LINK_PATTERNS = Object.values(SOURCES).flatMap((s) =>
  s.linkPattern ? [s.linkPattern] : [],
)

/** The trackers a person connects with one token of their own, in the order My tracker lists them. */
export const TOKEN_SOURCES = Object.entries(SOURCES).flatMap(([id, s]) =>
  s.token ? [{ id, name: s.name, ...s.token }] : [],
)
