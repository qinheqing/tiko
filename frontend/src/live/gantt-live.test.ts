import { beforeEach, expect, test } from 'vitest'
import * as Y from 'yjs'
import type { AppNode } from '@/canvas/types'
import { LOCAL, LiveBinding } from '@/live/binding'

type Row = { id: string; title: string; start: string; end: string; parent?: string }
type Content = { rows: Row[]; milestones: unknown[]; links: unknown[]; [key: string]: unknown }

class Tab {
  doc = new Y.Doc()
  nodes: AppNode[] = []
  pulls = 0
  live = new LiveBinding(this.doc, () => this.pulls++)
  history = new Y.UndoManager([this.live.nodes, this.live.edges], {
    trackedOrigins: new Set([LOCAL]),
    captureTimeout: 0,
  })

  set(nodes: AppNode[]) {
    this.nodes = nodes
    this.live.push(this.nodes, [])
  }

  pull() {
    this.set(this.live.pullNodes(this.nodes))
  }

  content() {
    return (this.nodes[0].data as { content: Content }).content
  }

  edit(change: (content: Content) => Content) {
    const [node] = this.nodes
    this.set([{ ...node, data: { ...node.data, content: change(this.content()) } } as AppNode])
  }
}

const row = (id: string, extra: Partial<Row> = {}): Row => ({
  id,
  title: id,
  start: '2026-10-05',
  end: '2026-10-09',
  ...extra,
})

const plan = (rows: Row[]): Content => ({
  start: '2026-10-01',
  end: '2026-12-31',
  scale: 'week',
  labelWidth: 160,
  rows,
  milestones: [],
  links: [],
})

const gantt = (content: Content) =>
  ({
    id: 'g',
    type: 'module',
    position: { x: 0, y: 0 },
    data: { kind: 'gantt', content },
  }) as AppNode

const setRow = (id: string, change: Partial<Row>) => (content: Content) => ({
  ...content,
  rows: content.rows.map((r) => (r.id === id ? { ...r, ...change } : r)),
})

function sync(...tabs: Tab[]) {
  for (const from of tabs) {
    for (const to of tabs) {
      if (from !== to) Y.applyUpdate(to.doc, Y.encodeStateAsUpdate(from.doc), 'remote')
    }
  }
  for (const tab of tabs) tab.pull()
}

let ann: Tab
let bob: Tab

beforeEach(() => {
  ann = new Tab()
  bob = new Tab()
  ann.set([gantt(plan([row('a'), row('b', { parent: 'a' }), row('c')]))])
  sync(ann, bob)
})

test('a Gantt is kept a row per entry and reaches the other tab whole', () => {
  const data = ann.live.nodes.get('g')!.get('data') as Y.Map<unknown>
  expect(data.has('content')).toBe(false)
  expect([...(data.get('rows') as Y.Map<unknown>).keys()].sort()).toEqual(['a', 'b', 'c'])
  expect(bob.content()).toEqual(ann.content())
})

test('an edit of one row sends that row only', () => {
  ann.set([
    gantt(plan(Array.from({ length: 100 }, (_, i) => row(`r${i}`, { title: 'x'.repeat(80) })))),
  ])
  sync(ann, bob)
  const seen = Y.encodeStateVector(bob.doc)
  bob.edit(setRow('r50', { title: 'renamed' }))
  expect(Y.encodeStateAsUpdate(bob.doc, seen).length).toBeLessThan(300)
  sync(ann, bob)
  expect(ann.content().rows[50].title).toBe('renamed')
})

test('two people editing different rows both keep their change', () => {
  ann.edit(setRow('a', { title: "Ann's" }))
  bob.edit(setRow('c', { end: '2026-10-20' }))
  sync(ann, bob)
  for (const tab of [ann, bob]) {
    expect(tab.content().rows.map((r) => [r.title, r.end])).toEqual([
      ["Ann's", '2026-10-09'],
      ['b', '2026-10-09'],
      ['c', '2026-10-20'],
    ])
  }
})

test('a move and a date change of one row by two people both stay', () => {
  ann.edit((content) => ({ ...content, rows: [content.rows[2], ...content.rows.slice(0, 2)] }))
  bob.edit(setRow('c', { end: '2026-10-30' }))
  sync(ann, bob)
  for (const tab of [ann, bob]) {
    expect(tab.content().rows.map((r) => r.id)).toEqual(['c', 'a', 'b'])
    expect(tab.content().rows[0].end).toBe('2026-10-30')
  }
})

test('an edit made before a move by someone else arrived does not undo that move', () => {
  ann.edit((content) => ({ ...content, rows: [content.rows[2], ...content.rows.slice(0, 2)] }))
  Y.applyUpdate(bob.doc, Y.encodeStateAsUpdate(ann.doc), 'remote')
  // Bob writes before his canvas took Ann's move in.
  bob.edit(setRow('a', { title: "Bob's" }))
  sync(ann, bob)
  for (const tab of [ann, bob]) {
    expect(tab.content().rows.map((r) => [r.id, r.title])).toEqual([
      ['c', 'c'],
      ['a', "Bob's"],
      ['b', 'b'],
    ])
  }
})

test('undo takes back only this tab own row after someone else edited another', () => {
  ann.edit(setRow('a', { title: "Ann's" }))
  sync(ann, bob)
  bob.edit(setRow('c', { title: "Bob's" }))
  sync(ann, bob)
  ann.history.undo()
  sync(ann, bob)
  for (const tab of [ann, bob]) {
    expect(tab.content().rows.map((r) => r.title)).toEqual(['a', 'b', "Bob's"])
  }
})

test('a patch made from an older plan keeps an edit this tab has not pulled yet', () => {
  bob.edit(setRow('c', { title: 'New' }))
  // Ann's document has Bob's title; her canvas does not yet.
  Y.applyUpdate(ann.doc, Y.encodeStateAsUpdate(bob.doc), 'remote')
  const base = ann.content()
  const next = setRow('b', { start: '2026-10-06' })(base)
  expect(ann.live.patchData('g', { content: next }, { content: base })).toBe(true)
  sync(ann, bob)
  expect(bob.content().rows.map((r) => [r.title, r.start])).toEqual([
    ['a', '2026-10-05'],
    ['b', '2026-10-06'],
    ['New', '2026-10-05'],
  ])
})

test('an edit made before a removal by someone else was pulled ends in a pull', () => {
  bob.edit((c) => ({ ...c, rows: c.rows.filter((r) => r.id !== 'c') }))
  Y.applyUpdate(ann.doc, Y.encodeStateAsUpdate(bob.doc), 'remote')
  ann.pulls = 0
  ann.edit(setRow('a', { title: 'Ann' }))
  expect(ann.pulls).toBe(1)
  ann.pull()
  expect(ann.content().rows.map((r) => [r.id, r.title])).toEqual([
    ['a', 'Ann'],
    ['b', 'b'],
  ])
})

test('a patch of the content outside undo writes the rows that differ', () => {
  const next = setRow('b', { start: '2026-10-06' })(ann.content())
  const seen = Y.encodeStateVector(ann.doc)
  expect(ann.live.patchData('g', { content: next })).toBe(true)
  expect(Y.encodeStateAsUpdate(ann.doc, seen).length).toBeLessThan(200)
  sync(ann, bob)
  expect(bob.content().rows[1].start).toBe('2026-10-06')
})
