# Originais INMETRO preservados — 04/11/2026

Aquisição direta local concluída após aprovação da correção dos logins dedicados.
A autorização foi cadastrada pelo reviewer; ingestão executada pelo login ingest.
Nenhuma chamada paga ou acesso a banco remoto.

- Fonte: `96d3f89e-34bc-44fe-a204-6d3e8b5c4642` (`inmetro`).
- Execução: `9fad97e5-88ac-4c52-ba3c-10061d189704`.
- Chave: `inmetro-originais-etapa4-2026-11-04`.
- Resultado: três tarefas `succeeded`; três originais no bronze/Storage privado.

| Documento | Artefato | Bytes | SHA-256 |
|---|---|---:|---|
| Índice oficial HTML | `34646338-fb5c-47ba-819d-94c06f79b791` | 159054 | `c97a7e4bc311ce983b28c4b16992c5a404d81c4874320ac52313f713e6a16187` |
| PDF edição 2026 | `0d320780-3ac9-46ab-baef-617c6197b267` | 3387564 | `43e928f89a526f7b59013faca3501b2b0716e5a8cdc2e097b8653638aa688ba0` |
| PDF edição 2013 | `7c14530c-a8e0-459e-8b0f-6a0769c6423f` | 805329 | `40e6bae5e3ef1b26b67e9c5d8c26afad526104602739769a78aa1bec15411620` |

Horários de captura: 17:27:03–17:27:07 UTC. URLs exatas, atribuição, condições de
uso e datas estão no manifesto ignorado
`.catalogo-local/originals/inmetro-manifest.json`. As cópias foram lidas do Storage
privado, conferidas por tamanho/SHA e assinatura `%PDF-` e salvas por hash.
O manifesto só é escrito após essas verificações.

Comandos executados (os dois últimos no coletor):

```text
node .catalogo-local/authorize-inmetro.mjs
node scripts/catalogo-local.mjs discover inmetro inmetro-originais-etapa4-2026-11-04
node scripts/catalogo-local.mjs acquire 9fad97e5-88ac-4c52-ba3c-10061d189704 3
```

Conferência e cópias: `node .catalogo-local/inspect-inmetro-acquisition.mjs`, na
raiz. Esse script operacional reutiliza cópias válidas e não interpreta PDFs.

Reutilizar esses originais para extração; não repetir a aquisição ao retomar.
A decisão de preservação privada permanece em `etapa4-originais-inmetro.md`.
O download 2013 funcionou pela URL inventariada com `@@download/file`, sem fallback.
Edição não comprova ano-modelo. Nenhum vínculo com os XLSX convertidos foi
estabelecido; nenhum valor foi publicado em silver/gold.
