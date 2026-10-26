#!/usr/bin/env node
// Secret scanning (padrões conhecidos + valores reais dos .env locais). Nunca imprime o valor encontrado.
//
//   node .claude/tools/secret-scan.mjs              → arquivos alterados no working tree
//   node .claude/tools/secret-scan.mjs --staged     → arquivos staged
//   node .claude/tools/secret-scan.mjs <arquivos...>
import { existsSync } from 'node:fs'
import { changedFiles, stagedFiles } from './lib/git.mjs'
import { fromRel, toPosix, toRel } from './lib/paths.mjs'
import { loadPolicy } from './lib/policy.mjs'
import { loadEnvSecrets, scanFile } from './lib/secrets.mjs'

const args = process.argv.slice(2)
const policy = loadPolicy()
const envSecrets = loadEnvSecrets(policy)

const files = args.includes('--staged')
  ? stagedFiles()
  : args.length
    ? args.map((a) => toRel(a, process.cwd()) ?? toPosix(a))
    : changedFiles().filter((f) => !f.deleted).map((f) => f.path)

const findings = []
for (const rel of files.filter((f) => existsSync(fromRel(f)) && !policy.secretAllowPathRe.test(f))) {
  for (const f of scanFile(fromRel(rel), { policy, envSecrets })) findings.push(`${rel}:${f.line}  ${f.id}`)
}

console.log(findings.length ? `Possíveis credenciais:\n${findings.map((f) => `  ${f}`).join('\n')}` : `OK — ${files.length} arquivo(s) sem credenciais.`)
process.exit(findings.length ? 1 : 0)
