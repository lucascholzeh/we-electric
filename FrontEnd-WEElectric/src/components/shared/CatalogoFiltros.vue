<template>
  <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm text-gray-300 mb-5">
    <label>Contexto de compra
      <select :value="modelValue.compra" class="mt-1 w-full min-h-[44px] px-3 bg-surface2 border border-surface3 rounded-lg" @change="update('compra', $event.target.value)">
        <option value="new">Novo · preço sugerido</option><option value="used">Usado · FIPE vigente</option>
      </select>
    </label>
    <label>Motorização
      <select :value="modelValue.motorizacao" class="mt-1 w-full min-h-[44px] px-3 bg-surface2 border border-surface3 rounded-lg" @change="update('motorizacao', $event.target.value)">
        <option value="">Todas / não informada</option><option v-for="p in ['BEV','HEV','PHEV','MHEV','ICE']" :key="p">{{ p }}</option>
      </select>
    </label>
    <label>Combustível
      <select :value="modelValue.combustivel" class="mt-1 w-full min-h-[44px] px-3 bg-surface2 border border-surface3 rounded-lg" @change="update('combustivel', $event.target.value)">
        <option value="">Todos / não informado</option><option value="gasoline">Gasolina</option><option value="ethanol">Etanol</option><option value="diesel">Diesel</option><option value="electricity">Eletricidade</option><option value="flex">Flex</option>
      </select>
    </label>
    <label class="flex items-center gap-2 pt-5"><input type="checkbox" :checked="modelValue.linha === 'history'" @change="update('linha', $event.target.checked ? 'history' : 'current')">Incluir histórico</label>
  </div>
</template>
<script setup>
const props = defineProps({ modelValue: { type: Object, required: true } })
const emit = defineEmits(['update:modelValue'])
function update(key, value) { emit('update:modelValue', { ...props.modelValue, [key]: value }) }
</script>
