# Ponte offline Firecrawl para PDF de fabricante

Contrato da receita 1, fechado em 19/11/2026 para implementação e validação locais. O primeiro caso é o [canário Corolla Cross MY26](etapa4-toyota-canario-qualidade.md). Uma tarefa de extração lê a resposta privada, recupera os bytes representados em base64, valida o PDF com o parser já aprovado e registra a cadeia `response → derived → extraction`. O resultado esperado dá acesso a páginas, itens de texto e coordenadas da ficha para revisão posterior.

## Entrada e procedência

1. Pela CLI local, `firecrawl-pdf-enqueue <responseArtifactId> <runKey>` cria uma tarefa `extract` de formato `firecrawl_pdf`. O worker usa o comando `extract <runId> 1` existente. O operador fornece os dois identificadores. Receita, campo, opções vazias, descriptor, hashes e caminhos vêm do host. A aquisição C v2 permanece fechada e a política de créditos pertence exclusivamente ao coordenador pago.
2. A fonte de bytes é o objeto privado do artefato B, lido por replay autorizado. O JSON de diagnóstico pode orientar o teste, mas a autorização, o SHA e o vínculo vêm do intent concluído, da aquisição registrada e do Storage. Exigir C v2, `kind=response`, bucket e caminho B, envelope JSON, tamanho e SHA-256 coincidentes, endpoint exato e pedido fechado em vigor na captura.
3. Revalidar alvo, fornecedor, grant, termos e estado dos runs tanto na leitura quanto na gravação e no reuso. O grant B rege captura/replay. A extração privada da ficha é uma tarefa local distinta, amparada pela [declaração de 17/11](autorizacao-fichas-usuario-20261117.md). Atribuir o PDF ao alvo de fabricante e guardar o fornecedor e o método de recuperação no manifesto. A identidade com bytes obtidos diretamente do fabricante permanece indeterminada.
4. Exigir HTTP 200 da API, `success === true`, `data` e `metadata` objetos, status do alvo exatamente 200, tipo de mídia `application/pdf` e as duas URLs presentes. Comparar URLs normalizadas com o alvo do contexto e validar host/caminho contra o inventário local de fichas técnicas do fabricante, sem DNS. A cobrança e o saldo ficam fora da validação do conteúdo. Nesta receita, o campo unívoco é `$.data.rawHtml` no envelope B, independentemente do wrapper retornado pelo replay.

## Receita e limites de bytes

- O limite de **50 MiB** aplica-se primeiro a todo o corpo da resposta, incluindo JSON e expansão base64. Ler um único campo string não vazio. Fazer verificação linear de comprimento múltiplo de quatro, alfabeto ASCII padrão, padding só no fim, de zero a dois caracteres conforme o último quarteto, e bits de padding nulos. A entrada deve ser a representação canônica integral, sem espaços, CR/LF, data URI, tags, URL-safe, trim ou reparo.
- Antes de alocar o binário, calcular `bytes = 3 × (length / 4) − padding` e exigir inteiro positivo dentro de `PDF_LIMITS.inputBytes` (50 MiB). Decodificar uma vez e conferir tamanho e igualdade da recodificação base64 com a string original. Calcular SHA-256 do campo ASCII e dos bytes decodificados. Exigir a assinatura ASCII `%PDF-` no offset zero. A validação estrutural exige sucesso do parser PDF isolado e do validador de resultado.
- O caso Toyota fixa como controles a resposta `db012e77-0b76-4eda-b473-e0233750b0b1`, SHA `84a185684e973931c72b1d12a7c20ae88970aed3cf5c609ac8922e06ec93d70e`, o campo de 2.222.152 caracteres, SHA `84a15c5fa5fa394c5c21a214f3c3d8d5f1784fd9c65395f13c25e60266436fd1` e 1.666.612 bytes previstos. Hash binário, quantidade de páginas e itens serão produzidos pela execução. Esses controles pertencem ao teste e à conferência operacional, fora da lógica geral da receita.

## Identidade e registros

`bridgeKey` é SHA-256 do JSON canônico de `{version:1,format:"firecrawl_pdf",responseArtifactId,responseSha256,field:"$.data.rawHtml",encoding:"base64"}`. O formato e o encoding distinguem esta receita da receita HTML que usa o mesmo campo. `extractionKey` é SHA-256 do JSON canônico de `{bridgeKey,extractorDescriptor,options:{}}`. Em ambas as camadas, usar a canonicalização já aprovada no host e no SQL. O payload contém exatamente `format, contractVersion, responseArtifactId, responseSha256, bridgeKey, extractorDescriptor, options, extractionKey`. A versão da ponte é 1. Os IDs de run ficam fora das chaves.

| Registro | Identidade e origem |
|---|---|
| Resposta | Objeto B imutável atribuído ao fornecedor |
| PDF | `kind=derived`, `parent_id=response.id`, `media_type=application/pdf`, objeto privado `firecrawl-pdf/<bridgeKey>/<pdfSha256>.pdf` |
| Extração | `kind=extraction`, `parent_id=derived.id`, `media_type=application/json`, objeto privado `extractions/<derivedId>/<extractionKey>.json` |

