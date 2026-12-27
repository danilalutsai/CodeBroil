# CodeBroil

AI writes your code fast. Can you still explain it?

CodeBroil checks how well you know the app you built with AI. Your own coding agent reads your repo, then quizzes you on it or explains it to you, on a local page. Use it before an interview, a code review or the next bug.

![Picking Architecture and Interview, a quiz question with a hint, then Learn](https://raw.githubusercontent.com/danilalutsai/CodeBroil/main/docs/images/demo.gif)

[Try the demo](https://danilalutsai.github.io/CodeBroil/)

First pick what you want to know:

- **Architecture**: what each file is for, what it is built on and how the files work together.
- **Syntax**: what the important lines do, and why they are written that way.

Then how:

- **Interview**: a tricky A/B/C/D quiz. Right +1, wrong −0.5, skipped 0. A hint costs 0.25.
- **Learn**: explanations beside the code, then a quiz on what you just read.

The page shows whole files and marks the lines that matter, so you read those first.

Works with Claude Code, Antigravity, Cursor and VS Code Copilot. No account, no API key: your own agent is the AI.

## Install

Needs Node 22 or newer. Add CodeBroil to your agent, then run the agent in the repo you want to practise on.

**Claude Code**

```sh
claude mcp add codebroil -- npx -y codebroil
```

**Antigravity** (`~/.gemini/config/mcp_config.json`)

```json
{ "mcpServers": { "codebroil": { "command": "npx", "args": ["-y", "codebroil"] } } }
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

1. Pick **Architecture** or **Syntax**, **Interview** or **Learn**, the part of the code (folder, file or package), your level, and 5, 10, 20 or 50. Architecture covers the most important files first.
2. Your agent reads only that part and writes the quiz or the explanations.
3. The page grades every click at once and shows why.

While your agent reads, the page shows about how long it takes, from your earlier runs and the size of the part.

The level changes the words and the depth, not the amount of text. Every run is saved in `~/.codebroil`, finished or not, never in your repo, with excerpts of the code only. Press **History** at the top of the page to read a lesson again or retake a quiz. Or open the history on its own with:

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
