/* Plano Corretor: regras de lembretes, WhatsApp, parcelas de comissao e migracao de dados (puras, sem DOM).
   Testadas em test/regras.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.Regras = factory(root.Calc);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const r2 = C.r2;
  const ETAPAS = {
    novo: 'Novo contato', simulacao: 'Simulação enviada', documentos: 'Documentos',
    aprovacao: 'Aprovação de crédito', assinatura: 'Assinatura', posvenda: 'Pós-venda'
  };
  // Tom de consultor que orienta: sem palavras de compra e venda.
  const MODELOS = {
    novo: 'Oi {apelido}, tudo bem? Quando for bom para você, te mostro como fica o plano de pagamento do {empreendimento} conforme a sua renda.',
    simulacao: 'Oi {apelido}, tudo bem? Passando para ver se ficou alguma dúvida no plano do {empreendimento}. Se quiser, ajusto a simulação com você.',
    documentos: 'Oi {apelido}, tudo bem? Como está a separação dos documentos para a análise do {empreendimento}? Se tiver dúvida em algum, me chama que eu explico.',
    aprovacao: 'Oi {apelido}, tudo bem? Estou acompanhando a sua análise de crédito do {empreendimento}. Assim que tiver retorno, te aviso. Qualquer dúvida, estou por aqui.',
    assinatura: 'Oi {apelido}, tudo bem? Vamos combinar o dia da assinatura do {empreendimento}? Me diz o melhor horário para você.',
    posvenda: 'Oi {apelido}, tudo bem? Passando para saber como você está e se precisa de alguma orientação sobre o {empreendimento}.'
  };
  const MODELO_COBRANCA = 'Olá, tudo bem? Passando para conferir a parcela da comissão de {cliente} ({empreendimento}), prevista para {data}, no valor de {valor}. Consegue me confirmar a previsão de pagamento? Obrigado!';

  // ---- datas (AAAA-MM-DD) ----
  function addDias(iso, d) {
    const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d);
    return t.toISOString().slice(0, 10);
  }
  const dataOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(Date.parse(s + 'T00:00:00Z'));

  // ---- WhatsApp ----
  // So numeros, com DDD, formato BR. Devolve '55' + DDD + numero, ou '' se nao der para entender.
  function normalizarWhats(s) {
    let d = String(s == null ? '' : s).replace(/\D/g, '');
    if (!d) return '';
    if ((d.length === 12 || d.length === 13) && d.slice(0, 2) === '55') d = d.slice(2);
    else d = d.replace(/^0+/, '');
    if (d.length !== 10 && d.length !== 11) return '';
    if (d[0] === '0' || d[1] === '0') return '';
    if (d.length === 11 && d[2] !== '9') return '';
    return '55' + d;
  }
  function linkWhats(numero, texto) {
    const n = normalizarWhats(numero);
    return 'https://wa.me/' + n + '?text=' + encodeURIComponent(String(texto == null ? '' : texto));
  }
  // Troca {chave} pelos valores (sem diferenciar maiusculas e espacos dentro das chaves).
  function preencher(modelo, vals) {
    vals = vals || {};
    return String(modelo == null ? '' : modelo).replace(/\{\s*([a-zA-Zçã]+)\s*\}/g, (m, k) => {
      const key = k.toLowerCase();
      if (key === 'apelido') return String(vals.apelido || '').trim() || 'tudo certo';
      if (key === 'empreendimento') return String(vals.empreendimento || '').trim() || 'imóvel';
      if (Object.prototype.hasOwnProperty.call(vals, key)) return String(vals[key] == null ? '' : vals[key]);
      return m;
    }).replace(/Oi tudo certo,/, 'Oi,');
  }
  function mensagemContato(c, modelos) {
    const m = (modelos && modelos[c.etapa]) || MODELOS[c.etapa] || MODELOS.novo;
    return preencher(m, { apelido: c.apelido, empreendimento: c.empNome });
  }

  // ---- lembretes ----
  // Classifica os contatos ativos pela data do proximo contato.
  function classificar(contatos, hoje) {
    const out = { hoje: [], atrasados: [], proximos: [], depois: [], semData: [] };
    for (const c of contatos || []) {
      if (!c || c.ativo === false) continue;
      if (!dataOk(c.proximo)) { out.semData.push(c); continue; }
      const d = C.diasDesde(hoje, c.proximo); // dias ate o proximo contato
      if (d === 0) out.hoje.push(c);
      else if (d < 0) out.atrasados.push(c);
      else if (d <= 7) out.proximos.push(c);
      else out.depois.push(c);
    }
    const por = (a, b) => String(a.proximo).localeCompare(String(b.proximo)) || String(a.apelido).localeCompare(String(b.apelido));
    Object.values(out).forEach((l) => l.sort(por));
    return out;
  }
  function adiar(c, dias, hoje) {
    const h = (c.historico || []).slice();
    h.push({ data: hoje, etapa: c.etapa, acao: 'contato' });
    return Object.assign({}, c, { proximo: addDias(hoje, dias), historico: h });
  }
  function encerrar(c, hoje) {
    const h = (c.historico || []).slice();
    h.push({ data: hoje, etapa: c.etapa, acao: 'encerrado' });
    return Object.assign({}, c, { ativo: false, historico: h });
  }

  // ---- parcelas de comissao ----
  function statusParcela(p, hoje) {
    if (p && p.recebida) return 'recebida';
    if (p && dataOk(p.data) && p.data < hoje) return 'atrasada';
    return 'prevista';
  }
  // Partes da comissao de uma venda, em % e em reais (somando exatamente o total).
  function partesVenda(v, nomeImob) {
    const total = C.comissaoTotal(v.valor, v.pct);
    const rt = Object.assign({ corretor: 0, captador: 0, imobiliaria: 0, parceiro: 0 }, v.rateio);
    const val = C.ratear(total, rt);
    const imob = nomeImob || 'Imobiliária';
    const lista = [
      { papel: 'corretor', rotulo: 'Corretor', nome: v.corretor || 'Corretor', pct: Number(rt.corretor) || 0, valor: val.corretor },
      { papel: 'captador', rotulo: 'Captador', nome: v.captador || imob, pct: Number(rt.captador) || 0, valor: val.captador },
      { papel: 'imobiliaria', rotulo: 'Imobiliária', nome: imob, pct: Number(rt.imobiliaria) || 0, valor: val.imobiliaria },
      { papel: 'parceiro', rotulo: 'Outro corretor / parceiro', nome: v.parceiro || 'Parceiro', pct: Number(rt.parceiro) || 0, valor: val.parceiro || 0 }
    ];
    return { total, partes: lista.filter((p) => p.papel === 'corretor' || p.papel === 'imobiliaria' || p.pct > 0) };
  }
  // Visao de um corretor: so as vendas em que ele aparece (corretor, captador ou parceiro).
  function minhaComissao(vendas, nome, hoje) {
    const mes = hoje.slice(0, 7);
    const res = { aReceber: 0, recebidoMes: 0, atrasado: 0, proxima: null, qtdAtrasadas: 0 };
    const linhas = [];
    for (const v of vendas || []) {
      const papeis = [];
      if (v.corretor === nome) papeis.push('corretor');
      if (v.captador && v.captador === nome) papeis.push('captador');
      if (v.parceiro && v.parceiro === nome) papeis.push('parceiro');
      if (!papeis.length) continue;
      const { total, partes } = partesVenda(v);
      if (!(total > 0)) continue;
      const minha = r2(partes.filter((p) => papeis.includes(p.papel)).reduce((s, p) => s + p.valor, 0));
      const f = minha / total;
      const parcelas = (v.parcelas || []).map((p) => Object.assign({}, p, { status: statusParcela(p, hoje), minha: r2((Number(p.valor) || 0) * f) }))
        .sort((a, b) => String(a.data).localeCompare(String(b.data)));
      const recebido = r2(parcelas.filter((p) => p.status === 'recebida').reduce((s, p) => s + (Number(p.valor) || 0), 0));
      const cadastrado = r2(parcelas.reduce((s, p) => s + (Number(p.valor) || 0), 0));
      for (const p of parcelas) {
        if (p.status === 'recebida' && String(p.recebidaEm || p.data).slice(0, 7) === mes) res.recebidoMes += p.minha;
        if (p.status === 'atrasada') { res.atrasado += p.minha; res.qtdAtrasadas++; }
        if (p.status === 'prevista' && (!res.proxima || p.data < res.proxima.data)) res.proxima = { data: p.data, valor: p.minha, vendaId: v.id, cliente: v.cliente };
      }
      const falta = Math.max(0, r2(minha * (1 - Math.min(1, recebido / total))));
      res.aReceber += falta;
      linhas.push({ venda: v, total, partes, papeis, minha, parcelas, recebido, semParcela: Math.max(0, r2(total - cadastrado)), falta });
    }
    res.aReceber = r2(res.aReceber); res.recebidoMes = r2(res.recebidoMes); res.atrasado = r2(res.atrasado);
    linhas.sort((a, b) => String(b.venda.data).localeCompare(String(a.venda.data)));
    return { resumo: res, vendas: linhas };
  }
  // Parcelas atrasadas (para a lista Atrasados dos lembretes). nome vazio = todas.
  function parcelasAtrasadas(vendas, nome, hoje) {
    const out = [];
    for (const v of vendas || []) {
      if (nome && v.corretor !== nome && v.captador !== nome && v.parceiro !== nome) continue;
      for (const p of v.parcelas || []) if (statusParcela(p, hoje) === 'atrasada') out.push({ venda: v, parcela: p });
    }
    return out.sort((a, b) => String(a.parcela.data).localeCompare(String(b.parcela.data)));
  }
  function mensagemCobranca(modelo, v, p, valor, fmtData) {
    return preencher(modelo || MODELO_COBRANCA, { cliente: v.cliente || 'cliente', empreendimento: v.empNome, data: fmtData ? fmtData(p.data) : p.data, valor: C.brl(valor == null ? p.valor : valor) });
  }

  // ---- migracao de dados ----
  // Venda da versao 1 (recebimentos soltos, sem parceiro) -> versao 2 (parcelas com status, parte do parceiro).
  function migrarVenda(v, uid) {
    uid = uid || (() => 'x' + Math.random().toString(36).slice(2, 10));
    const rt = v.rateio || {};
    const rateio = { corretor: Number(rt.corretor) || 0, captador: Number(rt.captador) || 0, imobiliaria: Number(rt.imobiliaria) || 0, parceiro: Number(rt.parceiro) || 0 };
    let parcelas;
    if (Array.isArray(v.parcelas)) {
      parcelas = v.parcelas.filter((p) => p && typeof p === 'object').map((p) => ({
        id: String(p.id || uid()), descricao: String(p.descricao || 'Parcela').slice(0, 60), data: String(p.data || ''), valor: Number(p.valor) || 0,
        recebida: !!p.recebida, recebidaEm: p.recebida ? String(p.recebidaEm || p.data || '') : '', pagador: String(p.pagador || '').slice(0, 60)
      }));
    } else {
      parcelas = (Array.isArray(v.recebimentos) ? v.recebimentos : []).filter((r) => r && typeof r === 'object').map((r) => ({
        id: String(r.id || uid()), descricao: 'Recebimento', data: String(r.data || ''), valor: Number(r.valor) || 0, recebida: true, recebidaEm: String(r.data || ''), pagador: ''
      }));
    }
    return {
      id: String(v.id || uid()), cliente: String(v.cliente || ''), empId: String(v.empId || ''), empNome: String(v.empNome || ''), unidade: String(v.unidade || ''),
      valor: Number(v.valor) || 0, pct: Number(v.pct) || 0, corretor: String(v.corretor || ''), captador: String(v.captador || ''), parceiro: String(v.parceiro || ''),
      rateio, data: String(v.data || ''), parcelas
    };
  }
  function normalizarContato(c, uid) {
    uid = uid || (() => 'x' + Math.random().toString(36).slice(2, 10));
    return {
      id: String(c.id || uid()), apelido: String(c.apelido || 'Cliente').slice(0, 40), whats: normalizarWhats(c.whats),
      empNome: String(c.empNome || '').slice(0, 80), etapa: ETAPAS[c.etapa] ? c.etapa : 'novo', obs: String(c.obs || '').slice(0, 200),
      proximo: dataOk(c.proximo) ? c.proximo : '', ativo: c.ativo !== false, corretor: String(c.corretor || ''),
      historico: (Array.isArray(c.historico) ? c.historico : []).filter((h) => h && typeof h === 'object').map((h) => ({ data: String(h.data || ''), etapa: ETAPAS[h.etapa] ? h.etapa : 'novo', acao: String(h.acao || 'contato').slice(0, 20) })).slice(-50)
    };
  }
  // Dados completos (qualquer versao) -> versao 2. Nao inventa contatos: v1 vem com lista vazia.
  function migrarDados(d, uid) {
    return Object.assign({}, d, {
      versao: 2,
      vendas: (Array.isArray(d.vendas) ? d.vendas : []).filter((v) => v && typeof v === 'object').map((v) => migrarVenda(v, uid)),
      contatos: (Array.isArray(d.contatos) ? d.contatos : []).filter((c) => c && typeof c === 'object').map((c) => normalizarContato(c, uid))
    });
  }

  return { ETAPAS, MODELOS, MODELO_COBRANCA, addDias, dataOk, normalizarWhats, linkWhats, preencher, mensagemContato, classificar, adiar, encerrar, statusParcela, partesVenda, minhaComissao, parcelasAtrasadas, mensagemCobranca, migrarVenda, normalizarContato, migrarDados };
});
