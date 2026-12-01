# Revisão funcional independente BYD silver

19/11/2026 — **PASS**, sem findings CRITICAL/IMPORTANT no escopo delimitado.

Escopo: contrato fechado, checkpoint, adaptador BYD, integração de staging/review/runtime/CLI, migration 13 e aceites do verificador. Checklists locais `orchestrator`/`pr-review`. Sem repetir a auditoria dos 310 valores/coordenadas ou a revisão ampla de segurança SQL.

- O host seleciona mapas pinados pela cadeia PDF original → extração, confere bytes, UTF-8, envelope, descriptor, fingerprints e referências; não aceita mapa/regra do operador.
- A saída mantém três candidatos e 90/110/110 campos, identidade/ano/propulsão/subject nulos, estados pendentes, `defer_only` e domínio nulo. Divergência de layout ou campo recusa o lote inteiro.
- Staging usa identidade determinística, candidato completo pinado, lease revalidado e transação única; o segundo candidato King não pode ficar parcialmente gravado.
- BYD admite apenas defer/reject com motivo e identidade nula, até 110 decisões; o SQL restringe Dolphin às suas 90 chaves. Chevrolet conserva limite 64 e política distinta.
- Checker/aplicador verificam cadeia, fonte, candidato e head. A correção `Object.hasOwn` rejeita chaves herdadas. Original, extração e lote têm seus runs conferidos antes do reuso de revisão.
- Reuso conserva IDs e requisição; alteração da mesma chave gera conflito. Falha tardia nas 110 decisões reverte toda a revisão. Não há criação de identidade, observação ou publicação nesse ramo.
- Os entrypoints existentes enfileiram/processam BYD e expõem somente sua política e zero campos promovíveis em `candidate-show`; os testes cobrem enqueue, worker, checker e apply.

Evidência lida: `.catalogo-local/byd-silver/verification.json`, **PASS**, `2026-11-19T18:35:56.661Z`, 11 gates, três candidatos, 90/110/110 campos e 310 decisões; principal preservado, bancos descartáveis removidos, downloads/parser/pago/chamadas proibidas iguais a zero.
O verificador lido cobre instalação limpa/upgrade12, concorrência/reuso, falhas tardias, SQL divergente, política cruzada, duplicatas/chaves herdadas, stale head, lease/cancelamento/termos e regressões históricas. Inclui os novos negativos dos três runs de criação no checker e SQL.
SHA13 medido por leitura: `8e420025a46fb519f431e12e9f8a4272b6811f8471b0baae7592ccd4195dd544`. SHA12 permanece `152829e13901b07605331fe55b55f43f25b77f2d1f8ede3774060884d2334275`.
185 testes focados/7 arquivos PASS foram informados pela sessão principal; não executados pelo revisor. Nenhum teste, DB, rede, parser ou chamada paga foi executado nesta revisão.

Gate funcional liberado para aplicação local sequencial da migration 13 após os demais gates. Full, segurança e operação principal permanecem independentes; execução principal NOT VERIFIED neste relatório.

Preop do operador `.catalogo-local/byd-silver-principal.mjs`: **PASS**, sem bloqueador funcional. Conferidos whitelist CLI/ambiente, owner somente leitura, SHA13 fixo, baseline12/29/5217/8 revisões/119 decisões e preservação histórica/paga.
Asserções de papéis, listagem e envelopes correspondem às APIs reais; staging recupera tarefa concluída sem prova local e review recupera commit pela mesma proposta/chave. Checker somente leitura, repetição/reuso e acréscimo exato de 2 lotes/3 candidatos/3 revisões/310 decisões são conferidos.
Revisão apenas estática, sem testes/DB/rede; operação principal continua NOT VERIFIED. Full1144 PASS informado pela sessão principal.
