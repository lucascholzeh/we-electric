# Brief para subagent (o Orchestrator preenche e passa como prompt)

Subagents começam **sem** o contexto da conversa. Passe só o necessário — fatos, não a conversa inteira.

```
TAREFA: <uma frase, verbo no infinitivo>
RISCO: LOW | MEDIUM | HIGH — <motivo em uma linha>
CRITÉRIOS DE ACEITE:
  1. <verificável>
  2. <verificável>
CONTEXTO JÁ ESTABELECIDO (não re-investigar):
  - <fato + arquivo:linha>
ARQUIVOS NO ESCOPO: <lista/globs>   (fora disso: só reportar)
ENTRADA PARA ESTA ETAPA: <plano | diff: `git diff -- <paths>` | lista de findings>
NÃO FAZER: <ex.: não alterar contratos de API; não instalar dependências; não rodar scripts que escrevem no banco>
SAÍDA ESPERADA: formato definido no seu agent file.
```
