const apiBase = window.PORTAL_API_BASE ?? '';
const state = { catalog: { products: [] }, cart: JSON.parse(localStorage.getItem('alhamd-portal-cart') ?? '[]') };
const $ = selector => document.querySelector(selector);
const money = value => `${new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(value) || 0)} ج.م`;
function saveCart() { localStorage.setItem('alhamd-portal-cart', JSON.stringify(state.cart)); $('#cart-count').textContent = state.cart.reduce((sum, line) => sum + line.quantity, 0); renderCart(); }
function renderCatalog() {
  const root = $('#catalog'); root.innerHTML = '';
  const products = state.catalog.products ?? [];
  if (!products.length) { $('#catalog-status').textContent = 'لم يتم نشر منتجات بعد. تواصل مع المطبعة لطلب مواصفات خاصة.'; return; }
  $('#catalog-status').hidden = true;
  products.forEach(product => {
    const article = document.createElement('article'); article.className = 'product';
    const min = Number(product.minQuantity ?? 1); const price = product.priceTiers?.[0]?.price ?? product.price ?? 0;
    article.innerHTML = `<div class="product-icon">${product.icon ?? '▣'}</div><h3></h3><p></p><div class="product-bottom"><span class="product-price">يبدأ من ${money(price)}</span><button type="button">أضف للسلة +</button></div>`;
    article.querySelector('h3').textContent = product.name; article.querySelector('p').textContent = `${product.description ?? ''} · أقل كمية ${min}`;
    article.querySelector('button').addEventListener('click', () => { const existing = state.cart.find(line => line.id === product.id); if (existing) existing.quantity += min; else state.cart.push({ id: product.id, name: product.name, price: Number(price), quantity: min, minQuantity: min, options: {} }); saveCart(); $('#cart-dialog').showModal(); });
    root.appendChild(article);
  });
}
function renderCart() {
  const root = $('#cart-items'); root.innerHTML = state.cart.length ? '' : '<p class="form-note">السلة فارغة. اختر منتجًا من الكتالوج.</p>';
  state.cart.forEach(line => { const row = document.createElement('div'); row.className = 'cart-line'; row.innerHTML = '<span></span><input type="number" aria-label="الكمية" /> <button type="button">حذف</button>'; row.querySelector('span').textContent = `${line.name} · ${money(line.price * line.quantity)}`; const input = row.querySelector('input'); input.value = line.quantity; input.min = line.minQuantity; input.addEventListener('change', () => { line.quantity = Math.max(line.minQuantity, Number(input.value) || line.minQuantity); saveCart(); }); row.querySelector('button').addEventListener('click', () => { state.cart = state.cart.filter(entry => entry.id !== line.id); saveCart(); }); root.appendChild(row); });
}
async function loadCatalog() {
  try { const response = await fetch(`${apiBase}/api/catalog`, { headers: { Accept: 'application/json' } }); if (!response.ok) throw new Error(`HTTP ${response.status}`); state.catalog = await response.json(); renderCatalog(); if (state.catalog.business) { $('#business-name').textContent = state.catalog.business.name; $('#footer-name').textContent = state.catalog.business.name; const phone = state.catalog.business.whatsapp ?? ''; const url = `https://wa.me/${phone.replace(/\D/g, '')}`; $('#whatsapp-link').href = url; $('#contact-whatsapp').href = url; } }
  catch (error) { $('#catalog-status').classList.add('error'); $('#catalog-status').textContent = `تعذر تحميل الكتالوج (${error.message}). تحقق من رابط Worker أو تواصل مع المطبعة.`; }
}
$('#cart-open').addEventListener('click', () => $('#cart-dialog').showModal()); $('#cart-close').addEventListener('click', () => $('#cart-dialog').close());
$('#order-form').addEventListener('submit', async event => {
  event.preventDefault(); if (!state.cart.length) return;
  const button = event.target.querySelector('button[type=submit]'); button.disabled = true; button.textContent = 'جارٍ إرسال الطلب…';
  const form = new FormData(event.target); const payload = { customerName: form.get('customerName'), phone: form.get('phone'), address: form.get('address'), notes: form.get('notes'), products: state.cart.map(line => ({ id: line.id, name: line.name, quantity: line.quantity, options: line.options })), quantity: state.cart.reduce((sum, line) => sum + line.quantity, 0) };
  try { const response = await fetch(`${apiBase}/api/orders`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); const result = await response.json(); if (!response.ok) throw new Error(result.error ?? 'تعذر إرسال الطلب'); state.cart = []; saveCart(); $('#order-form').hidden = true; $('#order-result').hidden = false; $('#order-result').innerHTML = `<div class="tracking-result"><strong>تم استلام طلبك بنجاح ✓</strong><br>رقم الطلب: <b>${result.number}</b><br>احتفظ برابط التتبع لمتابعة السعر والتصميم والتنفيذ.<br><a href="${apiBase}/track/${result.trackingToken}" target="_blank" rel="noreferrer">فتح صفحة تتبع الطلب ↗</a><br><a href="https://wa.me/?text=${encodeURIComponent(`مرحبًا، أرسلت الطلب ${result.number} وأريد إرسال التصميم.`)}" target="_blank" rel="noreferrer">فتح واتساب لإرسال التصميم ↗</a><p>فتح واتساب لا يعني أن الملف أُرسل تلقائيًا؛ أرفق الملف بنفسك داخل المحادثة.</p></div>`; }
  catch (error) { $('#order-result').hidden = false; $('#order-result').innerHTML = `<div class="notice error">${error.message}</div>`; }
  finally { button.disabled = false; button.textContent = 'تأكيد وإرسال الطلب'; }
});
$('#year').textContent = new Date().getFullYear(); saveCart(); loadCatalog();
