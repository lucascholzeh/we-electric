<template>
  <DefaultLayout>
    <section
      class="min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
             bg-dark px-4 md:px-10 py-8 md:py-12"
    >
      <!-- Header -->
      <header class="max-w-4xl mx-auto text-center mb-8">
        <div class="flex justify-center mb-4">
          <div class="w-16 h-16 rounded-full bg-surface2 border border-surface3 flex items-center justify-center">
            <svg class="w-8 h-8 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          </div>
        </div>
        <h1 class="font-heading font-extrabold text-3xl sm:text-4xl md:text-6xl text-off-white mb-3 leading-tight">
          Calculadora de Economia
        </h1>
        <p class="font-body text-gray-400 text-base md:text-lg max-w-2xl mx-auto">
          Descubra quanto você pode economizar ao trocar seu carro a combustão por um veículo elétrico ou híbrido.
        </p>
      </header>

      <div class="max-w-4xl mx-auto">
        <!-- Mode Toggle -->
        <div class="mb-6">
          <p class="text-center font-body text-xs text-gray-500 mb-2">Tipo do novo veículo</p>
          <SeletorModo
            :model-value="modoVeiculo"
            @update:model-value="aoMudarModo"
          />
        </div>

        <!-- Vehicle Blocks -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-6">

          <!-- ========== COMBUSTION CARD ========== -->
          <BlocoVeiculo titulo="Seu carro atual" icone="fuel">
            <!-- Model select -->
            <div>
              <label for="comb-modelo" class="block font-body text-sm text-gray-300 mb-1.5">
                Selecione o veículo
              </label>
              <div class="relative">
                <select
                  id="comb-modelo"
                  v-model="combustaoModeloId"
                  class="w-full px-4 py-3 pr-10 rounded-lg bg-surface2 border text-off-white
                         font-body text-sm focus:outline-none focus:border-primary
                         focus:ring-1 focus:ring-primary/30 transition-colors duration-200
                         appearance-none box-border min-h-[44px] cursor-pointer"
                  :class="erros.combustaoModelo ? 'border-red-500/60' : 'border-surface3'"
                >
                  <option value="" disabled>Escolha um modelo</option>
                  <option
                    v-for="v in veiculosCombustao"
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
              <p v-if="erros.combustaoModelo" class="text-red-400 text-xs mt-1 font-body">{{ erros.combustaoModelo }}</p>
            </div>

            <!-- Specs (read-only) -->
            <Transition name="fade">
              <div v-if="combustaoModelo" class="bg-surface2/50 rounded-lg p-3 flex flex-col gap-2">
                <div class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Modelo</span>
                  <span class="font-body text-sm text-off-white font-medium">{{ combustaoModelo.nome }}</span>
                </div>
                <div class="flex justify-between items-center">
                  <span class="font-body text-xs text-gray-500">Consumo médio</span>
                  <span class="font-body text-sm text-primary font-medium">{{ combustaoModelo.consumo }} km/L</span>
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

          <!-- ========== NEW VEHICLE CARD ========== -->
          <BlocoVeiculo titulo="Novo veículo" icone="bolt">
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
          <div v-if="resultados" class="mb-8">
            <div class="w-12 h-1 bg-primary rounded-full mx-auto mb-6" />
            <h2 class="font-heading font-bold text-xl md:text-2xl text-off-white text-center mb-6">
              {{ resultados.economiaPositiva ? 'Sua economia estimada' : 'Resultado da simulação' }}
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
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import SeletorModo from '@/components/calculadora/SeletorModo.vue'
import BlocoVeiculo from '@/components/calculadora/BlocoVeiculo.vue'
import CampoEntrada from '@/components/calculadora/CampoEntrada.vue'
import PainelResultados from '@/components/calculadora/PainelResultados.vue'
import { useCalculadora } from '@/composables/useCalculadora.js'

const {
  modoVeiculo,
  combustaoModeloId,
  combustaoModelo,
  combustaoPrecoCombustivel,
  veiculosCombustao,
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
  calcular,
  limparResultados,
} = useCalculadora()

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
  background: #8CC63F;
  cursor: pointer;
  border: 2px solid #0a0a0a;
}

input[type="range"]::-moz-range-thumb {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #8CC63F;
  cursor: pointer;
  border: 2px solid #0a0a0a;
}

select option {
  background: #1a1a1a;
  color: #F5F5F5;
}
</style>
