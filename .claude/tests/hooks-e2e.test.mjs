// Executa os hooks como o Claude Code executa: processo separado, JSON no stdin, JSON no stdout.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { filesToCommit, isGitCommit } from '../hooks/pre-commit.mjs'
import { changedFiles } from '../tools/lib/git.mjs'
import { PROJECT_DIR } from '../tools/lib/paths.mjs'

const OBS = mkdtempSync(path.join(tmpdir(), 'harness-obs-'))
after(() => rmSync(OBS, { recursive: true, force: true }))
const month = new Date().toISOString().slice(0, 7)
const logEntries = (stream) => readFileSync(path.join(OBS, 'logs', `${stream}-${month}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l))

function hook(name, input) {
  const r = spawnSync(process.execPath, [path.join(PROJECT_DIR, '.claude', 'hooks', name)], {
    input: JSON.stringify({ session_id: 'test-session', cwd: PROJECT_DIR, ...input }),
    encoding: 'utf8',
    env: { ...process.env, HARNESS_OBS_DIR: OBS },
  })
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stderr, '', r.stderr)
  return r.stdout ? JSON.parse(r.stdout) : null
}

const decision = (out) => out?.hookSpecificOutput?.permissionDecision ?? 'allow'

describe('pre-tool-use', () => {
  it('nega comando catastrófico', () => {
    const out = hook('pre-tool-use.mjs', { tool_name: 'Bash', tool_input: { command: 'rm -rf /' } })
    assert.equal(decision(out), 'deny')
    assert.match(out.hookSpecificOutput.permissionDecisionReason, /fs-catastrophic-rm/)
  })

  it('pede confirmação em PowerShell lendo .env', () => {
    assert.equal(decision(hook('pre-tool-use.mjs', { tool_name: 'PowerShell', tool_input: { command: 'Get-Content .env' } })), 'ask')
  })

  it('não interfere em comando comum (sem saída)', () => {
    assert.equal(hook('pre-tool-use.mjs', { tool_name: 'Bash', tool_input: { command: 'git status' } }), null)
  })

  it('pede confirmação ao escrever .env e registra no log de guardrails', () => {
    const out = hook('pre-tool-use.mjs', { tool_name: 'Write', tool_input: { file_path: path.join(PROJECT_DIR, '.env'), content: 'X=1' } })
    assert.equal(decision(out), 'ask')
    const log = readFileSync(path.join(OBS, 'logs', `guardrails-${new Date().toISOString().slice(0, 7)}.jsonl`), 'utf8')
    assert.match(log, /secret-env-file-edit/)
  })

  it('Edit inexistente no disco não quebra o hook', () => {
    const out = hook('pre-tool-use.mjs', {
      tool_name: 'Edit',
      tool_input: { file_path: path.join(PROJECT_DIR, 'nao-existe.js'), old_string: 'a', new_string: 'b' },
    })
    assert.equal(out, null)
  })

  it('ignora ferramentas sem regras', () => {
    assert.equal(hook('pre-tool-use.mjs', { tool_name: 'Read', tool_input: { file_path: 'x' } }), null)
  })

  it('log redige antes de cortar o alvo em 300 chars: nenhum pedaço da senha sobra', () => {
    const pass = ['Zx9Qw8', 'Er7Ty6Ab'].join('')
    // a senha começa no caractere 294: cortar antes de redigir deixaria "Zx9Qw8" no log
    const command = `cat .env # ${'x'.repeat(267)} ${['postgresql://u', ':', pass, '@db.internal:5432/app'].join('')}`
    assert.equal(decision(hook('pre-tool-use.mjs', { session_id: 'redacao', tool_name: 'Bash', tool_input: { command } })), 'ask')
    const entry = logEntries('guardrails').find((e) => e.session === 'redacao')
    assert.ok(entry.target.length <= 300)
    assert.ok(!entry.target.includes(pass.slice(0, 4)), entry.target.slice(-40))
  })
})

