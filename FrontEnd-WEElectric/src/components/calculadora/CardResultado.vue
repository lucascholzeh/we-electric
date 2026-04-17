<template>
  <div
    class="rounded-xl p-4 md:p-6 flex flex-col gap-1"
    :class="[
      destaque
        ? 'bg-primary/10 border-2 border-primary/40'
        : 'bg-surface2 border border-surface3',
    ]"
    :style="{ animationDelay: `${delay}ms`, animationFillMode: 'both' }"
  >
    <span class="font-body text-xs uppercase tracking-wider" :class="labelColor">
      {{ label }}
    </span>

    <span
      class="font-heading font-extrabold leading-tight"
      :class="[
        destaque ? 'text-3xl md:text-4xl' : 'text-2xl md:text-3xl',
        valorColor,
      ]"
    >
      {{ valor }}
    </span>

    <span v-if="subtexto" class="font-body text-xs text-gray-500 mt-1">
      {{ subtexto }}
    </span>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  label: { type: String, required: true },
  valor: { type: String, required: true },
  variante: {
    type: String,
    default: 'info',
    validator: (v) => ['danger', 'info', 'success', 'highlight'].includes(v),
  },
  destaque: { type: Boolean, default: false },
  subtexto: { type: String, default: '' },
  delay: { type: Number, default: 0 },
})

const labelColor = computed(() => {
  const map = {
    danger: 'text-red-400/80',
    info: 'text-blue-400/80',
    success: 'text-primary/80',
    highlight: 'text-primary/80',
  }
  return map[props.variante]
})

const valorColor = computed(() => {
  const map = {
    danger: 'text-red-400',
    info: 'text-blue-400',
    success: 'text-primary',
    highlight: 'text-primary',
  }
  return map[props.variante]
})
</script>
