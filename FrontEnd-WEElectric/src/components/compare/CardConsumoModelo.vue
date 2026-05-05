<template>
  <article
    class="rounded-xl border border-surface3 bg-surface2/50 p-4
           flex flex-col gap-3 min-w-0"
  >
    <header class="flex items-center justify-between gap-2 min-w-0">
      <div class="min-w-0 flex-1">
        <p class="font-heading font-bold text-sm md:text-base text-off-white truncate">
          {{ modelo.marca }} {{ modelo.modelo }}
        </p>
        <p class="font-body text-[10px] uppercase tracking-wider text-gray-500">
          {{ combustivelLabel(modelo) }}
        </p>
      </div>
      <span
        class="shrink-0 inline-flex items-center px-2 py-1 rounded-full
               text-[10px] font-body font-medium border uppercase tracking-wider"
        :class="badgeClasse"
      >
        {{ badgeTexto }}
      </span>
    </header>

    <ul class="space-y-2.5">
      <li
        v-for="linha in linhas"
        :key="linha.chave"
        class="flex flex-col gap-0.5"
      >
        <div class="flex items-center justify-between gap-2 min-w-0">
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="inline-block w-1.5 h-1.5 rounded-full shrink-0"
              :class="linha.fonte === 'eletrico' ? 'bg-primary' : 'bg-amber-400'"
              :title="linha.fonte === 'eletrico' ? 'Elétrico' : 'Combustão'"
            />
            <span class="font-body text-[11px] text-gray-400 truncate">
              {{ linha.label }}
            </span>
          </div>
          <span class="font-heading font-bold text-sm text-off-white whitespace-nowrap">
            {{ linha.valor }}
          </span>
        </div>
      </li>
    </ul>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { combustivelLabel, combustivelExibido, linhasConsumo } from '@/utils/custos.js'

const props = defineProps({
  modelo: { type: Object, required: true },
})

const linhas = computed(() => linhasConsumo(props.modelo))

const tipoExibido = computed(() => combustivelExibido(props.modelo))

const badgeTexto = computed(() => {
  if (tipoExibido.value === 'eletrico') return 'Elétrico'
  if (tipoExibido.value === 'hibrido') return 'Híbrido'
  return 'Combustão'
})

const badgeClasse = computed(() => {
  if (tipoExibido.value === 'eletrico')
    return 'bg-primary/15 text-primary border-primary/30'
  if (tipoExibido.value === 'hibrido')
    return 'bg-amber-500/15 text-amber-400 border-amber-500/30'
  return 'bg-orange-500/15 text-orange-400 border-orange-500/30'
})
</script>
