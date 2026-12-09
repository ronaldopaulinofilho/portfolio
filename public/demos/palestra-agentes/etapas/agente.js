// Script comum (sem import/export) para a demo abrir também direto do arquivo, sem servidor.
(() => {
'use strict';
// "Agente" determinístico: nada de IA no palco. O tema é a interface.
// Ele planeja ações sobre os pedidos atrasados; QUEM decide a etapa de cada ação
// (pedir licença, mostrar enquanto faz, agir e avisar) é a regra, não o agente.

const ETAPAS = {
  pedir: 'Pedir licença',
  mostrar: 'Mostrar enquanto faz',
  auto: 'Agir e avisar',
};

// Regra padrão por tipo de ação: quanto mais irreversível ou caro, mais controle.
const REGRAS_PADRAO = {
  status: 'auto',      // interno e reversível
  consulta: 'mostrar', // demora e pode falhar: a pessoa quer ver
  email: 'pedir',      // sai da empresa e não tem volta
  chamado: 'auto',     // interno e reversível
  cupom: 'pedir',      // custa dinheiro
};

const NOMES = ['Ana Souza', 'Bruno Lima', 'Carla Dias', 'Diego Rocha', 'Elisa Prado', 'Fábio Nunes', 'Gabi Torres',
  'Hugo Melo', 'Íris Campos', 'João Reis', 'Karen Alves', 'Léo Martins', 'Marina Costa', 'Nina Ferraz'];

function pedidosIniciais() {
  return NOMES.map((cliente, i) => ({
    id: String(4810 + i), cliente, valor: 180 + ((i * 97) % 520),
    status: 'Em trânsito', previsao: '07/12', marcas: [],
  }));
}

function planejar(pedidos) {
  const ids = pedidos.map(p => p.id);
  const semPrevisao = ids.slice(-3);
  const comPrevisao = ids.slice(0, -3);
  const custoCupom = pedidos.filter(p => semPrevisao.includes(p.id)).reduce((s, p) => s + Math.round(p.valor * 0.1), 0);
  return [
    { id: 'a1', tipo: 'status', curto: '14 pedidos → atrasado', titulo: `Marcar ${ids.length} pedidos como atrasados`,
      motivo: 'A previsão da transportadora (07/12) já passou', reversivel: true, alvo: ids },
    { id: 'a2', tipo: 'consulta', curto: 'Consultando a transportadora', titulo: 'Consultar a transportadora sobre os atrasos',
      motivo: 'Sem uma previsão nova, qualquer aviso ao cliente seria um chute', reversivel: true,
      parametros: `{ "transportadora": "Rápido Log", "pedidos": [${ids.length} ids] }`, alvo: ids },
    { id: 'a3', tipo: 'email', curto: 'Avisar clientes por e‑mail', titulo: `Enviar e-mail para ${comPrevisao.length} clientes com a nova previsão`,
      motivo: 'A transportadora informou nova data para estes pedidos', reversivel: false, alvo: comPrevisao,
      assunto: 'Atualização sobre a entrega do seu pedido',
      mensagem: 'Olá, {nome}. Seu pedido teve um atraso na transportadora e a nova previsão é 14/12. Pedimos desculpas.' },
    { id: 'a4', tipo: 'chamado', curto: 'Chamado para 3 pedidos', titulo: `Abrir chamado para ${semPrevisao.length} pedidos sem previsão`,
      motivo: 'A transportadora não informou data para estes', reversivel: true, alvo: semPrevisao },
    { id: 'a5', tipo: 'cupom', curto: 'Cupom de 10% para 3', titulo: `Dar cupom de 10% para ${semPrevisao.length} clientes sem previsão`,
      motivo: 'Compensar quem ficou sem data de entrega', reversivel: false, alvo: semPrevisao, custo: custoCupom },
  ];
}

// `curto` é o título para telas de uma olhada (relógio, notificação, voz)

// Desfazer só existe para o que é reversível: e-mail enviado e cupom dado não voltam
function desfazer(pedidos, acao) {
  return pedidos.map(p => {
    if (!acao.alvo.includes(p.id)) return p;
    const q = { ...p, marcas: [...p.marcas] };
    if (acao.tipo === 'status') q.status = 'Em trânsito';
    if (acao.tipo === 'consulta') q.previsao = '07/12';
    if (acao.tipo === 'chamado') q.marcas = q.marcas.filter(m => m !== 'chamado');
    return q;
  });
}

// O efeito de cada ação nos dados (o que o agente "fez no mundo")
function aplicar(pedidos, acao) {
  return pedidos.map(p => {
    if (!acao.alvo.includes(p.id)) return p;
    const q = { ...p, marcas: [...p.marcas] };
    if (acao.tipo === 'status') q.status = 'Atrasado';
    if (acao.tipo === 'consulta') q.previsao = acao.alvo.indexOf(p.id) < acao.alvo.length - 3 ? '14/12' : 'sem data';
    if (acao.tipo === 'email') q.marcas.push('avisado');
    if (acao.tipo === 'chamado') q.marcas.push('chamado');
    if (acao.tipo === 'cupom') q.marcas.push('cupom 10%');
    return q;
  });
}

window.Agente = { ETAPAS, REGRAS_PADRAO, pedidosIniciais, planejar, aplicar, desfazer };
})();
