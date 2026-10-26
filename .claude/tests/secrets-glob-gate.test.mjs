import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { evaluateStop, withShellEdits } from '../tools/lib/gate.mjs'
import { globToRegExp, matchesAny } from '../tools/lib/glob.mjs'
import { isCodeFile, loadPolicy } from '../tools/lib/policy.mjs'
import { loadEnvSecrets, redact, scanText } from '../tools/lib/secrets.mjs'

const policy = loadPolicy()
const j = (...p) => p.join('')
const FAKE = {
  jwt: j('eyJhbGciOiJIUzI1NiJ9', '.', 'eyJyb2xlIjoic2VydmljZV9yb2xlIn0', '.', 'c2lnbmF0dXJlLWZha2UtMTIz'),
  key: j('-----BEGIN RSA ', 'PRIVATE KEY-----'),
  gh: j('ghp_', 'a'.repeat(36)),
}

describe('scanText', () => {
  it('detecta padrões conhecidos e informa linha, nunca o valor', () => {
    const f = scanText(`ok\nconst t = '${FAKE.jwt}'\n${FAKE.key}\n${FAKE.gh}`, { policy })
    assert.deepEqual(f.map((x) => [x.id, x.line]), [['jwt', 2], ['private-key', 3], ['github-token', 4]])
    assert.ok(!JSON.stringify(f).includes(FAKE.jwt))
  })

  it('ignora placeholders', () => {
    assert.deepEqual(scanText(`api_key = "your-api-key-here"\ntoken: '<seu-token-aqui>'`, { policy }), [])
  })

  it('detecta valores reais vindos do .env', () => {
    const envSecrets = [{ key: 'JWT_SECRET', value: 'um-segredo-bem-grande' }]
    assert.deepEqual(scanText('header = um-segredo-bem-grande', { policy, envSecrets }).map((x) => x.id), ['env:JWT_SECRET'])
  })

  it('placeholder na mesma linha não mascara um segredo real (todos os matches são avaliados)', () => {
    const real = j('R7p', 'Lq2', 'Xz9', 'Vw4', 'Kt8', 'Mn3')
    assert.deepEqual(scanText(`{"password":"changeme-local-dev","token":"${real}${real}"}`, { policy }).map((x) => x.id), ['generic-secret-assignment'])
    const conns = `A=${j('postgres', '://postgres:postgres@localhost/dev')} B=${j('postgres', '://app:', real, '@db.internal/prod')}`
    assert.deepEqual(scanText(conns, { policy }).map((x) => x.id), ['connection-string-password'])
  })

  it('detecta atribuição sem aspas (env/compose/YAML) e chave secreta do Supabase', () => {
    const rnd = j('q7Lm2Xv9', 'Rt4Kp8Wz')
    const ids = (t) => scanText(t, { policy }).map((x) => x.id)
    assert.deepEqual(ids(`JWT_SECRET=${rnd}`), ['env-assignment-unquoted'])
    assert.deepEqual(ids(`export GNEWS_API_KEY=${j('0123456789abcdef', '0123456789abcdef')}`), ['env-assignment-unquoted'])
    assert.deepEqual(ids(`      - SUPABASE_SERVICE_ROLE_KEY=${rnd}`), ['env-assignment-unquoted'])
    assert.deepEqual(ids(`  password: ${rnd}`), ['yaml-secret-unquoted'])
    assert.deepEqual(ids(`const k = "${j('sb_', 'secret_', rnd, rnd)}"`), ['supabase-secret-key'])
  })

  it('sem falso positivo em código, referências e placeholders sem aspas', () => {
    for (const t of [
      'const API_KEY = process.env.API_KEY',
      'JWT_SECRET=${JWT_SECRET}',
      'JWT_SECRET=$JWT_SECRET',
      'JWT_SECRET=troque-para-um-segredo-seguro',
      'password: hashedPassword',
      '  password: ${DB_PASSWORD}',
      '    token: gerarToken(usuario1),',
      '  password: req.body.senha1',
    ]) assert.deepEqual(scanText(t, { policy }), [], t)
  })

  it('redact substitui segredos em estruturas aninhadas', () => {
    const envSecrets = [{ key: 'K', value: 'valor-secreto-123' }]
    const out = redact({ cmd: `curl -H "${FAKE.jwt}"`, nested: ['x valor-secreto-123 y'] }, { policy, envSecrets })
    assert.equal(out.cmd, 'curl -H "[REDACTED]"')
    assert.equal(out.nested[0], 'x [REDACTED] y')
  })

  it('redact aplica os padrões ancorados (sem aspas) em cada linha de um texto multilinha', () => {
    const value = ['Zx81kLmQ', 'pR3sTuVw9'].join('')
    const out = redact(`cd api\nJWT_SECRET=${value} node x.js\n  password: ${value}`, { policy })
    assert.ok(!out.includes(value), out)
    assert.equal(out.split('\n').length, 3)
  })
})

