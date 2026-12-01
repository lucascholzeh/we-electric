# Plano oficial — Catálogo automotivo confiável do WE Electric

Fonte de intenção: plano aprovado pelo usuário, recebido em 2026-10-27. Este registro mantém os requisitos da execução; evidências e estado ficam em `execucao.md` e `matriz-requisitos.md`. Não representa trabalho concluído.

Adendo autorizado em 16/11/2026: o usuário aprovou Firecrawl hospedado em páginas
públicas oficiais, aceitando navegação remota controlada pelo fornecedor, e elevou
o teto total do piloto de 500 para **1.000 créditos**, sem compras ou recargas.
URLs continuam validadas localmente; cobrança incerta não permite repetição automática.
Não automatizar troca de conta nem aumentar o teto pelo saldo disponível.

Adendo autorizado em17/11/2026: o usuário informou confirmação presencial para
utilizar as fichas técnicas e estendeu-a às fichas que obtivermos para criar a
base. Prosseguir com preservação privada/extração conforme o plano, registrando
essa origem como declaração do usuário, sem alegar licença pública ou documento
escrito inexistente. Registro: `autorizacao-fichas-usuario-20261117.md`.
Não pedir novamente essa confirmação. Mantêm-se isolamento local, controles
de rede/créditos, atribuição, rastreabilidade, qualidade e gates sequenciais.

## Objetivo e decisões

Entregar o piloto completo local nos três aplicativos, com catálogo próprio de veículos comercializados no Brasil de todos os anos, coleta de várias fontes, documentos originais preservados e rastreabilidade por informação. Preparar transferência para o Supabase existente; produção fica para outra entrega.

| Tema | Decisão aprovada |
|---|---|
| Ambiente | Supabase local via CLI/Docker, separado de produção; serviços em loopback. |
| Arquitetura | PostgreSQL bronze, silver, gold e controle operacional; Storage privado. |
| Stack | Node.js, Express, Vue, Pinia, PostgreSQL; manter padrões existentes. |
| Fontes | Fabricantes e INMETRO; FIPE para preços; complementares conforme licença. |
| Créditos | Firecrawl: teto total `min(1000, saldo inicial verificado)`, conforme adendo de 16/11; sem compras/recargas; recarga automática desativada. Se não verificável, suspender conector pago e continuar aquisição direta. |
| Dados parciais | Fichas pesquisáveis, cálculos só com insumos válidos; sem valores inventados para completar ranking. |
| Match | Linha atual confirmada por padrão; opção histórico; foco comercial elétricos/híbridos; preservar pesos. |
| Preço | Novo: sugerido vigente. Usado: FIPE do mês corrente, ano-modelo e combustível corretos. Outros preços no histórico. |
| PHEV | Percentual elétrico informado pelo usuário (0–100%); nenhuma suposição de 50%. |
| Execução | Etapas sequenciais, risco HIGH, testes e revisão independente em cada gate. |

## Organização e identidade

Bronze armazena originais e derivados separados, respostas de APIs, extração/OCR, URL, SHA-256, edição, datas e condições de uso. Silver contém identidades UUID, identificadores externos, observações por campo, valores originais/normalizados, unidades, ciclos, combustíveis e evidências com localizador (página/tabela/célula/trecho). Gold publica projeções por revisão imutável, valores selecionados, estados e preços. Controle operacional mantém execuções, tarefas, tentativas, reservas, erros, revisões e publicações.

Identidade separa modelo, geração, versão, ano-modelo, motorização, transmissão e mercado; desconhecidos permanecem pendentes. Mapa legado inclui origem e ID: `cars:1` não é `combustion_vehicles:1`. Todo valor publicado referencia observação/evidência. Estados: confirmado, ausente, não aplicável, inválido, conflitante. Completude não é confiança.

## Aquisição e conectores

Operações independentes: descobrir, adquirir, extrair, normalizar, resolver identidades, preparar publicação, publicar, reprocessar e exportar. Preservar documento antes de interpretar; reprocessar sem nova chamada paga. Descobrir páginas comerciais, imprensa, manuais anuais, fichas técnicas e publicações oficiais.

Conectores iniciais: Chevrolet, Volkswagen, Fiat/Stellantis, BYD e Toyota, com configuração e interpretação próprias e utilitários comuns. INMETRO aceita documentos oficiais e planilhas locais: conversões locais são derivados sem procedência oficial completa até vínculo ao original. Parallelum/FIPE: respeitar limites e retenção; armazenamento permanente desativado se licença incompatível. FichaCompleta e AutoData são complementares, deixando de ser dependências obrigatórias do produto.

Dependências aprovadas, sem atualização geral dos frameworks: HTTP nativo Node, Cheerio, PDF.js textual com página/posição, SheetJS 0.20.3 pela distribuição oficial (compatibilidade com planilhas e integridade no lockfile), Firecrawl HTTP v2 substituindo SDK antigo, Supabase CLI como devDependency do coletor, Playwright Test como devDependency do frontend. Fixar versões compatíveis com Node 24 e reavaliar advisories.

