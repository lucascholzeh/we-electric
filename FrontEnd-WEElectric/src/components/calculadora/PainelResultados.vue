<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
    <CardResultado
      label="Gasto mensal atual"
      :valor="resultados.custoAtualFmt"
      variante="danger"
      subtexto="Custo com combustível"
      :delay="0"
      class="animate-fade-in"
    />

    <CardResultado
      :label="labelNovo"
      :valor="resultados.custoNovoFmt"
      variante="info"
      subtexto="Custo com energia elétrica"
      :delay="100"
      class="animate-fade-in"
    />

    <CardResultado
      :label="resultados.economiaPositiva ? 'Economia mensal' : 'Custo extra mensal'"
      :valor="resultados.economiaMensalFmt"
      :variante="resultados.economiaPositiva ? 'success' : 'danger'"
      :destaque="true"
      :subtexto="resultados.economiaPositiva
        ? 'Você economiza todo mês'
        : 'O veículo atual seria mais econômico'"
      :delay="200"
      class="animate-fade-in"
    />

    <CardResultado
      :label="resultados.economiaPositiva ? 'Economia anual' : 'Custo extra anual'"
      :valor="resultados.economiaAnualFmt"
      :variante="resultados.economiaPositiva ? 'highlight' : 'danger'"
      :destaque="true"
      :subtexto="resultados.economiaPositiva
        ? 'Projeção de 12 meses'
        : 'Projeção de 12 meses'"
      :delay="300"
      class="animate-fade-in"
    />
  </div>
</template>

<script setup>
import { computed } from 'vue'
import CardResultado from './CardResultado.vue'

const props = defineProps({
  resultados: { type: Object, required: true },
  modoVeiculo: { type: String, default: 'eletrico' },
})

const labelNovo = computed(() =>
  props.modoVeiculo === 'hibrido' ? 'Gasto mensal híbrido' : 'Gasto mensal elétrico'
)
</script>
