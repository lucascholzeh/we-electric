<template>
  <section class="space-y-5" aria-labelledby="titulo-comparativos">
    <header class="pl-3 border-l-2 border-primary/60">
      <h3
        id="titulo-comparativos"
        class="font-heading font-bold text-base md:text-lg text-off-white"
      >
        Comparativos lado a lado
      </h3>
      <p class="font-body text-[11px] md:text-xs text-gray-500 mt-0.5">
        Custos e performance dos modelos em barras visuais.
        Valores baseados em
        <strong class="text-off-white">{{ KM_MENSAL_PADRAO.toLocaleString('pt-BR') }} km/mês</strong>.
      </p>
    </header>

    <BlocoMetrica
      titulo="Custo a cada 100 km"
      descricao="Quanto custa rodar 100 km com cada modelo, por cenário."
    >
      <BarrasComparativas
        :modelos="modelos"
        :metricas="metricasCusto100"
        invertido
      />
    </BlocoMetrica>

    <BlocoMetrica
      titulo="Custo mensal estimado"
      :descricao="`Considerando ${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km por mês.`"
    >
      <BarrasComparativas
        :modelos="modelos"
        :metricas="metricasCustoMensal"
        invertido
      />
    </BlocoMetrica>

    <BlocoMetrica
      titulo="Performance e autonomia"
      descricao="Quanto cada modelo entrega de potência e alcance."
    >
      <BarrasComparativas
        :modelos="modelos"
        :metricas="metricasPerformance"
      />
    </BlocoMetrica>
  </section>
</template>

<script setup>
import { computed, h } from 'vue'
import {
  KM_MENSAL_PADRAO,
  custoPor100Km,
  custoMensal,
  formatarMoeda,
  formatarNumero,
} from '@/utils/custos.js'
import BarrasComparativas from './BarrasComparativas.vue'

const props = defineProps({
  modelos: { type: Array, required: true },
})

const BlocoMetrica = (blocoProps, { slots }) =>
  h(
    'section',
    {
      class: 'bg-surface rounded-2xl border border-surface3 p-4 md:p-6',
    },
    [
      h(
        'div',
        { class: 'flex items-start gap-3 mb-4 pl-3 border-l-2 border-primary/60' },
        [
          h('div', { class: 'min-w-0' }, [
            h(
              'h4',
              { class: 'font-heading font-bold text-base md:text-lg text-off-white' },
              blocoProps.titulo,
            ),
            blocoProps.descricao
              ? h(
                  'p',
                  { class: 'font-body text-[11px] md:text-xs text-gray-500 mt-0.5' },
                  blocoProps.descricao,
                )
              : null,
          ]),
        ],
      ),
      slots.default?.(),
    ],
  )
BlocoMetrica.props = ['titulo', 'descricao']

function buildCustoMetricas(fn, kmExtra = '') {
  const metricas = []

  for (const cenario of ['cidade', 'estrada']) {
    const valores = props.modelos.map((m) => {
      const variantes = ['gasolina', 'residencial', 'posto']
      let melhor = null
      for (const v of variantes) {
        const val = fn(m, v, cenario)
        if (val != null && (melhor == null || val < melhor.valor)) {
          melhor = { valor: val, variante: v }
        }
      }
      return melhor
    })

    const labelCenario = cenario === 'cidade' ? 'Cidade' : 'Estrada'

    metricas.push({
      chave: `${cenario}${kmExtra}`,
      label: kmExtra ? `${labelCenario} ${kmExtra}` : labelCenario,
      valores: valores.map((v) =>
        v ? { valor: v.valor, label: formatarMoeda(v.valor), legenda: legendaVariante(v.variante) } : null,
      ),
    })
  }

  return metricas
}

function legendaVariante(v) {
  if (v === 'gasolina') return 'gasolina'
  if (v === 'residencial') return 'energia residencial'
  if (v === 'posto') return 'posto de recarga'
  return ''
}

const metricasCusto100 = computed(() =>
  buildCustoMetricas((m, v, cenario) => custoPor100Km(m, v, cenario)),
)

const metricasCustoMensal = computed(() =>
  buildCustoMetricas((m, v, cenario) =>
    custoMensal(m, v, KM_MENSAL_PADRAO, cenario),
  ),
)

const metricasPerformance = computed(() => {
  return [
    {
      chave: 'autonomia',
      label: 'Autonomia',
      sufixo: ' km',
      valores: props.modelos.map((m) => {
        const km = m.specs?.autonomia_km
        return km != null ? { valor: km, label: `${km} km` } : null
      }),
    },
    {
      chave: '0_100',
      label: '0 a 100 km/h',
      menorMelhor: true,
      valores: props.modelos.map((m) => {
        const t = m.specs?.tempo_0_100
        return t != null
          ? { valor: t, label: `${formatarNumero(Number(t), 1)} s` }
          : null
      }),
    },
  ]
})
</script>
