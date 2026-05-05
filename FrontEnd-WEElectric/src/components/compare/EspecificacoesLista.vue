<template>
  <div class="flex flex-col gap-4 mt-4">
    <!-- Identidade rápida (chips) -->
    <div class="flex flex-wrap gap-1.5">
      <span
        v-for="chip in chips"
        :key="chip.label"
        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full
               bg-surface2 border border-surface3
               font-body text-[11px] text-gray-300"
      >
        <span class="text-gray-500">{{ chip.label }}:</span>
        <span class="text-off-white font-medium">{{ chip.valor }}</span>
      </span>
    </div>

    <!-- Bloco de Consumo (sempre destacado e agrupado) -->
    <section
      class="rounded-xl border border-primary/30 bg-primary/5 p-3"
      aria-labelledby="sec-consumo"
    >
      <div class="flex items-center gap-2 mb-2 pl-2 border-l-2 border-primary">
        <h3
          id="sec-consumo"
          class="font-heading font-bold text-xs uppercase tracking-wider text-primary"
        >
          Consumo
        </h3>
      </div>

      <ul class="space-y-1.5">
        <li
          v-for="linha in linhasDeConsumo"
          :key="linha.chave"
          class="flex items-center justify-between gap-2"
        >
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
        </li>
      </ul>
    </section>

    <!-- Performance -->
    <SecaoEspec titulo="Performance">
      <ItemEspec
        v-for="item in linhasPerformance"
        :key="item.label"
        :label="item.label"
        :valor="item.valor"
      />
    </SecaoEspec>

    <!-- Espaço & Autonomia -->
    <SecaoEspec titulo="Espaço & Autonomia">
      <ItemEspec label="Autonomia" :valor="mostrar(modelo.specs?.autonomia_km, 'km')" />
      <ItemEspec label="Porta-malas" :valor="mostrar(modelo.specs?.porta_malas_l, 'L')" />
    </SecaoEspec>

    <!-- Custos -->
    <SecaoEspec titulo="Custos">
      <ItemEspec label="Preço base" :valor="moedaInteira(modelo.specs?.preco_base)" destaque />
      <ItemEspec label="Custo cidade / 100 km" :valor="custoResumo(modelo, 'cidade')" multilinha />
      <ItemEspec label="Custo estrada / 100 km" :valor="custoResumo(modelo, 'estrada')" multilinha />
      <ItemEspec
        :label="`Custo mensal cidade (${kmMensalLabel})`"
        :valor="custoMensalResumo(modelo, 'cidade')"
        multilinha
      />
      <ItemEspec
        :label="`Custo mensal estrada (${kmMensalLabel})`"
        :valor="custoMensalResumo(modelo, 'estrada')"
        multilinha
      />
    </SecaoEspec>

    <!-- Sobre -->
    <SecaoEspec v-if="modelo.descricao" titulo="Sobre">
      <p class="font-body text-xs text-gray-300 leading-relaxed line-clamp-4">
        {{ modelo.descricao }}
      </p>
    </SecaoEspec>
  </div>
</template>

<script setup>
import { computed, h } from 'vue'
import {
  custoPor100Km,
  custoMensal,
  formatarMoeda,
  formatarNumero,
  KM_MENSAL_PADRAO,
  combustivelLabel,
  linhasConsumo,
} from '@/utils/custos.js'

const props = defineProps({
  modelo: { type: Object, required: true },
})

// SecaoEspec — wrapper visual leve, definido inline para evitar mais arquivos.
const SecaoEspec = (sectionProps, { slots }) =>
  h(
    'section',
    {
      class: 'rounded-xl border border-surface3 bg-surface2/40 p-3',
    },
    [
      h(
        'h3',
        {
          class:
            'font-heading font-bold text-xs uppercase tracking-wider text-gray-400 mb-2 pl-2 border-l-2 border-surface3',
        },
        sectionProps.titulo,
      ),
      h('ul', { class: 'space-y-1.5' }, slots.default?.()),
    ],
  )
