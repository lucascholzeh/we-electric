# Fiat documental — implementação e verificação

## Fechamento em 23/11

Integração SQL10gates PASS (`.catalogo-local/fiat-silver/verification-1795450713711.json`), revisões independentes funcional/segurança/qualidade PASS e Harness full23/11T16:20:51.741Z PASS:1314/8skipcoletor,81backend,56frontend+build,243Harness. Auditoria do coletor sem vulnerabilidades; avisos legados dos outros apps inalterados.

Migration15 aplicada somente no principal local, SHA `6794a0c9431d49e4beae5ea3d0c5948bd0331221639b730c573bd5b578e7d74d`; quinze instaladas imutáveis. Operação real PASS em `.catalogo-local/fiat-silver-principal/verification.json`: dois manifestos, dois lotes, quatro candidatos e quatro revisões/268 decisões defer. Cadastro, staging e aplicação repetidos sem duplicação; checker sem escrita e tabelas anteriores preservadas.

Principal:35artefatos/objetos,5228candidatos,12lotes,19reviews/1213campos,4veículos/32observações,zero gold. Nenhum parser, objeto, veículo, observação ou crédito novo nesta persistência; piloto permanece4/1000. O bloco Fiat está fechado; a Etapa4 completa permanece aberta. O restante abaixo registra o estado anterior à integração.

Referências normativas: [contrato dos campos](etapa4-fiat-silver-contrato.md), [qualidade](etapa4-fiat-silver-qualidade.md) e [desenho do registro privado](etapa4-documental-reuso-avaliacao.md). A persistência no principal está comprovada acima; Gold permanece vazio.

O adaptador puro `extraction/fiatPdf.js` produz dois candidatos de 67 campos por documento, preserva as 443 posições e identifica explicitamente o PDF como derivado. O fixture de testes reconstrói os resultados a partir dos mapas versionados e de metadados complementares, sem depender dos arquivos operacionais ignorados pelo Git. Identidade, ano, propulsão e domínio continuam nulos; os campos aceitam somente decisões documentais.

Validação focal executada pelo implementador e repetida pelo coordenador:

```text
cd we-electric-data
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/fiatPdf.test.js
53 testes PASS (repetição do coordenador, 23/11 09:33:39 local)
```

Sintaxe e ESLint dos três arquivos do incremento puro PASS. Não foram alteradas as imagens ou dependências dos parsers.

Integração host/CLI concluída em Sol High. A migration15 foi iniciada em Astra High e concluída em Astra Medium após a mudança solicitada pelo usuário. O registro é exclusivo de reviewer; ingestão reproduz o manifesto e não pode promover campos ou identidades. A migration15 foi criada pela CLI e aplicada localmente após os gates.

Os aceites de integração, banco vazio/upgrade, papéis reais, revisões independentes e full foram fechados antes da operação principal. O registro final comprova os dois manifestos, quatro candidatos, reuso e preservação das 14 migrations anteriores, dos 35 artefatos, de veículos/observações/Gold e da cobrança4/1000. Permanecem pendentes as demais fontes, a cobertura do piloto e as etapas seguintes do plano.
