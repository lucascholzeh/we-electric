# Ponto de retomada após interrupção de créditos

## Retomada vigente — Etapa8 em execução; Etapa7 aceita

- Checkpoint30/11 para commit/push solicitado: Fiat teve revisão dos6envelopes
  concluída; contratos `etapa8-fiat-html-contrato.md` e
  `etapa8-fiat-silver-contrato.md` prontos. Migration20 ainda NÃO implementada.
- Full30/11 antesdo commit: PASS1545coletor+8skip,111frontend+build,
  94backend,243Harness.52testes focais deexportação.460arquivos staged sem
  credenciais; banco/documentos privados não versionados. Literais sintéticos
  dos testes gerados emruntime; caso redundante decontagem incorporado ao
  ensaio completo(40artefatos), preservando expectativas e prazos existentes.
- Exportador: correçõesB1/B2 e delta operacional revisados,53testesPASS.
  Medição real encontrou183MB em silver.candidates; arquivo permitido256MiB,
  documentos/parsers continuam50MiB. Falso positivo ao interpretar escapes nãoJSON
  em bytesPDF/XLSX corrigido; JSON inválido/segredos continuam recusados.
- Exportação real ainda NÃO concluída: falta registrar revisão do contato público
  Toyota `clientes@sac.toyota.com.br`, conferido nas12páginas do envelope
  a127a02e-fe3f-47db-aacb-bf50a8e6726c; prova privada
  `toyota-contact-evidence.json` vincula parent b97ec0f6-347a-49dc-b5d3-c7892162d759
  e SHA. Próximo: decisão de contato por artefato/hash/fonte, export e retomada.
  Código/testes/documentação viaGit; banco, credenciais e `.catalogo-local` são
  privados e NÃO acompanham clone. Pacote de transferência ainda pendente.

- Manifesto `we-electric-data/pilot/manifest.json`:3Toyota ICE documentais,
  classificação proposta separada do powertrain canônico nulo.25testes+CLI local
  PASS; composição ainda incompleta (faltam47 e≥10ICE pré2015). `etapa8-manifesto.md`.
- ComplementosFiat:4HTML oficiais adquiridos e extraídos emcontainer isolado,
  UM POST/1crédito cada; consumoTOTAL8/1000, zeroreservas pendentes.
  Principal49artefatos/5229candidatos/4veículos/32Gold/19migrations.
  NÃO repetir aquisição, enqueue ou parser. Prova privada
  `official-complements/envelopes-20261126.json` contém4IDs+hashes.
  Conteúdo em `official-complements/{hybrid-release,pulse-my26,fastback-my26,pulse-my25}/html-envelope.json`.
- AstraMedium `stage8_evidence_inventory` confere os4envelopes offline e prepara
  contrato Fiat cruzando índices/press comPDFs existentes; `etapa8-fiat-html-contrato.md`
  ainda em trabalho. Pesquisa anterior: `etapa8-fiat-complementos.md`.
- Exportação implementada/testesfocais35, MAS real NÃO executada: revisão bloqueou
  parsersPDF/XLSX nohost e bloqueio genérico de email institucional. Autor ativo
  `transfer_export` corrige ciclo1 usando linhagem/extratos já isolados e contatos
  explicitamente revisados por artefato/hash/fonte. `etapa8-exportacao-security.md`.
  Próximo: recheckdoDELTA, exportlocalreal+retomada; import/segundodestino ainda
  NÃO implementados. Não declarar etapa8 completa.

## Fechamento da Etapa7

- Etapa7 fechada: `etapa7-aceite.md`. Full26/11T11:27:00.430Z PASS:
  backend94/frontend111/coletor1468+8skip/Harness243, lint e build aprovados.
- Browser14/14 em375×812/1280×800, semskip/flaky; prova privada
  `e2e/accepted-20261126-results.json`. Três fluxos com4Toyota reais parciais;
  referências numéricas completas sintéticas. Reviews funcional/segurança fechados.
- Próxima Etapa8: piloto50 com identidade evidenciada e composição do plano,
  revisão20 estratificados, pacote de transferência e ensaio em segundo local.
  NÃO repetir testes, fontes, parser, SQL ou gates encerrados.
- Principal preservado:19migrations/37artefatos/5229candidatos/4veículos/32valores;
  Firecrawl4/1000. Produção não acessada. Docker/Supabase local recuperados.

## Histórico da correção dos testes da Etapa7

- 26/11: os 100 testes focais, build local e revisão estática estão fechados.
  Supressões ESLint obsoletas removidas: 11→10, nenhuma adicionada; prova privada
  `eslint-prune-stage7-proof.json`. Harness e políticas intactos.
- Primeira execução Playwright: 14 falhas por servidor ausente (conexão recusada).
  Configuração agora inicia `serve` automaticamente com `webServer`, sem reutilizar
  servidor existente. Ensaio limitado chegou à tela e identificou seletor de teste:
  `getByLabel` exato em label contendo opções; ajustar para combobox por nome.
- Responsável ativo por testes/runner: `browser_repair`; revisão independente de
  segurança: `stage7_security_final`. NÃO repetir os testes/SQL/coletas fechados.
  Próximo: navegador nos dois tamanhos, revisões do delta e full; etapa7 ainda aberta.

## Estado consolidado da Etapa6 e implementação da Etapa7

- Etapas4,5,6 aceitas. `etapa6-api-aceite.md` reúne provas; NÃO repetir os gates.
-19migrations locais;19 imutável SHA
  `3963df2964771b8e60439219cd92c135b23ea7373a88c460fd4850e73ddea9ae`.
  APIv2 e v1 consultam Gold com login exclusivo API, readonly, no-store,
  snapshots explícitos e cursor. Nenhum GET coleta ou grava.
- Ensaio finalSQL/HTTP5gates/39requisições PASS; prova privada
  `api-access/verification-2026-11-25T17-34-34-853Z-c6e17084.json`.
  Leitura materializada por statement manteve valores/revogação e reduziu
 39requisições de324s para13s, máximo13,8s→0,68s. Sem cache entre requisições.
- Full25/11T17:38:34.259Z PASS1468/8skip,94,56+build,243; reviews fechados.
  Aplicação realAPI:7HTTP PASS/75tabelas inalteradas, papéis/credenciais antigos
  preservados; `api-principal-verification.json`. API provisionada com --api.
- Próxima Etapa7: migrar serviços/stores Vue para v2, Calculadora dimensional,
  Match estrito preservando pesos, Comparação parcial; testes numéricos e
  Playwright375×812/1280×800. Usar contratos atuais, sem reabrir coleta/Gold.
- Etapa7 em andamento: `etapa7-frontend-contrato.md`; cliente v2 por operação,
  domínio numérico e fixtures gravados. Calculadora→Match→Comparação em integração.
  Review inicial `etapa7-dominio-review.md`: aritmética referência correta;
  fechar validação de contextos/unidades e vigência FIPE antes do recheck.
- Três fluxos integrados,93testes focais passaram antes dos últimos regressivos.
  Review de integração achou caminhos legados em Destaques/TCO/card/scoring:
  correções persistidas para contextos/ciclos, tarifa editável, unidade exibida,
  média por gasto e PHEV100%/flex com combustível selecionado. Autor termina
  regressões e lint/build antes de FINALREADY; não declarar gate7 fechado ainda.
- Browser14casos registrados, NÃO executados. Próxima ação após FINALREADY:
  recheck somente findings, limpar APENAS suppressions ESLint obsoletas do
  projeto (sem acrescentar supressões/alterar Harness), executar navegador375/1280
  e fecharfull. Baselineeslint foi incluída no escopo para esse saneamento.
- Playwright1.65.1 exato instalado (Node>=20), Chromium somente no workspace.
  Runner `FrontEnd-WEElectric/scripts/catalogo-e2e.mjs` usa build local+preview
  estático, loopback, sem dev/HMR. Suites375×812/1280×800 aguardam telas prontas.
  Audit produção8/total19 não são escopos iguais; três pacotes Playwright novos,
  nenhuma versão preexistente alterada; sem advisory Playwright no grafo.
- Estado:19migrations/37artefatos/5229candidatos/4veículos/32valores publicados;
  mesma revisãoGold73c4e4d6-0228-4d99-a506-ff03c39b8871. Preço/linha atual
  sem evidência. Firecrawl4/1000. Etapas7–9/piloto50 continuam pendentes.

## Histórico — fechamento Etapa5 e implementação API

- Etapa4 e Etapa5 aceitas: `etapa4-aceite-integrado.md`, `etapa5-gold-aceite.md`.
  NÃO repetir aquisição/parsers/SQL18/gates encerrados.
-18migrations locais; SQL18 imutável SHA
  `0e22a5bd127d39b380b09bd1244c3116216bfa9584358626220ffeeb9c5de74a`.
  Revisão publicada `73c4e4d6-0228-4d99-a506-ff03c39b8871`; evento
  `f509c78d-dea1-4d11-bc9b-cd2ed2540237`. Quatro veículos/32valores confirmados.
- Ensaio20grupos PASS, full25/11T11:44:26.165Z PASS1458/8skip,81,56+build,243;
  reviews funcional/segurança fechados. Provas reais privadas
  `gold-principal-verification.json` e `gold-principal-roles-and-read.json`:
 66tabelas antigas e papéis/senhas/associações preservados; publisher restrito
  acrescentado. Firecrawl4/1000, nenhum gasto ou acesso remoto novo.
- Próxima Etapa6: API `/api/v2/catalogo`, revisão explícita/erros/paginação50max100,
  adaptadoresv1, sem coleta/escrita emGET. Reutilizar leitores Gold publicados;
  não abrir SELECT bruto ou usar owner/reviewer como credencial da API.
- Etapa6 em implementação: `etapa6-api-contrato.md`, backend v2/adaptadoresv1;
  acesso API separado opt-in `--api` e migration19
  `20261125121237_catalogo_api_identifiers.sql` NÃO aplicada.19 expõe somente
  aliases dos veículos publicados/visíveis, preservando namespace e colisões.
  Não provisionar API nem aplicar19 antes dos ensaios/revisões/full dessa etapa.
- Preço/linha atual sem evidência;4veículos não equivalem ao piloto50 daEtapa8.
  Frontend/Etapas6–9 continuam pendentes. Docker/Supabase local recuperados.
- Eficiência: ler este cabeçalho, contratos e delta desdecheckpoint; registros
  abaixo são históricos. Testes focais durantefixes e full só no fechamento.

## Histórico — implementação Etapa5

- Aceite técnico integrado da Etapa4 PASS em24/11:
  `etapa4-aceite-integrado.md`; R08–R12 conciliados com provas existentes.
  Ano-modelo2014 tem prova própria, distinta da edição2013. OCR não implementado;
  nenhuma página necessária sem texto identificada no recorte aceito.
- Não implementar as18observações Toyota opcionais como pré-requisito. Não
  repetir coleta, parsers ou gates fechados para aumentar contagem de campos.
- Próximo bloco obrigatório: Etapa5 inteira — consolidação por políticas,
  revisões Gold imutáveis, publicação atômica, rollback e expiração temporal.
  Reutilizar tabelas/funções Gold já presentes na foundation; contrato antes
  da implementação, sem refazer arquitetura Bronze/Silver ou trocar autenticação.
- Contrato5 pronto: `etapa5-gold-contrato.md`. Implementação em curso:
  migration18 `20261124181254_catalogo_gold_publication.sql` (NÃO aplicada),
  host/CLI/provisão publisher separada e `scripts/verify-catalogo-gold.mjs`.
  Escritas Gold usam SERIALIZABLE/retry40001/40P01 e locks para os escritores
  Silver existentes; CAS usa evento de publicação, incluindo ABA.
- Retomada25/11: migration18 e verificador completos em disco, NÃO aprovados nem
  aplicados. Primeira tentativa de ensaio falhou ANTES do SQL por ECONNREFUSED;
  não há gate SQL18 executado a reaproveitar. Docker/Supabase recuperados via
  stop seguro dos containers parados e start, volumes preservados.
- Host corrigido: publisher usa staging privado sincronizado e publicação por
  hard link sem sobrescrever; recuperação testada. Focais25/11:42testes/3arquivos
  PASS. Limite da chave Gold200. Recheck estático do host PASS.
- Pendente SQL18: revalidar provas/localizadores exatos de fabricante/INMETRO,
  hash canônico da proposta, participantes de resolução e qualificadores
  comerciais persistidos; correção delimitada em andamento. Depois: recheck
  desse delta, verificador descartável18, revisão funcional/full e operação real.
  Não provisionar publisher nem publicar no principal antes desses gates.
- Correções SQL de provas/hash/participantes/qualificadores persistidas25/11.
  Primeiro ensaio SQL efetivo PASS16grupos: prova privada
  `gold/verification-2026-11-25T11-34-04-861Z-f4b5058f.json`. Banco vazio18,
  upgrade17,4/32,roles,CAS/ABA,rollback,revogação e corrida Silver real; principal
  preservado. Consulta rolconfig do verificador corrigida para pg_roles+pg_authid.
- Review funcional `etapa5-gold-review.md` ainda bloqueia aceite: ordenar
  correções/resoluções por dependência causal, não created_at/UUID; ampliar
  fixtures integradas de conflito/correção, matriz independente das32provas e
  corrida com revogação/rollback entre conteúdos diferentes. Correção ciclo2
  em andamento, SQL e verificador com responsáveis distintos. Não repetir full
  antes de integrar esses casos. Migration18 NÃO aplicada no principal.
- Supabase recuperado com volumes preservados em24/11; DB/API/Storage loopback
 15422/15421 conferidos. CLI encontrou containers antigos parados; a limpeza
  segura do wrapper preservou volumes e a inicialização seguinte passou.
- Principal ainda17migrations/37artefatos/5229candidatos/4veículos/32observações;
  zeroGold e Firecrawl4/1000. Etapas5–9/piloto50 não concluídos.

## Aprovações versionadas concluídas

- Consulta documental encerrada; não repetir aquisição, parsers ou seus gates.
- Migration17 `20261124011051_catalogo_documentary_approval_history.sql`
  aplicada SOMENTE local após gates; SHA
  `567560cf547b446ef4b2e68fc043b06be051c547c1f2d2ab9c0b46abf3471ea8`.
  Histórico imutável de aprovações, sucessão CAS, vínculo histórico dos lotes,
  seleção de mapas conhecidos, replay e busca vigente concluídos.
- SQL clean17/upgrade16: nove gates PASS, prova privada
  `vw-silver/verification-1795483231850.json`. Segurança e funcional PASS;
  184 testes focais autor/68 independentes. Full24/11T01:25:24.350Z PASS:
  1442/8skip coletor,81 backend,56 frontend+build,243 Harness.
