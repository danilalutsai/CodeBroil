import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import open from 'open';
import { createCodebroil } from './codebroil.js';
import { createHistoryApp, startPageServer } from './page-server.js';
import { codebroilHome, markAbandoned } from './store.js';

const webDir = fileURLToPath(new URL('./web', import.meta.url));
const web = existsSync(webDir) ? webDir : undefined;
const home = codebroilHome();

function openBrowser(url: string) {
  if (process.env.CODEBROIL_NO_BROWSER) return;
  return open(url).catch((e) => console.error('codebroil: could not open', url, e));
}

if (process.argv[2] === 'open') {
  // History viewer: a normal command, so printing to stdout is fine here.
  markAbandoned(home);
  const page = await startPageServer(createHistoryApp(home, web));
  console.log(`CodeBroil history at ${page.url} (Ctrl+C to stop)`);
  await openBrowser(page.url);
  process.on('SIGINT', async () => {
    await page.close();
    process.exit(0);
  });
} else {
  // MCP server: stdout belongs to the protocol, anything else written there breaks the client.
  console.log = console.error;
  console.info = console.error;
  markAbandoned(home);

  const codebroil = createCodebroil({
    root: process.env.CODEBROIL_ROOT ?? process.cwd(),
    webDir: web,
    home,
    ...(process.env.CODEBROIL_MAX_TOKENS && {
      maxTokens: Number(process.env.CODEBROIL_MAX_TOKENS),
    }),
    openBrowser: (url) => {
      console.error(`codebroil: page at ${url}`);
      return openBrowser(url);
    },
  });
  await codebroil.server.connect(new StdioServerTransport());

  const shutdown = async () => {
    await codebroil.close();
    process.exit(0);
  };
  process.stdin.on('close', shutdown);
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
