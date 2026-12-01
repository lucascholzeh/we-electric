# Operação local do catálogo

Esta entrega usa somente o ambiente local. A CLI está fixada em 2.75.0, com `tar@7.5.22` no instalador. Node 24 e Docker Desktop Linux são necessários.

## Iniciar e conferir

No diretório `we-electric-data/`:

```powershell
npm run local:start
npm run local:check
node scripts/verify-local.mjs
node scripts/verify-apps-local.mjs
```

O wrapper usa runtime isolado em `.catalogo-local/runtime`, copia a configuração versionada e fixa Postgres 17.11.0.006. Não permite `.env*` nem vínculo com projeto remoto nesse runtime. Os comandos Docker usam somente o daemon local; o proxy temporário por IPC força toda publicação a 127.0.0.1 antes de criar containers. API local 15421 e DB 15422 são as únicas publicações. Auth interno da plataforma não altera o JWT do backend; signup e acesso anônimo permanecem desativados.

Credenciais ficam exclusivamente em `we-electric-data/.env.catalogo.local`, ignorado pelo Git. O endereço padrão público do DB vem da configuração local; apenas endereços personalizados são persistidos. Não imprimir esse arquivo nem a saída bruta de `supabase status`.

O início direto da CLI no diretório do coletor não faz parte desta operação: a versão Go busca arquivos dotenv nesse caminho e o Docker Desktop desta máquina ignora o default de bind da rede. O wrapper cobre os dois comportamentos verificados.

## Executar os aplicativos

Em terminais separados:

```powershell
# BackEnd-WEElectric/
npm run start:local

# FrontEnd-WEElectric/
npm run dev:local
```

API em 127.0.0.1:3000 e frontend em 127.0.0.1:5173. O boot do backend não aplica DDL. A preparação de esquema legado é operação explícita, permitida somente após o gate da etapa correspondente; não é necessária para verificar o boot da etapa 1. Notícias externas retornam 503 no modo local, antes de qualquer cliente externo.

`verify-local.mjs` faz somente leitura autenticada no DB/Storage local e informa versão/contagens. `verify-apps-local.mjs` abre API/Vite reais, verifica respostas e bind, e fecha ambos. Não executar esses smokes enquanto as mesmas portas estiverem em uso por outro processo.

## Parar

```powershell
# we-electric-data/
npm run local:stop
```

Volumes são preservados. Qualquer falha de verificação do wrapper também tenta parar o stack preservando volumes; uma falha adicional de parada é explícita. O proxy IPC é fechado ao fim de cada comando.

## Migrações e prova de integridade

No diretório `we-electric-data/`:

```powershell
npm run local:migrate
node scripts/verify-catalogo-schema.mjs
node scripts/verify-catalogo-legacy.mjs
```

`local:migrate` aplica exclusivamente migrations versionadas, pelo runtime e proxy já isolados. A CLI usa `migration up --local`; nenhum argumento de destino remoto é aceito pelo wrapper. Repetir não reaplica migrations presentes no histórico.

O primeiro verificador faz testes reais em transação com rollback; antes da instalação pode provar a migration em banco vazio. O segundo cria um banco local temporário com fixture legada e papéis de teste sufixados, aplica a mesma estrutura e testa o importador com transações reais. Usa Storage mínimo somente nessa fixture; o primeiro verifica as tabelas/políticas do Storage Supabase real. O banco temporário e os papéis são removidos no finally. Nenhum deles lê ambientes legados ou dados de produção.

A baseline usa `importLegacyBaseline(client,{captureKey})` com cliente dedicado de loopback:15422; a função controla sua própria transação. Não executar dentro de outra transação. Chave existente representa captura imutável; qualquer mudança de conjunto/valor exige nova chave. Papéis, schemas e contrato da publicação estão em `we-electric-data/supabase/README.md`.

## Validação

`node .claude/tools/validate.mjs --level full --json` permanece inalterado. Seu scanner interno lê ambientes locais exclusivamente em memória para detectar/redigir vazamentos; isso não carrega credenciais nos aplicativos nem conecta destinos. A autorização do plano inclui esse scanner obrigatório. Leituras diretas, dumps de ambientes ou uso de credenciais de produção continuam fora da operação.
## Aquisição direta (gate aprovado em 03/11)

Antes da primeira operação, execute `node scripts/provision-catalogo-local.mjs`
em `we-electric-data/`. O bootstrap configura os logins dedicados de ingestão e
revisão e pode ser repetido sem rotacionar senhas. Para conferir a separação real,
use `node scripts/verify-catalogo-local-roles.mjs`. O CLI não utiliza a credencial
administrativa como fallback. Portas atuais: API/Storage `15421`, PostgreSQL
`15422`, shadow `15420`; todas restritas a loopback.

Executar a partir de `we-electric-data`: `node scripts/catalogo-local.mjs discover <fonte> <chave-da-execucao>` prepara tarefas das sementes pesquisadas; `acquire <uuid-da-execucao> [limite]` processa serialmente até 100 tarefas; `status <uuid-da-execucao>` e `credits` consultam o estado. Migrations operacionais, de recuperação e de autorização de fontes foram promovidas ao banco local em 03/11, após integração e revisão independente do fluxo direto.

O comando exige ambiente local e usa o papel `catalogo_ingest`. A descoberta não concede autorização de retenção: fonte ausente ou sem termos/permissão em `bronze.sources` retorna diagnóstico sem enfileirar. Chaves de Storage são lidas apenas do arquivo local ignorado. Firecrawl pago continua suspenso e tecnicamente incompleto (B/C); a aprovação é somente da via direta. O piloto real ainda não foi coletado.

## Extração XLSX isolada

Em `we-electric-data/`, `node scripts/build-catalogo-parser.mjs` prepara uma imagem
com contexto mínimo e registra o ID imutável em `.catalogo-local/parser/image.json`.
Rebuild é necessário após mudanças em worker, extrator ou dependência. A execução
do parser usa esse ID, sem download automático de imagem.

`node scripts/verify-catalogo-parser.mjs` verifica isolamento em containers reais
e lê as quatro planilhas convertidas por `extractWorkbookIsolated({bytes})`.
Resultados ficam em `.catalogo-local/evidence/etapa4-*.json`. Não rodar novamente
apenas para consultar resultados existentes; repetir quando houver mudança ou
falha pertinente. O módulo de extração não recebe credenciais nem acessa banco.

Os arquivos convertidos são derivados de procedência incompleta. Não executar o
loader legado para publicar valores no catálogo; o novo extrator retorna somente
células e localizadores, sem resolver identidade, combustível, ciclo ou ano-modelo.

