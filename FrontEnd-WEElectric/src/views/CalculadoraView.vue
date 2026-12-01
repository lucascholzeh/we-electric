<template>
  <DefaultLayout>
    <section
      class="relative min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
             bg-dark px-4 md:px-10 py-10 md:py-16 overflow-hidden"
    >
      <!-- Background mesh + grid sutil -->
      <div class="absolute inset-0 bg-mesh-primary opacity-30 pointer-events-none" aria-hidden="true" />
      <div
        class="absolute inset-0 opacity-30 pointer-events-none"
        aria-hidden="true"
        style="background-image:
          linear-gradient(rgba(247,244,236,0.035) 1px, transparent 1px),
          linear-gradient(90deg, rgba(247,244,236,0.035) 1px, transparent 1px);
          background-size: 64px 64px;
          mask-image: radial-gradient(ellipse 80% 50% at 50% 0%, black 30%, transparent 80%);
          -webkit-mask-image: radial-gradient(ellipse 80% 50% at 50% 0%, black 30%, transparent 80%);"
      />

      <!-- Header editorial -->
      <header class="relative max-w-4xl mx-auto mb-10 md:mb-14 text-center">
        <div class="flex items-center justify-center gap-2.5 mb-5">
          <span class="block w-8 h-px bg-primary" />
          <span class="text-mono-label text-primary">Calculadora · Prova de economia</span>
          <span class="block w-8 h-px bg-primary" />
        </div>
        <h1
          class="font-heading font-extrabold text-off-white leading-[1] tracking-[-0.035em] mb-4"
          style="font-size: clamp(1.85rem, 6.5vw, 4.5rem); overflow-wrap: break-word;"
        >
          Quanto você
          <span class="text-primary">economiza</span>
          ao trocar?
        </h1>
        <p class="font-body text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
          Compare o veículo atual do cliente com o EV/Híbrido que você está oferecendo
          e veja em segundos quanto deixa de gastar por mês.
        </p>
      </header>

      <div class="relative max-w-4xl mx-auto">
        <CatalogoFiltros v-model="filtros" />
        <p v-if="erroVeiculos" role="alert" class="text-red-400 mb-4">{{ erroVeiculos }}</p>
        <label class="block text-gray-300 text-sm mb-4">Cenário de uso
          <select v-model="cenario" class="block mt-1 min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3">
            <option value="cidade">Cidade</option><option value="estrada">Estrada</option><option value="misto">Misto</option>
          </select>
        </label>
        <p v-if="cenario === 'misto'" class="text-sm text-gray-400 mb-4">Hipótese: sem medição combinada, 50% da distância em cidade e 50% em estrada; gasto ponderado por distância.</p>
        <label class="block text-gray-300 text-sm mb-4">Combustível da simulação (flex)
          <select v-model="combustivelCalculo" class="block mt-1 min-h-[44px] bg-surface2 border border-surface3 rounded-lg px-3">
            <option value="">Usar combustível declarado</option><option value="gasoline">Gasolina</option><option value="ethanol">Etanol</option><option value="diesel">Diesel</option>
          </select>
        </label>
        <!-- Mode Toggle — desktop only (above cards) -->
        <div class="hidden md:block mb-8">
          <p class="text-center text-mono-label text-gray-500 mb-2.5">Tipo do novo veículo</p>
          <SeletorModo
            :model-value="modoVeiculo"
            @update:model-value="aoMudarModo"
          />
        </div>

        <!-- Vehicle Blocks (grid sem conector "VS", cards com altura independente) -->
        <div class="relative">
          <div class="flex flex-col md:grid md:grid-cols-2 md:items-start gap-4 md:gap-6 mb-8">

            <!-- ========== VEHICLE A (Atual) ========== -->
            <BlocoVeiculo
              numero="01"
              cor="laranja"
              titulo="Veículo atual"
              :categoria="atualCategoria"
            >
              <!-- Seletor marca → modelo (qualquer tipo) -->
              <SeletorVeiculoAtual
                :model-value="atualModelo"
                :veiculos="veiculosTodos"
                :erro="erros.combustaoModelo"
                @update:model-value="selecionarAtual"
              />
              <CampoEntrada v-if="atualModelo?.powertrain?.value === 'PHEV'" id="atual-pct" label="Percentual elétrico do veículo atual" v-model="percentualEletricoAtual" inputmode="decimal" suffix="%" hint="Obrigatório: informe de 0 a 100" />

              <!-- Specs do veículo selecionado (mostra conforme tipo) -->
              <Transition name="fade">
                <div
                  v-if="atualModelo"
                  class="bg-surface2/40 rounded-xl border border-surface3/70 p-3.5 flex flex-col gap-2"
                >
                  <p class="text-mono-label mb-0.5"
                     :class="atualCategoria === 'eletrico' ? 'text-primary/80' : (atualCategoria === 'hibrido' ? 'text-yellow-300/80' : 'text-orange-400/80')">
                    Dados do veículo · {{ labelCategoria }}
                  </p>
                  <!-- Consumo combustão (km/L) — se for combustão ou híbrido -->
                  <div v-if="atualModelo.consumoL" class="flex justify-between items-center">
                    <span class="font-body text-xs text-gray-400">Consumo combustão</span>
                    <span class="font-mono-feature text-sm font-bold tabular-nums text-orange-400">
                      {{ Number(atualModelo.consumoL).toFixed(1) }} km/L
                    </span>
                  </div>
                  <!-- Consumo elétrico (km/kWh) — se for elétrico ou híbrido -->
                  <div v-if="atualModelo.consumoKwh" class="flex justify-between items-center">
                    <span class="font-body text-xs text-gray-400">Consumo elétrico</span>
                    <span class="font-mono-feature text-sm font-bold tabular-nums text-primary">
                      {{ Number(atualModelo.consumoKwh).toFixed(1) }} km/kWh
                    </span>
                  </div>
                  <!-- Sem dados (defensivo) -->
                  <div v-if="!atualModelo.consumoL && !atualModelo.consumoKwh"
                       class="flex justify-between items-center">
                    <span class="font-body text-xs text-gray-400">Consumo</span>
                    <span class="font-mono-feature text-sm text-gray-500">—</span>
                  </div>
                </div>
              </Transition>

              <!-- Campos de preço — condicionais por tipo do veículo atual -->
              <!-- Combustão pura ou híbrido → preço do combustível -->
              <CampoEntrada
                v-if="atualCategoria === 'combustao' || atualCategoria === 'hibrido'"
                id="atual-preco-comb"
                label="Preço do combustível"
                v-model="combustaoPrecoCombustivel"
                inputmode="decimal"
                placeholder="Ex: 6,50"
                prefix="R$"
                suffix="/litro"
                hint="Preço médio na sua região"
                :erro="erros.combustaoPreco"
              />

              <!-- Elétrico ou híbrido → preço da energia -->
              <template v-if="atualModelo?.powertrain?.value === 'BEV' || atualModelo?.powertrain?.value === 'PHEV'">
                <div>
                  <label class="block text-mono-label text-gray-400 mb-2">Tipo de recarga</label>
                  <div class="flex rounded-lg bg-surface2 border border-surface3 p-1">
                    <button
                      type="button"
                      class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                             transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary/60"
                      :class="atualTipoEnergia === 'residencial'
                        ? 'bg-primary text-dark shadow-sm'
                        : 'text-gray-400 hover:text-off-white'"
                      @click="atualTipoEnergia = 'residencial'"
                    >
                      Residencial
                    </button>
                    <button
                      type="button"
                      class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                             transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary/60"
                      :class="atualTipoEnergia === 'posto'
                        ? 'bg-primary text-dark shadow-sm'
                        : 'text-gray-400 hover:text-off-white'"
                      @click="atualTipoEnergia = 'posto'"
                    >
                      Posto de recarga
                    </button>
                  </div>
                </div>

                <CampoEntrada
                  id="atual-preco-energia"
                  label="Preço da energia"
                  v-model="atualPrecoEnergia"
                  inputmode="decimal"
                  placeholder="Ex: 0,85"
                  prefix="R$"
                  suffix="/kWh"
                  hint="Hip�tese edit�vel: sua tarifa"
                  :erro="erros.atualPrecoEnergia"
                />
              </template>
            </BlocoVeiculo>

            <!-- Mode Toggle — mobile only (between cards) -->
            <div class="md:hidden">
              <p class="text-center text-mono-label text-gray-500 mb-2">Tipo do novo veículo</p>
              <SeletorModo
                :model-value="modoVeiculo"
                @update:model-value="aoMudarModo"
              />
            </div>

            <!-- ========== VEHICLE B (Novo) ========== -->
            <BlocoVeiculo
              numero="02"
              :cor="modoVeiculo === 'hibrido' ? 'amarelo' : 'lime'"
              titulo="Novo veículo"
              :categoria="modoVeiculo === 'hibrido' ? 'hibrido' : 'eletrico'"
            >
              <!-- Seletor marca → modelo -->
              <SelectModeloNovo
                :marca="novoMarca"
                :modelo-id="novoModeloId"
                :marcas="marcasNovo"
                :modelos="modelosNovoPorMarca"
                :erro="erros.novoModelo"
                @update:marca="(v) => novoMarca = v"
                @update:modelo-id="(v) => novoModeloId = v"
              />

              <!-- Specs do veículo selecionado -->
              <Transition name="fade">
                <div
                  v-if="novoModelo"
                  class="bg-surface2/40 rounded-xl border border-surface3/70 p-3.5 flex flex-col gap-2"
                >
                  <p class="text-mono-label text-primary/80 mb-0.5">Dados do veículo</p>
                  <div class="flex justify-between items-center">
                    <span class="font-body text-xs text-gray-400">Modelo</span>
                    <span class="font-body text-sm text-off-white font-medium truncate ml-2">
                      {{ novoModelo.nome }}
                    </span>
                  </div>
                  <div class="flex justify-between items-center">
                    <span class="font-body text-xs text-gray-400">Consumo elétrico</span>
                    <span class="font-mono-feature text-sm text-primary font-bold tabular-nums">
                      {{ novoModelo.consumoKwh == null ? 'Não informado' : `${Number(novoModelo.consumoKwh).toFixed(2)} km/kWh` }}
                    </span>
                  </div>
                  <div v-if="modoVeiculo === 'hibrido'" class="flex justify-between items-center pt-1.5 mt-0.5 border-t border-surface3/60">
                    <span class="font-body text-xs text-gray-400">Consumo combustão</span>
                    <span class="font-mono-feature text-sm text-orange-400 font-bold tabular-nums">
                      {{ novoModelo.consumoL == null ? 'Não informado' : `${Number(novoModelo.consumoL).toFixed(2)} km/L` }}
                    </span>
                  </div>
                </div>
              </Transition>

              <!-- Tipo de recarga + Preço da energia (só após selecionar modelo) -->
              <template v-if="novoModelo?.powertrain?.value === 'BEV' || novoModelo?.powertrain?.value === 'PHEV'">
                <div>
                  <label class="block text-mono-label text-gray-400 mb-2">Tipo de recarga</label>
                  <div class="flex rounded-lg bg-surface2 border border-surface3 p-1">
                    <button
                      type="button"
                      class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                             transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary/60"
                      :class="tipoEnergia === 'residencial'
                        ? 'bg-primary text-dark shadow-sm'
                        : 'text-gray-400 hover:text-off-white'"
                      @click="tipoEnergia = 'residencial'"
                    >
                      Residencial
                    </button>
                    <button
                      type="button"
                      class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                             transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary/60"
                      :class="tipoEnergia === 'posto'
                        ? 'bg-primary text-dark shadow-sm'
                        : 'text-gray-400 hover:text-off-white'"
                      @click="tipoEnergia = 'posto'"
                    >
                      Posto de recarga
                    </button>
                  </div>
                  <p class="text-gray-500 text-xs mt-1.5 font-body leading-relaxed">
                    {{ tipoEnergia === 'residencial' ? 'Carregamento em casa, na tomada' : 'Eletropostos e estações de recarga' }}
                  </p>
                </div>

                <!-- Preço da energia -->
                <CampoEntrada
                  id="elet-preco"
                  label="Preço da energia"
                  v-model="novoPrecoEnergia"
                  inputmode="decimal"
                  placeholder="Ex: 0,85"
                  prefix="R$"
                  suffix="/kWh"
                  hint="Hip�tese edit�vel: sua tarifa"
                  :erro="erros.novoPrecoEnergia"
                />
              </template>

              <!-- Campos específicos do híbrido (só com modelo selecionado) -->
              <template v-if="novoModelo && novoModelo.powertrain?.value !== 'BEV'">
                <div class="border-t border-surface3 pt-4 mt-1">
                  <p class="text-mono-label text-gray-500 mb-3">
                    Motor a combustão (híbrido)
                  </p>
                  <div class="flex flex-col gap-4">
                    <CampoEntrada
                      id="hib-preco"
                      label="Preço do combustível"
                      v-model="novoPrecoCombustivelHib"
                      inputmode="decimal"
                      placeholder="Ex: 6,50"
                      prefix="R$"
                      suffix="/litro"
                      hint="Preço médio na sua região"
                      :erro="erros.novoPrecoCombHib"
                    />

                    <div v-if="novoModelo.powertrain?.value === 'PHEV'">
                      <label for="hib-pct" class="flex items-center justify-between font-body text-sm text-gray-300 mb-2">
                        <span>Uso no modo elétrico</span>
                        <span class="font-mono-feature font-bold text-primary text-base tabular-nums">{{ percentualEletrico }}%</span>
                      </label>
                      <input
                        id="hib-pct"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        v-model.number="percentualEletrico"
                        class="w-full min-h-[44px] px-3 rounded-lg bg-surface2 border border-surface3 text-off-white"
                      />
                      <div class="flex justify-between font-mono-feature text-[10px] text-gray-500 mt-1.5 tracking-wider">
                        <span>100% COMBUSTÃO</span>
                        <span>100% ELÉTRICO</span>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </BlocoVeiculo>
          </div>
        </div>

        <!-- Etapa 03 — bloco editorial compacto e centralizado -->
        <div class="relative mb-10 md:mb-12 max-w-md mx-auto text-center">
          <!-- chip editorial entre dois traços -->
          <div class="flex items-center justify-center gap-2.5 mb-4">
            <span class="block w-8 h-px bg-primary/60" aria-hidden="true" />
            <span class="font-mono text-base text-primary/80 tracking-[0.22em] uppercase">
              Etapa 03
            </span>
            <span class="block w-8 h-px bg-primary/60" aria-hidden="true" />
          </div>

          <h2 class="font-heading font-extrabold text-xl md:text-2xl text-off-white tracking-[-0.02em] leading-tight">
            Quilometragem mensal
          </h2>
          <p class="font-body text-xs md:text-sm text-gray-500 mt-1 mb-4 leading-relaxed">
            Quantos km, em média, são rodados por mês.
          </p>

          <div class="max-w-xs mx-auto text-left">
            <CampoEntrada
              id="km-mensal"
              label=""
              v-model="kmMensal"
              inputmode="numeric"
              placeholder="Ex: 1500"
              suffix="km/mês"
              :erro="erros.kmMensal"
            />
          </div>
        </div>

        <!-- Calculate Button -->
        <div class="flex justify-center mb-10">
          <button
            type="button"
            class="group relative w-full max-w-sm min-h-[56px] px-8 rounded-xl
                   bg-primary text-dark font-heading font-bold text-base md:text-lg
                   hover:bg-primary-dark transition-all duration-200
                   focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-dark
                   active:scale-[0.98] overflow-hidden
                   shadow-[0_0_30px_rgba(163,230,53,0.18)]"
            :disabled="calculando || carregandoVeiculos"
            @click="calcular"
          >
            <span class="relative z-10 flex items-center justify-center gap-2">
              Calcular economia
              <svg class="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5"
                fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M17 8l4 4m0 0l-4 4m4-4H3"/>
              </svg>
            </span>
            <span
              aria-hidden="true"
              class="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/30 to-transparent
                     -skew-x-12 group-hover:translate-x-[300%] transition-transform duration-1000"
            />
          </button>
        </div>

        <!-- Results -->
        <Transition name="resultados">
          <div v-if="resultados" ref="resultadosRef" class="mb-8">
            <div class="flex items-center gap-4 max-w-3xl mx-auto mb-6">
              <span class="flex-1 h-px bg-surface3" />
              <span class="text-mono-label text-primary shrink-0">— Resultado</span>
              <span class="flex-1 h-px bg-surface3" />
            </div>
            <h2 class="font-heading font-extrabold text-3xl md:text-4xl text-off-white text-center mb-7 tracking-[-0.03em]">
              {{ resultados.economiaPositiva ? 'Economia estimada' : 'Resultado da simulação' }}
            </h2>
            <PainelResultados
              :resultados="resultados"
              :modo-veiculo="modoVeiculo"
            />
          </div>
        </Transition>

        <!-- Disclaimer -->
        <p class="text-center font-body text-xs text-gray-600 max-w-lg mx-auto">
          Os valores são estimativas baseadas nos dados informados. Custos reais podem variar conforme
          hábitos de condução, condições da via e tarifas locais.
        </p>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { computed, nextTick, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import SeletorModo from '@/components/calculadora/SeletorModo.vue'
import BlocoVeiculo from '@/components/calculadora/BlocoVeiculo.vue'
import CampoEntrada from '@/components/calculadora/CampoEntrada.vue'
import PainelResultados from '@/components/calculadora/PainelResultados.vue'
import SeletorVeiculoAtual from '@/components/calculadora/SeletorVeiculoAtual.vue'
import SelectModeloNovo from '@/components/calculadora/SelectModeloNovo.vue'
import { useCalculadora } from '@/composables/useCalculadora.js'
import CatalogoFiltros from '@/components/shared/CatalogoFiltros.vue'

const resultadosRef = ref(null)

const {
  filtros, cenario, percentualEletricoAtual, combustivelCalculo, erroVeiculos, calculando, carregandoVeiculos,
  modoVeiculo,
  // Atual (any type)
  atualModelo,
  atualCategoria,
  selecionarAtual,
  atualPrecoEnergia,
  atualTipoEnergia,
  combustaoPrecoCombustivel,
  veiculosTodos,
  // New
  novoMarca,
  novoModeloId,
  novoModelo,
  marcasNovo,
  modelosNovoPorMarca,
  tipoEnergia,
  novoPrecoEnergia,
  novoPrecoCombustivelHib,
  percentualEletrico,
  kmMensal,
  erros,
  resultados,
  calcular: calcularBase,
  limparResultados,
} = useCalculadora()

const labelCategoria = computed(() => {
  const map = { eletrico: 'Elétrico', hibrido: 'Híbrido', combustao: 'Combustão' }
  return map[atualCategoria.value] ?? '—'
})

async function calcular() {
  await calcularBase()
  if (resultados.value) {
    await nextTick()
    scrollToResultado(resultadosRef.value)
  }
}

function scrollToResultado(el) {
  if (!el) return
  const navbarH = window.innerWidth >= 768 ? 96 : 80
  const top = el.getBoundingClientRect().top + window.scrollY - navbarH - 16
  window.scrollTo({ top, behavior: 'smooth' })
}

function aoMudarModo(novoModo) {
  modoVeiculo.value = novoModo
  limparResultados()
}
</script>

<style scoped>
.resultados-enter-active {
  animation: fadeIn 0.6s ease-in-out;
}
.resultados-leave-active {
  animation: fadeIn 0.4s ease-in-out reverse;
}

.fade-enter-active {
  animation: fadeIn 0.4s ease-in-out;
}
.fade-leave-active {
  animation: fadeIn 0.3s ease-in-out reverse;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #A3E635;
  cursor: pointer;
  border: 3px solid #0a0a0a;
  box-shadow: 0 0 0 1px rgba(163, 230, 53, 0.4), 0 2px 4px rgba(0, 0, 0, 0.3);
  transition: transform 0.15s ease;
}
input[type="range"]:hover::-webkit-slider-thumb,
input[type="range"]:focus::-webkit-slider-thumb {
  transform: scale(1.1);
}

input[type="range"]::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: #A3E635;
  cursor: pointer;
  border: 3px solid #0a0a0a;
}
</style>

