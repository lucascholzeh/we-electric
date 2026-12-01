# Etapa 5 — aceite local

**PASS em25/11/2026.** Consolidação rastreável, revisões imutáveis, publicação
atômica, reversão, leituras filtradas e avaliação temporal implementadas conforme
o [contrato](etapa5-gold-contrato.md). Migration18 aplicada somente no Supabase
local; SHA `0e22a5bd127d39b380b09bd1244c3116216bfa9584358626220ffeeb9c5de74a`.

O ensaio descartável passou20grupos, incluindo clean18/upgrade17,32ligações
individuais, correções causais com UUID invertido, conflitos/resolução/nova
divergência, rollback entre valores diferentes, CAS/ABA, retries, papéis reais,
revogação e corridas com revisão Silver/revogação. Prova privada
`.catalogo-local/gold/verification-2026-11-25T11-41-23-096Z-598cf469.json`.
As fixtures de histórico sintético foram semeadas pelo owner somente no
descartável, com funções Gold inalteradas; não representam revisão Toyota real
nem evidência documental nova. O caso real4/32 foi conferido separadamente.

Revisões [funcional](etapa5-gold-review.md) e
[segurança](etapa5-gold-seguranca.md) encerraram os achados. Full
`2026-11-25T11:44:26.165Z` PASS:1458/8skip coletor,81 backend,56 frontend+build,
243 Harness. Coletor sem vulnerabilidades; avisos preexistentes dos demais apps
permanecem registrados. Provas de banco acima complementam o full.

## Publicação real

- Revisão `73c4e4d6-0228-4d99-a506-ff03c39b8871`, digest
  `03eec4433b35b6a200350a27192dc84ce587b3b301842ca8870f2273ffe27252`.
- Evento `f509c78d-dea1-4d11-bc9b-cd2ed2540237`; primeira ativação local.
- Build `we-electric-piloto-local-v1`; publicação
  `we-electric-piloto-local-publicacao-v1`. Operações realizadas pelos comandos
  reais `gold-build`, `gold-validate`, `gold-activate` e `gold-show`.
-18migrations, uma revisão publicada, quatro veículos e32valores confirmados.
  Matriz independente confirma IDs, valores, contextos e localizadores.
-66tabelas anteriores preservadas por hashes; papéis, senhas e associações
  anteriores preservados. Somente o publisher local restrito foi acrescentado,
  por `node scripts/provision-catalogo-local.mjs --publisher`.

Provas privadas: `.catalogo-local/gold-principal-verification.json` e
`.catalogo-local/gold-principal-roles-and-read.json`. Documentos e usuários
anteriores preservados; nenhuma coleta, crédito Firecrawl ou gravação remota.

Preço e linha comercial atuais continuam sem evidência publicável. A política
temporal foi testada com relógio fixo no avaliador privado; a Silver instalada
ainda não autoriza promover preços. Não se declara piloto50 nem elegibilidade
para cálculos/Match. A próxima etapa é a API v2 e compatibilidade v1.
