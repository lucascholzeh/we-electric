<template>
  <section
    class="mt-8 bg-surface rounded-2xl border border-surface3 p-4 md:p-6"
    aria-labelledby="titulo-custos"
  >
    <header class="mb-4">
      <h2 id="titulo-custos" class="font-heading font-bold text-lg md:text-2xl text-off-white">
        Comparação de custos
      </h2>
      <p class="font-body text-xs md:text-sm text-gray-400 mt-1">
        Estimativas baseadas em gasolina R$ {{ formatarNumero(PRECO_GASOLINA_LITRO) }}/L,
        energia residencial R$ {{ formatarNumero(PRECO_ENERGIA_RESIDENCIAL) }}/kWh,
        posto de recarga R$ {{ formatarNumero(PRECO_ENERGIA_POSTO) }}/kWh
        e rodagem de {{ KM_MENSAL_PADRAO.toLocaleString('pt-BR') }} km/mês.
      </p>
    </header>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="border-b border-surface3">
            <th class="text-left font-body text-xs uppercase tracking-wide text-gray-400 py-2 pr-2">
              Métrica
            </th>
            <th
              v-for="m in modelos"
              :key="m.id"
              class="text-left font-body text-xs uppercase tracking-wide text-primary py-2 px-2"
            >
              {{ m.marca }} {{ m.modelo }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="linha in linhas"
            :key="linha.label"
            class="border-b border-surface3/60"
          >
            <th
              scope="row"
              class="text-left font-body text-sm text-gray-300 py-3 pr-2 align-top whitespace-nowrap"
            >
              {{ linha.label }}
            </th>
            <td
              v-for="(valor, i) in linha.valores"
              :key="i"
              class="font-body text-sm text-off-white py-3 px-2 align-top"
            >
              {{ valor }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p
      v-if="modeloMaisEconomico"
      class="mt-4 font-body text-sm text-primary"
    >
      💡 Mais econômico:
      <strong>{{ modeloMaisEconomico.marca }} {{ modeloMaisEconomico.modelo }}</strong>
    </p>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import {
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  KM_MENSAL_PADRAO,
  consumoCidade,
  consumoEstrada,
  custoPor100Km,
  custoMensal,
  custoMaisBaratoPor100Km,
  formatarMoeda,
  formatarNumero,
  combustivelExibido,
} from '@/utils/custos.js'

const props = defineProps({
  modelos: { type: Array, required: true },
})

function fmtConsumo(m, tipo) {
  const s = m.specs || {}
  const gas = tipo === 'cidade' ? s.consumo_cidade : s.consumo_estrada
  const ele = tipo === 'cidade' ? s.consumo_cidade_eletrico : s.consumo_estrada_eletrico
  const cat = combustivelExibido(m)

  if (cat === 'hibrido') {
    const partes = []
    if (gas != null) partes.push(`${formatarNumero(Number(gas), 1)} km/L`)
    if (ele != null) partes.push(`${formatarNumero(Number(ele), 1)} km/kWh`)
    return partes.length ? partes.join(' · ') : '—'
  }
  if (cat === 'eletrico') {
    if (ele == null) return '—'
    return `${formatarNumero(Number(ele), 1)} km/kWh`
  }
  if (gas == null) return '—'
  return `${formatarNumero(Number(gas), 1)} km/L`
}

function fmtCusto(m, variantes, cenario) {
  const partes = []
  for (const v of variantes) {
    const val = custoPor100Km(m, v.key, cenario)
    if (val != null) partes.push(`${formatarMoeda(val)} (${v.label})`)
  }
  return partes.length ? partes.join(' · ') : '—'
}

function fmtCustoMensal(m, variantes, cenario) {
  const partes = []
  for (const v of variantes) {
    const val = custoMensal(m, v.key, KM_MENSAL_PADRAO, cenario)
    if (val != null) partes.push(`${formatarMoeda(val)} (${v.label})`)
  }
  return partes.length ? partes.join(' · ') : '—'
}

function variantesModelo(m) {
  const v = []
  if (m.combustivel === 'combustao' || m.combustivel === 'hibrido') {
    v.push({ key: 'gasolina', label: 'gas.' })
  }
  if (m.combustivel === 'eletrico' || m.combustivel === 'hibrido') {
    v.push({ key: 'residencial', label: 'resid.' })
    v.push({ key: 'posto', label: 'posto' })
  }
  return v
}

const linhas = computed(() => [
  {
    label: 'Consumo cidade',
    valores: props.modelos.map((m) => fmtConsumo(m, 'cidade')),
  },
  {
    label: 'Consumo estrada',
    valores: props.modelos.map((m) => fmtConsumo(m, 'estrada')),
  },
  {
    label: 'Custo cidade / 100 km',
    valores: props.modelos.map((m) => fmtCusto(m, variantesModelo(m), 'cidade')),
  },
  {
    label: 'Custo estrada / 100 km',
    valores: props.modelos.map((m) => fmtCusto(m, variantesModelo(m), 'estrada')),
  },
  {
    label: `Custo mensal cidade (${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km)`,
    valores: props.modelos.map((m) => fmtCustoMensal(m, variantesModelo(m), 'cidade')),
  },
  {
    label: `Custo mensal estrada (${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km)`,
    valores: props.modelos.map((m) => fmtCustoMensal(m, variantesModelo(m), 'estrada')),
  },
  {
    label: '0 a 100 km/h',
    valores: props.modelos.map((m) => {
      const t = m.specs?.tempo_0_100
      return t != null ? `${formatarNumero(Number(t), 1)} s` : '—'
    }),
  },
  {
    label: 'Autonomia',
    valores: props.modelos.map((m) => {
      const km = m.specs?.autonomia_km
      return km ? `${km} km` : '—'
    }),
  },
])

const modeloMaisEconomico = computed(() => {
  const candidatos = props.modelos
    .map((m) => {
      const maisBarato = custoMaisBaratoPor100Km(m)
      if (!maisBarato) return null
      return { ...m, _custo: maisBarato.valor }
    })
    .filter((c) => c != null)
  if (!candidatos.length) return null
  return candidatos.reduce((a, b) => (a._custo <= b._custo ? a : b))
})
</script>
