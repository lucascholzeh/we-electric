# Etapa 3 B — revisão independente de segurança

Revisão de 2026-11-16. Contratos: `etapa3-respostas.md` (B01–B10) e
`etapa3-firecrawl-retomada.md`. Parecer de segurança aprovado para os hashes
abaixo: nenhum finding de segurança em aberto após análise estática, testes
focais independentes e revisão da evidência SQL/Storage do autor. O gate B
integrado ainda depende do Harness full e do fechamento pelo coordenador;
este parecer não habilita conector, gastos ou implantação.

## Versão revisada

| Arquivo | SHA-256 |
| --- | --- |
| `20261116131915_catalogo_firecrawl_responses.sql` | `260a51790b7a603d39bb9628132b367c82d5aaf23fc109d9ddfdabead964eb07` |
| `acquisition/response.js` | `2b140f95a78908091a07b6d4d47bf6cf2229a160727217b9b9a413905ea9ec2b` |
| `artifactRepository.js` | `90ee7714d42054ada683d9c74f43b8e267fca9018e3ba0341db84d308b058a91` |
| `acquisition/persist.js` | `afd287810bf3a172144619023fae427208c19f4a0e4755ca966a91a12329b45d` |
| `acquisition/responseCodec.js` | `bf3af8deb9b96bdd24444cb68b92f5a98cec23bd9992dec11d4f639c1396abd6` |
| `acquisition/acquire.js` | `0f4b05fe9a423515b46741a09dc091ae621819e0ee4e43e049bc5e0a1f66ad18` |
| `scripts/verify-catalogo-responses.mjs` | `994e10a2a3d2a2fb5f52e6f8e777e96a16c5eee063d8a59a237f945399452f6d` |

Também foram lidos `acquisition/persist.js`, `acquisition/responseCodec.js`,
`acquisition/acquire.js`, os testes focais e as migrations anteriores relevantes
à autoridade de fontes, intents, tentativas e reservas. Esta revisão não editou
código de produto, migrations ou fixtures.

## Findings

Nenhum finding de severidade alta, média ou baixa permanece aberto no escopo
revisado. A conclusão se limita à versão identificada nesta tabela.

Rechecagem do ajuste levantado pela revisão funcional: status informativos e
redirects agora são recusados em B tanto no wrapper quanto no SQL, conservando
somente 200–299 e 400–599 como em A. O helper também verifica bytes fornecidos
antes de preparar o intent. Nenhum finding de segurança adicional foi aberto
nessas alterações.

## Evidência independente

Executado em `we-electric-data`:

```text
node node_modules/vitest/vitest.mjs run src/catalogo/acquisition/response.test.js src/catalogo/acquisition/responseCodec.test.js
2 arquivos, 60 testes PASS; duração reportada: 1,52 s.
```

Execução anterior, antes do ajuste de status/helper: 52 PASS/2 arquivos. Os
60 testes acima foram executados novamente contra os hashes da tabela.

Scanner focal nos três módulos de resposta/persistência, repository e migration:
nenhum uso de `process.env`, `dotenv`, `fetch(`, transporte HTTPS, scrape/download,
operações de reserva/reconciliação ou logs `console` no delta examinado. O
endpoint fixo permanece metadado. Isto é busca textual auxiliar, sem alegação
de análise completa do grafo de chamadas ou de segurança de dependências.

Evidência do autor revisada, sem nova execução de banco por este reviewer:
`.catalogo-local/firecrawl-responses/verification.json`, SHA-256
`cb3a1db7e1914e1eb67c3e8a2216c370717b3d5332e2a72072435339de2091d8`,
`status=PASS`, `verifiedAt=2026-11-16T13:32:25.728Z`. O hash da migration
registrado no relatório coincide com o desta revisão. Foram lidos o relatório
e as asserções do verifier correspondente, que registra 38 checks nos caminhos
de instalação vazia e upgrade das sete migrations, com SQL sob papéis restritos
e Storage privado local real.

