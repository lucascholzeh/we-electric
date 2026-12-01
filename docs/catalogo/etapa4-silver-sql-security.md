# Etapa 4 — revisão independente de segurança SQL Silver

2026-11-06. **PASS de segurança do recorte SQL após um ciclo de correção e recheck focal; zero achado HIGH/CRITICAL aberto.** Escopo: migration `20261107013523_catalogo_silver_candidates.sql`, contrato/interface Silver e quatro migrations anteriores. Não é aprovação de runtime JS, gate integrado, etapa 4 integral, gold, piloto ou aplicação no banco principal.

Revisão por leitura direta da migration nova, inclusive arquivo ainda não rastreado. Aplicadas as instruções RTK, Security, Supabase e Postgres. Nenhuma implementação SQL, escrita em banco, aquisição, parser, build ou Harness full foi executada pelo revisor. O gate HTML fechado não foi repetido.

## Achados da rodada 1

As linhas abaixo referem-se à versão lida antes das correções; nomes de função e condições identificam o trecho mesmo após deslocamento.

| ID | Severidade / classe | Local | Vetor e impacto | Correção e prova esperada |
|---|---|---|---|---|
| SQL-S1 | MEDIUM, validação/indisponibilidade funcional | `silver_check_evidence`, linhas 219–224 | O parâmetro `forbidden_artifact` é NULL por padrão. O predicado `a.parent_id IS DISTINCT FROM forbidden_artifact` rejeita um original legítimo cujo pai também é NULL. A coleta inicial das evidências passa por esse caminho antes da promoção. Complemento técnico original válido não pode ser utilizado. | Aplicar a exclusão somente quando o parâmetro proibido existir. Testar evidência complementar de original sem pai e manter recusas de evidência legada/inexistente. |
| SQL-S2 | HIGH, integridade de decisão / CWE-841 | `apply_silver_review`, escolha de contexto e conjunto `compared`, linhas 449–483 | O código escolhe um contexto semântico pelo menor UUID e compara apenas observações com esse `context_id`. A foundation permite contextos duplicados e INSERT direto de contextos continua disponível. Observações em outro UUID semanticamente igual ficam invisíveis ao conjunto de comparação; um valor divergente pode receber `confirmed` sem conflito. O contrato exige comparação semântica, inclusive preservando contextos históricos. | Construir o conjunto de todos os contextos completos equivalentes e comparar suas observações sob o lock de subject. Preservar contexto exato de `supersedes_id`. Testar dois UUIDs equivalentes com observação no UUID não escolhido, conflito divergente e resolução do conjunto inteiro. |
| SQL-S3 | HIGH, autoridade de evidência / CWE-20 | `silver_check_evidence` linhas 220–223; validações de modelYear/contexto linhas 333–337 e 409–413 | A exclusão de documento proibido verifica apenas artefato e pai imediato. Um derivado neto do mesmo PDF pode passar como complemento de ano-modelo/ciclo; `is_technical_evidence` percorre ancestrais, mas exclui somente legado. O caminho novo promete exigir complemento externo ao documento que não demonstra esses atributos. | Rejeitar qualquer evidência cuja linhagem contenha o original proibido. Testar derivado neto do mesmo PDF e complemento externo legítimo, sem inventar identidade real. |
| SQL-S4 | MEDIUM, auditoria / CWE-20 | `apply_silver_review`, linhas 329–331 | `identity.reason` está entre as chaves obrigatórias, mas JSON null produz SQL NULL; `length(btrim(...)) NOT BETWEEN` não entra no IF. Uma promoção pode registrar identidade sem justificativa de associação, apesar da exigência do contrato. | Exigir tipo string e motivo não vazio com verificação que rejeite NULL. Testar JSON null, vazio e tipo incorreto, comprovando zero revisão/identidade/observação parcial. |

Todos os achados foram enviados ao implementador e coordenador antes do fechamento desta rodada. O BLOCK inicial foi retirado após o recheck abaixo. A tabela conserva o histórico dos problemas corrigidos; nenhum desses itens permanece aberto.

## Recheck focal e testes recebidos

O implementador informou execução PASS de `node scripts/verify-catalogo-silver-sql.mjs` em `2026-11-07T01:46:04.151Z`, com 10 grupos em bancos descartáveis vazio e upgrade. O revisor leu diretamente o verificador e o delta da migration; não reexecutou o banco nem atribui a si a execução informada pelo implementador.

