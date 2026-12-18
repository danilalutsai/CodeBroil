# Polling instead of blocking tool calls

A Question waits minutes for the user to type, but Codex (60s default `tool_timeout_sec`, progress pings don't reset it) and the Cursor CLI (fixed ~60s) cut tool calls off long before that. So `ask_question` returns at once, and the agent calls `wait_for_answer` in a loop; each call waits ~45s and returns exactly one event (`started`, `answered`, `skipped`, `hint_requested`, `ended_early` or `still_waiting`). This works in every MCP client with no configuration.

## Considered Options

- **Blocking `ask_question` with progress pings**: works in Claude Code, VS Code and the Cursor IDE, fails in Codex and the Cursor CLI. Rejected as the baseline.
- **URL-mode elicitation / MCP tasks**: not supported in every client yet. Possible later as an extra on clients that support them.
