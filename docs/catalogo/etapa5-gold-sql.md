# Consolidação SQL da Etapa 5

A migration 18 registra a política `catalogo-gold-v1`. Cada revisão conserva o manifesto com identidades, provas por atributo, decisões Silver, grupos comparáveis, observações excluídas, localizadores e cadeia dos hashes. Validação e primeira publicação reconstroem a seleção. O rollback verifica a projeção histórica e suas autorizações vigentes. A leitura resolve apenas revisões publicadas e verifica os direitos no instante da transação.

As operações de escrita exigem isolamento SERIALIZABLE. Um contador privado em `gold.release_epoch` sincroniza escritores Silver, alterações de fontes e autorizações com os releases. Uma atualização concorrente do contador pode gerar SQLSTATE 40001. O cliente repete a transação inteira com a mesma chave. Publicação e reversão comparam o UUID do evento anterior. O registro do novo evento e a movimentação do ponteiro compartilham o commit.

A leitura usa `gold.read_revision`, `gold.read_vehicles` e `gold.read_values`. A mesma transação de consulta fixa revisão e relógio. Os leitores recebem IDs auditáveis e o menor prazo das transições dos fatos autorizados. Os grupos preservam o estado Silver original na projeção e expõem estado efetivo e razão na consulta.

A política aceita decisões técnicas Toyota e Chevrolet e medições INMETRO nas combinações cadastradas. As políticas documentais de triagem e a planilha em quarentena produzem ausência. A política registra linha comercial, sugerido e FIPE para leitura temporal, mas a Silver instalada ainda não autoriza promoção desses campos. Os cenários temporais usam o avaliador privado com relógio fixo. Os resultados operacionais e as contagens do principal são registrados no aceite após a execução do verificador.
