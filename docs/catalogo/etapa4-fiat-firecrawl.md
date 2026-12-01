# Fiat via Firecrawl C2 — operação local, 23/11/2026

## Execução concluída

Pulse e Fastback: captura/replay/revisão individual/fechamento idempotente PASS, uma chamada e um crédito por alvo. Provas em `.catalogo-local/fiat-firecrawl/{pulse,fastback}/verification.json`. Total do piloto4/1000, saldo autorizado996.
Ponte offline de ambos PASS, com repetição que conserva IDs e hashes, zero chamadas pagas e preservação das tabelas anteriores. Pulse2p/213itens, Fastback2p/230itens. Principal14migrations/35artefatos/5224candidatos/4veículos/32observações/zero gold.
Pulse teve primeira tentativa local `PARSER_PROCESS_FAILED`; registro original preservado e recuperação explícita no mesmo run passou. O helper exige prova separada da recuperação, exatamente duas tentativas na primeira tarefa e uma na tarefa de reuso. Erro original contabilizado por attemptId/código, sem excluir erros com NULL. SHA final do helper offline: `a52ba7d65bbc371fabb89d3af7228f97831090e9d6f23da70c51f9a441997523`.
Evidência: `.catalogo-local/fiat-pdf-operation/{pulse,fastback}/verification.json`; PDFs derivados e envelopes guardados privadamente no mesmo diretório. São documentos extraídos, não quatro novos veículos publicados. Próximo bloco: contrato Fiat→silver.
Harness quick23/11 PASS: segredos310, sintaxe154, testes1225/8skip coletor+81backend+56frontend. Não substitui as provas operacionais específicas acima.

## Preparação e limites preservados

Helper privado: `.catalogo-local/fiat-firecrawl.mjs`; argumentos `<pulse|fastback> <comando>`.
Alvos exatos e referências oficiais: [fontes Fiat](etapa4-fiat-fontes.md); duas falhas nativas `DOWNLOAD_STATUS` encerradas, sem repetição.
Perfil aprovado: `rawHtml`, `parsers:[]`, `proxy:basic`, timeout60000, maxAge0, cache/TLS bypass/redactPII false; uma reserva1 antes do POST, uma tentativa por documento.
Teto histórico1000, sem compra/recarga/troca de conta; saldo fresco até15min vinculado por hash à credencial existente, lida em memória somente em `balance`/`acquire`.
Baseline dinâmico por documento preserva migrations instaladas, fontes/política, bronze/Storage anteriores, silver/gold/auth, papéis e grants; não fixa contagens antigas.
Estado de referência antes da operação:14migrations,29artefatos/objetos,5224candidatos,4veículos/32observações e2créditos reconciliados; consultar baseline real.
Credencial nunca entra nas provas; arquivos privados `wx`+`sync`, sem sobrescrever prova divergente ou reenviar após marcador de despacho.
Sequência: `balance`, `baseline`, `authorize`, `enqueue`, `acquire`, `replay`, `review`, `finish`, `final`.
Exemplo na raiz: `node .catalogo-local/fiat-firecrawl.mjs pulse baseline`.
Após `replay`, revisar bytes/hash/contexto/URL e custo individual; criar manualmente `root-review-approval.json` a partir do template `approved:false`, aprovando explicitamente depois da inspeção.
Cobrança só fecha com metadata de custo inteiro1, URL exata, scrapeId e proxy basic; evidência incompleta mantém reserva, sem retry incerto.
`final` verifica fechamento idempotente, custo1 e nenhuma tarefa reprocessada sem credencial. Executar antes da ponte offline; não repetir após derivados adicionais.
Fastback exige prova final Pulse e fechamento/revisão individual Pulse confirmados no banco; capturar baseline Fastback depois de eventual ponte Pulse.
Nenhuma decodificação, parser remoto/local ou derivação neste helper; ponte offline é etapa separada.
Preparação: `node --check .catalogo-local/fiat-firecrawl.mjs` PASS; revisão estática de contabilidade, autorização, linhagem e segurança realizada.
Núcleo existente: teste focal informado pelo coordenador em23/11,1arquivo/28testes PASS; não comprova execução do helper/HTTP. Operação real ainda pendente nesta preparação; sem rede/banco/credenciais/full aqui.