describe('loadEnvSecrets', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'harness-env-'))
  after(() => rmSync(dir, { recursive: true, force: true }))

  it('lê .env da raiz e de 1 nível, só chaves sensíveis, inclui senha de URL', () => {
    // POSTGRES_PASSWORD=postgres: palavra única curta é ignorada (evita falso positivo em todo comando com "postgres").
    writeFileSync(path.join(dir, '.env'), j('JWT_SECRET=', '"segredo-da-raiz-1"', '\nLOG_LEVEL=debuggingverbose\nPORT=3000\nPOSTGRES_PASSWORD=postgres\n'))
    mkdirSync(path.join(dir, 'api'))
    writeFileSync(path.join(dir, 'api', '.env'), `DATABASE_URL=${j('postgresql://u', ':', 'Senha%21Forte', '@host:5432/db')}\n`)
    writeFileSync(path.join(dir, 'api', '.env.example'), 'GNEWS_API_KEY=coloque-sua-chave-aqui\n')
    const keys = loadEnvSecrets(policy, dir).map((s) => s.key).sort()
    assert.deepEqual(keys, ['DATABASE_URL', 'DATABASE_URL(password)', 'JWT_SECRET'])
    assert.equal(loadEnvSecrets(policy, dir).find((s) => s.key === 'DATABASE_URL(password)').value, 'Senha!Forte')
  })

  it('ignora diretórios com nome de .env (ex.: .env.d/) em vez de falhar com EISDIR', () => {
    mkdirSync(path.join(dir, 'api', '.env.d'))
    mkdirSync(path.join(dir, '.env.local'))
    assert.ok(loadEnvSecrets(policy, dir).some((s) => s.key === 'JWT_SECRET'))
  })
})

describe('glob', () => {
  it('casa diretórios, curingas e arquivos exatos', () => {
    assert.ok(matchesAny('FrontEnd-WEElectric/src/utils/custos.js', ['FrontEnd-WEElectric/src/utils/']))
    assert.ok(matchesAny('FrontEnd-WEElectric/src/a/b/c.vue', ['FrontEnd-WEElectric/src/**/*.vue']))
    assert.ok(matchesAny('FrontEnd-WEElectric/src/c.vue', ['FrontEnd-WEElectric/src/**/*.vue']))
    assert.ok(matchesAny('BackEnd-WEElectric/src/app.js', ['./BackEnd-WEElectric/src/app.js']))
    assert.ok(!matchesAny('BackEnd-WEElectric/src/app.js', ['FrontEnd-WEElectric/']))
    assert.ok(!matchesAny('src/a/b.js', ['src/*.js']))
    assert.ok(globToRegExp('a.b(c)').test('a.b(c)'))
  })
})

describe('isCodeFile', () => {
  it('distingue código de documentação/memória', () => {
    assert.ok(isCodeFile('FrontEnd-WEElectric/src/App.vue', policy))
    assert.ok(isCodeFile('BackEnd-WEElectric/package.json', policy))
    assert.ok(isCodeFile('.claude/hooks/pre-tool-use.mjs', policy))
    assert.ok(isCodeFile('.claude/guardrails/policy.json', policy))
    assert.ok(isCodeFile('.claude/settings.json', policy))
    assert.ok(!isCodeFile('.claude/settings.local.json', policy))
    assert.ok(!isCodeFile('README.md', policy))
    assert.ok(!isCodeFile('.claude/memory/lessons.md', policy))
    assert.ok(!isCodeFile('.claude/skills/x/scripts/a.js', policy))
  })
})

