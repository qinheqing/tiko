// Small drawings in the board's own look, one per tour step, after the feature loops on
// tiko.run. Plain markup and CSS: no media files, the theme's colors, still under reduced motion.
// Keys, names and tasks are made up.
import '@/onboarding/loops.css'
import { t } from '@/lib/i18n'
import type { StepId } from '@/onboarding/tour'

const card = (key: string, title: string, type: string, extra = '', style = '') =>
  `<div class="tl-card${extra}" style="${style}"><span class="tl-ty ${type}"></span><span class="tl-k">${key}</span>${title}</div>`

const lozenge = (status: 'todo' | 'progress' | 'done', text: string) =>
  `<span class="tl-lz ${status}">${text}</span>`

export function loops(): Record<StepId, string> {
  return {
    welcome: `<div class="tl-art tl-live">
    <span class="tl-chip"><i></i>${t('Synced just now', '刚刚同步')}</span>
    ${card(
      'DEMO-12',
      `${t('Retry payments', '重试支付')}${lozenge('progress', t('In progress', '进行中'))}`,
      'story',
      '',
      '--y:40px',
    )}
    ${card(
      'DEMO-18',
      `${t('Billing cron', '账单定时任务')}<span class="tl-swap">${lozenge(
        'progress',
        t('In review', '评审中'),
      )}${lozenge('done', t('Done', '已完成'))}</span>`,
      'task',
      ' tl-turning',
      '--y:84px',
    )}
    ${card(
      'DEMO-27',
      `${t('Flaky login test', '不稳定的登录测试')}${lozenge('todo', t('To do', '待办'))}`,
      'bug',
      '',
      '--y:128px',
    )}
  </div>`,

    add: `<div class="tl-art tl-add">
    <div class="tl-in">
      <span class="tl-q tl-q1" style="--n:7ch">DEMO-12</span>
      <span class="tl-q tl-q2" style="--n:14ch">project = DEMO</span>
      <span class="tl-q tl-q3" style="--n:22ch">tracker.example/DEMO-7</span>
    </div>
    ${card('DEMO-12', t('Retry payments', '重试支付'), 'story', ' tl-c1', '--y:64px')}
    ${card('DEMO-14', t('Invoice export', '发票导出'), 'task', ' tl-c2', '--y:104px')}
    ${card('DEMO-7', t('Card for a pasted link', '粘贴链接生成的卡片'), 'bug', ' tl-c3', '--y:144px')}
  </div>`,

    search: `<div class="tl-art tl-find">
    <div class="tl-pal">
      <div class="tl-pal-in"><span class="tl-typed">status:</span><span class="tl-filter">${t('Status: In review', '状态：评审中')}</span><i></i></div>
      <div class="tl-row on"><span class="tl-ty task"></span><span class="tl-k">DEMO-18</span><span>${t('Billing cron', '账单定时任务')}</span><small>${t('In review', '评审中')}</small></div>
      <div class="tl-row"><span class="tl-ty story"></span><span class="tl-k">DEMO-31</span><span>${t('New pricing page', '新定价页')}</span><small>${t('In review', '评审中')}</small></div>
      <div class="tl-row"><span class="tl-ty bug"></span><span class="tl-k">DEMO-40</span><span>${t('Typo in footer', '页脚错别字')}</span><small>${t('In review', '评审中')}</small></div>
    </div>
  </div>`,

    timer: `<div class="tl-art tl-wait">
    <span class="tl-list">${t('Reminders', '提醒')} <b>1</b></span>
    <span class="tl-cube"><span class="tl-run">2m</span><span class="tl-fired">●</span></span>
    ${card('DEMO-18', `Billing cron${lozenge('progress', 'In review')}`, 'task', '', '--x:72px;--y:46px')}
    <div class="tl-went"><b>${t('Ping QA about the cron', '提醒 QA 关注定时任务')}</b><small>${t('On DEMO-18 · Went off at 15:30', '在 DEMO-18 上 · 响铃于 15:30')}</small></div>
  </div>`,

    gantt: `<div class="tl-art tl-plan">
    <div class="tl-gm">
      <div class="tl-gm-head">${t('Oct', '10月')}<span>5</span><span>12</span><span>19</span><span>26</span></div>
      <div class="tl-gm-row"><i class="progress" style="--l:6%;--w:38%"></i></div>
      <div class="tl-gm-row"><i class="done" style="--l:24%;--w:34%;--t:0.25s"></i></div>
      <div class="tl-gm-row"><i class="tl-dropped" style="--l:60%;--w:30%;--t:0.5s"></i></div>
      <span class="tl-gm-today"></span>
    </div>
    ${card('DEMO-12', 'Retry payments', 'story', ' tl-dragged', '--x:24px;--y:142px')}
  </div>`,

    focus: `<div class="tl-art tl-focus">
    <div class="tl-capsule">
      <span class="tl-play"></span>
      <b>24:59</b>
      <span class="tl-eq"><i></i><i></i><i></i><i></i></span>
    </div>
    <div class="tl-track"><span>${t('Rain on the window', '窗上的雨声')}</span><i></i></div>
  </div>`,

    arrange: `<div class="tl-art tl-arrange">
    <div class="tl-fr"><b>${t('Ideas', '想法')}</b></div>
    <i class="tl-st yellow">${t('Split the cron', '拆分定时任务')}</i>
    <i class="tl-st blue">${t('Ask QA first', '先问 QA')}</i>
    <span class="tl-guide"></span>
  </div>`,
  }
}