describe('erro interno de hook (ADR-006: confirmação + aviso, nunca liberação silenciosa)', () => {
  const raw = (name) => {
    const r = spawnSync(process.execPath, [path.join(PROJECT_DIR, '.claude', 'hooks', name)], {
      input: '{json inválido',
      encoding: 'utf8',
      env: { ...process.env, HARNESS_OBS_DIR: OBS },
    })
    assert.equal(r.status, 0, r.stderr)
    return JSON.parse(r.stdout)
  }

  it('pre-tool-use pede confirmação e avisa o usuário', () => {
    const out = raw('pre-tool-use.mjs')
    assert.equal(out.hookSpecificOutput.permissionDecision, 'ask')
    assert.match(out.systemMessage, /erro interno no hook pre-tool-use/)
  })

  it('post-tool-use e stop-gate avisam (não têm decisão de permissão)', () => {
    for (const name of ['post-tool-use.mjs', 'stop-gate.mjs']) {
      const out = raw(name)
      assert.match(out.systemMessage, /erro interno/)
      assert.equal(out.decision, undefined)
      assert.equal(out.hookSpecificOutput, undefined)
    }
  })
})

describe('post-tool-use', () => {
  it('registra edição na sessão e avisa quando sai do escopo', () => {
    mkdirSync(path.join(OBS, 'state'), { recursive: true })
    writeFileSync(path.join(OBS, 'state', 'scope.json'), JSON.stringify({ task: 'teste', ts: new Date().toISOString(), paths: ['FrontEnd-WEElectric/src/utils/'] }))
    const out = hook('post-tool-use.mjs', {
      tool_name: 'Edit',
      tool_input: { file_path: path.join(PROJECT_DIR, 'BackEnd-WEElectric', 'src', 'app.js') },
    })
    assert.match(out.hookSpecificOutput.additionalContext, /Scope Guardrail: BackEnd-WEElectric\/src\/app\.js/)
    const state = JSON.parse(readFileSync(path.join(OBS, 'state', 'session-test-session.json'), 'utf8'))
    assert.ok(state.edits['BackEnd-WEElectric/src/app.js'])
  })

  it('dentro do escopo não avisa', () => {
    const out = hook('post-tool-use.mjs', {
      tool_name: 'Edit',
      tool_input: { file_path: path.join(PROJECT_DIR, 'FrontEnd-WEElectric', 'src', 'utils', 'custos.js') },
    })
    assert.equal(out, null)
  })

  it('PostToolUseFailure só registra a falha no activity log, sem rastrear edição', () => {
    const out = hook('post-tool-use.mjs', {
      session_id: 'falha',
      hook_event_name: 'PostToolUseFailure',
      tool_name: 'Edit',
      tool_input: { file_path: path.join(PROJECT_DIR, 'BackEnd-WEElectric', 'src', 'app.js') },
      error: 'old_string não encontrado',
    })
    assert.equal(out, null)
    assert.ok(logEntries('activity').some((e) => e.session === 'falha' && e.failed === true))
    assert.ok(!existsSync(path.join(OBS, 'state', 'session-falha.json')))
  })
})

describe('stop-gate', () => {
  it('bloqueia uma vez quando há código sem validação, depois libera', () => {
    const first = hook('stop-gate.mjs', { stop_hook_active: false })
    assert.equal(first?.decision, 'block')
    assert.match(first.reason, /validate\.mjs/)
    assert.equal(hook('stop-gate.mjs', { stop_hook_active: false }), null)
    assert.equal(hook('stop-gate.mjs', { stop_hook_active: true }), null)
  })
})

describe('isGitCommit', () => {
  it('reconhece variações de git commit', () => {
    assert.ok(isGitCommit('git commit -m "x"'))
    assert.ok(isGitCommit('git -C "c:/Users/User/Desktop/WE Electric" commit -m x'))
    assert.ok(isGitCommit('git add . && git commit --amend'))
    assert.ok(!isGitCommit('git log --grep commit'))
    assert.ok(!isGitCommit('git status'))
  })

  it('tolera opções globais, git.exe e maiúsculas', () => {
    assert.ok(isGitCommit('git --no-pager commit -m x'))
    assert.ok(isGitCommit('git.exe commit -m x'))
    assert.ok(isGitCommit('"C:\\Program Files\\Git\\cmd\\git.exe" commit -m x'))
    assert.ok(isGitCommit('GIT commit -m x'))
    assert.ok(isGitCommit('git -c user.name=x --git-dir .git commit'))
    assert.ok(!isGitCommit('git --version && echo commit'))
  })
})

