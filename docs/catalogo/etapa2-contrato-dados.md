# Etapa 2 — contrato mínimo de dados

Status: **parecer semântico, não gate**. Revisão local do plano aprovado, matriz, contratos legados e `init.sql`/`migrate.sql`; sem acesso ao banco, rede, produção ou `.env`. Não constitui validação de migrations, permissões ou R03/R04.

A proposta `bronze`/`silver`/`gold`/`catalogo_ops` é compatível com o plano, desde que preserve as distinções abaixo. São recomendações de representação e integridade dos requisitos existentes; não acrescentam critérios comerciais nem autorizam publicação do legado.

## Identidade e vínculos

- **Família, geração e versão são conceitos separados.** Usar identificador estável de família canônica para deduplicação; geração é um atributo ou entidade vinculada à família, não substitui a família. UUID do veículo identifica a combinação resolvida de versão, ano-modelo, motorização, transmissão e mercado. Ano de fabricação permanece distinto do ano-modelo; edição/publicação pertencem ao documento. A forma física pode ser tabelas relacionadas ou campos explícitos, sem exigir uma hierarquia adicional nesta etapa. Evidência: plano, linhas 26, 40 e 63.
- **Desconhecido não é igualdade.** Valores desconhecidos permanecem nulos/pendentes; não preencher com ano atual, cinco lugares, geração presumida, transmissão padrão ou nome derivado da primeira palavra. Não aplicar unicidade por nome normalizado, família textual ou chave com desconhecidos convertidos em sentinelas. Duas identidades parciais parecidas podem coexistir até resolução evidenciada. UUID e chave de importação asseguram idempotência sem presumir equivalência. Evidência: plano, linhas 26 e 45; contratos legados, linhas 23 e 26.
- **Mapa legado:** chave única `(origem, id_legado)`, origem restrita às tabelas suportadas e FK obrigatória ao UUID silver. Importar `cars:1` e `combustion_vehicles:1` como entradas distintas; compartilhar UUID somente após resolução justificada. A criação do mapa não depende de FK para tabelas públicas inexistentes no banco vazio. Evidência: `init.sql:59` e `init.sql:121` usam sequências independentes; plano, linha 26.
- **Identificadores externos precisam de escopo fiel à fonte.** `namespace` e identificador textual são obrigatórios, mas não presumir que todo código externo identifica exatamente uma versão/ano. Quando um código abranger mais de uma identidade, preservar o escopo na associação; uma unicidade global `(namespace, id)` não pode forçar fusão ou impedir anos distintos. `autodata_id` legado é contexto de importação, não comprovação universal da identidade (`migrate.sql:82`).
- **Confirmação é por afirmação.** Separar o estado de resolução da identidade do estado de cada observação. Um campo pode ser confirmado quando a evidência identifica inequivocamente seu sujeito e contexto, mesmo com outros campos ausentes. Isso não confirma geração/transmissão/ano desconhecidos nem permite atribuir a uma versão um dado válido apenas para a família. Manter pendente a associação ambígua. Completude não é confiança (plano, linha 26).

## Artefatos, observações e preços

- Bronze separa original, derivado e resposta; conserva SHA-256, fonte, referência privada de armazenamento, URL quando existente, edição, datas e condições de uso. Derivado aponta ao artefato de origem por FK; impedir autorreferência e ciclos de derivação. Mesmo conteúdo não deve apagar os diferentes contextos de aquisição. Planilha local sem original oficial continua com procedência incompleta (plano, linhas 24 e 32).
- Evidência aponta ao artefato e exige localizador não vazio e verificável: página/tabela/célula/trecho ou caminho equivalente de resposta estruturada. URL isolada, nome do fornecedor, horário de coleta ou `status = 'ok'` não comprovam um valor. Localizador para um snapshot legado comprova o que existia no sistema, não a verdade técnica do veículo.
- Observação preserva valor original, valor normalizado quando disponível, campo, unidade, ciclo, combustível, modo, cenário, estado e vínculo de evidência. Não confundir desconhecido com zero ou não aplicável. Contextos diferentes não constituem conflito automaticamente; contextos ausentes não autorizam comparação/conversão. Potência térmica/elétrica/combinada, autonomia elétrica/total e consumo por combustível/modo continuam separados (plano, linhas 41–47).
- Correção cria versão, referencia a anterior e registra motivo/evidência; não sobrescreve original nem faz uma extração parcial apagar confirmado. `supersedes` deve permanecer no mesmo sujeito/campo e contexto compatível; mudança real de sujeito/contexto exige associação ou correção explícita, sem apresentar métricas diferentes como substitutas. Impedir ciclos e exclusão em cascata que apague a cadeia auditável.
- **Preço pode ser observação contextualizada.** Não é necessária tabela independente para satisfazer o plano; caso exista, deve conservar a mesma rastreabilidade. Representar tipo (sugerido/FIPE/outro), valor, moeda, condição novo/usado, ano-modelo, combustível, referência mensal quando FIPE, vigência, verificação e vencimento quando aplicáveis. Nenhum timestamp de ingestão substitui vigência ou mês de referência. Preservar histórico; a validade corrente é avaliada pelo relógio e pelas regras já aprovadas, sem mudar revisão (plano, linhas 18 e 57).

