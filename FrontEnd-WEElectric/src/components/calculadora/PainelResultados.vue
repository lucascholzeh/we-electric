<template>
  <div class="flex flex-col gap-5 painel-resultados">

    <!-- ── Hero card: destaque editorial principal ── -->
    <div
      class="relative rounded-2xl border overflow-hidden bg-gradient-to-br"
      :class="[paleta.borda, paleta.gradiente]"
    >
      <!-- Linha decorativa superior -->
      <div
        v-if="vencedor !== 'empate'"
        class="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent"
        :style="{ backgroundImage: `linear-gradient(to right, transparent, ${paleta.hex}99, transparent)` }"
      />
      <!-- Pattern decorativo de pontos -->
      <div
        v-if="vencedor !== 'empate'"
        class="absolute -top-3 -right-3 w-16 h-16 md:-top-4 md:-right-4 md:w-32 md:h-32 opacity-40 md:opacity-50 pointer-events-none"
        :style="{
          backgroundImage: `radial-gradient(${paleta.hex}52 1px, transparent 1px)`,
          backgroundSize: '10px 10px',
          maskImage: 'radial-gradient(circle at top right, black 0%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(circle at top right, black 0%, transparent 75%)',
        }"
        aria-hidden="true"
      />

      <div class="relative p-5 md:p-7">
        <div class="mb-3">
          <p class="font-mono text-sm md:text-base tracking-[0.22em] uppercase"
             :class="paleta.texto">
            Resultado mensal
          </p>
          <h3 class="font-heading font-extrabold text-2xl md:text-4xl text-off-white tracking-[-0.025em] leading-[1.05] mt-2">
            {{ vencedor === 'empate'
              ? 'Custo mensal praticamente igual'
              : 'Você economiza por mês' }}
          </h3>
        </div>

        <div class="flex items-end gap-3 flex-wrap mt-5">
          <span
            class="font-heading font-extrabold leading-none font-mono-feature tracking-[-0.04em]"
            style="font-size: clamp(2.5rem, 10vw, 4.5rem);"
            :class="paleta.texto"
          >
            {{ resultados.economiaMensalFmt }}
          </span>
          <span class="font-body text-sm md:text-base pb-2 text-gray-400">
            {{ vencedor === 'empate'
              ? 'de diferença'
              : vencedor === 'atual'
                ? 'a favor do veículo atual'
                : 'a favor do novo veículo' }}
          </span>
        </div>

        <div class="mt-6 grid grid-cols-2 gap-4 pt-5 border-t" :class="paleta.bordaSuave">
          <div class="flex flex-col gap-1">
            <p class="font-mono text-xs tracking-[0.18em] uppercase"
               :class="paleta.textoSuave">
              Projeção 12 meses
            </p>
            <p class="font-heading font-bold text-2xl md:text-3xl font-mono-feature tracking-[-0.02em]"
               :class="paleta.texto">
              {{ resultados.economiaAnualFmt }}
            </p>
          </div>
          <div class="flex flex-col gap-1">
            <p class="font-mono text-xs tracking-[0.18em] uppercase"
               :class="paleta.textoSuave">
              Projeção 3 anos
            </p>
            <p class="font-heading font-bold text-2xl md:text-3xl font-mono-feature tracking-[-0.02em]"
               :class="paleta.texto">
              {{ economia3AnosFmt }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Comparação de custo mensal ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <div class="flex items-start justify-between gap-3 mb-5">
        <div class="min-w-0">
          <p class="font-mono text-sm tracking-[0.22em] uppercase" :class="paleta.texto">
            Custo mensal estimado
          </p>
          <h3 class="font-heading font-extrabold text-2xl md:text-4xl text-off-white tracking-[-0.025em] leading-[1.05] mt-2">
            Veículo atual × Novo veículo
          </h3>
          <p class="font-body text-sm md:text-base text-gray-400 mt-1 leading-relaxed">
            Quanto cada um custa por mês na quilometragem informada.
          </p>
        </div>
        <span
          v-if="vencedor !== 'empate'"
          class="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-mono-label font-semibold border"
          :class="[paleta.bg, paleta.texto, paleta.borda]"
        >
          <svg class="w-3 h-3"
               :class="vencedor === 'atual' ? 'rotate-180' : ''"
               fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7-7m0 0l-7 7m7-7v18"/>
          </svg>
          {{ Math.abs(reducaoPercent) }}%
        </span>
      </div>

      <div class="flex flex-col gap-5">
        <!-- Veículo atual -->
        <div>
          <div class="flex justify-between items-baseline mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2 h-2 rounded-full bg-orange-400/80 shrink-0" />
              <span class="font-body text-sm md:text-base text-gray-200 truncate">Veículo atual</span>
            </div>
            <span class="font-mono-feature font-bold text-base md:text-lg tabular-nums"
                  :class="vencedor === 'atual' ? 'text-orange-400' : 'text-off-white'">
              {{ resultados.custoAtualFmt }}
            </span>
          </div>
          <div class="h-2.5 w-full rounded-full bg-surface2/60 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-1000 ease-out relative"
              :style="{ width: barraAtualPct + '%' }"
            >
              <div class="absolute inset-0 rounded-full" style="background: linear-gradient(90deg, rgba(251,146,60,0.5) 0%, rgba(251,146,60,0.95) 100%);" />
            </div>
          </div>
        </div>

        <!-- Novo veículo -->
        <div>
          <div class="flex justify-between items-baseline mb-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0"
                    :class="modoVeiculo === 'hibrido' ? 'bg-yellow-300' : 'bg-primary'" />
              <span class="font-body text-sm md:text-base text-gray-200 truncate">Novo veículo</span>
            </div>
            <span class="font-mono-feature font-bold text-base md:text-lg tabular-nums"
                  :class="vencedor === 'novo'
                    ? (modoVeiculo === 'hibrido' ? 'text-yellow-300' : 'text-primary')
                    : 'text-off-white'">
              {{ resultados.custoNovoFmt }}
            </span>
          </div>
          <div class="h-2.5 w-full rounded-full bg-surface2/60 overflow-hidden">
            <div
              class="h-full rounded-full transition-all duration-1000 ease-out relative"
              :style="{ width: barraNovoaPct + '%' }"
            >
              <div class="absolute inset-0 rounded-full"
                   :style="modoVeiculo === 'hibrido'
                     ? 'background: linear-gradient(90deg, rgba(253,224,71,0.45) 0%, rgba(253,224,71,1) 100%);'
                     : 'background: linear-gradient(90deg, rgba(163,230,53,0.45) 0%, rgba(163,230,53,1) 100%);'" />
            </div>
          </div>
        </div>
      </div>

      <div class="mt-5 pt-4 border-t border-surface3/60 flex justify-between items-center gap-3">
        <span class="font-body text-sm md:text-base text-gray-400">
          {{ vencedor === 'empate'
            ? 'Diferença'
            : vencedor === 'atual'
              ? 'O veículo atual é'
              : 'O novo veículo é' }}
        </span>
        <span class="font-heading font-bold text-base md:text-lg" :class="paleta.texto">
          {{ vencedor === 'empate'
            ? 'menor que 1%'
            : `${Math.abs(reducaoPercent)}% mais barato` }}
        </span>
      </div>
    </div>

    <!-- ── Gráfico economia acumulada 36 meses (refinado) ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6 no-print-break overflow-hidden">

      <!-- Cabeçalho com tooltip fixo -->
      <div class="flex items-start justify-between gap-3 mb-5">
        <div class="min-w-0">
          <p class="font-mono text-sm md:text-base tracking-[0.22em] uppercase" :class="paleta.texto">
            Economia acumulada
          </p>
          <h3 class="font-heading font-extrabold text-2xl md:text-4xl text-off-white tracking-[-0.025em] leading-[1.05] mt-2">
            Projeção 3 anos
          </h3>
          <p class="font-body text-sm text-gray-400 mt-1 leading-relaxed">
            <span class="hidden md:inline">Passe o mouse e clique para fixar um ponto.</span>
            <span class="md:hidden">Toque em um ponto para fixar.</span>
            <button
              v-if="pontoFixado !== null"
              type="button"
              class="ml-1 hover:underline font-medium"
              :class="paleta.texto"
              @click="pontoFixado = null"
            >Limpar</button>
          </p>
        </div>
        <div
          class="shrink-0 bg-dark border rounded-xl px-3 py-2 text-right min-w-[110px] transition-colors duration-200"
          :class="tooltipAtivo ? paleta.bordaForte : 'border-surface3'"
        >
          <div class="flex items-center justify-end gap-1.5 mb-0.5">
            <span
              v-if="pontoFixado !== null"
              class="inline-block w-1.5 h-1.5 rounded-full"
              :class="paleta.pontoBg"
              title="Valor fixado"
              aria-hidden="true"
            />
            <p class="font-mono-feature text-[10px] text-gray-500 uppercase tracking-wider">
              {{ tooltipAtivo ? tooltipAtivo.label : '3 anos' }}
            </p>
          </div>
          <p class="font-heading font-extrabold text-base md:text-lg tabular-nums" :class="paleta.texto">
            {{ tooltipAtivo ? tooltipAtivo.valorFmt : economia3AnosFmt }}
          </p>
        </div>
      </div>

      <!-- SVG -->
      <div class="relative w-full h-[260px] md:h-[320px]">
        <svg
          :viewBox="`0 0 ${AW} ${AH}`"
          preserveAspectRatio="xMidYMid meet"
          class="w-full h-full overflow-visible"
          @mouseleave="aoSairGrafico"
        >
          <defs>
            <linearGradient :id="gradId" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%"  :stop-color="paleta.hex"       stop-opacity="0.42"/>
              <stop offset="60%" :stop-color="paleta.hex"       stop-opacity="0.12"/>
              <stop offset="100%" :stop-color="paleta.hex"      stop-opacity="0"/>
            </linearGradient>
            <linearGradient :id="lineGradId" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%"  :stop-color="paleta.hexEscuro" stop-opacity="0.7"/>
              <stop offset="100%" :stop-color="paleta.hex"      stop-opacity="1"/>
            </linearGradient>
          </defs>

          <!-- Grid horizontal -->
          <line
            v-for="(gl, i) in aGridLinhas"
            :key="'ag' + i"
            :x1="APL" :y1="gl.y" :x2="AW - APR" :y2="gl.y"
            stroke="#262C1F" stroke-width="1" stroke-dasharray="4,5"
          />
          <text
            v-for="(gl, i) in aGridLinhas"
            :key="'agl' + i"
            :x="APL - 10" :y="gl.y + 5"
            text-anchor="end" font-size="13" fill="#9ca3af"
            font-family="'IBM Plex Mono', monospace"
          >{{ gl.label }}</text>

          <!-- Linha base zero -->
          <line
            :x1="APL" :y1="aYZero" :x2="AW - APR" :y2="aYZero"
            stroke="#3D4630" stroke-width="1.5"
          />

          <!-- Área preenchida -->
          <path :d="aPathArea" :fill="`url(#${gradId})`" />

          <!-- Linha principal -->
          <path
            :d="aPathLinha"
            fill="none"
            :stroke="`url(#${lineGradId})`"
            stroke-width="3"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!-- Marcos: 6m, 1a, 2a, 3a -->
          <g v-for="m in aMarcosVisiveis" :key="'mc' + m.idx">
            <line
              :x1="aPontos[m.idx].x" :y1="aPontos[m.idx].y"
              :x2="aPontos[m.idx].x" :y2="aYZero"
              stroke="#3D4630" stroke-width="1.2" stroke-dasharray="3,4"
            />
            <circle
              :cx="aPontos[m.idx].x" :cy="aPontos[m.idx].y"
              r="7"
              :fill="paleta.hex"
              stroke="#0B0E08" stroke-width="3"
            />
            <rect
              :x="aPontos[m.idx].x - 38"
              :y="aPontos[m.idx].y - 32"
              width="76" height="20" rx="5"
              :fill="paleta.svgBadgeBg"
              :stroke="paleta.svgBadgeBorda"
              stroke-width="1"
            />
            <text
              :x="aPontos[m.idx].x" :y="aPontos[m.idx].y - 17"
              text-anchor="middle" font-size="13" font-weight="700"
              :fill="paleta.hex"
              font-family="'IBM Plex Mono', monospace"
            >{{ m.valorAbrev }}</text>
            <text
              :x="aPontos[m.idx].x" :y="AH - 6"
              text-anchor="middle" font-size="13" fill="#9ca3af"
              font-family="'IBM Plex Mono', monospace"
              font-weight="500"
            >{{ m.label }}</text>
          </g>

          <!-- Indicador do ponto FIXADO (sempre visível) -->
          <g v-if="pontoFixado !== null">
            <line
              :x1="aPontos[pontoFixado].x" :y1="ATP"
              :x2="aPontos[pontoFixado].x" :y2="aYZero"
              :stroke="paleta.hex"
              stroke-width="1.5"
              opacity="0.7"
            />
            <circle
              :cx="aPontos[pontoFixado].x" :cy="aPontos[pontoFixado].y"
              r="10"
              :fill="paleta.hex"
              stroke="#0B0E08" stroke-width="3.5"
            />
            <circle
              :cx="aPontos[pontoFixado].x" :cy="aPontos[pontoFixado].y"
              r="14"
              fill="none"
              :stroke="paleta.hex"
              stroke-width="1.5"
              opacity="0.5"
            />
          </g>

          <!-- Linha vertical hover (transitória) -->
          <line
            v-if="hoverIdx !== null && hoverIdx !== pontoFixado"
            :x1="aPontos[hoverIdx].x" :y1="ATP"
            :x2="aPontos[hoverIdx].x" :y2="aYZero"
            :stroke="paleta.svgHover"
            stroke-width="1.5" stroke-dasharray="3,3"
          />
          <circle
            v-if="hoverIdx !== null && hoverIdx !== pontoFixado"
            :cx="aPontos[hoverIdx].x" :cy="aPontos[hoverIdx].y"
            r="8"
            :fill="paleta.hex"
            stroke="#0B0E08" stroke-width="3"
            opacity="0.85"
          />

          <!-- Áreas invisíveis de hover/clique por ponto -->
          <rect
            v-for="(pt, i) in aPontos"
            :key="'hr' + i"
            :x="pt.x - aXStep / 2"
            :y="ATP"
            :width="aXStep"
            :height="AH - ATP - ABP"
            fill="transparent"
            style="cursor: pointer;"
            @mouseenter="hoverIdx = i"
            @click.stop="aoClicarPonto(i)"
          />
        </svg>
      </div>

      <p v-if="pontoFixado !== null" class="font-body text-sm text-gray-400 mt-3 leading-relaxed flex items-center gap-1.5">
        <svg class="w-3 h-3 shrink-0" :class="paleta.texto" fill="currentColor" viewBox="0 0 20 20">
          <path d="M3 10a7 7 0 1014 0 7 7 0 00-14 0zm7 4a4 4 0 100-8 4 4 0 000 8z"/>
        </svg>
        Valor fixado em <strong class="text-off-white font-semibold">{{ aLabels[pontoFixado] }}</strong>. Clique novamente para soltar.
      </p>
    </div>

    <!-- ── Comparativo anual ── -->
    <div class="bg-surface rounded-2xl border border-surface3 p-5 md:p-6">
      <div class="mb-5">
        <p class="font-mono text-sm tracking-[0.22em] uppercase" :class="paleta.texto">
          Comparativo anual
        </p>
        <h3 class="font-heading font-extrabold text-2xl md:text-4xl text-off-white tracking-[-0.025em] leading-[1.05] mt-2">
          Custo de 12 meses, lado a lado
        </h3>
        <p class="font-body text-sm md:text-base text-gray-400 mt-1 leading-relaxed">
          O quanto cada veículo consome por ano em combustível ou energia.
        </p>
      </div>

      <div class="flex flex-col gap-1">
        <div class="flex justify-between items-center py-3 border-b border-surface3/60">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2 h-2 rounded-full bg-orange-400/80 shrink-0" />
            <span class="font-body text-sm md:text-base text-gray-200 truncate">Veículo atual</span>
          </div>
          <span class="font-mono-feature font-bold text-base md:text-lg tabular-nums"
                :class="vencedor === 'atual' ? 'text-orange-400' : 'text-off-white'">
            {{ custoAnualAtualFmt }}
          </span>
        </div>
        <div class="flex justify-between items-center py-3 border-b border-surface3/60">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2 h-2 rounded-full shrink-0"
                  :class="modoVeiculo === 'hibrido' ? 'bg-yellow-300' : 'bg-primary'" />
            <span class="font-body text-sm md:text-base text-gray-200 truncate">Novo veículo</span>
          </div>
          <span class="font-mono-feature font-bold text-base md:text-lg tabular-nums"
                :class="vencedor === 'novo'
                  ? (modoVeiculo === 'hibrido' ? 'text-yellow-300' : 'text-primary')
                  : 'text-off-white'">
            {{ custoAnualNovoFmt }}
          </span>
        </div>
        <div class="flex justify-between items-center pt-4 gap-3">
          <span class="font-body text-sm md:text-base font-semibold" :class="paleta.texto">
            {{ vencedor === 'empate'
              ? 'Diferença anual'
              : vencedor === 'atual'
                ? 'Você economiza ao manter o atual'
                : 'Você economiza ao trocar por ano' }}
          </span>
          <span class="font-heading font-extrabold text-2xl md:text-3xl tabular-nums tracking-[-0.02em]" :class="paleta.texto">
            {{ resultados.economiaAnualFmt }}
          </span>
        </div>
      </div>
    </div>

    <!-- ── Custo por 100km e parâmetros ── -->
    <div class="grid grid-cols-2 gap-3 md:gap-4">
      <div class="bg-surface rounded-2xl border border-surface3 p-4 md:p-5 flex flex-col gap-3">
        <div class="flex items-center gap-2">
          <span :class="paleta.texto">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </span>
          <p class="font-mono text-sm md:text-base tracking-[0.22em] uppercase" :class="paleta.texto">
            Custo / 100 km
          </p>
        </div>
        <div class="flex flex-col gap-2">
          <div class="flex justify-between items-baseline">
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full bg-orange-400/80 shrink-0" />
              <span class="font-body text-sm text-gray-300">Atual</span>
            </div>
            <span class="font-mono-feature font-bold text-sm md:text-base tabular-nums"
                  :class="vencedor === 'atual' ? 'text-orange-400' : 'text-off-white'">
              {{ custoPor100AtualFmt }}
            </span>
          </div>
          <div class="flex justify-between items-baseline">
            <div class="flex items-center gap-1.5">
              <span class="w-1.5 h-1.5 rounded-full shrink-0"
                    :class="modoVeiculo === 'hibrido' ? 'bg-yellow-300' : 'bg-primary'" />
              <span class="font-body text-sm text-gray-300">
                {{ modoVeiculo === 'hibrido' ? 'Híbrido' : 'Elétrico' }}
              </span>
            </div>
            <span class="font-mono-feature font-bold text-sm md:text-base tabular-nums"
                  :class="vencedor === 'novo'
                    ? (modoVeiculo === 'hibrido' ? 'text-yellow-300' : 'text-primary')
                    : 'text-off-white'">
              {{ custoPor100NovoFmt }}
            </span>
          </div>
        </div>
      </div>

      <div class="bg-surface rounded-2xl border border-surface3 p-4 md:p-5 flex flex-col gap-3">
        <div class="flex items-center gap-2">
          <span :class="paleta.texto">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round"
                d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/>
            </svg>
          </span>
          <p class="font-mono text-sm md:text-base tracking-[0.22em] uppercase" :class="paleta.texto">
            Parâmetros
          </p>
        </div>
        <div class="flex flex-col gap-2">
          <div class="flex justify-between items-baseline">
            <span class="font-body text-sm text-gray-300">km/mês</span>
            <span class="font-mono-feature font-bold text-sm md:text-base text-off-white tabular-nums">{{ resultados.kmMensal }}</span>
          </div>
          <div class="flex justify-between items-baseline">
            <span class="font-body text-sm text-gray-300">Consumo atual</span>
            <span class="font-mono-feature font-bold text-sm md:text-base text-off-white tabular-nums">{{ consumoAtualFmt }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- ── Botão exportar PDF ── -->
    <div class="no-print">
      <button
        @click="exportarPDF"
        class="group w-full flex items-center justify-center gap-2 min-h-[48px] rounded-xl
               border border-surface3 bg-surface text-gray-300 font-body text-sm
               hover:border-primary/50 hover:text-primary hover:bg-surface2/40
               transition-all duration-200"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 transition-transform group-hover:translate-y-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3M3 7V4a1 1 0 011-1h4l2 3h8a1 1 0 011 1v3" />
        </svg>
        Exportar PDF
      </button>
    </div>

    <!-- ── Cabeçalho visível apenas no print ── -->
    <div class="print-only print-header">
      <p class="print-brand">WE Electric</p>
      <p class="print-subtitle">Simulação de Economia — Veículo Elétrico</p>
    </div>

  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { formatarMoeda, formatarNumero } from '@/utils/custos.js'

const props = defineProps({
  resultados: { type: Object, required: true },
  modoVeiculo: { type: String, default: 'eletrico' },
})

const labelNovo = computed(() =>
  props.modoVeiculo === 'hibrido' ? 'Veículo híbrido' : 'Veículo elétrico'
)

// ── Vencedor da comparação ────────────────────────────────────────────────────
// 'atual' | 'novo' | 'empate'  →  governa cor e copy de toda a tela
const vencedor = computed(() => {
  const e = props.resultados.economiaMensal ?? 0
  if (Math.abs(e) < 0.5) return 'empate' // diferença < R$0,50/mês ≈ irrelevante
  return e > 0 ? 'novo' : 'atual'
})

// Paleta semântica do vencedor — uma única fonte de verdade pra cor/SVG/gradients.
// V01 (atual) = laranja  ·  V02 elétrico = lime  ·  V02 híbrido = amarelo
const paleta = computed(() => {
  if (vencedor.value === 'atual') {
    return {
      hex: '#FB923C',         // orange-400
      hexEscuro: '#EA580C',   // orange-600
      texto: 'text-orange-400',
      textoSuave: 'text-orange-400/80',
      bg: 'bg-orange-400/15',
      borda: 'border-orange-400/30',
      bordaForte: 'border-orange-400/50',
      bordaSuave: 'border-orange-400/30',
      pontoBg: 'bg-orange-400',
      gradiente: 'from-orange-400/[0.08] via-orange-400/[0.03] to-transparent',
      svgGradTopo: 'rgba(251,146,60,0.42)',
      svgGradMeio: 'rgba(251,146,60,0.12)',
      svgGradLinha1: '#F97316',
      svgGradLinha2: '#FB923C',
      svgBadgeBg: 'rgba(251,146,60,0.2)',
      svgBadgeBorda: 'rgba(251,146,60,0.55)',
      svgHover: 'rgba(251,146,60,0.45)',
    }
  }
  if (vencedor.value === 'novo' && props.modoVeiculo === 'hibrido') {
    return {
      hex: '#FDE047',         // yellow-300
      hexEscuro: '#EAB308',
      texto: 'text-yellow-300',
      textoSuave: 'text-yellow-300/80',
      bg: 'bg-yellow-300/15',
      borda: 'border-yellow-300/30',
      bordaForte: 'border-yellow-300/50',
      bordaSuave: 'border-yellow-300/30',
      pontoBg: 'bg-yellow-300',
      gradiente: 'from-yellow-300/[0.08] via-yellow-300/[0.03] to-transparent',
      svgGradTopo: 'rgba(253,224,71,0.42)',
      svgGradMeio: 'rgba(253,224,71,0.12)',
      svgGradLinha1: '#EAB308',
      svgGradLinha2: '#FDE047',
      svgBadgeBg: 'rgba(253,224,71,0.2)',
      svgBadgeBorda: 'rgba(253,224,71,0.55)',
      svgHover: 'rgba(253,224,71,0.45)',
    }
  }
  if (vencedor.value === 'novo') {
    return {
      hex: '#A3E635',         // primary lime
      hexEscuro: '#84CC16',
      texto: 'text-primary',
      textoSuave: 'text-primary/80',
      bg: 'bg-primary/15',
      borda: 'border-primary/30',
      bordaForte: 'border-primary/50',
      bordaSuave: 'border-primary/30',
      pontoBg: 'bg-primary',
      gradiente: 'from-primary/[0.08] via-primary/[0.03] to-transparent',
      svgGradTopo: 'rgba(163,230,53,0.42)',
      svgGradMeio: 'rgba(163,230,53,0.12)',
      svgGradLinha1: '#84CC16',
      svgGradLinha2: '#A3E635',
      svgBadgeBg: 'rgba(163,230,53,0.2)',
      svgBadgeBorda: 'rgba(163,230,53,0.55)',
      svgHover: 'rgba(163,230,53,0.45)',
    }
  }
  // empate
  return {
    hex: '#D4D4D4',
    hexEscuro: '#A3A3A3',
    texto: 'text-off-white',
    textoSuave: 'text-gray-400',
    bg: 'bg-surface2',
    borda: 'border-surface3',
    bordaForte: 'border-surface-line',
    bordaSuave: 'border-surface3',
    pontoBg: 'bg-gray-400',
    gradiente: 'from-surface2/40 via-transparent to-transparent',
    svgGradTopo: 'rgba(212,212,212,0.35)',
    svgGradMeio: 'rgba(212,212,212,0.10)',
    svgGradLinha1: '#A3A3A3',
    svgGradLinha2: '#D4D4D4',
    svgBadgeBg: 'rgba(212,212,212,0.18)',
    svgBadgeBorda: 'rgba(212,212,212,0.45)',
    svgHover: 'rgba(212,212,212,0.45)',
  }
})

// Rótulos para uso em copy
const nomeAtual = 'Veículo atual'
const nomeNovo = computed(() =>
  props.modoVeiculo === 'hibrido' ? 'Novo veículo' : 'Novo veículo'
)

const vencedorLabel = computed(() => {
  if (vencedor.value === 'atual') return nomeAtual
  if (vencedor.value === 'novo') return nomeNovo.value
  return 'Empate'
})

// ── Barras comparativas de custo mensal ───────────────────────────────────────
const maiorCusto = computed(() =>
  Math.max(props.resultados.custoAtual ?? 0, props.resultados.custoNovo ?? 0, 0.01)
)
const barraAtualPct = computed(() =>
  Math.min(100, Math.round(((props.resultados.custoAtual ?? 0) / maiorCusto.value) * 100))
)
const barraNovoaPct = computed(() =>
  Math.min(100, Math.round(((props.resultados.custoNovo ?? 0) / maiorCusto.value) * 100))
)
const reducaoPercent = computed(() => {
  const a = props.resultados.custoAtual ?? 0
  const n = props.resultados.custoNovo ?? 0
  if (!a) return 0
  return Math.round(((a - n) / a) * 100)
})

// ── Custo / 100km ─────────────────────────────────────────────────────────────
const km = computed(() => props.resultados.kmMensal || 1500)
const custoPor100Atual = computed(() => {
  const c = props.resultados.custoAtual ?? 0
  return km.value > 0 ? (c / km.value) * 100 : 0
})
const custoPor100Novo = computed(() => {
  const c = props.resultados.custoNovo ?? 0
  return km.value > 0 ? (c / km.value) * 100 : 0
})
const custoPor100AtualFmt = computed(() => `R$ ${formatarNumero(custoPor100Atual.value, 2)}`)
const custoPor100NovoFmt = computed(() => `R$ ${formatarNumero(custoPor100Novo.value, 2)}`)

// ── Comparativo anual ─────────────────────────────────────────────────────────
const custoAnualAtualFmt = computed(() => formatarMoeda((props.resultados.custoAtual ?? 0) * 12))
const custoAnualNovoFmt = computed(() => formatarMoeda((props.resultados.custoNovo ?? 0) * 12))

// ── Projeções ─────────────────────────────────────────────────────────────────
const economia3AnosFmt = computed(() =>
  formatarMoeda(Math.abs(props.resultados.economiaMensal ?? 0) * 36)
)
const consumoAtualFmt = computed(() => {
  const c = props.resultados.consumoAtual
  if (!c) return '—'
  return `${formatarNumero(Number(c), 1)} ${props.resultados.consumoAtualUnidade || 'km/L'}`
})

// ── Exportar PDF ──────────────────────────────────────────────────────────────
function exportarPDF() {
  window.print()
}

// ── Gráfico economia acumulada 36 meses ───────────────────────────────────────
// Coordenadas internas (viewBox) — proporção retrato preserva legibilidade
// em mobile ao manter aspectRatio em vez de esticar.
const AW = 760
const AH = 320
const APL = 62   // padding esquerdo (labels Y)
const APR = 24   // padding direito
const ATP = 40   // padding topo (espaço badges)
const ABP = 28   // padding base (labels X)
const aUsableH = AH - ATP - ABP

const gradId = 'areaGrad'
const lineGradId = 'lineGrad'

const aDados = computed(() => {
  const e = props.resultados.economiaMensal ?? 0
  return Array.from({ length: 36 }, (_, i) => e * (i + 1))
})

const aLabels = computed(() => {
  const nomes = ['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
  return Array.from({ length: 36 }, (_, i) => `${nomes[i % 12]}/A${Math.floor(i / 12) + 1}`)
})

const aValMax = computed(() => Math.max(0, ...aDados.value))
const aValMin = computed(() => Math.min(0, ...aDados.value))
const aRange  = computed(() => aValMax.value - aValMin.value || 1)

function aYFromVal(v) {
  return ATP + ((aValMax.value - v) / aRange.value) * aUsableH
}

const aYZero = computed(() => aYFromVal(0))
const aXStep  = computed(() => (AW - APL - APR) / 35)

const aPontos = computed(() =>
  aDados.value.map((val, i) => ({
    x: APL + i * aXStep.value,
    y: aYFromVal(val),
  }))
)

const aPathLinha = computed(() =>
  aPontos.value.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
)

const aPathArea = computed(() => {
  const yz  = aYZero.value
  const pts = aPontos.value
  return (
    `M ${pts[0].x.toFixed(1)} ${yz.toFixed(1)} ` +
    pts.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ') +
    ` L ${pts[35].x.toFixed(1)} ${yz.toFixed(1)} Z`
  )
})

function abrevMoeda(v) {
  if (!Number.isFinite(v)) return '—'
  const abs  = Math.abs(v)
  const sinal = v < 0 ? '−' : ''
  if (abs >= 1_000_000) return `${sinal}R$ ${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`
  if (abs >= 1000) return `${sinal}R$ ${(abs / 1000).toFixed(1).replace('.', ',')}k`
  return `${sinal}R$ ${Math.round(abs)}`
}

const aGridLinhas = computed(() =>
  [0.0, 0.33, 0.66, 1.0].map((f) => {
    const v = aValMin.value + f * aRange.value
    return { y: aYFromVal(v), label: abrevMoeda(v) }
  })
)

const aMarcosVisiveis = computed(() =>
  [
    { idx: 5,  label: '6 meses' },
    { idx: 11, label: '1 ano'   },
    { idx: 23, label: '2 anos'  },
    { idx: 35, label: '3 anos'  },
  ].map((m) => ({ ...m, valorAbrev: abrevMoeda(aDados.value[m.idx]) }))
)

// Estado do gráfico interativo:
// - hoverIdx: ponto sob o mouse (transitório)
// - pontoFixado: ponto que o usuário clicou para fixar (persistente)
// O tooltip no topo prioriza hoverIdx; quando o mouse sai, mostra o fixado;
// quando não há nenhum, mostra o resumo de 3 anos.
const hoverIdx = ref(null)
const pontoFixado = ref(null)

// Quando o resultado muda (novo cálculo), libera o ponto fixado
watch(
  () => props.resultados?.economiaMensal,
  () => { pontoFixado.value = null; hoverIdx.value = null },
)

function aoClicarPonto(idx) {
  // Clique no mesmo ponto fixado → desfixa
  pontoFixado.value = pontoFixado.value === idx ? null : idx
}

function aoSairGrafico() {
  hoverIdx.value = null
}

// Índice ativo (prioriza hover; fallback no fixado)
const idxAtivo = computed(() => hoverIdx.value ?? pontoFixado.value)

const tooltipAtivo = computed(() => {
  const i = idxAtivo.value
  if (i === null || i === undefined) return null
  return {
    label: aLabels.value[i],
    valorFmt: formatarMoeda(aDados.value[i]),
  }
})
</script>

<style scoped>
/* ── Print ── */
.print-only { display: none; }

@media print {
  .no-print { display: none !important; }
  .print-only { display: block !important; }

  .painel-resultados,
  .painel-resultados * {
    background: white !important;
    color: #111 !important;
    border-color: #e5e7eb !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .text-primary,
  [class*="text-primary"] {
    color: #5a9e1a !important;
  }

  .text-gray-300,
  .text-gray-500,
  .text-gray-400 {
    color: #555 !important;
  }

  .print-header {
    margin-bottom: 16px;
    padding-bottom: 12px;
    border-bottom: 2px solid #5a9e1a !important;
  }
  .print-brand {
    font-size: 20px;
    font-weight: 800;
    color: #5a9e1a !important;
    margin: 0;
  }
  .print-subtitle {
    font-size: 12px;
    color: #555 !important;
    margin: 2px 0 0;
  }

  .no-print-break {
    break-inside: avoid;
  }
}
</style>
