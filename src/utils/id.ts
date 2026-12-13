export const createId = (prefix = 'rec'): string => {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}`;
};

export function nextNumber(stateCounters: Record<string, number>, key: string, prefix: string): { number: string; counters: Record<string, number> } {
  const next = (stateCounters[key] ?? 0) + 1;
  return { number: `${prefix}-${String(next).padStart(5, '0')}`, counters: { ...stateCounters, [key]: next } };
}
