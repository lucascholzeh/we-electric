# Operação local da Gold

Executar em `we-electric-data`, com `WE_ENV=local`, após instalar a migration 18 e concluir as provas descartáveis do [contrato](etapa5-gold-contrato.md).

```powershell
node scripts/provision-catalogo-local.mjs --publisher
node scripts/catalogo-local.mjs gold-build <key> <description>
node scripts/catalogo-local.mjs gold-validate <revision> <reason>
node scripts/catalogo-local.mjs gold-activate <key> <revision> <expectedPublicationId|none> <reason>
node scripts/catalogo-local.mjs gold-rollback <key> <revision> <expectedPublicationId> <reason>
node scripts/catalogo-local.mjs gold-show [revision]
```

Descrições e motivos com espaços devem ser delimitados por aspas. `none` é permitido apenas na ativação sem evento anterior. A base de comparação é o UUID do evento de publicação mais recente, inclusive depois de rollback. Chaves devem ser reutilizadas somente com o mesmo pedido; uma repetição exata é resolvida pelo SQL.

Build e validação usam reviewer; ativação e rollback usam publisher. A leitura usa reviewer para executar exclusivamente as mesmas funções de leitura filtrada disponíveis a `catalogo_api`. Uma revisão explícita deve ter sido publicada. O operador não fornece valores, identidade, evidência ou contexto.

A provisão comum preserva seu comportamento de dois logins. `--publisher` adiciona explicitamente `catalogo_publisher_local`, com NOINHERIT e uma única associação SET para `catalogo_publisher`. As credenciais originais permanecem em `.env.catalogo.roles.local`; publisher usa `.env.catalogo.publisher.local`. Ambos os arquivos são privados e ignorados pelo Git. Publisher é gravado integralmente e sincronizado em arquivo temporário exclusivo no mesmo diretório; um hard link publica o arquivo final atomicamente, sem substituir um arquivo existente. Uma tentativa interrompida antes da publicação pode ser repetida; arquivos finais existentes são validados e reutilizados, e arquivos malformados são recusados sem sobrescrita. A credencial final precede a criação do login. Históricos de migrations desconhecidos ou incompletos são recusados.

Mutações usam transações SERIALIZABLE e repetem a transação inteira até três tentativas em `40001` ou `40P01`. Conflitos de CAS e de chave são erros distintos e não provocam repetição automática. `gold-show` consulta metadados, veículos e valores na mesma transação REPEATABLE READ READ ONLY; retorna revisão resolvida, avaliação, menor expiração e contagens por estado, inclusive quando a autorização suprime todos os veículos.

Esta documentação descreve a interface implementada. A execução real e o aceite integrado devem ser registrados separadamente em `etapa5-gold-aceite.md`.
