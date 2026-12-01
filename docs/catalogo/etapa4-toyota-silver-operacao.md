# Toyota Silver — operador principal preparado
Operador local: `.catalogo-local/toyota-silver-principal.mjs`; comandos `baseline`, `run`, `inspect`.
Preparação somente: nenhuma execução no banco, migration, rede, parser ou crédito nesta etapa.
Após os gates, `baseline` exige 13 migrations instaladas e captura o hash atual do arquivo 14; comparar separadamente com o hash aprovado pelo verificador antes da aplicação manual.
`run` exige upgrade 13→14, preserva cada linha anterior e usa apenas CLI existente de candidatos/revisão com papéis locais.
Propostas explícitas: quatro identidades conjuntas MY26/BR e oito valores/contextos por versão; 121 campos documentais diferidos por candidato.
Provas exclusivas com sync e digest, IDs canônicos persistidos e replay idempotente; prova corrompida aborta sem reescrever baseline.
`inspect` exige +1 lote, +4 candidatos, +4 revisões, +516 decisões, +1 família, +4 veículos e +32 observações; 29 artefatos/objetos, gold e créditos preservados.
Execução principal e resultados reais dependem da revisão do operador, gates, baseline e aplicação manual posterior.

Adendo funcional (22/11/2026): formas da CLI, recuperação, snapshots e preservação de linhas conferidos estaticamente, sem novo bloqueador de código.
Descartável PASS: `verification-cycle1-1795365555731.json`, 12 gates; antes do upgrade, exigir checks finais e igualdade do hash 14 com o baseline.
Esta revisão não executou `baseline`, `run` ou `inspect` e não atesta resultados operacionais.
