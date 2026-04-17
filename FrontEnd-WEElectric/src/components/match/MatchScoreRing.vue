<template>
  <div class="relative inline-flex items-center justify-center" :style="{ width: size + 'px', height: size + 'px' }">
    <svg :width="size" :height="size" class="transform -rotate-90">
      <!-- Background circle -->
      <circle
        :cx="center"
        :cy="center"
        :r="radius"
        fill="none"
        :stroke-width="strokeWidth"
        class="stroke-surface3"
      />
      <!-- Score circle -->
      <circle
        :cx="center"
        :cy="center"
        :r="radius"
        fill="none"
        :stroke-width="strokeWidth"
        :stroke="corScore"
        stroke-linecap="round"
        :stroke-dasharray="circunferencia"
        :stroke-dashoffset="dashOffset"
        class="transition-all duration-1000 ease-out"
      />
    </svg>
    <div class="absolute inset-0 flex flex-col items-center justify-center">
      <span
        class="font-heading font-extrabold leading-none"
        :class="tamanhoTexto"
        :style="{ color: corScore }"
      >
        {{ score }}
      </span>
      <span class="font-body text-gray-400" :class="tamanhoLabel">%</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  score: { type: Number, required: true },
  size: { type: Number, default: 120 },
  strokeWidth: { type: Number, default: 8 },
})

const center = computed(() => props.size / 2)
const radius = computed(() => (props.size - props.strokeWidth) / 2)
const circunferencia = computed(() => 2 * Math.PI * radius.value)
const dashOffset = computed(() =>
  circunferencia.value - (props.score / 100) * circunferencia.value,
)

const corScore = computed(() => {
  if (props.score >= 70) return '#8CC63F'
  if (props.score >= 40) return '#F59E0B'
  return '#EF4444'
})

const tamanhoTexto = computed(() =>
  props.size >= 100 ? 'text-3xl' : 'text-xl',
)

const tamanhoLabel = computed(() =>
  props.size >= 100 ? 'text-sm' : 'text-xs',
)
</script>
