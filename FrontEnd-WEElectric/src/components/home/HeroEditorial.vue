<template>
  <section
    class="relative overflow-hidden bg-dark
           min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
           flex items-center"
    aria-label="Apresentação da plataforma WE Electric"
  >
    <!-- Fundo base -->
    <div class="absolute inset-0 bg-mesh-primary pointer-events-none" aria-hidden="true" />

    <!-- Eletricidade atravessando o fundo: fios + pulsos + raios -->
    <div class="absolute inset-0 overflow-hidden pointer-events-none z-[1]" aria-hidden="true">
      <!-- 5 fios horizontais, lentos -->
      <span class="laser-wire wire-bright" style="top: 18%; animation-duration: 22s; animation-delay: -3s;" />
      <span class="laser-wire"             style="top: 34%; animation-duration: 28s; animation-delay: -12s; opacity: 0.55;" />
      <span class="laser-wire wire-bright" style="top: 50%; animation-duration: 20s; animation-delay: -6s;" />
      <span class="laser-wire"             style="top: 66%; animation-duration: 30s; animation-delay: -15s; opacity: 0.55;" />
      <span class="laser-wire wire-bright" style="top: 82%; animation-duration: 24s; animation-delay: -9s;" />

      <!-- Nós elétricos: pulsos brilhantes correndo nos fios -->
      <span class="energy-node" style="top: 50%; animation-duration: 12s; animation-delay: -3s;" />
      <span class="energy-node" style="top: 82%; animation-duration: 14s; animation-delay: -7s;" />

      <!-- Raios verticais distantes: flashes muito sutis ao fundo -->
      <svg class="lightning lightning-1" viewBox="0 0 100 400" preserveAspectRatio="none">
        <path d="M 50 0 L 38 80 L 60 110 L 42 200 L 65 240 L 48 320 L 55 400"
              stroke="rgba(163, 230, 53, 0.9)" stroke-width="1.2" fill="none"
              stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <svg class="lightning lightning-2" viewBox="0 0 100 400" preserveAspectRatio="none">
        <path d="M 50 0 L 62 70 L 40 130 L 58 210 L 38 280 L 56 360 L 50 400"
              stroke="rgba(163, 230, 53, 0.85)" stroke-width="1" fill="none"
              stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <svg class="lightning lightning-3" viewBox="0 0 100 400" preserveAspectRatio="none">
        <path d="M 50 0 L 40 60 L 62 140 L 44 220 L 58 290 L 46 360 L 52 400"
              stroke="rgba(163, 230, 53, 0.8)" stroke-width="1" fill="none"
              stroke-linecap="round" stroke-linejoin="round" />
      </svg>

      <!-- Aura ambiente verde pulsando suavemente -->
      <span class="electric-aura" aria-hidden="true" />
    </div>

    <!-- Grid blueprint sobreposto -->
    <div
      class="absolute inset-0 z-[2] opacity-[0.45] pointer-events-none"
      aria-hidden="true"
      style="background-image:
        linear-gradient(rgba(247,244,236,0.045) 1px, transparent 1px),
        linear-gradient(90deg, rgba(247,244,236,0.045) 1px, transparent 1px);
        background-size: 64px 64px;
        mask-image: radial-gradient(ellipse 70% 60% at 50% 40%, black 30%, transparent 80%);
        -webkit-mask-image: radial-gradient(ellipse 70% 60% at 50% 40%, black 30%, transparent 80%);"
    />

    <!-- Linhas decorativas topo/fundo -->
    <div class="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/40 to-transparent z-[3]" />
    <div class="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-primary/20 to-transparent z-[3]" />

    <!-- Metadata editorial -->
    <div class="hidden md:flex absolute top-8 left-10 items-center gap-3 z-10">
      <span class="block w-2 h-2 bg-primary rounded-full animate-pulse-soft" />
      <span class="font-mono text-[10px] text-off-white/50 tracking-[0.25em] uppercase">
        WE Electric · {{ ano }} ·
      </span>
    </div>
    <div class="hidden md:flex absolute top-8 right-10 items-center gap-3 z-10">
      <span class="block w-2 h-2 border border-primary/60 rounded-full" />
    </div>

    <div class="relative w-full max-w-7xl mx-auto px-4 md:px-10 py-16 md:py-24 z-10">
      <div class="grid grid-cols-12 gap-4 md:gap-8 items-center">
        <!-- Coluna esquerda: tipografia editorial -->
        <div class="col-span-12 lg:col-span-7">
          <p class="text-mono-label text-primary mb-6 flex items-center gap-2.5">
            <span class="block w-8 h-px bg-primary" />
            Plataforma
          </p>

          <h1
            class="font-heading font-extrabold text-off-white
                   leading-[0.95] tracking-[-0.035em] mb-6"
            style="font-size: clamp(2rem, 6.5vw, 5rem); overflow-wrap: break-word;"
          >
            Decida com dados.
            <br class="hidden sm:inline" />
            Escolha <span class="text-primary">o elétrico certo</span>.
          </h1>

          <p
            class="font-body text-base md:text-lg text-gray-300 max-w-lg leading-relaxed"
            style="overflow-wrap: anywhere; hyphens: auto;"
            lang="pt-BR"
          >
            Compare modelos, simule economia e encontre o veículo ideal em segundos.
          </p>

        </div>

        <!-- Coluna direita: módulos em destaque -->
        <div class="col-span-12 lg:col-span-5 hidden lg:flex flex-col gap-3">
          <p class="text-mono-label text-primary/70 mb-1 flex items-center gap-2.5">
            <span class="block w-6 h-px bg-primary/50" />
            Módulos
          </p>

          <ul class="flex flex-col gap-3">
            <li v-for="(item, i) in highlights" :key="item.titulo">
              <router-link
                :to="item.rota"
                :aria-label="`Ir para ${item.titulo}`"
                class="group relative block rounded-2xl border border-surface-line bg-surface/60 backdrop-blur-sm
                       p-6 overflow-hidden
                       transition-all duration-200
                       hover:border-primary hover:bg-surface/80 hover:-translate-y-0.5
                       focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-dark"
              >
                <span
                  aria-hidden="true"
                  class="absolute top-0 left-0 right-0 h-[2px] bg-primary scale-x-0 origin-left transition-transform duration-300 group-hover:scale-x-100"
                />
                <div class="flex items-start gap-5">
                  <span
                    class="font-heading font-extrabold text-3xl text-primary leading-none tracking-[-0.04em] shrink-0 mt-0.5"
                  >
                    {{ String(i + 1).padStart(2, '0') }}
                  </span>
                  <div class="flex-1 min-w-0">
                    <p class="font-heading font-extrabold text-off-white text-xl tracking-[-0.02em] leading-tight group-hover:text-primary transition-colors">
                      {{ item.titulo }}
                    </p>
                    <p class="font-body text-sm text-gray-400 leading-relaxed mt-1.5">
                      {{ item.descricao }}
                    </p>
                    <span class="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-off-white/60 group-hover:text-primary transition-colors mt-3">
                      Abrir
                      <span class="inline-block transition-transform duration-200 group-hover:translate-x-1">→</span>
                    </span>
                  </div>
                </div>
              </router-link>
            </li>
          </ul>
        </div>
      </div>
    </div>

    <!-- Footer editorial -->
    <div class="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 text-mono-label text-off-white/40 z-10">
      <span class="block w-px h-4 bg-off-white/30" />
      <span>Role para explorar</span>
      <span class="block w-px h-4 bg-off-white/30" />
    </div>
  </section>
