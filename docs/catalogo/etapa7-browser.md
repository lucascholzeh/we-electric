# Etapa 7 — verificação de navegador local

O harness usa Playwright Test 1.65.1 fixado, compatível com Node 24 (`engines >=20`).
Foram acrescentados somente `@playwright/test`, `playwright` e `playwright-core`,
todos 1.65.1; nenhuma versão existente no lockfile foi alterada.

No diretório `FrontEnd-WEElectric`:

```powershell
node scripts/catalogo-e2e.mjs install
node scripts/catalogo-e2e.mjs smoke
node scripts/catalogo-e2e.mjs list
node scripts/catalogo-e2e.mjs serve
```

O comando de teste inicia os serviços automaticamente pelo `webServer` do
Playwright, aguarda o frontend e encerra os processos próprios ao terminar:

```powershell
node scripts/catalogo-e2e.mjs test
```

`serve` verifica as portas 3000/5173 antes de iniciar. Ocupação encerra a tentativa;
nenhum processo existente é terminado. Backend e Vite são filhos Node diretos,
ocultos no Windows, encerrados quando o runner recebe interrupção ou um filho sai.
O backend recebe `WE_ENV=local` antes dos imports. O frontend é compilado com
`vite build --mode catalogo-local` e servido por `vite preview --mode catalogo-local`
em loopback/5173 com porta estrita. O novo runner não abre servidor de desenvolvimento,
HMR, editor ou rotas de leitura de arquivos do Vite; verifica o bundle compilado.
As variáveis herdadas se limitam às do sistema operacional; configurações de banco
e credenciais do shell não entram nos serviços. A configuração local existente
do login restrito de leitura do catálogo permanece responsável pelo acesso Gold.
Não há criação de schema, seed, publicação ou alteração do banco pelo harness.

O navegador e seus utilitários ficam exclusivamente em `.catalogo-local/playwright`.
Resultados JSON e traces de falha ficam em `.catalogo-local/e2e` (ignorado).
Não há alteração persistente do ambiente, instalação global, screenshot automático
ou vídeo. Os projetos executam em 375×812 e 1280×800, sequencialmente, sem retry.

Os testes distinguem explicitamente dados reais parciais (API local sem interceptação
do catálogo) de DTOs completos **SYNTHETIC** interceptados somente no navegador.
Esses DTOs nunca são publicados e seu resultado positivo não comprova cobertura
de cálculo/ranking do piloto real. A identidade/perfil local é uma fixture estreita;
não altera autenticação de produção nem grava usuários ou perfis no banco.

Auditoria em 25/11/2026: grafo completo 19 avisos (8 moderados, 9 altos, 2 críticos);
produção `--omit=dev` 8 (1 moderado, 7 altos, zero crítico). O grafo de advisories
não inclui os três pacotes Playwright. Os avisos críticos existentes são
`vitest@3.2.7` e `tinypool@1.1.1`. Os testes são arquivos confiáveis do workspace,
executados pela CLI sem modo UI/API; não recebem opções de worker externas.
Estes números usam escopos distintos e não
representam crescimento causado pela instalação. Isto não dispensa a avaliação
dos avisos de produção nas alterações do cliente. Evidência detalhada local:
`.catalogo-local/e2e-dependencies.json` e relatórios `e2e-audit*.json`.

## Execução final — 26/11/2026

`node scripts/catalogo-e2e.mjs test --max-failures=1` passou **14/14**, em
27,9 segundos, sem skips, retries ou flaky, em 375×812 e 1280×800. Inclui
Calculadora ICE/BEV/PHEV, Comparação com métricas incompatíveis, Match com
0/1/2 famílias válidas e as três telas contra as quatro fichas Toyota reais.
Os resultados numéricos positivos continuam exclusivos das fixtures sintéticas.
Prova privada preservada: `.catalogo-local/e2e/accepted-20261126-results.json`,
início `2026-11-26T11:25:14.028Z`.

A primeira tentativa falhou por servidor ausente. O `webServer` agora inicia
`serve` automaticamente, sem reutilizar processos existentes. Um ensaio limitado
identificou `getByLabel` exato incompatível com labels que envolvem opções;
seletores usam agora `getByRole('combobox', { name, exact: true })`, sem mudar
expectativas. Arquivos `.e2e.js` e `testMatch` explícito separam Playwright de
Vitest; as jornadas continuam efetivamente executadas pelo comando acima.
Rechecagem independente: `etapa7-seguranca-final.md`.
