# Etapa 7 — aceite local, 26/11/2026

**PASS:** Calculadora, Match e Comparação consomem o catálogo v2 com revisão
consistente, validade temporal, contextos e estados explícitos. Dados parciais
permanecem pesquisáveis e não autorizam cálculo ou ranking sem insumos.

Evidências:

- Gate `full` em `2026-11-26T11:27:00.430Z`: backend 94 testes, frontend 111,
  coletor 1.468 aprovados/8 skips existentes, Harness 243; lint dos três apps e
  build aprovados. Os 100 testes focais estão incluídos nos 111 do frontend.
- Playwright **14/14**, sem skip/flaky, em 375×812 e 1280×800: prova privada
  `.catalogo-local/e2e/accepted-20261126-results.json`. Exercita referências
  ICE 6.750/BEV 2.500/PHEV 50% 4.625, percentual ausente, contextos incompatíveis,
  0/1/2 famílias sem preenchimento artificial e as três telas com dados reais.
- Revisão funcional: [domínio e integração](etapa7-dominio-review.md).
  Revisão independente de [segurança e delta dos testes](etapa7-seguranca-final.md)
  sem bloqueadores no recorte. [Procedimento e prova browser](etapa7-browser.md).
- ESLint padrão passou após remover uma supressão obsoleta (11→10), sem
  adicionar exceções. Nenhuma política ou ferramenta do Harness foi alterada.

Os avisos preexistentes do audit permanecem: backend 7 e frontend 8 em produção.
A revisão delimitada registra os caminhos dos avisos relevantes ao novo frontend;
não declara segurança integral das dependências ou dos aplicativos.

Os avisos automáticos `NOT VERIFIED` do full não executam navegador/SQL/Docker.
O browser e a integração frontend↔API desta etapa estão cobertos pelas 14 jornadas;
as provas SQL, API e parser das etapas anteriores continuam referenciadas nos
respectivos aceites. Não houve nova migration, coleta paga ou gravação remota.

Limite de cobertura: quatro fichas Toyota parciais reais, sem preços ou motorização
confirmados. Resultados positivos completos usam fixtures claramente sintéticas,
sem publicação. Isto **não** aprova o piloto de 50 ou a transferência da etapa 8.
Próximo trabalho: manifesto/cobertura real, revisão estratificada e ensaio de
exportação/importação em segundo destino local, preservando os critérios do plano.
