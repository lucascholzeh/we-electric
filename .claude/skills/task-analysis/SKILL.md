---
name: task-analysis
description: Como investigar o código antes de alterá-lo — localizar código relacionado, entender a arquitetura, achar implementações semelhantes, mapear impacto e riscos e definir a estratégia de testes. Use na etapa de análise do ciclo do Harness (agent task-analyzer ou Orchestrator inline).
---

# Task analysis — READ → UNDERSTAND → PLAN → IMPLEMENT

Nunca GUESS → IMPLEMENT. Cada afirmação da análise aponta para `arquivo:linha` que você leu.

## Roteiro (pare quando tiver confiança suficiente — não leia o repositório inteiro)

1. **Objetivo** — reescreva o pedido como resultado verificável. Separe o que foi pedido do que você supõe.
2. **Pontos de entrada** — `Grep` pelo termo de domínio (nome da tela, rota, campo, label visível) e `Glob` pela
   estrutura (`FrontEnd-WEElectric/src/**/compare/*`). Comece pelo que o usuário vê/chama e desça as camadas.
3. **Fluxo** — siga a cadeia real: view → componente → composable/store → service → rota → controller → service →
   repository → tabela. Anote cada salto com `arquivo:linha`.
4. **Implementação semelhante** — ache o padrão existente mais próximo e reutilize (ver `memory/patterns.md`).
   Duas formas de fazer a mesma coisa no repo é dívida — siga a mais recente/usada.
5. **Impacto** — quem consome o que vai mudar? `Grep` pelo export/função/rota/campo. Módulos compartilhados
   (`utils/custos.js`, `api.js`, `validate.js`, `authMiddleware.js`) têm impacto alto.
6. **Riscos** — contrato quebrado, regressão em consumidor, dado de produção (KI-001), segurança, performance,
   mobile (375px), nome de fornecedor na UI.
7. **Estratégia de testes** — quais testes novos (unidade pura primeiro), quais suítes como regressão, o que vai
   ficar NOT VERIFIED e como mitigar (Playwright, curl em servidor local).
8. **Known issues** — consulte `memory/issues.md` para a área.

## Saída (template `templates/analysis.md`)

Requirement · Acceptance Criteria · Existing Architecture · Impact · Risks (+ nível) · Test Strategy ·
Implementation Plan · Open questions (só as que são decisão do usuário).

## Anti-padrões

- Ler 30 arquivos "para garantir" — leia o caminho do fluxo e os consumidores diretos.
- Concluir "não existe" sem ter buscado por sinônimos (pt-BR e inglês: `consumo`/`consumption`, `preco`/`price`).
- Alterar qualquer arquivo durante a análise.
