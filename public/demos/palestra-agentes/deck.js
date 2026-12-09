// Deck da palestra: navegação, apresentador, demos ao vivo e o campo de pontos.
(() => {
  const params = new URLSearchParams(location.search);
  const slides = [...document.querySelectorAll('.deck > section')];
  const contador = document.querySelector('#contador');
  const canal = new BroadcastChannel('deck-tdc');
  // aberto direto do arquivo (file://) a origem é opaca: aí as mensagens entre janelas e iframes vão sem filtro de origem
  const local = location.protocol === 'file:';
  const alvo = local ? '*' : location.origin;
  const pad = n => String(n).padStart(3, '0');
  const enviar = m => { try { canal.postMessage(m); } catch { /* miniatura: canal fechado */ } };
  let atual = 0;
  let passoDemo = 0; // demo com passador: quantos passos já foram feitos no slide atual
  const apresentador = params.has('apresentador');
  const painelDemo = () => slides[atual].querySelector('iframe[src*="etapas/index.html"]');

  // ---------- escala: 1920×1080 cabendo na janela ----------
  // o slide ocupa a tela inteira: o lado menor fica em 1920×1080 e o outro estica até a borda
  // (16:10 vira 1920×1200; ultrawide vira mais largo). Nada corta, só ganha espaço.
  const escalar = () => {
    const e = Math.min(innerWidth / 1920, innerHeight / 1080);
    const raiz = document.documentElement.style;
    raiz.setProperty('--escala', e);
    raiz.setProperty('--largura', `${Math.round(innerWidth / e)}px`);
    raiz.setProperty('--altura', `${Math.round(innerHeight / e)}px`);
  };
  addEventListener('resize', escalar); escalar();

  // ---------- tema do palco segue o slide ----------
  const tema = s => s.classList.contains('demo-ao-vivo') ? 'demo'
    : s.classList.contains('dark') ? 'escuro'
    : s.classList.contains('warm') ? 'vidro'
    : s.classList.contains('accent') ? 'espectro' : 'claro';

  // ---------- ir para um slide ----------
  function ir(n, { avisar = true, fragmentos = 'nenhum' } = {}) {
    n = Math.max(0, Math.min(slides.length - 1, n));
    slides[atual].classList.remove('ativo');
    atual = n;
    const s = slides[n];
    s.classList.add('ativo');
    s.querySelectorAll('.fragment').forEach(f => f.classList.toggle('visible', fragmentos === 'todos'));
    document.body.dataset.tema = tema(s);
    contador.textContent = `[ ${pad(n + 1)} / ${pad(slides.length)} ]`;
    // demo: carrega só quando o slide abre (e fica carregada para não perder o estado)
    // (a janela do apresentador não carrega a demo: senão seriam dois agentes no mesmo canal)
    if (!params.has('mini') && !apresentador) s.querySelectorAll('iframe[data-src]:not([src])').forEach(f => { f.src = f.dataset.src; });
    // demo com passador: toda vez que o slide abre, ela recomeça do passo 0
    passoDemo = 0;
    if (s.dataset.passos && !apresentador) painelDemo()?.contentWindow?.postMessage({ t: 'demo-reset' }, alvo);
    // robô: refaz a revelação a cada vez que o slide abre
    if (!params.has('mini')) s.querySelectorAll('iframe.agentes-3d[src]').forEach(f => f.contentWindow?.postMessage({ t: 'agentes-entrar' }, alvo));
    if (!params.has('mini')) history.replaceState(null, '', `#${n + 1}`);
    if (avisar) enviar({ t: 'slide', n, k: fragmentos });
  }

  // ---------- títulos grandes entram letra a letra (como no design system) ----------
  // cada letra vira <span class="char-mask"><span class="letra">; cada palavra fica inteira na linha


  // fragmentos: os k primeiros visíveis; a outra janela acompanha
  const frags = () => [...slides[atual].querySelectorAll('.fragment')];
  const vistos = () => frags().filter(f => f.classList.contains('visible')).length;
  function marcar(k, avisar = true) {
    frags().forEach((f, i) => f.classList.toggle('visible', i < k));
    if (avisar) enviar({ t: 'frag', n: atual, k });
  }
  function passoDaDemo() {
    passoDemo++;
    if (apresentador) enviar({ t: 'demo-avancar', n: atual });
    else painelDemo()?.contentWindow?.postMessage({ t: 'demo-passo', n: passoDemo }, alvo);
  }
  function proximo() {
    if (vistos() < frags().length) return marcar(vistos() + 1);
    if (passoDemo < Number(slides[atual].dataset.passos || 0)) return passoDaDemo();
    ir(atual + 1);
  }
  function anterior() {
    if (vistos() > 0) return marcar(vistos() - 1);
    ir(atual - 1, { fragmentos: 'todos' });
  }

  // ---------- teclado (o passador manda PageDown/PageUp) ----------
  let numero = '';
  addEventListener('keydown', e => { if (!(e.metaKey || e.ctrlKey || e.altKey)) teclar(e.key, e); });
  // a demo devolve as teclas do passador quando está com o foco
  addEventListener('message', e => {
    if (e.data?.t !== 'tecla' || !(local || e.origin === location.origin)) return;
    if ([...document.querySelectorAll('iframe')].some(f => f.contentWindow === e.source)) teclar(e.data.k);
  });
  function teclar(k, e = { preventDefault() {} }) {
    if (/^\d$/.test(k) && numero !== '') { numero += k; return; }
    if (k === 'g' || k === 'G') { numero = ' '; return; }
    if (k === 'Enter' && numero.trim()) { ir(parseInt(numero, 10) - 1); numero = ''; return; }
    numero = '';
    // passador: F5 / Shift+F5 (botão de iniciar) não recarrega a página; '.' ou 'b' apaga a tela
    if (k === 'F5') { e.preventDefault(); return; }
    if (k === '.' || k === 'b' || k === 'B') { document.body.classList.toggle('apagado'); return; }
    if (document.body.classList.contains('apagado')) { document.body.classList.remove('apagado'); return; }
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); proximo(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); anterior(); }
    else if (k === 'Home') ir(0);
    else if (k === 'End') ir(slides.length - 1);
    else if (k === 'f' || k === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    else if (k === 'p' || k === 'P') open(`${location.pathname}?apresentador#${atual + 1}`, 'apresentador', 'width=1280,height=800');
    else if (k === 'r' || k === 'R') { passoDemo = 0; slides[atual].querySelectorAll('iframe[src]').forEach(f => { f.src = f.dataset.src; }); }
  }
  // clicar fora da demo devolve o teclado para os slides
  document.addEventListener('pointerdown', e => { if (!e.target.closest('iframe')) document.activeElement?.blur?.(); });

  // ---------- sincronia com a janela do apresentador ----------
  canal.onmessage = ({ data }) => {
    if (data.t === 'slide' && data.n !== atual) ir(data.n, { avisar: false, fragmentos: data.k === 'todos' ? 'todos' : 'nenhum' });
    if (data.t === 'frag') { if (data.n !== atual) ir(data.n, { avisar: false }); marcar(data.k, false); }
    if (data.t === 'demo-avancar' && !apresentador && data.n === atual) proximo();
    if (data.t === 'ola' && !params.has('apresentador')) { enviar({ t: 'slide', n: atual }); enviar({ t: 'frag', n: atual, k: vistos() }); }
  };

  // ---------- modo apresentador: atual, próximo e cronômetro ----------
  if (params.has('apresentador')) {
    document.body.classList.add('apresentador');
    const base = location.pathname + '?mini';
    document.body.insertAdjacentHTML('beforeend', `
      <div class="ap">
        <div class="ap-topo"><span id="ap-pos"></span><span class="ap-relogio" id="ap-tempo">00:00</span><span>← → navega · clique no tempo para zerar</span></div>
        <div class="ap-col"><small>Agora</small><iframe id="ap-agora" title="Slide atual"></iframe></div>
        <div class="ap-col"><small>Próximo</small><iframe id="ap-prox" title="Próximo slide"></iframe></div>
      </div>`);
    const fAgora = document.querySelector('#ap-agora'), fProx = document.querySelector('#ap-prox');
    fAgora.src = base; fProx.src = base;
    const mostrar = () => {
      document.querySelector('#ap-pos').textContent = `[ ${pad(atual + 1)} / ${pad(slides.length)} ] ${slides[atual].querySelector('h1, h2')?.textContent ?? ''}`;
      const mini = (f, n) => f.contentWindow?.postMessage({ t: 'mini', n }, alvo);
      mini(fAgora, atual); mini(fProx, Math.min(atual + 1, slides.length - 1));
    };
    [fAgora, fProx].forEach(f => f.addEventListener('load', mostrar));
    const irOriginal = ir;
    ir = (n, o) => { irOriginal(n, o); mostrar(); };
    let inicio = Date.now();
    const tempo = document.querySelector('#ap-tempo');
    tempo.onclick = () => { inicio = Date.now(); };
    setInterval(() => { const s = Math.floor((Date.now() - inicio) / 1000); tempo.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; }, 500);
  }

  // ---------- miniatura dentro do apresentador ----------
  if (params.has('mini')) {
    document.body.classList.add('mini');
    canal.close();
    addEventListener('message', e => { if ((local || e.origin === location.origin) && e.data?.t === 'mini') ir(e.data.n, { avisar: false, fragmentos: 'todos' }); });
  }

  // ---------- início ----------
  const doHash = parseInt(location.hash.slice(1), 10);
  slides[0].classList.add('ativo');
  ir(Number.isFinite(doHash) ? doHash - 1 : 0, { avisar: false });
  if (params.has('apresentador')) enviar({ t: 'ola' });

  // ---------- campo de pontos (o fundo ASCII do design system, em 2D) ----------
  const cv = document.querySelector('#campo');
  if (params.has('apresentador') || params.has('mini')) return;
  const ctx = cv.getContext('2d');
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CEL = 18; // px de tela
  const stops = [[0, 145, 255], [0, 170, 255], [128, 0, 255], [255, 0, 153], [255, 0, 0]];
  const cor = t => { // t 0..1 ao longo do espectro
    const x = Math.max(0, Math.min(.9999, t)) * (stops.length - 1), i = Math.floor(x), f = x - i;
    return stops[i].map((c, j) => Math.round(c + (stops[i + 1][j] - c) * f));
  };
  let L, A, dpr;
  const medir = () => { dpr = devicePixelRatio || 1; L = innerWidth; A = innerHeight; cv.width = L * dpr; cv.height = A * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
  addEventListener('resize', medir); medir();

  const manchas = [
    { x: .22, y: .30, r: .32, vx: .013, vy: .009, t: .15 },
    { x: .78, y: .25, r: .28, vx: -.011, vy: .012, t: .55 },
    { x: .60, y: .80, r: .34, vx: .009, vy: -.010, t: .85 },
    { x: .10, y: .85, r: .24, vx: .012, vy: -.008, t: .35 },
  ];
  function desenhar(tms) {
    const tema = document.body.dataset.tema;
    ctx.clearRect(0, 0, L, A);
    if (tema === 'demo') return;
    const escuro = tema === 'escuro', seg = tms / 1000;
    const m = manchas.map(b => ({
      x: (b.x + Math.sin(seg * b.vx * 6.28) * .12) * L,
      y: (b.y + Math.cos(seg * b.vy * 6.28) * .12) * A,
      r: b.r * Math.max(L, A), t: b.t,
    }));
    const lado = CEL * .62;
    for (let y = CEL / 2; y < A; y += CEL) {
      for (let x = CEL / 2; x < L; x += CEL) {
        let forca = 0, tom = 0;
        for (const b of m) {
          const d = Math.hypot(x - b.x, y - b.y) / b.r;
          if (d < 1) { const w = (1 - d) * (1 - d); forca += w; tom += w * b.t; }
        }
        if (forca < .04) continue;
        const k = Math.min(1, forca);
        const [r, g, bb] = cor(tom / forca + Math.sin(seg * .15) * .08);
        ctx.fillStyle = `rgba(${r},${g},${bb},${(escuro ? .38 : .2) * k})`;
        const s = lado * (.35 + .65 * k);
        ctx.beginPath(); ctx.roundRect(x - s / 2, y - s / 2, s, s, s * .3); ctx.fill();
      }
    }
  }
  let ultimo = 0;
  function laco(t) {
    if (t - ultimo > 1000 / 24) { desenhar(t); ultimo = t; }
    if (!parado) requestAnimationFrame(laco);
  }
  requestAnimationFrame(laco);
  if (parado) new MutationObserver(() => desenhar(0)).observe(document.body, { attributes: true, attributeFilter: ['data-tema'] });
})();
