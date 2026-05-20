<template>
  <div class="space-y-5">
    <div
      v-for="metrica in metricas"
      :key="metrica.chave"
      class="space-y-2"
    >
      <div class="flex items-center gap-2 mb-2">
        <span class="text-mono-label text-gray-400">{{ metrica.label }}</span>
        <span class="flex-1 h-px bg-surface-line" />
      </div>

      <ul class="space-y-2.5">
        <li
          v-for="(item, idx) in linhasMetrica(metrica)"
          :key="idx"
          class="grid grid-cols-[minmax(80px,30%)_1fr_auto] items-center gap-2 md:gap-3"
        >
          <span
            class="font-body text-[11px] md:text-xs text-gray-300 truncate"
            :title="item.modeloNome"
          >
            {{ item.modeloNome }}
          </span>

          <div class="relative h-2 bg-surface2/80 rounded-full overflow-hidden">
            <div
              v-if="item.percentual != null"
              class="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out"
              :style="{
                width: item.percentual + '%',
                background: item.melhor
                  ? 'linear-gradient(90deg, #A3E63555, #A3E635)'
                  : 'linear-gradient(90deg, #ffffff18, #ffffff44)',
              }"
            />
          </div>

          <div class="text-right whitespace-nowrap min-w-[72px]">
            <span
              class="font-mono-feature font-bold text-xs md:text-sm"
              :class="item.melhor ? 'text-primary' : 'text-off-white'"
            >
              {{ item.valor != null ? item.label : '—' }}
            </span>
            <span
              v-if="item.legenda"
              class="block font-body text-[10px] text-gray-500 truncate"
            >
              {{ item.legenda }}
            </span>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  modelos: { type: Array, required: true },
  // Cada métrica: { chave, label, valores: [{valor, label, legenda?}], menorMelhor?, sufixo? }
  metricas: { type: Array, required: true },
  // Quando true (custos), menor valor = melhor por padrão
  invertido: { type: Boolean, default: false },
})

function ehMenorMelhor(metrica) {
  if (typeof metrica.menorMelhor === 'boolean') return metrica.menorMelhor
  return props.invertido
}

function linhasMetrica(metrica) {
  const valoresValidos = metrica.valores
    .map((v) => (v && v.valor != null ? v.valor : null))
    .filter((v) => v != null)
  if (!valoresValidos.length) {
    return props.modelos.map((m) => ({
      modeloNome: `${m.marca} ${m.modelo}`,
      percentual: null,
      valor: null,
      label: null,
      melhor: false,
      legenda: null,
    }))
  }

  const max = Math.max(...valoresValidos)
  const min = Math.min(...valoresValidos)
  const menorMelhor = ehMenorMelhor(metrica)
  const melhorValor = menorMelhor ? min : max

  return props.modelos.map((m, i) => {
    const v = metrica.valores[i]
    if (!v || v.valor == null) {
      return {
        modeloNome: `${m.marca} ${m.modelo}`,
        percentual: null,
        valor: null,
        label: null,
        melhor: false,
        legenda: null,
      }
    }

    // Escala relativa: o melhor valor fica em 100%, o pior em MIN_PCT.
    // Evita que valores próximos pareçam muito discrepantes visualmente.
    const MIN_PCT = 55
    let percentual
    if (max === min) {
      percentual = 100
    } else if (menorMelhor) {
      // Menor valor → barra mais cheia (100%), maior → MIN_PCT
      percentual = MIN_PCT + ((max - v.valor) / (max - min)) * (100 - MIN_PCT)
    } else {
      // Maior valor → 100%, menor → MIN_PCT
      percentual = MIN_PCT + ((v.valor - min) / (max - min)) * (100 - MIN_PCT)
    }

    return {
      modeloNome: `${m.marca} ${m.modelo}`,
      percentual: Math.max(4, Math.min(100, percentual)),
      valor: v.valor,
      label: v.label,
      melhor: v.valor === melhorValor && valoresValidos.length > 1,
      legenda: v.legenda || null,
    }
  })
}
</script>
