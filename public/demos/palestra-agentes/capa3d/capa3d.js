// Capa: um agente (uma luz) passando pelas três etapas de interface, em painéis de vidro.
// Antes · Pedir licença: a luz chega no botão e ele acende (o clique).
// Durante · Mostrar enquanto faz: a barra de progresso enche, com a luz na ponta.
// Depois · Agir e avisar: o log aparece e o "Desfazer" fica à mão.
// O vidro é físico (transmissão, refração, verniz) e refrata um campo de pontos nas cores do deck.
// A luz do agente é uma luz de verdade: ilumina o vidro por onde passa.
(() => {
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { MathUtils: M } = THREE;
  const suave = (a, b, x) => { const k = M.clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  // ---------- palco ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  const olhar = new THREE.Vector3(0.1, -0.05, -0.4);

  // reflexos: estúdio escuro com uma luz grande em cima e as cores do deck nas laterais
  (() => {
    const estudio = new THREE.Scene();
    estudio.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x07080d, side: THREE.BackSide })));
    const painel = (cor, x, y, z, w, h, rx, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0); estudio.add(m);
    };
    painel(0xffffff, 0, 6.5, 2, 10, 4, Math.PI / 2, 0);
    painel(0xbfe9ff, -3, 2, 9, 5, 2.5, 0, 0);
    painel(0x00aaff, -11, 1, 0, 8, 5, 0, Math.PI / 2);
    painel(0xff2fa8, 11, 0, -2, 8, 5, 0, -Math.PI / 2);
    painel(0x8000ff, 0, -2, -11, 10, 3, 0, 0);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(estudio, 0.02).texture;
    scene.environmentIntensity = 0.45;
  })();
  const chave = new THREE.DirectionalLight(0xffffff, 1.2); chave.position.set(2, 5, 6); scene.add(chave);

  // ---------- campo de pontos (atrás do vidro, para ele ter o que refratar) ----------
  const COLS = 34, LINS = 50, LARG = 5.6, ALT = 8.4, ZP = -4.2;
  const espectro = ['#0091ff', '#00aaff', '#8000ff', '#ff0099', '#ff2a2a'].map((c) => new THREE.Color(c));
  const corEspectro = (u, out) => { const f = M.clamp(u, 0, 1) * (espectro.length - 1); const i = Math.min(Math.floor(f), espectro.length - 2); return out.copy(espectro[i]).lerp(espectro[i + 1], f - i); };
  const pontos = new THREE.InstancedMesh(new THREE.CircleGeometry(0.03, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), COLS * LINS);
  scene.add(pontos);
  const _m = new THREE.Matrix4(), _c = new THREE.Color(), _b = new THREE.Color();

  // ---------- painéis de vidro ----------
  const CW = 2.7, CH = 1.42;   // TAM reduz o cartão inteiro na cena
  const TAM = 0.74;
  function formaRedonda(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  const geoVidro = new THREE.ExtrudeGeometry(formaRedonda(CW, CH, 0.18), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 8, curveSegments: 24 });
  geoVidro.translate(0, 0, -0.03);
  const matVidro = new THREE.MeshPhysicalMaterial({
    color: 0x8f9bb3, metalness: 0, roughness: 0.24, transmission: 1, thickness: 0.6, ior: 1.46,
    clearcoat: 1, clearcoatRoughness: 0.06, specularIntensity: 0.7,
    attenuationColor: new THREE.Color(0x4a5878), attenuationDistance: 0.9,
  });

  // interface desenhada num canvas, colada na frente do vidro
  const PX = 1200, PY = Math.round(PX * (CH - 0.12) / (CW - 0.12)), PAD = 72;
  const CARDS = [
    { id: 'antes', titulo: 'Pedir licença', base: [-0.2, 1.32, 0.2], rot: [0.06, 0.3, -0.02] },
    { id: 'durante', titulo: 'Mostrar enquanto faz', base: [0.06, 0.0, -0.35], rot: [0.02, 0.22, 0] },
    { id: 'depois', titulo: 'Agir e avisar', base: [0.3, -1.32, -0.9], rot: [-0.04, 0.14, 0.02] },
  ];

  function pilula(x, px, py, w, h, texto, cheio, brilho) {
    x.save();
    x.beginPath(); x.roundRect(px, py, w, h, h / 2);
    if (cheio) {
      x.shadowColor = '#5ee6ff'; x.shadowBlur = 60 * brilho;
      x.fillStyle = `rgba(255,255,255,${0.82 + 0.18 * brilho})`; x.fill();
      x.shadowBlur = 0; x.fillStyle = '#0a0b10';
    } else {
      x.lineWidth = 3; x.strokeStyle = `rgba(255,255,255,${0.45 + 0.5 * brilho})`;
      if (brilho > 0) { x.shadowColor = '#5ee6ff'; x.shadowBlur = 50 * brilho; }
      x.stroke(); x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,.95)';
    }
    x.font = '500 44px Sarabun'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(texto, px + w / 2, py + h / 2 + 2);
    x.restore();
  }
  const checar = (x, cx, cy, cor) => { x.save(); x.strokeStyle = cor; x.lineWidth = 6; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(cx - 12, cy); x.lineTo(cx - 3, cy + 10); x.lineTo(cx + 14, cy - 10); x.stroke(); x.restore(); };

  function desenhar(c) {
    const x = c.ctx, s = c.s;
    x.clearRect(0, 0, PX, PY);
    x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    x.fillStyle = '#ffffff'; x.font = '500 84px Sarabun'; x.fillText(c.titulo, PAD, 150);
    x.fillStyle = 'rgba(255,255,255,.78)'; x.font = '400 42px Sarabun';
    if (c.id === 'antes') {
      x.fillText('Enviar e-mail para 14 clientes?', PAD, 245);
      pilula(x, PAD, 400, 270, 104, 'Recusar', false, 0);
      pilula(x, PAD + 300, 400, 320, 104, s.confirmado > 0.5 ? 'Confirmado' : 'Confirmar', true, s.botao);
      c.alvo = [PAD + 300 + 160, 400 + 52];
    } else if (c.id === 'durante') {
      x.fillText(s.progresso < 1 ? 'Consultando a transportadora…' : 'Consulta concluída', PAD, 245);
      const bx = PAD, by = 318, bw = PX - 2 * PAD, bh = 22;
      x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.roundRect(bx, by, bw, bh, bh / 2); x.fill();
      if (s.progresso > 0.01) {
        const g = x.createLinearGradient(bx, 0, bx + bw, 0);
        g.addColorStop(0, '#00aaff'); g.addColorStop(0.5, '#8a4dff'); g.addColorStop(1, '#ff3cac');
        x.save(); x.shadowColor = '#7fd8ff'; x.shadowBlur = 30; x.fillStyle = g;
        x.beginPath(); x.roundRect(bx, by, Math.max(bh, bw * s.progresso), bh, bh / 2); x.fill(); x.restore();
      }
      const passos = ['Pedidos lidos', 'Previsões consultadas', 'Tabela atualizada'];
      passos.forEach((p, i) => {
        const feito = s.progresso >= (i + 1) / 3 - 0.001, agora = !feito && s.progresso >= i / 3;
        const y = 410 + i * 56;
        x.fillStyle = feito ? 'rgba(255,255,255,.9)' : agora ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.35)';
        x.font = '400 36px Sarabun'; x.fillText(p, PAD + 56, y + 12);
        if (feito) checar(x, PAD + 18, y, '#5ee6ff');
        else { x.beginPath(); x.arc(PAD + 18, y, agora ? 9 : 7, 0, 7); x.fillStyle = agora ? '#5ee6ff' : 'rgba(255,255,255,.35)'; x.fill(); }
      });
      c.alvo = [bx + bw * M.clamp(s.progresso, 0.02, 1), by + bh / 2];
    } else {
      x.fillStyle = 'rgba(255,255,255,.9)';
      x.fillText('O agente fez 2 coisas sozinho', PAD, 245);
      const linhas = ['Marcou 14 pedidos como atrasados', 'Abriu um chamado interno'];
      linhas.forEach((l, i) => {
        const a = M.clamp(s.log * 2 - i, 0, 1);
        if (a <= 0) return;
        x.globalAlpha = a; x.font = '400 38px Sarabun'; x.fillStyle = 'rgba(255,255,255,.82)';
        x.fillText(l, PAD + 56, 332 + i * 60); checar(x, PAD + 18, 320 + i * 60, '#ff7ac8');
        x.globalAlpha = 1;
      });
      pilula(x, PAD, 450, 290, 96, 'Desfazer', false, s.desfazer);
      c.alvo = [PAD + 145, 450 + 48];
    }
    c.tex.needsUpdate = true;
  }

  const grupos = CARDS.map((c, i) => {
    const g = new THREE.Group();
    const vidro = new THREE.Mesh(geoVidro, matVidro); g.add(vidro);
    const canvas = document.createElement('canvas'); canvas.width = PX; canvas.height = PY;
    c.ctx = canvas.getContext('2d');
    c.tex = new THREE.CanvasTexture(canvas); c.tex.colorSpace = THREE.SRGBColorSpace; c.tex.anisotropy = 8;
    const ui = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.12, CH - 0.12),
      new THREE.MeshBasicMaterial({ map: c.tex, transparent: true, depthWrite: false, toneMapped: false }));
    ui.position.z = 0.07; ui.renderOrder = 2; g.add(ui);
    // fio de luz na borda de cima, como reflexo do estúdio
    g.position.set(...c.base); g.rotation.set(...c.rot);
    scene.add(g);
    c.grupo = g; c.i = i;
    c.s = { botao: 0, confirmado: 0, progresso: 0, log: 0, desfazer: 0 };
    c.chave = '';
    return g;
  });
  // ponto do canvas → posição no mundo, um pouco à frente do vidro
  const _v = new THREE.Vector3();
  function pontoNoCard(c, px, py, frente = 0.32) {
    _v.set((px / PX - 0.5) * (CW - 0.12), (0.5 - py / PY) * (CH - 0.12), frente);
    return c.grupo.localToWorld(_v.clone());
  }

  // ---------- o agente: uma luz ----------
  const BRILHO = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.7)'); g.addColorStop(0.45, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const agente = new THREE.Group(); scene.add(agente);
  const nucleo = new THREE.Mesh(new THREE.SphereGeometry(0.06, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
  agente.add(nucleo);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: BRILHO, color: 0x7fe0ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  halo.scale.setScalar(0.9); agente.add(halo);
  const luz = new THREE.PointLight(0x9fe8ff, 7, 4, 2); agente.add(luz);
  // rastro
  const RASTRO = 46;
  const rastro = Array.from({ length: RASTRO }, (_, i) => {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: BRILHO, color: new THREE.Color().lerpColors(new THREE.Color(0x5ee6ff), new THREE.Color(0xff3cac), i / RASTRO), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
    scene.add(sp); return sp;
  });
  const historico = [];
  // onda do clique
  const onda = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.13, 48), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  scene.add(onda);

  // ---------- linha do tempo (10 s, em loop) ----------
  const CICLO = 10.5;
  let inicio = performance.now() / 1000;
  function entrar() { inicio = performance.now() / 1000; historico.length = 0; }
  addEventListener('message', (e) => { if ((location.protocol === 'file:' || e.origin === location.origin) && e.data?.t === 'agentes-entrar') entrar(); });

  const _a = new THREE.Vector3(), _b2 = new THREE.Vector3(), _meio = new THREE.Vector3();
  function viagem(de, para, k, out) {
    // arco suave na frente dos painéis
    const e = k * k * (3 - 2 * k);
    _meio.addVectors(de, para).multiplyScalar(0.5); _meio.z += 0.9; _meio.y += 0.25;
    const a = 1 - e;
    return out.set(a * a * de.x + 2 * a * e * _meio.x + e * e * para.x, a * a * de.y + 2 * a * e * _meio.y + e * e * para.y, a * a * de.z + 2 * a * e * _meio.z + e * e * para.z);
  }

  function estados(tc) {
    const [A, B, C] = CARDS;
    const some = 1 - suave(CICLO - 0.9, CICLO - 0.2, tc);
    A.s.botao = (suave(1.3, 2.0, tc) - 0.55 * suave(2.5, 3.2, tc)) * some;
    A.s.confirmado = tc > 2.4 ? some : 0;
    B.s.progresso = suave(3.9, 6.3, tc) * (tc < CICLO - 0.6 ? 1 : 0);
    C.s.log = suave(7.4, 8.4, tc) * some;
    C.s.desfazer = (suave(8.2, 8.8, tc) * (0.65 + 0.35 * Math.sin(tc * 5))) * some;
    for (const c of CARDS) {
      const chave = Object.values(c.s).map((v) => Math.round(v * 40)).join(',');
      if (chave !== c.chave) { c.chave = chave; desenhar(c); }
    }
  }

  function posicaoAgente(tc, out) {
    const [A, B, C] = CARDS;
    const pA = pontoNoCard(A, ...A.alvo), pB = pontoNoCard(B, ...B.alvo), pC = pontoNoCard(C, ...C.alvo);
    const fora = _a.set(-2.6, 4.6, 1.6);
    if (tc < 1.2) return viagem(fora, pA, tc / 1.2, out);
    if (tc < 3.0) return out.copy(pA).add(_b2.set(0, Math.sin(tc * 4) * 0.02, 0));
    if (tc < 3.9) return viagem(pA, pontoNoCard(B, PAD + 4, 329), (tc - 3.0) / 0.9, out);
    if (tc < 6.4) return out.copy(pB);
    if (tc < 7.3) return viagem(pB, pC, (tc - 6.4) / 0.9, out);
    if (tc < CICLO - 0.9) return out.copy(pC).add(_b2.set(0, Math.sin(tc * 4) * 0.02, 0));
    return viagem(pC, _a.set(2.8, -4.6, 1.6), (tc - (CICLO - 0.9)) / 0.9, out);
  }

  // ---------- quadro ----------
  const _pos = new THREE.Vector3();
  function quadro() {
    requestAnimationFrame(quadro);
    const agora = performance.now() / 1000;
    const t = parado ? 0 : agora - inicio;
    const tc = parado ? 6.0 : (t < 1.4 ? 0 : (t - 1.4) % CICLO);
    const tt = parado ? 0 : agora;

    // câmera respira devagar
    camera.position.set(Math.sin(tt * 0.13) * 0.3, 0.1 + Math.cos(tt * 0.11) * 0.15, 11.8);
    camera.lookAt(olhar);

    // painéis: entram vindo do fundo e flutuam
    CARDS.forEach((c, i) => {
      const k = parado ? 1 : suave(0.1 + i * 0.18, 1.2 + i * 0.18, t);
      const g = c.grupo;
      g.position.set(c.base[0], c.base[1] + Math.sin(tt * 0.7 + i * 1.7) * 0.045, c.base[2] - (1 - k) * 3.5);
      g.rotation.set(c.rot[0] + Math.sin(tt * 0.5 + i) * 0.015, c.rot[1] + Math.sin(tt * 0.35 + i * 2) * 0.03 + (1 - k) * 0.4, c.rot[2]);
      g.scale.setScalar(TAM * (0.85 + 0.15 * k));
      g.visible = k > 0.001;
      g.updateMatrixWorld();
    });

    // campo de pontos: onda lenta, some nas bordas
    const entrada = parado ? 1 : suave(0, 1.6, t);
    let n = 0;
    for (let j = 0; j < LINS; j++) for (let i = 0; i < COLS; i++) {
      const u = i / (COLS - 1), v = j / (LINS - 1);
      const x = (u - 0.5) * LARG, y = (v - 0.5) * ALT;
      const onda = 0.5 + 0.5 * Math.sin(x * 1.1 - tt * 1.1 + y * 0.6);
      const r = Math.hypot((u - 0.5) * 1.7, (v - 0.5) * 1.25);
      const b = (1 - suave(0.3, 0.72, r)) * (0.18 + 0.82 * onda * onda) * entrada;
      _m.makeTranslation(x, y, ZP + onda * 0.25);
      pontos.setMatrixAt(n, _m);
      corEspectro(u * 0.45 + (1 - v) * 0.55, _c).multiplyScalar(b * 1.25);
      pontos.setColorAt(n, _c);
      n++;
    }
    pontos.instanceMatrix.needsUpdate = true; pontos.instanceColor.needsUpdate = true;

    // interface e agente
    estados(tc);
    posicaoAgente(tc, _pos);
    agente.position.copy(_pos);
    const pulso = 0.85 + Math.sin(tt * 6) * 0.15;
    halo.scale.setScalar(0.85 * pulso); luz.intensity = 6 + pulso * 2;
    agente.visible = parado || t > 1.4;

    historico.unshift(_pos.clone()); if (historico.length > RASTRO) historico.pop();
    rastro.forEach((sp, i) => {
      const p = historico[Math.min(i, historico.length - 1)];
      sp.visible = agente.visible && !!p && !parado;
      if (!p) return;
      sp.position.copy(p);
      const f = 1 - i / RASTRO;
      sp.scale.setScalar(0.32 * f + 0.04); sp.material.opacity = 0.55 * f * f;
    });

    // onda do clique em "Confirmar"
    const ko = parado ? 1 : M.clamp((tc - 2.35) / 0.7, 0, 1);
    if (!parado && ko > 0 && ko < 1) {
      const A = CARDS[0];
      onda.position.copy(pontoNoCard(A, ...A.alvo, 0.09));
      onda.quaternion.copy(A.grupo.quaternion);
      onda.scale.setScalar(TAM * (1 + ko * 4)); onda.material.opacity = (1 - ko) * 0.9;
    } else onda.material.opacity = 0;

    renderer.render(scene, camera);
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  // espera a fonte do deck antes de desenhar os painéis
  Promise.all(['400 42px Sarabun', '500 80px Sarabun'].map((f) => document.fonts.load(f))).catch(() => {}).finally(() => {
    CARDS.forEach((c) => { c.alvo = [0, 0]; desenhar(c); });
    entrar();
    quadro();
  });
})();
