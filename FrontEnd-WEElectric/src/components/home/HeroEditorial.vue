<template>
  <section
    class="relative overflow-hidden bg-dark
           min-h-[clamp(28rem,64svh,34rem)] md:min-h-[calc(100vh-96px)]
           flex items-center"
    aria-label="Apresentação da plataforma WE Electric"
  >
    <!-- Fundo base -->
    <div class="absolute inset-0 bg-mesh-primary pointer-events-none" aria-hidden="true" />

    <!-- Eletricidade atravessando o fundo: fios + pulsos + raios -->
    <div class="absolute inset-0 overflow-hidden pointer-events-none z-[1]" aria-hidden="true">
      <!-- Fios horizontais: posicionados FORA da zona de texto (~38%–68%).
           Delays calculados para escalonar as FASES do ciclo (0%, 25%, 50%, 75%)
           de modo que sempre haja um fio entrando enquanto outro sai. -->
      <span class="laser-wire wire-bright" style="top: 6%;  animation-duration: 22s; animation-delay: 0s;" />
      <span class="laser-wire"             style="top: 20%; animation-duration: 28s; animation-delay: -7s;  opacity: 0.55;" />
      <span class="laser-wire"             style="top: 78%; animation-duration: 30s; animation-delay: -15s; opacity: 0.55;" />
      <span class="laser-wire wire-bright" style="top: 90%; animation-duration: 24s; animation-delay: -18s;" />

      <!-- Nós elétricos: fases defasadas (≈0% e 50% do ciclo) para alternarem
           na tela. Em alturas distintas das anteriores para não cruzarem textos. -->
      <span class="energy-node" style="top: 13%; animation-duration: 12s; animation-delay: 0s;" />
      <span class="energy-node" style="top: 85%; animation-duration: 14s; animation-delay: -7s;" />

      <!-- Raios verticais distantes: flashes muito sutis ao fundo -->
      <!--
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
      -->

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

    <div class="relative w-full max-w-4xl mx-auto px-4 md:px-10 py-16 md:py-24 z-10">
      <div class="flex flex-col items-center text-center gap-6">
        <p class="text-mono-label text-primary flex items-center gap-2.5">
          <span class="block w-8 h-px bg-primary" />
          Plataforma
          <span class="block w-8 h-px bg-primary" />
        </p>

        <h1
          class="font-heading font-extrabold text-off-white
                 leading-[0.95] tracking-[-0.035em]"
          style="font-size: clamp(1.75rem, 4.5vw, 3.5rem); overflow-wrap: break-word;"
        >
          Decida com dados.
          <br class="hidden sm:inline" />
          Escolha <span class="text-primary">o elétrico certo</span>.
        </h1>

        <p
          class="font-body text-base md:text-lg text-gray-400 max-w-xl leading-relaxed"
          style="overflow-wrap: anywhere; hyphens: auto;"
          lang="pt-BR"
        >
          Compare modelos, simule economia e encontre o veículo ideal em segundos.
        </p>
      </div>
    </div>

    <!-- Footer editorial -->
    <div class="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 whitespace-nowrap text-mono-label text-off-white/40 z-10">
      <span class="block w-px h-4 bg-off-white/30" />
      <span>Role para explorar</span>
      <span class="block w-px h-4 bg-off-white/30" />
    </div>
  </section>
</template>

<script setup>
const ano = new Date().getFullYear()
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