- Aplicação real conferida em `approval17-principal-verification.json`:17migrations,
  três raízes exatas/três vínculos/três ativas;44 tabelas anteriores preservadas
  integralmente por hashes, inclusive usuários/Storage, papéis inalterados.
  37artefatos/5229candidatos/4veículos/32observações/zeroGold; Firecrawl4/1000.
  Nenhuma correção real inventada para o ensaio; versões distintas só em fixtures.
- Próximo: conferir pendências exatas da Etapa4 contra o plano e definir o próximo
  incremento de normalização/promoção com o acervo existente, sem nova plataforma
  ou repetir gates fechados. SQL17 instalado agora é imutável.
- Retomada conferiu que não havia agentes ativos. Trabalho foi iniciado com
  novas tarefas explícitas; não aguardar mensagens enviadas a agentes concluídos.

## Consulta documental fechada, 23/11 local

- `documentary-search <texto> [sourceKey|-] [afterId]` concluído: literal,
  paginado UUID/max50, sem inferir identidade; inspeção/autoridade existentes
  revalidadas antes de expor rótulos. Todos fabricantes checam os runs reais
  acquire/extract/normalize; cancelamento/ausência/operação inválida bloqueiam.
- Regressões legado32 PASS; focais113 PASS; revisão independente funcional e
  segurança PASS. Full24/11T01:02:18.819Z (23/11 local) PASS:
  1430/8skipcoletor,81backend,56frontend+build,243Harness; coletor zero CVEs.
  Fonte: checkpoint privado `full-1795482138819.json`, log de validações e
  `etapa4-consulta-documental.md`; `last-validation.json` pode conter quick posterior.
- Prova real `.catalogo-local/documentary-search-verification-legacy.json` PASS:
  Fox1, Pulse2, Chevrolet/BYD válidos, busca/cursor repetíveis, valor bruto e
  normalizado/unidade/cabeçalho/localizador/revisão; todos hashes de tabelas iguais.
  Nenhuma coleta, migração, escrita, observação, veículo ou crédito adicional.
- Corrigidos testes parciais deixados pelo limite: locator ausente e caso UUID
  inválido. Removidas12 duplicatas adicionadas na retomada. Fiat:1.050 chamadas
  redundantes de adaptador por mutação de branco viraram48 casos de borda de
  páginas/coordenadas, mantendo175brancos e validação positiva integral, sem
  aumentar timeout ou suprimir testes. Independentemente revisado.
- Próxima lacuna R11: aprovações versionadas para reinterpretação da MESMA
  extração, preservando histórico e vínculo dos lotes; contrato antes de código.
  Não ampliar coleta agora. Etapa4 ainda parcial; Gold/etapas5–9 não concluídos.
  Banco permanece16migrations/37artefatos/5229candidatos/4veículos/32observações,
  20reviews/1277campos,zero Gold,Firecrawl4/1000. Não repetir gates encerrados.

## Retomada vigente — VW documental e rota nativa fechados, 23/11

- SQL16 `20261123170109_catalogo_native_documentary.sql` aplicada SOMENTE local,
  SHA `71db984c8f44cdc6f95432c82af14b299c183dc20084c2867d939178f4bc8779`.
  Dezesseis migrations instaladas imutáveis. Registro documental atende originais
  nativos e ponte Firecrawl pela origem real em Bronze, sem alterar aprovações15.
- Ensaio16 clean/upgrade15 PASS8gates: papéis reais, PDF privado, replay Fiat,
  concorrência, revogação/cancelamento, hashes/ordinais, head e preservação.
  Evidências `.catalogo-local/vw-silver/verification-*.json` (última PASS).
  Funcional e segurança independentes PASS, dois bloqueios host corrigidos.
  Focais84+Toyota78 PASS; full23/11T18:20:26.451Z PASS:
  1374/8skipcoletor,81backend,56frontend+build,243Harness; coletor sem CVEs.
- Operação real PASS `.catalogo-local/vw-silver-principal/verification.json`:
  um manifesto/lote/candidato/review,64 decisões defer; cadastro, staging e revisão
  repetidos sem duplicação. Checker sem escrita, todos os dados anteriores intactos.
  Candidato `52b42d25-f4cd-4806-8da7-c0fb7cc44103`. Nenhuma coleta/creditos novos.
- Principal:16migrations,37artefatos/objetos,5229candidatos,13lotes,
  20reviews/1277review_fields,3manifestos,4veículos/32observações,zero gold.
  Teto Firecrawl4/1000 usado,996 disponíveis no orçamento. Não repetir VW,
  Fiat, Toyota, BYD, parsers ou gates encerrados.
- Lacunas Etapa4 conferidas em `etapa4-lacunas.md`;50versões pertencem ao piloto8,
  não são critério para repetir coleta agora. Em curso: busca privada readonly
  `documentary-search <texto> [sourceKey|-] [afterId]`, hostSolHigh `fiat_pure_adapter`.
  Focais56 PASS; prova real `.catalogo-local/documentary-search-verification.json`
  PASS(Fox1/Pulse2/cursor/literal/valor+unidade+cabeçalho/localizador/zero writes).
  ReviewMedium `documentary_security_review` achou falta de guarda de cancelamento
  em legado Chevrolet/BYD; autor corrige checando acquire/extract/normalize antes
  de expor resposta. Aguardar focais corrigidos+recheck desse delta e fechamento
  Harness antes de declarar busca concluída. Nenhum DDL/coleta novo nesse bloco.
  Não declarar etapa4 ou piloto50 completos apenas pelos candidatos.
  Reduzir releitura/coordenação; números do Harness e método em `eficiencia-execucao.md`.

## Retomada vigente — VW nativo adquirido e extraído, 23/11

- Fonte `volkswagen` autorizada com a declaração de fichas já vigente;
  ID6097a7b0-377f-4ced-b737-88e50e0a386c. Inventário ganhou somente o CDN
  exato `vw-digital-cdn-br.itd.vw.com.br` e a URL Fox indicada em `etapa4-vw-fontes.md`.
  Preparação:105 testes PASS e revisão pré-operacional Sol High PASS.
- Operação nativa PASS/complete:true em
  `.catalogo-local/vw-technical-sheets/verification.json`:
  original `be70b03e-1a85-4837-a643-8a6b64c311e7`, SHA
  `50fd37d2c19bc3f36cd5cde0a8c29c07fb0982b7db90f90c95fcc662f313aec4`;
  extração `cedc8bb4-e588-4ea6-93f5-de3dde6cd930`,1página/168itens.
  Uma aquisição e uma extração, sem repetição, parser existente sem rebuild.
  Dados/roles/estado pago anteriores preservados; zero Firecrawl.
- Principal agora15migrations/37artefatos/objetos,5228candidatos,
  4veículos/32observações/zero gold; créditos4/1000 inalterados.
- Contrato VW e revisão independente de dados FECHADOS:64campos/34decimais,
  168pins,354grupos/437ocorrências de índices. Mapa canônico
  `32e8f1e893bd32ca7d5b9253f44bc7fbbc1036e7ec2173914bc5ac182f304ec4`;
  `etapa4-vw-silver-contrato.md` e `etapa4-vw-silver-qualidade.md` PASS.
  Não repetir pesquisa/download/parser/mapa/revisão de dados. Fevereiro2013
  é data documental, não ano-modelo. Identidades/domínios continuam nulos.
- Registro15 atende ponte Firecrawl PDF, não PDF nativo. Antes de integrar VW,
  definir extensão nativa preservando políticas fechadas, usando a política comum
  `manufacturer-documentary-v1`; não disfarçar o original como derivado.
  Desenho nativo APROVADO em `etapa4-documental-nativo-contrato.md`.
  SQL16 `20261123170109_catalogo_native_documentary.sql` criado pela CLI,
  vazio na retomada, NÃO aplicado. `documentary_sql_resume` (Astra Medium)
  retoma SQL/verificador; `fiat_pure_adapter` (Sol High) retoma adaptador VW/host.
  Aguardar testes host antes do ensaio descartável; depois revisão independente
  e full, só então aplicar16local e persistir candidato. Não repetir gates15.
- Medição do Harness: novembro32execuções/29,02min;23/11 três/2min37s.
  Não há telemetria de tokens por agente nos logs. Ver `eficiencia-execucao.md`.
  Usar seleção explícita de arquivos nos focais e um full no fechamento HIGH,
  sem alterar Harness. Briefs/diffs pequenos; não despejar mapas ou histórico.

## Retomada vigente — Fiat documental fechado, 23/11

- SQL15 `20261123122845_catalogo_documentary_manifest.sql` aplicada SOMENTE
  no principal local, SHA `6794a0c9431d49e4beae5ea3d0c5948bd0331221639b730c573bd5b578e7d74d`.
  Quinze migrations instaladas agora imutáveis. Registro privado de manifestos
  exclusivo reviewer, ingestão limitada à saída aprovada e somente defer/reject.
- Ensaio descartável10gates PASS, clean+upgrade14 com papéis reais e principal
  somente leitura. Prova `.catalogo-local/fiat-silver/verification-1795450713711.json`.
  Reviews independentes funcional/segurança e qualidade PASS. Harness full
  23/11T16:20:51.741Z PASS:1314/8skipcoletor,81backend,56frontend+build,243Harness;
  zero vulnerabilidades no coletor; avisos legados dos outros apps inalterados.
- Operação principal real PASS `.catalogo-local/fiat-silver-principal/verification.json`:
  2 manifestos,2 lotes,4 candidatos documentais e4 reviews/268 decisões defer.
  Cadastro, staging e revisões repetidos sem duplicação; checker sem escrita.
  Dados/roles anteriores preservados. Nenhuma coleta, parser ou crédito adicional.
- Principal:15migrations,35artefatos/objetos,5228candidatos,12lotes,
  19reviews/1213review_fields,4veículos/32observações,zero gold; créditos4/1000.
- Não repetir Fiat/Toyota/BYD, aquisições, parsers ou gates fechados.
  Próximo: fonte VW Fox já localizada em `etapa4-vw-fontes.md`; preparar aquisição
  com revisão técnica do CDN oficial e inventário. Não repetir pesquisa da fonte
  nem de licenças; autorização das fichas já relatada pelo usuário.
  Etapa4 permanece aberta; piloto50 e etapas5–9 ainda pendentes.
- Limite explícito do registro: correção do mapa na mesma extração requer
  evolução versionada do esquema; não simular nova extração para contornar.
  Preferência atual: Sol para rotinas, Astra Medium para análise necessária;
  High apenas diante de dúvida concreta que Medium não resolva. Evitar despejar
  mapas/relatórios grandes; inspecionar por scripts e resumos.

## Retomada vigente — Fiat Firecrawl reconciliado, 23/11

- Toyota permanece fechado; não repetir seus gates. Duas chamadas Fiat C2 concluídas,
  uma por ficha, ambas com revisão individual e cobrança declarada de 1 crédito.
  Provas: `.catalogo-local/fiat-firecrawl/{pulse,fastback}/verification.json` PASS;
  fechamento idempotente e tentativa posterior processou zero chamadas.
- Pulse resposta `bf377b01-3cf0-4f1e-a55b-0496d85d0c1d`, SHA
  `bfc0a00b5f2ba6dbf7fcf25dae915b0f65d84a2f923d00c7ff4de9c8833f1af6`.
  Fastback resposta `105a1a98-a5ae-4fd9-ac0a-10d124bb6189`, SHA
  `e2bea5adba3e0d0be613cde17ca1e0ba0a2104bfcd2d6f18c57114ea69476d67`.
- Consumo total do piloto 4/1000; 996 disponíveis no teto. Saldo real consultado
  antes do Fastback: 1025. Não confundir saldo da conta com orçamento autorizado.
- Ponte offline em andamento: Pulse run `9735f5ea-3b92-47a7-afe3-9c05ba701dd7`.
  Primeira tentativa local PARSER_PROCESS_FAILED preservada; recuperação explícita
  com acesso Docker passou, extração `df49457c-e55a-422a-bbff-98e167a102e8`.
  `extract-recovery.json` preserva a segunda tentativa, sem nova coleta paga.
  Verificação/reuso final Pulse e Fastback PASS; provas privadas em
  `.catalogo-local/fiat-pdf-operation/{pulse,fastback}/verification.json`.
  Pulse: derivado `d7333316-4012-43cb-a4be-33b197c60a61`, extração
  `df49457c-e55a-422a-bbff-98e167a102e8`, duas páginas/213 itens.
  Fastback: derivado `8c884e27-7148-4a44-a28e-e8645991f89a`, extração
  `60ea9920-7033-482a-bf13-4e7182ecf7cf`. Mesmos IDs em repetição,
  histórico/silver/gold/cobranças preservados, zero chamadas ao fornecedor.
- Principal após ambas as pontes:14 migrations,35 artefatos/objetosStorage,
  5224 candidatos,4 veículos/32 observações,zero gold; créditos4/1000.
  Contrato/mapas Fiat concluídos: `etapa4-fiat-silver-contrato.md`,
  4 candidatos documentais×67campos=268 (154 capturas decimais), sem identidade
  ou domínios de observação. Mapas Pulse/Fastback SHA canônico
  `e4b8fdbcbe8b5ffe6db364580f6ab2fcb3b5ec8a4d2c86a4fa5b97fe52ec1aa9` /
  `9d0dbd944d6afaa52ac70f92cc8e6d0f7f5d1c4fdf0486be3819cb938eebfc43`.
  Revisão independente de dados PASS (`etapa4-fiat-silver-qualidade.md`),
  conferiu443posições/268campos. Antes de código, avaliação Astra High
  `documentary_reuse_assessment` recomendou registro documental privado;
  desenho/interface aceitos em `etapa4-documental-reuso-avaliacao.md`.
  SQL15 `20261123122845_catalogo_documentary_manifest.sql` parcial, retomada por
  `documentary_sql_resume` em Astra Medium após quota, NÃO aplicada;
  14 instaladas continuam imutáveis. Aprovação exclusiva
  reviewer, persistência só do manifesto reproduzido e defer/reject, sem promoção.
  Adaptador puro `fiat_pure_adapter` concluído:53 testes PASS (coordenador repetiu),
  fixture durável e lint/sintaxe PASS. Integração host/CLI em Sol High conectada,
  lint11arquivos PASS, testes específicos em elaboração. Não repetir adaptador
  nem dados já fechados. Próximos: testes host, ensaio SQL
  descartável, reviews independentes/full e só então operação principal.
  Não executar migration15 nem repetir aquisição/parsers/gates fechados.
- Helpers revisados independentemente em `etapa4-fiat-firecrawl-review.md`;
  núcleo pago 28 testes PASS. Nenhuma migration/candidato/veículo/gold alterado.
  Etapa 4 continua aberta; faltam interpretação Fiat, VW e cobertura do piloto.

