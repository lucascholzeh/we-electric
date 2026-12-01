# Toyota Silver — revisão funcional independente

Revisão estática limitada em 22/11/2026: host, SQL 14, verificador e operador principal; sem banco, testes, rede ou escrita de produto nesta revisão.
Sem novo bloqueador funcional encontrado no código examinado. A execução principal permanece condicionada ao gate descartável completo e ao hash correspondente da migration 14.
O parecer não repete a conferência independente das 516 associações nem a auditoria de segurança já documentadas.

O ramo Toyota mantém quatro candidatos de 129 campos; cada proposta operacional aprova oito valores/contextos e difere 121 campos: 32 aprovações e 484 deferências.
Staging e leitura mantêm a identidade canônica nula; somente a aplicação explícita cria uma família e quatro veículos distintos, sem geração, com 32 observações.
MY26, BR, versão, motor e transmissão exigem as referências conjuntas fechadas. Valor, contexto e evidências numéricas permanecem iguais ao payload pinado.
Leitura recompõe a fonte preservada; persistência, revisão e replay SQL revalidam a cadeia B/C sob os locks existentes, antes dos locks Silver.
Lease é revalidado após espera e antes do retorno; chave de replay antecede stale-head. Locks de candidato, lote e IDs canônicos serializam aprovações concorrentes.
Os dispatchers preservam os ramos legados e acrescentam encaminhamento Toyota; o teste estático compara seu restante com a migration 13.

O operador usa as formas reais da CLI; gera propostas completas antes de apply, reaproveita arquivos exclusivos com digest e recupera staging concluído pelo estado real do banco.
O baseline exige 13 migrations, 29 artefatos/objetos, 5.220 candidatos, nove lotes, 11 revisões, 429 decisões e dois créditos comprometidos.
Após upgrade, preserva o hash de cada linha anterior e restringe adições aos vínculos Toyota; check e replay comparam snapshots, e reuse permite apenas alterações de workflow.
Inspeção exige +1 lote, +4 candidatos, +4 revisões, +516 decisões, +1 família, +4 veículos e +32 observações, conferindo conteúdo, referências e ator reviewer.
Gold, Storage, artefatos e registros pagos ficam cobertos pela preservação integral. O hash 14 capturado no baseline deve ser comparado ao relatório PASS antes do upgrade manual.

Evidência final conferida: `verification-cycle1-1795365555731.json`, PASS em 22/11/2026 às 16:40:12.505Z, com 12 gates, quatro veículos, 32 observações e 516 decisões no descartável.
Hash SQL 14: `2549dac5f6a764e60ff909140bb1b12cd7ddfba750002e5a2a4424f9792a2c58`; zero chamadas pagas, downloads, parser ou transportes proibidos. Os ensaios FAIL anteriores permanecem históricos.
Gate descartável aprovado; a liberação principal segue condicionada aos checks finais da sessão principal, baseline com hash 14 igual e provas da aplicação local ainda pendente.
