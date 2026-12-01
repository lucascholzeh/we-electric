# Etapa 8 — primeiro bloco verificável do manifesto

Em 26/11/2026, o [manifesto](../../we-electric-data/pilot/manifest.json) contém **três versões/anos documentais ICE**, Toyota Corolla Cross XRX, XRE e XR 2.0 flex MY26 BR. O [inventário revisado](etapa8-inventario-evidencias.md#primeiro-bloco-do-manifesto) registra a decisão e seus limites. Cada entrada preserva veículo, candidato, ano-modelo, mercado, motor/câmbio, extração UUID, SHA-256 dos bytes do envelope e localizadores por campo. Páginas e itens são índices de base zero no JSON; p9/i23 corresponde a `result.pages[8].items[23]`.

A classificação tem estado `documentary_proposed`; o manifesto tem estado `documentary_classification_only`. O título MY26 fundamenta ano-modelo 2026; a evidência comercial individual fundamenta BR. A linha “Combustão”, a coluna da versão, o motor 2.0 e o N/A das linhas elétricas fundamentam a cota ICE. **Não houve promoção de propulsão canônica:** Silver e Gold continuam com `powertrain=null`. O XRX Hybrid 1.8 permanece fora deste bloco enquanto o subtipo aplicável ao MY26 BR não tiver prova suficiente.

O [validador puro](../../we-electric-data/src/catalogo/pilot/manifest.js) fixa as metas em código: mínimo de 50, ampliável até 100, incluindo pelo menos 20 ICE (dez anteriores a 2015), 15 BEV, cinco HEV, cinco PHEV e cinco MHEV. Rejeita metas fornecidas no JSON, tipos/estados incorretos, ano de edição/fabricação no lugar de ano-modelo, fontes/localizadores ausentes, propulsão fora do enum ou incoerente com a declaração documental, UUIDs repetidos e identidade versão/ano repetida. Motor, câmbio e mercado distinguem configurações quando documentados; omitir motor/câmbio não cria uma identidade nova. A validação estrutural não substitui revisão do conteúdo da fonte. `compositionComplete` e seu alias `complete` verificam somente as cotas documentadas do manifesto, sem atestar completude de ficha, cálculo ou aceite final do piloto. A cobertura acima das metas mínimas é informativa e não impede a expansão até 100.

| Cota | Atual | Faltante |
|---|---:|---:|
| ICE | 3 | 17 |
| ICE anterior a 2015, incluído nos 20 | 0 | 10 |
| BEV | 0 | 15 |
| HEV | 0 | 5 |
| PHEV | 0 | 5 |
| MHEV | 0 | 5 |
| Total | 3 | 47 |

Executar em `we-electric-data`:

```powershell
node node_modules/vitest/vitest.mjs run src/catalogo/pilot/manifest.test.js
node scripts/verify-catalogo-pilot.mjs
```

Os 25 testes focais passam: manifesto real insuficiente, conjuntos explicitamente sintéticos de 50, 51 e 100 com cotas atendidas e dez antigos, rejeição de 101 e troca insuficiente de cota, duplicações, tentativa de baixar metas, referências ausentes e classificação inválida. A fixture sintética serve somente à validação; não é publicada nem constitui evidência documental nova. ESLint focal aprovado.

A CLI local, delimitada às três identidades do inventário, passou com `verifiedEntries=3`, `complete=false` e `compositionComplete=false`. Confere a identidade canônica Silver e a revisão Gold `73c4e4d6-0228-4d99-a506-ff03c39b8871`, revisão/candidato/batch, UUID/SHA da extração, hash canônico do resultado, hash dos bytes locais, localizadores e documento de decisão. Usa exclusivamente `assertLocalUrl(LOCAL_DATABASE_URL)` e transação `READ ONLY`, com resumo no stdout e relatório privado em `.catalogo-local/pilot/`. Não carrega dotenv, cria credenciais, adquire dados ou grava no banco. Evidência: [relatório local](../../.catalogo-local/pilot/verification-2026-11-26T11-46-18-644Z-312935e3-7d48-4b44-b21f-cdff5528903e.json).

Permanecem pendentes 47 identidades/anos com evidência, incluindo dez ICE históricos, a revisão independente estratificada de 20 no conjunto final e o ensaio de transferência para segundo destino local. Este bloco não declara o piloto de 50 completo nem altera o [aceite da etapa 7](etapa7-aceite.md).
