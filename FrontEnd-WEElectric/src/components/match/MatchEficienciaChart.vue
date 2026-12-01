<template>
  <div class="w-full space-y-3">
    <div class="flex items-center gap-2 mb-3">
      <span class="text-mono-label text-gray-500">Eficiência</span>
      <span class="flex-1 h-px bg-surface-line" />
    </div>

    <div
      v-for="metrica in metricas"
      :key="metrica.key"
      class="space-y-1.5"
    >
      <div class="flex items-baseline justify-between gap-2">
        <span class="font-body text-xs text-gray-400 leading-none">
          {{ metrica.label }}
        </span>
        <span
          class="font-mono-feature font-bold text-sm leading-none"
          :style="{ color: metrica.cor }"
        >
          {{ metrica.valorFormatado }}
        </span>
      </div>
      <div class="relative h-1.5 bg-surface2 rounded-full overflow-hidden">
        <div
          class="absolute inset-y-0 left-0 rounded-full transition-all duration-1000 ease-out"
          :style="{
            width: metrica.percentual + '%',
            background: `linear-gradient(90deg, ${metrica.cor}55, ${metrica.cor})`,
          }"
        />
      </div>
      <p class="font-body text-[10px] text-gray-600 leading-snug">{{ metrica.descricao }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { custoPor100Km, formatarMoeda, formatarNumero } from '@/utils/custos.js'
import { consumptionPerKm, powertrainOf } from '@/utils/catalogoDomain.js'

const props = defineProps({
  veiculo: { type: Object, required: true },
  // Para normalizar barras entre os 3 cards
  maxValores: {
    type: Object,
    default: () => ({ custo: 25, autonomia: 700, eficiencia: 10 }),
  },
})

function clampPct(v) {
  return Math.max(4, Math.min(100, v))
}

const metricas = computed(() => {
  const specs = props.veiculo.specs || {}
  const ehEletrico = props.veiculo.combustivel === 'eletrico'

  // 1) Custo por 100km (menor = melhor → barra invertida)
  const custoRes = custoPor100Km(props.veiculo, 'residencial')
  const custoGas = custoPor100Km(props.veiculo, 'gasolina')
  const custoMin = [custoRes, custoGas]
    .filter((v) => v != null && Number.isFinite(v))
    .reduce((a, b) => Math.min(a, b), Infinity)
  const custo = Number.isFinite(custoMin) ? custoMin : null
  const custoPct = custo != null
    ? clampPct(100 - (custo / props.maxValores.custo) * 100)
    : 0

  // 2) Autonomia
  const autonomia = specs.autonomia_km || 0
  const autonomiaPct = clampPct((autonomia / props.maxValores.autonomia) * 100)

  // 3) Eficiência energética (km/kWh para EV ou km/L para combustão)
  const cidEle = specs.consumo_cidade_eletrico
  const estEle = specs.consumo_estrada_eletrico
  const cid = specs.consumo_cidade
  const est = specs.consumo_estrada

  let eficiencia = null
  let unidade = ''
  if (cidEle && estEle) {
    eficiencia = props.veiculo.catalogo ? props.veiculo.consumoKwh : (cidEle + estEle) / 2
    unidade = 'km/kWh'
  } else if (cid && est) {
    eficiencia = props.veiculo.catalogo ? props.veiculo.consumoL : (cid + est) / 2
    unidade = 'km/L'
  } else {
    eficiencia = cidEle || estEle || cid || est || null
    unidade = (cidEle || estEle) ? 'km/kWh' : 'km/L'
  }
  if (props.veiculo.catalogo) {
    const simulation = props.veiculo.simulation || {}, pt = powertrainOf(props.veiculo)
    const share = pt === 'BEV' ? 100 : pt === 'PHEV' ? Number(simulation.electricShare) : 0
    const electric = share === 100
    const measured = share === 0 || share === 100 ? consumptionPerKm(props.veiculo, electric, 'misto', simulation.fuel || props.veiculo.fuel?.value) : null
    eficiencia = measured ? 1 / measured.quantity : null
    unidade = electric ? 'km/kWh' : 'km/L'
  }
  const eficiPct = eficiencia != null
    ? clampPct((eficiencia / props.maxValores.eficiencia) * 100)
    : 0

  return [
    {
      key: 'custo',
      label: 'Custo a cada 100km',
      valorFormatado: custo != null ? formatarMoeda(custo) : '—',
      percentual: custoPct,
      cor: '#A3E635',
      descricao: props.veiculo.catalogo ? 'Hipóteses de tarifa e participação informadas' : ehEletrico ? 'Energia residencial' : 'Combustível mais econômico',
    },
    {
      key: 'autonomia',
      label: 'Autonomia',
      valorFormatado: autonomia ? `${autonomia} km` : '—',
      percentual: autonomiaPct,
      cor: '#3B82F6',
      descricao: 'Distância máxima por carga/tanque',
    },
    {
      key: 'eficiencia',
      label: 'Eficiência energética',
      valorFormatado: eficiencia != null
        ? `${formatarNumero(eficiencia, 1)} ${unidade}`
        : '—',
      percentual: eficiPct,
      cor: '#F59E0B',
      descricao: powertrainOf(props.veiculo) === 'PHEV' && Number(props.veiculo.simulation?.electricShare) > 0 && Number(props.veiculo.simulation?.electricShare) < 100 ? 'Modos distintos: consulte custo por distância; unidades não se somam.' : 'Consumo misto por distância (ou combinado medido)',
    },
  ]
})
</script>
