# Firecrawl — autorização e verificação de 16/11/2026

## Autorização vigente — resposta posterior do usuário

O usuário confirmou expressamente o modo hospedado para páginas públicas
oficiais e corrigiu o saldo/teto para **1.000 créditos**, substituindo500.
Navegação remota controlada pelo fornecedor foi aceita; permanecem validação
local de URLs, sem compras/recargas e sem repetição de cobrança incerta.
Decisão de rede resolvida: não solicitar a mesma confirmação novamente.
O GET anterior1028 não aumenta o teto para além dos1.000 autorizados.
Integração C e provas operacionais ainda precisam dos gates técnicos próprios;
essa autorização não equivale a implantação concluída ou licença de fabricante.

## Histórico anterior — teto então autorizado de500

O usuário confirmou saldo de 500 créditos, sem compras ou recargas, e autorizou
seu uso no piloto. Mencionou eventual troca de conta por iniciativa própria;
isso não autoriza trocar credenciais automaticamente nem aumentar agora o teto.

Verificação sem consumo pago: CLI v1.19.13 encontrou credenciais salvas, porém
o servidor as recusou como token inválido. A chave já presente no projeto foi
consultada separadamente, somente em memória, sem carregar dotenv/config dos
aplicativos ou clientes de banco. `GET /v2/team/credit-usage` respondeu HTTP 200,
com `remainingCredits=1028`, em `2026-11-16T13:15:01.985Z`.

**Teto autorizado permanece 500**, mesmo com saldo técnico maior. A identidade,
e-mail e titularidade da conta não foram consultados nem demonstrados. A resposta
de saldo não comprova configuração de recarga: ausência de compras/recargas foi
confirmada pelo usuário. Nenhuma alteração de faturamento ou credencial persistente.
Evidência local sem chave: `.catalogo-local/firecrawl-account-check.json`.

Essa autorização resolve a pendência de declaração do orçamento e permite
preparar o uso. Não significa que a integração paga esteja pronta: `firecrawl.js`
continua desativado no runtime. O bloco B de persistência/replay, o coordenador C,
o encerramento pós-reconciliação e o gate de navegação remota permanecem conforme
`etapa3-respostas.md` e `etapa3-firecrawl-contrato.md` até validação própria.
Também não altera condições de retenção das fontes de fabricantes.

Requisito do incremento corrente: implementar preservação íntegra de respostas
já capturadas e replay offline (bloco B), sem novo POST, respeitando autorização
conjunta alvo/fornecedor, reserva, cancelamento, revogação, permissões e histórico.
Aceite fechado em `etapa3-respostas.md`. Sem compras, produção ou chamadas pagas
neste incremento. Não contornar o gate existente usando a CLI em paralelo.
