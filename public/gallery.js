(() => {
  const container = document.getElementById('activity-gallery');
  if (!container) return;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const dateText = value => {
    const m = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : esc(value);
  };
  fetch('/api/gallery').then(r => { if (!r.ok) throw new Error('相簿暫時無法載入'); return r.json(); })
    .then(({items = []}) => {
      if (!items.length) {
        container.innerHTML = '<p class="col-span-full text-center text-zen-muted py-8">目前尚無活動照片，歡迎稍後再來看看。</p>';
        return;
      }
      container.innerHTML = items.map(item => `<article class="rounded-xl overflow-hidden border border-zen-sand bg-white shadow-sm">
        <div class="aspect-video overflow-hidden bg-zen-sand"><img src="${esc(item.image)}" alt="${esc(item.title)}" class="w-full h-full object-cover" loading="lazy" /></div>
        <div class="p-4"><span class="text-xs text-zen-sage font-bold">${dateText(item.date)}</span>
        <h4 class="font-bold text-zen-ink mt-1">${esc(item.title)}</h4>
        ${item.caption ? `<p class="text-sm text-zen-muted mt-2">${esc(item.caption)}</p>` : ''}</div>
      </article>`).join('');
    })
    .catch(() => { container.innerHTML = '<p class="col-span-full text-center text-zen-muted py-8">活動照片目前無法載入，請稍後再試。</p>'; });
})();
