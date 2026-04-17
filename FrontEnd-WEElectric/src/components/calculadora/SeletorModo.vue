<template>
  <div class="flex rounded-xl bg-surface2 border border-surface3 p-1 w-full max-w-xs mx-auto">
    <button
      type="button"
      class="flex-1 flex items-center justify-center gap-2 min-h-[44px] px-4 py-2
             rounded-lg font-heading font-bold text-sm transition-colors duration-200
             focus:outline-none focus:ring-2 focus:ring-primary"
      :class="modelValue === 'eletrico'
        ? 'bg-primary text-dark'
        : 'text-gray-400 hover:text-off-white'"
      @click="$emit('update:modelValue', 'eletrico')"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
      Elétrico
    </button>

    <button
      type="button"
      class="flex-1 flex items-center justify-center gap-2 min-h-[44px] px-4 py-2
             rounded-lg font-heading font-bold text-sm transition-colors duration-200
             focus:outline-none focus:ring-2 focus:ring-primary"
      :class="modelValue === 'hibrido'
        ? 'bg-primary text-dark'
        : 'text-gray-400 hover:text-off-white'"
      @click="$emit('update:modelValue', 'hibrido')"
    >
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
      Híbrido
    </button>
  </div>
</template>

<script setup>
defineProps({
  modelValue: { type: String, required: true },
})

defineEmits(['update:modelValue'])
</script>
