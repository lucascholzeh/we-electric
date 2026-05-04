<template>
  <dl class="flex flex-col gap-3 mt-4">
    <div
      v-for="linha in linhas"
      :key="linha.label"
      class="flex flex-col gap-0.5 pb-2 border-b border-surface3/60"
    >
      <dt class="font-body text-xs uppercase tracking-wide text-gray-400">
        {{ linha.label }}
      </dt>
      <dd
        class="font-body text-sm text-off-white break-words"
        :class="{ 'line-clamp-3': linha.clamp }"
      >
        {{ linha.valor }}
      </dd>
    </div>
  </dl>
</template>

<script setup>
import { computed } from 'vue'
import {
  custoPor100Km,
  custoMensal,
  formatarMoeda,
  formatarNumero,
  KM_MENSAL_PADRAO,
} from '@/utils/custos.js'

const props = defineProps({
  modelo: { type: Object, required: true },
})

const combustivelLabel = {
  eletrico: 'Elétrico',
  combustao: 'Combustão (Gasolina)',
  hibrido: 'Híbrido (Gasolina + Elétrico)',
}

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

function fmtConsumo(m, tipo) {
  const s = m.specs || {}
  const val = tipo === 'cidade' ? s.consumo_cidade : s.consumo_estrada
  if (val == null) return '—'
  if (m.combustivel === 'hibrido') {
    const base = `${formatarNumero(Number(val), 1)} km/L`
    const ele = s.consumo_eletrico
    if (ele != null) return `${base} · ${formatarNumero(Number(ele), 1)} km/kWh`
    return base
  }
  const unidade = m.combustivel === 'eletrico' ? 'km/kWh' : 'km/L'
  return `${formatarNumero(Number(val), 1)} ${unidade}`
}

function custoResumo(m) {
  const partes = []
  const gas = custoPor100Km(m, 'gasolina')
  const res = custoPor100Km(m, 'residencial')
  const pos = custoPor100Km(m, 'posto')
  if (gas != null) partes.push(`${formatarMoeda(gas)} (gas.)`)
  if (res != null) partes.push(`${formatarMoeda(res)} (resid.)`)
  if (pos != null) partes.push(`${formatarMoeda(pos)} (posto)`)
  return partes.length ? partes.join(' · ') : '—'
}

function custoMensalResumo(m) {
  const partes = []
  const gas = custoMensal(m, 'gasolina')
  const res = custoMensal(m, 'residencial')
  const pos = custoMensal(m, 'posto')
  if (gas != null) partes.push(`${formatarMoeda(gas)} (gas.)`)
  if (res != null) partes.push(`${formatarMoeda(res)} (resid.)`)
  if (pos != null) partes.push(`${formatarMoeda(pos)} (posto)`)
  return partes.length ? partes.join(' · ') : '—'
}

const linhas = computed(() => {
  const m = props.modelo

  return [
    { label: 'Modelo', valor: m.modelo || '—' },
    { label: 'Marca', valor: m.marca || '—' },
    { label: 'Ano', valor: mostrar(m.ano) },
    { label: 'Combustível', valor: combustivelLabel[m.combustivel] || '—' },
    { label: 'Consumo cidade', valor: fmtConsumo(m, 'cidade') },
    { label: 'Consumo estrada', valor: fmtConsumo(m, 'estrada') },
    { label: 'Autonomia', valor: mostrar(m.specs?.autonomia_km, 'km') },
    ...[
      m.specs?.potencia_eletrica_cv != null
        ? { label: 'Potência elétrica', valor: mostrar(m.specs.potencia_eletrica_cv, 'cv') }
        : null,
      m.specs?.potencia_combustao_cv != null
        ? { label: 'Potência combustão', valor: mostrar(m.specs.potencia_combustao_cv, 'cv') }
        : null,
      m.specs?.potencia_combinada_cv != null
        ? { label: 'Potência combinada', valor: mostrar(m.specs.potencia_combinada_cv, 'cv') }
        : null,
    ].filter(Boolean),
    { label: '0 a 100 km/h', valor: mostrar(m.specs?.tempo_0_100, 's') },
    { label: 'Porta-malas', valor: mostrar(m.specs?.porta_malas_l, 'L') },
    { label: 'Preço base', valor: moedaInteira(m.specs?.preco_base) },
    { label: 'Custo por 100 km', valor: custoResumo(m) },
    { label: `Custo mensal (${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km)`, valor: custoMensalResumo(m) },
    { label: 'Descrição', valor: m.descricao || '—', clamp: true },
  ]
})
</script>
