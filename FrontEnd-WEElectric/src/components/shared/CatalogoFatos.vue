<template>
  <div class="rounded-xl border border-surface3 bg-surface2/40 p-3 space-y-2 text-sm">
    <p class="text-gray-300">Motorização: {{ modelo.powertrain?.value || 'Não informada' }} · {{ estado(modelo.powertrain) }}</p>
    <p class="text-gray-300">Combustível: {{ modelo.fuel?.value || 'Não informado' }} · {{ estado(modelo.fuel) }}</p>
    <p class="text-gray-300">Linha atual: {{ modelo.currentLine?.value === true ? 'Confirmada' : 'Não confirmada' }} · {{ estado(modelo.currentLine) }}</p>
    <p class="text-gray-300">{{ modelo.purchaseCondition === 'used' ? 'Usado · FIPE do mês' : 'Novo · preço sugerido' }}: {{ price ? formatarMoeda(price.value) : 'Preço vigente não informado' }}</p>
    <p v-if="price" class="text-gray-400 text-xs">{{ price.context?.reference_month || price.context?.valid_until }} · {{ price.context?.currency }}</p>
    <p v-if="modelo.snapshot" class="text-gray-500 text-xs break-all">Avaliação: {{ modelo.snapshot.revision }} · válida até {{ modelo.snapshot.expiresAt }}</p>
    <details class="text-gray-300">
      <summary class="cursor-pointer min-h-[44px] flex items-center">Dados publicados e estados</summary>
      <ul class="space-y-2">
        <li v-for="(f, index) in modelo.facts" :key="index" class="border-t border-surface3 pt-2">
          {{ labels[f.field] || f.field }}: {{ f.value ?? 'Não informado' }} {{ f.context?.unit || '' }} · {{ estado(f) }}
          <span class="block text-xs text-gray-400">{{ [f.context?.fuel, f.context?.mode, f.context?.scenario, f.context?.cycle].filter(Boolean).join(' · ') }}</span>
        </li>
      </ul>
    </details>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { currentPrice } from '@/utils/catalogoDomain.js'
import { formatarMoeda } from '@/utils/custos.js'
const props = defineProps({ modelo: { type: Object, required: true } })
const price = computed(() => currentPrice(props.modelo, props.modelo.purchaseCondition || 'new'))
const labels = { thermal_power: 'Potência térmica', electric_power: 'Potência elétrica', combined_power: 'Potência combinada', thermal_torque: 'Torque térmico', fuel_tank_capacity: 'Tanque', fuel_consumption: 'Consumo de combustível', electric_consumption: 'Consumo elétrico', energy_consumption: 'Consumo energético', equivalent_electric_consumption: 'Consumo equivalente', electric_range: 'Autonomia elétrica', total_range: 'Autonomia total', seating_capacity: 'Lugares', boot_capacity: 'Porta-malas' }
const estado = (f) => ({ confirmed: 'confirmado', missing: 'ausente', expired: 'vencido', invalid: 'inválido', conflicting: 'conflitante', conflict: 'conflitante', not_applicable: 'não aplicável' })[f?.state] || 'ausente'
</script>
