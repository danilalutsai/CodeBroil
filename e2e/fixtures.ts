import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { RecordEvent, RunRecord } from "@codebroil/shared";

const BIN = join(import.meta.dirname, "../packages/cli/dist/main.js");

const at = (minute: number) =>
  `2026-12-18T10:${String(minute).padStart(2, "0")}:00.000Z`;


const excerpt = {
  file: "src/grading.ts",
  firstLine: 1,
  lines: [
    "export function grade(score: number) {",
    "  return score > 50 ? 'pass' : 'fail'",
    "}",
  ],
  highlight: { startLine: 2, endLine: 2 },
};
const record = (
  id: string,
  minute: number,
  events: RecordEvent[],
): RunRecord => ({
  schemaVersion: 2,
  id,
  status: "completed",
  project: "github.com/demo/app",
  commit: "abc123",
  dirty: false,
  createdAt: at(minute),
  events,
});

/** A finished quiz: one right, one wrong, one skipped. */
export function sampleInterview(): RunRecord {
  const questions = [1, 2, 3].map((n) => ({
    id: `q${n}`,
    topic: "Grading",
    text: `Question number ${n}?`,
    excerpt,
    options: ["It passes", "It fails", "It throws", "It returns null"],
    correct: 1,
    explanation: "50 is not greater than 50.",
  }));
  const scope = { label: "src", paths: ["src"] };
  return record("sample-interview", 0, [
    {
      at: at(0),
      type: "started",
      mode: "interview",
      audience: "senior_dev",
      count: 3,
      scope,
    },
    { at: at(1), type: "questions", questions },
    { at: at(2), type: "answered", questionId: "q1", choice: 1 },
    { at: at(4), type: "answered", questionId: "q2", choice: 0 },
    { at: at(5), type: "answered", questionId: "q3" },
    { at: at(5), type: "ended", reason: "completed" },
  ]);
}

export function sampleLearn(): RunRecord {
  const steps = [1, 2, 3, 4, 5].map((n) => ({
    id: `s${n}`,
    title: `Step title ${n}`,
    explanation: `Explanation ${n}.`,
    excerpt,
    keyTerms: [{ term: `term ${n}`, meaning: "in plain words" }],
  }));
  const scope = { label: "Whole project", paths: [] };
  return record("sample-learn", 20, [
    {
      at: at(20),
      type: "started",
      mode: "learn",
      audience: "junior_dev",
      count: 5,
      scope,
    },
    { at: at(21), type: "steps", steps },
    { at: at(21), type: "ended", reason: "completed" },
  ]);
}

export function homeWith(records: RunRecord[]) {
  const home = mkdtempSync(join(tmpdir(), "codebroil-e2e-"));
  for (const r of records) {
    const dir = join(home, r.project.replace(/[^a-zA-Z0-9._-]+/g, "-"));
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `${r.id}.json`), JSON.stringify(r));
  }
  return {
    home,
    cleanup: () => rmSync(home, { recursive: true, force: true }),
  };
}

/** Runs `codebroil open` and resolves with its URL. */
export function openHistory(
  home: string,
): Promise<{ url: string; proc: ChildProcess }> {
  const proc = spawn(process.execPath, [BIN, "open"], {
    env: { ...process.env, CODEBROIL_HOME: home, CODEBROIL_NO_BROWSER: "1" },
  });
  return new Promise((resolve, reject) => {
    let out = "";
    proc.stdout?.on("data", (chunk) => {
      out += chunk;
      const url = /http:\/\/\S+\//.exec(out)?.[0];
      if (url) resolve({ url, proc });
    });
    proc.on("exit", (code) =>
      reject(new Error(`codebroil open exited with ${code}: ${out}`)),
    );
  });
}

/** Serves the built public site (packages/web/dist-site) on a free port. */
export async function serveSite(): Promise<{
  url: string;
  close: () => Promise<void>;
}> {
  const { createServer } = await import("node:http");
  const { readFile } = await import("node:fs/promises");
  const { extname, normalize } = await import("node:path");
  const root = join(import.meta.dirname, "../packages/web/dist-site");
  const types: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
  };
  const server = createServer(async (req, res) => {
    const path = normalize(
      decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/"),
    ).replace(/^(\.\.[/\\])+/, "");
    const file = join(root, path.endsWith("/") ? `${path}index.html` : path);
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        "content-type": types[extname(file)] ?? "application/octet-stream",
      });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((done) => server.close(() => done())),
  };
}
