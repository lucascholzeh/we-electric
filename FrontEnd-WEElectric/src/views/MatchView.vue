<template>
  <DefaultLayout>
    <section
      class="relative min-h-[calc(100vh-80px)] md:min-h-[calc(100vh-96px)]
             bg-dark px-4 md:px-10 py-12 md:py-20 overflow-hidden"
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

      <!-- Header -->
      <header class="relative max-w-3xl mx-auto mb-12 md:mb-16 text-center">
        <p class="text-mono-label text-primary mb-5">Match</p>

        <h1
          class="font-heading font-extrabold text-off-white leading-[0.95] tracking-[-0.035em] mb-5"
          style="font-size: clamp(2rem, 6vw, 4rem); overflow-wrap: break-word;"
        >
          Encontre
          <span class="italic font-medium text-off-white/60">o veículo</span>
          que combina com você.
        </h1>

        <p class="font-body text-gray-400 text-base md:text-lg max-w-xl mx-auto leading-relaxed">
          Sete perguntas. Cruzamos seu perfil com nossa base e devolvemos o top 3 com justificativa.
        </p>
      </header>

      <div class="relative max-w-2xl mx-auto">
        <!-- Formulário -->
        <form @submit.prevent="calcularMatch" class="mb-10 space-y-10">

          <!-- Sobre seu uso -->
          <fieldset>
            <legend class="font-heading font-semibold text-off-white text-lg tracking-[-0.015em] mb-5 pb-3 border-b border-surface3 w-full">
              Sobre seu uso
            </legend>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label for="m-uso" class="block text-mono-label text-gray-400 mb-2">Uso principal</label>
                <div class="relative">
                  <select id="m-uso" v-model="form.uso_principal" :class="selectCls(erros.uso_principal)">
                    <option value="" disabled>Selecione</option>
                    <option value="trabalho">Trabalho</option>
                    <option value="lazer">Lazer</option>
                    <option value="familia">Família</option>
                    <option value="misto">Misto</option>
                  </select>
                  <span class="select-chevron" aria-hidden="true" />
                </div>
                <p v-if="erros.uso_principal" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.uso_principal }}</p>
              </div>

              <div>
                <label for="m-possui" class="block text-mono-label text-gray-400 mb-2">Possui carro hoje?</label>
                <div class="relative">
                  <select id="m-possui" v-model="form.possui_carro" :class="selectCls()">
                    <option value="" disabled>Selecione</option>
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                  <span class="select-chevron" aria-hidden="true" />
                </div>
              </div>
            </div>
          </fieldset>

          <!-- Deslocamento -->
          <fieldset>
            <legend class="font-heading font-semibold text-off-white text-lg tracking-[-0.015em] mb-5 pb-3 border-b border-surface3 w-full">
              Deslocamento
            </legend>

            <div class="space-y-5">
              <div>
                <label for="m-desloc" class="block text-mono-label text-gray-400 mb-2">Deslocamento diário</label>
                <div class="relative">
                  <select id="m-desloc" v-model="form.perfil_deslocamento" :class="selectCls(erros.perfil_deslocamento)">
                    <option value="" disabled>Selecione</option>
                    <option value="cidade_curta">Cidade — curtas distâncias (~20km)</option>
                    <option value="cidade_longa">Cidade — longas distâncias (~70km)</option>
                    <option value="estrada_curta">Estrada — cidades próximas (~60km)</option>
                    <option value="estrada_longa">Estrada — longas distâncias (100km+)</option>
                  </select>
                  <span class="select-chevron" aria-hidden="true" />
                </div>
                <p v-if="erros.perfil_deslocamento" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.perfil_deslocamento }}</p>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label for="m-km" class="block text-mono-label text-gray-400 mb-2">Km por mês</label>
                  <input
                    id="m-km"
                    v-model.number="form.km_mensal_medio"
                    type="number"
                    min="0"
                    placeholder="Ex: 1500"
                    :class="inputCls(erros.km_mensal_medio)"
                  />
                  <p v-if="erros.km_mensal_medio" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.km_mensal_medio }}</p>
                </div>

                <div>
                  <label for="m-freq" class="block text-mono-label text-gray-400 mb-2">Viagens longas (300km+)</label>
                  <div class="relative">
                    <select id="m-freq" v-model="form.frequencia_viagens_longas" :class="selectCls(erros.frequencia_viagens_longas)">
                      <option value="" disabled>Selecione</option>
                      <option value="nunca">Não faço</option>
                      <option value="ate_3_mes">1 a 3 por mês</option>
                      <option value="ate_10_mes">3 a 10 por mês</option>
                      <option value="mais_10_mes">Mais de 10 por mês</option>
                    </select>
                    <span class="select-chevron" aria-hidden="true" />
                  </div>
                  <p v-if="erros.frequencia_viagens_longas" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.frequencia_viagens_longas }}</p>
                </div>
              </div>
            </div>
          </fieldset>

          <!-- Preferências -->
          <fieldset>
            <legend class="font-heading font-semibold text-off-white text-lg tracking-[-0.015em] mb-5 pb-3 border-b border-surface3 w-full">
              Preferências
            </legend>

            <div class="space-y-5">
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label for="m-pass" class="block text-mono-label text-gray-400 mb-2">Passageiros (incluindo você)</label>
                  <input
                    id="m-pass"
                    v-model.number="form.passageiros_frequentes"
                    type="number"
                    min="1"
                    max="7"
                    placeholder="Ex: 2"
                    :class="inputCls(erros.passageiros_frequentes)"
                  />
                  <p v-if="erros.passageiros_frequentes" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.passageiros_frequentes }}</p>
                </div>

                <div>
                  <label for="m-prio" class="block text-mono-label text-gray-400 mb-2">Prioridade</label>
                  <div class="relative">
                    <select id="m-prio" v-model="form.prioridade" :class="selectCls(erros.prioridade)">
                      <option value="" disabled>Selecione</option>
                      <option value="economia">Economia</option>
                      <option value="conforto">Conforto</option>
                      <option value="performance">Performance</option>
                      <option value="sustentabilidade">Sustentabilidade</option>
                    </select>
                    <span class="select-chevron" aria-hidden="true" />
                  </div>
                  <p v-if="erros.prioridade" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.prioridade }}</p>
                </div>
              </div>

              <div>
                <label for="m-inv" class="block text-mono-label text-gray-400 mb-2">Orçamento disponível</label>
                <div class="relative">
                  <select id="m-inv" v-model="form.faixa_investimento" :class="selectCls(erros.faixa_investimento)">
                    <option value="" disabled>Selecione</option>
                    <option value="nao_definido">Não definido</option>
                    <option value="ate_80k">Até R$ 80 mil</option>
                    <option value="80k_150k">R$ 80 mil – R$ 150 mil</option>
                    <option value="150k_250k">R$ 150 mil – R$ 250 mil</option>
                    <option value="250k_mais">Acima de R$ 250 mil</option>
                  </select>
                  <span class="select-chevron" aria-hidden="true" />
                </div>
                <p v-if="erros.faixa_investimento" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.faixa_investimento }}</p>
              </div>
            </div>
          </fieldset>

          <!-- CTA -->
          <div class="pt-2">
            <button
              type="submit"
              :disabled="carregando"
              class="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5
                     bg-primary text-dark font-heading font-bold
                     text-sm md:text-[15px] px-8 py-3.5 rounded-lg
                     min-h-[48px] transition-colors duration-200
                     hover:bg-primary-dark
                     disabled:opacity-50 disabled:cursor-not-allowed
                     focus:outline-none focus:ring-2 focus:ring-primary/40 focus:ring-offset-2 focus:ring-offset-dark"
            >
              <svg
                v-if="carregando"
                class="w-4 h-4 animate-spin"
                fill="none" viewBox="0 0 24 24"
              >
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>{{ resultados ? 'Recalcular match' : 'Encontrar meu match' }}</span>
              <span class="inline-block transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true">&rarr;</span>
            </button>
          </div>
        </form>

        <!-- Error -->
        <div
          v-if="erro"
          class="bg-red-500/10 border border-red-500/30 rounded-xl p-4 mb-6 text-center"
        >
          <p class="font-body text-sm text-red-400">{{ erro }}</p>
        </div>

        <!-- Results -->
        <Transition name="fade-up">
          <div v-if="resultados && resultados.length" ref="resultadosRef" class="space-y-8">
            <div class="flex items-center gap-4 max-w-3xl mx-auto">
              <span class="flex-1 h-px bg-surface3" />
              <span class="text-mono-label text-primary shrink-0">— Resultado</span>
              <span class="flex-1 h-px bg-surface3" />
            </div>

            <header class="text-center space-y-3">
              <h2 class="font-heading font-extrabold text-3xl md:text-5xl text-off-white tracking-[-0.035em] leading-tight">
                Top 3
                <span class="italic font-medium text-primary">veículos</span>
                para o perfil
              </h2>
              <p class="font-body text-sm md:text-base text-gray-400 max-w-xl mx-auto leading-relaxed">
                Ranking por compatibilidade — cada card detalha o match em 5 dimensões + eficiência.
              </p>
            </header>

            <div class="grid grid-cols-1 gap-6 md:gap-8 max-w-5xl mx-auto">
              <MatchVeiculoCard
                v-for="(item, i) in resultados"
                :key="familiaKey(item.veiculo)"
                :veiculo="item.veiculo"
                :score="item.score"
                :variantes="item.variantes"
                :ranking="i + 1"
                :max-valores="maxValoresEficiencia"
              />
            </div>

            <!-- Botão exportar PDF -->
            <div class="text-center no-print">
              <button
                @click="exportarPDF"
                class="inline-flex items-center justify-center gap-2 min-h-[44px] px-6
                       rounded-xl border border-surface3 bg-surface text-gray-300
                       font-body text-sm hover:border-primary/50 hover:text-primary
                       transition-colors duration-200"
              >
                <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a1 1 0 001 1h16a1 1 0 001-1v-3M3 7V4a1 1 0 011-1h4l2 3h8a1 1 0 011 1v3" />
                </svg>
                Exportar PDF
              </button>
            </div>

            <!-- Disclaimer -->
            <p class="font-body text-xs text-gray-600 text-center max-w-2xl mx-auto mt-2 no-print">
              Os resultados são baseados nas suas respostas e dados estimados dos veículos.
              Valores de consumo, autonomia e preço podem variar conforme condições reais de uso.
            </p>

            <!-- Cabeçalho visível apenas no print -->
            <div class="print-only print-header">
              <p class="print-brand">WE Electric</p>
              <p class="print-subtitle">Resultado de Match — Veículos Compatíveis</p>
            </div>
          </div>
        </Transition>
      </div>
    </section>
  </DefaultLayout>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useMatch } from '@/composables/useMatch.js'
