# CodeBroil

AI writes your code fast. Can you still explain it?

CodeBroil checks how well you know the app you built with AI. Your own coding agent reads your repo, then quizzes you on it or explains it to you, on a local page. Use it before an interview, a code review or the next bug.

![A quiz question with one right and one wrong answer, then Learn](https://raw.githubusercontent.com/danilalutsai/CodeBroil/main/docs/images/demo.gif)

[Try the demo](https://danilalutsai.github.io/CodeBroil/)

- **Interview**: a tricky A/B/C/D quiz about your code: the big picture, whole files and details. Right +1, wrong −0.5, skipped 0.
- **Learn**: your app explained file by file, beside the code: what each file is for, how it works and what depends on it. Then a quiz on what you just read.

Works with Claude Code, Codex, Cursor and VS Code Copilot. No account, no API key: your own agent is the AI.

## Install

Needs Node 22 or newer. Add CodeBroil to your agent, then run the agent in the repo you want to practise on.

**Claude Code**

```sh
claude mcp add codebroil -- npx -y codebroil
```

**Codex** (`~/.codex/config.toml`)

```toml
[mcp_servers.codebroil]
command = "npx"
args = ["-y", "codebroil"]
```

**Cursor** (`.cursor/mcp.json` in the repo, or `~/.cursor/mcp.json`)

```json
{ "mcpServers": { "codebroil": { "command": "npx", "args": ["-y", "codebroil"] } } }
```

**VS Code Copilot** (`.vscode/mcp.json`, agent mode)

```json
{ "servers": { "codebroil": { "command": "npx", "args": ["-y", "codebroil"] } } }
```

Then say: _"Use CodeBroil."_

## How it works

1. Pick **Interview** or **Learn**, the part of the code (folder, file or package), your level, and 5, 10, 20, 50 or **Every file**.
2. Your agent reads only that part and writes the quiz or the explanations.
3. The page grades every click at once and shows why.

The level changes the words and the depth, not the amount of text. Results are saved in `~/.codebroil`, never in your repo, with excerpts of the code only. See them with:

```sh
npx codebroil open
```

## Settings

Environment variables read by the server:

- `CODEBROIL_MAX_TOKENS`: Project size in estimated tokens (characters ÷ 4 of the code, without lock files, images, binaries and ignored files). One run can cover at most this much code; above it you pick a smaller part. Default `150000`.
- `CODEBROIL_HOME`: where records are kept. Default `~/.codebroil`.
- `CODEBROIL_ROOT`: the Project root. Default: the folder the agent runs in.
- `CODEBROIL_NO_BROWSER=1`: don't open the browser, only print the page URL.

## Decisions

- [Polling instead of blocking tool calls](docs/adr/0001-polling-instead-of-blocking-tool-calls.md)
- [Your agent is the AI, the server grades](docs/adr/0002-user-agent-is-the-ai.md)
- [Records outside the repo, excerpts only](docs/adr/0003-records-outside-repo-excerpts-only.md)

Words are defined in [GLOSSARY.md](GLOSSARY.md).

## Develop

Needs Node 22+ and pnpm.

```sh
pnpm install
pnpm test        # builds the page, the site and the CLI, then runs the unit and API tests
pnpm e2e         # browser tests (Playwright)
pnpm lint
pnpm typecheck
pnpm --filter @codebroil/web build:site   # the public site, in packages/web/dist-site
```

To try a local build, register `node /absolute/path/to/CodeBroil/packages/cli/dist/main.js` with your agent instead of `npx -y codebroil`.

To work on the public site with hot reload: `pnpm dev` (or `bun run dev`). It opens http://localhost:5173/site.html.

## License

[MIT](LICENSE)