SecaoEspec.props = ['titulo']

const ItemEspec = (itemProps) => {
  const valorClass = itemProps.destaque
    ? 'font-heading font-bold text-base text-off-white'
    : 'font-heading font-bold text-sm text-off-white'

  if (itemProps.multilinha) {
    return h(
      'li',
      { class: 'flex flex-col gap-0.5' },
      [
        h(
          'span',
          { class: 'font-body text-[11px] text-gray-400' },
          itemProps.label,
        ),
        h(
          'span',
          { class: 'font-body text-xs text-off-white break-words' },
          itemProps.valor,
        ),
      ],
    )
  }

  return h(
    'li',
    { class: 'flex items-center justify-between gap-2' },
    [
      h(
        'span',
        { class: 'font-body text-[11px] text-gray-400 truncate' },
        itemProps.label,
      ),
      h(
        'span',
        { class: `${valorClass} whitespace-nowrap` },
        itemProps.valor,
      ),
    ],
  )
}
ItemEspec.props = ['label', 'valor', 'destaque', 'multilinha']

function mostrar(valor, sufixo = '') {
  if (valor === null || valor === undefined || valor === '') return '—'
  return sufixo ? `${valor} ${sufixo}` : String(valor)
}

function moedaInteira(valor) {
  if (valor === null || valor === undefined) return '—'
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(Number(valor))
}

function custoResumo(m, cenario) {
  const partes = []
  const gas = custoPor100Km(m, 'gasolina', cenario)
  const res = custoPor100Km(m, 'residencial', cenario)
  const pos = custoPor100Km(m, 'posto', cenario)
  if (gas != null) partes.push(`${formatarMoeda(gas)} (gas.)`)
  if (res != null) partes.push(`${formatarMoeda(res)} (resid.)`)
  if (pos != null) partes.push(`${formatarMoeda(pos)} (posto)`)
  return partes.length ? partes.join(' · ') : '—'
}

function custoMensalResumo(m, cenario) {
  const partes = []
  const gas = custoMensal(m, 'gasolina', KM_MENSAL_PADRAO, cenario)
  const res = custoMensal(m, 'residencial', KM_MENSAL_PADRAO, cenario)
  const pos = custoMensal(m, 'posto', KM_MENSAL_PADRAO, cenario)
  if (gas != null) partes.push(`${formatarMoeda(gas)} (gas.)`)
  if (res != null) partes.push(`${formatarMoeda(res)} (resid.)`)
  if (pos != null) partes.push(`${formatarMoeda(pos)} (posto)`)
  return partes.length ? partes.join(' · ') : '—'
}

const kmMensalLabel = computed(() =>
  `${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km`,
)

const chips = computed(() => {
  const m = props.modelo
  const lista = []
  if (m.ano) lista.push({ label: 'Ano', valor: m.ano })
  lista.push({ label: 'Tipo', valor: combustivelLabel(m) })
  return lista
})

const linhasDeConsumo = computed(() => linhasConsumo(props.modelo))

const linhasPerformance = computed(() => {
  const s = props.modelo.specs || {}
  const lista = []
  if (s.potencia_eletrica_cv != null)
    lista.push({ label: 'Potência elétrica', valor: mostrar(s.potencia_eletrica_cv, 'cv') })
  if (s.potencia_combustao_cv != null)
    lista.push({ label: 'Potência combustão', valor: mostrar(s.potencia_combustao_cv, 'cv') })
  if (s.potencia_combinada_cv != null)
    lista.push({ label: 'Potência combinada', valor: mostrar(s.potencia_combinada_cv, 'cv') })
  if (s.tempo_0_100 != null)
    lista.push({ label: '0 a 100 km/h', valor: mostrar(s.tempo_0_100, 's') })
  if (!lista.length) lista.push({ label: 'Dados de performance', valor: '—' })
  return lista
})
</script>
