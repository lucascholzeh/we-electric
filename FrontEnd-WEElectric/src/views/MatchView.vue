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
        <div class="flex items-center justify-center gap-2.5 mb-5">
          <span class="block w-8 h-px bg-primary" />
          <span class="text-mono-label text-primary">Match · Perfil & recomendação</span>
          <span class="block w-8 h-px bg-primary" />
        </div>

        <h1
          class="font-heading font-extrabold text-off-white leading-[0.95] tracking-[-0.035em] mb-5"
          style="font-size: clamp(2rem, 6vw, 4rem); overflow-wrap: break-word;"
        >
          Encontre o
          <span class="text-primary"> veículo</span>
          que combina com você.
        </h1>

        <p class="font-body text-gray-400 text-base md:text-lg max-w-xl mx-auto leading-relaxed">
          Sete perguntas. Cruzamos seu perfil com nossa base e devolvemos o top 3 com justificativa.
        </p>

        <!-- Confirma a prioridade escolhida no convite flutuante -->
        <p
          v-if="prioridadeConviteAtiva"
          class="mt-6 inline-flex items-center gap-2.5 rounded-full border border-primary/40 bg-primary/10
                 px-4 py-2 font-body text-sm text-off-white"
        >
          <span class="block w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
          <span>
            Prioridade <strong class="font-semibold text-primary">{{ prioridadeDoConvite.label }}</strong>
            já selecionada · faltam 6 perguntas
          </span>
        </p>
      </header>

      <div class="relative max-w-2xl mx-auto">
        <CatalogoFiltros v-model="filtros" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6 text-sm text-gray-300">
          <label>Hipótese: combustível (R$/L)<input v-model="precoCombustivel" inputmode="decimal" class="block w-full min-h-[44px] px-3 rounded-lg bg-surface2 border border-surface3" /></label>
          <label>Hipótese: energia (R$/kWh)<input v-model="precoEnergia" inputmode="decimal" class="block w-full min-h-[44px] px-3 rounded-lg bg-surface2 border border-surface3" /></label>
          <label>Percentual elétrico PHEV<input v-model="percentualEletrico" type="number" min="0" max="100" placeholder="Obrigatório para PHEV" class="block w-full min-h-[44px] px-3 rounded-lg bg-surface2 border border-surface3" /></label>
          <label>Combustível da simulação (flex)<select v-model="combustivelCalculo" class="block w-full min-h-[44px] px-3 rounded-lg bg-surface2 border border-surface3"><option value="">Usar declarado</option><option value="gasoline">Gasolina</option><option value="ethanol">Etanol</option><option value="diesel">Diesel</option></select></label>
        </div>
        <p class="text-xs text-gray-400 mb-5">Custo misto: sem medição combinada, hipótese de 50% cidade e 50% estrada, por distância.</p>
        <!-- Formulário -->
        <form @submit.prevent="calcularMatch" class="mb-10 space-y-10">

          <!-- Sobre seu uso -->
          <fieldset>
            <legend class="font-heading font-semibold text-off-white text-lg tracking-[-0.015em] mb-5 pb-3 border-b border-surface3 w-full">
              Sobre seu uso
            </legend>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label class="block text-mono-label text-gray-400 mb-2">Uso principal</label>
                <SelectCustom
                  v-model="form.uso_principal"
                  :opcoes="OPCOES_USO"
                  :has-error="!!erros.uso_principal"
                />
                <p v-if="erros.uso_principal" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.uso_principal }}</p>
              </div>

              <div>
                <label class="block text-mono-label text-gray-400 mb-2">Possui carro hoje?</label>
                <SelectCustom
                  v-model="form.possui_carro"
                  :opcoes="OPCOES_POSSUI"
                />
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
                <label class="block text-mono-label text-gray-400 mb-2">Deslocamento diário</label>
                <SelectCustom
                  v-model="form.perfil_deslocamento"
                  :opcoes="OPCOES_DESLOCAMENTO"
                  :has-error="!!erros.perfil_deslocamento"
                />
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
                  <label class="block text-mono-label text-gray-400 mb-2">Viagens longas (300km+)</label>
                  <SelectCustom
                    v-model="form.frequencia_viagens_longas"
                    :opcoes="OPCOES_VIAGENS"
                    :has-error="!!erros.frequencia_viagens_longas"
                  />
                  <p v-if="erros.frequencia_viagens_longas" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.frequencia_viagens_longas }}</p>
                </div>
              </div>

              <div v-if="exibirFocoViagem">
                <label class="block text-mono-label text-gray-400 mb-2">Nas viagens longas, o que mais importa?</label>
                <SelectCustom
                  v-model="form.foco_viagem"
                  :opcoes="OPCOES_FOCO_VIAGEM"
                  :has-error="!!erros.foco_viagem"
                />
                <p v-if="erros.foco_viagem" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.foco_viagem }}</p>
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
                  <label
                    class="block text-mono-label mb-2"
                    :class="prioridadeConviteAtiva ? 'text-primary' : 'text-gray-400'"
                  >
                    Prioridade<span v-if="prioridadeConviteAtiva"> · já selecionada</span>
                  </label>
                  <SelectCustom
                    v-model="form.prioridade"
                    :opcoes="OPCOES_PRIORIDADE"
                    :has-error="!!erros.prioridade"
                  />
                  <p v-if="erros.prioridade" class="text-red-400 text-xs mt-1.5 font-body">{{ erros.prioridade }}</p>
                </div>
              </div>

              <div>
                <label class="block text-mono-label text-gray-400 mb-2">Orçamento disponível</label>
                <SelectCustom
                  v-model="form.faixa_investimento"
                  :opcoes="OPCOES_INVESTIMENTO"
                  :has-error="!!erros.faixa_investimento"
                />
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
        <p v-if="resultados && !resultados.length" role="status" class="text-gray-300 mb-5">Nenhum veículo elegível para este cenário e contexto de compra.</p>
        <details v-if="exclusoes.length" class="text-sm text-gray-300 mb-6">
          <summary class="cursor-pointer min-h-[44px]">{{ exclusoes.length }} fichas excluídas · ver motivos</summary>
          <ul class="space-y-3"><li v-for="v in exclusoes" :key="v.id"><strong>{{ v.nome }}</strong><p>{{ v.reasons.join(' ') }}</p></li></ul>
        </details>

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
                {{ resultados.length }}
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
import { useRoute } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useMatch } from '@/composables/useMatch.js'
import CatalogoFiltros from '@/components/shared/CatalogoFiltros.vue'
import { custoPor100Km } from '@/utils/custos.js'
import { familiaModelo } from '@/utils/matchScoring.js'
import MatchVeiculoCard from '@/components/match/MatchVeiculoCard.vue'
import SelectCustom from '@/components/shared/SelectCustom.vue'

