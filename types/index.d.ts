export type TaskStatus = 'pending' | 'in_progress' | 'completed'
export type Task = { content: string; status: TaskStatus }
export type Goal = { goal: string; tasks: Task[] }

declare module 'claude-code' {
  interface PluginState {
    'goal-band': { goal: Goal | null; isCollapsed: boolean }
  }
}
