<template>
  <section
    class="mt-8 space-y-5"
    aria-labelledby="titulo-custos"
  >
    <!-- Header -->
    <header
      class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6
             flex flex-col gap-3"
    >
      <div>
        <h2
          id="titulo-custos"
          class="font-heading font-extrabold text-xl md:text-3xl text-off-white"
        >
          Comparação detalhada
        </h2>
        <p class="font-body text-xs md:text-sm text-gray-400 mt-1 max-w-3xl">
          Estimativas baseadas em gasolina
          <strong class="text-off-white">R$ {{ formatarNumero(PRECO_GASOLINA_LITRO) }}/L</strong>,
          energia residencial
          <strong class="text-off-white">R$ {{ formatarNumero(PRECO_ENERGIA_RESIDENCIAL) }}/kWh</strong>,
          posto de recarga
          <strong class="text-off-white">R$ {{ formatarNumero(PRECO_ENERGIA_POSTO) }}/kWh</strong>
          e rodagem de
          <strong class="text-off-white">{{ KM_MENSAL_PADRAO.toLocaleString('pt-BR') }} km/mês</strong>.
        </p>
      </div>

      <div class="flex flex-wrap gap-3">
        <div
          v-if="modeloMaisEconomico"
          class="inline-flex items-center gap-2 px-3 py-2 rounded-lg
                 bg-primary/10 border border-primary/30"
        >
          <span class="font-body text-[10px] uppercase tracking-wider text-primary font-bold">
            Mais econômico
          </span>
          <span class="font-body text-xs md:text-sm text-gray-300">
            <strong class="text-off-white">
              {{ modeloMaisEconomico.marca }} {{ modeloMaisEconomico.modelo }}
            </strong>
            —
            <span class="text-off-white">{{ formatarMoeda(modeloMaisEconomico._custo) }}</span>
            a cada 100 km
          </span>
        </div>

        <div
          v-if="modeloMelhorOpcao"
          class="inline-flex items-center gap-2 px-3 py-2 rounded-lg
                 bg-primary text-dark"
        >
          <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 shrink-0" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
          </svg>
          <span class="font-body text-[10px] uppercase tracking-wider font-bold">
            Melhor opção
          </span>
          <span class="font-heading font-bold text-xs">
            {{ modeloMelhorOpcao.marca }} {{ modeloMelhorOpcao.modelo }}
          </span>
          <span class="font-body text-[10px] opacity-80">
            ({{ modeloMelhorOpcao._vitorias }} categoria{{ modeloMelhorOpcao._vitorias !== 1 ? 's' : '' }})
          </span>
        </div>
      </div>
    </header>

    <!-- BLOCO: CONSUMO -->
    <BlocoMetrica
      titulo="Consumo"
      descricao="Cada modelo mostra suas linhas relevantes — combustão, elétrico ou ambos."
    >
      <div
        class="grid grid-cols-1 gap-3"
        :class="gridColsClass"
      >
        <CardConsumoModelo
          v-for="m in modelos"
          :key="m.id"
          :modelo="m"
        />
      </div>
    </BlocoMetrica>

    <!-- BLOCO: CUSTOS POR 100KM -->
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

    <!-- BLOCO: CUSTOS MENSAIS -->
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

    <!-- BLOCO: PERFORMANCE & AUTONOMIA -->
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
  PRECO_GASOLINA_LITRO,
  PRECO_ENERGIA_RESIDENCIAL,
  PRECO_ENERGIA_POSTO,
  KM_MENSAL_PADRAO,
  custoPor100Km,
  custoMensal,
  custoMaisBaratoPor100Km,
  formatarMoeda,
  formatarNumero,
} from '@/utils/custos.js'
import CardConsumoModelo from './CardConsumoModelo.vue'
import BarrasComparativas from './BarrasComparativas.vue'

const props = defineProps({
  modelos: { type: Array, required: true },
})

// Bloco wrapper genérico para cada seção de métrica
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
              'h3',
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

const gridColsClass = computed(() => {
  const n = props.modelos.length
  if (n === 1) return 'md:grid-cols-1'
  if (n === 2) return 'md:grid-cols-2'
  return 'md:grid-cols-3'
})

// ── Métricas de custo (cidade + estrada, agrupadas) ──

function buildCustoMetricas(fn, kmExtra = '') {
  const metricas = []

  for (const cenario of ['cidade', 'estrada']) {
    // Por modelo, escolhe a variante mais barata e mostra ela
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

// Conta vitórias por categoria para cada modelo e elege o que venceu mais
const modeloMelhorOpcao = computed(() => {
  if (props.modelos.length < 2) return null

  // Marca métricas de custo com menorMelhor:true explicitamente
  const custoMetricas = [
    ...metricasCusto100.value.map((m) => ({ ...m, menorMelhor: true })),
    ...metricasCustoMensal.value.map((m) => ({ ...m, menorMelhor: true })),
  ]
  const todasMetricas = [...custoMetricas, ...metricasPerformance.value]

  const contagem = props.modelos.map(() => 0)

  for (const metrica of todasMetricas) {
    const menorMelhor = metrica.menorMelhor === true
    const validos = metrica.valores
      .map((v, i) => ({ i, valor: v?.valor }))
      .filter((v) => v.valor != null)
    if (validos.length < 2) continue

    const melhorValor = menorMelhor
      ? Math.min(...validos.map((v) => v.valor))
      : Math.max(...validos.map((v) => v.valor))

    for (const { i, valor } of validos) {
      if (valor === melhorValor) contagem[i]++
    }
  }

  const maxVitorias = Math.max(...contagem)
  if (maxVitorias === 0) return null

  // Desempate: prefere o índice com mais vitórias
  const idx = contagem.indexOf(maxVitorias)
  return { ...props.modelos[idx], _vitorias: maxVitorias }
})
</script>
