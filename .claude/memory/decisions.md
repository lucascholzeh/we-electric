# Architecture Decisions (ADRs)

Formato: [templates/adr.md](../templates/adr.md). Mais recente no fim.

## ADR-001 — Orchestrator roda na sessão principal, como skill (2026-10-23)
- **Contexto:** o ciclo precisa da conversa com o usuário (perguntas, aprovações, prompts de `ask` dos guardrails) e
  cada subagent começa sem contexto. *Correção (revisão 2026-10-23):* a premissa original — "subagents não podem chamar
  subagents" — está desatualizada: a documentação atual permite aninhar até 3 níveis por padrão. Os agents do Harness
  não recebem a ferramenta `Agent` (`tools:` restrito), então não delegam de qualquer forma.
- **Decisão:** o Orchestrator é a skill `orchestrator`, executada pela sessão principal, que delega para os agents especializados.
- **Alternativas:** agent `orchestrator` como subagent (perderia a conversa e as aprovações; delegação aninhada multiplica o custo de contexto); `claude --agent` (exige flag a cada sessão).
- **Consequências:** o ciclo é ativado pelo `CLAUDE.md` + skill; não existe `agents/orchestrator.md`.

## ADR-002 — Delegação proporcional ao risco (2026-10-23)
- **Contexto:** cada subagent começa sem contexto (re-lê arquivos); usar os 8 em toda tarefa desperdiça tempo e tokens.
- **Decisão:** LOW = tudo inline; MEDIUM = inline + `reviewer` independente (+ `security-reviewer` se tocar entrada/SQL/segredos); HIGH = ciclo completo com agents.
- **Consequências:** revisão independente sempre que o risco justifica; tarefas simples continuam rápidas.

## ADR-003 — Vitest e ESLint nos apps por decisão do usuário; Vitest 5 no backend/pipeline, 3.2 no frontend (2026-10-23)
- **Contexto:** a spec (§21) proíbe instalar ferramentas automaticamente, e Vitest + ESLint foram instalados na criação
  do Harness. Na revisão, **o usuário decidiu mantê-los** (opção A, em commit separado). O Vitest 3.2 traz advisories
  (tinypool e vitest críticos, @vitest/mocker moderado) corrigidos só no Vitest 5, que exige Vite ≥6.4 — o frontend usa Vite 5.4.
- **Decisão (do usuário):** `vitest@^5.0.5` no backend e no pipeline (vite entra como peer de dev); `vitest@^3.2.7` no
  frontend com os advisories aceitos (KI-009). ESLint conforme ADR-004.
- **Alternativas:** reverter as ferramentas (cumpre a §21, mas os gates de Testes/Regressão viram NOT VERIFIED); atualizar
  o Vite do frontend (fora do escopo); `node:test` no backend/pipeline (dois runners diferentes).
- **Consequências:** testes do backend/pipeline exigem Node `^22.12 || ^24`. Ao atualizar o Vite do frontend para ≥6.4,
  subir o Vitest para 5 e fechar a KI-009.

## ADR-004 — ESLint focado em corretude + bulk suppressions (2026-10-23)
- **Contexto:** o baseline tinha 16 erros pré-existentes (unused vars, useless assignment, 1 escape suspeito); corrigi-los seria alterar código de produto fora do escopo.
- **Decisão:** `js.configs.recommended` (+ `vue/flat/essential` no front), sem regras de estilo; `vue/multi-word-component-names` desligada (convenção do projeto); erros existentes congelados com `eslint --suppress-all`.
- **Consequências:** lint falha só para erros **novos**. Reduzir o baseline é tarefa própria (KI-005). Mudar suppressions exige confirmação (guardrail `lint-baseline-*`).

## ADR-005 — Hooks de commit só para commits do Claude (2026-10-23)
- **Contexto:** decisão do usuário; commits manuais (VS Code) não devem mudar de comportamento.
- **Decisão:** pre-commit/post-commit executados pelos hooks `PreToolUse`/`PostToolUse` quando o Claude roda `git commit`. Sem `core.hooksPath`.
- **Consequências:** `node .claude/hooks/pre-commit.mjs` pode ser rodado manualmente por quem quiser a mesma checagem.

## ADR-006 — Guardrails declarativos + hooks Node com falha visível (2026-10-23)
- **Contexto:** regras críticas não podem depender só do prompt; um bug de hook não pode travar a sessão nem desligar os guardrails em silêncio.
- **Decisão:** regras em `guardrails/policy.json` (regex/decisão/motivo), aplicadas por hooks Node. `deny` bloqueia; `ask` força confirmação mesmo com permissão liberada em `settings.local.json`. Erro interno de hook (revisão 2026-10-23, **decisão do usuário**): `systemMessage` explicando o erro e, no PreToolUse, `ask` (fail-closed via confirmação); Stop/PostToolUse só avisam (não têm decisão de permissão). Testes em `.claude/tests/` cobrem cada regra.
- **Consequências:** alterar `policy.json`/hooks/tools exige confirmação (anti-tamper). Toda regra nova precisa de caso de teste.

## ADR-007 — Harness versionado; dados locais fora do git (2026-10-23)
- **Contexto:** o usuário trabalha em mais de um computador (repositório privado).
- **Decisão:** versionar `CLAUDE.md` e `.claude/` (agents, skills do Harness, hooks, tools, guardrails, quality-gates, memory, templates, settings.json). Fora do git: `settings.local.json` (por máquina, contém credenciais), `observability/{logs,state,runs}`, skills de terceiros (symlinks absolutos para `.agents/`).
- **Consequências:** em outro computador basta `npm install` nos apps; skills de terceiros precisam ser reinstaladas (KI-008).

## ADR-008 — Stop gate bloqueia uma vez por situação (2026-10-23)
- **Contexto:** o gate deve impedir "codei, então acabou", mas nunca prender o agente em loop nem impedir uma pergunta ao usuário.
- **Decisão:** bloqueia o Stop quando há código editado sem validação posterior, validação parcial ou validação falha — cada situação uma única vez (`gateAcks`), e nunca com `stop_hook_active`.
- **Consequências:** o agente pode encerrar após o aviso declarando NOT VERIFIED / ⚠️ / ❌ com honestidade.
  Desde a revisão de 2026-10-23, edições por Bash/PowerShell também contam (`git status` + mtime/ctime após o 1º comando
  de shell da sessão; arquivo removido ou movido conta pela data da pasta) — inclusive alterações feitas pelo usuário em paralelo.

## ADR-009 — Skill `pr-review` em vez de `code-review` (2026-10-23)
- **Contexto:** a spec (§19) lista `skills/code-review`, mas o Claude Code já tem a skill embutida `/code-review`; uma skill de
  projeto com o mesmo nome competiria com ela (nome e gatilho iguais).
- **Decisão:** o checklist de review do Harness é a skill `pr-review`, usada pelo agent `reviewer` (`skills:`) e na auto-revisão LOW.
- **Alternativas:** `code-review` (colisão com a embutida); outro nome genérico (`review`) — menos claro sobre o papel.
- **Consequências:** onde a spec diz `code-review`, leia `pr-review`.
