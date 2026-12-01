# Revisão da espera de recuperação local

Data: 2026-11-09. Escopo: revisão funcional e de segurança da alteração de configuração da recuperação do PostgreSQL local; sem operação Docker nesta revisão.

## Requisito e alteração

Permitir que o PostgreSQL conclua uma recuperação após interrupção do Docker que ultrapasse dois minutos, mantendo uma espera finita e os controles existentes.

Em `we-electric-data/supabase/config.toml`, seção `[db]`, alterar `health_timeout = "2m"` para `health_timeout = "10m"`. Os dois comentários acrescentados explicam a recuperação e a preservação dos health checks. Não há mudança da política do Harness.

A leitura anterior registrou `2m`; a leitura independente posterior confirmou `10m` e os comentários. `git diff` desse arquivo retornou vazio, inclusive sem a condensação do RTK; portanto esta revisão não apresenta essa saída como prova de um delta contra uma base versionada.

## Evidência de suporte na CLI 2.75.0

A versão instalada foi confirmada como `2.75.0` na etapa de diagnóstico. Fontes oficiais fixadas nessa versão:

- [Definição da configuração](https://github.com/supabase/cli/blob/v2.75.0/pkg/config/db.go#L77): `HealthTimeout` usa `time.Duration` e a chave TOML `health_timeout`.
- [Modelo de configuração](https://github.com/supabase/cli/blob/v2.75.0/pkg/config/templates/config.toml#L29): documenta a duração máxima de espera pela saúde do banco; o padrão é `2m`.
- [Inicialização do banco](https://github.com/supabase/cli/blob/v2.75.0/internal/db/start/start.go#L173): a espera recebe `utils.Config.Db.HealthTimeout`; a política realiza tentativas a cada segundo até o limite configurado.
- [Health check do banco](https://github.com/supabase/cli/blob/v2.75.0/internal/db/start/start.go#L80): continua usando `pg_isready` no PostgreSQL local.
- [Caminho de supabase start](https://github.com/supabase/cli/blob/v2.75.0/internal/start/start.go#L227): chama a inicialização do banco antes de iniciar os demais serviços.

O limite de dez minutos é da espera de saúde do banco. Downloads, inicialização dos outros serviços e encerramento podem aumentar a duração total do comando.

## Revisão funcional e de segurança

Resultado: **PASS para a alteração de configuração, sem findings bloqueantes no escopo**.

- O wrapper `we-electric-data/scripts/supabase-local.mjs:88` copia a configuração fonte para o runtime antes da execução. Assim, o novo valor chega à CLI; uma edição exclusiva do runtime seria sobrescrita.
- O wrapper exige CLI `2.75.0`, chama `start` sem `--ignore-health-check` e só executa as verificações posteriores após a conclusão bem-sucedida. O timeout maior mantém a exigência de prontidão.
- O delta não altera parâmetros do PostgreSQL nem desabilita `fsync`. A recuperação continua responsável pela sincronização dos dados; o valor efetivo de `fsync` ainda exige consulta ao banco em execução.
- A alteração não muda portas, projeto, rede, imagens, ambiente ou credenciais. Foram relidos os controles existentes: ambiente do subprocesso filtrado, runtime sem `.env` e sem vínculo remoto, proxy Docker com restrição a loopback e projeto autorizado, além da verificação posterior das portas `15421` e `15422` em loopback. Nenhuma credencial ou `.env` de produção foi acessado nesta revisão.
- O tratamento existente de falha continua encerrando os containers pelo wrapper e preservando volumes. O limite maior evita o corte aos dois minutos, mas não garante recuperação em dez minutos caso haja um problema de armazenamento.

## Aceite e validação pendente

| Critério | Estado nesta revisão |
| --- | --- |
| Espera do banco finita em dez minutos, suportada pela CLI fixada | PASS por leitura da configuração e do código oficial da versão |
| Health check permanece obrigatório | PASS por leitura da chamada do wrapper e da implementação oficial |
| Nenhuma alteração de fsync ou dos controles de isolamento | PASS para o delta de configuração e leitura dos controles existentes |
| Nenhuma alteração da política do Harness | PASS no escopo desta correção |
| Recuperação real conclui e banco fica pronto | NOT VERIFIED; execução pertence à sessão principal |
| Banco em execução confirma `pg_is_in_recovery() = false` e `current_setting('fsync') = 'on'` | NOT VERIFIED; consulta local pendente na sessão principal |
| Verificação real de portas, migrações e operação do catálogo | NOT VERIFIED; pendente na sessão principal |

Não foram repetidos testes amplos, CLI help ou versionamento nesta revisão. A sessão principal executa os gates e a operação real. Se o limite de dez minutos for atingido, preservar os logs e investigar I/O antes de repetir a inicialização; não considerar a recuperação concluída apenas com esta revisão estática.

## Verificação operacional posterior pelo coordenador

Start real PASS após a mudança; wrapper confirmou exclusivamente loopback15421/15422. Snapshot SQL local confirmou `recovering=false`, `fsync=on`. Histórico antes da migration continha exatamente quatro entradas; após a aplicação local aprovada contém cinco. CLI silver concluiu staging448/reuso/paginação e review defer sem alterar bronze/Storage/usuários/identidades/observações/gold. Evidência de antes/depois em `.catalogo-local/silver-principal/verification.json`, `2026-11-10T02:43:00.504Z`. Os três itens operacionais antes marcados NOT VERIFIED na revisão estática estão agora verificados nesse destino local. Harness full após configuração PASS `2026-11-10T02:40:58.051Z`:722/8skip,81,56,243; nenhuma política alterada.
