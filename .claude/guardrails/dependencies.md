# Dependency Guardrail

Nenhuma dependência entra sem justificativa. Aplicação mecânica (ask — o usuário decide):

| Gatilho | Regra |
|---|---|
| `npm install <pkg>` / `npm i <pkg>` / `pnpm add` / `yarn add` / `bun add` | `dependency-install` |
| Edit/Write que adiciona chave em `dependencies`/`devDependencies`/`peer`/`optional` de um `package.json` | `dependency-added` |
| `npm audit fix` | `dependency-audit-fix` |
| Editar `package-lock.json` à mão | `lockfile-edit` (deny) |

`npm install` / `npm ci` sem pacote (restaurar) não pedem confirmação.

**Justificativa obrigatória (escrever ao usuário ANTES do prompt):**
1. **Por que é necessária** — o que não dá para fazer sem ela.
2. **Problema que resolve** — em termos do requisito.
3. **Impacto** — tamanho no bundle (frontend), superfície de segurança, manutenção/licença, versão escolhida e compatibilidade.
4. **Alternativa existente** — por que nada já instalado (ou API nativa do Node/navegador) resolve.

Preferir: API nativa > dependência já presente > dependência nova pequena e mantida. Nunca instalar ferramenta
apenas para "satisfazer o Harness": o Harness usa o que o projeto já tem (`tools/detect.mjs`).