Firecrawl exige reserva prévia, limite de páginas e reconciliação. Timeout de cobrança incerta não repete automaticamente. Originais e respostas permitem reprocessamento offline.

## Normalização e publicação

- Separar ano-modelo/fabricação/edição/publicação; aceitar anteriores a 2015.
- Distinguir BEV, HEV, PHEV, MHEV e combustão; combustível é atributo independente.
- Consumo preserva combustível, modo, cenário e ciclo. `km/le` nunca vira `km/kWh` diretamente. Conversão identificada de MJ/km é permitida apenas para energia elétrica clara; híbrido combinado não vira consumo elétrico.
- Potência térmica, elétrica e combinada declarada são independentes. Não somar motores.
- Autonomia elétrica/total e ciclo separados; nunca estimar autonomia para Match multiplicando tanque e consumo.
- Similaridade textual gera candidato, nunca associação aprovada automaticamente.
- Extração parcial não apaga confirmado; correção explícita é versionada.
- Precedência por campo: fabricante (técnica/equipamentos), INMETRO (medições do programa), FIPE (sua referência). Conflitos comparáveis aguardam resolução evidenciada.
- Cobrir identificação, motor, potência, torque, desempenho, consumo, autonomia, bateria, recarga, câmbio, dimensões, peso, capacidades, emissões e preços. Preservar equipamentos/segurança/garantias/adicionais estruturados e documento integral.
- Publicação validada é imutável; troca ativa atômica; reversão preserva histórico; execução parcial não afeta ativo.

## API e temporalidade

`/api/v2/catalogo`: `GET /veiculos`, `/veiculos/:id`, `/veiculos/:id/precos`, `/filtros`, `/revisao`. Listagem paginada com filtros de marca, nome, anos, motorização, combustível, novo/usado, atual/histórico. Envelope `success/data` mais revisão, instante de avaliação, expiração e cursor. Padrão 50, máximo 100, ordem estável.

Lista/detalhe/preços/filtros aceitam a mesma revisão explícita; revisão indisponível gera erro identificável e cliente reinicia sem misturar snapshots. V1 preserva formatos/IDs com adaptadores sem truncamento silencioso; identificador externo desconhecido gera erro explícito. GET não coleta nem escreve cache externo.

Linha atual requer evidência comercial do fabricante verificada há no máximo 30 dias, nunca só ano recente. Preço sugerido exige vigência, vencimento explícito e revalidação máxima de 30 dias. FIPE atual exige mês corrente em `America/Sao_Paulo`. Histórico permanece consultável como histórico. Validade reavaliada sem publicação. Cache/cursor expira no mínimo entre 15 minutos e vencimento relevante.

## Fluxos do produto

Calculadora: seletores suportam histórico, motorização e combustível; corrigir `consumoL` de combustão. BEV usa energia validada; HEV/MHEV só combustível, sem recarga externa. PHEV exige percentual e, quando ambos os modos participam, medições compatíveis de ambos. Calcular quantidade por distância. Sem consumo combinado, cenário misto usa hipótese explícita 50% cidade/50% estrada, ponderando gasto e não média de km/L. Preços de energia/combustível são hipóteses editáveis e identificadas.

Match: preservar pesos/intenção comercial; exigir preço vigente, lugares, porta-malas, autonomia apropriada e consumos do cenário; potência/aceleração quando usadas pela prioridade ou viagem. Excluir ausentes/vencidos/inválidos/conflitantes com motivos. Deduplicar por família canônica; percorrer todas as páginas da mesma revisão antes do ranking. Retornar só candidatos válidos (inclusive menos de três/zero). Justificativas só afirmam características sustentadas.

Comparação: exibir parcial e estados claros; vantagens/vencedores só com métricas disponíveis/comparáveis; mostrar contexto de preço, unidade e ciclo. Cache por veículo/revisão/compra/expiração. Nomes de fornecedores não aparecem na UI.

## Etapas e gates

| Etapa | Entrega | Evidência obrigatória para avançar |
|---|---|---|
| 0 | Escopo Harness, plano salvo, contratos, matriz requisito/teste, baseline/dependências | Validação inicial, falhas existentes separadas de regressões, zero acesso a produção. |
| 1 | Supabase local/CLI, configuração três apps por operação, DDL fora boot | Rejeitar DB/Storage remotos antes de conectar, testes sem chaves externas, bind loopback. |
| 2 | Migrações bronze/silver/gold/controle, bucket, mapa legado, baseline legado | Banco vazio e fixtures legadas, FKs, colisões, permissões, usuários/perfis preservados. |
| 3 | Descoberta/downloads/hashes/fila/orçamento | Idempotência, retomada, registro falhas/limites, teto de créditos. |
| 4 | INMETRO/HTML/PDF/OCR/normalização/revisão | Fixtures reais representativas, abas/cabeçalhos/revisões, versões parecidas, anos antigos, unidades/combustíveis/conflitos/ausências; offline reproduzível. |
| 5 | Políticas, projeções, publicação atômica/reversão | Evidência por valor, parcial não altera ativo, correções/rollback históricos, expiração sem release. |
| 6 | API v2, v1, Zod, revisão/paginação/elegibilidade | HTTP local, filtros/IDs/404/cursor/publicação concorrente, GET sem escrita. |
| 7 | Calculadora/Match/Comparação, cálculos/cache/preços/dados parciais | Unitários e Playwright 375px/desktop, referências numéricas. |
| 8 | Coleta real, cobertura, transferência/importação segundo destino local | Reconciliar registros/referências/hashes, retomada/reprocessamento/reversão; zero escrita remota. |
| 9 | Auditoria, evidências, operação, pendências/memória | Harness full, revisão independente, nenhum impedimento relacionado. |

