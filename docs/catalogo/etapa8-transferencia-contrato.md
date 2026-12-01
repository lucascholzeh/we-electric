# Etapa 8 — contrato do pacote local de transferência

Executa a transferência já prevista no plano: estrutura pelas migrations,
registros por importação controlada e documentos por Storage privado. O pacote
parcial pode ser ensaiado antes de completar o piloto, com cobertura declarada;
isso não satisfaz a meta de 50 nem a revisão estratificada de 20.

## Exportação

- Origem fixa local, validada antes de qualquer conexão; transação SQL
  `REPEATABLE READ READ ONLY`, timezone UTC. Sem consultas de dados de
  `auth`, `public`, `vault` ou de catálogos de senhas/papéis.
- Allowlist explícita das tabelas de bronze/silver/gold/catalogo_ops, incluindo
  histórico necessário às validações da publicação. Inventário inicial seguro:
  `.catalogo-local/transfer-schema-inventory.json`, 47 tabelas/visões; diferenciar
  tabelas reais de visões antes de exportar. Coluna/tabela inesperada exige revisão.
- JSONL por tabela, linhas canônicas produzidas pelo PostgreSQL como texto;
  não converter números ou timestamps pelo parser JavaScript. Ordenação estável,
  contagens e SHA-256 por arquivo. Manifesto registra versão, migrations e hashes,
  revisão ativa, proveniência, limites e cobertura do piloto.
- Documentos lidos somente do Storage local privado pelo cliente já existente,
  verificados contra hash/tamanho de cada artefato. Arquivos locais identificados
  por SHA-256, sem transformar URLs/chaves de Storage em caminhos arbitrários.
- Pacote privado ignorado pelo Git, sem credenciais/configurações de ambiente,
  usuários/perfis, logs do sistema ou dados pessoais desnecessários. Verificar
  payloads operacionais e documentos; falhar sem publicar o pacote se houver
  segredo ou conteúdo pessoal não necessário. Não incluir arquivos `.env`.
- Publicar manifesto de conclusão apenas após verificar todos os arquivos.
  Interrupção deixa pacote explicitamente incompleto; retomada valida os hashes
  existentes, sem sobrescrever divergências nem repetir aquisição externa.

## Destino e importação — ainda não implementados

Segundo Supabase local com projeto/volumes e portas próprios, somente loopback;
não reutilizar o principal como destino. Instalar as mesmas migrations, conferir
hashes/versões/permissões e exigir destino vazio salvo seeds iguais de migrations.
Não transportar senhas, memberships ou ACLs da origem.

Importação deve validar o pacote inteiro antes de escrever, reconciliar seeds,
FKs e referências, preservar revisões imutáveis e ativar o ponteiro por último.
Não introduzir bypass permanente de triggers ou permissões para restaurar dados.
Estratégia de carga e ciclos de FK depende da inspeção real do schema e revisão
independente antes da implementação. Uma falha não pode deixar publicação parcial.

Provas obrigatórias: pacote alterado/arquivo ausente recusados; interrupção e
retomada; importação idempotente; contagens/FKs/hashes reconciliados; leitura da
mesma revisão no destino; reversão ao estado anterior sem afetar o principal.
Ensaio local não valida nem autoriza migração para o Supabase remoto.
