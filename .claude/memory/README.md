# Memory do Harness

Memória **do projeto** (versionada, compartilhada entre computadores). Preferências pessoais do usuário ficam na
auto-memória do Claude Code (`~/.claude/projects/.../memory/`), não aqui.

| Arquivo | Conteúdo | Quando ler |
|---|---|---|
| [project.md](project.md) | comandos, mapa de risco por diretório, fatos de ambiente | início de toda tarefa com código |
| [patterns.md](patterns.md) | padrões reais de controller/service/repository/validação/erros/testes | antes de implementar |
| [decisions.md](decisions.md) | ADRs (decisão, contexto, alternativas, motivo, consequências) | ao propor mudança arquitetural |
| [issues.md](issues.md) | Known Issues (problema, impacto, causa, workaround, status) | ao analisar impacto/riscos |
| [lessons.md](lessons.md) | aprendizados de tarefas anteriores | quando um item parecer relevante |

Regras:
- Leia só o que a tarefa precisa. A memória existe para reduzir retrabalho, não para inflar contexto.
- O que já está no `CLAUDE.md`, no código ou no git log **não** é duplicado aqui.
- Atualize ao final da tarefa (skill `delivery`): decisão nova → ADR; problema encontrado fora do escopo → Known Issue; erro que custou tempo → Lesson.
- **Nunca** armazenar senhas, tokens, API keys, connection strings, valores de `.env` ou dados pessoais. Descreva o *tipo* de segredo, nunca o valor.
- Datas absolutas (AAAA-MM-DD), nunca "ontem" / "semana passada".