import { custoPor100Km } from '@/utils/custos.js'
import { familiaModelo } from '@/utils/matchScoring.js'
import MatchVeiculoCard from '@/components/match/MatchVeiculoCard.vue'

const familiaKey = (veiculo) => familiaModelo(veiculo)

const resultadosRef = ref(null)

const {
  form,
  erros,
  resultados,
  carregando,
  erro,
  calcularMatch: calcularMatchBase,
  tentarCarregarPerfil,
} = useMatch()

async function calcularMatch() {
  await calcularMatchBase()
  if (resultados.value?.length) {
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

// Normaliza as barras de eficiência considerando o item principal de cada card
// e todas as variantes selecionáveis dentro dele, para que a troca de versão/ano
// dentro do card mantenha proporção visual consistente.
const maxValoresEficiencia = computed(() => {
  const itens = resultados.value || []
  if (!itens.length) return { custo: 25, autonomia: 700, eficiencia: 10 }

  let maxCusto = 0
  let maxAutonomia = 0
  let maxEficiencia = 0

  const veiculosParaNormalizar = []
  for (const item of itens) {
    veiculosParaNormalizar.push(item.veiculo)
    if (item.variantes?.length) {
      for (const v of item.variantes) veiculosParaNormalizar.push(v.veiculo)
    }
  }

  for (const veiculo of veiculosParaNormalizar) {
    const specs = veiculo.specs || {}

    const custos = [
      custoPor100Km(veiculo, 'residencial'),
      custoPor100Km(veiculo, 'gasolina'),
    ].filter((v) => v != null && Number.isFinite(v))
    if (custos.length) maxCusto = Math.max(maxCusto, ...custos)

    if (specs.autonomia_km) maxAutonomia = Math.max(maxAutonomia, specs.autonomia_km)

    const efs = [
      specs.consumo_cidade_eletrico,
      specs.consumo_estrada_eletrico,
      specs.consumo_cidade,
      specs.consumo_estrada,
    ].filter((v) => v != null && Number.isFinite(v))
    if (efs.length) maxEficiencia = Math.max(maxEficiencia, ...efs)
  }

  return {
    custo: Math.max(maxCusto * 1.15, 10),
    autonomia: Math.max(maxAutonomia * 1.1, 300),
    eficiencia: Math.max(maxEficiencia * 1.1, 5),
  }
})

// Se logado e tem perfil, preenche o form automaticamente
onMounted(() => {
  tentarCarregarPerfil()
})

function exportarPDF() {
  window.print()
}

function selectCls(hasError) {
  return [
    'field-editorial w-full pl-4 pr-10 py-3 rounded-lg bg-surface2/60 border text-off-white',
    'font-body text-sm focus:outline-none focus:border-primary/70 transition-colors duration-200',
    'appearance-none box-border min-h-[44px] cursor-pointer',
    hasError ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
  ].join(' ')
}

function inputCls(hasError) {
  return [
    'field-editorial w-full px-4 py-3 rounded-lg bg-surface2/60 border text-off-white',
    'font-body text-sm placeholder-gray-500 focus:outline-none focus:border-primary/70 transition-colors duration-200',
    'appearance-none box-border min-h-[44px]',
    hasError ? 'border-red-500/60' : 'border-surface3 hover:border-surface-line',
  ].join(' ')
}
</script>

<style scoped>
.fade-up-enter-active {
  transition: all 0.5s ease-out;
}
.fade-up-leave-active {
  transition: all 0.3s ease-in;
}
.fade-up-enter-from {
  opacity: 0;
  transform: translateY(20px);
}
.fade-up-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}

/* ── Chevron customizado para selects ── */
.select-chevron {
  position: absolute;
  right: 14px;
  top: 50%;
  width: 8px;
  height: 8px;
  border-right: 1.5px solid rgba(247, 244, 236, 0.5);
  border-bottom: 1.5px solid rgba(247, 244, 236, 0.5);
  transform: translateY(-65%) rotate(45deg);
  pointer-events: none;
  transition: border-color 0.2s ease;
}
.field-editorial:focus + .select-chevron,
.field-editorial:hover + .select-chevron {
  border-color: rgba(163, 230, 53, 0.85);
}

/* ── Esconder spinner do number input ── */
.field-editorial::-webkit-outer-spin-button,
.field-editorial::-webkit-inner-spin-button {
  -webkit-appearance: none;
  appearance: none;
  margin: 0;
}
.field-editorial[type='number'] {
  -moz-appearance: textfield;
  appearance: textfield;
}

/* ── Print ── */
.print-only { display: none; }

@media print {
  .no-print { display: none !important; }
  .print-only { display: block !important; }

  /* Ocultar formulário e navbar no PDF */
  form,
  nav,
  header > span { display: none !important; }

  /* Tema claro */
  * {
    background: white !important;
    color: #111 !important;
    border-color: #e5e7eb !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  .text-primary,
  [class*="text-primary"] { color: #5a9e1a !important; }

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
}
</style>
