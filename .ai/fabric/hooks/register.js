// MCPL Fabric panel: the in-app view. It draws; it never approves.
// The approval itself stays with the settings hook (scripts/gate.mjs) and the host's own prompt.
// This module reads the record in <project>/.ai/state/fabric/ and writes nothing there.
import { classify, classifyCommand, WORDS } from '../scripts/lib/classify.mjs'
import { EMPTY, KIND_WORDS, RESULT_WORDS, clock, modeFrom, parseLedger, statusText, summarize, toMarkdown } from '../scripts/lib/summary.mjs'

const PANE = 'mcpl-fabric'
const TABS = [['now', 'Now', '1'], ['rules', 'Rules', '2'], ['asked', 'Asked', '3'], ['touched', 'Files', '4'], ['tangents', 'Side sessions', '5']]
const ROWS = 14

let tab = 'now'
let dir = null
let view = EMPTY
let pending = null // a governed write that is waiting for the person right now
let note = '' // why the record could not be read, when it could not
let agents = []
let lastTangent = ''
let isAutoOpen = true

// Read the record again. Paths and outcomes only: the record holds no file contents.
async function load($) {
  try {
    if (dir === null) dir = await $.session.cwd()
    const base = dir + '/.ai/state/fabric/'
    let ledger = ''
    let stored = null
    if (await $.fs.exists(base + 'ledger.jsonl')) ledger = String(await $.fs.read(base + 'ledger.jsonl'))
    if (await $.fs.exists(base + 'mode.json')) stored = JSON.parse(String(await $.fs.read(base + 'mode.json')))
    const parsed = parseLedger(ledger)
    view = summarize(parsed.events, modeFrom(stored, new Date()), parsed.skipped)
    note = ''
  } catch {
    note = 'The record could not be read from here. In a terminal: node .ai/fabric/scripts/fabric.mjs status'
  }
  try {
    agents = await $.agent.list()
  } catch {
    agents = []
  }
}

// A side session is a fork: it starts from this conversation, works apart, and only its answer comes back.
async function startTangent($, text) {
  const task = String(text ?? '').trim()
  if (!task) return 'Type the side question after /tangent, for example: /tangent compare the two export formats'
  try {
    const started = await $.agent.spawn({ prompt: task, description: task.slice(0, 60), subagentType: 'fork' })
    if (started.deny) return 'The side session did not start: ' + started.deny + '. You can also type: /subtask ' + task
    return 'Side session started. It works apart from this chat and its answer arrives here as a message.'
  } catch {
    return 'The side session did not start. You can also type: /subtask ' + task
  }
}

function targetOf(e) {
  if (e.tool === 'Bash') return { kind: classifyCommand(e.command), target: 'shell command' }
  if (e.tool === 'Read') return { kind: null, target: '' }
  const path = String(e.file_path ?? e.notebook_path ?? '')
  return { kind: classify(path), target: dir && path.startsWith(dir + '/') ? path.slice(dir.length + 1) : path }
}

