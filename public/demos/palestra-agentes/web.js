// Só na cópia do portfólio: no palco o deck anda pelo passador (teclado).
// Aqui quem visita pode estar no celular, então ganha botões, contador e deslizar.
(() => {
  // miniaturas e janela do apresentador já têm controle próprio; "captura" é para gerar as imagens do case
  const params = new URLSearchParams(location.search);
  if (['mini', 'apresentador', 'captura'].some(p => params.has(p))) return;
  const slides = [...document.querySelectorAll('.deck > section')];
  const total = slides.length;
  const tecla = key => dispatchEvent(new KeyboardEvent('keydown', { key }));

  const css = document.createElement('style');
  css.textContent = `
    .web-nav { position: fixed; z-index: 9999; right: 16px; bottom: 16px; display: flex; align-items: center; gap: 4px;
      padding: 4px; border-radius: 999px; background: rgba(17, 20, 28, .72); color: #fff;
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); font: 500 13px/1 system-ui, sans-serif;
      box-shadow: 0 4px 20px rgba(0, 0, 0, .18); }
    .web-nav button, .web-nav a { all: unset; cursor: pointer; display: grid; place-items: center; min-width: 40px; height: 40px;
      border-radius: 999px; color: inherit; }
    .web-nav button:hover, .web-nav a:hover { background: rgba(255, 255, 255, .14); }
    .web-nav button:focus-visible, .web-nav a:focus-visible { outline: 2px solid #7cc4ff; outline-offset: 2px; }
    .web-nav button:disabled { opacity: .35; cursor: default; background: none; }
    .web-nav .web-contador { min-width: 64px; text-align: center; font-variant-numeric: tabular-nums; opacity: .85; }
    .web-nav .web-voltar { padding: 0 14px 0 10px; gap: 6px; display: flex; }
    .web-nav .web-sep { width: 1px; height: 20px; background: rgba(255, 255, 255, .2); margin: 0 4px; }
    @media (max-width: 600px) { .web-nav .web-voltar span { display: none; } .web-nav .web-voltar { padding: 0; } }
  `;
  document.head.append(css);

  const seta = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const nav = document.createElement('nav');
  nav.className = 'web-nav';
  nav.setAttribute('aria-label', 'Navegação dos slides');
  nav.innerHTML = `
    <a class="web-voltar" href="/#projects">${seta('M15 18l-6-6 6-6')}<span>Voltar ao portfólio</span></a>
    <span class="web-sep" aria-hidden="true"></span>
    <button type="button" class="web-ant" aria-label="Slide anterior">${seta('M15 18l-6-6 6-6')}</button>
    <span class="web-contador" aria-live="polite"></span>
    <button type="button" class="web-prox" aria-label="Próximo slide">${seta('M9 18l6-6-6-6')}</button>`;
  document.body.append(nav);

  const ant = nav.querySelector('.web-ant'), prox = nav.querySelector('.web-prox'), contador = nav.querySelector('.web-contador');
  // o clique nos botões não pode deixar o foco preso neles: a tecla Espaço apertaria o botão de novo
  ant.addEventListener('click', () => { tecla('ArrowLeft'); ant.blur(); });
  prox.addEventListener('click', () => { tecla('ArrowRight'); prox.blur(); });

  const atualizar = () => {
    const n = slides.findIndex(s => s.classList.contains('ativo')) + 1 || 1;
    contador.textContent = `${n} / ${total}`;
    ant.disabled = n === 1;
    prox.disabled = n === total && !slides[n - 1].dataset.passos;
  };
  new MutationObserver(atualizar).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  atualizar();

  // deslizar para os lados no celular (fora da demo, que tem o próprio toque)
  let x0 = null, y0 = null;
  addEventListener('touchstart', e => { if (e.touches.length === 1 && !e.target.closest('.web-nav')) { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; } }, { passive: true });
  addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) tecla(dx < 0 ? 'ArrowRight' : 'ArrowLeft');
  }, { passive: true });
})();