## Baseline legado e publicação

Snapshots privados conservam os registros originais do catálogo e seus relacionamentos: marcas, veículos, especificações, preços e metadados existentes, com origem/ID e identificação da captura. Não copiar `usuarios`, `usuario_tipos_veiculo` ou `perfis_condutor`, nem criar dependência nova dessas tabelas. Preservar campos extras existentes no raw, sem executar o SQL legado como normalizador do snapshot.

Armadilhas comprovadas no SQL:

| Evidência | Consequência para a importação |
|---|---|
| `init.sql:63` restringe `combustivel` a elétrico/combustão/híbrido | Não discrimina gasolina/etanol/diesel, nem HEV/PHEV/MHEV. Conservar raw; não inferir taxonomia completa. |
| `init.sql:87` e `migrate.sql:8` usam `numero_lugares DEFAULT 5` | Cinco lugares pode ser default; não promover a confirmado. |
| `init.sql:89`–90 têm fonte textual e confiabilidade numérica | Não equivalem a evidência localizada nem confiança calibrada. |
| `init.sql:96`–100 registram preço e instante de gravação | Não comprovam preço sugerido vigente ou FIPE do mês correto. |
| `migrate.sql:43`–52 mantêm uma linha de metadados por carro/fonte | Metadados não fornecem histórico documental íntegro nem procedência por campo. |
| `migrate.sql:27` remove `potencia_cv` | Reaplicar esse script pode destruir informação; capturar o que existe sem interpretar a potência genérica como térmica/elétrica/combinada. |
| `migrate.sql:129` altera perfis | Não reutilizar esse script como migração da etapa 2; auth/perfis existentes ficam preservados. |

Gold seleciona observações com FKs que assegurem correspondência entre revisão, veículo e campo/contexto. Uma FK apenas para qualquer observação existente é insuficiente. Valores e estados publicados não podem ser um JSON sem vínculos rastreáveis. Revisão publicada e suas projeções são imutáveis; ponteiro ativo é separado e muda atomicamente. Execução parcial não altera o ativo; fichas parciais podem integrar uma publicação validada, conforme o plano. Snapshot/mapeamento legado nunca cria publicação automática (plano, linhas 16, 24, 26 e 49).

Controle operacional registra execuções, tarefas, tentativas, erros, reservas e revisões/publicações. Os vínculos devem permitir auditoria e retomada; existência de uma execução bem-sucedida não confirma os dados. O teto/reserva/reconciliação têm sua implementação e testes próprios na etapa 3.

## Evidência ainda necessária para R03/R04

1. Banco vazio: criação dos schemas e estruturas sem depender de catálogo ou usuários previamente existentes; FKs rejeitam órfãos e vínculos inconsistentes.
2. Fixture legada: IDs colidentes nas duas origens, ano desconhecido, nomes semelhantes/iguais, cinco lugares por default, preços sem referência e campos antigos/extras. Snapshots preservam raw; reexecução não duplica mapa nem promove observações/publicação.
3. Preservação: comparar dados, relações e estrutura/permissões existentes de usuários, tipos de veículo e perfis antes/depois; confirmar ausência desses dados nos snapshots e exportações do catálogo.
4. Permissões: executar leituras/escritas como `anon`, `authenticated` e papel da API; bronze/silver/controle não são acessíveis indevidamente, API lê apenas gold autorizado e não altera revisões. Verificar funções/views/sequências além das tabelas e impedir alteração de objetos por privilégios públicos.
5. Storage: bucket privado e políticas impedem listar/ler/gravar artefatos com identidades não autorizadas; apenas constatar `public = false` não encerra R04. A API não deve obter leitura privada indireta por função/view.

As verificações acima são pendentes; a aprovação da etapa 1 não as substitui. O gate da etapa 2 depende da implementação, testes de integração e revisão independente previstos em `matriz-requisitos.md:12`–13 e `plano-oficial.md:73`.
