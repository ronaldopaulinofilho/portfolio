// Agentes de pelúcia com tela no rosto, em three.js (no estilo dos mascotes do slide "Por que os agentes viraram bichinhos?").
// Tudo é gerado aqui, sem modelo externo:
// - corpo arredondado coberto de pelo (shell texturing: camadas de "fios" que saem da superfície e balançam com o movimento);
// - tela escura com olhos e sorriso de LED, antena com luz que balança como mola;
// - braços que acenam e gesticulam, pulinhos com amassa-e-estica, giro de vez em quando.
// ?cena=capa      → três agentes (notebook, prancheta, lupa)
// ?cena=conversa  → dois agentes, um de frente para o outro, trocando balões
(() => {
  const q = new URLSearchParams(location.search);
  const CENA = q.get('cena') || 'capa';
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sempreArte = q.get('arte') === '1';   // só para testar: deixa a cara de malvado ligada o tempo todo
  const { MathUtils: M } = THREE;

  // ---------- palco ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 100);

  // reflexos: um "estúdio" simples virado em mapa de ambiente
  (() => {
    const estudio = new THREE.Scene();
    estudio.add(new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x1a1d26, side: THREE.BackSide })));
    const painel = (cor, x, y, z, w, h, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: cor, side: THREE.DoubleSide }));
      m.position.set(x, y, z); m.rotation.y = ry; estudio.add(m);
    };
    painel(0xffffff, 0, 5, 4, 8, 3, 0);
    painel(0x5ee6ff, -9, 2, 0, 6, 6, Math.PI / 2);
    painel(0xff4fd8, 9, 2, 0, 6, 6, -Math.PI / 2);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(estudio, 0.04).texture;
    scene.environmentIntensity = 0.55;
  })();

  scene.add(new THREE.HemisphereLight(0xe6eeff, 0x20142a, 0.9));
  const chave = new THREE.DirectionalLight(0xfff3e6, 2.4);
  chave.position.set(3, 7, 7);
  chave.castShadow = true;
  chave.shadow.mapSize.set(2048, 2048);
  Object.assign(chave.shadow.camera, { left: -5, right: 5, top: 5, bottom: -2, near: 1, far: 25 });
  chave.shadow.radius = 6;
  chave.shadow.bias = -0.0005;
  scene.add(chave);
  // contorno nas cores do deck (ciano de um lado, rosa do outro): separa a pelúcia do fundo preto
  const contornoA = new THREE.DirectionalLight(0x4fd8ff, 3.2); contornoA.position.set(-6, 4, -5); scene.add(contornoA);
  const contornoB = new THREE.DirectionalLight(0xff4fc8, 2.6); contornoB.position.set(6, 3, -5); scene.add(contornoB);

  const chao = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.45 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  scene.add(chao);

  // ---------- texturas geradas ----------
  function texturaBrilho() {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  const BRILHO = texturaBrilho();

  // ---------- geometrias ----------
  // caixa com cantos arredondados: cada vértice de uma caixa bem subdividida é puxado para a "casca" arredondada
  function caixaRedonda(w, h, d, r, seg = 24) {
    r = Math.min(r, w / 2, h / 2, d / 2);   // o raio não pode passar da metade da peça mais fina
    const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
    const p = g.attributes.position, n = g.attributes.normal;
    const v = new THREE.Vector3(), dentro = new THREE.Vector3(), dir = new THREE.Vector3();
    const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      dentro.set(M.clamp(v.x, -hw, hw), M.clamp(v.y, -hh, hh), M.clamp(v.z, -hd, hd));
      dir.subVectors(v, dentro).normalize();
      v.copy(dentro).addScaledVector(dir, r);
      p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, dir.x, dir.y, dir.z);
    }
    return g;
  }
  function formaRedonda(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function uvPlano(g, w, h) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return g;
  }

  // ---------- pelúcia: camadas de pelo ----------
  // Cada camada é a mesma malha empurrada um pouco para fora pela normal. Em cada camada, só sobram os pixels
  // que pertencem a um "fio" alto o bastante (altura aleatória por célula), e o fio afina na ponta.
  // As pontas pendem com a gravidade e balançam com o vento (o movimento do corpo).
  const VIEW_LUZ = new THREE.Vector3();
  const PELO_VS = `
    uniform float uCamada; uniform float uComprimento; uniform vec3 uVento;
    varying vec2 vUv; varying vec3 vN; varying vec3 vVista; varying vec3 vPos;
    void main() {
      vUv = uv; vPos = position;
      float k = uCamada * uCamada;
      vec3 p = position + normal * uComprimento * uCamada;
      p += uVento * k * uComprimento * 3.0;
      p.y -= k * uComprimento * 0.5;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vN = normalize(normalMatrix * normal);
      vVista = -mv.xyz;
      gl_Position = projectionMatrix * mv;
    }`;
  const PELO_FS = `
    uniform float uCamada; uniform vec2 uDensidade; uniform vec3 uRaiz; uniform vec3 uPonta;
    uniform vec3 uLuz; uniform vec4 uMascara;
    varying vec2 vUv; varying vec3 vN; varying vec3 vVista; varying vec3 vPos;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      // sem pelo em cima da tela
      if (uMascara.z > 0.0 && vPos.z > 0.3 && abs(vPos.x - uMascara.x) < uMascara.z && abs(vPos.y - uMascara.y) < uMascara.w) discard;
      vec2 c = vUv * uDensidade;
      vec2 id = floor(c);
      vec2 l = fract(c) - 0.5;
      l -= (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.45;
      float h = 0.3 + 0.7 * hash(id);
      if (uCamada > h) discard;
      float esp = 1.0 - uCamada / h;
      if (length(l) > 0.62 * esp + 0.04) discard;
      vec3 n = normalize(vN); vec3 v = normalize(vVista);
      float dif = max(dot(n, normalize(uLuz)), 0.0) * 0.7 + 0.38;
      float oclusao = mix(0.32, 1.0, pow(uCamada, 0.8));
      vec3 cor = mix(uRaiz, uPonta, uCamada) * dif * oclusao;
      float fres = pow(1.0 - max(dot(n, v), 0.0), 2.2);
      vec3 contorno = mix(vec3(1.0, 0.31, 0.78), vec3(0.31, 0.85, 1.0), step(n.x, 0.0));
      cor += (uPonta * 0.5 + contorno * 0.55) * fres * uCamada;
      gl_FragColor = vec4(cor, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;

  // cobre uma malha de pelo; "comum" leva os uniforms do agente (vento), iguais para todas as partes dele
  function pelucia(malha, { cor, comprimento = 0.07, camadas = 22, densidade = [150, 150], mascara = [0, 0, 0, 0], comum }) {
    const raiz = new THREE.Color(cor).multiplyScalar(0.55);
    const ponta = new THREE.Color(cor).lerp(new THREE.Color(0xffffff), 0.18);
    for (let i = 1; i <= camadas; i++) {
      const m = new THREE.ShaderMaterial({
        vertexShader: PELO_VS, fragmentShader: PELO_FS,
        uniforms: {
          uCamada: { value: i / camadas }, uComprimento: { value: comprimento },
          uDensidade: { value: new THREE.Vector2(...densidade) },
          uRaiz: { value: raiz }, uPonta: { value: ponta },
          uMascara: { value: new THREE.Vector4(...mascara) },
          uLuz: { value: VIEW_LUZ }, uVento: comum.uVento,
        },
      });
      const casca = new THREE.Mesh(malha.geometry, m);
      casca.renderOrder = i;
      malha.add(casca);
    }
  }

  const CORES = {
    teal:    { base: 0x2f8796, led: '#5ee6ff' },
    amarelo: { base: 0xf0bb3c, led: '#ffcf4d' },
    coral:   { base: 0xef6f58, led: '#ff9a5c' },
    lilas:   { base: 0xa18ae2, led: '#e0b0ff' },
  };

  // ---------- rosto de LED (canvas) ----------
  function criarRosto(led) {
    const c = document.createElement('canvas'); c.width = 768; c.height = 528;
    const x = c.getContext('2d');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const COL = 16, LIN = 11, passo = c.width / COL;
    const estado = { piscar: 0, olharX: 0, falar: 0, feliz: 0, arteiro: 0 };
    function ponto(i, j, a) {
      if (a <= 0) return;
      x.globalAlpha = a;
      const s = passo * 0.7, px = i * passo + (passo - s) / 2, py = j * passo + (passo - s) / 2;
      x.beginPath(); x.roundRect(px, py, s, s, s * 0.25); x.fill();
    }
    function desenhar() {
      x.clearRect(0, 0, c.width, c.height);
      const cor = led;
      x.fillStyle = cor; x.shadowBlur = 0;
      for (let i = 0; i < COL; i++) for (let j = 0; j < LIN; j++) ponto(i, j, 0.07);
      x.shadowColor = cor; x.shadowBlur = 40;
      const ox = estado.olharX;
      if (estado.arteiro) {
        // malvado: sobrancelhas em V, olhos semicerrados de lado, sorriso torto
        [[2, 1], [3, 1], [4, 2], [5, 2], [13, 1], [12, 1], [11, 2], [10, 2]].forEach(([i, j]) => ponto(i, j, 1));
        for (let i = -1; i <= 1; i++) { ponto(4 + i + ox, 4, 1); ponto(11 + i + ox, 4, 1); ponto(4 + i + ox, 5, 0.4); ponto(11 + i + ox, 5, 0.4); }
        [[4, 7], [5, 8], [6, 8], [7, 8], [8, 8], [9, 8], [10, 7], [11, 6], [7, 9]].forEach(([i, j]) => ponto(i, j, 1));
        x.globalAlpha = 1; t.needsUpdate = true; return;
      }
      const olho = (cx, cy) => {
        if (estado.feliz) { [[-1, 0], [0, -1], [1, 0]].forEach(([i, j]) => ponto(cx + i + ox, cy + j, 1)); return; } // ^ ^
        const fech = estado.piscar > 0.5;
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          if (fech && j !== 0) continue;
          ponto(cx + i + ox, cy + j, i && j ? 0.45 : 1);
        }
      };
      olho(4, 4); olho(11, 4);
      const boca = estado.falar
        ? [[5, 7], [6, 8], [7, 8], [8, 8], [9, 8], [10, 7], [6, 7], [9, 7], [7, 9], [8, 9]]
        : [[5, 7], [6, 8], [7, 8], [8, 8], [9, 8], [10, 7]];
      boca.forEach(([i, j]) => ponto(i + Math.sign(ox), j, 1));
      x.globalAlpha = 1;
      t.needsUpdate = true;
    }
    desenhar();
    return { textura: t, estado, desenhar };
  }

  // ---------- ferramentas ----------
  const metal = new THREE.MeshStandardMaterial({ color: 0xc9ccd3, metalness: 0.85, roughness: 0.3 });
  const escuro = new THREE.MeshStandardMaterial({ color: 0x24252b, metalness: 0.6, roughness: 0.35 });

  function texturaPapel(grade) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 320;
    const x = c.getContext('2d'); x.fillStyle = '#f6f2e8'; x.fillRect(0, 0, 256, 320);
    x.lineCap = 'round';
    if (grade) {
      x.strokeStyle = '#c9cbd2'; x.lineWidth = 4;
      for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(i * 51, 60); x.lineTo(i * 51, 300); x.stroke(); }
      for (let j = 0; j < 5; j++) { x.beginPath(); x.moveTo(16, 60 + j * 60); x.lineTo(240, 60 + j * 60); x.stroke(); }
      x.fillStyle = '#e86a55'; x.fillRect(16, 16, 224, 34);
    } else {
      x.strokeStyle = '#b9ae9a'; x.lineWidth = 10;
      [60, 110, 160, 210].forEach((y, i) => { x.beginPath(); x.moveTo(36, y); x.lineTo(i === 3 ? 150 : 220, y); x.stroke(); });
      x.strokeStyle = '#2f9e6a'; x.lineWidth = 14;
      x.beginPath(); x.moveTo(140, 262); x.lineTo(166, 288); x.lineTo(218, 228); x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  function ferramenta(tipo) {
    const g = new THREE.Group();
    if (tipo === 'notebook') {
      const base = new THREE.Mesh(caixaRedonda(0.82, 0.045, 0.54, 0.02, 4), metal); g.add(base);
      const tampa = new THREE.Group(); tampa.position.set(0, 0.02, 0.26); tampa.rotation.x = 0.35; g.add(tampa);
      const tp = new THREE.Mesh(caixaRedonda(0.82, 0.54, 0.035, 0.03, 4), metal); tp.position.y = 0.27; tampa.add(tp);
      const logo = new THREE.Mesh(new THREE.CircleGeometry(0.05, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      logo.position.set(0, 0.27, 0.02); tampa.add(logo);
      g.position.set(0, 0.32, 0.82); g.rotation.set(0.1, 0, 0);
    } else if (tipo === 'prancheta') {
      const placa = new THREE.Mesh(caixaRedonda(0.58, 0.74, 0.035, 0.03, 4), new THREE.MeshStandardMaterial({ color: 0xc08a52, roughness: 0.55 }));
      g.add(placa);
      const papel = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), new THREE.MeshStandardMaterial({ map: texturaPapel(false), roughness: 0.9 }));
      papel.position.set(0, -0.04, 0.022); g.add(papel);
      const clipe = new THREE.Mesh(caixaRedonda(0.24, 0.1, 0.06, 0.02, 4), metal); clipe.position.set(0, 0.35, 0.03); g.add(clipe);
      g.position.set(0.12, 0.55, 0.86); g.rotation.set(0.12, 0, -0.1);
    } else if (tipo === 'lupa') {
      const aro = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.045, 16, 48), escuro); g.add(aro);
      const lente = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshPhysicalMaterial({ color: 0xcfeaff, transparent: true, opacity: 0.28, roughness: 0.05, clearcoat: 1 }));
      g.add(lente);
      const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 20), escuro);
      cabo.position.set(-0.27, -0.27, 0); cabo.rotation.z = Math.PI / 4; g.add(cabo);
      g.position.set(0.62, 0.95, 0.78); g.rotation.set(0, -0.35, 0);
    } else if (tipo === 'agenda') {
      g.add(new THREE.Mesh(caixaRedonda(0.56, 0.62, 0.05, 0.02, 4), new THREE.MeshStandardMaterial({ color: 0xf4f4f6, roughness: 0.8 })));
      const folha = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.58), new THREE.MeshStandardMaterial({ map: texturaPapel(true) }));
      folha.position.z = 0.03; g.add(folha);
      g.position.set(0.12, 0.55, 0.86); g.rotation.set(0.1, 0, 0.1);
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  // ---------- o agente ----------
  function criarAgente({ cor = 'teal', tipo, fase = 0 }) {
    const c = CORES[cor];
    const comum = { uVento: { value: new THREE.Vector3() } };
    const base = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(c.base).multiplyScalar(0.5), roughness: 1, sheen: 1, sheenColor: new THREE.Color(c.base), sheenRoughness: 0.6,
    });

    const raiz = new THREE.Group();     // posição no palco
    const pula = new THREE.Group();     // entrada e pulos
    const corpo = new THREE.Group();    // amassa, estica, inclina, gira
    raiz.add(pula); pula.add(corpo);

    // tronco com pelo (a tela fica livre de pelo)
    const W = 1.12, H = 0.79, yTela = 1.14, zTela = 0.625, yTronco = 1.06;
    const tronco = new THREE.Mesh(caixaRedonda(1.72, 1.52, 1.25, 0.36), base);
    tronco.position.y = yTronco; corpo.add(tronco);
    pelucia(tronco, { cor: c.base, comum, mascara: [0, yTela - yTronco, W / 2 + 0.05, H / 2 + 0.05] });

    // tela: moldura + vidro escuro + LEDs
    const moldura = new THREE.Mesh(
      new THREE.ExtrudeGeometry(formaRedonda(W + 0.1, H + 0.1, 0.22), { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4, curveSegments: 16 }),
      new THREE.MeshStandardMaterial({ color: 0x0b0b0f, roughness: 0.5 }));
    moldura.position.set(0, yTela, zTela - 0.03); corpo.add(moldura);
    const vidro = new THREE.Mesh(new THREE.ShapeGeometry(formaRedonda(W, H, 0.18), 16),
      new THREE.MeshPhysicalMaterial({ color: 0x05060a, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 }));
    vidro.position.set(0, yTela, zTela + 0.068); corpo.add(vidro);
    const rosto = criarRosto(c.led);
    const leds = new THREE.Mesh(uvPlano(new THREE.ShapeGeometry(formaRedonda(W - 0.04, H - 0.04, 0.16), 16), W - 0.04, H - 0.04),
      new THREE.MeshBasicMaterial({ map: rosto.textura, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    leds.position.set(0, yTela, zTela + 0.072); corpo.add(leds);

    // braços com ombro (para acenar) e pés
    const geoBraco = new THREE.SphereGeometry(0.24, 32, 24);
    const ombro = (lado) => {
      const o = new THREE.Group(); o.position.set(lado * 0.84, 1.12, 0.12); corpo.add(o);
      const b = new THREE.Mesh(geoBraco, base); b.scale.set(0.95, 1.35, 1); b.position.y = -0.28; o.add(b);
      pelucia(b, { cor: c.base, comum, comprimento: 0.06, camadas: 16, densidade: [110, 60] });
      o.userData.lado = lado; return o;
    };
    const ombros = [ombro(-1), ombro(1)];
    const pes = [-1, 1].map((lado) => {
      const pe = new THREE.Mesh(caixaRedonda(0.46, 0.3, 0.56, 0.14, 12), base);
      pe.position.set(lado * 0.4, 0.15, 0.1); pula.add(pe);
      pelucia(pe, { cor: c.base, comum, comprimento: 0.045, camadas: 12, densidade: [80, 80] });
      return pe;
    });

    // antena: fio enrolado + bolinha de luz, presa num pivô para balançar
    const antena = new THREE.Group(); antena.position.set(0, 1.76, 0); corpo.add(antena);
    const fio = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.22, 0), new THREE.Vector3(-0.13, 0.34, 0.02),
      new THREE.Vector3(-0.06, 0.49, 0), new THREE.Vector3(0.1, 0.52, 0), new THREE.Vector3(0.18, 0.64, 0),
    ]);
    antena.add(new THREE.Mesh(new THREE.TubeGeometry(fio, 40, 0.024, 10), new THREE.MeshStandardMaterial({ color: 0x5a5d68, metalness: 0.7, roughness: 0.35 })));
    const ledCor = new THREE.Color(c.led);
    const bola = new THREE.Mesh(new THREE.SphereGeometry(0.1, 24, 16), new THREE.MeshBasicMaterial({ color: ledCor, toneMapped: false }));
    bola.position.set(0.19, 0.72, 0); antena.add(bola);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: BRILHO, color: ledCor, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    halo.scale.setScalar(0.9); bola.add(halo);
    const luz = new THREE.PointLight(ledCor, 1.4, 3, 1.5); bola.add(luz);

    // ferramenta: o braço direito segura, o esquerdo fica livre para acenar
    let segura = null;
    if (tipo) { corpo.add(ferramenta(tipo)); segura = ombros[1]; }

    [tronco, moldura, ...pes, ...ombros.map((o) => o.children[0])].forEach((m) => { m.castShadow = true; });

    return {
      raiz, pula, corpo, antena, ombros, pes, segura, halo, luz, rosto, comum, fase,
      proximaPiscada: 1 + Math.random() * 3, piscando: 0,
      entrada: { inicio: null, atraso: 0 },
      falando: 0, ultimoY: 0, velY: 0, molaA: 0, molaV: 0,
      periodoPulo: 3 + Math.random() * 1.2, periodoAceno: 6 + Math.random() * 3,
    };
  }

  // ---------- a cena ----------
  const agentes = [];
  const baloes = [];
  let alvoCamera, posCamera;

  if (CENA === 'conversa') {
    const a = criarAgente({ cor: 'lilas', fase: 0 });
    const b = criarAgente({ cor: 'teal', fase: 1.7 });
    a.raiz.position.set(-1.65, 0, 0); a.raiz.rotation.y = 0.55;
    b.raiz.position.set(1.65, 0, 0); b.raiz.rotation.y = -0.55;
    a.olhar = 1; b.olhar = -1;
    a.arteiro = true; b.arteiro = true; a.vezArte = 4; b.vezArte = 0; a.cicloArte = b.cicloArte = 8;
    a.entrada.atraso = 0.1; b.entrada.atraso = 0.4;
    agentes.push(a, b);
    const balao = (cor, x, y) => {
      const g = new THREE.Group();
      const fundo = new THREE.Mesh(new THREE.ShapeGeometry(formaRedonda(0.92, 0.42, 0.2), 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false }));
      g.add(fundo);
      const borda = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(formaRedonda(0.92, 0.42, 0.2).getSpacedPoints(80)),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45 }));
      g.add(borda);
      const pts = [];
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Mesh(caixaRedonda(0.1, 0.1, 0.04, 0.025, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor), toneMapped: false, transparent: true }));
        p.position.set(-0.22 + i * 0.22, 0, 0.01); g.add(p); pts.push(p);
      }
      g.position.set(x, y, 0.3); g.userData = { pts, fundo, borda, y };
      scene.add(g); baloes.push(g); return g;
    };
    balao(CORES.lilas.led, -0.5, 2.85);
    balao(CORES.teal.led, 0.5, 2.3);
    posCamera = new THREE.Vector3(0, 1.9, 12.6); alvoCamera = new THREE.Vector3(0, 1.4, 0);
  } else {
    const lista = [
      { cor: 'teal', tipo: 'notebook', x: -2.05, z: -0.1, ry: 0.32, esc: 0.95 },
      { cor: 'amarelo', tipo: 'prancheta', x: 0, z: 0.35, ry: 0, esc: 1.08 },
      { cor: 'coral', tipo: 'lupa', x: 2.05, z: -0.1, ry: -0.32, esc: 0.95 },
    ];
    lista.forEach((d, i) => {
      const ag = criarAgente({ cor: d.cor, tipo: d.tipo, fase: i * 1.3 });
      ag.raiz.position.set(d.x, 0, d.z); ag.raiz.rotation.y = d.ry; ag.raiz.scale.setScalar(d.esc);
      ag.entrada.atraso = 0.15 + i * 0.22;
      ag.olhar = 0; ag.gira = i === 1; ag.arteiro = true; ag.vezArte = i * 3; ag.cicloArte = 9;   // cada um apronta na sua vez
      agentes.push(ag);
    });
    posCamera = new THREE.Vector3(0, 2.0, 11.2); alvoCamera = new THREE.Vector3(0, 1.3, 0);
  }
  agentes.forEach((a) => scene.add(a.raiz));
  camera.position.copy(posCamera); camera.lookAt(alvoCamera);
  camera.updateMatrixWorld();
  VIEW_LUZ.copy(chave.position).normalize().transformDirection(camera.matrixWorldInverse);

  // ---------- animação ----------
  const relogio = new THREE.Clock();
  let t = performance.now() / 1000, inicioCena = t;
  const saiDeTras = (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
  const suave = (x) => x * x * (3 - 2 * x);

  function entrar() {
    inicioCena = t;
    agentes.forEach((a) => { a.entrada.inicio = t + a.entrada.atraso; });
  }
  addEventListener('message', (e) => { if ((location.protocol === 'file:' || e.origin === location.origin) && e.data?.t === 'agentes-entrar') entrar(); });

  // um pulo: agacha (0–0.15), sobe e desce (0.15–0.6), amassa ao cair (0.6–0.8)
  function pulo(p) {
    if (p < 0.15) { const k = Math.sin((p / 0.15) * Math.PI / 2); return { y: 0, sy: 1 - 0.12 * k }; }
    if (p < 0.6) { const k = (p - 0.15) / 0.45; return { y: Math.sin(k * Math.PI) * 0.55, sy: 1 + 0.1 * Math.sin(k * Math.PI) }; }
    if (p < 0.8) { const k = (p - 0.6) / 0.2; return { y: 0, sy: 1 - 0.14 * Math.sin(k * Math.PI) }; }
    return { y: 0, sy: 1 };
  }

  function quadro() {
    requestAnimationFrame(quadro);
    const dt = Math.min(relogio.getDelta(), 0.1);
    t = performance.now() / 1000;
    const desdeInicio = t - inicioCena;

    agentes.forEach((a, i) => {
      // entrada: cai do alto e quica
      let k = 1;
      if (!parado && a.entrada.inicio !== null) k = M.clamp((t - a.entrada.inicio) / 0.9, 0, 1);
      const e = parado ? 1 : saiDeTras(k);
      a.raiz.visible = parado || k > 0;
      let y = (1 - e) * 2.4;
      a.pula.scale.setScalar(M.lerp(0.4, 1, Math.min(1, e)));
      if (parado) { a.pula.position.y = 0; return; }

      const tt = t + a.fase;
      const vivo = desdeInicio > 1.4;
      // cara de malvado por 3 s, cada um na sua vez (sem dois ao mesmo tempo)
      const arte = !!a.arteiro && vivo && (sempreArte || ((desdeInicio - 1.4 + a.cicloArte - a.vezArte) % a.cicloArte) < 3);

      // pulinhos com amassa-e-estica (dois seguidos)
      let sy = 1 + Math.sin(tt * 2.4) * 0.02;   // respiração
      let giro = 0;
      if (vivo && !arte) {
        const ciclo = (tt % a.periodoPulo) / 0.75;
        if (ciclo < 2) {
          const pp = pulo(ciclo % 1);
          y += pp.y * (ciclo < 1 ? 1 : 0.6); sy *= pp.sy;
          // o do meio dá um giro no primeiro pulo, a cada dois ciclos
          if (a.gira && ciclo < 1 && Math.floor(tt / a.periodoPulo) % 2 === 0) {
            const g = M.clamp(((ciclo % 1) - 0.15) / 0.45, 0, 1); giro = suave(g) * Math.PI * 2;
          }
        }
      }
      // quem fala quica no lugar
      if (a.falando) { y += Math.abs(Math.sin(t * 8)) * 0.12; }
      if (arte) { sy *= 0.94; y += Math.abs(Math.sin(t * 13)) * 0.025; }   // encolhe e ri baixinho
      a.pula.position.y = y;
      a.velY = (y - a.ultimoY) / Math.max(dt, 0.001); a.ultimoY = y;
      a.corpo.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));

      // balança, inclina e olha em volta
      const olhaEmVolta = CENA === 'capa' ? Math.sin(tt * 0.55) * 0.35 : Math.sin(tt * 0.7) * 0.12;
      a.corpo.rotation.set(
        Math.sin(tt * 1.1) * 0.05 + (a.ouvindo && !arte ? Math.max(0, Math.sin(t * 5)) * 0.12 : 0) + (arte ? 0.14 : 0),
        olhaEmVolta + giro,
        Math.sin(tt * 1.4) * 0.08);

      // braços: balançam, o livre acena de tempos em tempos; quem fala gesticula
      const acenando = vivo && (tt % a.periodoAceno) < 1.8;
      a.ombros.forEach((o) => {
        const lado = o.userData.lado;
        if (o === a.segura) { o.rotation.set(-1.15 + Math.sin(tt * 2) * 0.06, 0, lado * 0.15); return; }
        let rz = lado * (0.12 + Math.sin(tt * 2 + lado) * 0.1), rx = Math.sin(tt * 1.6 + lado) * 0.25;
        const livre = a.segura ? lado === -1 : lado === (a.olhar > 0 ? 1 : -1);
        if (arte) {
          // esfrega as mãozinhas na frente do corpo
          rx = -1.1; rz = -lado * 0.55 + Math.sin(t * 16 + lado) * 0.18;
        } else if (livre && (acenando || a.falando)) {
          const amp = a.falando ? 0.5 : 0.4, vel = a.falando ? 9 : 13;
          rz = lado * (a.falando ? 1.4 : 2.5) + Math.sin(t * vel) * amp;
          rx = a.falando ? -0.5 : -0.2;
        }
        o.rotation.x = M.lerp(o.rotation.x, rx, Math.min(1, dt * 10));
        o.rotation.z = M.lerp(o.rotation.z, rz, Math.min(1, dt * 10));
      });

      // pezinhos marcam o passo quando estão no chão
      a.pes.forEach((p, j) => { p.position.y = 0.15 + (y < 0.01 ? Math.max(0, Math.sin(tt * 4 + j * Math.PI)) * 0.05 : 0); });

      // antena: mola que reage ao pulo e ao balanço
      const alvo = -a.velY * 0.06 - a.corpo.rotation.z * 1.2;
      a.molaV += (alvo - a.molaA) * 90 * dt; a.molaV *= Math.exp(-5 * dt); a.molaA += a.molaV * dt;
      a.antena.rotation.z = M.clamp(a.molaA, -0.7, 0.7) + Math.sin(tt * 3) * 0.06;
      a.antena.rotation.x = Math.sin(tt * 2.3) * 0.1;

      // pelo: o vento é o contrário do movimento (as pontas ficam para trás)
      a.comum.uVento.value.set(-a.corpo.rotation.z * 0.9 + Math.sin(tt * 3.1) * 0.08, M.clamp(-a.velY * 0.12, -0.8, 0.8), Math.sin(tt * 2.2) * 0.06);

      // luz da antena pulsa
      const p = 0.65 + Math.sin(tt * 3) * 0.35;
      a.halo.material.opacity = p; a.luz.intensity = 0.8 + p;

      // rosto: pisca, olha, fala, fica feliz no aceno e no giro
      let mudou = false;
      a.proximaPiscada -= dt;
      if (a.proximaPiscada <= 0) { a.piscando = 0.14; a.proximaPiscada = 2.2 + Math.random() * 3; }
      const pisca = a.piscando > 0 ? 1 : 0;
      if (a.piscando > 0) a.piscando -= dt;
      let ox = CENA === 'capa' ? (olhaEmVolta > 0.2 ? 1 : olhaEmVolta < -0.2 ? -1 : 0) : a.olhar;
      if (arte) ox = Math.sin(t * 2.6) > 0 ? 1 : -1;   // olha de um lado para o outro, desconfiado
      const fala = a.falando && Math.sin(t * 14) > 0 ? 1 : 0;
      const feliz = (acenando && !a.segura) || giro > 0.01 || (acenando && a.segura) ? 1 : 0;
      for (const [chave, valor] of [['piscar', arte ? 0 : pisca], ['olharX', ox], ['falar', arte ? 0 : fala], ['feliz', arte ? 0 : feliz], ['arteiro', arte ? 1 : 0]]) {
        if (a.rosto.estado[chave] !== valor) { a.rosto.estado[chave] = valor; mudou = true; }
      }
      if (mudou) a.rosto.desenhar();
    });

    // balões: um de cada vez, 2 s cada; quem fala quica e gesticula, quem ouve acena com a cabeça
    if (baloes.length) {
      const comecou = desdeInicio > 1.4;
      const ciclo = (((desdeInicio - 1.4) % 4) + 4) % 4;
      baloes.forEach((b, i) => {
        const local = ciclo - i * 2;
        const ativo = comecou && local >= 0 && local < 1.8;
        const alvo = parado ? 1 : ativo ? 1 : 0;
        const o = M.lerp(b.userData.o ?? 0, alvo, Math.min(1, dt * 8)); b.userData.o = o;
        b.scale.setScalar(0.6 + o * 0.4);
        b.userData.fundo.material.opacity = 0.12 * o; b.userData.borda.material.opacity = 0.45 * o;
        b.userData.pts.forEach((pt, j) => { pt.material.opacity = o; pt.position.y = parado ? 0 : Math.max(0, Math.sin(t * 7 - j * 0.7)) * 0.06; });
        b.position.y = b.userData.y + (parado ? 0 : Math.sin(t * 1.3 + i) * 0.05);
        agentes[i].falando = ativo ? 1 : 0;
        agentes[1 - i].ouvindo = ativo;
      });
    }

    renderer.render(scene, camera);
  }

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });
  entrar();
  quadro();
})();