</template>

<script setup>
const ano = new Date().getFullYear()

const highlights = [
  { titulo: 'Match Inteligente', descricao: 'Responda 7 perguntas e veja o top 3 recomendado para o seu perfil.', rota: '/match' },
  { titulo: 'Compare Modelos', descricao: 'Lado a lado: ficha, custo e performance.', rota: '/compare-modelos' },
  { titulo: 'Calculadora', descricao: 'Quanto você economiza migrando para um EV ou híbrido.', rota: '/calculadora' },
]
</script>

<style scoped>
/* Fios horizontais de eletricidade */
.laser-wire {
  position: absolute;
  left: -40%;
  width: 45%;
  height: 1px;
  background: linear-gradient(
    to right,
    rgba(163, 230, 53, 0) 0%,
    rgba(163, 230, 53, 0.45) 25%,
    rgba(163, 230, 53, 1) 50%,
    rgba(163, 230, 53, 0.45) 75%,
    rgba(163, 230, 53, 0) 100%
  );
  filter: blur(0.5px);
  box-shadow:
    0 0 10px rgba(163, 230, 53, 0.65),
    0 0 28px rgba(163, 230, 53, 0.3);
  animation-name: laserGlide;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform;
  opacity: 0.85;
}

.laser-wire.wire-bright {
  height: 1.5px;
  background: linear-gradient(
    to right,
    rgba(163, 230, 53, 0) 0%,
    rgba(190, 245, 80, 0.6) 20%,
    rgba(220, 255, 130, 1) 50%,
    rgba(190, 245, 80, 0.6) 80%,
    rgba(163, 230, 53, 0) 100%
  );
  box-shadow:
    0 0 14px rgba(163, 230, 53, 0.85),
    0 0 36px rgba(163, 230, 53, 0.45),
    0 0 60px rgba(163, 230, 53, 0.2);
  opacity: 1;
}