export function register(on) {
  on('session.start', async ($, e, next) => {
    await load($)
    // Full access ends on a clock, and a person can change it in a terminal, so look again twice a minute.
    $.clock.every(30000, async () => {
      await load($)
      $.ui.invalidate('ui.render')
    })
    try {
      await $.command.register({ name: 'fabric', description: 'Show rules in effect, what you were asked, and files the AI touched', argumentHint: '[rules|asked|files|sessions|quiet|auto]', immediate: true })
      await $.command.register({ name: 'tangent', description: 'Start a side session from this chat; only its answer comes back', argumentHint: '<side question>' })
    } catch {
      // Another plugin owns one of the names. The panel still opens when a governed write happens.
    }
    return next(e)
  })

  on('command.run', { command: 'fabric' }, async ($, e) => {
    const word = String(e.args ?? '').trim().toLowerCase()
    if (word === 'quiet' || word === 'auto') {
      isAutoOpen = word === 'auto'
      return { text: isAutoOpen ? 'The panel will open by itself when a rule, memory or constraint write is waiting for you.' : 'The panel will stay closed until you type /fabric.', isTextDisplayOnly: true }
    }
    const wanted = { rules: 'rules', asked: 'asked', files: 'touched', sessions: 'tangents' }[word]
    if (wanted) tab = wanted
    await load($)
    await $.ui.open({ id: PANE, title: 'MCPL Fabric', focus: true, closeOnEscape: true })
    $.ui.invalidate('ui.render')
    return {}
  })

  on('command.run', { command: 'tangent' }, async ($, e) => {
    lastTangent = await startTangent($, e.args)
    await load($)
    $.ui.invalidate('ui.render')
    return { text: lastTangent, isTextDisplayOnly: true }
  })

  // The tool decides the card. This hook observes: it always passes the call on and returns its result unchanged.
  on('tool.call', { tool: ['Write', 'Edit', 'NotebookEdit', 'Bash', 'Read'] }, async ($, e, next) => {
    const { kind, target } = targetOf(e)
    if (kind) {
      pending = { kind, target }
      tab = 'asked'
      $.ui.invalidate('ui.render')
      if (isAutoOpen) {
        try {
          await $.ui.open({ id: PANE, title: 'MCPL Fabric' })
        } catch {
          // Already open, or no room for a pane. The band above the prompt still shows the wait.
        }
      }
    }
    try {
      return await next(e)
    } finally {
      pending = null
      await load($)
      $.ui.invalidate('ui.render')
    }
  })

  on('turn.complete', async ($, e, next) => {
    await load($)
    $.ui.invalidate('ui.render')
    return next(e)
  })

  // The band above the prompt: only when something needs to be seen. Words carry it, not colour alone.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { Box, Text } = $.ui.resolve(e)
    const rows = []
    if (view.mode.full_access) {
      rows.push(Text({ bold: true, inverse: true, color: 'red', wrap: 'wrap', children: [' FULL ACCESS ON until ' + clock(view.mode.until) + ' '] }))
      rows.push(Text({ color: 'red', wrap: 'wrap', children: ['The AI is NOT asking before it writes rules, memory or constraints. Turn off in a terminal: node .ai/fabric/scripts/fabric.mjs full-access off'] }))
    }
    if (pending) rows.push(Text({ bold: true, color: 'yellow', wrap: 'wrap', children: ['Waiting for you: the AI wants to change ' + WORDS[pending.kind] + ' (' + pending.target + '). Approve only if you asked for that.'] }))
    if (rows.length === 0) return next(e)
    return Box({ flexDirection: 'column', children: rows })
  })

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE) return next(e)
    const { Box, Text, Button, Input } = $.ui.resolve(e)
    const line = (text, props) => Text({ wrap: 'truncate-middle', ...props, children: [text] })
    const dim = (text) => line(text, { dimColor: true, wrap: 'wrap' })
    const copy = (key, label, text) =>
      Button({
        key,
        label,
        onPress: async () => {
          const done = await $.ui.copy({ text })
          $.ui.toast(done.isCopied ? 'Copied' : 'Could not copy here. In a terminal: node .ai/fabric/scripts/fabric.mjs status')
        },
      })
    const copyRow = (card) => Box({ flexDirection: 'row', columnGap: 2, children: [copy('copy-' + card, 'Copy', card === 'all' ? statusText(view) : toMarkdown(view, card).replace(/[|#*_]/g, '').replace(/ +/g, ' ')), copy('copy-md-' + card, 'Copy as Markdown', toMarkdown(view, card))] })
    const more = (all) => (all.length > ROWS ? [dim('and ' + (all.length - ROWS) + ' more. Copy gives all of them.')] : [])

    const tabs = Box({
      flexDirection: 'row',
      columnGap: 3,
      flexWrap: 'wrap',
      children: TABS.map(([name, label, hotkey]) =>
        Button({
          key: 'tab-' + name,
          label,
          hotkey,
          plain: true,
          dimColor: tab !== name,
          onPress: () => {
            tab = name
            $.ui.invalidate('ui.render')
          },
        }),
      ),
    })

    const gate = view.mode.full_access
      ? Text({ bold: true, inverse: true, color: 'red', wrap: 'wrap', children: [' FULL ACCESS ON until ' + clock(view.mode.until) + ': the AI is not asking first '] })
      : Text({ bold: true, color: 'green', wrap: 'wrap', children: ['Approval gate ON: rule, memory and constraint writes ask you first'] })

    let body
    if (tab === 'now') {
      const lastAsked = view.asked[0]
      const lastTouched = view.touched[0]
      body = [
        ...(pending ? [Text({ bold: true, color: 'yellow', wrap: 'wrap', children: ['Waiting for you: ' + WORDS[pending.kind] + ' (' + pending.target + ')'] })] : []),
        line('Rules in effect: ' + view.rules.length),
        line('Times you were asked: ' + view.asked.filter((a) => a.result === 'asked').length + (view.asked.some((a) => a.result !== 'asked') ? '   Not asked (full access): ' + view.asked.filter((a) => a.result !== 'asked').length : '')),
        line('Last asked about: ' + (lastAsked ? lastAsked.target + '  ' + clock(lastAsked.time) : 'nothing yet')),
        line('Last file touched: ' + (lastTouched ? lastTouched.op + ' ' + lastTouched.path + '  ' + clock(lastTouched.time) : 'nothing yet')),
        ...(view.counts.skipped ? [dim(view.counts.skipped + ' line(s) in the record could not be read and were left out.')] : []),
        copyRow('all'),
      ]
    } else if (tab === 'rules') {
      body = [
        dim('Instruction files loaded in the latest session.'),
        ...(view.rules.length ? view.rules.slice(0, ROWS).map((r) => line(r.path + '   [' + r.scope + ', ' + r.why + ']')) : [dim('None recorded yet. They appear when a session loads them.')]),
        ...more(view.rules),
        copyRow('rules'),
      ]
    } else if (tab === 'asked') {
      body = [
        dim('Writes to rules, memory and constraints, newest first.'),
        ...(view.asked.length ? view.asked.slice(0, ROWS).map((a) => line(clock(a.time) + '  ' + (RESULT_WORDS[a.result] ?? a.result) + ': ' + (KIND_WORDS[a.kind] ?? a.kind) + '  ' + a.target, a.result === 'asked' ? {} : { color: 'red' })) : [dim('Nothing yet.')]),
        ...more(view.asked),
        copyRow('asked'),
      ]
    } else if (tab === 'touched') {
      body = [
        dim('Files the AI read or wrote, newest first. Paths only, never contents.'),
        ...(view.touched.length ? view.touched.slice(0, ROWS).map((t) => line(clock(t.time) + '  ' + t.op + '  ' + t.path + (t.kind ? '   <' + (KIND_WORDS[t.kind] ?? t.kind) + '>' : '') + (t.full_access ? '   (full access)' : ''))) : [dim('Nothing yet.')]),
        ...more(view.touched),
        copyRow('touched'),
      ]
    } else {
      body = [
        dim('A side session starts from this chat, works apart, and only its answer comes back here.'),
        Input({
          key: 'tangent',
          label: 'Side question',
          placeholder: 'Type it and press Enter',
          value: '',
          submitLabel: 'start',
          onSubmit: async (value) => {
            lastTangent = await startTangent($, value)
            await load($)
            $.ui.invalidate('ui.render')
          },
        }),
        ...(lastTangent ? [dim(lastTangent)] : []),
        ...(agents.length ? agents.slice(0, ROWS).map((a) => line(a.taskStatus + '  ' + (a.type === 'fork' ? 'side session' : a.type) + '  ' + (a.description || a.label))) : [dim('No side sessions or helpers are running.')]),
        dim('To read or steer one: the list under the prompt, then Enter.'),
      ]
    }

    return Box({ flexDirection: 'column', children: [gate, tabs, ...(note ? [Text({ color: 'yellow', wrap: 'wrap', children: [note] })] : []), Text({ children: [' '] }), ...body] })
  })
}
