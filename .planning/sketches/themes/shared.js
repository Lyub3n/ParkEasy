function showVariant(id, btn) {
  document.querySelectorAll('.variant').forEach(v => v.style.display = 'none');
  document.querySelectorAll('.variant-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('variant-' + id).style.display = 'block';
  (btn || document.querySelector('[data-v="' + id + '"]')).classList.add('active');
}
function toast(msg) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200);
}
function openDlg(id) { document.getElementById(id).classList.add('open'); }
function closeDlg(id) { document.getElementById(id).classList.remove('open'); }
function toggleChip(el) { el.classList.toggle('on'); }
function fakeSave(btn, done) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = '...';
  setTimeout(() => { btn.disabled = false; btn.textContent = old; if (done) done(); }, 700);
}
(function initTools() {
  const d = document.createElement('div'); d.id = 'sketch-tools';
  d.innerHTML = '<select id="th" onchange="document.querySelector(\'link[href*=default],link[href*=warm]\').href=\'../themes/\'+this.value+\'.css\'"><option value="default">Indigo</option><option value="warm">Warm</option></select>' +
    '<button onclick="vp(375)">📱</button><button onclick="vp(768)">▭</button><button onclick="vp(0)">🖥</button>';
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(d));
  window.vp = w => { const v = document.getElementById('viewport'); if (v) v.style.maxWidth = w ? w + 'px' : '100%'; };
})();
