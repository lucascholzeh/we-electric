# Matriz requisito → verificação

Atualização vigente17/11/2026: ponte HTML offline Firecrawl aprovada e instalada;
full946/8skip+81+56+243 PASS, reviews independentes PASS e integração18checks.
Operação real e repetição reused PASS13:23:46.757Z, 10.197nós/482links duráveis,
20artefatos/objetos e dez migrations. Incremento de R08/R09 sem promoção semântica:
5.215candidatos e zero veículos/gold, R09–R12 continuam parciais. Créditos1/1000,
restante999, nenhuma chamada nova. Ver `etapa4-firecrawl-html-implementacao.md`.

Histórico12/11/2026: incrementos PDF e depósito privado XLSX aprovados e
instalados localmente. R09–R12:10+19 campos PDF e3.799 candidatos XLSX duráveis
com28 campos preservados, procedência incompleta explícita e política defer/reject.
SQL final XLSX8grupos PASS18:35:58.497Z, full807/8skip e reviews finais PASS;
operação principal PASS18:58:33.571Z, sete migrations e5.215 ocorrências documentais.
Detalhes em `etapa4-xlsx-deposito.md` e `etapa4-normalizacao-pdf.md`. Sem veículo
ou ano-modelo inferido. Esses requisitos continuam **parciais no plano integral**;
fontes/atributos e identidade restantes impedem aprovar etapa4 inteira ou piloto50.

Estado inicial: todos os casos abaixo pendentes, exceto a baseline registrada em `execucao.md`. Nomes de arquivos futuros são alvos de implementação, não evidência de testes executados.

Estado atualizado: **R00, R01 e R02 aprovados**. Full independente ciclo2 `2026-10-28T02:43:12.463Z` PASS (81/56/95/243), reviewer e segurança APPROVE. R01 coberto por guards/testes antes dos clientes; R02 por parsers sem chaves, zero tabelas públicas antes/depois do boot HTTP e bind real Docker/API/Vite em loopback. Evidências/comandos em `execucao.md`; demais requisitos continuam pendentes.

Atualização etapa2: **R03 e R04 aprovados**, full independente ciclo2 `2026-10-28T13:59:37.192Z` PASS (81/56/111/243), reviewer Sol APPROVE, segurança Sol PASS e qualidade de dados Astra APPROVE. R03: migration real e fixtures vazia/legada, FKs/ciclos, colisões, raw/precisão, replay e preservação integral de auth/perfis. R04: papéis privados/gold somente leitura, funções/schemas e Storage real CRUD sob políticas amplas. Payload adicional em `.catalogo-local/evidence/etapa2-independent-proof.*`; detalhes e limites em `execucao.md`. **R05–R25 permanecem pendentes.**

