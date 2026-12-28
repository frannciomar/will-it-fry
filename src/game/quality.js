import { QUALITY } from '../core/config.js';
// Palpite inicial pelo aparelho e ajuste pelo fps medido. Só sobe a um nível que ainda não falhou.
export const isMobile = () => matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900;
export function guessQuality() {
  let gpu = '';
  try {
    const g = document.createElement('canvas').getContext('webgl2');
    const e = g && g.getExtension('WEBGL_debug_renderer_info');
    gpu = g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : '';
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch (e) { /* sem informação de GPU */ }
  const mem = navigator.deviceMemory || 8, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 'low';
  if (isMobile()) return /Adreno[^0-9]*[1-6][01]\d|Mali-(4|T|G3|G5[0-2])|PowerVR/i.test(gpu) || mem <= 4 || cores <= 4 ? 'low' : 'medium';
  return mem <= 4 || cores <= 4 ? 'medium' : 'high';
}
export function createAutoQuality(apply) {
  let warm = 5, t = 0, n = 0, good = 0, cap = isMobile() ? 1 : 2;
  return {
    pause() { warm = Math.max(warm, 2); t = n = 0; },
    update(rawDt, level) {
      if (rawDt > 0.25) { this.pause(); return; }           // aba voltou do fundo
      if (warm > 0) { warm -= rawDt; return; }
      t += rawDt; n++;
      if (t < 3) return;
      const fps = n / t, i = QUALITY.indexOf(level); t = n = 0;
      if (fps < 44 && i > 0) { cap = i - 1; good = 0; warm = 4; apply(QUALITY[i - 1]); }
      else if (fps > 56) { if (++good >= 5 && i < cap) { good = 0; warm = 4; apply(QUALITY[i + 1]); } }
      else good = 0;
    }
  };
}
