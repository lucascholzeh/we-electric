<template>
  <div>
    <label
      v-if="label"
      :for="id"
      class="block font-body text-sm text-gray-300 mb-1.5"
    >
      {{ label }}
    </label>

    <div class="relative">
      <span
        v-if="prefix"
        class="absolute left-3 top-1/2 -translate-y-1/2 font-body text-sm text-gray-500 pointer-events-none select-none"
      >
        {{ prefix }}
      </span>

      <input
        :id="id"
        :type="type"
        :inputmode="inputmode"
        :value="modelValue"
        :placeholder="placeholder"
        :min="min"
        :step="step"
        class="w-full px-4 py-3 rounded-lg bg-surface2 border text-off-white
               font-body text-sm placeholder-gray-500
               focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30
               transition-colors duration-200 appearance-none box-border min-h-[44px]"
        :class="[
          erro ? 'border-red-500/60' : 'border-surface3',
          prefix ? 'pl-10' : '',
          suffix ? 'pr-16' : '',
        ]"
        @input="$emit('update:modelValue', $event.target.value)"
      />

      <span
        v-if="suffix"
        class="absolute right-3 top-1/2 -translate-y-1/2 font-body text-xs text-gray-500 pointer-events-none select-none"
      >
        {{ suffix }}
      </span>
    </div>

    <p v-if="hint && !erro" class="text-gray-500 text-xs mt-1 font-body">
      {{ hint }}
    </p>
    <p v-if="erro" class="text-red-400 text-xs mt-1 font-body">
      {{ erro }}
    </p>
  </div>
</template>

<script setup>
defineProps({
  id: { type: String, required: true },
  label: { type: String, default: '' },
  modelValue: { type: [String, Number], default: '' },
  type: { type: String, default: 'text' },
  inputmode: { type: String, default: 'text' },
  placeholder: { type: String, default: '' },
  hint: { type: String, default: '' },
  erro: { type: String, default: '' },
  prefix: { type: String, default: '' },
  suffix: { type: String, default: '' },
  min: { type: [String, Number], default: undefined },
  step: { type: [String, Number], default: undefined },
})

defineEmits(['update:modelValue'])
</script>
