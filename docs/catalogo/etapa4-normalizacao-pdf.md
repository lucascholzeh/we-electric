# Etapa 4 — normalização numérica dos PDFs

**Fechamento vigente:** incremento aprovado e instalado exclusivamente no principal
local, seis migrations. SQL final7 grupos PASS `2026-11-12T16:01:28.933Z`,
hash24ed...; full PASS780/8skip,81,56,243 em `2026-11-12T16:01:10.456Z`,
scanner189/sintaxe111/lint/build PASS, audit coletor0. Reviews finais funcional
e segurança PASS sem findings pendentes, incluindo o LOW corrigido/revisado.
Avisos preexistentes backend/frontend preservados; opt-in SQL tem prova separada.

CLI real PASS `2026-11-12T16:04:43.971Z`: lote2026
`6fec8295-5995-4da2-9eab-c72d41ec6c70`, 968 candidatos percorridos sem perda
ou duplicação; lote2013 reutilizado com448. Defer/replay novo e replay da política
antiga PASS. Artifacts5/sources1/Storage5/usuários0/veículos0/observações0/gold0
preservados. Evidência `.catalogo-local/numeric-principal/verification.json` e
saídas adjacentes. Sem promoção real ou piloto publicado; total1416 é documental.
Etapa4 integral e etapas5–9 continuam pendentes. Notas de aplicação pendente abaixo
são históricas e não prevalecem sobre este fechamento.

Incremento delimitado pelo [contrato](etapa4-normalizacao-pdf-contrato.md). A política `inmetro-numeric-pdf-v1` registra exatamente 10 campos de 2013 e 19 de 2026; unidades, domínios, contexto conhecido, qualificadores e localizadores permanecem literais. A política anterior continua restrita aos quatro consumos de 2013 e ao limite de 32 decisões; a nova aceita 33. O CLI mostra layout e políticas e exige a versão explícita na proposta.

A migration `20261112124853_catalogo_numeric_pdf.sql`, criada previamente pela CLI local fixada, amplia somente a revisão privada. Os helpers validam contrato aprovado, hash do descritor, original e resultado canônico; calculam o domínio no servidor e verificam contexto e evidência exata. Os cinco arquivos de migrations instaladas não foram alterados. **A migration nova não foi aplicada ao principal.**

## Evidência de implementação

- `node node_modules/vitest/vitest.mjs run src/catalogo/candidates src/catalogo/runtime.test.js src/catalogo/silverReviewRepository.test.js scripts/catalogo-proposal.test.js scripts/catalogo-local.test.js`: **169 testes PASS**, 2026-11-12, 10:13 BRT. Inclui 29 campos, decimais exatos, zeros com sinal, negativos, marcadores, ausência, equivalentes e separação por domínio.
- Lint focado do delta: **PASS (exit 0)** após correção de declaração duplicada no verificador; evidência consolidada pelo coordenador no gate final.
- `node scripts/verify-catalogo-numeric-pdf.mjs`: **PASS final**, `2026-11-12T16:01:28.933Z`, sessão `46156`, exit 0, sete grupos completos. Relatório `.catalogo-local/numeric-pdf/verification.json`, hash SQL final `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`. Bancos novos e upgrade das cinco migrations instaladas; acessos operacionais usam os papéis locais de ingestão/revisão, sem fallback administrativo. Administração só cria/semeia/remove os bancos descartáveis. Storage real é somente leitura; complementos sintéticos ficam em memória.
- Rodada intermediária completa **PASS**, `2026-11-12T13:12:28.470Z`, hash SQL `15b686cbcd1c050573d34c04927a55b0681df49a41994ae1044ad713e1b85e72`: instalação vazia, upgrade e replay antigo com mesmos IDs, 29 campos com identidade explicitamente sintética, permissões/append-only, corrupção de descritor/layout/domínio/contexto/localizador, rollback, matriz numérica e comparação/correção/conflito/resolução.
- Fontes reais reutilizadas: filho 2013 `0e1a609c-6443-420a-9e67-f9845a3c4247` → **448 candidatos**; filho 2026 `e725e444-4337-49d2-9d8c-2df07891cbf2` → **968 candidatos**, total declarado **976**, discrepância preservada. Nenhuma das oito linhas foi inventada.

## Rodada final e limites

O hash SQL final de implementação é `24ed3a48e2a21ff2a3f5c4ecd03a8e6c396ccf069df186872df97f071aeb4985`, com guardas adicionais para campos obrigatórios nulos/omitidos. A rodada final passou instalação vazia, upgrade/replay, staging real 2026 e promoção dos 29 campos em dois grupos. Passaram também 33 decisões de defer na linha 2026, rejeição do limite 34/limite antigo 32, evidência exata, unidades/domínios incompatíveis, contexto conhecido imutável, campos de fonte nulos/omitidos, matriz numérica e comparação/correção/conflito/resolução. O relatório JSON vigente comprova esse hash final, substituindo a evidência intermediária.

O novo ciclo autorizado pelo usuário corrigiu somente o verificador. O teste G/D preserva a leitura real E/E100 como missing/invalid, prepara primeiro a proposta documental válida e fornece suas `pendingEvidence` ao aplicar a variante `fuel=electricity`. Host e SQL rejeitam com `SILVER_CONTEXT_INCOMPATIBLE`; contagens de evidências, reviews, campos de review, observações e contextos permanecem idênticas após rollback. Os eventos sintéticos também passaram a manter `value=null` nas leituras não parsed e a preservar o valor da proposta antes de adulterar atributos da fonte, permitindo que os casos nulos/omitidos alcancem o guard SQL. SQL e host não foram alterados nesse ciclo.

Correções durante implementação: o gerador inicialmente interpretou `$'` como substituição especial JavaScript (corrigido com callback literal); o primeiro guard SQL comparava o rótulo bronze `Tabela Ano 2026` ao item de edição `2026` (a política nova agora exige o item/localizador aprovado, conservando a regra antiga); o verificador ganhou agrupamento por candidato, sem cache operacional que evite a revalidação de bytes. Essas execuções são depuração de implementação, não reviews independentes aprovados.

As execuções descartáveis concluídas ou interrompidas preservaram contagens, migrations e papéis do principal e removeram os bancos temporários. A promoção dos 29 campos usa evidência externa de identidade **sintética**; eventos lexicais sem correspondência com bytes reais são semeados apenas pelo administrador no banco descartável e identificados separadamente. Nenhuma promoção real, publicação gold, pesquisa, download, parser, build de container ou chamada paga foi executada.

Consolidação anterior pelo coordenador: Harness full **PASS** `2026-11-12T13:16:05.067Z`, coletor777/8skip, backend81, frontend56, Harness243; scanner/lint/build PASS, audit produção coletor0. Avisos preexistentes backend/frontend preservados. Review funcional independente do host **PASS** com93 testes; segurança do delta **PASS**, sem CRITICAL/HIGH, com recomendação LOW para o helper de autoria de migration. Relatórios `etapa4-normalizacao-pdf-review.md` e `etapa4-normalizacao-pdf-security.md`. A consolidação do gate após os ajustes finais do verificador — novo full e recheck independente focal — fica a cargo do coordenador; ainda não é comprovada por este relatório. Identidade real/ano-modelo, XLSX com vínculo ao original, OCR, fabricantes, restante da etapa 4, piloto50 e etapas5–9 permanecem pendentes.
