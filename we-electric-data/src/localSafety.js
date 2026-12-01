export const LOCAL_DATABASE_URL = 'postgresql://postgres:postgres@127.0.0.1:15422/postgres';
export const LOCAL_SUPABASE_URL = 'http://127.0.0.1:15421';

// Conferir também a autoridade original impede normalização de hosts como 127.1.
const LOCAL_DATABASE = /^postgres(?:ql)?:\/\/(?:[^\s/?#@\\]*@)?(?:127\.0\.0\.1|\[::1\])(?::\d+)?\/[^\s/?#\\]+$/;
const LOCAL_SUPABASE = /^https?:\/\/(?:127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/;

export function assertLocalUrl(value, target) {
  const pattern = target === 'DATABASE_URL' ? LOCAL_DATABASE : LOCAL_SUPABASE;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${target} inválida para WE_ENV=local`);
  }

  if (typeof value !== 'string' || !pattern.test(value)
    || !['127.0.0.1', '[::1]'].includes(parsed.hostname)
    || parsed.search || parsed.hash) {
    throw new Error(`${target} deve usar endereço literal de loopback, sem parâmetros, em WE_ENV=local`);
  }
  return value;
}
