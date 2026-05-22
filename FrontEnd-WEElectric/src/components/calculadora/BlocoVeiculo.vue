<template>
  <div class="relative bg-surface rounded-2xl border border-surface3 p-5 md:p-7 flex flex-col gap-5 w-full md:self-start">
    <!-- Acento lateral colorido (reflete categoria do veículo) -->
    <span
      aria-hidden="true"
      class="absolute left-0 top-7 bottom-7 w-[3px] rounded-r transition-colors duration-300"
      :class="acentoLateralClass"
    />

    <!-- Header editorial: nome do veículo (chip mono) · linha · selo do tipo -->
    <header class="flex items-center gap-3 pb-4 border-b border-surface3/60">
      <span
        class="font-mono text-sm md:text-base tracking-[0.22em] uppercase shrink-0 transition-colors duration-300"
        :class="chipNumeroClass"
      >
        {{ chipLabel }}
      </span>
      <span class="flex-1 h-px bg-surface3/60" aria-hidden="true" />
      <Transition name="fade">
        <span
          v-if="categoria"
          class="inline-flex items-center gap-1.5 font-mono-feature text-[10px] tracking-[0.18em] uppercase shrink-0"
          :class="categoriaTextClass"
          :title="categoriaLabel"
        >
          <span class="w-1.5 h-1.5 rounded-full" :class="categoriaDotClass" aria-hidden="true" />
          {{ categoriaLabel }}
        </span>
      </Transition>
    </header>

    <!-- Slot de conteúdo -->
    <div class="flex flex-col gap-4">
      <slot />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  numero: { type: String, default: '' },
  // Nome editorial do card (opcional). Ex: "Veículo atual" / "Novo veículo".
  // Se omitido, cai para "Veículo {{ numero }}".
  titulo: { type: String, default: '' },
  // Categoria detectada do veículo selecionado: 'eletrico' | 'hibrido' | 'combustao' | '' (vazio = nenhum)
  categoria: { type: String, default: '' },
  // Cor de identidade do card (visual): 'lime' | 'laranja' | 'amarelo'
  cor: { type: String, default: 'lime', validator: (v) => ['lime', 'laranja', 'amarelo'].includes(v) },
})

const chipLabel = computed(() => props.titulo || `Veículo ${props.numero}`)

const categoriaLabel = computed(() => {
  const map = { eletrico: 'ELÉT', hibrido: 'HÍBR', combustao: 'COMB' }
  return map[props.categoria] ?? ''
})

const categoriaTextClass = computed(() => {
  if (props.categoria === 'eletrico') return 'text-primary/80'
  if (props.categoria === 'hibrido') return 'text-yellow-300/80'
  if (props.categoria === 'combustao') return 'text-orange-400/80'
  return 'text-gray-500'
})

const categoriaDotClass = computed(() => {
  if (props.categoria === 'eletrico') return 'bg-primary/90'
  if (props.categoria === 'hibrido') return 'bg-yellow-300/90'
  if (props.categoria === 'combustao') return 'bg-orange-400/90'
  return 'bg-gray-500'
})

// Cor de identidade do card (independente da categoria detectada).
// Diferencia visualmente Veículo 01 do Veículo 02.
const acentoLateralClass = computed(() => {
  if (props.cor === 'laranja') return 'bg-orange-500/70'
  if (props.cor === 'amarelo') return 'bg-yellow-300/70'
  return 'bg-primary/70'
})

const chipNumeroClass = computed(() => {
  if (props.cor === 'laranja') return 'text-orange-400/90'
  if (props.cor === 'amarelo') return 'text-yellow-300/90'
  return 'text-primary/80'
})
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