describe('evaluateStop', () => {
  const t0 = '2026-10-23T10:00:00.000Z'
  const t1 = '2026-10-23T10:05:00.000Z'
  const code = { edits: { 'BackEnd-WEElectric/src/app.js': t0 } }
  const ok = { ts: t1, status: 'pass', files: ['BackEnd-WEElectric/src/app.js'], checks: [] }

  it('libera sem edições de código', () => {
    assert.equal(evaluateStop({ state: {}, policy }).block, false)
    assert.equal(evaluateStop({ state: { edits: { 'README.md': t0 } }, policy }).block, false)
  })

  it('bloqueia código sem validação ou validado antes da última edição', () => {
    assert.equal(evaluateStop({ state: code, lastValidation: null, policy }).block, true)
    assert.equal(evaluateStop({ state: { edits: { 'BackEnd-WEElectric/src/app.js': t1 } }, lastValidation: { ...ok, ts: t0 }, policy }).block, true)
  })

  it('libera com validação posterior que passou e cobre os arquivos', () => {
    assert.equal(evaluateStop({ state: code, lastValidation: ok, policy }).block, false)
  })

  it('bloqueia validação que não cobriu os arquivos', () => {
    const r = evaluateStop({ state: code, lastValidation: { ...ok, files: ['outro.js'] }, policy })
    assert.equal(r.block, true)
    assert.match(r.reason, /não cobriu/)
  })

  it('bloqueia validação que falhou, citando o check', () => {
    const r = evaluateStop({ state: code, lastValidation: { ...ok, status: 'fail', checks: [{ name: 'tests', app: 'api', status: 'fail' }] }, policy })
    assert.equal(r.block, true)
    assert.match(r.reason, /tests \(api\)/)
  })

  it('código alterado por shell (git status + mtime após o início da sessão) entra como edição', () => {
    const since = Date.parse(t0)
    const mtimes = { 'a.js': since + 1000, 'b.js': since - 1000, 'c.js': since + 9000, src: since + 2000, 'src/novo': since + 3000, 'src/novo/r.js': since - 5000 }
    const changed = [
      { path: 'a.js' },
      { path: 'b.js' },
      { path: 'c.js' },
      { path: 'gone.js', deleted: true }, // pasta (raiz) sem mudança depois do início
      { path: 'src/x.js', deleted: true }, // removido/movido por shell: vale a data da pasta
      { path: 'src/sub/y.js', deleted: true }, // pasta inteira removida: sobe até a existente
      { path: 'src/novo/r.js', renamed: true }, // git mv de pasta: arquivo mantém as datas; a pasta renomeada ganha ctime
    ]
    const edits = withShellEdits({ 'c.js': t1 }, changed, since, (f) => mtimes[f] ?? 0)
    assert.deepEqual(Object.keys(edits).sort(), ['a.js', 'c.js', 'src/novo/r.js', 'src/sub/y.js', 'src/x.js'])
    assert.equal(edits['c.js'], t1) // a edição rastreada (mais recente) prevalece sobre o mtime
    assert.deepEqual(withShellEdits({ 'x.js': t0 }, changed, NaN, () => Date.now()), { 'x.js': t0 })
    assert.equal(evaluateStop({ state: { edits }, lastValidation: null, policy }).block, true)
  })

  it('cada situação bloqueia uma única vez; stop_hook_active sempre libera', () => {
    const first = evaluateStop({ state: code, lastValidation: null, policy })
    assert.equal(evaluateStop({ state: { ...code, gateAcks: { [first.key]: t1 } }, lastValidation: null, policy }).block, false)
    assert.equal(evaluateStop({ state: code, lastValidation: null, policy, stopHookActive: true }).block, false)
  })
})