## Retomada vigente — Toyota silver concluído,22/11

- SQL14 `20261120185411_catalogo_toyota_silver.sql` aplicada SÓ local,
  SHA2549dac5f6a764e60ff909140bb1b12cd7ddfba750002e5a2a4424f9792a2c58.
  Quatorze migrations instaladas imutáveis. Integração12gatesPASS16:40:12.505Z
  `toyota-silver/verification-cycle1-1795365555731.json`; fullPASS16:42:37.955Z
  (1225/8skipcoletor,81backend,56frontend+build,243Harness). Reviews independentes
  funcional/segurança/qualidade PASS. Dois findings corrigidos e rechecados;
  fixtures corrigidas sem afrouxar CHECK/ACL nem remover negativos/null.
- Operação real PASS `.catalogo-local/toyota-silver-principal/verification.json`
  (envelope {format,sha256,data}): lote a68c373f-a51a-45ef-87d4-ccaf8599e416,
  4candidatos/4reviews/516decisões(32approve,484defer),1família/4veículos/32observações.
  MY26→2026 e BR aceitos por prova conjunta; geração/fabricação/propulsão não inventadas.
  Check sem escrita,applyreplay e novo stagingreused sem duplicação; hashes antigos
  preservados. Zero novos artefatos/objetos/créditos/coleta/parser; gold segue vazio.
- Principal:14migrations,29artefatos/objetos,5224candidatos,10lotes,
  15reviews,945review_fields,4veículos/32observações,0gold/usuários;paid2/1000,restantes998.
- Fiat nativo fechado complete:false/0artefatos(DOWNLOAD_STATUS2URLs,1tentativa cada).
  Próximo: recuperar Pulse pelo perfil FirecrawlC2 já aprovado, reserva antes do POST,
  respostaB privada,replay/revisão individual,sem repetir cobrança incerta.
  Depois Fastback, sequencialmente. Não repetir pesquisa de licença/fontes.
  Usar fontes/config/helperexistentes e mesma conta/teto1000,sem compra/recarga.
- Etapa4 ainda aberta (Fiat,VW,identidade/cobertura adicionais);etapas5–9 pendentes.
  Não repetir gates/normalização/parsersToyota ou BYD já fechados.

## Retomada vigente — BYD silver concluído,20/11

- Migration13 instalada somente local,SHA
  `8e420025a46fb519f431e12e9f8a4272b6811f8471b0baae7592ccd4195dd544`.
  Treze migrations imutáveis. Full19/11T18:36:59.419Z PASS1144/8skip,
  81backend,56frontend+build,243Harness; integração11gates/reviews PASS.
- Operação real PASS `.catalogo-local/byd-silver-principal/verification.json`:
  lotes `a7bdbf1f-021e-4585-8086-9f4b9cce5fee` e
  `ba749c44-a450-4c1b-b8bb-7b6c0215bd4d`;3candidatos deferred90/110/110campos,
  3reviews/310decisões. Check sem escrita e reuso de reviews/staging sem duplicação.
- Principal:13migrations,29artefatos/objetosStorage,5220candidatos,
  9lotes,11reviews,429review_fields,zero veículos/observações/gold/usuários.
  Históricos e estado pago preservados:2créditos usados/998restantes.
- Recuperação20/11: Docker desligado e auth órfão em restart. Container identificado
  pelo label do projeto,sem mounts,parado/removido sem volumes; wrapper restaurou
  serviços. Quatro provas locais com bytes nulos preservadas `.corrupt-20261120`;
  resultados reconstruídos por idempotência. Baseline/propostas intactos.
  Novas provas sincronizam arquivo. Nenhum reset,duplicação ou nova coleta/parser.
- Toyota: contrato/mapa fechados `etapa4-toyota-silver-contrato.md`,SHA canônico
  b3f70ee815f5e5da9d0715a12e6878e0ddf782e2719e91ecf8840f0ebf0b2437.
  HostSolHigh concluído300testes/9arquivos+ESLintPASS;4candidatos×129campos,
  32medidas aprováveis após identidade conjunta. Nenhuma revisão real Toyota ainda.
  SQL14 `20261120185411_catalogo_toyota_silver.sql` e verificador escritos por
  AstraHigh, ainda NÃO aplicados. Primeiro ensaio22/11 passou8grupos, inclusive
  4veículos/32observações só descartáveis; parou na fixture que violou CHECK1.
  Prova preservada `toyota-silver/verification-cycle1-before-fix.json`.
  Evidências Toyota serão materializadas pelo SQL após locks B; sem pré-INSERT
  pelo repository apenas nessa política, preservando os legados.
  Qualidade independente516campos/747itens/32medidas PASS. Segurança BLOCK:
  candidate-show deve validar run de normalize/payload e SQL deve recusar UUIDs/
  motivos fora do contrato host. SolHigh `/root/toyota_host` corrige esses2pontos
  e a fixture negativa, sem afrouxar CHECKs. Integração/recheck/full pendentes.
  Operador principal em preparação `/root/toyota_principal_prepare`, sem execução.
- Survey `etapa4-toyota-identidade-layout.md`: p9/i16 declara CorollaCrossMY26,
  quatro versões,evidência comercial BR. Não inferir XRV nem consumoPBEV2023/MY26.
  Usar `firecrawl-pdf-operation/result-envelope.json` e `derived.pdf`(replayStorage).
- Fiat: duas fontesPDFMY26 verificadas `etapa4-fiat-fontes.md`,Pulse/Fastback.
  Aquisição real20/11 falhou DOWNLOAD_STATUS nas2URLs, uma tentativa cada,
  zero artefatos/créditos. Fechamento22/11 `fiat-technical-sheets/verification.json`
  passed:true(preservação),complete:false(documentos). Não repetir tentativa nativa;
  hospedado Firecrawl já autorizado é alternativa após gate Toyota, com reserva/
  resposta preservada/revisão individual. Não pesquisar licenças/URLs de novo.
  Etapa4 aberta,5–9 pendentes. Não repetir blocos fechados.

## Trabalho em curso após novo limite

- Toyota/pontePDF e aquisição/extraçãoBYD estão fechados abaixo; não repetir.
- BYD→silver implementado no host e SQL13 pendente de aplicação:
  `20261119181715_catalogo_byd_silver.sql`,SHA
  `8e420025a46fb519f431e12e9f8a4272b6811f8471b0baae7592ccd4195dd544`.
  Focados185/7PASS; integração descartável11gatesPASS18:35:56.661Z,
  `.catalogo-local/byd-silver/verification.json`,principal preservado.
  Qualidade310camposPASS e segurança/recheckPASS; full em andamento.
- Originais para testes offline também exportados do Storage por hash:
  `.catalogo-local/byd-technical-sheets-network-recheck/{dolphin,king}-original.pdf`.
  Foi replay local, sem novo download/parser. Envelopes estão no mesmo diretório.
- A revisão BYD foi retomada e fechou310valores/48capturasGLGS/495itens;
  `etapa4-byd-silver-qualidade.md`. Dois achados do checker foram corrigidos
  (campos herdados e três runs cancelados), testados e rechecados.
  A análise de identidade/layoutToyota continua interrompida, sem relatório.
- Próximo após full/review funcional: baseline, aplicar13local e operar BYD
  com2lotes/3candidatos/3reviews/310decisõesdefer. Helper privado em preparação
  `/root/byd_acquisition_operator`; nenhuma escrita principal realizada ainda.
  Nenhuma aprovação integral da etapa4. Não repetir coleta/parsers/gatesfechados.

## Retomada vigente — ponte PDF Toyota aplicada,19/11

- Ponte offline concluída: integração31gatesPASS13:38:32.720Z, fullPASS
  13:39:27.451Z(coletor1098/8skip,backend81,frontend56+build,Harness243),
  rechecks funcional/segurança PASS. Dois achados de segurança encerrados.
- Migration12 `20261119132343_catalogo_firecrawl_pdf.sql` aplicada só local,
  SHA152829e13901b07605331fe55b55f43f25b77f2d1f8ede3774060884d2334275.
  Doze migrations agora imutáveis; nenhuma nova chamada Firecrawl.
- Operação real PASS `.catalogo-local/firecrawl-pdf-operation/verification.json`:
  derivado `b97ec0f6-347a-49dc-b5d3-c7892162d759`,extração
  `a127a02e-fe3f-47db-aacb-bf50a8e6726c`,12páginas/4121itens,
  PDF1666612bytes,SHA4c41fbfaf9e85cd055ec551ecb2a9d137211d32faf9e4de8b5787592eba2a4b9.
  Outro run retornou reused com mesmosIDs e sem novo objeto/parser.
- Principal agora12migrations,29artefatos/objetosStorage,5217candidatos,
  zero veículos/observações/gold/usuários. Históricos,paid e decisões preservados;
  2créditos usados/998restantes. Procedência dos filhos Toyota incompleta;
  igualdade com bytes diretos do fabricante não demonstrada.
- Contrato BYD→silver fechado `etapa4-byd-silver-contrato.md`,mapas Dolphin90
  e King110+110campos. Próximo incremento: staging documental e revisões
  defer/reject dos310campos; identidade/ano-modelo continuam pendentes.
  Não repetir aquisições, extrações ou testes da ponte já aprovados.

## Retomada vigente — BYD bronze e extração concluídos,19/11

- Operação `.catalogo-local/byd-technical-sheets-network-recheck/verification.json`
  PASS/complete:true: Dolphin e King adquiridos nativamente e extraídos no
  container PDF aprovado,6páginas cada. Quatro artefatos/objetos novos;
  principal agora27artefatos/objetos,11migrations,5217candidatos,zero veículos/gold.
- Originais Dolphin `88b983b4-c2ff-4636-be1e-ecf32e95fc6d`,SHA
  `9c8d7749590ae685362e9ad1a4b0600e12639d771e9f5b229ceaf6b4209503de`;
  King `a1aadcde-0ee6-4c5d-9634-2afaf4cb191a`,SHA
  `190bdc4b8cd6a211b41f7fd3eecaebbbca08c420ce6f893a798aad8348b2bb33`.
- Primeira execução nativa falhou DOWNLOAD_NETWORK em duas tasks. Histórico
  preservado. Após diagnóstico HEAD200 e revisão independente do delta,
  rechecagem manual explícita em outro run com permissão de rede passou,
  uma tentativa por ficha. Nenhum crédito Firecrawl; ledger2/1000,restantes998.
- Full pré-op PASS1005/8skip,81,56+build,243. Revisão funcional/segurança do
  helper e delta PASS. Não repetir downloads nem parser; usar envelopes privados.
- Em curso: AstraHigh fecha contrato de extração/normalização BYD→silver.
  SolHigh implementa ponte FirecrawlPDF segundo contrato fechado. Migration12
  `20261119132343_catalogo_firecrawl_pdf.sql` é pendente,não aplicada.
  Review funcional estático inicial PASS; segurança encontrou dois pontos em
  correção (recuperação antes do upload e vínculo C2real). Integração/full/recheck
  da ponte ainda pendentes. Não aprovar/aplicar12 até esses gates passarem.
- Etapa4 aberta,etapas5–9 ainda pendentes. A autorização de fichas está resolvida.

## Retomada vigente — canário Toyota reconciliado, 19/11

- Não repetir o POST Toyota: executado uma única vez em18/11, resposta
  `db012e77-0b76-4eda-b473-e0233750b0b1`, SHA
  `84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e`.
  Replay privado e reconciliação individual concluídos19/11, verificação PASS
  `.catalogo-local/toyota-firecrawl-canary/verification.json`.
- Cobrança Toyota1, total piloto2, teto1000, restantes998. Finalização repetida
  idempotente; nova execução da fila processou0. Saldo não foi prova de cobrança.
- Principal:11migrations imutáveis,23artefatos/objetosStorage,5217candidatos,
  zero veículos/observações/gold/usuários. Chevrolet e INMETRO preservados.
- A resposta contém MIME application/pdf e rawHtml com base64; ainda não foi
  decodificada nem extraída. Ponte PDF offline terá contrato próprio e gates,
  preservando o perfil C2 e a procedência incompleta do fornecedor.
- Correção operacional: UUID da reserva continha segmento semelhante a chave
  Firecrawl e foi recusado pelo filtro SQL quando duplicado no texto livre.
  Transação revertida; helper passou a usar evidência textual mínima, mantendo
  IDs nos campos estruturados. Nenhum filtro, migration ou permissão alterado.
- Próximo: duas fichas BYD verificadas em `etapa4-byd-fontes.md`; preparar
  aquisição nativa e extração isolada. Etapa4 continua aberta; etapas5–9 pendentes.

## Retomada vigente — Chevrolet silver aplicado,18/11

- DockerDesktop/Supabase local restabelecidos com volumes preservados.
  Gate fabricante fechado: full17/11T19:07:48.122Z PASS1004/8skip,81,56,243;
  integração12gates PASS; reviews funcional/segurança e qualidade independentes
  PASS18/11. Não repetir implementação, aquisição, parser ou testes já aprovados.
- Migration11 `20261117184719_catalogo_manufacturer_pdf.sql` aplicada apenas
  local após baseline e gates. SHA2662cfc5fe96ae31d96b33c9b86d3f51b0497aec2316d0208564ac79fe51cc82.
- Operação real PASS `.catalogo-local/manufacturer-silver-principal/verification.json`:
  lote `26772e77-932d-4526-8a5c-c6eafa17a133`, candidatos
  `4a99231f-6d7d-4e9d-a990-36bf32f2ee0a` e
  `c3785102-a3f2-4751-aea2-ab131ebc0407`, ambos deferred com60/59campos.
  Duas revisões/119decisões defer, check sem escrita e replay/reuso com mesmosIDs.
- Principal agora11migrations,22artefatos/objetosStorage,5217candidatos,
  8reviews/119review_fields,0veículos/observações/gold/usuários. Hashes dos
  dados antigos/fontes/Storage e estado pago preservados:1comprometido/999restantes.
- Próxima ação: canário FirecrawlToyotaPDF único no perfilC intacto, sem
  garantir retorno PDF antecipadamente. Helper preparado
  `.catalogo-local/toyota-firecrawl-canary.mjs`; somente comando balance executado
  em18/11T12:53:16.141Z, saldo provedor1027. Nenhum POSTToyota efetuado ainda.
  Esse saldo não aumenta o teto1000. Não iniciar outro experimento em paralelo;
  reserva1antesPOST, replayB, inspeção e cobrança individual revisada.
  Rota/limites: `etapa4-firecrawl-pdf-rota.md`. Aquisição e bases INMETRO antigas
  permanecem válidas; autorização do usuário sobre fichas não deve ser reaberta.

