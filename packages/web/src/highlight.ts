import type { HighlighterCore } from 'shiki/core';

/** One coloured piece of a line; colours for both looks are CSS variables. */
export interface Token {
  content: string;
  light?: string;
  dark?: string;
}

// File extension → Shiki language. Loaded lazily, only what is needed.
const LANGS = {
  ts: () => import('shiki/langs/typescript.mjs'),
  tsx: () => import('shiki/langs/tsx.mjs'),
  js: () => import('shiki/langs/javascript.mjs'),
  jsx: () => import('shiki/langs/jsx.mjs'),
  vue: () => import('shiki/langs/vue.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  scss: () => import('shiki/langs/scss.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  md: () => import('shiki/langs/markdown.mjs'),
  py: () => import('shiki/langs/python.mjs'),
  go: () => import('shiki/langs/go.mjs'),
  rs: () => import('shiki/langs/rust.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  kt: () => import('shiki/langs/kotlin.mjs'),
  swift: () => import('shiki/langs/swift.mjs'),
  rb: () => import('shiki/langs/ruby.mjs'),
  php: () => import('shiki/langs/php.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  cs: () => import('shiki/langs/csharp.mjs'),
  sh: () => import('shiki/langs/shellscript.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  yaml: () => import('shiki/langs/yaml.mjs'),
  toml: () => import('shiki/langs/toml.mjs'),
} as const;
type Ext = keyof typeof LANGS;
const ALIASES: Record<string, Ext> = {
  mts: 'ts',
  cts: 'ts',
  mjs: 'js',
  cjs: 'js',
  htm: 'html',
  markdown: 'md',
  bash: 'sh',
  zsh: 'sh',
  yml: 'yaml',
  h: 'c',
  hpp: 'cpp',
  cc: 'cpp',
};

let highlighter: Promise<HighlighterCore> | undefined;
const loaded = new Set<Ext>();

function getHighlighter(): Promise<HighlighterCore> {
  highlighter ??= (async () => {
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] = await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
    ]);
    return createHighlighterCore({
      themes: [import('shiki/themes/github-light.mjs'), import('shiki/themes/github-dark.mjs')],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    });
  })();
  return highlighter;
}

function extOf(file: string): Ext | undefined {
  const ext = file.split('.').pop()?.toLowerCase() ?? '';
  if (ext in LANGS) return ext as Ext;
  return ALIASES[ext];
}

/**
 * Tokens per line, or undefined when the language is unknown (shown as plain text).
 * `lead` is read first so the colours are right, and left out of the result.
 */
export async function highlightLines(
  file: string,
  lines: string[],
  lead: string[] = [],
): Promise<Token[][] | undefined> {
  const ext = extOf(file);
  if (!ext) return undefined;
  const hl = await getHighlighter();
  if (!loaded.has(ext)) {
    await hl.loadLanguage(LANGS[ext]());
    loaded.add(ext);
  }
  const lang = LANGS_ID[ext];
  // Vue loads TypeScript and CSS itself, but SCSS only when asked.
  const code = [...lead, ...lines].join('\n');
  if (ext === 'vue' && !loaded.has('scss') && /<style[^>]*lang="scss"/.test(code)) {
    await hl.loadLanguage(LANGS.scss());
    loaded.add('scss');
  }
  const { tokens } = hl.codeToTokens(code, {
    lang,
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
  });
  return tokens.slice(lead.length).map((line) =>
    line.map((t) => ({
      content: t.content,
      light: t.htmlStyle?.['--shiki-light'],
      dark: t.htmlStyle?.['--shiki-dark'],
    })),
  );
}

const LANGS_ID: Record<Ext, string> = {
  ts: 'typescript',
  tsx: 'tsx',
  js: 'javascript',
  jsx: 'jsx',
  vue: 'vue',
  json: 'json',
  css: 'css',
  scss: 'scss',
  html: 'html',
  md: 'markdown',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  rb: 'ruby',
  php: 'php',
  c: 'c',
  cpp: 'cpp',
  cs: 'csharp',
  sh: 'shellscript',
  sql: 'sql',
  yaml: 'yaml',
  toml: 'toml',
};
