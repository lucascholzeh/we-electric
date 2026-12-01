import { onBeforeUnmount, watch } from 'vue'

export function useSnapshotDeadline(source, expire) {
  let timer
  watch(source, (meta) => {
    clearTimeout(timer)
    if (!meta) return
    const remaining = Date.parse(meta.expiresAt) - Date.now()
    if (!(remaining > 0)) expire()
    else timer = setTimeout(expire, remaining)
  }, { immediate: true })
  onBeforeUnmount(() => clearTimeout(timer))
}
