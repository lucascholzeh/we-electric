# Etapa 4 — revisão independente de segurança do parser XLSX

2026-11-03. **Veredito: PASS no recorte de isolamento e extração bruta revisado.** Nenhum vetor concreto CRITICAL/HIGH, ou outro finding de segurança, foi identificado nesse recorte. Este parecer não aprova o gate completo da etapa 4, a normalização ou a publicação de dados.

**Superfície analisada:** `we-electric-data/src/catalogo/extraction/{workbook.js,worker.mjs,isolatedRunner.js}`, testes do runner por leitura, `we-electric-data/scripts/{build-catalogo-parser.mjs,verify-catalogo-parser.mjs}`, `we-electric-data/containers/catalogo-parser/Dockerfile` e a declaração/lock de SheetJS. A fronteira considera código, instalação de dependências, manifesto e daemon local confiáveis; somente o Buffer de entrada é não confiável. Não pressupõe controle adversário do host.

## Checado e limpo

- **Entrada e execução:** somente Buffer não vazio até 50 MiB; cópia antes do primeiro `await`, hash e comprimento conferidos no retorno. O host não interpreta XLSX nessa API. SheetJS fica no worker; fórmulas são preservadas como texto e não executadas pelo código revisado.
- **Comandos e caminhos:** `spawn` recebe argumentos separados, sem shell. Conteúdo, nome de aba e fórmulas não chegam a argumentos Docker ou caminhos. Nome de container aleatório validado, ID de imagem imutável, arquivo temporário fixo e rejeição dos delimitadores de mount impedem seleção de comandos/mounts pela entrada.
- **Isolamento:** daemon local fixo; rede `none`; único bind de arquivo somente leitura; raiz somente leitura; UID/GID 65534; capabilities removidas; `no-new-privileges`; nenhum workspace ou socket Docker montado. O ambiente do host não é passado ao container. O CLI recebe uma allowlist que exclui credenciais, proxies, hooks Node e contextos Docker herdados.
- **Recursos e saída:** 512 MiB sem swap adicional, heap de 384 MiB, 1 CPU, 64 PIDs e core dumps desativados. Inspeção/criação/execução compartilham prazo de 120 s. stdout é limitado a 16 MiB e stderr a 64 KiB antes de retenção adicional; estouro ou timeout encerra o CLI e conduz à remoção do container. Logs Docker estão desativados. O host valida chaves, tipos, versão, identidade da entrada e coordenadas do JSON. Diagnósticos do worker são reduzidos a códigos permitidos; stderr arbitrário não é devolvido.
- **Limpeza:** o `finally` remove apenas o nome aleatório daquela operação, sem filtros amplos ou exclusão de volumes. A exclusão recursiva do diretório verifica caminhos reais dentro do estado local e do workspace; o arquivo montado não permite criar links ou modificar o diretório host. Falha de limpeza invalida o resultado com `PARSER_CLEANUP_FAILED`.
- **Build e dependência:** contexto construído explicitamente com worker, extrator, pacote `xlsx` e manifesto mínimo; não usa a raiz do repositório. A base é registrada por digest e o build usa rede desativada; a execução usa ID de imagem e `--pull never`. Declaração e lock conferidos: tarball `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`, versão 0.20.3 e integridade SHA-512 presentes.

## Evidência e limites da conclusão

Nesta revisão foi executado `node .claude/tools/secret-scan.mjs` nos oito arquivos do recorte: **código 0, oito arquivos sem credenciais**. Não houve alteração da implementação nem execução de planilhas no host.

Foram lidos os registros já produzidos, sem repetir os testes de integração ou o Harness:

- `.catalogo-local/evidence/etapa4-isolamento.json`: três probes reais (controles, timeout, excesso de saída), recusa de entrada excedente/documento inválido e quatro XLSX. A imagem principal coincide com o manifesto: `sha256:607456dc091ea0757713821dedd57d8787a8067c3f4f502a279679a67bf1b9ce`. O código do verificador também exige ausência do container após cada probe.
- `.catalogo-local/evidence/etapa4-workbooks.json`: quatro arquivos derivados, 106.432 células reportadas, com procedência incompleta. Não constitui validação da fidelidade aos documentos oficiais.
- [Registro da dependência](etapa4-sheetjs.md): auditoria de produção já executada com zero advisories; cinco moderate na árvore de desenvolvimento ESLint/minimatch, fora desta troca. A consulta não foi repetida nesta revisão. Auditoria npm não certifica ausência de falhas em tarballs externos.

O probe de timeout usa 2 s pelo mesmo executor; não é uma espera observada de 120 s. A remoção dispõe de até 10 s adicionais ao prazo operacional. Encerramento abrupto do host ou indisponibilidade do daemon não são cobertos pela garantia de `finally`; falhas de limpeza são reportadas. Nenhum escape de container é alegado como impossível: o parecer avalia os controles concretos e as evidências disponíveis.

**Não aplicável neste recorte:** SQLi, autorização/IDOR, CSRF e XSS em interface — não há rota, query, escrita de banco ou renderização HTML nova. Dados/fórmulas permanecem não confiáveis para consumidores futuros.

**Pré-existentes / fora do escopo:** coleta Firecrawl paga B/C suspensa, gate de aquisição direta já separado, importadores legados, parser PDF, procedência oficial, normalização e publicação. Não foi realizada nova pesquisa externa ou auditoria geral do host/imagem base.
