# Etapa 8 — segurança do exportador local

**PASS limitado do delta de código — rechecagem estática de 30/11/2026.**
O bloqueio inicial B1 foi corrigido; B2 tem mecanismo de decisão estreita,
mas o contato real ainda exige decisão específica, pois a política está vazia.
Isso não declara o pacote pronto nem substitui os testes focais e a execução
local controlada. A revisão inicial abaixo é mantida como histórico.

## Rechecagem delimitada das correções

Foram relidos `transfer/{security.js,lineage.js,lineage.test.js,export.js,
package.js,contact-reviews.json}`, o CLI e os helpers diretamente importados,
à luz dos dois contratos. Não foram executados DB, Storage, exportador,
parsers, rede, auditoria de dependências ou testes nesta rechecagem.

- **B1 corrigido no código:** não há importação de PDF.js/SheetJS nem chamada
  de parser de original no fluxo. Os imports transitivos usados fornecem
  validadores JSON, descritores e decodificação de base64; o exportador não
  chama os runners ou a aquisição. Cada binário/HTML precisa de uma única
  extração JSON preservada com parent e fonte iguais, hash/tamanho da entrada
  e descritor aprovados. Os blobs são conferidos antes da inspeção. Respostas
  com `rawHtml` também exigem derivado, vínculo ao hash da resposta e igualdade
  dos bytes embutidos. Falta/divergência pede revisão e não aciona parser host.
- **B2 corrigido no mecanismo, decisão real pendente:** a exceção exige contato
  exato, artefato, hash, fonte, finalidade e documento de decisão com hash.
  Não libera domínio ou documento inteiro. Só a extração validada herda o
  contato do original; a resposta bruta exige decisão própria. Padrões de
  credenciais, segredos conhecidos, CPF e campos de clientes continuam sendo
  verificados antes da exceção. Os diagnósticos do CLI restringem-se a
  identificador, mídia e classe. `contact-reviews.json` permanece vazio:
  `clientes@sac.toyota.com.br`, já confirmado no material, deve continuar
  causando recusa segura até a decisão institucional específica. Não há
  autorização implícita de isenção nesta revisão.
- **Contrato funcional preservado no recorte:** conferência programática dos
  arquivos versionados encontrou 47 relações (45 tabelas e duas views),
  identificadores simples e 19 migrations com nomes e hashes correspondentes.
  Views continuam apenas estruturais; linhas seguem serializadas pelo
  PostgreSQL sem regravação JavaScript. A quantidade de artefatos vem do
  snapshot, sem limite histórico de 37: o estado operacional informado é
  49 artefatos após quatro respostas HTML e seus derivados/extrações, quatro
  Toyota/32 Gold e consumo de 8/1000 créditos; esses números não foram
  consultados no principal por esta rechecagem.
- Storage privado, endpoints fixos, conferência de hashes, ACL Windows,
  rejeição de links, gravação imutável e retomada por comparação permanecem
  no caminho revisto. O manifesto só é produzido após a triagem e conferência
  de arquivos. Nenhuma gravação de pacote ocorre quando falta a decisão de
  contato ou a evidência isolada exigida.

Não foi identificado novo bloqueador concreto de código nesse delta.
A triagem permanece heurística, com os limites de imagens, metadados e
ofuscação documentados. O pacote deve continuar privado; este parecer não
autoriza transferência/importação remota nem aceita a Etapa 8.

### Delta operacional após as primeiras tentativas locais

Rechecagem estática adicional limitada a `MAX_TABLE_BYTES`, ao tratamento de
tokens entre aspas em `inspectText` e aos dois testes focais acrescentados.
Nenhum teste, DB, Storage, rede ou exportação foi executado pelo revisor.

- O teto por tabela passou de 128 para 256 MiB. A medição informada pelo
  responsável foi de 182.930.728 bytes/5.229 linhas em `silver.candidates`
  (199.459.640 bytes nas 45 tabelas). O limite continua explícito e a mudança
  não alcança os 50 MiB por artefato/entrada de parser.
- Uma sequência entre aspas que não é string JSON deixa de ser classificada
  como segredo apenas por falhar em `JSON.parse`. Os padrões e segredos
  conhecidos continuam aplicados ao texto bruto; strings JSON válidas,
  inclusive JSON aninhado e escapado, continuam decodificadas e examinadas.
  Artefatos JSON inválidos continuam recusados pela validação independente.
  Não foi identificado bypass de segredo escapado em JSON válido por essa
  alteração. Escapes específicos de JavaScript, como `\\x73`, não são
  interpretados; esse caso permanece no limite documentado de ofuscação,
  sem nova garantia de inspeção semântica de scripts.
- Os testes acrescentados cobrem escapes não JSON em PDF/script, manutenção
  do bloqueio de campo `password` e recusa de artefato JSON inválido. Os
  53 testes aprovados são relato do responsável, não execução do revisor.

