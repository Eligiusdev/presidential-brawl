import type { AIStyle } from '../types/game';

export const AI_STYLES = [
  { id: '', name: 'Equilibrada', description: 'Mezcla aproximación, defensa y ataques.' },
  { id: 'pressure', name: 'Presión', description: 'Cierra la distancia y ataca de cerca.' },
  { id: 'punish', name: 'Castigo', description: 'Retrocede, espera el fallo y responde en la recuperación.' },
  { id: 'distance', name: 'Distancia', description: 'Mantiene espacio y busca ataques de alcance.' },
] as const satisfies ReadonlyArray<{ id: AIStyle; name: string; description: string }>;

export function normalizeAIStyle(value: unknown): AIStyle {
  return AI_STYLES.find(style => style.id === value)?.id ?? '';
}
