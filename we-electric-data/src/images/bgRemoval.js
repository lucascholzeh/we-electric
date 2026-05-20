import { removeBackground } from '@imgly/background-removal-node';

export async function removeBg(inputBuffer, skip = false) {
  if (skip) {
    // Retorna o buffer original como PNG sem processar
    return inputBuffer;
  }

  try {
    const blob = await removeBackground(inputBuffer);
    const arrayBuffer = await blob.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (err) {
    // Fallback: retorna buffer original se remoção falhar
    console.warn('removeBg falhou, usando imagem original:', err.message);
    return inputBuffer;
  }
}
