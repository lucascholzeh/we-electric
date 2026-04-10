<template>
  <!-- Seção de notícias e informações de mercado -->
  <section class="bg-surface py-16 px-4 md:px-8 lg:px-16">
    <div class="max-w-7xl mx-auto">

      <div class="flex items-center gap-3 mb-10">
        <div class="w-1 h-8 bg-primary rounded-full" />
        <h2 class="font-heading font-bold text-3xl md:text-4xl text-off-white">
          Informações de Mercado
        </h2>
      </div>

      <!-- Destaque da semana -->
      <div class="mb-10">
        <HighlightCard :artigo="artigoDestaque" />
      </div>

      <!-- Grid de notícias — 1 col mobile, 2 tablet, 3 desktop -->
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <NewsCard
          v-for="(artigo, index) in noticias"
          :key="index"
          :artigo="artigo"
        />
      </div>
    </div>
  </section>
</template>

<script setup>
import HighlightCard from '@/components/HighlightCard.vue'
import NewsCard from '@/components/NewsCard.vue'

// TODO: trocar por chamada real à API quando o backend estiver pronto

const artigoDestaque = {
  title: 'Brasil bate recorde histórico de emplacamentos de elétricos em 2025',
  resumo:
    'Com mais de 80 mil unidades vendidas no acumulado do ano, o mercado de EVs no Brasil cresceu 140% em relação a 2024, impulsionado por incentivos fiscais e pela rápida expansão da rede de carregamento pública e privada.',
  categoria: 'Mercado',
  data: 'Abr 2026',
  image: 'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=1200&q=80',
}

const noticias = [
  {
    title: 'BYD lança novo modelo compacto com autonomia de 450 km no Brasil',
    resumo:
      'A montadora chinesa apresenta seu modelo de entrada para o mercado brasileiro com preço competitivo e carregamento rápido.',
    categoria: 'Lançamentos',
    data: 'Mar 2026',
    trending: true,
    image: 'https://images.unsplash.com/photo-1560958089-b8a1929cea89?w=600&q=80',
  },
  {
    title: 'Rede de carregamento rápido chega a 500 pontos em rodovias federais',
    resumo:
      'Parceria público-privada expande a infraestrutura de carregamento nas principais rodovias do país, facilitando viagens de longa distância.',
    categoria: 'Infraestrutura',
    data: 'Mar 2026',
    trending: false,
    image: 'https://images.unsplash.com/photo-1586336153815-3b98cd41b39e?w=600&q=80',
  },
  {
    title: 'Como calcular o custo real de um elétrico vs combustão no Brasil',
    resumo:
      'Guia completo com simulações reais de economia mensal considerando tarifa de energia, preço da gasolina e custo de manutenção.',
    categoria: 'Guias',
    data: 'Fev 2026',
    trending: true,
    image: 'https://images.unsplash.com/photo-1655723476532-0eb3ae4ded96?w=600&q=80',
  },
  {
    title: 'Governo anuncia isenção de IPI para híbridos plug-in fabricados no Brasil',
    resumo:
      'A medida deve reduzir o preço médio dos PHEVs em até 15% e estimular a produção nacional de veículos eletrificados.',
    categoria: 'Política',
    data: 'Fev 2026',
    trending: false,
    image: 'https://images.unsplash.com/photo-1630660664869-c9d3cc676880?w=600&q=80',
  },
  {
    title: 'Tesla Model 3 Highland: vale a pena comprar no Brasil em 2026?',
    resumo:
      'Revisamos o best-seller elétrico com foco no mercado brasileiro — autonomia real, custo de carregamento e suporte técnico.',
    categoria: 'Reviews',
    data: 'Jan 2026',
    trending: true,
    image: 'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?w=600&q=80',
  },
  {
    title: 'Os 5 melhores SUVs elétricos para comprar no Brasil em 2026',
    resumo:
      'Comparamos autonomia, porta-malas, conforto, segurança e custo de manutenção dos principais SUVs elétricos disponíveis no país.',
    categoria: 'Comparativos',
    data: 'Jan 2026',
    trending: false,
    image: 'https://images.unsplash.com/photo-1571987502951-3b30f7e4dc16?w=600&q=80',
  },
]
</script>