describe('filesToCommit', () => {
  const rel = '.claude/hooks/pre-commit.mjs'

  it('resolve caminho absoluto com aspas/espaços, pathspec do commit e cd anterior', () => {
    assert.ok(filesToCommit(`git add "${path.join(PROJECT_DIR, rel)}" && git commit -m x`).includes(rel))
    assert.ok(filesToCommit(`git commit ${rel} -m "mensagem com espaço"`).includes(rel))
    assert.ok(filesToCommit('cd .claude && git add hooks/pre-commit.mjs && git commit -m x', PROJECT_DIR).includes(rel))
  })

  it('glob ou caminho que não resolve → todos os arquivos alterados', () => {
    const present = changedFiles().filter((f) => !f.deleted).map((f) => f.path)
    for (const command of [
      'git add *.env* && git commit -m x',
      'git add nao-existe.js && git commit -m x',
      'bash -c "git commit -am x"',
      'xargs git add < lista.txt && git commit -m x',
      'for f in a b; do git add "$f"; done; git commit -m x',
      'iex "git commit -am x"',
      "Invoke-Expression 'git commit -am x'",
      'eval "git commit -am x"',
      '(git add . && git commit -m x)',
    ]) {
      const files = filesToCommit(command)
      assert.ok(present.every((f) => files.includes(f)), command)
    }
  })

  it('"git commit" só em texto (grep, git log --grep, echo) fica com o que está staged', () => {
    const staged = filesToCommit('').sort()
    for (const command of ['grep -rn "git commit" .claude/guardrails', 'git log --oneline --grep="git commit"', 'echo "use git commit -m x"']) {
      assert.deepEqual(filesToCommit(command).sort(), staged, command)
    }
  })
})

describe('report.mjs', () => {
  it('não lista edição que falhou e marca o comando de verificação que falhou', () => {
    const session = 'relatorio'
    const failure = { session_id: session, hook_event_name: 'PostToolUseFailure', error: 'falhou' }
    hook('post-tool-use.mjs', { ...failure, tool_name: 'Edit', tool_input: { file_path: path.join(PROJECT_DIR, 'BackEnd-WEElectric', 'src', 'app.js') } })
    hook('post-tool-use.mjs', { session_id: session, tool_name: 'Write', tool_input: { file_path: path.join(PROJECT_DIR, 'docs', 'nota.md') } })
    hook('post-tool-use.mjs', { ...failure, tool_name: 'Bash', tool_input: { command: 'npx vitest run' } })
    const r = spawnSync(process.execPath, [path.join(PROJECT_DIR, '.claude', 'tools', 'report.mjs'), '--session', session, '--json'], {
      encoding: 'utf8',
      env: { ...process.env, HARNESS_OBS_DIR: OBS },
    })
    assert.equal(r.status, 0, r.stderr)
    const report = JSON.parse(r.stdout)
    assert.deepEqual(report.filesEdited, ['docs/nota.md'])
    assert.deepEqual(report.verificationCommands, ['[falhou] npx vitest run'])
  })
})

describe('settings.json', () => {
  it('todo hook registrado aponta para um arquivo existente', () => {
    const { hooks } = JSON.parse(readFileSync(path.join(PROJECT_DIR, '.claude', 'settings.json'), 'utf8'))
    const commands = Object.values(hooks).flat().flatMap((m) => m.hooks.map((h) => h.command))
    assert.ok(commands.length >= 4)
    for (const c of commands) {
      const file = c.match(/\.claude\/hooks\/[\w.-]+\.mjs/)?.[0]
      assert.ok(file && existsSync(path.join(PROJECT_DIR, file)), c)
    }
  })
})