| ID | Etapa | Requisito | Verificação prevista |
|---|---|---|---|
| R00 | 0 | Baseline e contratos documentados | Harness full; mapa `contratos-legados.md`; auditoria de dependências. |
| R01 | 1 | Isolamento DB/Storage antes de conectar | Testes config/Pool: host remoto, URL alternativa, query host, credenciais ausentes, nenhum socket aberto em rejeição. |
| R02 | 1 | Parser sem chaves; DDL explícito; loopback | Imports sem env; boot sem CREATE; inspeção portas Docker/API/Vite. |
| R03 | 2 | Schemas e identidades preservadas | Integração DB vazio/legado, mesma ID numérica em origens distintas; FKs e usuários/perfis. |
| R04 | 2 | Bronze/silver/controle/Storage privados | SQL como anon/authenticated/API; bucket privado, sem leitura indevida. |
| R05 | 3 | Aquisição idempotente e retomável | **PASS direto (03/11)**: integração real 27 casos; identidade run/tarefa/fonte/URL/contexto, SHA, lease, intent e recuperação. Revisões em `etapa3-review-direto.md` / `etapa3-security-direto.md`. |
| R06 | 3 | Teto pago e timeout incerto | **PASS no perfil hospedado v2 fechado**, conforme adendo usuário teto1.000 e navegação remota do fornecedor aceita. C44+B38+originais27 SQL/Storage PASS; full895/8skip, duas revisões PASS, novos focais364 após2testesA adicionais. B/C instaladas somente local (principal9); canário real PASS18:19:46.365Z: um POST, replay íntegro, revisão individual1crédito, finish idempotente e nova execução processed0. Ledger comprometido1/restante999. Timeout/restart/incerteza cobertos por transporte falso com SQL real; sem claim de recibo universal/TTL/ZDR. Detalhes `etapa3-canario-operacao.md`, `etapa3-coordenador-implementacao.md`. Não aprova fontes/formatos adicionais ou etapa4 inteira. |
| R07 | 3 | SSRF e limites | **PASS direto (03/11)**: testes HTTP de IP/redirect/DNS/socket, HTTPS/allowlist, 50MiB e prazo; revisão independente. Não comprova controles da navegação remota do fornecedor pago. |
| R08 | 4 | Parser isolado | **PASS técnico Etapa 4, 24/11**: XLSX/PDF/HTML reais isolados e reproduzíveis; probes Docker de rede/segredos/workspace, RO, CPU/memória, prazo/saída e diagnósticos negativos aprovados. OCR condicional não acionado: nenhuma página necessária sem texto identificada no recorte aceito; OCR não implementado. [Aceite integrado, comandos e limites](etapa4-aceite-integrado.md). |
| R09 | 4 | INMETRO reproduzível | **PASS técnico Etapa 4, 24/11**: quatro XLSX/106.432 células/3.799 candidatos e dois PDFs/1.416 candidatos, cabeçalhos/abas/sentinelas, reuso, revisão e replay offline comprovados. XLSX continua com procedência incompleta e somente defer/reject; não equivale a identidade ou ficha confirmada. [Aceite integrado](etapa4-aceite-integrado.md) · [Depósito XLSX](etapa4-xlsx-deposito.md) · [Normalização PDF](etapa4-normalizacao-pdf.md). |
| R10 | 4 | Identificação sem suposições | **PASS técnico Etapa 4, 24/11**: versões próximas permanecem distintas; Uno/Fox sem ano comprovado ficam pendentes; quatro identidades Toyota e32 observações reais preservadas. Fixture evidenciada MY2014 aceita pelo host+SQL, com rejeição de fabricação2014/ano-modelo2015 e prova de outra variante; não conta no piloto. [Aceite integrado e prova específica pré-2015](etapa4-aceite-integrado.md) · [Qualidade Toyota](etapa4-toyota-silver-qualidade.md). |
| R11 | 4 | Unidades e contextos | **PASS técnico Etapa 4, 24/11**: 10+19 campos PDF e fixtures reais de fabricantes preservam unidades, combustíveis, componentes e ciclos; contextos desconhecidos/incompatíveis não autorizam equivalência, km/le não vira km/kWh e motores não são somados. Cobertura documental/numérica continua explícita por política, sem completar ausências. [Aceite integrado](etapa4-aceite-integrado.md) · [BYD](etapa4-byd-silver-qualidade.md) · [Toyota](etapa4-toyota-silver-qualidade.md). |
| R12 | 4–5 | Conflito/ausência/correção | **PASS técnico Etapas4–5,25/11**: revisão append-only e causal, ausência parcial preserva confirmado, conflito/resolução/nova divergência, correção, replay e rollback histórico exercitados. Fixture sintética usa Gold inalterado no descartável; matriz real4/32 conferida separadamente. [Aceite4](etapa4-aceite-integrado.md) · [Aceite5](etapa5-gold-aceite.md). |
| R13 | 5 | Publicação atômica rastreável | **PASS local,25/11**:20grupos de integração, CAS por evento/ABA/retries, falha parcial, concorrência com Silver/revogação, rollback com valores diferentes e leituras temporais.18migrations,4veículos/32valores publicados;32evidências individuais,66tabelas e credenciais anteriores preservadas. [Aceite5](etapa5-gold-aceite.md). |
| R14 | 5–6 | Vigência sem publicação | **PASS local**: relógio fixo30d/vencimento/mêsSãoPaulo, leitores reavaliam sem release; snapshots HTTP usam expiração Gold. Sem preço real promovido. [Aceites5](etapa5-gold-aceite.md) e [6](etapa6-api-aceite.md). |
| R15 | 6 | API completa e estável | **PASS local25/11**: cinco endpoints, Zod/404/409/cursor,50/100,2.201identidades sintéticas;39HTTP em banco e7no aplicativo real. [Aceite6](etapa6-api-aceite.md). |
| R16 | 6 | Snapshot e GET somente leitura | **PASS local25/11**: publicação entre requisições, cursor sem revisão explícita mantém snapshot, todos endpoints aceitam revisão; hashes iguais e zero chamada externa.75tabelas reais preservadas. [Aceite6](etapa6-api-aceite.md). |
| R17 | 6 | V1 sem truncamento/colisões | **PASS local25/11**:1.201fichas sem truncamento; aliases por namespace, UUIDs canônicos, desconhecido/ambíguo explícitos, sem coleta legada. [Aceite6](etapa6-api-aceite.md). |
| R18 | 7 | Calculadora dimensional | **PASS** unitários numéricos/contextuais e browser ICE/BEV/PHEV; [aceite e limites](etapa7-aceite.md). |
| R19 | 7 | Match estrito | **PASS** elegibilidade/paginação/revisão/famílias e browser 0/1/2 sem preenchimento; [aceite](etapa7-aceite.md). |
| R20 | 7 | Comparação parcial/contextual | **PASS** unitários e browser: métricas incompatíveis sem vencedor, estados e fichas reais parciais; [aceite](etapa7-aceite.md). |
| R21 | 7 | Fluxos reais responsivos | **PASS** 14 jornadas em375×812/1280×800, dados reais parciais e fixtures sintéticas distintas; [prova browser](etapa7-browser.md). |
| R22 | 8 | Piloto real 50 versões/anos | Manifesto 20 ICE(≥10 pré2015)/15BEV/5HEV/5PHEV/5MHEV; evidência de identidade; cobertura/exclusões. |
| R23 | 8 | Revisão amostral independente | 20 estratificados, todos os campos prioritários publicados, discrepâncias registradas. |
| R24 | 8 | Transferência íntegra local | Segundo destino isolado, reconciliar contagens/FKs/hashes; replay/retomada/rollback; sem PII/segredos. |
| R25 | 9 | Entrega auditada | Harness full + evidências adicionais + reviewer/security-reviewer/delivery; sem HIGH/CRITICAL relacionado. |

