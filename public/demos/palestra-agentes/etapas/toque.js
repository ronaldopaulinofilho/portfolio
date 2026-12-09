// Para apresentar só com o passador de slides (sem mouse):
// 1) um "dedo" simulado que vai até o botão e toca, para a plateia ver o que foi tocado;
// 2) dentro dos slides, as teclas do passador voltam para o deck mesmo se a demo estiver com o foco.
(() => {
'use strict';
const esperar = ms => new Promise(ok => setTimeout(ok, ms));
let dedo;

function criar() {
  dedo = document.createElement('div');
  dedo.className = 'dedo';
  dedo.popover = 'manual'; // camada do topo: fica acima do <dialog> aberto
  dedo.setAttribute('aria-hidden', 'true');
  dedo.style.left = innerWidth * 0.62 + 'px';
  dedo.style.top = innerHeight + 30 + 'px';
  document.body.append(dedo);
}

async function tocar(el, { segurar = 0 } = {}) {
  if (!el) return;
  if (!dedo) criar();
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  await esperar(250);
  if (dedo.matches(':popover-open')) dedo.hidePopover();
  dedo.classList.remove('saindo');
  dedo.showPopover();
  dedo.getBoundingClientRect();
  await esperar(30);
  const r = el.getBoundingClientRect();
  dedo.style.left = r.left + r.width / 2 + 'px';
  dedo.style.top = r.top + r.height / 2 + 'px';
  await esperar(700);
  dedo.classList.add('apertando');
  if (segurar) {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    await esperar(segurar);
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  } else {
    await esperar(140);
    el.click();
  }
  await esperar(200);
  dedo.classList.remove('apertando');
  // depois do toque o dedo sai de cena (some devagar)
  dedo.classList.add('saindo');
  await esperar(500);
  sumir();
}

function sumir() { if (dedo?.matches(':popover-open')) dedo.hidePopover(); }

// espera o seletor aparecer (as telas trocam com View Transition)
async function achar(seletor, ms = 5000) {
  for (let t = 0; t < ms; t += 100) {
    const el = document.querySelector(seletor);
    if (el) return el;
    await esperar(100);
  }
  return null;
}

if (window.top !== window) {
  addEventListener('keydown', e => {
    const campo = e.target.closest?.('input, textarea, select');
    const doPassador = ['PageDown', 'PageUp', 'F5'].includes(e.key) || (!campo && ['ArrowRight', 'ArrowLeft', '.', 'b', 'B'].includes(e.key));
    if (!doPassador) return;
    e.preventDefault();
    parent.postMessage({ t: 'tecla', k: e.key }, '*');
  }, true);
}

window.Toque = { tocar, sumir, achar, esperar };
})();
