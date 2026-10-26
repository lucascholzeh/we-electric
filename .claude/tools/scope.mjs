#!/usr/bin/env node
// Scope Guardrail: registra os arquivos/globs planejados para a tarefa. O post-tool-use avisa quando
// uma edição sai desse escopo (aviso, não bloqueio — mudanças necessárias são adicionadas com justificativa).
//
//   node .claude/tools/scope.mjs set "<tarefa>" <caminho|dir/|glob>...
//   node .claude/tools/scope.mjs add <caminho|dir/|glob>...
//   node .claude/tools/scope.mjs show | clear
import { existsSync, statSync } from 'node:fs'
import { appendLog, readState, writeState } from './lib/log.mjs'
import { fromRel, toPosix, toRel } from './lib/paths.mjs'

const [cmd, ...args] = process.argv.slice(2)

function normalize(p) {
  let rel = toRel(p) ?? toPosix(p).replace(/^\.\//, '')
  if (!/[*?]/.test(rel) && !rel.endsWith('/') && existsSync(fromRel(rel)) && statSync(fromRel(rel)).isDirectory()) rel += '/'
  return rel
}

function print(scope) {
  if (!scope) return console.log('Nenhum escopo ativo.')
  console.log(`Tarefa: ${scope.task}\nDesde: ${scope.ts}\nEscopo:\n${scope.paths.map((p) => `  - ${p}`).join('\n')}`)
}

const current = readState('scope', null)

if (cmd === 'set') {
  const [task, ...paths] = args
  if (!task || !paths.length) {
    console.error('Uso: scope.mjs set "<tarefa>" <caminho|glob>...')
    process.exit(2)
  }
  const scope = { task, ts: new Date().toISOString(), session: process.env.CLAUDE_CODE_SESSION_ID || null, paths: [...new Set(paths.map(normalize))] }
  writeState('scope', scope)
  appendLog('activity', { session: scope.session, tool: 'Scope', target: `set: ${task} (${scope.paths.length})` })
  print(scope)
} else if (cmd === 'add') {
  if (!current) {
    console.error('Nenhum escopo ativo — use `set` primeiro.')
    process.exit(2)
  }
  const added = args.map(normalize)
  current.paths = [...new Set([...current.paths, ...added])]
  writeState('scope', current)
  appendLog('activity', { session: process.env.CLAUDE_CODE_SESSION_ID || null, tool: 'Scope', target: `add: ${added.join(', ')}` })
  print(current)
} else if (cmd === 'clear') {
  writeState('scope', null)
  console.log('Escopo limpo.')
} else if (cmd === 'show' || !cmd) {
  print(current)
} else {
  console.error(`Comando desconhecido: ${cmd} (use set | add | show | clear)`)
  process.exit(2)
}
