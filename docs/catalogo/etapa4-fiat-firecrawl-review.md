# Revisão pré-operacional Fiat Firecrawl

Status: PASS — revisão funcional e de segurança independente, limitada ao helper local.
Arquivo: `.catalogo-local/fiat-firecrawl.mjs`.
SHA256: `839acb13c3b1c36bf80d7b0ead6c565ff3e9a5e6f60f5426563b94778a2addd8`.
Referências: RTK.md, Harness e checklist pr-review; leitura integral da versão final.
Nenhum finding CRITICAL/IMPORTANT; nenhum bloqueio de segurança identificado neste escopo.
Conferidos URLs oficiais exatos, contrato C v2, fonte/provedor/política fixos e termos históricos preservados.
Conferidos baseline dinâmico, preservação das linhas anteriores, migrações e tabelas protegidas.
Conferidos provas por documento com criação exclusiva/sync, saldo GET recente e SHA da mesma credencial antes do despacho.
Conferidos uma tentativa/reserva1, marcador anterior ao despacho e ausência de repetição diante de resultado incerto.
Conferidos replay do artefato privado/SHA/contexto e aprovação manual explícita do root; custo1 individual nunca inferido do saldo.
Conferido bloqueio de Fastback até prova final, revisão e reconciliação individual de Pulse.
Conferidos isolamento local e ausência de decodificação, parser, derivação ou alteração de configuração produtiva.
O `final` inicial exige somente a resposta nova por documento, antes da ponte offline que acrescentará dois artefatos depois.
A repetição de `final` identifica prova reutilizada e não apresenta contagens históricas como contagens atuais.
Esta revisão foi estática: não executou helper, rede, banco, leitura de chaves ou operação paga.
PASS autoriza o gate de revisão do helper; não declara sucesso antecipado das aquisições ou da reconciliação operacional.

## Ponte PDF offline Fiat — revisão limitada

Status: PASS; arquivo `.catalogo-local/fiat-pdf-operation.mjs` lido integralmente.
SHA256: `260659cc5fd636e80fef3e20b2e58262f83fc3493f9c2081987b385bdb9b277f`.
Nenhum finding CRITICAL/IMPORTANT em recuperação, provas, credenciais ou preservação.
Conferidos vínculos da aprovação/replay com reconciliação paga atual, provas exclusivas com sync e retomada por resultados persistidos.
Conferidos execução nova + reutilização, IDs/bytes idênticos, fingerprints dinâmicos e exatamente +2 artefatos/objetos locais por documento.
Conferidos ambiente filho sem credenciais externas, endpoints locais fixos e preservação integral das tabelas pagas e demais tabelas protegidas.
Revisão estática independente: sem executar helper, banco, rede ou ler chaves; pipeline e migração existentes fora deste escopo.

## Delta de recuperação offline

PASS na revisão estática limitada ao delta; SHA256 `f4a324ca951c6d39456a24f27f5f09e59d29cd5e7e6324da280eaff6ef71322f`.
Conferidos preservação do resultado inicial, recuperação explícita, tentativa inicial falha + sucesso no mesmo task e reutilização separada.
A exceção de fingerprint limita-se ao attemptId inicial/code `PARSER_PROCESS_FAILED`, com exatamente uma linha identificada na prova final.
Nenhum bypass concreto de credenciais, preservação ou chamada paga identificado; nenhuma execução operacional nesta revisão.
Observação não bloqueante: `NOT(attempt_id=$1 AND code=$2)` pode rejeitar por fingerprint uma linha anterior com attempt_id NULL/code igual; `IS NOT TRUE` evita esse falso bloqueio sem ampliar a exceção.
Recheck PASS: somente o delta para `(attempt_id=$1 AND code=$2) IS NOT TRUE` foi conferido; preserva linhas NULL e mantém a exceção exata.
SHA256 final offline: `a52ba7d65bbc371fabb89d3af7228f97831090e9d6f23da70c51f9a441997523`; leitura estática, sem banco/rede/execução do helper.