const OPCOES_USO = [
  { value: 'trabalho', label: 'Trabalho' },
  { value: 'lazer', label: 'Lazer' },
  { value: 'familia', label: 'Família' },
  { value: 'misto', label: 'Misto' },
]
const OPCOES_POSSUI = [
  { value: 'sim', label: 'Sim' },
  { value: 'nao', label: 'Não' },
]
const OPCOES_DESLOCAMENTO = [
  { value: 'cidade_curta', label: 'Cidade — curtas distâncias (~20km)' },
  { value: 'cidade_longa', label: 'Cidade — longas distâncias (~70km)' },
  { value: 'estrada_curta', label: 'Estrada — cidades próximas (~60km)' },
  { value: 'estrada_longa', label: 'Estrada — longas distâncias (100km+)' },
]
const OPCOES_VIAGENS = [
  { value: 'nunca', label: 'Não faço' },
  { value: 'ate_3_mes', label: '1 a 3 por mês' },
  { value: 'ate_10_mes', label: '3 a 10 por mês' },
  { value: 'mais_10_mes', label: 'Mais de 10 por mês' },
]
const OPCOES_PRIORIDADE = [
  { value: 'economia', label: 'Economia' },
  { value: 'conforto', label: 'Conforto' },
  { value: 'performance', label: 'Performance' },
  { value: 'sustentabilidade', label: 'Sustentabilidade' },
]
const OPCOES_INVESTIMENTO = [
  { value: 'nao_definido', label: 'Não definido' },
  { value: 'ate_80k', label: 'Até R$ 80 mil' },
  { value: '80k_150k', label: 'R$ 80 mil – R$ 150 mil' },
  { value: '150k_250k', label: 'R$ 150 mil – R$ 250 mil' },
  { value: '250k_mais', label: 'Acima de R$ 250 mil' },
]
const OPCOES_FOCO_VIAGEM = [
  { value: 'conforto_economia', label: 'Conforto e economia (rodar mais, gastar menos)' },
  { value: 'performance', label: 'Performance (chegar rápido, retomadas fortes)' },
  { value: 'equilibrado', label: 'Equilibrado' },
]

const familiaKey = (veiculo) => familiaModelo(veiculo)

const route = useRoute()

const resultadosRef = ref(null)

const {
  filtros, exclusoes, percentualEletrico, precoCombustivel, precoEnergia, combustivelCalculo,
  form,
  erros,
  resultados,
  carregando,
  erro,
  exibirFocoViagem,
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

// Prioridade escolhida no convite flutuante (MatchConvite) chega via ?prioridade=
const prioridadeDoConvite = ref(null)
const prioridadeConviteAtiva = computed(
  () => !!prioridadeDoConvite.value && form.prioridade === prioridadeDoConvite.value.value,
)

function aplicarPrioridadeDaQuery() {
  const opcao = OPCOES_PRIORIDADE.find((o) => o.value === route.query.prioridade)
  if (!opcao) return
  form.prioridade = opcao.value
  prioridadeDoConvite.value = opcao
}

// Se logado e tem perfil, preenche o form automaticamente.
// A query vem depois para a escolha feita no convite prevalecer sobre o perfil salvo.
onMounted(async () => {
  await tentarCarregarPerfil()
  aplicarPrioridadeDaQuery()
})

function exportarPDF() {
  window.print()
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
