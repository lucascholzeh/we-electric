# Etapa 8 — segurança do operador de complementos Fiat

**PASS estático delimitado; nenhum bloqueador identificado para o operador
privado revisado.** Leitura integral de `.catalogo-local/official-complements.mjs`
em 26/11/2026, SHA-256
`b3a8af48558ad2efbd26ff56457b25beda589550d2879a418f83df7339763b49`,
das três seeds MY26/MY25 em `sources.json` e de
`etapa8-fiat-complementos.md`. Foram acompanhados somente os helpers existentes
diretamente envolvidos em ambiente, autorização, C2, transporte e replay.
Não houve execução do operador, consulta DB/provider, aquisição, rede, testes
gerais ou novo audit nesta revisão. Este parecer não reabre a etapa 7.

- **Destinos e escopo:** `TARGETS` contém quatro URLs HTTPS literais, sem URL
  fornecida pelo argumento. Os três índices novos são seeds explícitas de
  `fiat_stellantis`, com `evidenceDocument`; o release já consta dessa fonte.
  `sources()` exige seed exata, host/caminho permitido, URL no documento, IDs
  fixos Fiat/Firecrawl, retenção aprovada e termos presentes. O grant usa reviewer,
  parâmetros SQL e os termos atuais desses mesmos dois IDs. O limite de URL é
  imposto pelo operador/payload; a autorização persistida existente é por
  fonte/provedor/termos. Não cria outra fonte nem modifica seus termos históricos.
- **Credenciais:** o legado `.env` é lido apenas para extrair nominalmente uma
  única `FIRECRAWL_API_KEY`, sem carregá-lo como configuração. Seu hash deve
  coincidir com a credencial anterior. Os filhos recebem o ambiente filtrado
  por `localChildEnvironment`, que remove Firecrawl/Supabase/DB/PG/OpenAI; somente
  a chave selecionada é reinjetada nas chamadas que a requerem. `execFile` usa
  Node direto, argumentos separados e buffers privados; erros externos são
  substituídos por código genérico e a saída é verificada contra a chave antes
  de ser usada. Role e Storage vêm dos arquivos locais próprios; o Storage tem
  URL loopback fixa, bucket privado e redirect proibido. O helper de ambiente
  é uma denylist das classes conhecidas, **não um isolamento universal de todo
  segredo ou código de um shell hostil**; o aceite pressupõe operador/shell
  local confiável. Não há exposição identificada das credenciais operacionais
  pelos caminhos de saída/persistência revistos.
- **HTTPS e saldo:** a consulta usa `https.request` para o endpoint fixo
  `/v2/team/credit-usage`, TLS validado, sem agente compartilhado, limite de
  64 KiB e timeout. HTTPS nativo não segue redirects; o código exige status 200.
  A aquisição permanece no transporte C2 existente: endpoint fixo, DNS público
  validado e fixado, TLS e redirects rejeitados. Nenhuma URL de resposta redefine
  destino, comando ou header de autenticação.
- **Teto:** o operador exige a política existente
  `a7e117fb-b15e-4dda-b025-9fa7fb7343a9`, contrato 2, limite/cap 1000 e orçamento
  não suspenso. Exige reservas anteriores reconciliadas e compara o comprometido
  do CLI com a soma cobrada do ledger. O saldo remoto não aumenta o teto nem
  reaprova política: com os valores informados pelo responsável, 1024 disponíveis
  no provedor e 4 comprometidos continuam significando **996 restantes no teto**.
  Não existe rota de purchase, top-up ou escrita de `userConfirmed` neste operador.
  A reserva SQL existente mantém lock do orçamento e reserva uma unidade por
  request C2; `rawHtml`, `parsers: []`, `proxy: basic` e `max_attempts=1` são
  conferidos também no contexto persistido.
- **Idempotência e incerteza:** runKey e arquivos por target são determinísticos;
  enqueue existente usa chaves idempotentes e rejeita payload divergente. Arquivos
  já presentes só são reutilizados com bytes iguais. `dispatch-started.json` é
  criado exclusivamente (`wx`) e sincronizado **antes** de `paid-acquire ... 1`.
  Uma nova chamada que encontra o marcador devolve estado sem enviar novamente;
  marcador ilegível também falha fechado. O coordenador/SQL existente rejeita
  segunda reserva da mesma task e preserva compromisso incerto. Não há recovery,
  retry, paid-review ou paid-finish exposto pelo operador.
- **Baseline e inspeção:** `status` salva/reconfere baseline com owner local em
  transação read-only; operações posteriores exigem esse baseline antes de grants
  ou dispatch. Compara migrations/hashes, revisão Gold ativa, contagens sensíveis
  e preservação das linhas anteriores do ledger. `inspect` relê resposta completa
  já preservada com hashes, autorização vigente e Storage privado; decodifica o
  envelope JSON, sem interpretar HTML, executar parser ou criar Silver/Gold.
  `creditsUsed` só é reportado se inteiro não negativo; cobrança permanece
  `ROOT_REVIEW_REQUIRED`, sem inferência nem reconciliação automática.

O arquivo de inventário está untracked no checkout atual, portanto não há diff
Git utilizável para provar seu histórico completo. A conclusão sobre as seeds
limita-se às três entradas nomeadas e aos destinos usados pelo operador.
O estado real de grants, saldo e ledger será conferido pelo responsável na
execução; os números acima são contexto informado, não uma consulta desta revisão.
O aceite exige preservar os arquivos privados/marcador e não substituir a
revisão humana da resposta e da cobrança.
