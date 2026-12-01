# Etapa 4 — isolamento local do parser de planilhas

O host entrega somente uma copia de bytes adquiridos a um container descartavel. A API `extractWorkbookIsolated({ bytes })` copia o Buffer antes do primeiro `await`, calcula SHA-256 e limita a entrada a 50 MiB. SheetJS 0.20.3 interpreta a planilha exclusivamente dentro do container. O host valida o JSON, a versao do parser, o SHA-256, o comprimento da entrada e as coordenadas de cada celula antes de devolver o resultado.

## Imagem e contexto

`node scripts/build-catalogo-parser.mjs`, a partir de `we-electric-data`, prepara um contexto temporario em `.catalogo-local/parser/` com somente Dockerfile, worker, extrator puro, package.json minimo e o pacote instalado `xlsx` cuja versao deve ser exatamente 0.20.3. A raiz do repositorio nunca e usada como contexto. Arquivos de ambiente, configuracoes de conta e dependencias da aplicacao nao sao copiados.

O build baixa a base oficial `node:24-slim`, registra seu digest e usa esse digest no `FROM`. O build executa sem rede. `.catalogo-local/parser/image.json` registra o ID imutavel da imagem resultante. Cada execucao inspeciona esse ID e passa o proprio `sha256:...` ao Docker com `--pull never`; a tag local nao seleciona o parser em execucao. Atualizacoes do worker/extrator exigem reconstruir a imagem e repetir a verificacao.

## Restricoes fixas

| Controle | Valor aplicado |
| --- | --- |
| Docker | daemon local fixo; DOCKER_HOST/CONTEXT externos nao herdados |
| Rede | `none`, sem publicacao de portas |
| Entrada | um unico bind de arquivo, somente leitura, `/input/document.xlsx` |
| Sistema de arquivos | raiz somente leitura, sem workspace ou Docker socket montados |
| Usuario | UID/GID 65534 |
| Privilegios | todas capabilities removidas; `no-new-privileges` |
| Memoria | 512 MiB, swap adicional proibida; heap Node 384 MiB |
| CPU/processos | 1 CPU; 64 PIDs; core dumps desativados |
| Prazo | 120 segundos compartilhados pela inspecao/criacao/execucao |
| Saida | stdout ate 16 MiB; stderr ate 64 KiB; logs Docker desativados |
| Ambiente | nenhuma variavel do host passada ao container |

O processo Docker recebe apenas variaveis necessarias para localizar o executavel e o sistema operacional. Credenciais, proxies e hooks Node do ambiente do host sao excluidos por allowlist. Os valores padrao da imagem Node permanecem no ambiente do container.

Cada operacao usa nome aleatorio validado. Em sucesso, falha, estouro de saida ou timeout, o `finally` remove somente esse container com `docker rm --force`, sem remover volumes. Arquivos temporarios sao removidos apenas depois de verificar seus caminhos reais dentro de `.catalogo-local/parser/` e do workspace. Falhas de limpeza resultam em `PARSER_CLEANUP_FAILED`; nao sao ocultadas por uma resposta de sucesso. O encerramento forcado do processo host ou do daemon continua fora da garantia de `finally`.

## Verificacao reproduzivel

Executar a partir de `we-electric-data`:

```powershell
node scripts/build-catalogo-parser.mjs
node node_modules/vitest/vitest.mjs run src/catalogo/extraction/isolatedRunner.test.js
node scripts/verify-catalogo-parser.mjs
```

O verificador constroi uma imagem diagnostica separada substituindo apenas o worker, a partir do ID da imagem principal. Ela recebe exatamente os argumentos de endurecimento usados pela API. Probes reais confirmam escrita proibida na raiz e entrada, UID, capabilities zeradas, `NoNewPrivs`, ausencia da variavel sentinela/credenciais, ausencia de workspace/socket Docker, somente interface loopback e falha de conexao TCP externa. A inspecao Docker confirma memoria, CPU, PIDs, rede e o unico mount somente leitura.

Outros probes geram mais de 16 MiB para verificar rejeicao, e mantem um worker ativo para verificar timeout e remocao. O teste de timeout usa 2 segundos pelo mesmo executor limitado; o prazo fixo da API de producao permanece 120 segundos. Uma entrada maior que 50 MiB e recusada antes de iniciar Docker. Um documento invalido executado no container retorna apenas o codigo generico permitido `WORKBOOK_FORMAT`. A limpeza dos containers diagnosticos e conferida depois de cada caso.

O verificador tambem extrai os quatro XLSX locais convertidos (2023–2026 no nome de arquivo) exclusivamente nos containers. Registra SHA-256, nomes de abas, contagem e primeiras celulas. Repete uma extracao para confirmar resultado identico, alterando o Buffer do chamador logo depois de iniciar para comprovar a copia antecipada. Os arquivos permanecem classificados como derivados de proveniencia incompleta: o nome nao estabelece ano do conteudo nem parentesco com PDF.

Evidencias locais ignoradas pelo Git:

- `.catalogo-local/evidence/etapa4-isolamento.json`: imagem, limites e probes.
- `.catalogo-local/evidence/etapa4-workbooks.json`: hashes e amostras das quatro planilhas.

Este bloco nao adiciona parser PDF, normalizacao, acesso a banco, fontes externas ou coleta paga. O teto de 500 paginas fica reservado para a etapa que introduzir PDF.
