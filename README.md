# CodeBroil

Practise explaining your own code. CodeBroil is a local MCP server: your own coding agent reads your Project and interviews you about it, and a page on localhost shows each Question beside the code it is about.

Status: early development (Phase 0: one Question, start to finish). See the [spec](https://github.com/danilalutsai/CodeBroil/issues/2), [GLOSSARY.md](GLOSSARY.md) and [docs/adr](docs/adr).

## Develop

Needs Node 22+ and pnpm.

```sh
pnpm install
pnpm test        # builds the page and the CLI, then runs the tests
pnpm lint
pnpm typecheck
```

## Try it locally

Build once with `pnpm build`, then register the built server with your agent, run from the Project you want to be interviewed on:

```sh
# Claude Code
claude mcp add codebroil -- node /absolute/path/to/CodeBroil/packages/cli/dist/main.js

# Codex (~/.codex/config.toml)
[mcp_servers.codebroil]
command = "node"
args = ["/absolute/path/to/CodeBroil/packages/cli/dist/main.js"]
```

Then ask your agent: "Use CodeBroil to ask me one question about this code."