## Estado corrente — primeira ficha fabricante preservada

- Contrato fabricante fechado após retomada: `etapa4-fabricante-silver-contrato.md`
  e `fixtures/chevrolet-trailblazer-2013-layout.json`, SHA canônico
  `ededb7313f999916ee77f8347c991f7bd7230e5cb4a64457df7c63206160c7e6`.
  Mapeados60/59campos,22/23numéricos promovíveis apenas com identidade completa.
- Implementação em curso por SolHigh: adapter/host/policy próprios e migration
  `20261117184719_catalogo_manufacturer_pdf.sql` criada pela CLI, ainda não
  aprovada/aplicada. Dez migrations do principal continuam imutáveis.
  Verificador descartável já passou vazio11, upgrade10/históricos, concorrência,
  reuso, negativos, lease/cancel/rollback; corrigindo união duplicada de locator
  para rótulo+valor fundidos em refrigeraçãoV6 antes das45promoções sintéticas.
  Revisão de segurança independente em andamento; full final ainda pendente.
- Toyota:4URLs técnicas tentadas uma vez cada, todas DOWNLOAD_STATUS;
  nenhuma captura/extração nova. Evidências `toyota-technical-sheets/verification.json`
  e `toyota-current-sheets/verification.json` sob `.catalogo-local/`, ambas
  `complete:false`. FonteToyota cadastrada pela declaração do usuário; nenhum
  crédito novo. Análise da rota FirecrawlPDF em andamento, sem nova chamada paga.
- Aquisição Chevrolet e extração reais PASS `2026-11-17T14:06:12.070Z`;
  evidência `.catalogo-local/manufacturer-first-sheet/verification.json`.
- Original `16916664-27a9-4229-83f5-f1c7e59caa46`,66522bytes,
  SHA `45128932473ebf1f4d8c232426fd0eae01727f3ce4c33ab9b144c3b2522d3a17`.
  Extração `e8c15022-b764-4644-b792-ee7f67f15d8e`,6páginas/532itens,
  em `.catalogo-local/manufacturer-first-sheet/extract-envelope.json`.
- Principal:10migrations imutáveis,22artefatos/objetosStorage,5215candidatos,
  zero veículos/observações/gold/usuários. Nenhum crédito Firecrawl novo;
  reserva existente1reconciliado e999restantes no teto1000 preservadas.
- Guard de escopo e inventário aprovados: full14:03:31.653Z PASS
  (970/8skip,81,56,243), reviews funcional/segurança pré-op PASS103focais.
  Adendos pós-op foram interrompidos por limite de uso do agente; retomar
  apenas conferência da evidência, sem refazer testes/aquisição.
- Próximo bloco em andamento: Astra High fecha contrato real e descritor
  Chevrolet→silver. Dois candidatos LTZ diesel/V6;2013 é edição, não prova
  de ano-modelo. Não promover identidade ausente. Implementação ainda pendente,
  sem migration11 nem candidatos Chevrolet persistidos. Não repetir coleta,
  parser ou pesquisa de autorização já resolvida pelo usuário.

## Autorização nova — fichas técnicas liberadas pelo usuário,17/11

- Usuário informou confirmação presencial e autorizou expressamente utilizar
  todas as fichas obtidas para criar a base. Registro fiel em
  `autorizacao-fichas-usuario-20261117.md`; usar como declaração do usuário,
  sem alegar licença pública/escrita ou verificação independente inexistente.
- Pendência anterior de pedir confirmação de uso está superada. Não reabrir
  essa pesquisa nem exigir nova confirmação por ficha. Continuar pipeline,
  isolamento local, controle de créditos e gates de dados/segurança.
- Em curso: adquirir somente ficha Trailblazer2013 pelo fluxo existente,
  extrair PDF aprovado e fechar contrato técnico real antes de adaptar silver.
  Fonte/termos são cadastrados pelo reviewer; ingest não ganha novas permissões.

## Retomada vigente — ponte HTML offline concluída, 17/11

- Ponte implementada, revisões funcional/segurança PASS e Harness full PASS
  `2026-11-17T13:12:19.774Z`: coletor946/8skip, backend81, frontend56,
  Harness243. Verificador real descartável18PASS13:10:31Z; B38/C44 PASS.
- Décima migration `20261117124303_catalogo_firecrawl_html.sql` aplicada
  somente no principal local após os gates; nove arquivos históricos intactos.
- Operação CLI real PASS `2026-11-17T13:23:46.757Z`; evidência
  `.catalogo-local/firecrawl-html-operation/verification.json`. Resposta anterior
  produziu derivado `924571cc-fc65-437f-85b4-28aa8ff47109` e extração
  `12828d33-f0ec-433b-8718-ba688eaa92f2`. HTML350.684bytes; resultado2.822.981bytes,
  10.197nós/482links. Segundo run retornou reused com os mesmos artefatos/IDs.
- Principal agora10 migrations e20 artefatos/objetosStorage; candidatos5.215,
  veículos/observações/gold/usuários0. Estado pago integralmente inalterado:
  uma reserva reconciliada charged1, teto1.000/restante999; zero chamadas novas.
- O índice extraído permanece incomplete e não é ficha de fabricante nem piloto50.
  Próximo: resolver insumo técnico real/condições das salas de imprensa e escopo
  de identidade/normalização descritos em `etapa4-lacunas-restantes.md`.
  Não repetir canário, implementação da ponte, gates já aprovados ou pesquisa
  genérica de licenças. Não editar as dez migrations agora instaladas.
- Passe delimitado Astra High em17/11 também fechou a pendência VWNews:
  termos próprios indexados indicam restrições de automação/finalidade comercial;
  texto integral atual ainda exige JS. Não habilitar ficha por mera superação
  técnica do JS. `etapa4-proxima-fonte-vwnews.md` registra fontes/limites e a
  necessidade de condição compatível para um documento identificado. Consumo0;
  não repetir essa pesquisa nem escalar esforço para substituir evidência ausente.
- Ação seguinte em17/11: consulta específica Chevrolet/GM demonstrou acesso
  pela ferramenta web à ficha Trailblazer2013 de6páginas (LTZ2.8CTDI e3.6V6).
  Disponibilidade não é mais a lacuna dessa ficha; bytes/hash não foram adquiridos
  pelo pipeline. Condições de retenção próprias continuam em avaliação documental,
  sem transportar proibição do Classic ou licença de imagens ao PDF técnico.
- Solicitação pronta, não enviada: `solicitacao-insumo-fabricante.md`. Pede uma
  ficha identificada, escopo/ano-modelo quando declarado e condição compatível
  de retenção/extração; aceita fornecimento para processamento local como
  alternativa ao hospedado. Não contatar terceiros automaticamente. Consumo0,
  fonte não habilitada e nenhuma alteração de banco/código nesta ação.

## Histórico da implementação da ponte — 17/11

- Retomada do contrato fechado `etapa4-firecrawl-html-contrato.md`; implementação
  em `extraction/firecrawlHtml.js`, `firecrawlHtmlRepository.js` e nova migration
  `20261117124303_catalogo_firecrawl_html.sql`, ainda não aprovada/aplicada.
- Principal conferido: Supabase local loopback15421/15422, nove migrations,
  18 artefatos e 5.215 candidatos. Canário permanece reconciliado em1 crédito;
  esta ponte não usa credencial Firecrawl nem faz nova aquisição.
- Regressões reais B38 PASS12:42:59Z e C44 PASS12:44:26Z em17/11, destinos
  descartáveis removidos e principal preservado. Verificadores agora aceitam
  principal posterior ao baseline sem mudar o upgrade histórico testado.
  Fixture C usa referência hexadecimal sem hífens para evitar UUID aleatório
  confundido com prefixo de segredo; proteção SQL permanece intacta.
- Pendentes: integração CLI/runtime, testes unitários e SQL/Storage da ponte,
  revisões independentes, Harness full e extração real offline após aprovação.
  Não repetir POST do canário nem reabrir pesquisa/autorizações já fechadas.

## Retomada vigente — Firecrawl operacional; um crédito reconciliado

- C implementado, full/reviews aprovados e B+C instaladas somente localmente.
  Principal agora9 migrations,18artefatos/objetosStorage; preservados5.215
  candidatos e0veículos/observações/gold/usuários. Não editar as9 migrations.
- Primeiro POST real PASS, canárioINMETRO HTTP200/rawHtml349.525chars;
  uma tentativa apenas. Reserva1, resposta bruta privada372.383bytes,
  SHA256c0b1d4084d8a7006b029f5cd664830d1638ec9a48f613bcec5ab37e72bc33d33.
  Replay reviewer real, revisão individual Astra High da cobrança e finalização
  reviewerCLI PASS; repetição de finish idempotente e paid-acquire processed0.
- Operação concluída `2026-11-16T18:19:46.365Z`, evidência
  `.catalogo-local/firecrawl-canary/verification.json`. Teto1.000, comprometido1,
  restante999; sem compras/recargas, alteração de chave ou troca de conta.
- Relatórios `etapa3-canario-operacao.md`, `etapa3-canario-cobranca-review.md`
  e `etapa3-coordenador-implementacao.md`. Field creditsUsed foi julgado como
  declaração individual ligada ao envelope/scrapeId/URL; não é regra automática
  universal nem diferença de saldo. Proveniência da resposta segue incomplete.
- Full C PASS18:08:50.099Z895/8skip,81,56,243; focais364 após2novos testes A,
  SQL/Storage C44+B38+originais27, reviews finais PASS e6findings fechados.
  Cap1.000 e hospedado estão resolvidos; NÃO pedir essa autorização novamente,
  repetir pesquisa de fornecedor ou reexecutar o canário reconciliado.
- Próximo: etapa4, documentos técnicos e ponte da resposta rawHtml ao parser.
  C não entregou essa ponte, semântica dos fabricantes, gold ou piloto50.
  Cada fonte alvo continua exigindo evidência de retenção aplicável; a revisão
  do fornecedor cobriu especificamente este canário privado INMETRO.

## Estado anterior — hospedado autorizado, teto 1.000; bloco C

- Usuário respondeu expressamente em 16/11 que Firecrawl hospedado está
  autorizado e corrigiu saldo/teto para1.000 créditos. A decisão de rede está
  resolvida: fornecedor controla navegação remota, URLs seguem validadas
  localmente; sem compras/recargas/retry incerto. Não pedir novamente essa
  confirmação. Adendo registrado em `plano-oficial.md`.
- Teto total1.000 substitui500, sem gasto anterior do piloto. GET anterior
  confirmou1028 na chave válida do projeto; limites efetivos dependem também
  do saldo revalidado. Não trocar conta/credencial automaticamente.
- Próximo bloco C: reserva commitada antes de único envio, persistência B,
  recuperação sem POST, prova revisada de custo e encerramento explícito sem
  ressuscitar lease. Contrato Astra High salvo em
  `etapa3-coordenador-contrato.md` antes da interrupção; não refazer sua análise.
  Sol High retomou implementação/testes em16/11; migration CLI
  `20261116174920` em construção, ainda não aprovada/aplicada ao principal.
  Orçamento antigo tem500 no SQL: elevar por nova migration, sem editar as
  oito migrations já aprovadas. Principal mantém7 até novo gate aplicado.
- Gate B permanece aprovado abaixo; não repetir suas revisões/pesquisa de
  navegação ou saldo sem novo motivo. Fonte alvo e fornecedor ainda exigem
  registros de autorização aplicáveis; aprovação de hospedado não cria licença.

- Revisão do próprio fornecedor concluída em
  `etapa3-firecrawl-condicoes-provedor.md`: CLI oficial documenta salvar outputs
  em arquivo. O bloqueio anterior baseado apenas em ausência de licença
  específica do envelope foi corrigido; canário privado de uma página INMETRO
  já autorizada é compatível com uso documentado, sem compra/Enterprise/ZDR.
  TTL normal desconhecido permanece explícito. Não repetir essa pesquisa ou
  pedir nova autorização do usuário para o mesmo escopo.

## Estado anterior — bloco B aprovado; decisão então pendente

- Bloco B implementado e aprovado em 16/11. Nova migration
  `20261116131915_catalogo_firecrawl_responses.sql`, SHA256
  `260a51790b7a603d39bb9628132b367c82d5aaf23fc109d9ddfdabead964eb07`,
  aplicada somente em destinos descartáveis. Principal continua com sete
  migrations e sua evidência preservada; não apresentar migration8 como instalada.
- Focais318 PASS; SQL/Storage38 checks PASS em
  `2026-11-16T13:32:25.728Z`, arquivo
  `.catalogo-local/firecrawl-responses/verification.json`; regressões reais
  originais27 PASS. Cleanup DBs/papéis/objetos sintéticos confirmado.
- Full PASS `2026-11-16T13:34:03.896Z`: coletor867/8skip, backend81,
  frontend56, Harness243, scanner214/sintaxe122/lint/build PASS; coletor audit0.
  Avisos backend7/frontend8 são preexistentes. Reviews funcional/segurança PASS,
  finding de status A/B fechado; ajuste de fixture DELETE em lugar de TRUNCATE
  testado/revisado. Relatórios `etapa3-respostas-{implementacao,review,security}.md`.
- Nenhum POST/consumo pago. Persistência/replay não possuem transporte nem
  encerram ou reconciliam reservas. Bloco C ainda não implementado; contrato
  futuro deve resolver recibo revisado vs captura incomplete imutável.
- Saldo API1028 confirmado sem consumo; teto autorizado500, sem compras/recargas.
  Chave válida do projeto difere da credencial inválida salva na CLI. Nenhuma
  alteração persistente de chave ou tentativa de troca de conta pelo agente.
- Antes de ativar hospedado, foi enviada pergunta explícita ao usuário sobre
  ajustar exigência de pinning de cada conexão ao site: Firecrawl controla a
  navegação remota, sem equivalência integral demonstrada. A autorização de gasto
  continua válida. Aguardar essa decisão para trabalho dependente de ativação;
  não interpretar demora como aceite ou contornar gate pela CLI.
- `/v2/parse` com upload multipart é capacidade documentada nova; Threat
  Protection tem limites e requisito Enterprise, não foi contratada/ativada.
  Referências em `etapa3-firecrawl-retomada.md`. Nenhuma dispensa de condição
  de retenção dos fabricantes ou aprovação integral das etapas3/4.

Este fechamento prevalece sobre a implementação em andamento descrita abaixo.

## Trabalho anterior — Firecrawl autorizado; integração paga em preparação

- Usuário autorizou usar 500 créditos sem compras/recargas em 16/11. Consulta
  GET sem consumo confirmou chave do projeto válida, saldo1028, às13:15:01.985Z;
  teto autorizado continua500. CLI usa outra credencial salva inválida: não rodar
  coleta genérica nela nem trocar credenciais persistentemente. Nenhuma chave
  exposta; detalhes em `firecrawl-autorizacao-20261116.md`.
