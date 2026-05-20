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
          <span class="italic font-medium text-off-white/55">economiza</span>
          ao trocar?
        </h1>
        <p class="font-body text-gray-400 text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
          Combustão atual <span class="text-off-white">×</span> EV/Híbrido escolhido. Veja em segundos
          quanto deixa de gastar com combustível por mês.
        </p>
      </header>

      <div class="relative max-w-4xl mx-auto">
        <!-- Mode Toggle — desktop only (above cards) -->
        <div class="hidden md:block mb-6">
          <p class="text-center font-body text-xs text-gray-500 mb-2">Tipo do novo veículo</p>
          <SeletorModo
            :model-value="modoVeiculo"
            @update:model-value="aoMudarModo"
          />
        </div>

        <!-- Vehicle Blocks -->
        <div class="flex flex-col md:grid md:grid-cols-2 gap-4 md:gap-6 mb-6">

          <!-- ========== COMBUSTION CARD ========== -->
          <BlocoVeiculo titulo="Seu carro atual" icone="fuel" numero="01" class="md:order-none">
            <!-- Seletor marca → modelo -->
            <SeletorVeiculoCombustao
              :model-value="combustaoModelo"
              :erro="erros.combustaoModelo"
              @update:model-value="selecionarCombustao"
              @limpar="limparCombustao"
            />

            <!-- Specs (read-only, preenchidas após seleção) -->
            <Transition name="fade">
              <div v-if="combustaoModelo" class="bg-surface2/50 rounded-lg p-3 flex flex-col gap-2">
                <div v-if="combustaoModelo.consumo_cidade" class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo cidade</span>
                  <span class="font-body text-sm text-primary font-medium">{{ combustaoModelo.consumo_cidade }} km/L</span>
                </div>
                <div v-if="combustaoModelo.consumo_estrada" class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo estrada</span>
                  <span class="font-body text-sm text-primary font-medium">{{ combustaoModelo.consumo_estrada }} km/L</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo médio</span>
                  <span class="font-body text-sm text-orange-400 font-medium">{{ combustaoModelo.consumo }} km/L</span>
                </div>
              </div>
            </Transition>

            <!-- Editable: fuel price -->
            <CampoEntrada
              id="comb-preco"
              label="Preço do combustível"
              v-model="combustaoPrecoCombustivel"
              inputmode="decimal"
              placeholder="Ex: 6,50"
              prefix="R$"
              suffix="/litro"
              hint="Preço médio na sua região"
              :erro="erros.combustaoPreco"
            />
          </BlocoVeiculo>

          <!-- Mode Toggle — mobile only (between cards) -->
          <div class="md:hidden">
            <p class="text-center font-body text-xs text-gray-500 mb-2">Tipo do novo veículo</p>
            <SeletorModo
              :model-value="modoVeiculo"
              @update:model-value="aoMudarModo"
            />
          </div>

          <!-- ========== NEW VEHICLE CARD ========== -->
          <BlocoVeiculo titulo="Novo veículo" icone="bolt" numero="02">
            <!-- Model select -->
            <div>
              <label for="novo-modelo" class="block font-body text-sm text-gray-300 mb-1.5">
                Selecione o veículo
              </label>
              <div class="relative">
                <select
                  id="novo-modelo"
                  v-model="novoModeloId"
                  class="w-full px-4 py-3 pr-10 rounded-lg bg-surface2 border text-off-white
                         font-body text-sm focus:outline-none focus:border-primary
                         focus:ring-1 focus:ring-primary/30 transition-colors duration-200
                         appearance-none box-border min-h-[44px] cursor-pointer"
                  :class="erros.novoModelo ? 'border-red-500/60' : 'border-surface3'"
                >
                  <option value="" disabled>Escolha um modelo</option>
                  <option
                    v-for="v in modelosNovo"
                    :key="v.id"
                    :value="v.id"
                  >
                    {{ v.marca }} — {{ v.nome }}
                  </option>
                </select>
                <div class="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                  </svg>
                </div>
              </div>
              <p v-if="erros.novoModelo" class="text-red-400 text-xs mt-1 font-body">{{ erros.novoModelo }}</p>
            </div>

            <!-- Specs (read-only) -->
            <Transition name="fade">
              <div v-if="novoModelo" class="bg-surface2/50 rounded-lg p-3 flex flex-col gap-2">
                <div class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Modelo</span>
                  <span class="font-body text-sm text-off-white font-medium">{{ novoModelo.nome }}</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo elétrico</span>
                  <span class="font-body text-sm text-primary font-medium">{{ novoModelo.consumoKwh }} km/kWh</span>
                </div>
                <div v-if="modoVeiculo === 'hibrido'" class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo combustão</span>
                  <span class="font-body text-sm text-orange-400 font-medium">{{ novoModelo.consumoL }} km/L</span>
                </div>
              </div>
            </Transition>

            <!-- Energy type toggle -->
            <div>
              <label class="block font-body text-sm text-gray-300 mb-1.5">Tipo de recarga</label>
              <div class="flex rounded-lg bg-surface2 border border-surface3 p-1">
                <button
                  type="button"
                  class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                         transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary"
                  :class="tipoEnergia === 'residencial'
                    ? 'bg-primary text-dark'
                    : 'text-gray-400 hover:text-off-white'"
                  @click="tipoEnergia = 'residencial'"
                >
                  Residencial
                </button>
                <button
                  type="button"
                  class="flex-1 min-h-[40px] px-3 py-1.5 rounded-md font-body text-sm font-medium
                         transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary"
                  :class="tipoEnergia === 'posto'
                    ? 'bg-primary text-dark'
                    : 'text-gray-400 hover:text-off-white'"
                  @click="tipoEnergia = 'posto'"
                >
                  Posto de recarga
                </button>
              </div>
              <p class="text-gray-500 text-xs mt-1 font-body">
                {{ tipoEnergia === 'residencial' ? 'Carregamento em casa, na tomada' : 'Eletropostos e estações de recarga' }}
              </p>
            </div>

            <!-- Editable: energy price -->
            <CampoEntrada
              id="elet-preco"
              label="Preço da energia"
              v-model="novoPrecoEnergia"
              inputmode="decimal"
              placeholder="Ex: 0,85"
              prefix="R$"
              suffix="/kWh"
              hint="Ajuste conforme sua tarifa"
              :erro="erros.novoPrecoEnergia"
            />

            <!-- Hybrid-only fields -->
            <template v-if="modoVeiculo === 'hibrido'">
              <div class="border-t border-surface3 pt-4 mt-1">
                <p class="font-body text-xs text-gray-500 mb-3 uppercase tracking-wider">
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

                  <!-- Electric usage slider -->
                  <div>
                    <label for="hib-pct" class="block font-body text-sm text-gray-300 mb-1.5">
                      Uso no modo elétrico: <span class="text-primary font-bold">{{ percentualEletrico }}%</span>
                    </label>
                    <input
                      id="hib-pct"
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      v-model.number="percentualEletrico"
                      class="w-full h-2 rounded-full appearance-none cursor-pointer
                             bg-surface3 accent-primary"
                    />
                    <div class="flex justify-between font-body text-xs text-gray-500 mt-1">
                      <span>100% combustão</span>
                      <span>100% elétrico</span>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </BlocoVeiculo>
        </div>

        <!-- Monthly KM -->
        <div class="max-w-sm mx-auto mb-8">
          <div class="mb-4 flex items-center justify-center gap-3">
            <span class="font-heading font-extrabold text-2xl text-primary leading-none tracking-[-0.04em]">03</span>
            <span class="block w-8 h-px bg-surface-line" />
            <span class="font-heading font-semibold text-sm md:text-base text-off-white tracking-[-0.01em]">Quilometragem mensal</span>
          </div>
          <CampoEntrada
            id="km-mensal"
            label="Quilometragem mensal"
            v-model="kmMensal"
            inputmode="numeric"
            placeholder="Ex: 1500"
            suffix="km/mês"
            hint="Quantos km você roda por mês em média"
            :erro="erros.kmMensal"
          />
        </div>

        <!-- Calculate Button -->
        <div class="flex justify-center mb-8">
          <button
            type="button"
            class="w-full max-w-sm min-h-[52px] px-8 rounded-xl
                   bg-primary text-dark font-heading font-bold text-base md:text-lg
                   hover:bg-primary-dark transition-all duration-200
                   focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-dark
                   active:scale-[0.98]"
            @click="calcular"
          >
            Calcular economia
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
import { nextTick, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import SeletorModo from '@/components/calculadora/SeletorModo.vue'
import BlocoVeiculo from '@/components/calculadora/BlocoVeiculo.vue'
import CampoEntrada from '@/components/calculadora/CampoEntrada.vue'
import PainelResultados from '@/components/calculadora/PainelResultados.vue'
import SeletorVeiculoCombustao from '@/components/calculadora/SeletorVeiculoCombustao.vue'
import { useCalculadora } from '@/composables/useCalculadora.js'

const resultadosRef = ref(null)

const {
  modoVeiculo,
  combustaoModelo,
  selecionarCombustao,
  limparCombustao,
  combustaoPrecoCombustivel,
  novoModeloId,
  novoModelo,
  modelosNovo,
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

async function calcular() {
  calcularBase()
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
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #A3E635;
  cursor: pointer;
  border: 2px solid #0a0a0a;
}

input[type="range"]::-moz-range-thumb {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #A3E635;
  cursor: pointer;
  border: 2px solid #0a0a0a;
}

</style>