O manifesto append-only liga versão/receita/campo/encoding, chave da ponte, ID/SHA da resposta, tamanho e SHA do campo, tamanho e SHA do PDF, endpoint e IDs/termos das duas fontes, URL do alvo e grant B. O vínculo da extração com o descriptor completo é verificável pela chave de extração e por seu envelope canônico. Nos dois filhos, preservar fonte, URL e termos do alvo, aquisição no instante registrado para a resposta e `provenance_status=incomplete`. Edição, data documental e publicação ficam nulas. O primeiro run que gravou cada artefato conserva sua atribuição.

## Parser e critério de sucesso

Reutilizar `loadApprovedExtractor`, `extractPdfIsolated` e `validatePdfResult`. Conferir antes e após o runner o descriptor de `catalogo-pdfjs-text` com PDF.js 6.5.438, imagem `sha256:bca467484d4fc6154c22cbc5940579f4d965303e50b64f830b33757c112a78db` e build `a16e838a2e76ff0ecd8be5f2b69ead63079d05576c0c927c95e8cafa614dbb67`. Usar as opções fixas do manifesto, rede desabilitada, imagem local, volume de entrada somente leitura, 120 s, 512 MiB, 1 CPU e 64 PIDs. Limites existentes de 500 páginas, 1.000.000 de itens e 16 MiB de saída. Validar o resultado contra SHA e tamanho do PDF. Localizadores de página, item e coordenadas referem-se aos bytes do derivado.

Para uma nova derivação, executar o parser fora de transação antes de registrar um PDF como validado. Persistir o envelope canônico `{contractVersion:1,format:"firecrawl_pdf",extractionKey,bridgeKey,responseArtifactId,responseSha256,derivedArtifactId,extractorDescriptor,result}`, limitando **o envelope completo** a 16 MiB. O worker termina via `finishTask` com operação exigida `extract`. Os diagnósticos de PDF inválido, encriptado, limites e imagem divergente devem sobreviver ao dispatch. O sucesso documental não promove veículos, atributos nem valores para silver/gold.

## Persistência, concorrência e recuperação

Seguir os controles transacionais da [ponte HTML](etapa4-firecrawl-html-implementacao.md) em uma nova migration local, posterior às onze instaladas. Usar tabela append-only de derivações PDF com chave primária da ponte, FKs à resposta/derivado/run e unicidade do derivado. Aplicar RLS, SELECT para ingest/reviewer e registro via função `SECURITY DEFINER` de `search_path` vazio, EXECUTE apenas para ingest. Proteger as inserções diretas por parent, caminhos reservados e tabelas. Preservar as guardas da ponte HTML e o contrato do persistidor de PDF original. SQL verifica os vínculos e metadados, o host verifica o conteúdo em Storage.

Serializar a mesma extração por advisory lock. Em cada fase, adquirir os locks B originais via `lock_response_authorization` antes dos da tarefa/run/tentativa de extração. Conferir lease, token, identidade, termos, fontes ativas, grant e cancelamentos nas leituras e imediatamente antes de cada commit, inclusive no reuso. Manter esses locks durante uploads e registros; liberar as transações enquanto o parser roda. Verificar também a validade dos runs de criação ao reutilizar material.

Gravar com `putImmutable`, registrar derivado e manifesto atomicamente e conferir o filho contra sua cadeia. Queda entre upload e commit exige recomputação com os mesmos bytes/chaves, conferência do objeto e conclusão do registro. Objeto conflitante falha sem sobrescrita. Resposta ausente, corrompida ou revogada bloqueia todas as rotas, inclusive reuso. Um filho ausente pode ser reconstruído apenas da resposta íntegra e autorizada, conservando IDs existentes. Com ambos os objetos íntegros, verificar hashes, tamanhos, manifesto, envelope, descriptor e resultado antes de devolver `reused`, sem novo parser. Toda a recuperação é local.

## Critérios de aceite antes da operação principal

1. Cobrir canônico e rejeições de campo, MIME, URLs, status, base64 não canônico e limites de memória, assinatura, PDF truncado/inválido e parser recusado. Incluir PDF servido como HTML e HTML codificado como base64. Conferir que o nome da chave não permite cruzar as duas pontes.
2. No banco descartável e Storage local, exercitar ingest restrito, gravação direta recusada, invalidação de grant/fontes/termos, expiração/cancelamento antes e durante o parser e uploads, concorrência de dois runs, recuperação após queda, ausência e corrupção. Comparar hashes e IDs em repetição e validar regressão B, C, HTML e PDF original.
3. Com o envelope real já capturado, obter SHA/tamanho do PDF, páginas/itens e amostra de texto da ficha com localizadores. Demonstrar reuso íntegro em outro run sem execução adicional do parser. Verificar zero invocações do fornecedor ou conectores pagos e mesmos registros de cobrança, reservas e tentativas C.
4. Para a primeira operação bem-sucedida no principal, registrar baseline atualizado, migration aditiva, dois artefatos/objetos novos e preservação de candidatos, veículos, observações e gold. Evidência operacional distingue valores medidos de limites e comprimentos previstos neste contrato.
