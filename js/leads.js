/* Leads (v4): origem, etapa, investimento por origem, paineis e CSV. Funcoes puras, testaveis no node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'), require('./regras.js'));
  else root.Leads = factory(root.Calc, root.Regras);
})(typeof self !== 'undefined' ? self : this, function (C, R) {
  'use strict';
  const r2 = C.r2;
  const geraId = () => 'x' + Math.random().toString(36).slice(2, 10);
  const ORIGENS = { meta: 'Meta Ads', google: 'Google Ads', organico: 'Instagram orgânico', indicacao: 'Indicação', portal: 'Portal', outro: 'Outro' };
  const ETAPAS = { novo: 'Novo', atendimento: 'Em atendimento', simulacao: 'Simulação enviada', visita: 'Visita', venda: 'Venda', perdido: 'Perdido' };
  const FECHADAS = ['venda', 'perdido'];
  const DIAS_ALERTA = 3;
  const mesDe = (iso) => String(iso || '').slice(0, 7);
  const mesOk = (m) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
  const semAcento = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

  // Apelido nunca guarda CPF ou telefone: sequencias longas de digitos saem.
  function limparApelido(s) {
    const t = String(s || '').replace(/[\d().\-\s/]{8,}/g, (m) => ((m.match(/\d/g) || []).length >= 8 ? ' ' : m)).replace(/\s+/g, ' ').trim();
    return t.slice(0, 40);
  }
  function normalizarLead(l, uid) {
    uid = uid || geraId;
    l = l && typeof l === 'object' ? l : {};
    const chegada = R.dataOk(l.chegada) ? l.chegada : '';
    return {
      id: String(l.id || uid()), apelido: limparApelido(l.apelido) || 'Sem nome',
      origem: ORIGENS[l.origem] ? l.origem : 'outro', campanha: String(l.campanha || '').trim().slice(0, 60),
      imobId: String(l.imobId || ''), corretorId: String(l.corretorId || ''),
      chegada, etapa: ETAPAS[l.etapa] ? l.etapa : 'novo',
      ultimoContato: R.dataOk(l.ultimoContato) ? l.ultimoContato : '',
      obs: String(l.obs || '').trim().slice(0, 200), vendaId: String(l.vendaId || '')
    };
  }
  function normalizarInvest(i, uid) {
    uid = uid || geraId;
    i = i && typeof i === 'object' ? i : {};
    return { id: String(i.id || uid()), imobId: String(i.imobId || ''), origem: ORIGENS[i.origem] ? i.origem : 'outro', mes: mesOk(i.mes) ? i.mes : '', valor: Math.max(0, r2(Number(i.valor) || 0)) };
  }
  // Backup antigo (sem leads/investimentos) continua valendo: entra com listas vazias.
  function migrarV4(d, uid) {
    const leads = (Array.isArray(d.leads) ? d.leads : []).filter((l) => l && typeof l === 'object').map((l) => normalizarLead(l, uid));
    const investimentos = (Array.isArray(d.investimentos) ? d.investimentos : []).filter((i) => i && typeof i === 'object').map((i) => normalizarInvest(i, uid)).filter((i) => i.mes);
    return Object.assign({}, d, { versao: 4, leads, investimentos });
  }

  const ativo = (l) => !FECHADAS.includes(l.etapa);
  const diasSemContato = (l, hoje) => C.diasDesde(l.ultimoContato || l.chegada, hoje);
  // Alerta: lead em aberto sem contato ha mais de 3 dias (conta da chegada se nunca houve contato).
  const semContato = (l, hoje, dias) => ativo(l) && !!(l.ultimoContato || l.chegada) && diasSemContato(l, hoje) > (dias == null ? DIAS_ALERTA : dias);
  const alertas = (leads, hoje) => (leads || []).filter((l) => semContato(l, hoje)).sort((a, b) => diasSemContato(b, hoje) - diasSemContato(a, hoje));

  const leadsDoMes = (leads, mes) => (leads || []).filter((l) => mesDe(l.chegada) === mes);
  const leadsDaImob = (leads, imobId) => (leads || []).filter((l) => l.imobId === imobId);
  const leadsDoCorretor = (leads, corId) => (leads || []).filter((l) => corId && l.corretorId === corId);
  const conversao = (vendas, leads) => (leads > 0 ? r2((vendas / leads) * 100) : 0);
  const custoPor = (valor, n) => (n > 0 ? r2(valor / n) : null);
  function contar(leads) { const n = leads.length, v = leads.filter((l) => l.etapa === 'venda').length; return { leads: n, vendas: v, conversao: conversao(v, n) }; }

  // O que a imobiliaria paga em cada venda: tudo menos a parte dela (corretor, captador e parceiro).
  function partesPagas(v) {
    const pv = R.partesVenda(v, 'Imobiliária');
    return pv.partes.filter((p) => p.papel === 'corretor' || p.papel === 'parceiro' || (p.papel === 'captador' && v.captador)).map((p) => ({ papel: p.papel, nome: p.nome, valor: p.valor }));
  }
  const vendasDoMes = (vendas, mes, imobId) => (vendas || []).filter((v) => mesDe(v.data) === mes && (!imobId || v.imobId === imobId));

  function porCorretor(d, imobId, mes) {
    const ls = leadsDoMes(leadsDaImob(d.leads, imobId), mes), vs = vendasDoMes(d.vendas, mes, imobId);
    const ids = (d.corretores || []).filter((c) => (c.vinculos || []).some((v) => v.imobId === imobId)).map((c) => c.id);
    ls.forEach((l) => { if (l.corretorId && !ids.includes(l.corretorId)) ids.push(l.corretorId); });
    const linhas = ids.map((id) => {
      const c = (d.corretores || []).find((x) => x.id === id), nome = c ? c.nome : 'Corretor removido';
      const k = contar(ls.filter((l) => l.corretorId === id));
      const comissao = r2(vs.reduce((s, v) => s + partesPagas(v).filter((p) => p.nome === nome).reduce((t, p) => t + p.valor, 0), 0));
      return Object.assign({ id, nome }, k, { comissao });
    });
    const sem = ls.filter((l) => !l.corretorId);
    if (sem.length) linhas.push(Object.assign({ id: '', nome: 'Sem corretor' }, contar(sem), { comissao: 0 }));
    return linhas;
  }
  function investDe(invs, imobId, mes, origem) {
    return r2((invs || []).filter((i) => i.mes === mes && (!imobId || i.imobId === imobId) && (!origem || i.origem === origem)).reduce((s, i) => s + i.valor, 0));
  }
  function porOrigem(d, imobId, mes) {
    const ls = leadsDoMes(imobId ? leadsDaImob(d.leads, imobId) : d.leads, mes);
    return Object.keys(ORIGENS).map((o) => {
      const k = contar(ls.filter((l) => l.origem === o)), inv = investDe(d.investimentos, imobId, mes, o);
      return Object.assign({ origem: o, rotulo: ORIGENS[o] }, k, { investimento: inv, custoLead: custoPor(inv, k.leads), custoVenda: custoPor(inv, k.vendas) });
    }).filter((x) => x.leads > 0 || x.investimento > 0);
  }
  function painelImob(d, imobId, mes, hoje) {
    const vs = vendasDoMes(d.vendas, mes, imobId), ls = leadsDoMes(leadsDaImob(d.leads, imobId), mes);
    const k = contar(ls), inv = investDe(d.investimentos, imobId, mes);
    return {
      mes, vendas: vs.length, vgv: r2(vs.reduce((s, v) => s + (Number(v.valor) || 0), 0)),
      comissaoAPagar: r2(vs.reduce((s, v) => s + partesPagas(v).reduce((t, p) => t + p.valor, 0), 0)),
      leads: k.leads, leadsVenda: k.vendas, conversao: k.conversao, investimento: inv, custoLead: custoPor(inv, k.leads), custoVenda: custoPor(inv, k.vendas),
      porCorretor: porCorretor(d, imobId, mes), porOrigem: porOrigem(d, imobId, mes), semContato: alertas(leadsDaImob(d.leads, imobId), hoje)
    };
  }
  function painelCorretor(d, corId, mes, hoje) {
    const meus = leadsDoCorretor(d.leads, corId), k = contar(leadsDoMes(meus, mes));
    return { mes, leads: k.leads, vendas: k.vendas, conversao: k.conversao, emAberto: meus.filter(ativo).length, semContato: alertas(meus, hoje) };
  }
  // Meses que aparecem nos dados (mais recente primeiro), sempre com o mes atual.
  function mesesDisponiveis(d, hoje) {
    const s = new Set([mesDe(hoje)]);
    (d.leads || []).forEach((l) => { if (mesOk(mesDe(l.chegada))) s.add(mesDe(l.chegada)); });
    (d.vendas || []).forEach((v) => { if (mesOk(mesDe(v.data))) s.add(mesDe(v.data)); });
    (d.investimentos || []).forEach((i) => { if (i.mes) s.add(i.mes); });
    return Array.from(s).sort().reverse();
  }
  // Ao virar venda: o que ja da para preencher na venda.
  function vendaDoLead(l, d) {
    const c = (d.corretores || []).find((x) => x.id === l.corretorId);
    return { cliente: l.apelido, imobId: l.imobId, corretorId: c ? c.id : '', corretor: c ? c.nome : '' };
  }

  // ---------- CSV ----------
  function origemDeTexto(s) {
    const t = semAcento(s);
    if (!t) return 'outro';
    if (ORIGENS[t]) return t;
    if (/meta|facebook|\bfb\b|insta.*(ads|anuncio|pago)/.test(t)) return 'meta';
    if (/google|adwords/.test(t)) return 'google';
    if (/insta|organico/.test(t)) return 'organico';
    if (/indica/.test(t)) return 'indicacao';
    if (/portal|zap|olx|viva ?real|imovelweb|quinto/.test(t)) return 'portal';
    return 'outro';
  }
  function dataDeTexto(s) {
    const t = String(s || '').trim();
    let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    if (m) return R.dataOk(t) ? t : '';
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(t);
    if (!m) return '';
    const iso = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    const dt = new Date(iso + 'T00:00:00Z');
    return R.dataOk(iso) && dt.toISOString().slice(0, 10) === iso ? iso : '';
  }
  // Le CSV com ; ou , (o Excel em portugues usa ;), aspas, BOM e quebra de linha do Windows.
  function lerCSV(texto) {
    const s = String(texto || '').replace(/^﻿/, '');
    const l1 = s.split(/\r?\n/)[0] || '';
    const sep = (l1.match(/;/g) || []).length >= (l1.match(/,/g) || []).length && l1.includes(';') ? ';' : (l1.includes('\t') && !l1.includes(',') ? '\t' : ',');
    const linhas = []; let campo = '', linha = [], aspas = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (aspas) {
        if (ch === '"') { if (s[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += ch;
      } else if (ch === '"') aspas = true;
      else if (ch === sep) { linha.push(campo); campo = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; linha.push(campo); linhas.push(linha); linha = []; campo = ''; }
      else campo += ch;
    }
    if (campo !== '' || linha.length) { linha.push(campo); linhas.push(linha); }
    return linhas.filter((l) => l.some((c) => String(c).trim() !== ''));
  }
  const COLUNAS = { apelido: ['apelido', 'cliente', 'nome'], origem: ['origem', 'fonte', 'canal'], campanha: ['campanha', 'anuncio'], data: ['data', 'chegada', 'data de chegada', 'data_chegada'], corretor: ['corretor', 'responsavel'] };
  // Devolve as linhas prontas para a previa. erro = linha que nao entra; aviso = entra com ajuste.
  function parseCSV(texto, corretores) {
    const tab = lerCSV(texto);
    if (!tab.length) return { ok: false, erro: 'O arquivo está vazio.', linhas: [] };
    const cab = tab[0].map(semAcento), idx = {};
    Object.keys(COLUNAS).forEach((k) => { idx[k] = cab.findIndex((c) => COLUNAS[k].includes(c)); });
    if (idx.apelido < 0) return { ok: false, erro: 'Falta a coluna "apelido" no cabeçalho. Colunas esperadas: apelido, origem, campanha, data, corretor.', linhas: [] };
    const cors = corretores || [];
    const acharCor = (nome) => { const t = semAcento(nome); if (!t) return null; return cors.find((c) => semAcento(c.nome) === t) || cors.find((c) => c.apelido && semAcento(c.apelido) === t) || null; };
    const val = (row, k) => (idx[k] >= 0 ? String(row[idx[k]] == null ? '' : row[idx[k]]).trim() : '');
    const linhas = tab.slice(1).map((row, i) => {
      const bruto = val(row, 'apelido'), apelido = limparApelido(bruto), oTxt = val(row, 'origem'), dTxt = val(row, 'data'), cTxt = val(row, 'corretor');
      const origem = origemDeTexto(oTxt), chegada = dataDeTexto(dTxt), cor = acharCor(cTxt);
      const avisos = []; let erro = '';
      if (!apelido) erro = 'sem apelido';
      else if (dTxt && !chegada) erro = 'data inválida (' + dTxt.slice(0, 20) + ')';
      if (!erro) {
        if (apelido !== bruto.replace(/\s+/g, ' ').trim().slice(0, 40)) avisos.push('números tirados do apelido');
        if (!dTxt) avisos.push('sem data: entra com a de hoje');
        if (oTxt && origem === 'outro' && semAcento(oTxt) !== 'outro') avisos.push('origem "' + oTxt.slice(0, 20) + '" virou Outro');
        if (cTxt && !cor) avisos.push('corretor "' + cTxt.slice(0, 30) + '" não encontrado: entra sem corretor');
      }
      return { n: i + 2, apelido, origem, campanha: val(row, 'campanha').slice(0, 60), chegada, corretorId: cor ? cor.id : '', corretorNome: cor ? cor.nome : '', avisos, erro };
    });
    return { ok: true, linhas, validas: linhas.filter((l) => !l.erro).length, comErro: linhas.filter((l) => l.erro).length };
  }
  function leadsDoImport(linhas, imobId, hoje, uid) {
    return linhas.filter((l) => !l.erro).map((l) => normalizarLead({ apelido: l.apelido, origem: l.origem, campanha: l.campanha, chegada: l.chegada || hoje, imobId, corretorId: l.corretorId, etapa: 'novo' }, uid));
  }
  // Celula segura: aspas quando preciso e sem formula (=, +, -, @) para o Excel.
  function celula(v) {
    let t = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
    return /[";\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  function gerarCSV(leads, d) {
    const nomeCor = (id) => { const c = (d.corretores || []).find((x) => x.id === id); return c ? c.nome : ''; };
    const nomeIm = (id) => { const i = (d.imobiliarias || []).find((x) => x.id === id); return i ? i.nome : ''; };
    const cab = ['apelido', 'origem', 'campanha', 'data', 'corretor', 'imobiliaria', 'etapa', 'ultimo_contato', 'observacao'];
    const fmt = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
    return [cab.join(';')].concat((leads || []).map((l) => [l.apelido, ORIGENS[l.origem], l.campanha, fmt(l.chegada), nomeCor(l.corretorId), nomeIm(l.imobId), ETAPAS[l.etapa], fmt(l.ultimoContato), l.obs].map(celula).join(';'))).join('\r\n') + '\r\n';
  }

  return { ORIGENS, ETAPAS, DIAS_ALERTA, mesDe, limparApelido, normalizarLead, normalizarInvest, migrarV4, ativo, diasSemContato, semContato, alertas, leadsDoMes, leadsDaImob, leadsDoCorretor, conversao, custoPor, partesPagas, porCorretor, porOrigem, investDe, painelImob, painelCorretor, mesesDisponiveis, vendaDoLead, origemDeTexto, dataDeTexto, lerCSV, parseCSV, leadsDoImport, gerarCSV };
});
