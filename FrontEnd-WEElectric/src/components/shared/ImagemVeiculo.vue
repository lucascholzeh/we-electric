<template>
  <!--
    Placa de identidade do modelo. Substitui o antigo espaço de foto
    por um painel editorial com monograma tipográfico + dot grid.
  -->
  <div
    class="relative w-full overflow-hidden rounded-2xl border border-surface3 bg-surface2 bg-mesh-primary"
    :class="aspectClass"
  >
    <!-- Grid decorativo de fundo -->
    <div
      class="absolute inset-0 opacity-[0.55] mix-blend-soft-light pointer-events-none"
      style="background-image:
        linear-gradient(rgba(247,244,236,0.05) 1px, transparent 1px),
        linear-gradient(90deg, rgba(247,244,236,0.05) 1px, transparent 1px);
        background-size: 32px 32px;"
    />

    <!-- Dot grid no canto superior direito -->
    <div
      class="absolute top-3 right-3 w-16 h-16 opacity-50 pointer-events-none"
      style="background-image: radial-gradient(rgba(163,230,53,0.55) 1px, transparent 1px);
             background-size: 8px 8px;"
    />

    <!-- Linha decorativa lateral esquerda -->
    <div class="absolute top-3 bottom-3 left-3 w-px bg-gradient-to-b from-transparent via-primary/30 to-transparent" />

    <!-- Conteúdo central -->
    <div class="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
      <!-- Tag superior: combustível / categoria -->
      <span
        v-if="tag"
        class="text-mono-label text-primary/80 mb-2"
      >{{ tag }}</span>

      <!-- Monograma — iniciais da marca -->
      <div class="relative">
        <span
          class="block font-heading font-extrabold tracking-[-0.05em] text-off-white leading-none"
          :class="monogramSize"
          style="text-shadow: 0 4px 24px rgba(0,0,0,0.6);"
        >{{ monograma }}</span>
        <!-- Acento sobre o monograma -->
        <span
          class="absolute -top-1 -right-2 w-2 h-2 rounded-full bg-primary"
          style="box-shadow: 0 0 12px rgba(163,230,53,0.7);"
        />
      </div>

      <!-- Nome do modelo escrito -->
      <p
        v-if="alt"
        class="mt-3 font-mono text-[10px] md:text-[11px] uppercase tracking-[0.22em] text-off-white/55 truncate max-w-full px-2"
      >
        {{ alt }}
      </p>
    </div>

    <!-- Cantos editoriais (estilo blueprint) -->
    <svg
      class="absolute top-0 left-0 w-3 h-3 text-primary/40 pointer-events-none"
      viewBox="0 0 12 12" fill="none"
    >
      <path d="M0 4V0H4" stroke="currentColor" stroke-width="1"/>
    </svg>
    <svg
      class="absolute top-0 right-0 w-3 h-3 text-primary/40 pointer-events-none"
      viewBox="0 0 12 12" fill="none"
    >
      <path d="M8 0H12V4" stroke="currentColor" stroke-width="1"/>
    </svg>
    <svg
      class="absolute bottom-0 left-0 w-3 h-3 text-primary/40 pointer-events-none"
      viewBox="0 0 12 12" fill="none"
    >
      <path d="M0 8V12H4" stroke="currentColor" stroke-width="1"/>
    </svg>
    <svg
      class="absolute bottom-0 right-0 w-3 h-3 text-primary/40 pointer-events-none"
      viewBox="0 0 12 12" fill="none"
    >
      <path d="M8 12H12V8" stroke="currentColor" stroke-width="1"/>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  // Mantemos src por compatibilidade com chamadas existentes — ignorado.
  src: { type: String, default: null },
  alt: { type: String, default: '' },
  aspect: { type: String, default: '16/9' },
  tag: { type: String, default: '' },
})

const aspectClass = computed(() => {
  if (props.aspect === '4/3') return 'aspect-[4/3]'
  if (props.aspect === '1/1') return 'aspect-square'
  if (props.aspect === '3/2') return 'aspect-[3/2]'
  return 'aspect-video'
})

// Monograma: pega as 2 primeiras palavras do alt, usa iniciais.
// Se vier apenas marca, usa primeiras 2 letras da marca.
const monograma = computed(() => {
  const raw = (props.alt || '').trim()
  if (!raw) return '··'
  const partes = raw.split(/\s+/).filter(Boolean)
  if (partes.length >= 2) {
    return (partes[0][0] + partes[1][0]).toUpperCase()
  }
  return raw.slice(0, 2).toUpperCase()
})

const monogramSize = computed(() => {
  if (props.aspect === '1/1') return 'text-7xl md:text-8xl'
  if (props.aspect === '4/3') return 'text-6xl md:text-7xl'
  return 'text-7xl md:text-8xl'
})
</script>
