# Etapa 6 — revisão funcional independente

Estado: **PASS funcional estático após correção de UUID; runtime NOT VERIFIED**. Revisão estática do contrato, serviço/repositório/rotas/Zod, adaptadores e controladores v1, testes focais e helper HTTP. Segurança/ACL/configuração pertence à revisão separada; não foi repetida. Nenhum teste, banco ou coleta foi executado nesta revisão.

## Achados enviados ao autor

- **P2 corrigido e delta revisado — UUID válido em maiúsculas:** schemas agora normalizam UUID de ID/revisão; rota encaminha ID normalizado; resolução v1 normaliza UUID canônico e preserva caixa de identificador externo. Regressão HTTP cobre detalhe/preços/v1/histórico e revisão explícita maiúscula com cursor. Autor informou 13 testes focais e lint PASS; execução não foi repetida pelo revisor.
- **Alinhamento documental — enum público:** o responsável confirmou que `ICE` canônico e o alias `combustion` são aceitos. O contrato deve enumerar ambos; não é necessária alteração do enum na implementação.

## Verificado no código

Consulta estrita, busca textual literal sem regex/SQL montado e anos inclusivos; padrão e `history` mantêm identidades parciais. `compra` seleciona preço por contexto sem excluir fichas nem emprestar outro preço. Valores/estados/contexto/proveniência Gold e valores históricos são preservados; não há inferência de motorização/combustível por nome ou consumo, nem preenchimento artificial de preço/consumo com zero. Preços ausentes e estados não vigentes permanecem nulos.

Cursor autenticado HMAC vincula filtros/limite, revisão, último UUID e prazo; paginação ordena UUID e fixa a revisão quando `revisao` é omitida. Prazo limita-se à transição Gold e 15 minutos; expiração retorna 410 com reinício. Repositório resolve uma revisão por transação repetível e a passa às três leituras. Os cinco endpoints compartilham serviço/meta e tradução de revisão indisponível para 409 com reinício. Adaptadores v1 leem snapshot completo, separam namespaces e recusam alias ausente/ambíguo; coleta externa está desabilitada.

## Qualidade das evidências existentes

- O teste sintético **2201** percorre todas as páginas e compara a sequência completa com os UUIDs esperados, verifica ausência de duplicados e o argumento de revisão em todas as leituras após a primeira. Também rejeita alteração de limite, revisão divergente e adulteração de cursor.
- O teste HTTP **1201** verifica tamanho integral nas três listas v1, UUID conhecido, ID ausente, seleção externa desconhecida e seed desabilitado. Os 1201 itens são verificados por contagem; igualdade do conjunto completo e roundtrip HTTP do alias numérico `cars` ainda não são asserções desse teste. Roundtrip numérico e colisão entre namespaces existem no teste unitário do adaptador.
- O helper HTTP real percorre páginas de dois itens, verifica quantidade/UUIDs únicos e total de fatos, detalhe/preços/facetas/revisão explícitos, erros tipados, listas v1 e ausência de mutação. Após publicação concorrente no destino descartável, verifica revisão ativa nova, cursor sem `revisao` ainda fixo na antiga e os outros quatro endpoints explícitos na revisão antiga. A lista com `revisao` explícita após publicação e indisponibilidade em cada um dos cinco endpoints não têm asserções individuais; o caminho comum foi revisado no código.

Resultado de execução HTTP/SQL integrado deve ser registrado pelo responsável após sua própria execução. Esta revisão não transforma implementação de helper ou contagem de testes em prova de runtime.
