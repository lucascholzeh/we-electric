# Etapa 4 — distribuição oficial SheetJS

Registro de 2026-11-03; subbloco de dependência, sem aprovação do gate completo de extração/normalização.

## Mudança e origem

`we-electric-data/package.json` fixa `xlsx` no tarball HTTPS oficial `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`. O lockfile registra versão `0.20.3`, a mesma URL em `resolved` e integridade:

```text
sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==
```

A [documentação oficial de instalação Node.js](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/), consultada nesta data por navegação gratuita, identifica esse tarball e o CDN como origem autoritativa. Nenhuma chamada Firecrawl foi usada. O subbloco troca somente SheetJS e remove as oito dependências exclusivas da distribuição npm antiga; alterações anteriores de CLI/Zod/Firecrawl já existiam na árvore de trabalho.

Comando em `we-electric-data/`:

```powershell
npm install --save-exact https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --ignore-scripts --no-audit --no-fund --fetch-timeout=30000 --fetch-retries=1
```

Resultado: código 0, `removed 8 packages, and changed 1 package`. Scripts de instalação desativados. `npm ls xlsx --depth=0`: `xlsx@0.20.3`. Node observado: `v24.16.0`.

## Compatibilidade verificada

```powershell
node node_modules/vitest/vitest.mjs run src/inmetro/sheetjsCompatibility.test.js
node node_modules/eslint/bin/eslint.js src/inmetro/sheetjsCompatibility.test.js
```

Resultados: **1 arquivo / 2 testes PASS** e lint código 0. Os testes importam a nova versão diretamente, sem logger, configuração, `.env`, banco ou loader legado. Cobrem:

- versão em runtime, URL exata e integridade no lockfile;
- API ESM `import xlsx from 'xlsx'`, `read(buffer, {type:'buffer'})` e `utils.sheet_to_json(..., {header:1, defval:null})`, usadas pelo loader existente;
- ida e volta em memória de duas abas sintéticas, cabeçalhos Unicode, valores e tipos numérico/string/booleano, zero, falso, lacunas, código textual com zeros iniciais, célula com fórmula/cache e intervalo mesclado.

O export nomeado `version` informa `0.20.3`; `xlsx.version` no export default ESM é `undefined`. A API utilizada pelo loader permanece disponível. Não houve execução da versão antiga vulnerável nem alteração da lógica do loader.

**Integração adicional executada em 03/11:** as quatro planilhas locais convertidas
2023–2026 foram lidas com a nova versão no container isolado. Evidência com hashes,
abas, contagens e cabeçalhos em `.catalogo-local/evidence/etapa4-workbooks.json`;
procedência permanece incompleta. Ver `etapa4-isolamento.md`. Essa execução
comprova leitura estrutural na versão nova, sem executar o pacote vulnerável antigo.
Normalização, identidade, interpretação de unidades, cotejo integral dos valores
com documentos oficiais e dados publicados continuam **NOT VERIFIED**.

## Auditoria e limites

```powershell
npm audit --json
npm audit --omit=dev --json
```

Auditoria completa: código 1; **5 moderate, 0 high, 0 critical**, na árvore de desenvolvimento ESLint/minimatch (`GHSA-g3hv-75wg-m249`), fora desta troca. Auditoria de produção: código 0, **zero advisories**. A consulta de produção foi repetida com acesso autorizado após uma falha inicial de acesso ao endpoint do registry.

Ausência de advisory no `npm audit` não garante ausência de vulnerabilidades em tarballs externos. Os avisos conhecidos [prototype pollution](https://github.com/advisories/GHSA-4r6h-8v6p-xvw6) e [ReDoS](https://github.com/advisories/GHSA-5pgg-2g8v-p4x9), consultados nesta data, afetam respectivamente versões `<0.19.3` e `<0.20.2`; `0.20.3` está fora dessas faixas. Isso não substitui o isolamento e limites de recursos exigidos pelo plano.

Harness full e revisão independente ficam no gate do bloco consolidado, executados pelo Orchestrator.
