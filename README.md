# goal-band

A Claude Code mod that shows, above the prompt of every chat, the chat's goal, the tasks that reach it and a
percentage-complete bar. Claude keeps it current through the `set_goal` tool the mod registers; calls to the
desktop app's task list (`update_plan`) and `TodoWrite` update it too. Until a goal is set, the chat's first
prompt stands in for it. Click **hide tasks** / **show tasks** to fold the list.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install goal-band --marketplace potgieter0205-ui/goal-tracker
```

Answer `y` to add the marketplace, then press Enter to pick the user scope.

From a shell:

```
claude plugin install goal-band --marketplace potgieter0205-ui/goal-tracker
```

In the Claude desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with
`potgieter0205-ui/goal-tracker`, then **Add plugin**.
