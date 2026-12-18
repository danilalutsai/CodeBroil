# CodeBroil: brainstorm summary

Input for `/grill-with-docs`. Decisions from the brainstorm on 2026-12-17/18. Not final: the grill may change them.

## The idea

CodeBroil runs an AI interview about **your own code**. It's for developers, especially those who build with AI, who must explain their projects in job interviews.

Core belief: if you can explain your code so that even a non-developer understands it, you really know it.

## Why I'm building it

A portfolio project for job hunting (junior dev, TypeScript + Vue). It should show skills my previous project, OopsForgot (Vue PWA + Supabase), doesn't: an MCP server, a local server, my own Node backend, and AI engineering.

## How it works

- **Runs locally.** CodeBroil is an MCP server (TypeScript, published on npm). The user's own agent (Claude Code, Cursor, VS Code Copilot, Codex) reads the repo and runs the interview.
  - The user pays for the AI, not me.
  - Code never leaves the user's machine.
  - Big and private repos work.
- **The agent is the brain, the browser is the face.** It works like plannotator:
  1. The user asks their agent: "interview me on reminders, senior interviewer".
  2. The MCP server gives the agent the interview rules: personas, question types, grading checklist.
  3. The agent reads the code and calls `ask_question(question, file, lines)`.
  4. The MCP server opens a Vue page on localhost: highlighted code, the question, an answer box, and Hint / Skip.
  5. The answer goes back to the agent, which grades it and calls `show_feedback(...)`.
  6. `finish_interview(report)` shows the final report, which the user can upload to the cloud.
- **Main technical risk:** the tool call waits while the user types, and clients may time out. Fallback: `ask_question` returns at once, and the agent calls `wait_for_answer` in a loop.

## Interviewer personas

Each persona changes question difficulty, the words a good answer uses, and grading.

| Interviewer | Asks | A good answer |
|---|---|---|
| Non-developer | "What does this part do for the user?" | Simple words, no jargon, real-life examples |
| Job interviewer | "Hardest part? What would you change?" | Clear story: problem, choice, result |
| Junior dev | "Walk me through what happens on Save." | Correct flow, basic terms |
| Senior dev | "What if 10,000 reminders fire at 9:00?" | Trade-offs, failure cases, precise terms |
| Random | All of the above, easy to hard | Switches style for each question |

Question types: walk me through, why, what if, change it.

## Focus and repo size

- The user picks a focus: a folder or a feature. The agent starts there and follows imports outward as far as needed.
- The repo size decides the rule: a small repo can be interviewed whole; a big repo needs a focus.
- Size counts code only. Ignore `node_modules`, lock files, build output and images. Rough token estimate: characters ÷ 4.

## Screens

- **Interview:** the code with highlighted lines on the left; on the right the question, the answer box, and Submit / Hint / Skip.
- **Feedback:** verdict (good / partly right / weak), what was good, what's missing, the code lines it refers to, and a hidden strong answer.
- **Report:** a confidence map of the project (green / yellow / red areas) and a list of what to study next.

## Cloud (my own backend)

Node (Fastify or Hono), Postgres, and GitHub login. It stores uploaded reports, progress over time, and public share links. The website has a landing page, the one-line install, and a **demo replay** of a recorded interview (on OopsForgot), so recruiters can see it without installing anything.

## Phases

0. **Proof:** one question → browser → answer → feedback round trip, working in Claude Code (then Cursor).
1. **Local interview:** focus picker, size check, the 5 personas, interview screen, feedback, report, npm publish.
2. **Cloud:** API, database, GitHub login, report upload, history, share links, website with demo replay.
3. **Quality:** unit and e2e tests, CI with lint, types, tests, and npm + web deploy, plus a README with decisions and a GIF.

Planned layout: pnpm monorepo with `cli` (MCP server + local server), `web` (Vue), `api` (backend), `shared` (types).

## Competitors (similar side projects)

`repo-interview` (MCP), Interview Coach, Interviewly (Claude Code plugins), Mimir Interview (web, not launched), OwnYourShip, PR Quiz.

CodeBroil's differences:
- personas, especially the non-developer one, with grading that adapts to them
- a Vue UI with code beside each question
- a confidence map
- cloud history and share links
- a demo replay that needs no install
