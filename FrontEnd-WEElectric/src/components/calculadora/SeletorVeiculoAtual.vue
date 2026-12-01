<template>
  <div class="flex flex-col gap-3">
    <label class="text-mono-label text-gray-400">Marca do veículo atual
      <select v-model="marca" class="mt-2 w-full min-h-[48px] bg-surface2 border border-surface3 rounded-lg px-3 text-off-white" @change="$emit('selecionar', null)">
        <option value="">Todas as marcas</option>
        <option v-for="m in marcas" :key="m">{{ m }}</option>
      </select>
    </label>
    <label class="text-mono-label text-gray-400">Veículo atual
      <select :value="modelValue?.id || ''" class="mt-2 w-full min-h-[48px] bg-surface2 border border-surface3 rounded-lg px-3 text-off-white" @change="selecionar($event.target.value)">
        <option value="">Selecione o veículo atual</option>
        <option v-for="v in filtrados" :key="v.id" :value="v.id">{{ v.nome }} · {{ v.ano || 'Ano não informado' }}</option>
      </select>
    </label>
    <p v-if="erro" class="text-sm text-red-400" role="alert">{{ erro }}</p>
  </div>
</template>
<script setup>
import { computed, ref } from 'vue'
const props = defineProps({ modelValue: { type: Object, default: null }, veiculos: { type: Array, default: () => [] }, erro: { type: String, default: '' } })
const emit = defineEmits(['selecionar', 'update:modelValue'])
const marca = ref('')
const marcas = computed(() => [...new Set(props.veiculos.map((v) => v.marca).filter(Boolean))].sort())
const filtrados = computed(() => props.veiculos.filter((v) => !marca.value || v.marca === marca.value))
function selecionar(id) {
  const value = props.veiculos.find((v) => v.id === id) || null
  emit('selecionar', value)
  emit('update:modelValue', value)
}
</script>
