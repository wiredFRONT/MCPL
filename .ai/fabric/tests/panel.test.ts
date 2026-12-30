// Run from .ai/fabric: claude plugin test
import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'mcpl-fabric', component: 'Pane', requestId: 'mcpl-fabric', surface: 'terminal',
  viewport: { columns: 100, rows: 30 },
  props: { title: 'MCPL Fabric', isFocused: true, bodyColumns: 60, placement: 'inline', scroll: { offset: 0, bodyRows: 10 }, view: {} },
} as const
const BAND = { plugin: 'mcpl-fabric', component: 'AbovePrompt', surface: 'terminal', viewport: { columns: 100, rows: 30 }, props: {} } as const

const ev = (name: string, subject: string, data: object) =>
  JSON.stringify({ specversion: '1.0', id: name + subject, source: '/mcpl/fabric', type: 'io.github.wiredfront.mcpl.fabric.' + name, time: '2026-12-29T10:15:00.000Z', subject, session: 's1', data: { schema: 1, ...data } })
const LEDGER = [
  ev('rule.loaded', 'CLAUDE.md', { memory_type: 'Project', load_reason: 'session_start' }),
  ev('gate.asked', 'AGENTS.md', { kind: 'rule', tool: 'Write' }),
  ev('file.touched', 'src/app.ts', { op: 'write' }),
  'not json',
].join('\n')

// Everything the panel reaches for, answered from fixed data. `copied` and `opened` let a test see what it did.
function host(on: any, mode: object | null, spawn: object = { model: 'm', agentId: 'a1' }) {
  const seen = { copied: [] as string[], opened: [] as any[], spawned: [] as any[], toasts: [] as string[] }
  on('session.cwd', () => ({ value: '/work' }))
  on('fs.exists', ($: any, e: any) => ({ value: e.path.endsWith('ledger.jsonl') || (mode !== null && e.path.endsWith('mode.json')) }))
  on('fs.read', ($: any, e: any) => ({ value: e.path.endsWith('mode.json') ? JSON.stringify(mode) : LEDGER }))
  on('agent.list', () => ({ value: [] }))
  on('agent.spawn', ($: any, e: any) => { seen.spawned.push(e); return spawn })
  on('command.register', () => ({ value: undefined }))
  on('ui.open', ($: any, e: any) => { seen.opened.push(e); return { value: { isPlaced: true } } })
  on('ui.copy', ($: any, e: any) => { seen.copied.push(e.text); return { value: { isCopied: true } } })
  on('ui.toast', ($: any, e: any) => { seen.toasts.push(e.text); return { value: undefined } })
  on('session.start', () => ({ cwd: '/work' }))
  on('tool.call', () => ({ result: 'ok' }))
  return seen
}
const start = ($: any) => $.session.start({ surface: 'terminal', isInteractive: true, cwd: '/work' })
const far = '2999-01-01T00:00:00.000Z'

test('the panel shows the gate, the counts, and each card from the record', async ($, on) => {
  host(on, null)
  await start($)
  await $.command.run({ command: 'fabric', args: '' })
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /Approval gate ON/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'Rules in effect: 1' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /1 line\(s\) in the record could not be read/ })).toBeDefined()
  await ui.press({ key: 'tab-rules' })
  expect(await ui.find({ type: 'Text', text: /CLAUDE\.md.*Project, session_start/ })).toBeDefined()
  await ui.press({ key: 'tab-asked' })
  expect(await ui.find({ type: 'Text', text: /You were asked: standing rule\s+AGENTS\.md/ })).toBeDefined()
  await ui.press({ key: 'tab-touched' })
  expect(await ui.find({ type: 'Text', text: /write\s+src\/app\.ts/ })).toBeDefined()
})

test('copy as Markdown puts a table on the clipboard', async ($, on) => {
  const seen = host(on, null)
  await start($)
  await $.command.run({ command: 'fabric', args: 'asked' })
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'copy-md-asked' })
  expect(seen.copied[0]).toContain('| Time | Outcome | Kind | Target |')
  expect(seen.copied[0]).toContain('AGENTS.md')
  expect(seen.toasts).toEqual(['Copied'])
})

test('full access shows in the band above the prompt and in the panel, in words', async ($, on) => {
  host(on, { full_access: true, until: far })
  await start($)
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /FULL ACCESS ON until/ })).toBeDefined()
  expect(await band.find({ type: 'Text', text: /NOT asking/ })).toBeDefined()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /FULL ACCESS ON/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /Approval gate ON/ })).toBeUndefined()
})

test('full access that has run out is shown as off', async ($, on) => {
  host(on, { full_access: true, until: '2000-01-01T00:00:00.000Z' })
  await start($)
  const band = await $.ui.mount(BAND)
  expect(await band.find({ type: 'Text', text: /FULL ACCESS/ })).toBeUndefined()
})

test('a write to a rule file opens the panel on the asked card and passes the call on unchanged', async ($, on) => {
  const seen = host(on, null)
  await start($)
  const out = await $.tool.call({ tool: 'Write', file_path: '/work/CLAUDE.md', content: 'x' })
  expect(out).toEqual({ result: 'ok' })
  expect(seen.opened.map((o) => o.id)).toEqual(['mcpl-fabric'])
  expect(seen.opened[0].focus).toBeUndefined()
  const ui = await $.ui.mount(PANE)
  expect(await ui.find({ type: 'Text', text: /Writes to rules, memory and constraints/ })).toBeDefined()
})

test('an ordinary write does not open the panel; /fabric quiet keeps it closed for a rule write too', async ($, on) => {
  const seen = host(on, null)
  await start($)
  await $.tool.call({ tool: 'Write', file_path: '/work/src/app.ts', content: 'x' })
  await $.command.run({ command: 'fabric', args: 'quiet' })
  await $.tool.call({ tool: 'Edit', file_path: '/work/AGENTS.md', old_string: 'a', new_string: 'b' })
  expect(seen.opened).toEqual([])
})

test('/tangent starts a fork of this chat and says so', async ($, on) => {
  const seen = host(on, null)
  await start($)
  const answer = await $.command.run({ command: 'tangent', args: 'compare the two export formats' })
  expect(seen.spawned[0].subagentType).toBe('fork')
  expect(seen.spawned[0].prompt).toBe('compare the two export formats')
  expect(answer.text).toMatch(/^Side session started/)
})

test('/tangent that is refused gives the reason and the built-in command to use instead', async ($, on) => {
  host(on, null, { deny: 'forks are turned off' })
  await start($)
  const answer = await $.command.run({ command: 'tangent', args: 'try the other fix' })
  expect(answer.text).toContain('forks are turned off')
  expect(answer.text).toContain('/subtask try the other fix')
})