Atualização operacional R09–R12 em `2026-11-10T02:43:00.504Z`: migration silver instalada no principal local; CLI real staging448/paginação/reuso/check/defer/replay PASS, contagens externas ao staging preservadas. Evidências em `etapa4-silver.md` e `.catalogo-local/silver-principal/verification.json`. Estes requisitos continuam parciais quanto à cobertura integral/identidade real; não promovidos a PASS integral.

Atualização19/11: a falta de insumo fabricante utilizável foi superada pela
autorização declarada em17/11 e aquisições reais. Chevrolet:2candidatos/119campos
documentais revisados em silver. BYD:2originais e extrações isoladas preservados,
495itens e contrato de3candidatos/310campos; host175testesPASS, SQL13pendente.
Toyota: resposta preservada e cobrança1reconciliada, ponte PDF offline com31gates,
reviews e fullPASS1098/8skip; operação real12páginas/4121itens e reuso mesmosIDs.
Principal12migrations/29artefatos/5217candidatos/zero veículos ou gold. R09–R12
seguem parciais; identidade, outros fabricantes e cobertura integral continuam
pendentes. Evidências vigentes: `retomada.md`, `etapa4-fabricante-silver.md`,
`etapa4-byd-aquisicao.md` e `etapa4-firecrawl-pdf-operacao.md`. R13–R25 não foram
aprovados por essas verificações. Não repetir coleta ou gates já encerrados.

