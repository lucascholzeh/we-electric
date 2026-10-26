#!/usr/bin/env node
// Detecta stack, apps e ferramentas de validação realmente instaladas (nada é assumido nem instalado).
//
//   node .claude/tools/detect.mjs [--json]
import { existsSync } from 'node:fs'
import path from 'node:path'
import { detectApps } from './lib/apps.mjs'
import { git } from './lib/git.mjs'
import { CLAUDE_DIR } from './lib/paths.mjs'

const apps = detectApps().map((a) => ({
  name: a.name,
  stack: a.stack,
  module: a.type,
  scripts: Object.keys(a.scripts),
  eslint: Boolean(a.tools.eslint),
  vitest: Boolean(a.tools.vitest),
  build: Boolean(a.tools.vite),
  hint: a.hint,
}))
const info = {
  apps,
  gitHooksPath: git(['config', 'core.hooksPath'], { allowFail: true }).trim() || null,
  claude: {
    settings: existsSync(path.join(CLAUDE_DIR, 'settings.json')),
    settingsLocal: existsSync(path.join(CLAUDE_DIR, 'settings.local.json')),
  },
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(info, null, 2))
} else {
  for (const a of apps) {
    const tools = [a.eslint && 'eslint', a.vitest && 'vitest', a.build && 'vite build'].filter(Boolean)
    console.log(`${a.name.padEnd(22)} ${a.stack}${a.module ? `/${a.module}` : ''}  scripts: ${a.scripts.join(', ') || '—'}  tools: ${tools.join(', ') || a.hint || '—'}`)
  }
  console.log(`\ngit core.hooksPath: ${info.gitHooksPath || '(padrão)'} · .claude/settings.json: ${info.claude.settings ? 'sim' : 'não'} · settings.local.json: ${info.claude.settingsLocal ? 'sim' : 'não'}`)
}
