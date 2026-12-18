import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { describe, expect, it } from 'vitest'
import { VERSION } from '../src/codebroil.js'

const bin = fileURLToPath(new URL('../dist/main.js', import.meta.url))

describe('the built codebroil binary', () => {
  it.skipIf(!existsSync(bin))('speaks MCP over stdio and lists its tools', async () => {
    const transport = new StdioClientTransport({ command: process.execPath, args: [bin] })
    const client = new Client({ name: 'stdio-check', version: '0' })
    // Any stray stdout output would corrupt the protocol and fail this connect.
    await client.connect(transport)
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name).sort()).toEqual([
      'ask_question',
      'finish_interview',
      'open_page',
      'show_feedback',
      'show_hint',
      'show_recap',
      'start_interview',
      'start_recap',
      'wait_for_answer',
    ])
    expect(client.getInstructions()).toContain('wait_for_answer')
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(client.getServerVersion()).toMatchObject({ name: 'codebroil', version: pkg.version })
    expect(VERSION).toBe(pkg.version)
    await client.close()
  })
})