- Implementação retomada no bloco B fechado `etapa3-respostas.md`: captura de
  bytes já recebidos, resposta bronze e replay offline com autorização conjunta,
  sem transporte, coordenador C ou chamada paga. Sol High implementa contrato
  definido; Astra High confere os gates restantes de navegação/cobrança.
- Sete migrations instaladas continuam imutáveis. Nova migration somente após
  testes em destino local descartável e reviews; não aplicar ao principal antes
  de gate completo. Estado do incremento em `etapa3-respostas-implementacao.md`
  quando escrito. Não declarar Firecrawl ativo por conta da autorização de saldo.

## Retomada anterior — 16/11/2026: dependência externa da etapa 4

- Depósito XLSX e normalização PDF continuam aprovados. Não repetir seus gates,
  alterar as sete migrations instaladas ou interpretar ocorrências como veículos.
- Revisão delimitada das lacunas: `etapa4-lacunas-restantes.md`. Os documentos
  INMETRO autorizados já têm os campos numéricos observados cobertos; o índice HTML
  não é ficha técnica. Conectores fabricantes ainda precisam de documento real
  com condições aplicáveis de retenção/extração e bytes/localizadores verificáveis.
- A falha de leitura PDA/SISCAT foi superada: download HTTPS limitado, SHA256
  `6f6cbe45bcf980850c544f07922564aff28377cf0f82cdc6488b397cd98d82e4`,
  1.368.948 bytes; extração isolada em 16/11 às 12:59:50.058Z, 63 páginas.
  Evidências ignoradas em `.catalogo-local/pda-research-2026-11-16T12-56-32-179Z/`.
  Páginas 40/52 inventariam homologação, sem recurso/dicionário SISCAT direto
  ou associação demonstrada de versão+ano-modelo. A via PDA encerrou-se sem
  habilitar fonte; detalhes no adendo de `etapa4-siscat-verificacao.md`.
- Próximo incremento: uma ficha técnica real utilizável de uma das cinco marcas
  → mapa semântico evidenciado → adaptador offline → staging/revisão privada.
  Aceite e arquivos candidatos em `etapa4-lacunas-restantes.md`. Não substituir
  essa fixture por fonte inventada, supor licença ou deslocar o gate para etapa 8.
- Etapa 4 integral depende desse insumo; etapas 5–9 não foram iniciadas. Não há
  motivo para XHigh. Sol Medium coordena e Sol High implementa contrato definido;
  Astra High foi usado somente na avaliação documental delimitada.
- Nesta retomada não houve escrita no banco/Storage do catálogo, consumo pago,
  pesquisa genérica ou repetição dos gates aprovados. Docker Desktop foi iniciado
  para o parser isolado; a cópia PDA é evidência de pesquisa, não artefato publicado.

Este estado prevalece sobre os próximos passos históricos abaixo.

## Trabalho anterior — depósito privado dos XLSX locais

### Incremento encerrado — operação principal local PASS

- Operação real PASS `2026-11-12T18:58:33.571Z`: quatro lotes privados com
  952/1193/893/761=3799 candidatos, paginação/defer/replay. Principal agora7
  migrations/artifacts17/sources2/Storage17/batches6/candidates5215;
  usuários/veículos/observações/gold0, preservando os1416 candidatos PDF.
- Fonte local `496a1aec-ae39-41f2-a2d7-0841fda2acef`, retenção privada limitada
  aos4 arquivos recebidos/resultados aprovados; procedência incompleta, original
  oficial desconhecido. Nenhuma promoção/publicação/complemento autorizado.
- Prova `.catalogo-local/workbook-principal/verification.json` e arquivos adjacentes.
  Falha inicialCLI2023 não reproduzida; segunda tentativa instrumentada real
  concluiu e replayCLIreal `398a2cb8-32d8-447d-a8dd-9e1d7a0daf6c` reutilizou IDs.
  Detalhes em recovery-summary/diagnostic-once.json; não rotular DI como CLI.
- SQL47ea...8grupos PASS18:35:58.497Z; full807/8skip PASS18:37:18.822Z;
  reviews finais PASS, MEDIUM C2 fechado. Migration7 instalada imutável.
  Não repetir esse incremento ou seus gates sem novo delta.
- Próximo trabalho: fontes/atributos e evidência real de identidade/ano-modelo
  restantes da etapa4. Contrato aponta investigação primária limitada PDA/SISCAT
  já referenciada, distinta das buscas encerradas; não habilita fonte por si só.
  Etapa4 integral, piloto50 e etapas5–9 continuam pendentes.

- A verificação PDA/SISCAT indicada acima foi concluída com duas tentativas e
  nenhuma busca/pago: HTML oficial acessível, anexo não entregue pela ferramenta
  (`Cache miss`). Registro `etapa4-siscat-verificacao.md`; nenhuma fonte habilitada.
  Isso não prova que o PDF/dataset inexiste ou exige login. Não repetir varreduras
  genéricas nem usar mais esforço de modelo para substituir o documento ausente.
  Gate seguinte continua dependendo de fonte/atributos e identidade demonstráveis;
  estágio gold não foi iniciado sem fechar etapa4. Sol Medium continua adequado
  à coordenação; nenhum motivo identificado para XHigh.

Este fechamento prevalece sobre todas as notas operacionais/C2 históricas abaixo.

### Operação real em diagnóstico — NÃO repetir nem editar migration7

- Source7 foi instalada após código/reviews/full aprovados; principal agora sete
  migrations. **Não editar source7 instalada**; eventual correção SQL exige nova
  migration. Fonte local autorizada via reviewer: `496a1aec-ae39-41f2-a2d7-0841fda2acef`.
- CLI real2023: run `15fc9a48-22e1-4498-8ab2-969738abc6da`, task
  `a8df0e09-5449-4112-95b3-164e47aa9970`. Primeira attempt retornou pending com
  diagnóstico mascarado LOCAL_WORKBOOK_INTEGRITY. Nenhum upload/artefato novo:
  artifacts5/Storage5; fonte2, candidatosPDF1416, veículos/observações/gold0.
- Bucket privado/getIfExists do caminho real conferidos e funcionam; ainda não
  há causa comprovada. Implementador Sol High prepara diagnóstico com INGEST
  restrito e callback seguro no script ignorado, no máximo segunda attempt deste
  run. Root não executa outro worker em paralelo nem reseta max_attempts/histórico.
- Instrumento operacional `.catalogo-local/workbook-principal-operation.mjs` parou
  antes de salvar depósito; baseline anterior e autorização estão em
  `.catalogo-local/workbook-principal/`. Corrigir instrumento para salvar falhas
  antes de assert se necessário. Não presumir que o cache de resultado existe.
- Entrega do incremento ainda não concluída: prova principal real pendente,
  apesar de ensaio descartável8grupos/full807/reviews PASS. Estado acima prevalece
  sobre os registros de operação pendente anteriores.

### Gate aprovado — operação principal local pendente

- SQL final `47ea34dc56ff1f6699973906ec8374d7e19d3f8293948a6b96443d45e0055f65`:
  oito grupos PASS `2026-11-12T18:35:58.497Z`, quatro lotes/3.799 candidatos.
  MEDIUM de extração forjada corrigido, antes952aceitos/depois rejeitado, reviews
  finais funcional/segurança PASS sem pendências no delta.
- Full final PASS `2026-11-12T18:37:18.822Z`:807/8skip,81,56,243,
  scanner200/sintaxe116/lint/build PASS; audit coletor0, avisos preexistentes
  backend/frontend preservados. Ajuste temporal só da fixture, sem inferir causa
  do CHECK temporal observado nem modificar restrições de produção.
- Baseline operacional `.catalogo-local/workbook-principal/before.json`:
  seis migrations, artifacts5/sources1/Storage5/batches2/candidates1416,
  usuários/veículos/observações/gold0. Próximo: migration7 pelo wrapper, fonte
  local autorizada pelo reviewer e quatro depósitos/extract/staging/defer/replay.
- Não repetir parser, fontes ou ensaios aprovados. Este gate fecha somente o
  incremento XLSX; etapa4 integral/piloto50 seguem abertos.

Esse estado aprovado prevalece sobre as notas históricas C2 abaixo.

### Execução em andamento — correção C2 de integridade SQL

- Migration CLI `20261112180117_catalogo_local_workbooks.sql` escrita, **não
  instalada**. Principal ainda6. Focais225PASS/8skip, full intermediário807/8skip
  e ensaio7grupos/3.799 candidatos PASS na versão SQLac4a1ed9... anterior ao fixC2.
- Review funcional host PASS. Segurança achou MEDIUM: ingest podia inserir
  diretamente extraction falsa sob local_submission e persistir output aprovado.
  Reproduzido952aceitos em `.catalogo-local/local-workbooks/finding-before-c2.json`.
- FixC2 aprovado: trigger BEFOREINSERT INVOKER exige current_user owner confiável
  para extraction filha local; registrador SD valida envelope/result pins. Checks
  adicionais de metadados determinísticos no reuso/staging. Sem alegar que SQL lê
  Storage. Patch source7 em preparação de teste final; gate segue NÃO APROVADO.
- Próximo passo: concluir único verifier final/recheck do MEDIUM e full pós-fix,
  depois instalar/operar local se todos passarem. Não usar reportac4... como prova
  da nova variante. Ciclo1 foi enum acquire/fences; C2 é este finding. Se persistir
  falha relevante após terceiro ciclo, seguir limite do plano.
- Originais nunca foram movidos. Ausência de entrada é testada só em cópias
  byte-idênticas com fixtureUUID guardada e DI interno; limpeza/principal/roles
  preservados nos ensaios concluídos. Não repetir parser/fontes/gate PDF.

- O próximo bloco da etapa4 foi fechado por Astra High em
  `etapa4-proximo-bloco.md` antes da interrupção. Contrato salvo, sem necessidade
  de repetir análise de fontes ou o gate numérico PDF já aprovado.
- Implementação delimitada em Sol High: quatro XLSX recebidos e seus brutos
  aprovados → depósito `local_submission` com manifesto imutável → staging dos
  3.799 candidatos → revisão somente defer/reject. Procedência incompleta,
  original oficial desconhecido, nenhuma promoção ou complemento para PDF.
- Pins históricos em `.catalogo-local/inmetro-candidates-review.json` incluem
  rawJsonSha256/adapterOutputSha256 e contagens; raw-review/manifest.json descreve
  inputs/imagem antiga. Não reextrair nem confundir imagem XLSX/PDF.
- Inputs confirmados em `we-electric-data/inmetro`: quatro arquivos2023–2026;
  Supabase check PASS nas portas15421/15422. Principal mantém seis migrations,
  1.416 candidatos PDF e zero veículos/observações/gold; nova migration ainda
  deve ser gerada pela CLI, testada em descartável e aprovada antes de instalar.
- Gate deste bloco ainda pendente. Não fecha etapa4 integral nem piloto50.
  Fontes/identidade/atributos restantes continuam conforme os relatórios atuais.
- Sol Medium para coordenação, Sol High na implementação/testes definidos;
  avisar antes de usar Astra para ambiguidade real. Sem motivo atual para XHigh.

## Retomada vigente — 2026-11-12: expansão numérica dos PDFs

### Incremento APROVADO e operação local concluída

- Migration `20261112124853` instalada pelo wrapper apenas no principal local,
  agora com seis migrations. CLI real PASS `2026-11-12T16:04:43.971Z`:
  lote2026 `6fec8295-5995-4da2-9eab-c72d41ec6c70`, run
  `4103acbc-55dd-4695-9ec3-8ade39cdaf2f`, 968 candidatos paginados integralmente;
  run `d49c803b-ef40-44fa-83fb-3eaad50e7500` reutiliza os448 de2013.
  Defer/replay novo e replay antigo PASS. Total1416 é documental, sem inferir
  que sejam veículos/anos distintos. Prova `.catalogo-local/numeric-principal/verification.json`.
- Antes/depois: artifacts5/sources1/Storage5/usuários0/veículos0/observações0/gold0.
  Zero parser/download/pago/produção. Não repetir este incremento aprovado.
- Próximo trabalho da etapa4: cobertura das fontes/atributos restantes e evidência
  de identidade/ano-modelo. Pesquisa de dados abertos não habilitou fonte nova;
  fabricantes/FIPE continuam condicionados aos termos e XLSX segue derivado sem
  original vinculado. Etapa4 integral, piloto50 e etapas5–9 permanecem pendentes.

Este estado prevalece sobre as notas de operação pendente/históricas abaixo.

- Correção autorizada encerrada: ensaio SQL final PASS7 grupos em
  `2026-11-12T16:01:28.933Z`, SQL24ed... confirmado pelo coordenador.
  Inclui G/D com pendingEvidence/rollback, fonte nula/omitida, matriz lexical e
  comparação/correção/conflito/resolução. Dois DBs descartáveis removidos.
- Harness full PASS `2026-11-12T16:01:10.456Z`: coletor780/8skip,
  backend81/frontend56/Harness243; lint/build/scanner189/sintaxe111 PASS,
  audit produção coletor0. Avisos backend/frontend preexistentes preservados.
- Recheck funcional final PASS sem findings. Segurança final PASS sem findings
  pendentes. LOW de sobrescrita de migration corrigido e revisado independentemente,
  com3 testes de arquivo PASS. Nenhum código de produto/SQL precisou mudar.
- Próxima ação: migration aprovada somente no principal local, seguida de CLI
  staging2026/reuso2013/replay/revisão defer, sem inferir ano-modelo. Baseline
  guardada em `.catalogo-local/numeric-principal/before.json`: cinco migrations,
  artifacts5/Storage5/sources1/usuários0/veículos0/observações0/gold0.
- `.catalogo-local/numeric-pdf/verification.json` agora corresponde ao SQL final
  24ed...; a ressalva de hash intermediário abaixo ficou histórica. Não repetir
  aquisição, parser, pesquisa, testes SQL ou full sem novo delta/finding.

Este gate é do incremento numérico; etapa4 integral e piloto50 continuam pendentes.

### Novo ciclo autorizado pelo usuário

O usuário autorizou continuar a correção após a parada dos três ciclos. Retomada
delimitada em Sol High: preparar evidências da proposta G/D válida antes de testar
fuel incompatível e fornecer `pendingEvidence` ao SQL direto. Host/SQL permanecem
no hash24ed...; nenhuma repetição de fontes/parsers ou aplicação ao principal antes
do ensaio final aprovado. Check Supabase local PASS na retomada. Correção paralela
independente do LOW do helper: recusar sobrescrita de migration gerada divergente,
com testes de arquivo; não modifica a migration nem o SQL do produto.

