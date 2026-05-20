<template>
  <div class="bg-surface rounded-2xl border border-surface3 p-4 md:p-6 flex flex-col gap-4">
    <header class="flex items-center gap-3 pb-3 border-b border-surface3/60">
      <span
        v-if="numero"
        class="font-heading font-extrabold text-2xl text-primary leading-none tracking-[-0.04em] shrink-0"
      >
        {{ numero }}
      </span>
      <span v-if="numero" class="block w-6 h-px bg-surface-line shrink-0" />

      <div
        class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
        :class="icone === 'fuel'
          ? 'bg-orange-500/10 text-orange-400 border border-orange-500/20'
          : 'bg-primary/10 text-primary border border-primary/20'"
      >
        <svg v-if="icone === 'fuel'" class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
        </svg>
        <svg v-else class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      </div>

      <div class="min-w-0">
        <p class="text-mono-label" :class="icone === 'fuel' ? 'text-orange-400/70' : 'text-primary/70'">
          {{ icone === 'fuel' ? 'Veículo atual' : 'Novo veículo' }}
        </p>
        <h2 class="font-heading font-bold text-sm text-off-white leading-tight">
          {{ titulo }}
        </h2>
      </div>
    </header>

    <div class="flex flex-col gap-4">
      <slot />
    </div>
  </div>
</template>

<script setup>
defineProps({
  titulo: { type: String, required: true },
  icone: { type: String, default: 'fuel', validator: (v) => ['fuel', 'bolt'].includes(v) },
  numero: { type: String, default: '' },
})
</script>
