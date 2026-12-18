import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import open from 'open'
import { createCodebroil } from './codebroil.js'

// stdout belongs to the MCP protocol: anything else written there breaks the client.
console.log = console.error
console.info = console.error

const webDir = fileURLToPath(new URL('./web', import.meta.url))

const codebroil = createCodebroil({
  root: process.env.CODEBROIL_ROOT ?? process.cwd(),
  webDir: existsSync(webDir) ? webDir : undefined,
  openBrowser: (url) => {
    console.error(`codebroil: page at ${url}`)
    if (process.env.CODEBROIL_NO_BROWSER) return
    return open(url).catch((e) => console.error('codebroil: could not open', url, e))
  },
})

await codebroil.server.connect(new StdioServerTransport())

const shutdown = async () => {
  await codebroil.close()
  process.exit(0)
}
process.stdin.on('close', shutdown)
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
