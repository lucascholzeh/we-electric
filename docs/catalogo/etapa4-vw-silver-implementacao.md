# VW e registro documental nativo — fechamento

Em 23/11/2026, o original Fox e sua extração foram integrados à rota documental compartilhada. [Contrato nativo](etapa4-documental-nativo-contrato.md), [campos e contexto](etapa4-vw-silver-contrato.md), [qualidade](etapa4-vw-silver-qualidade.md) e [parecer independente funcional/segurança](etapa4-documental-nativo-review.md).

A migration16 `20261123170109_catalogo_native_documentary.sql` foi aplicada somente no Supabase local, SHA `71db984c8f44cdc6f95432c82af14b299c183dc20084c2867d939178f4bc8779`. As 16 instaladas são imutáveis. A origem real em Bronze seleciona a prova nativa ou Firecrawl; o registro conserva os RPCs, as aprovações anteriores e decisões exclusivamente documentais.

O ensaio descartável passou oito gates em banco vazio e atualização de uma cópia da 15: papéis reais, bytes privados, dados Fiat preexistentes, concorrência, autoridade atual, lease, hashes, ordinal e predecessor. Evidência em `.catalogo-local/vw-silver/verification-*.json` (última PASS). O principal permaneceu somente leitura durante esse ensaio.

Focais:84 testes e78 de regressão Toyota PASS; lint/sintaxe14 arquivos PASS. Full23/11T18:20:26.451Z PASS:1374/8skipcoletor,81backend,56frontend+build,243Harness. Coletor sem vulnerabilidades; avisos antigos de backend/frontend inalterados. As correções de protocolo do candidato e leitura com papel de revisor foram verificadas antes da aplicação.

Operação principal PASS em `.catalogo-local/vw-silver-principal/verification.json`: um manifesto, um lote, um candidato e uma revisão com64decisões defer. Cadastro, staging e revisão repetidos sem duplicação; checker sem escrita. Candidato `52b42d25-f4cd-4806-8da7-c0fb7cc44103`. O operador reaproveita o fluxo já revisado da Fiat, trocando apenas o perfil VW.

Estado após a operação:37artefatos/objetos,5229candidatos,13lotes,20reviews/1277campos,3manifestos,4veículos/32observações e zero Gold. Estado pago inalterado4/1000; nenhuma nova aquisição ou extração nesta persistência. Ano-modelo, acabamento, mercado e propulsão canônica continuam pendentes. A Etapa4 completa e as etapas seguintes ainda não estão declaradas concluídas.