As notas de parada abaixo são históricas; o gate segue pendente até os novos testes.

### Estado ao encerrar os três ciclos — gate NÃO APROVADO

- Host/SQL implementados; SQL final SHA-256
  `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`.
  Nova migration **não aplicada ao principal**, que continua com cinco entradas.
- 169 testes focais PASS e lint PASS. Review funcional independente:93 testes PASS,
  sem finding bloqueante no host. Segurança:PASS do delta, sem CRITICAL/HIGH;
  recomendação LOW sobre rerun do helper de autoria sobrescrever nome fixo.
- Harness full PASS `2026-11-12T13:16:05.067Z`: coletor777/8skip,
  backend81/frontend56/Harness243; scanner/lint/build PASS, audit coletor0.
  Isso não comprova o ensaio SQL final; não usar o full para liberar este gate.
- SQL final comprovou instalação vazia, upgrade5/replay antigo, staging448/968,
  promoção dos29 campos com identidade sintética, limite33/34 e política antiga32.
  Porém o verificador **FAIL** no teste G/D: o host rejeita electricity; SQL direto
  rejeita antes por `SILVER_EVIDENCE_REQUIRED` porque faltou passar as evidências
  pendentes do cabeçalho de outra página. Matriz adicional de campos nulos/omitidos
  e comparações finais continuam NOT VERIFIED nesse hash.
- Próxima ação exata, sem pesquisa ou mudança de regra: em
  `scripts/verify-catalogo-numeric-pdf.mjs:227`, preparar a proposta documental
  válida missing/invalid antes de mutar fuel; passar `ready.pendingEvidence` à
  chamada SQL. O resultado esperado continua `SILVER_CONTEXT_INCOMPATIBLE`.
  Não alterar host/SQL nem inventar linha E/E100 com consumo positivo.
- Três correções desta execução: geração SQL com substituição JS `$'`; rótulo
  bronze de edição versus item numérico; premissa do teste G/D. A execução após
  a terceira correção ainda falhou na preparação de evidência. Avanço encerrado
  conforme plano/orchestrator, sem quarta correção automática.
- Principal/roles/hashes antigos preservados, bancos descartáveis removidos,
  sem sessões de verifier pendentes. Não reaplicar migrations nem extrair PDFs.
- `.catalogo-local/numeric-pdf/verification.json` é o PASS **intermediário**
  `15b686...`, não o SQL final. Estado corrente em `final-status.json` adjacente.
  Relatos: `etapa4-normalizacao-pdf.md`, `-review.md` e `-security.md`.
- Para a retomada desse teste delimitado, Sol High é suficiente; coordenação
  permanece adequada a Sol Medium. Não há necessidade identificada de Astra/XHigh.

O estado acima prevalece sobre as notas de execução em andamento abaixo.

- Bloco silver anterior fechado; não repetir os gates/ensaio abaixo.
- Contrato da expansão fechado por Astra High em
  `etapa4-normalizacao-pdf-contrato.md`: 10 campos numéricos2013 e19 de2026,
  política nova `inmetro-numeric-pdf-v1`, política antiga preservada.
- Extração durável2026 concluída antes da interrupção: run
  `cbfb1fad-98e5-489d-8709-0a79845183b9`, filho bronze
  `e725e444-4337-49d2-9d8c-2df07891cbf2`. Não baixar nem extrair novamente.
- Implementação retomada em Sol High; migration gerada pela CLI local
  `20261112124853_catalogo_numeric_pdf.sql`. Ainda sem gate nem aplicação no
  principal. Host/SQL/testes descartáveis e reviews independentes pendentes.
- Supabase reiniciado pelo wrapper em12/11: PASS, somente loopback15421/15422,
  com timeout10m já aprovado. Nenhuma alteração em produção.
- Pesquisa independente limitada de identidade em dados oficiais abertos com
  Astra High concluída: `etapa4-identidade-dados-abertos.md`. Nenhuma fonte nova
  habilitada; licença/granularidade não demonstram versão+ano-modelo. Reutilizar
  resultado, sem repetir buscas genéricas nem presumir inexistência da base.
- Reinício do servidor encerrou os agentes durante a implementação. Host contém
  alterações parciais; migration nova ainda vazia naquele checkpoint, sem aplicação.
  Retomada em Sol High a partir dos arquivos, sem sobrescrever o trabalho salvo.
  Check Supabase posterior ao reinício PASS, mesmos serviços e portas locais.
- Sol Medium é a preferência padrão vigente; tarefas delimitadas em Sol High.
  Astra High usado pontualmente em regras/fontes e revisão de risco quando
  necessário; sem motivo identificado para XHigh. Sem configuração persistente
  de modelos alterada.

## Retomada vigente — 2026-11-09: integração silver

### Operação local concluída — 2026-11-10T02:43:00.504Z

- Incremento silver aprovado e **instalado no principal exclusivamente local**:
  histórico agora com cinco migrations, incluindo `20261107013523`.
- Falha de inicialização corrigida: recuperação PostgreSQL excedia `db.health_timeout`
  de 2m e era interrompida pela CLI. Configuração suportada pela CLI2.75.0 elevada
  a 10m; revisão independente Sol High PASS. Start real PASS, portas15421/15422
  em loopback; consulta confirmou `pg_is_in_recovery()=false` e `fsync=on`.
- Harness full posterior à configuração PASS `2026-11-10T02:40:58.051Z`:
  coletor722/8skip, backend81, frontend56, Harness243, lint/build/scanner PASS,
  audit produção coletor0. Avisos preexistentes backend/frontend preservados.
- CLI real PASS: lote `64eb847c-b2be-4aee-b49e-4f0b60e76275`, run
  `8c2ba363-8210-4fcc-8e9f-ba28aac0347a`; 448 candidatos, paginação sem perdas
  ou duplicação; run `f1dea003-7713-4162-bd9c-785b6a84381f` reutilizou o lote.
  Check/apply/replay de defer sem identidade inventada. Evidências ignoradas em
  `.catalogo-local/silver-principal/verification.json` e arquivos adjacentes.
- Contagens antes/depois: artifacts4, sources1, Storage4, usuários0, veículos0,
  observações0, gold revisions0. Nenhum parser/download/build/chamada paga.
- O script operacional temporário precisou corrigir o caminho de leitura de
  `modelYear` e permitir retomada após staging já concluído; produto inalterado.
- **Não repetir esse gate.** Etapa4 integral ainda aberta: expansão das políticas
  dos formatos/atributos, evidência de identidade/ano-modelo e cobertura de fontes.
  Etapas5–9 e piloto real50 permanecem pendentes; candidatos não são veículos.

O registro acima prevalece sobre os estados de operação pendente abaixo.

Integração host/CLI concluída e estável: **145 testes focais PASS/8 opt-in skipped**,
lint focal PASS e verificador descartável **sete grupos PASS em
`2026-11-09T18:58:10.483Z`**. Evidência em `.catalogo-local/silver/verification.json`
e `etapa4-silver.md`: Storage real somente leitura, reconstrução integral de 448
candidatos, reuso/status/list, quatro workers/pool quatro, três candidatos reais
inspecionados/diferidos, check sem escrita, stale/reviewKey, fences e promoção
exclusivamente sintética confirmed com contexto evidenciado/retry/rollback. Banco
descartável removido; principal com quatro migrations e roles/hashes preservados.
Recheck independente host de `2026-11-09T18:51:54.715Z`: 17 checks PASS; claims do
próprio PDF, UTF-8, orçamento e proposta limitada conferidos. Review funcional final
APPROVED, segurança host integrada PASS e Harness full PASS em
`2026-11-09T18:58:58.183Z`: coletor722/8skip, backend81, frontend56,
Harness243, lint/build/scanner PASS; audit produção coletor0. Não repetir SQL/HTML/PDF
aprovados. Supabase local check PASS nesta retomada; zero parser/download/build/pago.

- SQL salvo em `20261107013523_catalogo_silver_candidates.sql`, gerado pela CLI.
  Interface completa em `etapa4-silver-sql.md`. Integração SQL descartável vazio e
  upgrade PASS `2026-11-07T01:46:04.151Z`, dez grupos; quatro migrations do
  principal preservadas. Nova migration ainda não aplicada ao principal.
- Segurança SQL PASS em `etapa4-silver-sql-security.md`, após um ciclo: evidência
  original legítima, comparação de contextos semanticamente iguais, linhagem de
  complemento e motivo nulo corrigidos/testados. Não repetir esse recorte sem delta.
- Próxima ação: operação local controlada conforme autorização vigente e reviews/full
  aprovados. Recuperação Docker em andamento; tentativa inicial recusada pela CLI
  com start concorrente/banco unhealthy, parada automática preservou volumes.
  Ausência de processos Supabase remanescentes conferida antes da segunda tentativa.
  Conferir histórico antes de aplicar migration; aplicação ainda não comprovada.
  Promoção real continua impedida sem ano-modelo evidenciado; fixtures não contam
  como piloto. As interrupções anteriores não exigem reimplementar o host salvo.
- Preferência vigente do usuário: Sol Medium como padrão para economizar tokens;
  Sol High em tarefas delimitadas mais difíceis. Avisar quando Astra for necessário
  para preservar qualidade; reservar XHigh para incerteza específica não resolvida.
  Nenhuma configuração persistente de modelos foi alterada.

## Checkpoint vigente — 2026-11-05

### Retomada HTML — 2026-11-06 (gate aprovado)

- Correções SVG e custo de validação preservadas. Testes HTML/runner 33/33 e lint
  PASS. Rebuild HTML final PASS: imagem
  `sha256:4a6d56589a6ee2ea2b135f5cc5c6b942fa77f63dfb393cbef2c169a43f088a78`,
  build `59556aef6f0cf4f643dc9c6f3ad98fbe08afb961be81be1576696720ad54d157`;
  1.217 inputs. Imagem PDF não reconstruída.
- Harness full final PASS `2026-11-06T13:31:22.027Z`: coletor687/8skip, backend81,
  frontend56, Harness243, lint/build/scanner PASS, audit coletor0. Não comprova
  sozinho o container real.
- Verificador real PASS: original INMETRO 4.198 nós/466 links/zero tabelas,
  determinismo, nove diagnósticos, isolamento, timeout, saída e cleanup. Evidência
  `.catalogo-local/html-review/verification.json`; relatório `etapa4-html.md`.
  Fixture anterior esgotava heap V8 (exit139, OOMKilled=false); diagnóstico salvo
  em `output-diagnostic.json`. Nova fixture de 3.149.312 bytes expande texto JSON
  a 18.874.368 bytes e retorna OUTPUT_LIMIT, sem elevar limites. PDF intacto.
- Reviews finais código e segurança APPROVE em `etapa4-html-review.md` e
  `etapa4-html-security.md`; sem findings bloqueantes. Não repetir este gate.
- Próximo bloco: contrato candidatos INMETRO → silver/revisão fechado em
  `etapa4-silver-contrato.md`. Primeiro passo SQL em implementação Astra High,
  seguido por integração Node/CLI; nenhum gate silver aprovado. Preservar dados
  desconhecidos, originais e decisões autorizadas, sem inferir ano-modelo ou
  promover candidato automaticamente. Etapa 4 integral e piloto seguem pendentes.
- Astra Medium continua adequado à coordenação; nenhuma necessidade de XHigh.

Este estado prevalece sobre os históricos abaixo. Etapas 0–2 aprovadas; via direta
da etapa 3 aprovada, pago B/C suspenso e incompleto. Etapa 4 em execução, sem
publicação silver/gold nem piloto de 50 veículos entregue.

- XLSX bruto/isolamento: aprovado, quatro arquivos e 106.432 células; cache integral
  em `.catalogo-local/raw-review/manifest.json`, sem necessidade de novo parsing.
- Adaptador INMETRO concluído: **58 testes PASS**, verificador **3.799 candidatos /
  43 sentinelas PASS**, hashes estáveis; revisão Astra APPROVE em
  `etapa4-candidatos-review.md`. Cabeçalho parcial com espaços corrigido; 62 valores
  numéricos corrompidos continuam inválidos. Procedência/contextos continuam pendentes.
- Falha SET ROLE corrigida com logins locais dedicados, sem fallback administrativo:
  `provision-catalogo-local.mjs`, `localRoles.js` e CLI atualizados. **71 testes PASS**,
  verificador real de conexões/permissões/negações 42501/idempotência PASS; fixtures
  revertidas, ACL/RLS/roles preexistentes/histórico preservados. Configuração ignorada
  separada `.env.catalogo.roles.local`; não imprimir nem rotacionar credenciais.
- Windows reservou 54195–54494, incluindo portas antigas; correção aprovada foi
  usar **API15421 / DB15422 / shadow15420**, somente loopback, preservando projeto,
  volumes e migrations. Start real PASS; API/Vite smoke PASS (404/503/200), leitura
  local confirmou Postgres17.11, zero tabelas públicas e um bucket. Serviços Windows
  não foram alterados. Todos os consumidores/guards/testes ativos usam portas novas.
- Último Harness **full PASS** `2026-11-05T12:45:05.643Z`: coletor **664 PASS/8 SKIPPED**,
  backend81/frontend56/Harness243; lint/build/scanner PASS, audit produção coletor0.
  Avisos preexistentes dos outros apps continuam. Cobre persistência, PDF, candidatos PDF e status;
  não repetir sem alteração de código que justifique nova validação.
- Pareceres finais de código/segurança dos logins **APPROVE/PASS**, persistidos em
  `logins-review.md` e `logins-security.md`; nenhum finding bloqueante. Limite de
  segurança registrado: host confiável, ACL Windows herdada não isola outros
  usuários locais do arquivo de credenciais.
- Autorização INMETRO cadastrada pelo login reviewer dedicado em 04/11, fonte
  `96d3f89e-34bc-44fe-a204-6d3e8b5c4642`. Descoberta real enfileirou três sementes;
  execução `9fad97e5-88ac-4c52-ba3c-10061d189704`, chave idempotente
  `inmetro-originais-etapa4-2026-11-04`. Aquisição direta **3/3 succeeded**; índice
  HTML e PDFs 2026/2013 preservados no bronze e no Storage privado. Cópias locais
  verificadas por tamanho/hash e assinatura PDF; manifesto reutilizável em
  `.catalogo-local/originals/inmetro-manifest.json`. Não repetir downloads.
  PDFs 2026/2013 revisados em `etapa4-originais-inmetro.md`; vínculo com XLSX ainda
  não comprovado. Nenhuma chamada paga ou acesso à produção.

