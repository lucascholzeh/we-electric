<template>
  <section class="space-y-5" aria-labelledby="titulo-consumo-comparado">
    <header class="pl-3 border-l-2 border-primary/60">
      <h3
        id="titulo-consumo-comparado"
        class="font-heading font-bold text-lg md:text-xl text-off-white"
      >
        Consumo lado a lado
      </h3>
      <p class="font-body text-sm md:text-base text-gray-400 mt-1.5 leading-relaxed max-w-3xl">
        Estimativas baseadas em gasolina
        <strong class="text-off-white">R$ {{ formatarNumero(PRECO_GASOLINA_LITRO) }}/L</strong>,
        energia residencial
        <strong class="text-off-white">R$ {{ formatarNumero(PRECO_ENERGIA_RESIDENCIAL) }}/kWh</strong>
        e posto de recarga
        <strong class="text-off-white">R$ {{ formatarNumero(PRECO_ENERGIA_POSTO) }}/kWh</strong>.
      </p>
    </header>

    <section class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6">
      <header class="mb-4 pl-3 border-l-2 border-primary/60">
        <h4 class="font-heading font-bold text-lg md:text-xl text-off-white">
          Consumo
        </h4>
        <p class="font-body text-sm text-gray-400 mt-1 leading-relaxed">
          Cada modelo mostra suas linhas relevantes — combustão, elétrico ou ambos.
        </p>
      </header>

      <div class="grid grid-cols-1 gap-3" :class="gridColsClass">
        <CardConsumoModelo
          v-for="m in modelos"
          :key="m.id"
          :modelo="m"
        />
      </div>
    </section>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import {
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  formatarNumero,
} from '@/utils/custos.js'
import CardConsumoModelo from './CardConsumoModelo.vue'

const props = defineProps({
  modelos: { type: Array, required: true },
})

const gridColsClass = computed(() => {
  const n = props.modelos.length
  if (n === 1) return 'md:grid-cols-1'
  if (n === 2) return 'md:grid-cols-2'
  return 'md:grid-cols-3'
})
</script>
