# WE Electric — Instruções do projeto

Monorepo com dois apps:
- `BackEnd-WEElectric/` — API Node.js (Express, controllers/services/repositories/validations).
- `FrontEnd-WEElectric/` — SPA Vue (components, views, stores, router, services).

## Princípios de UI — Mobile-First (obrigatório)

Todo trabalho de frontend neste repositório deve ser pensado e implementado mobile-first:

- Escreva o CSS base para viewports pequenos (≥320px) primeiro. Desktop é progressive enhancement via `@media (min-width: ...)` — nunca `max-width`.
- Layouts começam em coluna única e empilhamento vertical; grids/multi-coluna só aparecem em breakpoints maiores.
- Alvos de toque mínimos de 44×44px. Ações primárias dentro da área de alcance do polegar.
- Prefira unidades fluidas (`clamp()`, `rem`, `%`, `vw`) em vez de pixels fixos para tipografia e espaçamento.
- Antes de considerar qualquer tarefa de UI concluída, valide o layout em ~375px de largura. Só depois refine tablet/desktop.
- Ao editar componentes em `FrontEnd-WEElectric/src/components/` e `src/views/`, preserve os breakpoints já estabelecidos (ver `Navbar.vue`, `AreaCondutorView.vue` como referência).