Modelo recomendado nesta retomada: **Astra Medium na coordenação**, Sol High em
implementação/testes delimitados; Astra High nas revisões de permissões e na
interpretação/ambiguidade de documentos. Mudança da sessão é manual e apenas uma
otimização agora; não exige parar. Nenhuma configuração persistente de modelo foi
alterada. O ponto de retomada é o contrato de extração HTML isolada e a avaliação
pendente das condições dos fabricantes. PDF, candidatos PDF e status estão aprovados;
não reiniciar etapas 3/4. Contratos/revisões ambíguos em Astra High, implementação
delimitada em Sol High. Os registros seguintes preservam a sequência histórica.

### Retomada PDF após limite de uso

PDF.js 6.5.438 fixado; extrator bruto, schema, worker e extensão do runner/build
aprovados no gate técnico descrito abaixo. O teste sintético inicialmente encontrou
`Uint8Array.toHex` ausente no build moderno em Node24. Imports e builder foram
alterados para `legacy/build` oficial; **rebuild e execução real PASS**. Docker
Desktop precisou ser iniciado nesta retomada. Imagem validada:
`sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db`.
Cache `.catalogo-local/pdf-review/verification.json`: 2026 9 páginas/65.736 itens;
2013 18 páginas/21.702 itens, texto/posições preservados. Sintéticos determinísticos,
diagnósticos, três probes reais de isolamento e regressão de um XLSX PASS.
Unitários direcionados 25 PASS/lint PASS. Harness full **PASS**
`2026-11-05T02:18:05.397Z`: coletor526/8skip, backend81/frontend56/Harness243;
audit coletor0, lint/build/scanner PASS. Reviews PDF código APPROVE/segurança PASS.
Gate técnico PDF aprovado; interpretação de dados em Astra High e persistência
bronze em Sol High iniciadas, independentes entre si e ainda sem gate próprio.
Não usar a imagem anterior `99fbfc0e…` como prova da correção;
não repetir aquisição nem parsing integral. Persistência de extrações tem
contrato em `etapa4-persistencia-contrato.md`, sem nova migration. Núcleo escrito,
mas persistência ainda sem aprovação própria. Astra Medium basta na coordenação; Sol High
implementa/testa e Astra High revisa segurança. Sem indicação atual de XHigh.

### Persistência e interpretação — retomada de 05/11

- Persistência implementada em `extraction/persist.js`, `extractionRepository.js`,
  runtime/CLI: 126 testes direcionados PASS/8skip; 15 cenários SQL/Storage reais
  PASS, full586 PASS/8skip. Segurança PASS e código APPROVE: gate deste recorte
  aprovado, sem significar aprovação integral da etapa 4.
- CLI2013 concluída: run `7c53c10b-59c0-4619-bae6-7ca903e0cbe7`, filho único
  `0e1a609c-6443-420a-9e67-f9845a3c4247`, reutilizado pelo run
  `ea5379db-0704-41cb-8f69-dbc0bea192d1`. Primeiro attempt falhou no sandbox;
  segundo succeeded, histórico mantido. Original intacto. Evidências
  `.catalogo-local/evidence/etapa4-persistencia{,-cli}.json`. Não repetir parse.
- Revisão detectou espera SQL sem prazo e possível esgotamento de pool quando a
  finalização segurava uma conexão para solicitar outra. Correção testada: timeout
  de lock e guarda opcional de run dentro da própria transação de `finishTask`, sem
  transações aninhadas, sem migration e mantendo aquisição padrão. Contenção,
  cancelamento, expiração durante espera/upload e pool4 verificados em SQL real.
- Contrato semântico PDF fechado em `fixtures/inmetro-pdf-layouts.json` e
  `etapa4-pdf-dados.md`. 2026: 33 colunas, 968 linhas textuais em
  cinco âncoras versus total declarado 976, pendência explícita. 2013: 448 linhas.
  Não inventar oito linhas, ano-modelo, unidades ou vínculo dos XLSX. Marcadores
  corrompidos/deslocados ficam inválidos/não classificados. Hash canônico do result
  permite consumir tanto cache quanto envelope bronze sem depender da ordem de
  propriedades; hashes históricos preservados. Sem necessidade de XHigh.
- Status agregado aprovado: uma SELECT, sem escrita, retorna estado derivado e
  administrativeStatus preservado. 27 cenários SQL reais PASS, revisão APPROVE;
  hashes de 3 runs/5 tasks/6 attempts/1 filho inalterados. Evidência em
  `.catalogo-local/evidence/etapa4-status-execucoes.json`.
- Adaptador PDF aprovado: 54 testes, 1.416 candidatos, 42.248 campos, 87.438 itens
  reconciliados e 17 sentinelas; replay e roundtrip bronze determinísticos.
  Revisão independente APPROVE em `etapa4-pdf-candidatos-review.md`; continuam
  privados e pending_review, sem elegibilidade para cálculos ou identidade inferida.
- Trabalho corrente: contrato HTML/Cheerio fechado em `etapa4-html-contrato.md`,
  imagem/manifesto separados para preservar PDF; implementação/testes delegados
  a Sol High, ainda sem aprovação. Avaliação das condições dos fabricantes encerrada
  em `etapa4-fontes-fabricantes.md`: restrições comprovadas e escopos pendentes,
  nenhuma nova fonte autorizada; não repetir pesquisa ampla. Depois: revisões HTML,
  integração de candidatos com silver e revisão de identidade/normalização.
  Etapa 4 integral e etapas 5–9 ainda não aprovadas.
- Evitar repetir aquisição, build ou parsing já aprovados. Um parse CLI de 2013 é
  já foi executado para provar a primeira persistência operacional; fixtures repetidas
  podem usar cache integral revalidado, sem alterar o runner padrão do produto.

## Checkpoint vigente — 2026-11-03

### Trabalho corrente após fechamento XLSX

Contrato de candidatos INMETRO concluído por Astra High: `etapa4-inmetro-colunas.md`
e `fixtures/inmetro-layouts.json`. Adaptador puro em implementação Sol High, usando
somente o cache JSON, com 3.799 linhas esperadas; sem inferência de combustível,
ano-modelo ou conversão de unidades. Originais 2026/2013 reavaliados separadamente
em `etapa4-originais-inmetro.md`; preservação privada com atribuição permitida no
escopo registrado, mas ainda não houve aquisição local desses PDFs.

**Falha operacional nova e concreta:** cadastro inicial da fonte INMETRO recusado
antes de qualquer escrita (`42501 permission denied to set role catalogo_reviewer`).
O operador local postgres não é superuser; possui CREATEROLE e ADMIN TRUE nos quatro
papéis catálogo, mas INHERIT/SET FALSE. As fixtures davam SET TRUE temporariamente,
enquanto o provisionamento de logins reais não havia sido implementado. A CLI de
ingestão também precisa dessa correção; gate direto anterior não comprovou esse
provisionamento operacional. Não contornar cadastrando fonte como administrador.
Decisão em fechamento Astra High: dois logins locais dedicados (ingest/reviewer),
cada um só com seu papel, credenciais ignoradas separadas do arquivo que o wrapper
sobrescreve; bootstrap explícito/idempotente e teste real de separação incluindo
RESET ROLE. Nenhuma migration instalada será alterada. Aquisição real aguarda
implementação/revisão dessa correção, sem reabrir o desenho pago B/C.

### Fechamento do parser XLSX após nova interrupção

Gate direto da etapa 3 já aprovado; banco local possui as quatro migrations:
`20261028025147`, `20261028140817`, `20261028185619`, `20261030141958`.
**Não reiniciar a etapa 3 nem reabrir B/C pago**, que continua suspenso conforme
o plano. Etapa 4 direta em andamento.

Subbloco XLSX implementado: SheetJS oficial 0.20.3, extrator bruto preservando
abas/células/tipos/localizadores e execução Docker isolada. Imagem validada:
`sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce`.
Integração `verify-catalogo-parser.mjs` PASS: três probes reais e quatro arquivos,
106.432 células, timeout/limite de saída, restrições e limpeza conferidos.
Resultados reutilizáveis em `.catalogo-local/evidence/etapa4-isolamento.json` e
`etapa4-workbooks.json`. As planilhas continuam derivados locais sem pai oficial;
nenhuma gravação silver/gold ou identidade inferida.

Harness full **PASS** `2026-11-03T18:49:57.553Z`: coletor **436 PASS/8 SKIPPED**,
backend 81, frontend 56, Harness 243; lint/build/scanner PASS; audit produção do
coletor zero advisories. Auditorias preexistentes de backend/frontend permanecem.
Full não substitui integração Docker, registrada separadamente. Nenhuma alteração
de código posterior a esse full no ponto de retomada.

Revisões de dados, código e segurança concluídas e aprovadas no recorte:
`etapa4-qualidade-bruta.md`, `etapa4-review.md`, `etapa4-security.md`. O parecer de
segurança interrompido foi retomado, sem repetição de testes. Subbloco XLSX bruto
aprovado; etapa 4 e R08 integrais permanecem pendentes dos demais formatos/requisitos.

Saída completa das quatro planilhas preservada para a próxima análise em
`.catalogo-local/raw-review/manifest.json` e JSONs referenciados, identificados por
hash de entrada + imagem imutável. Usar esse cache em vez de repetir parsing.
Script operacional ignorado `.catalogo-local/prepare-raw-review.mjs` reutiliza
arquivos existentes e valida hash/tamanho/estrutura. Manifesto mantém derivados
sem pai oficial, procedência incompleta e ano-modelo nulo; rótulo da edição é
declarado, não confirmado. Nenhuma escrita no banco. Próximo trabalho em andamento:
Astra High interpreta cabeçalhos e células internas e define contrato delimitado
para candidatos INMETRO; implementação Sol somente após esse contrato.

Este checkpoint substitui o estado operacional dos históricos abaixo. O gargalo
identificado foi tratar o fluxo pago suspenso (B/C) como pré-requisito para toda
a etapa 3. A avaliação independente Astra High confirmou a exceção explícita do
plano: suspender o pago e continuar a aquisição direta. B/C permanecem requisitos
não implementados do fluxo pago; não declarar R06 integral nem etapa 3 integral
concluídos. O contrato B existe completo em `etapa3-respostas.md`; não refazê-lo.

Evidência reutilizada: Harness full de 02/11 PASS (416 coletor/8 skips, 81 backend,
56 frontend, 243 Harness). Nenhuma alteração de código desde essa validação.
Em 03/11, integração `verify-catalogo-acquisition.mjs` **27/27 PASS** em banco
descartável e Storage privado real; cleanup completo, histórico principal só
`20261028025147`, zero aquisições externas/pagas. Reviewer Sol executou testes
diretos: **179 PASS/8 SKIPPED**; skips SQL cobertos pela integração separada.
Revisões independentes do gate direto aprovadas nos relatórios
`etapa3-review-direto.md` e `etapa3-security-direto.md`.

Docker estava desligado. Após iniciá-lo, a primeira tentativa encontrou container
persistido ainda `starting`; o wrapper parou os containers preservando volumes.
Inspeção confirmou ausência de containers/processos CLI remanescentes e a segunda
inicialização passou: DB/API/Storage locais em 127.0.0.1:54322/54321.

Eficiência: 11 full registrados desde 28/10 (7 PASS/4 FAIL); último levou 66 s.
Não há medição de tokens por tarefa. Não atribuir as janelas de cinco horas à
duração dos testes. Reutilizar evidência sem mudança de código; um revisor por
escopo, integração compartilhada, correções só de findings concretos. Não alterar
Harness nem suprimir checks. Gate DIRETO aprovado; migrations locais existentes
promovidas por `node scripts/supabase-local.mjs migrate` (exit 0). Etapa 4 direta
iniciada: SheetJS oficial 0.20.3 instalado, testes sintéticos PASS, audit produção
zero advisories; parser bruto e runner isolado em implementação/validação. Não
confundir esse subbloco com etapa 4 aprovada ou piloto coletado.

## Checkpoint vigente — 2026-11-02

Retomada após nova interrupção. Etapas 0–2 aprovadas; etapa 3 em andamento;
etapas 4–9 e piloto pendentes. A revisão final Sol do transporte foi recebida
antes da interrupção: **68/68 PASS**, sem finding bloqueante no escopo A.
Segurança Astra também aprovou o bloco A desligado, com os limites descritos
no contrato (DI não é fronteira de autorização; bytes podem ser sensíveis).

Harness full reexecutado: **PASS**, `2026-11-02T13:46:27.757Z`: backend 81,
frontend 56, coletor **416 PASS/8 SKIPPED**, Harness 243; scanner 81 arquivos,
sintaxe 56, lint/build PASS. Avisos de audit existentes continuam registrados;
nenhuma alegação de auditoria totalmente limpa. Essa execução fecha a validação
pendente das dependências e do transporte A. Os testes opt-in e integração não
foram executados por esse full; a última integração real continua a de 27 casos.

Próximo bloco B: contrato de persistência de respostas, autorização conjunta,
recuperação offline e codec. Análise Astra High em andamento; código B ainda
não iniciado neste checkpoint. Não confundir preparação A com gate completo
da etapa 3. Nenhuma migration da etapa 3 promovida ao banco principal.

Docker estava desligado e foi iniciado em segundo plano. Primeira inicialização
do Supabase falhou com banco unhealthy e parou containers preservando volumes;
segunda inicialização em andamento. Não interpretar esse estado como integração
validada. Nenhuma aquisição externa ou chamada paga nesta retomada.

## Checkpoint vigente — 2026-10-30, retomada noturna

Este registro prevalece sobre os históricos abaixo. Etapas 0–2 aprovadas; etapa 3
em andamento; etapas 4–9 e piloto pendentes. Não promover migrations ao principal
nem iniciar extração antes do gate completo da etapa 3.

- Correção de fontes continua aprovada. Nova execução real de
  `node scripts/verify-catalogo-acquisition.mjs`: **27/27 PASS**, cleanup completo,
  histórico principal somente `20261028025147`, zero aquisições externas/pagas.
- Docker estava desligado; iniciado em segundo plano. Wrapper local `start`
  confirmou DB/API/Storage e portas `127.0.0.1:54321`/`54322`.
- Dependências corrigidas: Zod exato `4.6.7`, fast-copy transitivo `3.1.0`, sem
  alteração de produção em config/schema. Compatibilidade **70/70 PASS** também
  executada por reviewer independente. Reviewer Sol e segurança Astra **PASS**.
  Audit de produção do coletor: resta xlsx high, bloqueante para parsing externo
  na etapa 4 até substituição oficial/testada. Audit completo também registra
  minimatch/ESLint moderate. Detalhes em `etapa3-dependencias.md`.
