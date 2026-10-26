# Security Guardrail

| Regra | Aplicação (policy.json) | Decisão |
|---|---|---|
| Credencial no conteúdo novo de qualquer arquivo (fora de `.env`; `.env.example/.sample/.template` são escaneados) | `secret-in-file` — padrões conhecidos + valores reais dos `.env` locais | deny |
| Credencial em linha de comando | `secret-in-command` | ask |
| Ler/copiar/enviar `.env` pelo shell (só metadados — `stat`, `ls`, `test`, `wc`, `git ls-files` no início do comando ou de um `if`, fora de `$( )`/`( )`/`{ }` — não pedem) | `secret-env-file` | ask |
| `grep -r` a partir da raiz ou de um app, com qualquer padrão (lê os `.env`; `--include`/`--exclude` só isentam se deixarem os `.env` de fora) | `secret-env-grep` | ask |
| Ler `.env` pela ferramenta Read | `permissions.ask` em `settings.json` | ask |
| Despejar variáveis de ambiente (`printenv`, `$JWT_SECRET`, `Get-ChildItem env:`) | `secret-env-dump` | ask |
| Editar `.env` | `secret-env-file-edit` | ask |
| `rm -rf` / `Remove-Item -Recurse` em raiz, home, `.`, `*` | `fs-catastrophic-*` | deny |
| Formatar disco, `dd` em device, fork bomb | `disk-destructive`, `fork-bomb` | deny |
| `curl … \| sh`, `iwr … \| iex` | `remote-code-exec` | ask |
| Logs/observability nunca guardam segredos | redação automática em `tools/lib/log.mjs` | — |

**Padrões detectados:** private key, AWS, JWT (inclui service role do Supabase), connection string com senha,
Firecrawl (`fc-`), Anthropic, OpenAI, GitHub, Google, Slack, Stripe, Supabase (`sb_secret_`), atribuições genéricas
`secret|token|password|senha|api_key|service_role = "<12+ chars>"` e sem aspas — `NOME_SECRET=valor` (env/compose/shell)
e `password: valor` com letras e dígitos (YAML). Placeholders (`your-…`, `<…>`, `changeme`, `troque…`,
`postgres:postgres@`, `${VAR}`) são ignorados — avaliados só na parte sensível de **cada** match da linha.

**Regras de código (checadas pelo `security-reviewer`):** SQL sempre parametrizado; Zod em toda entrada; nada de
`v-html` com dado externo; JWT verificado em toda rota protegida; nunca logar senha/token/payload de auth;
mensagens de erro sem stack/SQL para o cliente; chamadas externas com timeout e URL não controlada pelo usuário.

Scanner manual: `node .claude/tools/secret-scan.mjs [--staged | arquivos]` — imprime `arquivo:linha tipo`, nunca o valor.
