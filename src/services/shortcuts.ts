export const defaultShortcuts: Record<string, string> = {
  newInvoice: 'Ctrl+N', save: 'Ctrl+S', print: 'Ctrl+P', pdf: 'Ctrl+Shift+S', image: 'Ctrl+Shift+I', search: 'Ctrl+F', sidebar: 'Ctrl+B', lock: 'Ctrl+L', pos: 'Ctrl+Alt+K', production: 'Ctrl+Alt+O', back: 'Alt+Left', forward: 'Alt+Right', help: 'F1', fullscreen: 'F11', zoomIn: 'Ctrl+=', zoomOut: 'Ctrl+-', zoomReset: 'Ctrl+0',
};
export const shortcutLabels: Record<string, string> = { newInvoice: 'فاتورة جديدة', save: 'حفظ النموذج الحالي', print: 'طباعة', pdf: 'حفظ PDF', image: 'تصدير صورة', search: 'البحث الشامل', sidebar: 'طي أو توسيع القائمة', lock: 'قفل البرنامج', pos: 'فتح الكاشير', production: 'فتح التشغيل والتطوير', back: 'الرجوع', forward: 'التقدم', help: 'دليل الاختصارات', fullscreen: 'ملء الشاشة', zoomIn: 'تكبير الواجهة', zoomOut: 'تصغير الواجهة', zoomReset: 'الحجم الطبيعي' };
const STORAGE_KEY = 'alhamd-shortcuts-v1';
export function loadShortcuts(): Record<string, string> { try { return { ...defaultShortcuts, ...(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, string>) }; } catch { return { ...defaultShortcuts }; } }
export function saveShortcuts(map: Record<string, string>): void { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); }
export function eventShortcut(event: KeyboardEvent): string { const parts: string[] = []; if (event.ctrlKey) parts.push('Ctrl'); if (event.altKey) parts.push('Alt'); if (event.shiftKey) parts.push('Shift'); let key = event.key; if (key === ' ') key = 'Space'; if (key.length === 1) key = key.toUpperCase(); parts.push(key); return parts.join('+'); }
export function shortcutAction(event: KeyboardEvent, map = loadShortcuts()): string | null { const combo = eventShortcut(event); return Object.entries(map).find(([, value]) => value === combo)?.[0] ?? null; }
export const reservedShortcuts = ['Alt+F4', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Z', 'Ctrl+Y', 'Ctrl+W', 'Ctrl+Alt+Delete', 'Ctrl+Escape'];
