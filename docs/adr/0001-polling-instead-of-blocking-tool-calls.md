# Polling instead of blocking tool calls

The user may take minutes to pick, read or answer, but Codex (60s default `tool_timeout_sec`, progress pings don't reset it) and the Cursor CLI (fixed ~60s) cut tool calls off long before that. So the tools that send content return at once, and the agent calls `wait_for_user` in a loop; each call waits ~45s and returns exactly one event (`started`, `note_added`, `completed`, `ended_early`, `still_waiting` or `closed`). This works in every MCP client with no configuration.

## Considered Options

- **Blocking tool calls with progress pings**: works in Claude Code, VS Code and the Cursor IDE, fails in Codex and the Cursor CLI. Rejected as the baseline.
- **URL-mode elicitation / MCP tasks**: not supported in every client yet. Possible later as an extra on clients that support them.
