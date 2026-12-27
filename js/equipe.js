/* Equipe (v3): imobiliarias, corretores e vinculos. Funcoes puras, testaveis no node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'), require('./regras.js'));
  else root.Equipe = factory(root.Calc, root.Regras);
})(typeof self !== 'undefined' ? self : this, function (C, R) {
  'use strict';
  const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const geraId = () => 'x' + Math.random().toString(36).slice(2, 10);
  const RATEIO_PADRAO = { corretor: 50, captador: 10, imobiliaria: 40 };
  const NOME_EXEMPLO = 'Imobiliária Exemplo';

  function normalizarImob(i, uid) {
    const rt = Object.assign({}, RATEIO_PADRAO, i.rateioPadrao || {});
    return {
      id: String(i.id || (uid || geraId)()), nome: String(i.nome || 'Imobiliária').slice(0, 60), cidade: String(i.cidade || '').slice(0, 60),
      financeiro: String(i.financeiro || '').slice(0, 80), comissaoPadrao: Number(i.comissaoPadrao) || 4,
      rateioPadrao: { corretor: Number(rt.corretor) || 0, captador: Number(rt.captador) || 0, imobiliaria: Number(rt.imobiliaria) || 0 }
    };
  }
  function normalizarVinculo(v) {
    const pct = v.pct === '' || v.pct == null || isNaN(Number(v.pct)) ? null : Number(v.pct);
    return { imobId: String(v.imobId || ''), desde: R.dataOk(v.desde) ? v.desde : '', pct: pct != null && pct >= 0 && pct <= 100 ? pct : null };
  }
  function normalizarCorretor(c, uid) {
    const nome = String(c.nome || '').trim().slice(0, 60) || 'Corretor';
    const vs = [];
    for (const v of Array.isArray(c.vinculos) ? c.vinculos : []) {
      if (!v || typeof v !== 'object') continue;
      const n = normalizarVinculo(v);
      if (n.imobId && !vs.some((x) => x.imobId === n.imobId)) vs.push(n);
    }
    return { id: String(c.id || (uid || geraId)()), nome, apelido: String(c.apelido || nome.split(' ')[0]).slice(0, 30), whats: R.normalizarWhats(c.whats), ativo: c.ativo !== false, vinculos: vs };
  }

  // Dados de qualquer versao -> versao 3. v1/v2 viram uma imobiliaria so, com os corretores e vendas antigos ligados a ela.
  function migrarV3(d, uid) {
    uid = uid || geraId;
    const m = R.migrarDados(d, uid);
    const a = Object.assign({}, d.ajustes || {});
    let imobs, cors;
    if (Number(d.versao) >= 3 && Array.isArray(d.imobiliarias) && d.imobiliarias.length) {
      imobs = d.imobiliarias.filter((i) => i && typeof i === 'object').map((i) => normalizarImob(i, uid));
      const ids = new Set(imobs.map((i) => i.id));
      cors = (Array.isArray(d.corretores) ? d.corretores : []).filter((c) => c && typeof c === 'object').map((c) => normalizarCorretor(c, uid));
      cors.forEach((c) => { c.vinculos = c.vinculos.filter((v) => ids.has(v.imobId)); });
    } else {
      const imob = normalizarImob({ nome: String(a.imobiliaria || '').trim() || NOME_EXEMPLO, cidade: '', comissaoPadrao: a.comissaoPadrao, rateioPadrao: a.rateioPadrao }, uid);
      imobs = [imob];
      const nomes = [];
      const add = (n) => { n = String(n || '').trim(); if (n && !nomes.some((x) => x.toLowerCase() === n.toLowerCase())) nomes.push(n); };
      (Array.isArray(a.corretores) ? a.corretores : []).forEach((n) => add(typeof n === 'string' ? n : n && n.nome));
      m.vendas.forEach((v) => { add(v.corretor); add(v.captador); });
      m.contatos.forEach((c) => add(c.corretor));
      cors = nomes.map((n) => normalizarCorretor({ nome: n, vinculos: [{ imobId: imob.id }] }, uid));
    }
    // Nomes unicos (a comissao do corretor e achada pelo nome nas vendas).
    const vistos = new Set();
    cors = cors.filter((c) => { const k = c.nome.toLowerCase(); if (vistos.has(k)) return false; vistos.add(k); return true; });
    const ids = new Set(imobs.map((i) => i.id)), primeira = imobs[0].id;
    const porNome = (n) => cors.find((c) => c.nome === n);
    const vendas = m.vendas.map((v, k) => {
      const orig = (Array.isArray(d.vendas) ? d.vendas.filter((x) => x && typeof x === 'object') : [])[k] || {};
      const imobId = ids.has(orig.imobId) ? orig.imobId : primeira;
      const cor = cors.find((c) => c.id === orig.corretorId) || porNome(v.corretor);
      return Object.assign(v, { imobId, corretorId: cor ? cor.id : '', corretor: cor ? cor.nome : v.corretor });
    });
    const empreendimentos = (Array.isArray(d.empreendimentos) ? d.empreendimentos : []).filter((e) => e && typeof e === 'object').map((e) => Object.assign({}, e, { imobId: ids.has(e.imobId) ? e.imobId : primeira }));
    const contatos = m.contatos.map((c, k) => {
      const orig = (Array.isArray(d.contatos) ? d.contatos.filter((x) => x && typeof x === 'object') : [])[k] || {};
      return Object.assign(c, { imobId: ids.has(orig.imobId) ? orig.imobId : '' });
    });
    delete a.imobiliaria; delete a.comissaoPadrao; delete a.rateioPadrao; delete a.corretores;
    return Object.assign({}, d, { versao: 3, imobiliarias: imobs, corretores: cors, empreendimentos, vendas, contatos, ajustes: a });
  }

  // ---- consultas ----
  const imobPorId = (d, id) => (d.imobiliarias || []).find((i) => i.id === id) || null;
  const corPorId = (d, id) => (d.corretores || []).find((c) => c.id === id) || null;
  const vinculo = (cor, imobId) => (cor && cor.vinculos || []).find((v) => v.imobId === imobId) || null;
  function corretoresDaImob(d, imobId, soAtivos) {
    return (d.corretores || []).filter((c) => vinculo(c, imobId) && (!soAtivos || c.ativo));
  }
  function imobsDoCorretor(d, corId) {
    const c = corPorId(d, corId);
    return c ? c.vinculos.map((v) => imobPorId(d, v.imobId)).filter(Boolean) : [];
  }
  // % da comissao e rateio sugeridos para uma venda nova: % proprio do vinculo, senao o padrao da imobiliaria.
  function padraoVenda(d, imobId, corId) {
    const im = imobPorId(d, imobId) || normalizarImob({});
    const rt = Object.assign({}, RATEIO_PADRAO, im.rateioPadrao);
    const v = vinculo(corPorId(d, corId), imobId);
    const rateio = { corretor: rt.corretor, captador: rt.captador, imobiliaria: rt.imobiliaria, parceiro: 0 };
    if (v && v.pct != null) {
      rateio.corretor = v.pct;
      rateio.captador = Math.min(rt.captador, 100 - v.pct);
      rateio.imobiliaria = r2(100 - rateio.corretor - rateio.captador);
    }
    return { pct: im.comissaoPadrao, rateio, fonte: v && v.pct != null ? 'vinculo' : 'imobiliaria' };
  }
  const vendasDaImob = (vendas, imobId) => (vendas || []).filter((v) => v.imobId === imobId);
  function vendasDoCorretor(vendas, cor) {
    if (!cor) return [];
    return (vendas || []).filter((v) => (v.corretorId && v.corretorId === cor.id) || v.corretor === cor.nome || (v.captador && v.captador === cor.nome) || (v.parceiro && v.parceiro === cor.nome));
  }

  // O que uma pessoa recebe, separado por imobiliaria. soImobId limita a uma imobiliaria (perfil da imobiliaria).
  function resumoPorNome(d, nome, hoje, soImobId) {
    const grupos = [];
    const ids = [];
    for (const v of d.vendas || []) if (!ids.includes(v.imobId || '')) ids.push(v.imobId || '');
    for (const id of ids) {
      if (soImobId && id !== soImobId) continue;
      const m = R.minhaComissao((d.vendas || []).filter((v) => (v.imobId || '') === id), nome, hoje);
      if (!m.vendas.length) continue;
      const im = imobPorId(d, id);
      grupos.push({ imobId: id, imobNome: im ? im.nome : 'Sem imobiliária', cidade: im ? im.cidade : '', resumo: m.resumo, vendas: m.vendas });
    }
    grupos.sort((a, b) => b.resumo.aReceber - a.resumo.aReceber || a.imobNome.localeCompare(b.imobNome));
    const total = { aReceber: 0, recebidoMes: 0, atrasado: 0, qtdAtrasadas: 0, proxima: null, porImob: [] };
    for (const g of grupos) {
      const r = g.resumo;
      total.aReceber += r.aReceber; total.recebidoMes += r.recebidoMes; total.atrasado += r.atrasado; total.qtdAtrasadas += r.qtdAtrasadas;
      if (r.proxima && (!total.proxima || r.proxima.data < total.proxima.data)) total.proxima = Object.assign({ imobId: g.imobId, imobNome: g.imobNome }, r.proxima);
      total.porImob.push({ imobId: g.imobId, imobNome: g.imobNome, aReceber: r.aReceber, atrasado: r.atrasado, proxima: r.proxima });
    }
    total.aReceber = r2(total.aReceber); total.recebidoMes = r2(total.recebidoMes); total.atrasado = r2(total.atrasado);
    return { total, grupos };
  }
  function resumoCorretor(d, corId, hoje, soImobId) {
    const c = corPorId(d, corId);
    return c ? resumoPorNome(d, c.nome, hoje, soImobId) : { total: { aReceber: 0, recebidoMes: 0, atrasado: 0, qtdAtrasadas: 0, proxima: null, porImob: [] }, grupos: [] };
  }
  // Recebimentos mes a mes (a parte da pessoa). Recebida conta no mes em que entrou; o resto no mes previsto.
  function linhaDoTempo(grupos) {
    const meses = {};
    for (const g of grupos || []) for (const x of g.vendas) for (const p of x.parcelas) {
      const data = p.status === 'recebida' ? String(p.recebidaEm || p.data) : String(p.data);
      if (!R.dataOk(data)) continue;
      const k = data.slice(0, 7);
      const m = meses[k] || (meses[k] = { mes: k, recebido: 0, previsto: 0, atrasado: 0, total: 0, itens: [] });
      const campo = p.status === 'recebida' ? 'recebido' : p.status === 'atrasada' ? 'atrasado' : 'previsto';
      m[campo] = r2(m[campo] + p.minha); m.total = r2(m.total + p.minha);
      m.itens.push({ data, valor: p.minha, status: p.status, descricao: p.descricao, cliente: x.venda.cliente, vendaId: x.venda.id, imobId: g.imobId, imobNome: g.imobNome });
    }
    return Object.keys(meses).sort().map((k) => { meses[k].itens.sort((a, b) => a.data.localeCompare(b.data)); return meses[k]; });
  }
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  function rotuloMes(k) { const m = /^(\d{4})-(\d{2})$/.exec(k || ''); return m ? MESES[Number(m[2]) - 1] + ' de ' + m[1] : k; }

  // ---- alteracoes (devolvem copia) ----
  function podeApagarImob(d, imobId) {
    const n = vendasDaImob(d.vendas, imobId).length;
    return { ok: n === 0 && (d.imobiliarias || []).length > 1, vendas: n, ultima: (d.imobiliarias || []).length <= 1, empreendimentos: (d.empreendimentos || []).filter((e) => e.imobId === imobId).length };
  }
  function moverVendas(d, de, para) {
    return Object.assign({}, d, {
      vendas: (d.vendas || []).map((v) => (v.imobId === de ? Object.assign({}, v, { imobId: para }) : v)),
      empreendimentos: (d.empreendimentos || []).map((e) => (e.imobId === de ? Object.assign({}, e, { imobId: para }) : e))
    });
  }
  function apagarImob(d, imobId) {
    const chk = podeApagarImob(d, imobId);
    if (!chk.ok) throw new Error(chk.ultima ? 'Mantenha ao menos uma imobiliária.' : 'Esta imobiliária tem ' + chk.vendas + ' venda(s). Mova as vendas antes de apagar.');
    return Object.assign({}, d, {
      imobiliarias: d.imobiliarias.filter((i) => i.id !== imobId),
      corretores: (d.corretores || []).map((c) => Object.assign({}, c, { vinculos: c.vinculos.filter((v) => v.imobId !== imobId) })),
      empreendimentos: (d.empreendimentos || []).filter((e) => e.imobId !== imobId),
      contatos: (d.contatos || []).map((c) => (c.imobId === imobId ? Object.assign({}, c, { imobId: '' }) : c))
    });
  }
  function vincular(cor, imobId, desde, pct) {
    const v = normalizarVinculo({ imobId, desde, pct });
    return Object.assign({}, cor, { vinculos: cor.vinculos.filter((x) => x.imobId !== imobId).concat(v) });
  }
  function desvincular(cor, imobId) { return Object.assign({}, cor, { vinculos: cor.vinculos.filter((x) => x.imobId !== imobId) }); }
  // Troca de nome do corretor: as vendas e contatos que citam o nome antigo passam a citar o novo.
  function renomearCorretor(d, corId, novo) {
    const c = corPorId(d, corId); if (!c) return d;
    const antigo = c.nome, troca = (n) => (n === antigo ? novo : n);
    return Object.assign({}, d, {
      corretores: d.corretores.map((x) => (x.id === corId ? Object.assign({}, x, { nome: novo }) : x)),
      vendas: (d.vendas || []).map((v) => Object.assign({}, v, { corretor: troca(v.corretor), captador: troca(v.captador), parceiro: troca(v.parceiro) })),
      contatos: (d.contatos || []).map((x) => Object.assign({}, x, { corretor: troca(x.corretor) }))
    });
  }

  return { NOME_EXEMPLO, normalizarImob, normalizarCorretor, migrarV3, imobPorId, corPorId, vinculo, corretoresDaImob, imobsDoCorretor, padraoVenda, vendasDaImob, vendasDoCorretor, resumoPorNome, resumoCorretor, linhaDoTempo, rotuloMes, podeApagarImob, moverVendas, apagarImob, vincular, desvincular, renomearCorretor };
});
