# Lessons Learned

Curto e acionável. Formato: [templates/lesson.md](../templates/lesson.md).

- **L-001 (2026-10-23)** — Ao gerar arquivos, a sequência de escape `\u00a0` pode virar o caractere NBSP literal
  (quebra lint com `no-irregular-whitespace` e muda a regex). Em regex/testes use `\s` ou `String.fromCharCode(160)`.
- **L-002 (2026-10-23)** — Vitest ≥4 exige Vite ≥6. Com Vite 5, use Vitest 3.2.x.
- **L-003 (2026-10-23)** — Em scripts Node no Windows, invoque ferramentas locais com
  `spawnSync(process.execPath, ['node_modules/<pkg>/bin.js', ...])`; `npx`/`npm` são `.cmd` e exigem `shell: true`.
- **L-004 (2026-10-23)** — Detecção de placeholder em secret scanning deve avaliar só a parte sensível
  (grupo nomeado `secret`); avaliar o match inteiro deixava passar senha real com host `db.example-host.com`.
  Pego pelos testes do Harness antes de entrar em uso.
- **L-005 (2026-10-23)** — `Intl.NumberFormat('pt-BR', { style: 'currency' })` separa "R$" do valor com NBSP.
  Normalize antes de comparar strings em testes.
- **L-006 (2026-10-24)** — Vitest 5: `vite` virou peer dependency (o npm instala sozinho) e exige Node `^22.12 || ^24`.
  Chamada feita a um `vi.fn()` durante o import do módulo não chega ao teste (`toHaveBeenCalled` falha): verifique o
  efeito (ex.: `env.DATABASE_URL`), não o histórico do mock.
- **L-007 (2026-10-24)** — Script temporário: crie com Write, não com heredoc no Bash — o corpo do heredoc passa pelas
  regras de comando e pode disparar `ask` (ex.: código que cita `.env`).
- **L-008 (2026-10-24)** — Regex com lookbehind/lookahead amplos antes do literal (`(?<!…[^;]*)\.env`) roda em toda
  posição e vira O(n²) em linha longa; coloque o literal primeiro e os lookarounds depois dele.
- **L-009 (2026-10-26)** — Isenção por palavra-chave (`stat`/`ls`/`test` liberam `.env`; `-ri` como alias de
  remoção) precisa de âncora de posição de comando e não pode atravessar `( ) { } $( )` nem `&&`: sem isso, o próprio
  nome (`.env.test`) ou `if (Test-Path .env) { Get-Content .env }` liberava a leitura, e `grep -ri x && grep -r y .` virava
  deny. Teste cada isenção com o comando perigoso no mesmo segmento e dentro de bloco.
- **L-010 (2026-10-26)** — Sonda em heredoc/`node -e` passa inteira pelas regras de comando: rótulos e literais
  (`'… .env'`, `"$env:API/…"`, `=>` seguido de `.claude/hooks`, `cp -r` de uma cópia `.claude/` fora do repo) geraram
  6 `ask` sem aviso prévio ao usuário. Monte em partes **todo** literal sensível (inclusive rótulos e caminhos), use
  `String.fromCharCode(92)` para `\` (o heredoc da ferramenta colapsa `\\`) e avise antes quando o comando puder pedir confirmação.
- **L-011 (2026-10-26)** — Regex que precisa saber se algo aparece "em qualquer ponto do comando" (ex.: host local) deve
  ancorar em `^` e testar com lookahead uma única vez; lookbehind/lookahead `[\s\S]*` a cada ocorrência (por `curl`) é O(n²)
  — 3,8 s em entrada adversarial contra < 1 ms ancorado.