- **SQL-S1 resolvido:** a exclusão por artefato só ocorre com parâmetro não nulo. A fixture usa complemento original sem pai em uma promoção bem-sucedida.
- **SQL-S2 resolvido:** `context_ids` reúne todos os contextos completos semanticamente equivalentes; o conjunto comparado usa `ANY(context_ids)`. Correção mantém `prior.context_id`. A regressão cria UUID mínimo vazio, confirma que ele é escolhido e que a observação divergente encontra a medição no outro UUID, produzindo conflito; resolução inclui os dois IDs.
- **SQL-S3 resolvido:** CTE recursiva recusa qualquer ancestral igual ao original proibido. A fixture comprova recusa do neto do PDF como evidência de ano-modelo e de ciclo.
- **SQL-S4 resolvido:** o motivo de identidade exige string e comprimento com `IS DISTINCT FROM true`. JSON null é recusado. Tipos dos atributos de identidade também são verificados explicitamente.

O verificador ainda prova o bypass de ingest anterior à migration e sua recusa posterior, escrita direta bloqueada, RLS de observação mesmo com grant temporário, login sem elevação por RESET ROLE/SET ROLE, staging concorrente, reconstrução integral, retry de revisão, proposta obsoleta, preservação de baseline/IDs e linhas anteriores, rollback após a primeira observação, actor do login, contexto desconhecido separado, identidade resolvida imutável, fonte revogada e lease que expira esperando lock. Asserções finais preservam quatro migrations no principal, hashes das migrations antigas e remoção dos bancos/papéis temporários. Não há chamadas externas no verificador.

Hashes do código no recheck:

- Migration: SHA-256 `ef6e1f6c907d37a9d30fbafba4822df43568e6152a5b78138d8e7e79e204d255`.
- Verificador: SHA-256 `23354906eb7fd1a1e19548d002eb7a1702a6918f85acecc4b65bba908a2f14e9`.

## Fronteiras verificadas por leitura

- As quatro tabelas novas habilitam RLS, revogam escrita direta, concedem somente leitura a ingest/reviewer e recebem trigger append-only. FKs novas usam RESTRICT; ordinal e chave de candidato têm unicidade por lote.
- As duas entradas de escrita ficam no schema privado `catalogo_ops`, com `SECURITY DEFINER`, `search_path=''`, grants explícitos e autorização por associação do `session_user` ao papel dedicado. Funções auxiliares não recebem EXECUTE operacional. A SQL dinâmica existente usa apenas lista estática de relações.
- Actor e timestamps de revisão vêm do banco. Não há parâmetros de actor nem owner vindos da proposta. A função de revisão verifica idempotência antes da cabeça esperada, preservando retry após perda da resposta.
- As políticas ALL antigas são removidas dos objetos de identidade/observação afetados. INSERT de observações é revogado; inserts diretos de identidades ficam pendentes e UPDATE direto é retirado. A migration não reescreve linhas legadas, mapas ou gold.
- Staging valida task/attempt/run/token/payload com predicado que rejeita NULL, usa `clock_timestamp()` e revalida lease depois de espera e antes do retorno. Fonte é bloqueada pelo mecanismo existente; lote serializa pela chave. A revisão bloqueia candidato e subjects em ordem determinística, além de fontes das evidências/ancestrais.
- Uma chamada não faz commits intermediários nem captura exceção para continuar parcialmente. Evidência, resolução de identidade, revisão e observações participam da mesma transação. Isso ainda exige prova real de rollback e concorrência.
- Limite de request e cardinalidades, campos de normalização permitidos, decimal string positivo, separação dos quatro campos e proibição de marcador não resolvido estão presentes. O host continua responsável por bytes/envelope/descritor e semântica dos localizadores; SQL não lê Storage.

## Evidência e limites

Secret scan focado inicial → exit 0, dois arquivos sem credenciais. Repetido após as alterações para migration, `scripts/verify-catalogo-silver-sql.mjs`, interface e este relatório → exit 0, quatro arquivos sem credenciais. Não há dependência nova nesta superfície SQL; XSS, CSRF, SSRF, shell e rotas HTTP não se aplicam à migration revisada.

**Limite do PASS:** o verificador SQL não representa a matriz contratual inteira. A prova real offline de 448 candidatos/Storage, runtime JS, propostas concorrentes de revisão, timeout de lock e demais casos da matriz integrada continuam sob o gate do coordenador. A execução informada acima não foi reinterpretada como cobertura desses cenários. As funções agora recusam `statement_timeout` desabilitado ou superior a 60 s, além de limitar espera de locks a 10 s; a transação chamadora configura os dois antes da chamada. Runtime JS ainda fora desta revisão.

Referências primárias consultadas: [Supabase Database functions](https://supabase.com/docs/guides/database/functions) para SECURITY DEFINER e grants e [PostgreSQL 17 RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) para políticas permissivas, owner e default deny. [Changelog Supabase](https://supabase.com/changelog) consultado; endpoint `.md` devolveu conteúdo não suportado pela ferramenta, usado HTML oficial. Nenhuma mudança anunciada de CLI/Flutter foi incorporada nesta revisão SQL.
