(() => {
'use strict';
const { ETAPAS, REGRAS_PADRAO, pedidosIniciais, planejar, aplicar, desfazer } = window.Agente;

// O agente roda num lugar só (aqui). Painel e relógio são superfícies do mesmo
// fluxo de eventos: o BroadcastChannel faz o papel do push/websocket da vida real.
const canal = new BroadcastChannel('agente-etapas');

const $ = s => document.querySelector(s);
const AUTO = new URLSearchParams(location.search).has('auto');
const ler = (k, padrao) => JSON.parse(localStorage.getItem('etapas:' + k) ?? 'null') ?? padrao;
const gravar = () => {
  localStorage.setItem('etapas:pedidos', JSON.stringify(pedidos));
  localStorage.setItem('etapas:regras', JSON.stringify(regras));
  localStorage.setItem('etapas:log', JSON.stringify(log));
};
const R$ = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hora = d => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const trocar = fn => (document.startViewTransition ? document.startViewTransition(fn) : fn());
const esperar = (ms, sinal) => new Promise((ok, falhou) => {
  const t = setTimeout(ok, ms);
  sinal?.addEventListener('abort', () => { clearTimeout(t); falhou(new DOMException('interrompido', 'AbortError')); }, { once: true });
});

const TIPOS = {
  status: 'Mudar status de pedido', consulta: 'Consultar a transportadora', email: 'Enviar e-mail ao cliente',
  chamado: 'Abrir chamado interno', cupom: 'Dar cupom de desconto',
};
const SELOS = {
  automatico: 'Feito sozinho', mostrado: 'Feito com você vendo', aprovado: 'Aprovado por você',
  recusado: 'Recusado por você', interrompido: 'Interrompido por você', regra: 'Regra alterada', desfeito: 'Desfeito por você',
};

let pedidos = ler('pedidos', pedidosIniciais());
let regras = { ...REGRAS_PADRAO, ...ler('regras', {}) };
let log = ler('log', []);
let rodando = null;          // AbortController da execução atual
let passos = [];             // o que aparece em "Agora"
let tentarDeNovo = null;     // resolve a espera depois de um erro
let estadoRelogio = { t: 'ocioso' };

// ---------- Render ----------
function renderPedidos() {
  $('#pedidos tbody').innerHTML = pedidos.map(p => `
    <tr style="view-transition-name: p${p.id}">
      <td>#${p.id}</td><td>${p.cliente}</td>
      <td><span class="chip" data-status="${p.status}">${p.status}</span></td>
      <td>${p.previsao}</td>
      <td>${p.marcas.map(m => `<span class="marca">${m}</span>`).join(' ')}</td>
    </tr>`).join('');
}

function renderRegras() {
  $('#regras tbody').innerHTML = Object.entries(TIPOS).map(([tipo, nome]) => `
    <tr><td>${nome}</td><td>
      <select data-tipo="${tipo}" aria-label="Etapa para ${nome}">
        ${Object.entries(ETAPAS).map(([k, v]) => `<option value="${k}" ${regras[tipo] === k ? 'selected' : ''}>${v}</option>`).join('')}
      </select></td></tr>`).join('');
}

function renderAgora() {
  const el = $('#agora');
  if (!passos.length) { el.innerHTML = '<li class="vazio">O agente está parado.</li>'; return; }
  el.innerHTML = passos.map(p => `
    <li class="passo" data-estado="${p.estado}">
      <p class="p-titulo">${p.titulo}</p>
      <p class="p-estado">${estadoTexto(p)}</p>
      ${p.params ? `<code class="p-params">${p.params}</code>` : ''}
      ${p.resultado ? `<p class="p-resultado">${p.resultado}</p>` : ''}
      ${p.estado === 'erro' ? '<p class="p-erro">A transportadora não respondeu. Nada foi alterado.</p><button class="btn ghost" data-tentar>Tentar de novo</button>' : ''}
      ${['preenchendo', 'executando', 'erro'].includes(p.estado) ? '<button class="btn contorno" data-interromper>Interromper</button>' : ''}
    </li>`).join('');
}
const estadoTexto = p => ROTULO[p.estado] + (p.inicio && ['executando', 'preenchendo'].includes(p.estado) ? ` · ${Math.floor((Date.now() - p.inicio) / 1000)} s` : '');
const ROTULO = {
  preenchendo: 'Preenchendo os dados', executando: 'Executando', concluida: 'Concluída', erro: 'Com erro',
  aguardando: 'Aguardando você', recusada: 'Recusada por você', interrompida: 'Interrompida',
};

function renderLog() {
  const acoes = log.filter(e => e.tipo === 'acao');
  const sozinho = acoes.filter(e => e.decisao === 'automatico').length;
  $('#resumo').innerHTML = acoes.length
    ? `${acoes.length} ação(ões) · <strong>${sozinho} feita(s) sozinho</strong> · ${acoes.filter(e => e.decisao === 'aprovado').length} aprovada(s) · ${acoes.filter(e => e.decisao === 'recusado').length} recusada(s)`
    : 'Nada registrado ainda.';
  $('#log').innerHTML = [...log].reverse().map(e => `
    <li class="entrada" data-decisao="${e.decisao}">
      <p class="e-topo"><time>${hora(e.quando)}</time> <span class="selo">${SELOS[e.decisao]}</span></p>
      <p class="e-titulo">${e.titulo}</p>
      ${e.motivo ? `<p class="e-linha">Porque: ${e.motivo}</p>` : ''}
      ${e.regra ? `<p class="e-linha">Regra: ${e.regra}</p>` : ''}
      ${e.nota ? `<p class="e-linha">${e.nota}</p>` : ''}
      ${e.tipo === 'acao' && e.decisao !== 'recusado'
        ? (e.desfeito ? '<p class="e-linha">Desfeita</p>'
          : e.acao.reversivel ? `<button class="btn ghost mini" data-desfazer="${e.id}" ${rodando ? 'disabled' : ''}>Desfazer</button>`
          : '<p class="e-linha">Sem volta</p>')
        : ''}
    </li>`).join('');
}

function registrar(entrada) {
  log.push({ id: crypto.randomUUID(), quando: Date.now(), ...entrada });
  gravar(); renderLog(); relogio(estadoRelogio);
}

// ---------- Relógio: a mesma informação, para uma olhada ----------
function relogio(m) {
  estadoRelogio = m;
  canal.postMessage({ ...m, ultimos: log.slice(-3).reverse().map(e => ({ titulo: e.acao?.curto ?? e.titulo, selo: SELOS[e.decisao] })) });
}

// ---------- As três etapas ----------
function executar(acao) {
  trocar(() => { pedidos = aplicar(pedidos, acao); renderPedidos(); gravar(); });
}

// Etapa 1: pedir licença
function pedirLicenca(acao, sinal) {
  const dlg = $('#licenca');
  $('#licenca-titulo').textContent = acao.titulo;
  $('#licenca-motivo').textContent = 'Porque: ' + acao.motivo;
  $('#licenca-campos').innerHTML = acao.tipo === 'email' ? `
      <label>Para <input value="${acao.alvo.length} clientes com nova previsão" readonly></label>
      <label>Assunto <input name="assunto" value="${acao.assunto}"></label>
      <label>Mensagem <textarea name="mensagem" rows="3">${acao.mensagem}</textarea></label>` : `
      <label>Para <input value="${acao.alvo.length} clientes sem previsão" readonly></label>
      <label>Custo total <input value="${R$(acao.custo)}" readonly></label>`;
  $('#licenca-volta').textContent = acao.reversivel ? 'Dá para desfazer depois.' : 'Não dá para desfazer depois de confirmar.';
  $('#licenca-sempre').checked = false;
  dlg.returnValue = '';
  dlg.showModal();
  relogio({ t: 'pedir', titulo: acao.curto, resumo: acao.tipo === 'email' ? `${acao.alvo.length} clientes` : R$(acao.custo), irreversivel: !acao.reversivel });
  return new Promise((ok, falhou) => {
    const aoAbortar = () => { dlg.close('nao'); falhou(new DOMException('interrompido', 'AbortError')); };
    sinal.addEventListener('abort', aoAbortar, { once: true });
    dlg.addEventListener('close', () => {
      sinal.removeEventListener('abort', aoAbortar);
      relogio({ t: 'ocupado' });
      const assunto = dlg.querySelector('[name=assunto]')?.value;
      const mensagem = dlg.querySelector('[name=mensagem]')?.value;
      const editado = acao.tipo === 'email' && (assunto !== acao.assunto || mensagem !== acao.mensagem);
      ok({ aprovado: dlg.returnValue === 'sim', sempre: $('#licenca-sempre').checked, editado });
    }, { once: true });
  });
}

// Etapa 2: mostrar enquanto faz (os quatro estados de uma ação)
async function mostrar(acao, sinal) {
  const p = { titulo: acao.titulo, estado: 'preenchendo', params: '', inicio: Date.now() };
  passos.push(p);
  const relogio_ = () => relogio({ t: 'passo', titulo: acao.curto, estado: ROTULO[p.estado], inicio: p.inicio, erro: p.estado === 'erro' });
  // só o texto do tempo muda a cada tique: redesenhar tudo engoliria o clique em "Interromper"
  const tique = setInterval(() => { const el = $('#agora .passo:last-child .p-estado'); if (el) el.textContent = estadoTexto(p); }, 250);
  try {
    relogio_();
    p.params = ' '; renderAgora();
    const campo = $('#agora .passo:last-child .p-params');
    p.params = '';
    for (const ch of acao.parametros) { p.params += ch; campo.textContent = p.params; await esperar(12, sinal); }
    p.estado = 'executando'; renderAgora(); relogio_();
    await esperar(1800, sinal);
    if ($('#simular-falha').checked) {
      p.estado = 'erro'; renderAgora(); relogio_();
      await new Promise((ok, falhou) => {
        tentarDeNovo = ok;
        sinal.addEventListener('abort', () => falhou(new DOMException('interrompido', 'AbortError')), { once: true });
      });
      tentarDeNovo = null;
      p.estado = 'executando'; p.inicio = Date.now(); renderAgora(); relogio_();
      await esperar(1200, sinal);
    }
    p.estado = 'concluida';
    p.resultado = `${acao.alvo.length - 3} pedidos com nova data (14/12) · 3 sem data`;
    renderAgora();
  } catch (e) {
    p.estado = 'interrompida'; renderAgora(); throw e;
  } finally { clearInterval(tique); }
}

const regraTexto = tipo => `${TIPOS[tipo]} → ${ETAPAS[regras[tipo]]}`;

async function rodar() {
  if (rodando) return;
  const ctrl = new AbortController();
  rodando = ctrl;
  $('#pedir').disabled = true;
  passos = []; renderAgora(); renderLog();
  const sozinho = [];
  try {
    for (const acao of planejar(pedidos)) {
      const etapa = regras[acao.tipo];
      const base = { tipo: 'acao', titulo: acao.titulo, motivo: acao.motivo, regra: regraTexto(acao.tipo), acao };
      if (etapa === 'pedir') {
        const p = { titulo: acao.titulo, estado: 'aguardando' };
        passos.push(p); renderAgora();
        const r = await pedirLicenca(acao, ctrl.signal);
        p.estado = r.aprovado ? 'concluida' : 'recusada'; renderAgora();
        if (!r.aprovado) { registrar({ ...base, decisao: 'recusado' }); continue; }
        executar(acao);
        registrar({ ...base, decisao: 'aprovado', nota: r.editado ? 'Você editou a mensagem antes de enviar' : '' });
        if (r.sempre) {
          regras[acao.tipo] = 'auto'; renderRegras();
          registrar({ tipo: 'regra', decisao: 'regra', titulo: `“${TIPOS[acao.tipo]}” agora é feito sozinho`, regra: regraTexto(acao.tipo) });
        }
      } else if (etapa === 'mostrar') {
        await mostrar(acao, ctrl.signal);
        executar(acao);
        registrar({ ...base, decisao: 'mostrado' });
      } else {
        // Etapa 3: age sem mostrar. Só o aviso no fim e o registro no log.
        await esperar(350, ctrl.signal);
        executar(acao);
        registrar({ ...base, decisao: 'automatico' });
        sozinho.push(acao);
      }
    }
  } catch (e) {
    if (e.name !== 'AbortError') throw e;
    // Recomeçar também interrompe, mas aí não fica nada no log novo
    if (rodando === ctrl) registrar({ tipo: 'interrompido', decisao: 'interrompido', titulo: 'Você interrompeu o agente', nota: 'As ações seguintes não foram feitas' });
  } finally {
    const meu = rodando === ctrl;
    if (meu) rodando = null;
    $('#pedir').disabled = false;
    renderLog();
    if (meu) { if (sozinho.length) avisar(sozinho); else relogio({ t: 'ocioso' }); }
  }
}

function avisar(itens) {
  $('#aviso-texto').innerHTML = `<strong>O agente fez ${itens.length} coisa(s) sozinho</strong><br>${itens.map(a => a.titulo).join('<br>')}`;
  const aviso = $('#aviso');
  aviso.showPopover();
  clearTimeout(aviso._t);
  if (!AUTO) aviso._t = setTimeout(() => aviso.hidePopover(), 10000); // com passador, fica até o Ok
  relogio({ t: 'aviso', itens: itens.map(a => a.curto) });
}

// ---------- Eventos ----------
$('#pedir').onclick = rodar;
$('#recomecar').onclick = () => {
  const r = rodando; rodando = null; r?.abort();
  if ($('#licenca').open) $('#licenca').close('nao');
  if ($('#aviso').matches(':popover-open')) $('#aviso').hidePopover();
  ['pedidos', 'regras', 'log'].forEach(k => localStorage.removeItem('etapas:' + k));
  pedidos = pedidosIniciais(); regras = { ...REGRAS_PADRAO }; log = []; passos = [];
  renderPedidos(); renderRegras(); renderAgora(); renderLog(); relogio({ t: 'ocioso' });
};
$('#abrir-relogio').onclick = () => window.open('relogio.html', 'relogio', 'width=320,height=400');
// dentro dos slides o relógio já está ao lado: o botão sobra
if (window.top !== window) $('#abrir-relogio').remove();
$('#aviso-log').onclick = () => { $('#aviso').hidePopover(); $('#log').scrollIntoView({ behavior: 'smooth' }); };
$('#aviso-fechar').onclick = () => { $('#aviso').hidePopover(); relogio({ t: 'ocioso' }); };

$('#regras').addEventListener('change', e => {
  const tipo = e.target.dataset.tipo;
  regras[tipo] = e.target.value;
  registrar({ tipo: 'regra', decisao: 'regra', titulo: `Você mudou a regra de “${TIPOS[tipo]}”`, regra: regraTexto(tipo) });
});
$('#agora').addEventListener('click', e => {
  if (e.target.closest('[data-interromper]')) rodando?.abort();
  if (e.target.closest('[data-tentar]')) tentarDeNovo?.();
});
$('#log').addEventListener('click', e => {
  const id = e.target.closest('[data-desfazer]')?.dataset.desfazer;
  if (!id) return;
  const entrada = log.find(x => x.id === id);
  trocar(() => { pedidos = desfazer(pedidos, entrada.acao); renderPedidos(); });
  entrada.desfeito = true;
  registrar({ tipo: 'desfeito', decisao: 'desfeito', titulo: `Você desfez: ${entrada.titulo}` });
});

canal.onmessage = ({ data: m }) => {
  if (m.t === 'ola') relogio(estadoRelogio);
  if (m.t === 'decisao' && $('#licenca').open) $('#licenca').close(m.aprovado ? 'sim' : 'nao');
  if (m.t === 'interromper') rodando?.abort();
  if (m.t === 'tentar') tentarDeNovo?.();
  if (m.t === 'visto') { if ($('#aviso').matches(':popover-open')) $('#aviso').hidePopover(); estadoRelogio = { t: 'ocioso' }; }
};

renderPedidos(); renderRegras(); renderAgora(); renderLog();

// ---------- Modo passador (?auto): cada clique do passador faz o próximo passo ----------
// O deck manda { t: 'demo-passo', n }. Cada passo espera o momento certo da demo, então
// clicar antes da hora só enfileira. O dedo simulado toca no painel ou no relógio.
if (AUTO) {
  let geracao = 0;
  let fila = Promise.resolve();
  const ate = async (cond, g) => {
    while (!cond()) { if (g !== geracao) throw new Error('recomeçou'); await Toque.esperar(100); }
    if (g !== geracao) throw new Error('recomeçou');
  };
  const noRelogio = (alvo, extra = {}) => canal.postMessage({ t: 'auto-tocar', alvo, ...extra });
  const dialogo = re => $('#licenca').open && re.test($('#licenca-titulo').textContent);
  const PASSOS = {
    // 1. pedir ao agente: marca os atrasados sozinho, mostra a consulta e ela falha
    1: async () => { await Toque.tocar($('#pedir')); },
    // 2. tentar de novo, no relógio
    2: async g => { await ate(() => tentarDeNovo, g); noRelogio('#tentar'); },
    // 3. e-mail não tem volta: no relógio, segurar para confirmar
    3: async g => { await ate(() => dialogo(/e-mail/), g); noRelogio('#sim', { segurar: 1300 }); },
    // 4. cupom custa dinheiro: recusar no painel
    4: async g => { await ate(() => dialogo(/cupom/), g); await Toque.tocar($('#licenca [value=nao]')); },
    // 5. aviso do que foi feito sozinho: Ok no relógio fecha os dois
    5: async g => { await ate(() => !rodando && estadoRelogio.t === 'aviso', g); noRelogio('#ok'); },
    // 6. log: desfazer "Marcar 14 pedidos como atrasados"
    6: async g => {
      await ate(() => !rodando && document.querySelector('#log [data-desfazer]'), g);
      const b = [...document.querySelectorAll('#log [data-desfazer]')].find(x => /Marcar/.test(x.closest('.entrada').textContent));
      await Toque.tocar(b);
    },
  };
  const recomecar = () => {
    geracao++;
    Toque.sumir();
    $('#recomecar').click();
    $('#simular-falha').checked = true;
  };
  addEventListener('message', e => {
    if (e.source !== parent) return;
    if (e.data?.t === 'demo-reset') { recomecar(); fila = Promise.resolve(); }
    if (e.data?.t === 'demo-passo') {
      const g = geracao, passo = PASSOS[e.data.n];
      fila = fila.then(() => passo?.(g)).catch(() => {});
    }
  });
  recomecar();
}

})();