**PASS limitado desse delta.** As primeiras tentativas recusadas não produziram
pacote completo segundo o responsável. A revisão dos contatos institucionais
continua pendente; não há isenção nova nem autorização de transferência.

## Revisão inicial de 26/11/2026

Recorte: contrato de transferência, descrição da exportação,
`transfer/{export.js,security.js,package.js,allowlist.json,migrations.json}`,
CLI e helpers diretamente usados. Nenhum DB, Storage, parser, exportador,
rede ou teste foi executado nesta revisão. Os testes relatados pelo autor
não substituem os achados estáticos abaixo.

## Achados para correção

1. **Alto / bloqueador: parsers de originais no processo com credenciais.**
   Na versão lida, `security.js:68` importa pdfjs e `:91` importa xlsx;
   `getDocument`/`XLSX.read` processam diretamente os bytes originais recebidos
   por `export.js:108`. O mesmo processo mantém cliente DB, cliente Storage,
   credenciais de ambiente e `knownSecrets`; conserva acesso normal ao
   workspace e à rede. Não há container sem rede, montagem mínima ou limite
   de processo entre documento e exportador. `isEvalSupported:false` e o
   bloqueio posterior de macros/anexos não criam essa fronteira. O caminho é
   efetivo para os PDFs/planilhas do inventário, sem depender de destino
   arbitrário ou opção externa. Antes da execução, reutilizar derivados já
   produzidos no isolamento aprovado com vínculo verificável ao hash do
   original, ou executar a triagem necessária dentro dessa mesma fronteira,
   sem credenciais/workspace/rede. Falta de evidência deve pedir revisão,
   sem cair para parser de original no host.

2. **Médio / impede o pacote pretendido: qualquer e-mail vira PII proibida.**
   `security.js:25` inclui regex genérica de e-mail na mesma lista de segredos;
   `:33` aborta sem considerar origem, finalidade ou revisão do contato.
   `inspectAsset` e `tableBytes` propagam essa regra a documentos e registros.
   O responsável confirmou contato público institucional necessário
   `clientes@sac.toyota.com.br` no material real. Assim, o requisito de excluir
   dados pessoais desnecessários vira recusa do documento oficial por seu
   contato institucional. É necessária decisão explícita e estreita por
   contato/artefato/fonte/hash e finalidade, auditável e sem apagar bytes.
   Essa decisão não pode isentar chaves, tokens, CPF ou PII de clientes, nem
   liberar indiscriminadamente um domínio/documento. O aviso atual de
   possível falso positivo na documentação não resolve esse caminho real.

Os dois pontos foram comunicados ao responsável e ao autor; correções estão
fora desta revisão inicial e exigem rechecagem limitada do delta.

## Demais caminhos revistos

- A origem é validada antes da conexão: DB literal local/15422 e Storage
  local/15421; o CLI escolhe modo local antes do import de configuração.
  `PrivateLocalStorage` verifica bucket privado, restringe caminhos e recusa
  redirects. Não há aquisição de provedor nesse fluxo.
- A allowlist contém 47 relações: 45 tabelas e duas views, somente nos quatro
  schemas previstos. Todos os identificadores atuais são nomes estáticos
  simples; metadados recebidos do DB não viram identificadores SQL. As views
  só conferem estrutura. Não há consulta de linhas de auth/public/vault,
  catálogos de senhas ou tabela Storage.
- O snapshot usa transação read-only consistente, UTC e serialização JSONL
  produzida como texto pelo PostgreSQL; as linhas não são parseadas/regravadas
  pelo JavaScript. Tamanhos/hashes e contagens acompanham os arquivos.
  Migrações copiadas são os 19 arquivos versionados com hashes fixados;
  não há dump de credenciais, memberships ou ACLs da instância.
- Nomes de saída são UUID validado, tabela estática e SHA-256. Allowlist de
  caminhos recusa traversal; `lstat` recusa links simbólicos e arquivos com
  múltiplos hardlinks. No Windows, o pacote remove herança, concede ao SID
  atual e confere dono/grants e reparse points também nos descendentes
  preexistentes. Não foi identificado bypass concreto nesse caminho local
  com diretório/operador confiáveis; não é uma fronteira contra outro processo
  hostil executando sob o mesmo SID.
- `wx` e comparação de bytes/hashes evitam sobrescrita em retomada. Arquivo
  parcial divergente é recusado; arquivos extras/ausentes também. O manifesto
  final só é escrito após os arquivos de dados serem conferidos. Interrupção
  pode deixar arquivo parcial e exigir novo UUID, conforme documentado.
  Estado/manifesto contêm endpoints locais sem credenciais; erros do CLI são
  códigos restritos, sem conteúdo livre de drivers/HTTP/parsers.

A triagem continuará **heurística** após as correções. Não deve declarar
ausência absoluta de segredos/PII em imagens, ofuscação ou conteúdo não extraído.
O pacote deve permanecer privado e não autoriza transferência/importação remota.
Não foram encontrados outros bloqueadores concretos nesse recorte inicial.
