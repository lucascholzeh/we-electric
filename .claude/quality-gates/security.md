# Gate 6 — Security

**Obrigatório quando o diff toca:** autenticação/autorização, JWT, entrada do usuário (body/query/params/forms),
SQL, chamadas externas (AutoData, GNews, Firecrawl), segredos/config, uploads, logs com dados de usuário, dependências.

**PASS quando:** `security-reviewer` retornou PASS (zero CRITICAL/HIGH relacionados à tarefa) **e** o secret scan do
`validate.mjs` passou.

**SKIPPED permitido:** nenhuma superfície acima no diff — declarar "SKIPPED — sem superfície de segurança (<motivo>)".

**FAIL (bloqueia entrega):** qualquer CRITICAL/HIGH relacionado à tarefa. Vulnerabilidades pré-existentes não
relacionadas viram Known Issue, não bloqueiam.
