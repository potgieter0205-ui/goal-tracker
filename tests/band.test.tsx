import { expect, test } from 'claude-code/testing'

const BAND = {
  plugin: 'goal-band',
  component: 'AbovePrompt',
  requestId: 'above-prompt',
  props: { hasSurvey: false, isWorking: false, maxRows: 20, bodyColumns: 80, scroll: { offset: 0, bodyRows: 20 } },
} as const

test('the band shows the goal, tasks and percentage', async ($, on) => {
  on('tool.register', () => ({ value: { tool: 'mcp__goal-band__set_goal' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine band</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__goal-band__set_goal',
    goal: 'Ship the goal band',
    tasks: [
      { content: 'Write it', status: 'completed' },
      { content: 'Test it', status: 'in_progress' },
      { content: 'Share it', status: 'pending' },
      { content: 'Celebrate', status: 'pending' },
    ],
  })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text', text: /Ship the goal band/ }))?.text).toBe('Ship the goal band')
    expect((await ui.find({ type: 'Text', text: /%/ }))?.text).toBe(' 25%')
    expect((await ui.find({ type: 'Text', text: /Test it/ }))?.text).toBe('  ▸ Test it')
    expect((await ui.find({ type: 'Text', text: /engine band/ }))?.text).toBe('engine band')
    await ui.unmount()
  }
})

test('update_plan calls move the percentage', async ($, on) => {
  on('tool.register', () => ({ value: { tool: 'mcp__goal-band__set_goal' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine band</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({
    tool: 'mcp__ccd_turn__update_plan',
    items: [
      { content: 'A', status: 'in_progress' },
      { content: 'B', status: 'pending' },
    ],
  } as never)
  await $.tool.call({ tool: 'mcp__ccd_turn__update_plan', advance: true } as never)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /%/ }))?.text).toBe(' 50%')
  await ui.unmount()
})
