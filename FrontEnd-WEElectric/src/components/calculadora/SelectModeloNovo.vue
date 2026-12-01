<template>
  <div class="flex flex-col gap-4">
    <label class="text-mono-label text-gray-400">Marca do novo veículo
      <select :value="marca" class="mt-2 w-full min-h-[48px] bg-surface2 border border-surface3 rounded-lg px-3 text-off-white" @change="emit('update:marca', $event.target.value)">
        <option value="">Selecione a marca</option><option v-for="m in marcas" :key="m">{{ m }}</option>
      </select>
    </label>
    <label class="text-mono-label text-gray-400">Novo veículo
      <select :value="modeloId" class="mt-2 w-full min-h-[48px] bg-surface2 border border-surface3 rounded-lg px-3 text-off-white" @change="emit('update:modeloId', $event.target.value)">
        <option value="">Selecione o novo veículo</option><option v-for="v in modelos" :key="v.id" :value="v.id">{{ v.modelo }} · {{ v.ano || 'Ano não informado' }}</option>
      </select>
    </label>
    <p v-if="erro" class="text-sm text-red-400" role="alert">{{ erro }}</p>
  </div>
</template>
<script setup>
defineProps({ marca: { type: String, default: '' }, modeloId: { type: [String, Number], default: '' }, marcas: { type: Array, default: () => [] }, modelos: { type: Array, default: () => [] }, erro: { type: String, default: '' } })
const emit = defineEmits(['update:marca', 'update:modeloId'])
</script>
