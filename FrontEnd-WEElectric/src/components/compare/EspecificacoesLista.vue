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
  combustivelLabel,
  combustivelExibido,
} from '@/utils/custos.js'

const props = defineProps({
  modelo: { type: Object, required: true },
})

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

const linhas = computed(() => {
  const m = props.modelo

  return [
    { label: 'Modelo', valor: m.modelo || '—' },
    { label: 'Marca', valor: m.marca || '—' },
    { label: 'Ano', valor: mostrar(m.ano) },
    { label: 'Combustível', valor: combustivelLabel(m) },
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
    { label: 'Custo cidade / 100 km', valor: custoResumo(m, 'cidade') },
    { label: 'Custo estrada / 100 km', valor: custoResumo(m, 'estrada') },
    { label: `Custo mensal cidade (${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km)`, valor: custoMensalResumo(m, 'cidade') },
    { label: `Custo mensal estrada (${KM_MENSAL_PADRAO.toLocaleString('pt-BR')} km)`, valor: custoMensalResumo(m, 'estrada') },
    { label: 'Descrição', valor: m.descricao || '—', clamp: true },
  ]
})
</script>
