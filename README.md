# CodeBroil

Practise explaining your own code before someone asks you to.

You built it, maybe with AI help. Can you explain it to a recruiter, a senior engineer, or a friend who doesn't code? CodeBroil turns your own coding agent into an interviewer for **your** repo, and a tutor when you're not ready yet. A page on localhost shows each Question beside the exact lines it is about.

- **Runs locally.** CodeBroil is an MCP server on your machine. Your code is read by the agent you already use; CodeBroil sends nothing anywhere.
- **Your agent, your AI.** Works with Claude Code, Codex, Cursor and VS Code Copilot. There is no CodeBroil account or API key.
- **Any size.** Big repos work: past about 150k tokens of code, you pick a folder or feature to focus on.

<!-- Demo GIF: added with the v1 release recording. -->

Website and demo: https://danilalutsai.github.io/CodeBroil/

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

Then ask: _"Use CodeBroil to interview me on this code, as a senior dev."_ Or, to study first: _"Use CodeBroil to give me a Recap of this project."_

## How it works

1. **Start.** Your agent opens a page on localhost. You pick who's asking (the Audience) and 3, 5, 10 or 25 Questions while the agent reads your code and splits it into 4–8 Topics.
2. **Answer beside the code.** Each Question shows the lines it is about. There is no time limit. You can ask for one Hint per Question, or Skip when you honestly don't know (a Skip is not graded as wrong).
3. **Feedback.** A Verdict (good, partly right, weak), what was good, what was missing, and a Strong answer that stays hidden until you ask for it. A Hint never changes the Verdict, and the grade never depends on how long your Answer is.
4. **Report.** A Confidence map of every Topic and a Study next list with concrete advice. "Study this Topic" starts a Recap of it.
5. **Recap.** Your agent explains the code Topic by Topic at the depth of the Audience you choose, with the code beside it and Key terms in plain words. "Interview me on this" then starts an Interview on the same Topics.

The five Audiences are Non-developer, Junior dev, Mid-level dev, Senior dev and Recruiter. Each one asks, explains and grades differently.

Every Interview and Recap is saved on your machine (`~/.codebroil`, outside your repo, holding only cited excerpts). To browse them:

```sh
npx codebroil open
```

## Settings

Environment variables read by the server:

- `CODEBROIL_MAX_TOKENS`: Project size in estimated tokens (characters ÷ 4 of the code, without lock files, images, binaries and ignored files). Above it the agent must ask you for a Focus folder. Default `150000`.
- `CODEBROIL_HOME`: where records are kept. Default `~/.codebroil`.
- `CODEBROIL_ROOT`: the Project root. Default: the folder the agent runs in.
- `CODEBROIL_NO_BROWSER=1`: don't open the browser, only print the page URL.

## Decisions

- [Polling instead of blocking tool calls](docs/adr/0001-polling-instead-of-blocking-tool-calls.md): agents cut tool calls off after about 60 seconds, but you may think for ten minutes.
- [The user's agent is the AI](docs/adr/0002-user-agent-is-the-ai.md): CodeBroil holds the rules and the page; your agent writes the Questions and grades.
- [Records outside the repo, excerpts only](docs/adr/0003-records-outside-repo-excerpts-only.md): no files in your repo, never whole files, never secret-looking or gitignored files.

The words used here (Interview, Topic, Verdict, Recap…) are defined in [GLOSSARY.md](GLOSSARY.md).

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
