# Etapa 4 — revisão pré-operacional do canário Toyota

Revisão estática delimitada em **2026-11-18**. Resultado: **PASS PREOP** para
o único alvo selecionado pelo root, sujeito aos gates operacionais abaixo.
Esta revisão não executou o helper, chamada HTTP, consulta ou escrita de banco,
replay, parser, aquisição ou leitura de arquivos de credenciais. Não alterou código
de produto, fonte, política, orçamento ou artefato operacional.

## Escopo e evidências

Objeto principal: `.catalogo-local/toyota-firecrawl-canary.mjs`. Foram conferidos
`etapa4-firecrawl-pdf-rota.md` e, somente para os contratos necessários, o builder
`firecrawlContract.js`, coordenador/runtime/review C, transporte Firecrawl,
persistência/replay B, CLI local, isolamento de ambiente/papéis e a migration C
`20261116174920_catalogo_paid_coordinator.sql`.

Foi aplicado o skill local Supabase como orientação de revisão. O escopo explícito
sem rede prevaleceu: nenhuma documentação remota foi consultada. A verificação
executada foi `node --check .catalogo-local/toyota-firecrawl-canary.mjs`, com
exit code 0. Não foram repetidos testes completos C nem chamadas documentais.

O baseline informado pelo root é **11 migrations, 22 artefatos/objetos, 5.217
candidatos, zero veículos/observações/gold e 1 crédito Firecrawl comprometido,
999 restantes do teto autorizado de 1.000**. Esses valores não foram medidos
novamente nesta revisão. O helper captura o baseline atual, compara o prefixo
histórico de dez migrations e depois exige igualdade das migrations, fontes,
políticas, budgets e contagens preservadas. O root deve conferir os valores
exatos atuais antes do envio; os limites mínimos do primeiro snapshot não
substituem essa conferência.

## Gates conferidos

- **Um alvo, um perfil:** somente
  `https://media.toyota.com.br/ec6c63c4-38ae-4b47-a411-28386ed83cb9.pdf`
  (Corolla Cross MY26). A seleção explícita posterior do root substitui a seleção
  Corolla da rota de 17/11; não acrescenta um segundo pedido. `firecrawlRequest(2)`
  é comparado ao objeto fechado com `formats:['rawHtml']`, `parsers:[]`, proxy
  basic, TLS estrito, timeout 60000, maxAge 0 e cache desativado. Não há formato
  livre, v3, parser remoto, actions ou tentativa nativa adicional.
- **Autorizações preservadas:** o novo grant dual é criado pelo reviewer para
  Toyota e o fornecedor existentes, com cópia dos termos atuais. A referência
  nova explicita Toyota e a declaração presencial de 17/11, mantendo os termos
  históricos INMETRO do fornecedor e os grants/replays anteriores. O helper não
  atualiza fontes nem cria/resetta política; exige a política
  `a7e117fb-b15e-4dda-b025-9fa7fb7343a9` no baseline. Não há nova pergunta jurídica
  ou de hospedagem ao usuário.
- **Ledger e dispatch:** readiness exige cap 1000, committed 1 e remaining 999.
  A task é única, pending, sem attempt/reserva anterior, com maxAttempts 1 e
  limite operacional 1. O marker `dispatch-started.json` é gravado com `wx` antes
  da chamada paga e sua presença bloqueia novo acquire. C commita a reserva de
  1 request/1 crédito e contexto fechado antes do transporte; o SQL revalida
  lease, cancelamento, política e grant no dispatch. Recuperação/uncertain não
  reentra no transporte. O teste final de ausência de retry usa ambiente sem
  credencial e task já encerrada.
- **Credenciais e destinos:** a credencial Firecrawl é extraída em memória da
  linha específica do `.env` legado; esse arquivo não é carregado como
  configuração. O subprocesso remove variáveis externas de DB/Supabase/PG e
  Firecrawl, recebe apenas a chave necessária e força modo local. DB do owner é
  o endereço local constante e suas consultas são SELECT/snapshot READ ONLY;
  gravações do fluxo pertencem aos papéis locais apropriados. Erros e stdout do
  helper não imprimem credencial nem corpo base64. O POST existente usa endpoint
  fixo v2, sem redirect, TLS validado e limites de bytes/tempo.
- **Saldo não é novo teto nem recibo:** o GET novo usa apenas
  `https://api.firecrawl.dev/v2/team/credit-usage`, sem URL parametrizável ou
  seguimento de redirect; exige HTTP200/JSON válido/inteiro não negativo, limita
  saída a 1 MiB e usa timeout de socket de 10 s. Antes do POST, acquire exige
  snapshot com idade entre 0 e 15 minutos e saldo pelo menos 1. O snapshot local
  existente registra **1027 em 2026-11-18T12:53:16.141Z**; isso não eleva os
  999 créditos ainda autorizados nem comprova cobrança individual.
- **Captura e inspeção:** B preserva o envelope completo privado com SHA256,
  byte length, horário e contexto. Replay revalida grant/fontes e bytes. A
  inspeção registra tipos/comprimentos/hashes e metadata selecionada; base64 é
  apenas examinado como texto, sem decode, parser, derivação ou promoção.
  `paidOutcome` permanece intacto: rawBase64 isolado pode ser uma captura válida,
  mas encerra como failed pelo perfil atual.
- **Cobrança individual:** metadata sem inteiro creditsUsed exatamente 1,
  scrapeId válido, proxy basic e sourceURL exata produz `billing-unresolved` e
  mantém hold1. Proposta/template não aprovam automaticamente. `review` exige
  arquivo de aprovação manual do root, identidade completa, SHA da resposta,
  reserva, request, grant e hash do contexto, além de referência explícita da
  revisão individual. A evidência não pode ser inferida da diferença de saldo.
  Somente após essa conferência cabe paid-review/finish pelos gates existentes.

## Condições de operação

Não foi encontrado bloqueador para preparar o grant e operar esse único canário
pelos gates revisados. PASS PREOP não é confirmação de acesso remoto ao PDF,
resultado de conteúdo, disponibilidade atual da conta ou cobrança futura.

**Janela do saldo:** o snapshot atual deixa de satisfazer acquire após
**2026-11-18T13:08:16.141Z**. `save()` é imutável (`wx`); executar `balance`
novamente com o arquivo atual presente faz um novo GET e falha ao comparar o
novo conteúdo com o anterior, sem atualizar a evidência. Se necessário renovar,
o root deve preservar/renomear apenas o snapshot de saldo anterior e registrar
uma nova leitura antes do acquire. Não remover/recriar marker de dispatch,
baseline, reserva, task ou ledger para tentar novamente. Trata-se de condição
operacional que falha fechada, não de autorização para repetir POST.

O timeout do GET é de inatividade do socket, não deadline absoluto de DNS/TLS
ou de uma resposta que entregue bytes lentamente. Isso não abre envio pago nem
reduz os demais gates, mas o operador deve interromper uma leitura de saldo que
não conclua; não tratá-la como evidência fresca nem iniciar acquire sem arquivo
válido. Não foi feita alteração no helper nesta revisão.

Após qualquer dispatch incerto, preservar evidência e hold1. Não repetir POST,
trocar alvo/perfil ou confirmar custo quando a evidência individual estiver
ausente. A operação posterior e a aprovação individual continuam sob o root.
