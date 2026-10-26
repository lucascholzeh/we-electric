# Gate 4 — Regression

**PASS quando:** a suíte completa de **cada app afetado** passou (`--level standard`) — e, em HIGH, de todos os apps
(`--level full`). Mudança em módulo compartilhado (ex.: `utils/custos.js`, usado por Calculadora, Match e Compare)
exige também conferir os consumidores (`Grep` pelo import) e, se houver UI, a tela de cada um.

**SKIPPED permitido:** LOW risk isolado (texto, classe CSS, componente sem consumidores de lógica) — declarar o motivo.

**FAIL quando:** teste que passava antes agora falha, ou um consumidor do código alterado não foi considerado.

**Evidência:** linhas `tests [app]` do `validate.mjs` + lista de consumidores verificados.
