<template>
  <article class="relative bg-surface rounded-2xl border border-surface3 p-3 md:p-6 flex flex-col gap-3 min-w-0">
    <header class="flex justify-between items-center gap-2"><span class="font-mono text-base text-primary">Modelo {{ indice + 1 }}</span><button v-if="podeRemover" type="button" aria-label="Remover coluna" class="min-h-[44px] px-3 text-gray-400" @click="$emit('remover')">×</button></header>
    <FiltrosModelo :filtros="coluna.filtros" :marcas="marcas" @update:filtro="$emit('atualizar-filtro', $event)" />
    <label class="text-gray-300 text-sm">Veículo para comparar {{ indice + 1 }}
      <select :value="coluna.modeloId || ''" class="mt-1 w-full min-h-[48px] px-3 rounded-lg bg-surface2 border border-surface3 text-off-white" @change="$emit('selecionar-modelo', $event.target.value || null)">
        <option value="">Selecione um veículo</option><option v-for="v in coluna.modelos" :key="v.id" :value="v.id">{{ v.nome }} · {{ v.ano || 'Ano não informado' }}</option>
      </select>
    </label>
    <p v-if="coluna.erro" class="text-red-400 text-sm" role="alert">{{ coluna.erro }}</p>
    <template v-if="mostrarDetalhes && modeloDetalhe">
      <div class="rounded-xl bg-surface2 border border-surface3 p-4"><p class="text-primary text-sm">{{ combustivelLabel(modeloDetalhe) }}</p><h3 class="font-heading text-xl text-off-white font-bold">{{ modeloDetalhe.marca }}</h3><p class="text-gray-300">{{ modeloDetalhe.modelo }} · {{ modeloDetalhe.ano || 'Ano não informado' }}</p></div>
      <CatalogoFatos :modelo="modeloDetalhe" />
    </template>
  </article>
</template>
<script setup>
import FiltrosModelo from './FiltrosModelo.vue'
import CatalogoFatos from '@/components/shared/CatalogoFatos.vue'
import { combustivelLabel } from '@/utils/custos.js'
defineProps({ indice: { type: Number, required: true }, coluna: { type: Object, required: true }, marcas: { type: Array, default: () => [] }, modeloDetalhe: { type: Object, default: null }, podeRemover: { type: Boolean, default: false }, mostrarDetalhes: { type: Boolean, default: false } })
defineEmits(['atualizar-filtro', 'selecionar-modelo', 'selecionar-combustao', 'remover'])
</script>