Cada etapa depende da aprovação técnica da anterior com evidência, não de nova confirmação do usuário. Ciclo: analisar → implementar → testar → revisar → corrigir → retestar → gate. Orchestrator mantém escopo; tester valida; reviewer e security-reviewer podem atuar em paralelo; etapas dependentes permanecem sequenciais. Máximo três ciclos de correção por etapa; falha relevante restante interrompe avanço e gera relatório. Scripts Harness são explícitos, sem presumir hooks ativos no Codex. Não alterar Harness ou suprimir testes para aprovar.

Validações: `node .claude/tools/validate.mjs --level quick|standard|full`. HIGH exige full; integração/migração/parsers isolados/Playwright exigem comandos e evidências adicionais.

Casos obrigatórios: idempotência registros/observações/preços; interrupção/retomada/rollback; motorizações/câmbios/IDs colidentes; preservação após parcial; gasolina/etanol/diesel/eletricidade/unidades extras; recusa de conversões/comparações incompatíveis; PHEV 0/100/intermediário/ausente; campos obrigatórios do Match; virada de mês FIPE e prazo de 30 dias; revisão entre lista/detalhe; paginação sintética maior que piloto; três fluxos mobile/desktop.

## Segurança

Domínios/CDNs permitidos por configuração. HTTPS, IP público validado em cada redirecionamento e conexão presa ao IP validado. Parsers em container sem rede/credenciais/banco/workspace, entrada somente leitura. Limites: 50 MiB/documento, 500 páginas, 120 segundos, 512 MiB, 1 CPU; excesso gera diagnóstico/revisão. Bronze/silver/controle privados; API lê gold com permissões restritas. Logs/exportações sem credenciais ou dados pessoais desnecessários. Vulnerabilidades HIGH/CRITICAL relacionadas bloqueiam entrega; preexistentes fora do escopo registradas.

Exceção expressamente autorizada no adendo de 16/11: na aquisição hospedada
Firecrawl de páginas públicas oficiais, a navegação remota fica sob controle do
fornecedor; não se afirma pinning local dos seus acessos. Continuam a validação
local de URL/domínio/caminho/IP público, HTTPS com destino API fixo e credencial
protegida, orçamento reservado antes do envio e ausência de retry incerto.
O pinning de cada conexão permanece obrigatório para downloads diretos locais.
Essa autorização não altera condições de retenção das fontes nem controles dos
parsers locais e não habilita compras, extras pagos ou planos Enterprise.

## Piloto, transferência e limites

Manifesto: 50 versões/anos distintos, marcas dos cinco conectores: 20 combustão/flex (≥10 anteriores a 2015), 15 BEV, 5 HEV, 5 PHEV, 5 MHEV. Pode ampliar até 100 mantendo orçamento. Todos exigem evidência de identidade. Revisão independente estratificada de 20 em todos os campos prioritários publicados. Cinquenta registros não significa cinquenta fichas completas/elegíveis. Falta de fonte/cobertura vira pendência sem inventar dados/reduzir critérios.

Entrega: três apps locais; pipeline modular; piloto/relatórios de cobertura/divergências/exclusões/créditos; testes/evidências; migrations e pacote com manifesto/registros/documentos; ensaio no segundo destino local e rollback; operação/decisões na memória Harness.

Transferência futura separa estrutura (migrations), registros (importação controlada) e documentos (Storage). Antes de produção: diferenças de esquema, capacidade, permissões, dados existentes e backup. Ensaio local não valida remoto.

Fora do escopo: acessar/modificar produção, novo Supabase hospedado, compras/créditos/licenças, todo mercado/histórico, painel administrativo, infraestrutura distribuída, redesign, troca de auth, novos pesos comerciais, alterações de hooks/políticas/ferramentas Harness.

## Referências aprovadas

- [SheetJS oficial](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/)
- [Firecrawl document parsing](https://docs.firecrawl.dev/features/document-parsing)
- [Metodologia INMETRO](https://www.gov.br/inmetro/pt-br/acesso-a-informacao/perguntas-frequentes/avaliacao-da-conformidade/etiquetagem-para-veiculos-leves/como-e-calculado-o-consumo-dos-carros-eletricos/)
- [Supabase migrations](https://supabase.com/docs/guides/local-development/database-migrations)
- [Orchestrator](../../.claude/skills/orchestrator/SKILL.md)
