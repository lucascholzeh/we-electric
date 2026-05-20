<template>
  <div class="w-full flex flex-col items-center">
    <svg
      :viewBox="`0 0 ${size} ${size}`"
      class="w-full h-auto max-w-[260px]"
      role="img"
      :aria-label="`Gráfico de match em ${dimensoes.length} dimensões`"
    >
      <!-- Grid rings -->
      <polygon
        v-for="(ring, i) in rings"
        :key="`ring-${i}`"
        :points="ring"
        fill="none"
        stroke="#323A29"
        stroke-width="1"
      />

      <!-- Eixos -->
      <line
        v-for="(eixo, i) in eixos"
        :key="`axis-${i}`"
        :x1="cx"
        :y1="cy"
        :x2="eixo.x"
        :y2="eixo.y"
        stroke="#323A29"
        stroke-width="1"
      />

      <!-- Polígono de score -->
      <polygon
        :points="poligonoScore"
        :fill="cor"
        fill-opacity="0.18"
        :stroke="cor"
        stroke-width="2"
        stroke-linejoin="round"
        class="transition-all duration-700 ease-out"
      />

      <!-- Pontos -->
      <circle
        v-for="(p, i) in pontosScore"
        :key="`pt-${i}`"
        :cx="p.x"
        :cy="p.y"
        r="3"
        :fill="cor"
      />

      <!-- Labels -->
      <text
        v-for="(eixo, i) in eixos"
        :key="`lbl-${i}`"
        :x="eixo.lblX"
        :y="eixo.lblY"
        :text-anchor="eixo.anchor"
        dominant-baseline="middle"
        class="fill-gray-400"
        style="font-family: 'DM Sans', sans-serif; font-size: 10px; font-weight: 500; letter-spacing: 0.04em;"
      >
        {{ eixo.label }}
      </text>

      <text
        v-for="(eixo, i) in eixos"
        :key="`val-${i}`"
        :x="eixo.lblX"
        :y="eixo.lblY + 11"
        :text-anchor="eixo.anchor"
        dominant-baseline="middle"
        class="fill-off-white"
        style="font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 700; font-variant-numeric: tabular-nums;"
      >
        {{ Math.round(eixo.valor) }}
      </text>
    </svg>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  dimensoes: { type: Array, required: true },
  cor: { type: String, default: '#A3E635' },
  size: { type: Number, default: 220 },
})

const cx = computed(() => props.size / 2)
const cy = computed(() => props.size / 2)
const raioMax = computed(() => props.size / 2 - 36)

function pontoNoEixo(idx, total, raio) {
  const angulo = (Math.PI * 2 * idx) / total - Math.PI / 2
  return {
    x: cx.value + Math.cos(angulo) * raio,
    y: cy.value + Math.sin(angulo) * raio,
    angulo,
  }
}

const eixos = computed(() =>
  props.dimensoes.map((d, i) => {
    const p = pontoNoEixo(i, props.dimensoes.length, raioMax.value)
    const pLbl = pontoNoEixo(i, props.dimensoes.length, raioMax.value + 18)
    let anchor = 'middle'
    if (Math.cos(p.angulo) > 0.2) anchor = 'start'
    else if (Math.cos(p.angulo) < -0.2) anchor = 'end'
    return {
      x: p.x,
      y: p.y,
      lblX: pLbl.x,
      lblY: pLbl.y,
      anchor,
      label: d.label,
      valor: d.valor,
    }
  }),
)

const rings = computed(() => {
  const niveis = [0.25, 0.5, 0.75, 1]
  return niveis.map((n) =>
    props.dimensoes
      .map((_, i) => {
        const p = pontoNoEixo(i, props.dimensoes.length, raioMax.value * n)
        return `${p.x},${p.y}`
      })
      .join(' '),
  )
})

const pontosScore = computed(() =>
  props.dimensoes.map((d, i) => {
    const norm = Math.max(0, Math.min(100, d.valor)) / 100
    return pontoNoEixo(i, props.dimensoes.length, raioMax.value * norm)
  }),
)

const poligonoScore = computed(() =>
  pontosScore.value.map((p) => `${p.x},${p.y}`).join(' '),
)
</script>