@keyframes laserGlide {
  0%   { transform: translateX(0); }
  100% { transform: translateX(360%); }
}

/* Nós de energia: bolas brilhantes correndo no fio */
.energy-node {
  position: absolute;
  left: -2%;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(220, 255, 130, 1);
  box-shadow:
    0 0 12px rgba(163, 230, 53, 1),
    0 0 28px rgba(163, 230, 53, 0.7),
    0 0 48px rgba(163, 230, 53, 0.3);
  animation-name: nodeRun;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
  will-change: transform, opacity;
}

@keyframes nodeRun {
  0%   { transform: translateX(0)    scale(0.6); opacity: 0; }
  10%  { opacity: 1; transform: translateX(10vw)  scale(1); }
  90%  { opacity: 1; transform: translateX(95vw)  scale(1); }
  100% { transform: translateX(105vw) scale(0.6); opacity: 0; }
}

/* Raios verticais distantes: pequenos, embaçados, raros */
.lightning {
  position: absolute;
  top: 15%;
  height: 55%;
  width: 50px;
  opacity: 0;
  filter:
    blur(0.8px)
    drop-shadow(0 0 4px rgba(163, 230, 53, 0.5))
    drop-shadow(0 0 12px rgba(163, 230, 53, 0.25));
  animation-iteration-count: infinite;
  will-change: opacity, transform;
  transform: scale(0.7);
}

.lightning-1 {
  left: 12%;
  top: 20%;
  height: 45%;
  animation: lightningStrike 13s ease-in-out infinite;
  animation-delay: -2s;
}
.lightning-2 {
  left: 58%;
  top: 25%;
  height: 50%;
  animation: lightningStrike 17s ease-in-out infinite;
  animation-delay: -8s;
}
.lightning-3 {
  left: 85%;
  top: 18%;
  height: 40%;
  animation: lightningStrike 15s ease-in-out infinite;
  animation-delay: -5s;
}

@keyframes lightningStrike {
  0%, 100%   { opacity: 0; }
  1.5%       { opacity: 0.35; }
  3%         { opacity: 0.1; }
  4.5%       { opacity: 0.45; }
  7%         { opacity: 0; }
  /* longa pausa até o próximo flash distante */
}

/* Aura ambiente: respiração de luz verde sobre tudo */
.electric-aura {
  position: absolute;
  inset: -20%;
  background: radial-gradient(
    ellipse 60% 50% at 50% 50%,
    rgba(163, 230, 53, 0.18) 0%,
    rgba(163, 230, 53, 0.06) 40%,
    transparent 70%
  );
  animation: auraPulse 6s ease-in-out infinite;
  mix-blend-mode: screen;
  will-change: opacity, transform;
}

@keyframes auraPulse {
  0%, 100% { opacity: 0.45; transform: scale(1); }
  50%      { opacity: 0.85; transform: scale(1.04); }
}

@media (prefers-reduced-motion: reduce) {
  .laser-wire,
  .lightning,
  .energy-node,
  .electric-aura {
    animation: none;
  }
  .laser-wire { left: 30%; width: 40%; opacity: 0.3; }
  .laser-wire.wire-bright { opacity: 0.5; }
  .lightning { opacity: 0.25; }
  .energy-node { display: none; }
  .electric-aura { opacity: 0.4; transform: none; }
}
</style>
