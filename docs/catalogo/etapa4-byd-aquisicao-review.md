# Revisão independente do operador BYD

Data: 19/11/2026. Resultado pré-operação: **PASS**, sem findings funcionais CRITICAL/IMPORTANT ou de segurança CRITICAL/HIGH no escopo revisado.

Revisão combinada funcional e de segurança, limitada a `.catalogo-local/byd-technical-sheets.mjs`, ao cadastro BYD em `we-electric-data/src/catalogo/sources.json` e ao teste correspondente em `sources.test.js`. Foram aplicadas as checklists locais `pr-review` e `security`; dependências existentes foram lidas somente para conferir os contratos usados. Não houve alterações no banco, downloads, chamadas pagas ou execução de testes pelo revisor.

## Evidência da revisão

- As duas URLs são exatamente as fichas Dolphin e King registradas em `etapa4-byd-fontes.md`, no host já permitido `www.byd.com`. O operador não inclui os índices ou manuais, nem outro transporte. A revisão editorial `review2026-07-09` não vira ano-modelo.
- A autorização é registrada como declaração presencial relatada pelo usuário em 17/11, com `independentlyVerified: false`, escopo privado local e tipos documentais limitados. O operador não atualiza uma fonte existente com termos diferentes: falha na conferência.
- O proprietário conecta exclusivamente no endereço local constante, com `default_transaction_read_only=on`. Escritas de autorização usam reviewer; tarefas e artefatos usam ingest. O Storage usa exclusivamente o arquivo local dedicado e valida a URL e o bucket privado.
- Todas as relações estáticas do snapshot existem nas migrations versionadas, incluindo `silver.candidate_batches`, `silver.candidates`, `catalogo_ops.silver_reviews`, `catalogo_ops.silver_review_fields`, as tabelas pagas e `gold.active_revision`. Os nomes interpolados no SQL são constantes, sem entrada externa.
- O snapshot compara hashes das onze migrations instaladas e dos arquivos SQL, todo o estado pago, tabelas protegidas, originais e objetos preexistentes. A inspeção final também confere a quantidade exata de artefatos/objetos acrescentados. A sessão principal informou baseline real somente leitura aprovado com 23 artefatos/objetos, 5.217 candidatos e duas reservas reconciliadas de um crédito cada; o revisor não repetiu essa consulta.
- O payload de aquisição tem o formato exigido por `runtime.js`. A CLI recebe `acquire <runId> 2` e `extract <runId> 1`, em argumentos de `execFile`, sem shell. A saída esperada é `{success:true,data:...}`, compatível com a CLI existente.
- Enqueue usa chaves determinísticas e `maxAttempts: 1` tanto na aquisição quanto na extração. Reexecuções reutilizam as provas; tarefas em execução interrompida são recusadas, sem reclaim pelo operador. Falhas terminais não são reenviadas. O runtime continua processando o outro alvo quando uma aquisição falha normalmente; a extração registra a falha de um documento e segue para o outro.
- A extração usa o descritor aprovado e o runner PDF já existente, com Docker sem rede, sistema de arquivos somente leitura, usuário sem privilégios e limites de recursos. A inspeção valida os bytes armazenados, hashes, envelope canônico e vínculo pai/filho. Não há etapa de candidatos, silver ou gold neste operador.
- O ambiente filho remove credenciais e destinos herdados de banco, Supabase, Firecrawl e OpenAI antes de escolher `WE_ENV=local`. Erros emitidos pelo operador são códigos limitados, sem mensagem arbitrária ou credenciais.

## Validação e limites

`node --check .catalogo-local/byd-technical-sheets.mjs`: **PASS**. O revisor leu os testes de inventário; a sessão principal informou 104 testes focados aprovados, sem nova execução pelo revisor.

**NOT VERIFIED nesta revisão:** resposta atual dos dois servidores, bytes dos PDFs, sucesso da extração real e hashes após a operação. Esses itens são cobertos pelos comandos sequenciais `authorize`, `enqueue`, `acquire`, `extract` e `inspect`; `passed` na inspeção indica integridade, enquanto `complete` deve ser conferido separadamente para afirmar que ambos os documentos foram extraídos.

A operação deve permanecer sequencial e com as onze migrations congeladas até a inspeção terminar, pois o operador detecta qualquer mudança na lista ou no conteúdo dos arquivos SQL. Falhas devem ser reportadas com as provas preservadas, sem repetir downloads ou habilitar transporte pago.

## Findings

Nenhum finding acionável no escopo. A revisão não constitui aprovação da ponte PDF posterior nem de alterações fora dos três arquivos delimitados.

## Rechecagem limitada do novo run por falha de rede

Em 19/11/2026, revisão estática independente do delta de `.catalogo-local/byd-technical-sheets.mjs`: **PASS**, sem finding CRITICAL/IMPORTANT. A opção explícita `--network-recheck` exige a prova anterior incompleta, dois documentos com `acquisition_failed`/`DOWNLOAD_NETWORK` e nenhum artefato novo. Ela escolhe outro diretório de provas e chaves fixas distintas para os novos runs de aquisição/extração. Não altera tarefas anteriores, mantém uma tentativa por tarefa e as recusas de reclaim.

O snapshot passa a calcular hashes dos arquivos correspondentes às versões efetivamente instaladas; a comparação integral do histórico instalado continua presente. Isso permite preparar a migration PDF seguinte sem aplicá-la. A aplicação de qualquer migration durante esta operação continua incompatível com `preserved()` e deve aguardar a inspeção final.

O revisor não executou testes, processos do operador, consultas, downloads ou chamadas pagas nesta rechecagem. O `node --check` do delta foi informado como PASS pela sessão principal. A conectividade atual e o resultado do novo run permanecem NOT VERIFIED por este revisor.
