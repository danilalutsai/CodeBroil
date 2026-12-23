import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/main.ts'],
  format: 'esm',
  target: 'node22',
  platform: 'node',
  clean: true,
  // Bundle the workspace-only shared package; keep real npm deps external.
  noExternal: ['@codebroil/shared'],
  banner: { js: '#!/usr/bin/env node' },
});
