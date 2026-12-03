import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Goal, Task, TaskStatus } from '../types'

const goal = atom({ plugin: 'goal-band', key: 'goal' } as const, null)
const isCollapsed = atom({ plugin: 'goal-band', key: 'isCollapsed' } as const, false)

const TOOL = 'mcp__goal-band__set_goal'

const GUIDE = [
  'A band above the prompt shows this chat\'s goal, its tasks and percentage complete.',
  `At the start of a task, call ${TOOL} with a one-line goal and the tasks that reach it;`,
  'call it again whenever a task starts or finishes, sending the whole list each time.',
  'Calls to the desktop task list (update_plan) or TodoWrite also update the band.',
].join(' ')

const STATUSES: readonly TaskStatus[] = ['pending', 'in_progress', 'completed']

function toTasks(raw: unknown): Task[] {
  if (!Array.isArray(raw)) {
    return []
  }

  return raw.flatMap(item => {
    const content = typeof item?.content === 'string' ? item.content : undefined
    const status = STATUSES.includes(item?.status) ? (item.status as TaskStatus) : 'pending'

    return content ? [{ content, status }] : []
  })
}

function percent(tasks: readonly Task[]): number {
  if (tasks.length === 0) {
    return 0
  }

  const done = tasks.filter(t => t.status === 'completed').length

  return Math.round((done / tasks.length) * 100)
}

// Applies an update_plan call (items / advance / done / start) to the current tasks.
function applyPlan(tasks: Task[], input: Record<string, unknown>): Task[] {
  let next = Array.isArray(input.items) ? toTasks(input.items) : tasks.map(t => ({ ...t }))
  const mark = (i: number, status: TaskStatus) => {
    const task = next[i]
    if (task) {
      next[i] = { ...task, status }
    }
  }

  if (input.advance === true) {
    mark(next.findIndex(t => t.status === 'in_progress'), 'completed')
    mark(next.findIndex(t => t.status === 'pending'), 'in_progress')
  }

  if (Array.isArray(input.done)) {
    for (const n of input.done) {
      if (typeof n === 'number') {
        mark(n - 1, 'completed')
      }
    }
  }

  if (typeof input.start === 'number' && next[input.start - 1]) {
    next = next.map(t => (t.status === 'in_progress' ? { ...t, status: 'pending' as const } : t))
    mark(input.start - 1, 'in_progress')
  }

  return next
}

function firstLine(text: string, max = 120): string {
  const line = text.trim().split('\n')[0] ?? ''

  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.tool.register({
      name: 'set_goal',
      description:
        'Set the goal of this chat and the tasks that reach it, shown to the user in a band with percentage complete. Send the whole task list every call.',
      isDeferred: false,
      inputSchema: {
        type: 'object',
        properties: {
          goal: { type: 'string', description: 'One line: what this chat is trying to achieve.' },
          tasks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                content: { type: 'string' },
                status: { type: 'string', enum: STATUSES },
              },
              required: ['content', 'status'],
            },
          },
        },
        required: ['goal', 'tasks'],
      },
    })

    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)

    return {
      ...result,
      sections: [...result.sections, { id: 'goal-band:guide', text: GUIDE, scope: 'session' }],
    }
  })

  // Until the model sets a goal, the chat's first prompt stands in for it.
  on('prompt.submit', async ($, e, next) => {
    const text = firstLine(e.text)
    if (text && !text.startsWith('/')) {
      await update($, goal, g => g ?? { goal: text, tasks: [] })
    }

    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: TOOL }, async ($, e) => {
    const input = e as unknown as Record<string, unknown>
    const tasks = toTasks(input.tasks)
    const text = typeof input.goal === 'string' && input.goal.trim() ? firstLine(input.goal) : undefined

    const saved = await update($, goal, g => ({ goal: text ?? g?.goal ?? 'Untitled goal', tasks }))

    return { result: `Goal band updated: ${percent(saved?.tasks ?? tasks)}% complete.` }
  }).catch(() => ({ deny: 'The goal band could not save the goal.' }))

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    const input = e as unknown as Record<string, unknown>

    if ('deny' in result && result.deny !== undefined) {
      return result
    }

    if (e.tool === 'mcp__ccd_turn__update_plan') {
      await update($, goal, g => ({ goal: g?.goal ?? 'Current task', tasks: applyPlan(g?.tasks ?? [], input) }))
    } else if (e.tool === 'TodoWrite') {
      await update($, goal, g => ({ goal: g?.goal ?? 'Current task', tasks: toTasks(input.todos) }))
    }

    return result
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const current: Goal | null = await read($, goal)
    // Draw above what other bands (e.g. chat-pins) drew, rather than in their place.
    const below = await next(e)

    if (e.props.hasSurvey || current === null) {
      return below
    }

    const { Box, Button, Text } = $.ui.resolve(e)
    const collapsed = await read($, isCollapsed)
    const pct = percent(current.tasks)
    const done = current.tasks.filter(t => t.status === 'completed').length
    const barWidth = Math.max(10, Math.min(40, e.props.bodyColumns - 30))
    const filled = Math.round((pct / 100) * barWidth)
    const hasTasks = current.tasks.length > 0

    return (
      <Box flexDirection="column">
        <Box>
          <Text bold color="cyan">
            Goal:{' '}
          </Text>
          <Text wrap="truncate-end">{current.goal}</Text>
        </Box>
        <Box>
          <Text color="green">{'█'.repeat(filled)}</Text>
          <Text dimColor>{'░'.repeat(barWidth - filled)}</Text>
          <Text bold> {pct}%</Text>
          <Text dimColor>
            {' '}
            {hasTasks ? `${done}/${current.tasks.length} tasks ` : 'no tasks yet '}
          </Text>
          {hasTasks ? (
            <Button
              key="toggle"
              plain
              label={collapsed ? '▸ show tasks' : '▾ hide tasks'}
              onPress={() => update($, isCollapsed, c => !c)}
            />
          ) : null}
        </Box>
        {hasTasks && !collapsed
          ? current.tasks.map((t, i) => (
              <Text key={`t${i}`} dimColor={t.status === 'completed'} bold={t.status === 'in_progress'}>
                {t.status === 'completed' ? '  ✓ ' : t.status === 'in_progress' ? '  ▸ ' : '  ○ '}
                {t.content}
              </Text>
            ))
          : null}
        {below ?? null}
      </Box>
    )
  })
}