As asserções incluem ACL/EXECUTE, RLS com grants temporários amplos, autorização
imutável/revogação monotônica, divergências de vínculo, raw SQL com contexto/FKs/
endpoint/versão/status inválidos, kind original tentando concluir resposta,
fontes nos dois lados do UUID do fornecedor, duas persistências concorrentes
da mesma reserva, recuperação após upload/falha SQL com lease expirado e reserva
uncertain, ausência de objeto, cancelamento e bloqueio de revogação/termos/
retenção enquanto a finalização mantém locks. Depois da mudança efetiva, replay
e recuperação são recusados. Corrupção é injetada pelo double de leitura sobre
uma captura cujo upload foi real; não foi corrompido o objeto físico do Storage.

O relatório confirma cleanup dos bancos/papéis descartáveis e 29 caminhos
sintéticos de Storage, sete migrations principais, hashes dos sete arquivos
inalterados durante a verificação, fontes principais e contagens de evidência
preservadas, e zero chamadas externas/pagas. Esses fatos são evidência produzida
pelo verifier do autor, não execução independente deste reviewer. A preservação
de evidência principal é checada por contagens; não é um hash integral de cada
linha preexistente.

## Controles examinados estaticamente

- A tabela de autorizações revoga acesso de PUBLIC, anon, authenticated,
  service_role, API e publisher; ingest recebe SELECT; reviewer recebe SELECT,
  INSERT e UPDATE de `revoked_at`. Há RLS distinta por operação. O trigger
  recusa DELETE, mudança dos snapshots e qualquer segunda alteração da
  revogação; cadastro exige fontes retíveis e termos exatos.
- As duas novas funções SECURITY DEFINER usam `search_path=''`, referências
  qualificadas e revogação explícita de EXECUTE público. O lock privado valida
  task/run, tentativa da tarefa, reserva da tentativa, provider e budget_provider
  Firecrawl, e recusa reserva released. Não exige lease ainda vivo ao recuperar.
- A via do repository obtém advisory lock, task, run, tentativa, reserva, fontes
  por UUID e autorização antes de obter o lock do intent na conclusão. Os locks
  de autorização permanecem na transação durante o acesso ao Storage e o COMMIT.
  Cadastro bloqueia fontes ordenadas; revogação não adquire lock de fonte.
- Contexto é reconstruído e comparado integralmente no SQL, incluindo snapshots,
  endpoint, versão e opções fixas. FKs e UNIQUE parcial impedem duas identidades
  de captura para a mesma reserva. Novos vínculos integram a imutabilidade do
  intent e o kind do artefato participa da condição de conclusão.
- A persistência inicial procura a credencial literal em bytes/metadados antes
  do lock ou escrita, copia os bytes antes do primeiro await e emite diagnóstico
  constante sem causa quando encontra o segredo. A proteção é literal; não
  demonstra ausência de segredos transformados ou codificados.
- Recuperação usa somente intent autorizado e Storage; ausência de bytes não
  cria resposta nem faz POST. Replay exige completed, compara intent/aquisição/
  artefato, valida localização, hash, comprimento e versão antes do codec. O
  codec usa UTF-8 estrito e aceita somente objeto JSON na raiz, mantendo campos
  desconhecidos sem interpretação de recibo ou busca de referências.

## Limites do parecer

Os testes independentes acima usam doubles; a evidência de banco/Storage real
foi executada pelo autor e inspecionada por este reviewer. Os testes de
revogação demonstram que a escrita concorrente recebe timeout enquanto a
finalização segura os locks e que a mudança posterior bloqueia acesso; não são
uma prova exaustiva de todos os escalonamentos de transações possíveis.
Regressões completas de originais/runtime e Harness full pertencem à entrega
integrada e não são atestadas por este parecer de segurança.

Nenhuma leitura de `.env`/credencial, consulta de rede/banco, chamada ao
fornecedor, alteração de produção ou gasto foi realizada nesta revisão.
Nenhum parecer sobre controles remotos do Firecrawl foi reaberto. O transporte
pago continua fora deste escopo e o gate operacional permanece fechado.