- Firecrawl bloco A implementado em `acquisition/firecrawl.js` e testes: transporte
  HTTPS preparado, entrada pública/default nativo desligados, captura opaca,
  TLS/pinning, prazo/bytes limitados, zero retry. Sem imports no runtime/CLI.
  Implementador: **68 testes A + 87 HTTP PASS**. Segurança Astra **PASS** limitado
  ao transporte desligado; recheck final do reviewer em andamento.
- Harness full **PASS** `2026-10-31T02:23:49.348Z` (UTC): backend 81, frontend 56,
  coletor 409 PASS/8 SKIPPED, Harness 243, scanner 81/sintaxe 56, lint/build PASS.
  Sete testes A e documentação foram acrescentados depois: full final ainda
  pendente para o estado mais recente. Integração adicional é separada dos skips.
- Contrato HTTP mínimo conferido na documentação oficial; análise independente
  encontrou restrição SQL de intents a `original`, autorização conjunta ainda
  ausente e falta de encerramento pago após reconciliação. Divisão sequencial em
  `etapa3-firecrawl-contrato.md`: A transporte; B persistência/replay/codec;
  C coordenador/reserva/encerramento. Codec foi alocado a B, não removido do aceite.
- Limites A: DI é capacidade de código para testes, não barreira contra código
  que injete wrapper do transporte nativo. Bytes opacos podem conter eco de chave;
  B deve impedir persistência de credencial detectada, sem adulterar o original,
  liberar reserva ou repetir POST. Nenhuma habilitação paga autorizada por mocks.

Próxima ação: fechar recheck A e implementar B conforme contrato, com análise
Astra High para migration/autorização e implementação/testes delimitados Sol High.
Preservar aquisição direta e migrations instaladas; testar em destino descartável.
Sem necessidade identificada de XHigh ou nova troca manual de modelo.

## Checkpoint vigente — 2026-10-30

Este registro prevalece sobre os checkpoints históricos abaixo. O usuário autorizou novo ciclo para corrigir a falha de autorização de fontes e continuar o plano.

- **Correção de fontes aprovada**: migration posterior `20261030141958_catalogo_source_authorization.sql` remove escrita do ingest em `bronze.sources`, substitui a política ALL por leitura e reserva cadastro/autorização ao reviewer. Reviewer atualiza somente termos e retenção. Foundation instalada preservada; nenhuma fonte real autorizada.
- Integração real `node scripts/verify-catalogo-acquisition.mjs`: **27/27 PASS**, incluindo reprodução pré-upgrade, snapshot preservado, ACL/SQLSTATE 42501, RLS mesmo com grants temporários, aquisição e recuperação. Banco/papéis/objetos sintéticos removidos; histórico principal permanece apenas `20261028025147`; zero aquisição externa e zero chamadas pagas.
- Harness **full PASS**, `2026-10-30T14:26:10.729Z`: backend 81, frontend 56, coletor 292 PASS/8 SKIPPED, Harness 243; scanner 76 arquivos, sintaxe 53, lint/build PASS. Auditorias mantêm avisos preexistentes (backend 7, frontend 8, coletor 3). Os oito testes opt-in continuam fora do full; integração adicional executada separadamente.
- Reviewer GPT-6.1 Sol High **APPROVE**; security-reviewer Astra High **PASS**, scanner dos três arquivos da correção PASS. Limite registrado: a separação corrigida é a autorização em `sources`; não constitui bloqueio universal de INSERT arbitrário em todas as tabelas bronze. O fluxo de aquisição valida a autorização e mantém o bloqueio transacional.
- Docker iniciado; terceira inicialização local passou após falhas de prontidão/comunicação do daemon, sem mudar a configuração persistente. DB/API/Storage verificados em `127.0.0.1:54322`/`54321`, volumes preservados.
- **Etapa 3 ainda em andamento**: preparar contrato do adaptador Firecrawl HTTP v2, sem chamadas pagas; revisar dependências relacionadas e fechar o gate completo antes de etapa 4. Migrations da etapa 3 ainda não promovidas ao principal. Etapas 4–9 e piloto continuam pendentes.

Evidência detalhada: [correção de autorização](./correcao-autorizacao-fontes.md). Não há necessidade identificada de XHigh; usar Astra High para o contrato com reservas/recuperação e Sol High para implementação delimitada após definição.

## Checkpoint mais recente — 2026-10-29

### Fechamento da retomada confirmada

- Harness full final **PASS**: backend 81, frontend 56, coletor 292 PASS/8 SKIPPED, Harness 243; lint/build/scanner PASS. Os oito testes opt-in não são cobertos pelo full; integração separada cobriu orçamento e aquisição.
- `verify-catalogo-acquisition.mjs`: **21 cenários reais PASS**, aquisição integral sob ingest restrito, runtime discover/worker/status/replay e recuperação offline em nova tentativa. Cleanup confirmado, histórico principal só foundation, zero aquisição externa/paga.
- Runtime e CLI agora existem; 44 testes DI PASS. Lock privado de fonte implementado e validado; fixtures corrigidas sem mudar scanner. HTTP/prefixos e operações receberam revisão independente; segurança deu PASS para o diff, com ressalva herdada abaixo.
- **Gate 3 permanece NÃO APROVADO.** A revisão identificou grant INSERT amplo em `bronze.sources` para ingest na foundation: ele pode criar fonte nova com retention_allowed=true e terms próprios. Embora herdado, o coordenador considera relacionado ao fluxo novo, que usa esses campos como fronteira de autorização. Sem avaliação/correção, não afirmar separação plena entre coleta e aprovação de retenção.
- Três ciclos de validação/correção desta retomada: primeiro full falhou na fixture acquire; segundo nas fixtures novas runtime; terceiro full PASS. Seguir limite do Orchestrator: interromper avanço e reportar impedimento relevante remanescente, sem quarto ciclo automático.
- Próxima ação técnica: restringir criação/autorizações de fontes ao papel de revisão por migration posterior à foundation (não editar foundation instalada), conferir consumidores legados e testar INSERT autorizado/negado com papéis reais. Depois obter revisão independente e retestar. Migrations da etapa 3 não foram promovidas ao principal.
- Ainda faltam o fechamento formal da etapa 3, conector Firecrawl HTTP v2 (suspenso sem saldo/recarga comprovados), reavaliação das dependências relacionadas e etapas 4–9. O piloto completo não foi entregue. Não há necessidade identificada de XHigh; Astra High é apropriado ao próximo bloco de permissões.

Retomada seguinte autorizada: usuário confirmou Astra High. Correção do lock de fonte e integração sob ingest em andamento, sem nova espera por seleção. Fixtures de operations agora usam o default local compartilhado e URL remota sem senha fictícia. Sete testes novos verificam prefixos de caminho, escapes e redirecionamento antes de DNS: HTTP + operations = 105 PASS/8 SKIPPED. Runtime/CLI em implementação; revisão independente de HTTP/operações em andamento. Não confundir esses resultados parciais com aprovação da etapa.

Este checkpoint prevalece sobre os registros anteriores abaixo. Etapas 0–2 aprovadas; etapa 3 ainda não aprovada; etapas 4–9 não iniciadas.

- Correção de créditos persistida: UPDATE limitado nas tarefas/tentativas e lock da tentativa ao reservar. Execução anterior do agente: 26 testes PASS, incluindo oito em PostgreSQL descartável; histórico principal preservado.
- Recuperação persistida: intenção durável antes de upload, HTTP fora da transação, revalidação de autorização, recuperação pelo Storage sem consultar a origem. Migration `20261028185619_catalogo_acquisition_recovery.sql` ainda não instalada permanentemente.
- Wrapper fixa Storage `v1.84.19` pelo arquivo oficial `storage-version`, compatível com o esquema persistido; versão anterior falhava no upload. Integração anterior passou em 16 cenários com Storage real, cleanup e histórico principal inalterado. Contudo, a aquisição usava pool administrativo: isso NÃO comprova funcionamento sob `catalogo_ingest`.
- Finding pendente da revisão: `ArtifactRepository.withAuthorizedAcquisition` usa `FOR SHARE` em `bronze.sources`; o papel ingest não tem UPDATE necessário ao row lock. Próxima ação: reproduzir usando o papel restrito e corrigir o lock de autorização sem conceder edição de retenção/termos ao coletor. Avaliar função privada SECURITY DEFINER com search_path fixo e grants mínimos; testar autorização/revogação e execução real sob ingest.
- `http.js` recebeu suporte a `allowedPathPrefixes` em cada salto antes de DNS/conexão. Faltam regressões específicas de caminhos e redirecionamentos e revisão desse diff.
- `runtime.js` não existe: o agente de integração operacional foi interrompido antes de persistir a implementação. Ainda faltam comandos de descoberta por sementes, aquisição serial, status e créditos, com configuração estritamente local e papel restrito.
- Reteste nesta retomada: quatro arquivos (HTTP, acquire, operations e wrapper), **131 PASS / 8 SKIPPED**. Os oito testes PostgreSQL são opt-in e não foram executados neste reteste. Mensagens do wrapper nessa suíte são mocks, não nova confirmação de saúde da infraestrutura.
- Harness quick executado depois: **FAIL** no scanner (três connection-string-password em fixtures: acquire.test.js:260, operations.test.js:16 e :23). Sintaxe/lint passaram; backend 81, frontend 56, coletor 238 PASS/8 SKIPPED. Inspecionar as strings e corrigir fixtures sem suprimir scanner ou alterar Harness. Esse resultado não libera gate.
- Revisão de segurança Astra High interrompida por limite de uso. Revisão de código também sem conclusão recebida. Nenhuma das duas pode ser considerada aprovada. Não há agentes ativos nesta retomada.
- Pendentes: corrigir finding, testar integração sob ingest, terminar runtime, reavaliar dependências, executar Harness full e obter revisões independentes. Não avançar para etapa 4 antes do gate.
- Nenhuma chamada paga ou acesso à produção nesta retomada. Auditoria anterior permanece com fast-copy moderate, xlsx high e zod high; não houve atualização de dependências.

Configuração recomendada para retomar o bloco sensível: **Astra / High**. A ferramenta não permite trocar o modelo da sessão principal. Aguardar confirmação manual para a revisão/correção das permissões e da fronteira transacional; após resolver esse bloco, retornar a Astra Medium, usando Sol High nos testes e comandos operacionais delimitados. Não é necessário XHigh: a incerteza já está localizada e requer reprodução com o papel correto.

## Estado conferido nos arquivos

- Plano relido: `plano-oficial.md`; etapas 0, 1 e 2 aprovadas conforme `execucao.md`.
- Último full aprovado registrado: 2026-10-28T13:59:37.192Z, backend 81, frontend 56, coletor 111, Harness 243. Último estado do Harness é quick documental de 14:04:35.783Z; não comprova as alterações posteriores da etapa 3.
- Etapa 3 parcial: migration `20261028140817_catalogo_acquisition_ops.sql`, `operations.js`, `artifactRepository.js`, `privateStorage.js`, módulos/testes de aquisição HTTPS, cliente Firecrawl alterado e pesquisa `etapa3-fontes.md` presentes.
- A migration operacional teve validação transacional relatada antes da interrupção. Aplicação definitiva e integração completa não foram verificadas nesta retomada. Não presumir instalação com base na presença do arquivo.
- Firecrawl pago permanece suspenso; não houve chamada paga registrada. Nenhuma autorização para produção ou compras.
- Etapas 4–9 continuam pendentes.

## Política de modelos vigente

Esta instrução mais recente substitui a distribuição anterior: Astra Medium como padrão; GPT-6.1 Sol High para tarefas delimitadas; recomendar Astra High para complexidade e riscos relevantes; XHigh somente após incerteza específica persistente em High. Não alterar configurações persistentes. A sessão não possui ferramenta de troca de seu próprio modelo; delegação não equivale a essa troca.

## Próxima ação e configuração solicitada

Selecionar **Astra / High** e confirmar a troca. Aguardar essa confirmação antes de concluir o bloco sensível da etapa 3: revisão integrada da migration operacional, permissões e orçamento concorrente. Há critérios definidos, porém faltam provas dos invariantes entre fila, reservas, chamadas e reconciliação; esforço adicional não substitui testes ou revisão independente.

Após confirmação:

1. Verificar processos remanescentes, saúde do Supabase local e migrations realmente instaladas pelo wrapper isolado; não executar comandos remotos.
2. Reutilizar `etapa3-fontes.md`; inspecionar código e testes existentes antes de corrigir. Não repetir pesquisa já documentada.
3. Verificar reservas concorrentes, limite min(500, saldo inicial), unidade/custo da reserva, recarga não verificável, interrupção com cobrança incerta, ausência de retry pago automático e reconciliação com evidência válida. Manter conector pago suspenso enquanto requisitos não forem verificáveis.
4. Completar testes locais de fila/leases/retomada, Storage privado, atomicidade/idempotência entre armazenamento e PostgreSQL, falhas e permissões das funções SECURITY DEFINER. Confirmar cobertura SSRF, DNS vinculado, redirecionamentos e limite 50 MiB.
5. Aplicar migration somente pelo fluxo local aprovado quando pronta; executar integrações e Harness full, auditoria de dependências e revisões independentes. Registrar resultados reais e ciclos de correção; não liberar etapa 4 antes do gate 3.
6. Resolvido esse bloco, recomendar retorno ao Astra Medium; preferir Sol High nas correções/testes delimitados.

## Retomada confirmada pelo usuário

O usuário confirmou a troca solicitada e autorizou continuar. O bloco sensível está em execução; não há mais espera pela seleção de modelo.

- Suite do coletor executada: 203 PASS/3 FAIL em expectativas legadas de configuração. Corrigidas para verificar bloqueio do cliente legado por código de erro e ausência de carregamento dotenv, removendo mock do SDK já removido. Reteste config/cliente: 15 PASS; revisão independente ampliada: 109 PASS (quatro arquivos) e scanner de nove arquivos PASS.
- Revisão independente encontrou dois impedimentos na aquisição: upload precede validação transacional de tarefa/autorização; crash entre Storage e SQL não permite retomar sem baixar novamente a fonte. Correções e testes reais estão em andamento, sem aprovação antecipada.
- Revisão de créditos encontrou reserva sem token vigente/locks suficientes, equivalência não comprovada de páginas e créditos e recibo sem associação suficiente à cobrança. Correção do contrato e testes concorrentes em andamento.
- Auditoria `npm audit --omit=dev --json` do coletor: 3 vulnerabilidades (fast-copy moderate, xlsx high, zod high), após remoção do SDK antigo. SheetJS oficial segue previsto antes do parser na etapa 4; avaliar alcance e correção das demais antes do gate correspondente. Não foi feita atualização geral de dependências.
- Etapa 3 continua pendente. Ainda faltam integração completa, execução operacional, full e revisões finais. Nenhuma chamada paga efetuada nesta retomada.
