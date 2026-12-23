import { describe, expect, it } from 'vitest';
import { estimateTokens } from '../src/size.js';
import { fixtureProject } from './harness.js';

describe('Project size', () => {
  it('counts code as characters ÷ 4, without lock files, images, binaries or ignored files', () => {
    const project = fixtureProject({
      'src/a.ts': 'x'.repeat(400),
      'pnpm-lock.yaml': 'y'.repeat(4000),
      'logo.png': 'z'.repeat(4000),
      'data.bin.txt': `a\0b${'q'.repeat(4000)}`,
      '.gitignore': 'secret/\n',
      'secret/big.ts': 'w'.repeat(4000),
    });
    try {
      // a.ts (400) + .gitignore (8)
      expect(estimateTokens(project.root)).toBe(102);
      expect(estimateTokens(project.root, ['src'])).toBe(100);
    } finally {
      project.cleanup();
    }
  });
});
