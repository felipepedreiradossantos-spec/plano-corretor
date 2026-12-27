/* Plano Corretor (versao de demonstracao). HTML + JS puro, dados no localStorage. */
(function () {
  'use strict';
  const C = window.Calc, S = window.Seed;
  const KEY = 'planocorretor.v1', UIKEY = 'planocorretor.ui.v1';

  // ---------- util ----------
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = C.brl;
  const uid = () => 'x' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const numStr = (n) => (n || n === 0 ? String(n).replace('.', ',') : '');
  const pctStr = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
  const fmtData = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const STATUS_EMP = { lancamento: 'Lançamento', em_obra: 'Em obra', pronto: 'Pronto' };
  const STATUS_VENDA = { a_receber: ['A receber', 'aviso'], parcial: ['Recebida em parte', ''], recebida: ['Recebida', 'verde'] };
  const SIST = { price: 'Price', sac: 'SAC' };

  // ---------- armazenamento (todo acesso protegido) ----------
  const memStore = {};
  let storageOk = true;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { storageOk = false; return memStore[k] == null ? null : memStore[k]; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { storageOk = false; memStore[k] = v; } }

  function normalizar(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.empreendimentos) || !Array.isArray(d.vendas) || !d.ajustes || typeof d.ajustes !== 'object') return null;
    const base = S.make(S.hoje()).ajustes;
    const a = Object.assign({}, base, d.ajustes);
    a.rateioPadrao = Object.assign({}, base.rateioPadrao, a.rateioPadrao || {});
    if (!Array.isArray(a.taxas) || !a.taxas.length) a.taxas = base.taxas;
    a.taxas = a.taxas.map((t) => ({ ate: Number(t.ate) || 0, taxa: Number(t.taxa) || 0 })).filter((t) => t.ate > 0);
    if (!Array.isArray(a.corretores)) a.corretores = [];
    a.corretores = a.corretores.map(String).filter(Boolean);
    a.sistema = a.sistema === 'sac' ? 'sac' : 'price';
    const emps = d.empreendimentos.filter((e) => e && typeof e === 'object').map((e) => ({
      id: String(e.id || uid()), construtora: String(e.construtora || ''), nome: String(e.nome || 'Sem nome'), bairro: String(e.bairro || ''), cidade: String(e.cidade || ''),
      status: STATUS_EMP[e.status] ? e.status : 'lancamento', dataTabela: String(e.dataTabela || ''), ato: Number(e.ato) || 0, parcelasMax: Math.max(1, parseInt(e.parcelasMax, 10) || 1),
      condicao: String(e.condicao || ''), fotos: Array.isArray(e.fotos) ? e.fotos.map(String).filter((u) => /^https?:\/\//i.test(u)) : [],
      unidades: (Array.isArray(e.unidades) ? e.unidades : []).filter((u) => u && typeof u === 'object').map((u) => ({ id: String(u.id || uid()), tipologia: String(u.tipologia || ''), m2: Number(u.m2) || 0, preco: Number(u.preco) || 0, avaliacao: Number(u.avaliacao) || 0 }))
    }));
    const vendas = d.vendas.filter((v) => v && typeof v === 'object').map((v) => ({
      id: String(v.id || uid()), cliente: String(v.cliente || ''), empId: String(v.empId || ''), empNome: String(v.empNome || ''), unidade: String(v.unidade || ''),
      valor: Number(v.valor) || 0, pct: Number(v.pct) || 0, corretor: String(v.corretor || ''), captador: String(v.captador || ''),
      rateio: { corretor: Number(v.rateio && v.rateio.corretor) || 0, captador: Number(v.rateio && v.rateio.captador) || 0, imobiliaria: Number(v.rateio && v.rateio.imobiliaria) || 0 },
      data: String(v.data || ''), recebimentos: (Array.isArray(v.recebimentos) ? v.recebimentos : []).map((r) => ({ id: String(r.id || uid()), data: String(r.data || ''), valor: Number(r.valor) || 0 }))
    })).filter((v) => { try { C.ratear(1, v.rateio); return true; } catch (e) { return false; } });
    return { versao: 1, empreendimentos: emps, vendas, ajustes: a };
  }

  let db, ui;
  function carregar() {
    let d = null;
    try { const raw = lsGet(KEY); if (raw) d = normalizar(JSON.parse(raw)); } catch (e) { d = null; }
    db = d || S.make(S.hoje());
    if (!d) salvar();
    let u = {};
    try { const raw = lsGet(UIKEY); if (raw) u = JSON.parse(raw) || {}; } catch (e) { u = {}; }
    ui = Object.assign({ perfil: 'imobiliaria', corretor: '', sim: { empId: '', unitId: '', renda: '', cliente: '' } }, u);
    if (!ui.sim || typeof ui.sim !== 'object') ui.sim = { empId: '', unitId: '', renda: '', cliente: '' };
    ajustarUi();
  }
  function salvar() { try { lsSet(KEY, JSON.stringify(db)); } catch (e) { storageOk = false; } }
  function salvarUi() { try { lsSet(UIKEY, JSON.stringify(ui)); } catch (e) { /* sem persistencia de interface */ } }
  function ajustarUi() {
    if (ui.perfil !== 'corretor') ui.perfil = 'imobiliaria';
    if (!db.ajustes.corretores.includes(ui.corretor)) ui.corretor = db.ajustes.corretores[0] || '';
  }
  const ehImob = () => ui.perfil === 'imobiliaria';
  const hoje = () => S.hoje();
  const emp = (id) => db.empreendimentos.find((e) => e.id === id);

  // ---------- feedback ----------
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
  }
  function abrirSheet(html, centro) {
    $('#sheet').innerHTML = '<div class="sheet-back' + (centro ? ' c' : '') + '" data-act="fechar-fundo"><div class="sheet' + (centro ? ' centro' : '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
    document.body.classList.add('travado');
  }
  function fecharSheet() { $('#sheet').innerHTML = ''; document.body.classList.remove('travado'); }
  let confirmFn = null;
  function confirmar(titulo, texto, rotulo, fn) {
    confirmFn = fn;
    abrirSheet('<h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p><div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn perigo" data-act="confirmar-ok">' + esc(rotulo) + '</button></div>', true);
  }

  // ---------- link do cliente ----------
  function b64enc(o) {
    const bytes = new TextEncoder().encode(JSON.stringify(o)); let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64dec(s) {
    try {
      s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
      const bin = atob(s); const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const o = JSON.parse(new TextDecoder().decode(bytes));
      const n = (x) => Number(x) || 0, t = (x, m) => String(x == null ? '' : x).slice(0, m || 200);
      return { emp: t(o.emp), cons: t(o.cons), bai: t(o.bai), cid: t(o.cid), st: STATUS_EMP[o.st] ? o.st : 'lancamento', un: t(o.un), m2: n(o.m2), dt: t(o.dt, 10), pr: n(o.pr), at: n(o.at), np: Math.max(1, n(o.np)), em: n(o.em), fi: n(o.fi), pf: n(o.pf), sis: o.sis === 'sac' ? 'sac' : 'price', pz: n(o.pz) || 420, tx: n(o.tx), cond: t(o.cond, 600), fotos: (Array.isArray(o.fotos) ? o.fotos : []).map((u) => t(u, 500)).filter((u) => /^https?:\/\//i.test(u)).slice(0, 4), cli: t(o.cli, 40), cor: t(o.cor, 60) };
    } catch (e) { return null; }
  }
  function urlBase() { return location.href.split('#')[0]; }
  function planoDaSim(r) {
    const e = r.emp, u = r.un;
    return { emp: e.nome, cons: e.construtora, bai: e.bairro, cid: e.cidade, st: e.status, un: u.tipologia, m2: u.m2, dt: e.dataTabela, pr: u.preco, at: r.sim.ato, np: r.sim.parcelasEntrada, em: r.sim.entradaMensal, fi: r.sim.financiamento, pf: r.sim.parcelaFin, sis: r.sim.sistema, pz: r.sim.prazo, tx: r.sim.taxaAnual, cond: e.condicao, fotos: (e.fotos || []).slice(0, 4), cli: (ui.sim.cliente || '').trim(), cor: ehImob() ? '' : ui.corretor };
  }
  function textoWhats(p, link) {
    const local = [p.bai, p.cid].filter(Boolean).join(', ');
    return (p.cli ? 'Olá, ' + p.cli + '! ' : 'Olá! ') + 'Segue o plano simulado para você:\n\n*' + p.emp + '*' + (local ? ' (' + local + ')' : '') + '\n' + [p.un, p.m2 ? String(p.m2).replace('.', ',') + ' m²' : ''].filter(Boolean).join(', ') +
      '\n\n• Ato: a partir de ' + brl(p.at) +
      '\n• Entrada: a partir de ' + brl(p.em) + '/mês em ' + p.np + 'x até as chaves, corrigida por IPCA + 1%' +
      '\n• Financiamento: a partir de ' + brl(p.pf) + '/mês (1ª parcela, ' + SIST[p.sis] + ', ' + p.pz + ' meses)' +
      '\n\nSimulação estimada no melhor cenário, sujeita a aprovação de crédito. Subsídio depende da análise do CPF.' +
      '\n\nVeja o plano completo: ' + link;
  }

  // ---------- simulador ----------
  function simAtual() {
    const e = emp(ui.sim.empId) || db.empreendimentos[0];
    if (!e) return null;
    const u = e.unidades.find((x) => x.id === ui.sim.unitId) || e.unidades[0];
    if (!u) return { emp: e, un: null, sim: null };
    const renda = C.parseBRL(ui.sim.renda);
    const a = db.ajustes;
    const tx = C.taxaPorRenda(a.taxas, renda);
    const sim = C.simular({ preco: u.preco, avaliacao: u.avaliacao, ato: e.ato, parcelasEntrada: e.parcelasMax, renda, taxaAnual: tx.taxa, sistema: a.sistema, prazo: a.prazo, pctFin: a.pctFin, pctRenda: a.pctRenda });
    return { emp: e, un: u, sim, faixa: tx, renda };
  }
  function viewSimResultado() {
    const r = simAtual();
    if (!r || !r.un) return '<div class="vazio">Cadastre um empreendimento com ao menos uma unidade para simular.</div>';
    const s = r.sim, a = db.ajustes, dias = C.diasDesde(r.emp.dataTabela, hoje());
    let h = '';
    if (dias > 30) h += '<div class="aviso-box">A tabela deste empreendimento tem ' + dias + ' dias (de ' + fmtData(r.emp.dataTabela) + '). Confira os valores com a construtora antes de enviar ao cliente.</div>';
    h += s.alertas.map((x) => '<div class="alerta ' + x.nivel + '">' + esc(x.texto) + '</div>').join('');
    h += '<div class="destaque"><div class="sub">Entrada mensal, a partir de</div><div class="grande">' + brl(s.entradaMensal) + '/mês</div><div class="sub">em ' + s.parcelasEntrada + 'x até a entrega das chaves, corrigida por IPCA + 1%</div></div>';
    h += '<div class="card">' +
      '<div class="linha"><span>Ato (menor valor), a partir de</span><span class="v">' + brl(s.ato) + '</span></div>' +
      '<div class="linha"><span>Parcela do financiamento, a partir de</span><span class="v">' + brl(s.parcelaFin) + '/mês</span></div>' +
      '<div class="linha"><span>Financiamento, até</span><span class="v">' + brl(s.financiamento) + '</span></div>' +
      '<div class="linha"><span>Preço de tabela</span><span class="v">' + brl(s.preco) + '</span></div>' +
      '<div class="linha"><span>Avaliação do imóvel</span><span class="v">' + brl(s.avaliacao) + '</span></div>' +
      '<p class="nota">1ª parcela no ' + SIST[s.sistema] + ', ' + s.prazo + ' meses, no melhor cenário (cotista FGTS)' + (s.sistema === 'sac' ? ', diminuindo ao longo do prazo' : '') + '. Financiamento limitado a ' + a.pctFin + '% da avaliação e à parcela de até ' + a.pctRenda + '% da renda. Entrada total estimada: ' + brl(s.entradaTotal) + '.</p>' +
      '<p class="nota">Taxa usada: ' + pctStr(s.taxaAnual) + ' a.a.' + (r.faixa && r.faixa.ate ? ' (faixa de renda até ' + brl(r.faixa.ate) + ')' : '') + '. Valor de referência editável em Ajustes: confira as taxas atuais no site da Caixa/gov.br.</p>' +
      '<p class="nota"><b>Subsídio depende da análise do CPF</b> e não entra nesta conta.</p>' +
      '<p class="nota">Simulação estimada, sujeita a aprovação de crédito.</p></div>';
    h += '<button class="btn verde bloco" data-act="sim-link"' + (s.financiamento > 0 || s.renda > 0 ? '' : ' disabled') + '>Gerar link do cliente</button>';
    return h;
  }

  function optsUnidades(e, sel) {
    return e.unidades.map((u) => '<option value="' + esc(u.id) + '"' + (u.id === sel ? ' selected' : '') + '>' + esc(u.tipologia + ' · ' + String(u.m2).replace('.', ',') + ' m² · ' + brl(u.preco)) + '</option>').join('');
  }
  function viewSim() {
    if (!db.empreendimentos.length) return '<div class="cab"><h1>Simulador</h1></div><div class="vazio">Nenhum empreendimento cadastrado. ' + (ehImob() ? 'Cadastre em Empreendimentos.' : 'Peça à imobiliária para cadastrar.') + '</div>';
    const e = emp(ui.sim.empId) || db.empreendimentos[0];
    ui.sim.empId = e.id;
    if (!e.unidades.find((u) => u.id === ui.sim.unitId)) ui.sim.unitId = e.unidades[0] ? e.unidades[0].id : '';
    return '<div class="cab"><h1>Simulador</h1></div>' +
      '<div class="card"><label for="s-emp" style="margin-top:0">Empreendimento</label><select id="s-emp" data-sim="emp">' +
      db.empreendimentos.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === e.id ? ' selected' : '') + '>' + esc(x.nome + ' (' + x.bairro + ')') + '</option>').join('') + '</select>' +
      '<label for="s-un">Unidade</label><select id="s-un" data-sim="unit">' + optsUnidades(e, ui.sim.unitId) + '</select>' +
      '<label for="s-renda">Renda familiar mensal (R$)</label><input id="s-renda" data-sim="renda" inputmode="decimal" autocomplete="off" placeholder="Ex.: 6.500,00" value="' + esc(ui.sim.renda) + '">' +
      '<label for="s-cli">Nome ou apelido do cliente (opcional, aparece no link)</label><input id="s-cli" data-sim="cliente" autocomplete="off" maxlength="40" placeholder="Ex.: Maria" value="' + esc(ui.sim.cliente) + '"></div>' +
      '<div id="sim-res">' + viewSimResultado() + '</div>';
  }

  // ---------- empreendimentos ----------
  function chipsEmp(e) {
    const dias = C.diasDesde(e.dataTabela, hoje());
    return '<div class="chips"><span class="chip">' + esc(STATUS_EMP[e.status]) + '</span>' +
      '<span class="chip' + (dias > 30 ? ' aviso' : ' cinza') + '">Tabela de ' + esc(fmtData(e.dataTabela)) + (dias > 30 ? ' · ' + dias + ' dias, desatualizada' : '') + '</span></div>';
  }
  function viewEmpLista() {
    const novo = ehImob() ? '<button class="btn peq" data-act="emp-novo">+ Novo</button>' : '';
    let h = '<div class="cab"><h1>Empreendimentos</h1>' + novo + '</div>';
    if (!ehImob()) h += '<p class="sub">Tabelas cadastradas pela imobiliária. Toque num empreendimento para ver as unidades e simular.</p>';
    if (!db.empreendimentos.length) h += '<div class="vazio">Nenhum empreendimento ainda.' + (ehImob() ? ' Toque em "+ Novo".' : '') + '</div>';
    h += db.empreendimentos.map((e) => {
      const min = e.unidades.reduce((m, u) => (u.preco && (!m || u.preco < m) ? u.preco : m), 0);
      return '<div class="card clic" data-act="emp-ver" data-id="' + esc(e.id) + '"><h2>' + esc(e.nome) + '</h2><div class="sub">' + esc(e.construtora) + ' · ' + esc([e.bairro, e.cidade].filter(Boolean).join(', ')) + '</div>' + chipsEmp(e) +
        '<div class="linha"><span class="sub">' + e.unidades.length + ' tipologia(s)</span><span class="v">' + (min ? 'a partir de ' + brl(min) : '') + '</span></div></div>';
    }).join('');
    return h;
  }
  function viewEmpDetalhe(id) {
    const e = emp(id);
    if (!e) return '<div class="vazio">Empreendimento não encontrado. <a href="#/emp">Voltar</a></div>';
    let h = '<div class="cab"><a href="#/emp" class="linkbtn">‹ Empreendimentos</a></div>' +
      '<div class="card"><h1>' + esc(e.nome) + '</h1><div class="sub">' + esc(e.construtora) + ' · ' + esc([e.bairro, e.cidade].filter(Boolean).join(', ')) + '</div>' + chipsEmp(e);
    const dias = C.diasDesde(e.dataTabela, hoje());
    if (dias > 30) h += '<div class="aviso-box">Tabela com mais de 30 dias. Confira os valores com a construtora antes de usar.</div>';
    h += '<div class="linha"><span>Ato mínimo</span><span class="v">' + brl(e.ato) + '</span></div>' +
      '<div class="linha"><span>Entrada em até</span><span class="v">' + e.parcelasMax + ' parcelas</span></div>' +
      (e.condicao ? '<p class="nota"><b>Condição da propaganda da construtora:</b> ' + esc(e.condicao) + '</p>' : '') + '</div>' +
      '<div class="card"><h2>Unidades</h2><table class="tab"><thead><tr><th>Tipologia</th><th class="d">Preço</th><th class="d">Avaliação</th></tr></thead><tbody>' +
      e.unidades.map((u) => '<tr><td>' + esc(u.tipologia) + '<div class="mini">' + esc(String(u.m2).replace('.', ',')) + ' m²</div></td><td class="d">' + brl(u.preco) + '</td><td class="d">' + brl(u.avaliacao) + '</td></tr>').join('') + '</tbody></table></div>';
    h += '<div class="acoes"><a class="btn" href="#/sim/' + esc(e.id) + '">Simular</a>' + (ehImob() ? '<button class="btn sec" data-act="emp-editar" data-id="' + esc(e.id) + '">Editar</button><button class="btn perigo" data-act="emp-apagar" data-id="' + esc(e.id) + '">Apagar</button>' : '') + '</div>';
    return h;
  }
  function unRow(u) {
    u = u || {};
    return '<div class="un-row" data-uid="' + esc(u.id || '') + '"><label>Tipologia (ex.: 2 quartos)</label><input class="u-tip" value="' + esc(u.tipologia || '') + '" maxlength="60">' +
      '<div class="grade3"><div><label>m²</label><input class="u-m2" inputmode="decimal" value="' + esc(numStr(u.m2)) + '"></div><div><label>Preço de tabela</label><input class="u-preco" inputmode="decimal" value="' + esc(numStr(u.preco)) + '"></div><div><label>Avaliação</label><input class="u-aval" inputmode="decimal" value="' + esc(numStr(u.avaliacao)) + '"></div></div>' +
      '<div style="margin-top:8px"><button type="button" class="btn perigo peq" data-act="un-del">Remover unidade</button></div></div>';
  }
  function sheetEmp(id) {
    const e = id ? emp(id) : null;
    const v = e || { construtora: '', nome: '', bairro: '', cidade: 'Salvador', status: 'lancamento', dataTabela: hoje(), ato: '', parcelasMax: 60, condicao: '', fotos: [], unidades: [{}] };
    abrirSheet('<h2>' + (e ? 'Editar empreendimento' : 'Novo empreendimento') + '</h2><div id="f-erro"></div>' +
      '<label>Construtora</label><input id="f-cons" value="' + esc(v.construtora) + '" maxlength="60">' +
      '<label>Nome do empreendimento</label><input id="f-nome" value="' + esc(v.nome) + '" maxlength="80">' +
      '<div class="grade2"><div><label>Bairro</label><input id="f-bai" value="' + esc(v.bairro) + '" maxlength="60"></div><div><label>Cidade</label><input id="f-cid" value="' + esc(v.cidade) + '" maxlength="60"></div></div>' +
      '<div class="grade2"><div><label>Status</label><select id="f-st">' + Object.keys(STATUS_EMP).map((k) => '<option value="' + k + '"' + (v.status === k ? ' selected' : '') + '>' + STATUS_EMP[k] + '</option>').join('') + '</select></div>' +
      '<div><label>Data da tabela</label><input id="f-dt" type="date" value="' + esc(v.dataTabela) + '"></div></div>' +
      '<div class="grade2"><div><label>Ato mínimo (R$)</label><input id="f-ato" inputmode="decimal" value="' + esc(numStr(v.ato)) + '"></div><div><label>Máx. de parcelas da entrada</label><input id="f-parc" inputmode="numeric" value="' + esc(v.parcelasMax) + '"></div></div>' +
      '<label>Condição da propaganda da construtora (texto)</label><textarea id="f-cond" maxlength="600">' + esc(v.condicao) + '</textarea>' +
      '<label>Fotos (um link http/https por linha, opcional)</label><textarea id="f-fotos" placeholder="https://...">' + esc((v.fotos || []).join('\n')) + '</textarea>' +
      '<h3 style="margin-top:14px">Unidades / tipologias</h3><div id="f-un">' + v.unidades.map(unRow).join('') + '</div>' +
      '<button type="button" class="btn sec peq" data-act="un-add">+ Adicionar unidade</button>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="emp-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>');
  }
  function salvarEmp(id) {
    const val = (s) => $(s).value.trim();
    const unidades = $$('#f-un .un-row').map((r) => ({ id: r.dataset.uid || uid(), tipologia: $('.u-tip', r).value.trim(), m2: C.parseBRL($('.u-m2', r).value), preco: C.parseBRL($('.u-preco', r).value), avaliacao: C.parseBRL($('.u-aval', r).value) })).filter((u) => u.tipologia || u.preco);
    const erro = (m) => { $('#f-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('.sheet').scrollTop = 0; };
    if (!val('#f-nome')) return erro('Informe o nome do empreendimento.');
    if (!val('#f-dt')) return erro('Informe a data da tabela.');
    if (!unidades.length) return erro('Cadastre ao menos uma unidade.');
    if (unidades.some((u) => !(u.preco > 0) || !(u.avaliacao > 0))) return erro('Cada unidade precisa de preço e avaliação maiores que zero.');
    const parc = parseInt(val('#f-parc'), 10);
    if (!(parc >= 1 && parc <= 360)) return erro('O número de parcelas da entrada deve estar entre 1 e 360.');
    const obj = { id: id || uid(), construtora: val('#f-cons'), nome: val('#f-nome'), bairro: val('#f-bai'), cidade: val('#f-cid'), status: $('#f-st').value, dataTabela: val('#f-dt'), ato: C.parseBRL($('#f-ato').value), parcelasMax: parc, condicao: val('#f-cond'), fotos: $('#f-fotos').value.split('\n').map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x)).slice(0, 6), unidades: unidades.map((u) => ({ id: u.id, tipologia: u.tipologia || 'Unidade', m2: u.m2, preco: u.preco, avaliacao: u.avaliacao })) };
    const i = db.empreendimentos.findIndex((x) => x.id === obj.id);
    if (i >= 0) db.empreendimentos[i] = obj; else db.empreendimentos.push(obj);
    salvar(); fecharSheet(); render(); toast('Empreendimento salvo.');
  }

  // ---------- comissoes ----------
  const mesAtual = () => hoje().slice(0, 7);
  function vendasVisiveis() {
    return ehImob() ? db.vendas : db.vendas.filter((v) => v.corretor === ui.corretor || v.captador === ui.corretor);
  }
  function viewCom() {
    const p = C.painel(db.vendas, mesAtual());
    let h = '<div class="cab"><h1>Comissões</h1><button class="btn peq" data-act="venda-nova">+ Registrar venda</button></div>' +
      '<p class="sub">Somente registro de controle. O sistema não movimenta dinheiro.</p>';
    if (ehImob()) {
      h += '<div class="num"><div class="card"><div class="rot">Total a receber</div><div class="val">' + brl(p.totais.aReceber) + '</div></div><div class="card"><div class="rot">Recebido no mês</div><div class="val">' + brl(p.totais.recebidoMes) + '</div></div></div>';
      h += '<div class="card"><h2>Por corretor</h2>' + (p.porPessoa.length ? '<table class="tab"><thead><tr><th>Nome</th><th class="d">A receber</th><th class="d">Recebido no mês</th></tr></thead><tbody>' +
        p.porPessoa.map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="d">' + brl(x.aReceber) + '</td><td class="d">' + brl(x.recebidoMes) + '</td></tr>').join('') + '</tbody></table>' : '<div class="vazio">Sem vendas.</div>') + '</div>';
    } else {
      const eu = p.porPessoa.find((x) => x.nome === ui.corretor) || { aReceber: 0, recebidoMes: 0 };
      h += '<div class="num"><div class="card"><div class="rot">Meu a receber</div><div class="val">' + brl(eu.aReceber) + '</div></div><div class="card"><div class="rot">Recebi no mês</div><div class="val">' + brl(eu.recebidoMes) + '</div></div></div>';
    }
    const vs = vendasVisiveis().slice().sort((a, b) => String(b.data).localeCompare(String(a.data)));
    h += '<h2 style="margin:6px 0 8px">Vendas registradas</h2>';
    if (!vs.length) h += '<div class="vazio">Nenhuma venda registrada.</div>';
    h += vs.map((v) => {
      const total = C.comissaoTotal(v.valor, v.pct), st = STATUS_VENDA[C.statusVenda(v)];
      return '<div class="card clic" data-act="venda-ver" data-id="' + esc(v.id) + '"><div style="display:flex;justify-content:space-between;gap:8px"><h2>' + esc(v.cliente || 'Cliente') + '</h2><span class="chip ' + st[1] + '">' + st[0] + '</span></div>' +
        '<div class="sub">' + esc(v.empNome) + (v.unidade ? ' · ' + esc(v.unidade) : '') + '</div>' +
        '<div class="linha"><span class="sub">Venda ' + esc(fmtData(v.data)) + ' · ' + esc(v.corretor) + '</span><span class="v">' + brl(total) + '</span></div>' +
        '<div class="mini">Recebido ' + brl(C.totalRecebido(v)) + ' de ' + brl(total) + ' (comissão de ' + pctStr(v.pct) + ' sobre ' + brl(v.valor) + ')</div></div>';
    }).join('');
    return h;
  }
  function sheetVendaVer(id) {
    const v = db.vendas.find((x) => x.id === id); if (!v) return;
    const total = C.comissaoTotal(v.valor, v.pct), rec = C.totalRecebido(v), saldo = Math.max(0, C.r2(total - rec)), st = STATUS_VENDA[C.statusVenda(v)];
    const partes = C.ratear(total, v.rateio);
    abrirSheet('<h2>' + esc(v.cliente || 'Cliente') + ' <span class="chip ' + st[1] + '">' + st[0] + '</span></h2><div class="sub">' + esc(v.empNome) + (v.unidade ? ' · ' + esc(v.unidade) : '') + ' · venda em ' + esc(fmtData(v.data)) + '</div>' +
      '<div class="card" style="margin-top:10px"><div class="linha"><span>Valor da venda</span><span class="v">' + brl(v.valor) + '</span></div><div class="linha"><span>Comissão (' + pctStr(v.pct) + ')</span><span class="v">' + brl(total) + '</span></div>' +
      '<div class="linha"><span>' + esc(v.corretor || 'Corretor') + ' (' + pctStr(v.rateio.corretor) + ')</span><span class="v">' + brl(partes.corretor) + '</span></div>' +
      (v.rateio.captador > 0 ? '<div class="linha"><span>Captador' + (v.captador ? ': ' + esc(v.captador) : '') + ' (' + pctStr(v.rateio.captador) + ')</span><span class="v">' + brl(partes.captador) + '</span></div>' : '') +
      '<div class="linha"><span>Imobiliária (' + pctStr(v.rateio.imobiliaria) + ')</span><span class="v">' + brl(partes.imobiliaria) + '</span></div></div>' +
      '<div class="card"><h2>Recebimentos</h2><p class="sub">Recebido ' + brl(rec) + ' · falta ' + brl(saldo) + '</p>' +
      (v.recebimentos.length ? v.recebimentos.map((r) => '<div class="linha"><span>' + esc(fmtData(r.data)) + '</span><span class="v">' + brl(r.valor) + ' <button class="linkbtn mini" data-act="rec-del" data-id="' + esc(v.id) + '" data-rid="' + esc(r.id) + '">remover</button></span></div>').join('') : '<p class="mini">Nenhum recebimento registrado.</p>') +
      '<div class="grade2"><div><label>Data</label><input id="r-data" type="date" value="' + hoje() + '"></div><div><label>Valor (R$)</label><input id="r-val" inputmode="decimal" value="' + esc(saldo > 0 ? numStr(saldo) : '') + '"></div></div><div id="r-erro"></div>' +
      '<button class="btn verde bloco" style="margin-top:10px" data-act="rec-add" data-id="' + esc(v.id) + '">Registrar recebimento</button></div>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Fechar</button><button class="btn sec" data-act="venda-editar" data-id="' + esc(v.id) + '">Editar</button><button class="btn perigo" data-act="venda-apagar" data-id="' + esc(v.id) + '">Apagar</button></div>');
  }
  function opcoesPessoas(sel, vazio) {
    return (vazio ? '<option value="">' + esc(vazio) + '</option>' : '') + db.ajustes.corretores.map((n) => '<option' + (n === sel ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
  }
  function sheetVenda(id) {
    const a = db.ajustes, e0 = id ? db.vendas.find((x) => x.id === id) : null;
    const v = e0 || { cliente: '', empId: db.empreendimentos[0] ? db.empreendimentos[0].id : '', empNome: '', unidade: '', valor: '', pct: a.comissaoPadrao, corretor: ehImob() ? (a.corretores[0] || '') : ui.corretor, captador: '', rateio: Object.assign({}, a.rateioPadrao), data: hoje() };
    const em = emp(v.empId);
    abrirSheet('<h2>' + (e0 ? 'Editar venda' : 'Registrar venda') + '</h2><div id="v-erro"></div>' +
      '<label>Cliente (apelido, sem CPF nem telefone)</label><input id="v-cli" maxlength="40" value="' + esc(v.cliente) + '" placeholder="Ex.: Casal Silva">' +
      '<label>Empreendimento</label><select id="v-emp"><option value="">Outro (não listado)</option>' + db.empreendimentos.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === v.empId ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('') + '</select>' +
      '<div id="v-outro" ' + (em ? 'hidden' : '') + '><label>Nome do empreendimento</label><input id="v-empnome" maxlength="80" value="' + esc(v.empNome) + '"></div>' +
      '<label>Unidade da tabela (preenche valor e descrição)</label><select id="v-un">' + (em ? '<option value="">Escolher...</option>' + optsUnidades(em, '') : '<option value="">Sem tabela</option>') + '</select>' +
      '<label>Descrição da unidade</label><input id="v-undesc" maxlength="80" value="' + esc(v.unidade) + '">' +
      '<div class="grade2"><div><label>Valor da venda (R$)</label><input id="v-valor" inputmode="decimal" value="' + esc(numStr(v.valor)) + '"></div><div><label>Comissão (%)</label><input id="v-pct" inputmode="decimal" value="' + esc(numStr(v.pct)) + '"></div></div>' +
      '<div class="grade2"><div><label>Corretor</label><select id="v-cor">' + opcoesPessoas(v.corretor) + '</select></div><div><label>Captador (opcional)</label><select id="v-cap">' + opcoesPessoas(v.captador, 'Ninguém') + '</select></div></div>' +
      '<label>Data da venda</label><input id="v-data" type="date" value="' + esc(v.data) + '">' +
      '<h3 style="margin-top:14px">Rateio da comissão (%)</h3><div class="grade3"><div><label>Corretor</label><input id="v-rc" inputmode="decimal" value="' + esc(numStr(v.rateio.corretor)) + '"></div><div><label>Captador</label><input id="v-rp" inputmode="decimal" value="' + esc(numStr(v.rateio.captador)) + '"></div><div><label>Imobiliária</label><input id="v-ri" inputmode="decimal" value="' + esc(numStr(v.rateio.imobiliaria)) + '"></div></div>' +
      '<p class="nota" id="v-soma"></p><p class="nota">Sem captador, a parte do captador fica com a imobiliária.</p>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="venda-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>');
    atualizarSoma();
  }
  function atualizarSoma() {
    const el = $('#v-soma'); if (!el) return;
    const s = ['#v-rc', '#v-rp', '#v-ri'].reduce((t, q) => t + C.parseBRL($(q).value), 0);
    const ok = Math.abs(s - 100) < 0.001;
    el.innerHTML = 'Soma do rateio: <b style="color:' + (ok ? 'var(--green-ink)' : 'var(--danger)') + '">' + pctStr(s) + '</b>' + (ok ? '' : ' (precisa ser 100%)');
  }
  function salvarVenda(id) {
    const erro = (m) => { $('#v-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('.sheet').scrollTop = 0; };
    const empId = $('#v-emp').value, e = emp(empId);
    const v = { id: id || uid(), cliente: $('#v-cli').value.trim(), empId, empNome: e ? e.nome : $('#v-empnome').value.trim(), unidade: $('#v-undesc').value.trim(), valor: C.parseBRL($('#v-valor').value), pct: C.parseBRL($('#v-pct').value), corretor: $('#v-cor').value, captador: $('#v-cap').value, data: $('#v-data').value, rateio: { corretor: C.parseBRL($('#v-rc').value), captador: C.parseBRL($('#v-rp').value), imobiliaria: C.parseBRL($('#v-ri').value) }, recebimentos: [] };
    if (!v.cliente) return erro('Informe o apelido do cliente.');
    if (!v.empNome) return erro('Informe o empreendimento.');
    if (!(v.valor > 0)) return erro('Informe o valor da venda.');
    if (!(v.pct > 0 && v.pct <= 100)) return erro('A comissão deve estar entre 0 e 100%.');
    if (!v.corretor) return erro('Escolha o corretor (cadastre em Ajustes).');
    if (!v.data) return erro('Informe a data da venda.');
    try { C.ratear(1, v.rateio); } catch (err) { return erro(err.message); }
    const i = db.vendas.findIndex((x) => x.id === v.id);
    if (i >= 0) { v.recebimentos = db.vendas[i].recebimentos; db.vendas[i] = v; } else db.vendas.push(v);
    salvar(); fecharSheet(); render(); toast('Venda salva.');
  }

  // ---------- ajustes ----------
  function txRow(t) {
    t = t || {};
    return '<div class="tx-row grade3" style="align-items:end;margin-bottom:6px"><div><label>Renda até (R$)</label><input class="t-ate" inputmode="decimal" value="' + esc(numStr(t.ate)) + '"></div><div><label>Taxa (% a.a.)</label><input class="t-taxa" inputmode="decimal" value="' + esc(numStr(t.taxa)) + '"></div><div><button type="button" class="btn perigo peq bloco" data-act="tx-del">Remover</button></div></div>';
  }
  function viewAjustes() {
    const a = db.ajustes;
    let h = '<div class="cab"><h1>Ajustes</h1></div><div id="aj-erro"></div>' +
      '<div class="card"><h2>Juros por faixa de renda</h2><p class="sub">Valores de referência que você pode editar. Confira as taxas atuais no site da Caixa/gov.br.</p><div id="tx-lista">' + a.taxas.map(txRow).join('') + '</div><button class="btn sec peq" data-act="tx-add">+ Faixa</button></div>' +
      '<div class="card"><h2>Financiamento</h2><label style="margin-top:6px">Sistema de amortização</label><select id="a-sis"><option value="price"' + (a.sistema === 'price' ? ' selected' : '') + '>Price (parcela fixa)</option><option value="sac"' + (a.sistema === 'sac' ? ' selected' : '') + '>SAC (parcela decrescente)</option></select>' +
      '<div class="grade3"><div><label>Prazo (meses)</label><input id="a-prazo" inputmode="numeric" value="' + esc(a.prazo) + '"></div><div><label>% da avaliação</label><input id="a-fin" inputmode="decimal" value="' + esc(numStr(a.pctFin)) + '"></div><div><label>% da renda</label><input id="a-renda" inputmode="decimal" value="' + esc(numStr(a.pctRenda)) + '"></div></div></div>';
    if (ehImob()) {
      h += '<div class="card"><h2>Comissão padrão</h2><label style="margin-top:6px">Nome da imobiliária</label><input id="a-imob" maxlength="60" value="' + esc(a.imobiliaria) + '">' +
        '<div class="grade2"><div><label>Comissão (%)</label><input id="a-com" inputmode="decimal" value="' + esc(numStr(a.comissaoPadrao)) + '"></div><div></div></div>' +
        '<div class="grade3"><div><label>Corretor %</label><input id="a-rc" inputmode="decimal" value="' + esc(numStr(a.rateioPadrao.corretor)) + '"></div><div><label>Captador %</label><input id="a-rp" inputmode="decimal" value="' + esc(numStr(a.rateioPadrao.captador)) + '"></div><div><label>Imobiliária %</label><input id="a-ri" inputmode="decimal" value="' + esc(numStr(a.rateioPadrao.imobiliaria)) + '"></div></div></div>';
    }
    h += '<button class="btn bloco" data-act="aj-salvar">Salvar ajustes</button>';
    if (ehImob()) {
      h += '<div class="card" style="margin-top:12px"><h2>Corretores</h2>' + (a.corretores.map((n) => '<div class="linha"><span>' + esc(n) + '</span><button class="linkbtn" data-act="cor-del" data-nome="' + esc(n) + '">remover</button></div>').join('') || '<p class="sub">Nenhum corretor.</p>') +
        '<div class="grade2" style="grid-template-columns:1fr auto;align-items:end"><div><label>Novo corretor</label><input id="a-novo" maxlength="60" placeholder="Nome"></div><button class="btn sec" data-act="cor-add">Adicionar</button></div></div>';
    }
    h += '<div class="card"><h2>Dados e backup</h2><p class="sub">Os dados ficam só neste navegador. Exporte um backup para guardar ou levar para outro aparelho.</p>' + (storageOk ? '' : '<div class="alerta atencao">Este navegador não deixou salvar os dados. Eles valem só enquanto a página estiver aberta.</div>') +
      '<div class="acoes"><button class="btn sec" data-act="exportar">Exportar JSON</button><label class="btn sec" style="margin:0" for="imp">Importar JSON</label><input id="imp" type="file" accept="application/json,.json" hidden></div>' +
      '<div class="acoes"><button class="btn perigo" data-act="restaurar">Restaurar dados de exemplo</button></div></div>';
    return h;
  }
  function salvarAjustes() {
    const a = db.ajustes, erro = (m) => { $('#aj-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; window.scrollTo(0, 0); };
    const taxas = $$('#tx-lista .tx-row').map((r) => ({ ate: C.parseBRL($('.t-ate', r).value), taxa: C.parseBRL($('.t-taxa', r).value) })).filter((t) => t.ate > 0);
    if (!taxas.length) return erro('Mantenha ao menos uma faixa de renda.');
    if (taxas.some((t) => t.taxa < 0 || t.taxa > 30)) return erro('A taxa deve ficar entre 0 e 30% ao ano.');
    const prazo = parseInt($('#a-prazo').value, 10), pf = C.parseBRL($('#a-fin').value), pr = C.parseBRL($('#a-renda').value);
    if (!(prazo >= 12 && prazo <= 480)) return erro('O prazo deve ficar entre 12 e 480 meses.');
    if (!(pf > 0 && pf <= 100) || !(pr > 0 && pr <= 100)) return erro('Os percentuais devem ficar entre 0 e 100.');
    let rateio = null, com = a.comissaoPadrao;
    if (ehImob()) {
      rateio = { corretor: C.parseBRL($('#a-rc').value), captador: C.parseBRL($('#a-rp').value), imobiliaria: C.parseBRL($('#a-ri').value) };
      try { C.ratear(1, rateio); } catch (e) { return erro('O rateio padrão precisa somar 100%.'); }
      com = C.parseBRL($('#a-com').value);
      if (!(com > 0 && com <= 100)) return erro('A comissão padrão deve estar entre 0 e 100%.');
    }
    taxas.sort((x, y) => x.ate - y.ate);
    Object.assign(a, { taxas, sistema: $('#a-sis').value === 'sac' ? 'sac' : 'price', prazo, pctFin: pf, pctRenda: pr });
    if (ehImob()) Object.assign(a, { rateioPadrao: rateio, comissaoPadrao: com, imobiliaria: $('#a-imob').value.trim() });
    salvar(); render(); toast('Ajustes salvos.');
  }
  function exportar() {
    const o = Object.assign({ app: 'plano-corretor', exportadoEm: new Date().toISOString() }, db);
    try {
      const blob = new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'plano-corretor-backup-' + hoje() + '.json'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast('Backup gerado.');
    } catch (e) { toast('Não foi possível gerar o arquivo neste navegador.'); }
  }
  function importar(file) {
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      let d = null;
      try { d = normalizar(JSON.parse(String(rd.result))); } catch (e) { d = null; }
      if (!d) { toast('Arquivo inválido: não parece um backup do Plano Corretor.'); return; }
      confirmar('Importar backup?', 'Isso substitui os dados atuais (' + d.empreendimentos.length + ' empreendimentos, ' + d.vendas.length + ' vendas do arquivo). Exporte antes se quiser guardar os atuais.', 'Importar', () => { db = d; ajustarUi(); salvar(); salvarUi(); fecharSheet(); render(); toast('Backup importado.'); });
    };
    rd.onerror = () => toast('Não consegui ler o arquivo.');
    rd.readAsText(file);
  }

  // ---------- pagina do cliente ----------
  const BANNER = '<svg viewBox="0 0 400 96" role="img" aria-label="Ilustração de prédios" preserveAspectRatio="xMidYMid slice"><rect width="400" height="96" fill="#1f3a5f"/><g fill="#2c4d7a"><rect x="30" y="30" width="46" height="66"/><rect x="96" y="14" width="56" height="82"/><rect x="172" y="38" width="42" height="58"/><rect x="236" y="20" width="60" height="76"/><rect x="316" y="42" width="48" height="54"/></g><g fill="#4f8a6b" opacity=".85"><rect x="0" y="86" width="400" height="10"/></g><g fill="#3b6190"><rect x="40" y="42" width="8" height="8"/><rect x="58" y="42" width="8" height="8"/><rect x="40" y="60" width="8" height="8"/><rect x="58" y="60" width="8" height="8"/><rect x="108" y="28" width="8" height="8"/><rect x="128" y="28" width="8" height="8"/><rect x="108" y="48" width="8" height="8"/><rect x="128" y="48" width="8" height="8"/><rect x="108" y="68" width="8" height="8"/><rect x="128" y="68" width="8" height="8"/><rect x="250" y="34" width="8" height="8"/><rect x="274" y="34" width="8" height="8"/><rect x="250" y="56" width="8" height="8"/><rect x="274" y="56" width="8" height="8"/></g></svg>';
  function viewCliente(payload) {
    const p = b64dec(payload);
    if (!p || !p.emp) return '<div class="vazio">Este link não é válido ou foi cortado ao ser copiado. Peça um novo ao seu corretor.</div>';
    const link = urlBase() + '#/p/' + payload, local = [p.bai, p.cid].filter(Boolean).join(', ');
    const dias = p.dt ? C.diasDesde(p.dt, hoje()) : 0;
    return '<div class="cli-banner">' + BANNER + '</div><div class="cli-corpo">' +
      '<div style="font-size:.8rem;text-transform:uppercase;letter-spacing:.06em;color:var(--green-ink);font-weight:600">Plano de pagamento' + (p.cli ? ' para ' + esc(p.cli) : '') + '</div>' +
      '<h1 style="margin-top:4px">' + esc(p.emp) + '</h1><div class="sub">' + esc(p.cons) + (local ? ' · ' + esc(local) : '') + '</div>' +
      '<div class="chips"><span class="chip">' + esc(STATUS_EMP[p.st]) + '</span></div>' +
      (p.fotos.length ? '<div class="fotos">' + p.fotos.map((u) => '<img src="' + esc(u) + '" alt="Foto do empreendimento" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">').join('') + '</div>' : '') +
      '<div class="linha"><span>Unidade</span><span class="v">' + esc(p.un) + (p.m2 ? ' · ' + esc(String(p.m2).replace('.', ',')) + ' m²' : '') + '</span></div>' +
      '<div class="destaque plano" style="margin-top:12px"><div class="sub">Entrada mensal, a partir de</div><div class="grande">' + brl(p.em) + '/mês</div><div class="sub">em ' + p.np + 'x até as chaves, corrigida por IPCA + 1%</div></div>' +
      '<div class="linha"><span>Ato, a partir de</span><span class="v">' + brl(p.at) + '</span></div>' +
      '<div class="linha"><span>Parcela do financiamento, a partir de</span><span class="v">' + brl(p.pf) + '/mês</span></div>' +
      '<div class="linha"><span>Financiamento, até</span><span class="v">' + brl(p.fi) + '</span></div>' +
      '<div class="linha"><span>Preço de tabela</span><span class="v">' + brl(p.pr) + '</span></div>' +
      '<p class="nota">1ª parcela no ' + SIST[p.sis] + ', ' + p.pz + ' meses, no melhor cenário (cotista FGTS). Subsídio depende da análise do CPF e não está nesta conta.</p>' +
      (p.cond ? '<p class="nota"><b>Condição da propaganda da construtora:</b> ' + esc(p.cond) + '</p>' : '') +
      (p.dt ? '<p class="nota">Tabela de ' + esc(fmtData(p.dt)) + (dias > 30 ? ' (pode ter mudado, confirme com seu corretor)' : '') + '.</p>' : '') +
      '<p class="nota"><b>Simulação estimada, sujeita a aprovação de crédito.</b></p>' +
      (p.cor ? '<p class="nota">Atendimento: ' + esc(p.cor) + '</p>' : '') + '</div>' +
      '<div class="acoes"><a class="btn verde" target="_blank" rel="noopener" href="https://wa.me/?text=' + encodeURIComponent(textoWhats(p, link)) + '">Enviar no WhatsApp</a><button class="btn sec" data-act="copiar-link" data-link="' + esc(link) + '">Copiar link</button></div>' +
      '<p class="nota" style="text-align:center"><a href="#/sim" class="linkbtn">Abrir o Plano Corretor</a></p>';
  }

  // ---------- topo, nav, roteamento ----------
  const ICONS = {
    emp: '<svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6M9 11h.01M15 11h.01"/></svg>',
    sim: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/></svg>',
    com: '<svg viewBox="0 0 24 24"><path d="M4 19V9M10 19V5M16 19v-8M22 19H2"/></svg>',
    aj: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>'
  };
  function renderTopo() {
    $('#topo').className = 'topo';
    $('#topo').innerHTML = '<div class="topo-l1"><span class="marca">Plano Corretor</span><div class="perfil" role="group" aria-label="Perfil"><button data-act="perfil" data-p="imobiliaria" aria-pressed="' + ehImob() + '">Imobiliária</button><button data-act="perfil" data-p="corretor" aria-pressed="' + !ehImob() + '">Corretor</button></div></div>' +
      (ehImob() ? '' : '<div class="quem"><span>Você é</span><select id="quem" aria-label="Corretor">' + opcoesPessoas(ui.corretor) + '</select></div>');
  }
  function renderNav(r) {
    const itens = [['emp', 'Empreendimentos', '#/emp'], ['sim', 'Simulador', '#/sim'], ['com', 'Comissões', '#/com'], ['aj', 'Ajustes', '#/ajustes']];
    $('#nav').innerHTML = itens.map((i) => '<a href="' + i[2] + '"' + (r.nome === i[0] || (r.nome === 'ajustes' && i[0] === 'aj') ? ' aria-current="page"' : '') + '>' + ICONS[i[0]] + i[1] + '</a>').join('');
  }
  function parseRota() {
    const h = location.hash.replace(/^#\/?/, '').split('/');
    const n = h[0] || 'emp';
    if (n === 'p') return { nome: 'p', arg: h.slice(1).join('/') };
    if (n === 'sim' || n === 'com' || n === 'ajustes') return { nome: n, arg: h[1] };
    return { nome: 'emp', arg: h[1] };
  }
  let ultimaRota = '';
  function render() {
    const r = parseRota();
    const cli = r.nome === 'p';
    document.body.classList.toggle('cliente', cli);
    $('#topo').hidden = cli; $('#nav').hidden = cli;
    if (!cli) { renderTopo(); renderNav(r); }
    let h = '';
    if (r.nome === 'p') h = viewCliente(r.arg);
    else if (r.nome === 'sim') { if (r.arg && emp(r.arg) && ui.sim.empId !== r.arg) { ui.sim.empId = r.arg; ui.sim.unitId = ''; } h = viewSim(); }
    else if (r.nome === 'com') h = viewCom();
    else if (r.nome === 'ajustes') h = viewAjustes();
    else h = r.arg ? viewEmpDetalhe(r.arg) : viewEmpLista();
    $('#app').innerHTML = h;
    const chave = location.hash;
    if (chave !== ultimaRota) { window.scrollTo(0, 0); ultimaRota = chave; }
  }
  function copiar(txt) {
    const ok = () => toast('Link copiado.');
    const fallback = () => { const t = document.createElement('textarea'); t.value = txt; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch (e) { toast('Copie manualmente pela barra de endereço.'); } t.remove(); };
    try { if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(txt).then(ok, fallback); else fallback(); } catch (e) { fallback(); }
  }

  // ---------- eventos ----------
  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act, id = el.dataset.id;
    if (act === 'fechar-fundo') { if (ev.target === el) fecharSheet(); return; }
    switch (act) {
      case 'fechar': fecharSheet(); break;
      case 'confirmar-ok': { const f = confirmFn; confirmFn = null; if (f) f(); break; }
      case 'perfil': ui.perfil = el.dataset.p; ajustarUi(); salvarUi(); render(); break;
      case 'emp-ver': location.hash = '#/emp/' + id; break;
      case 'emp-novo': sheetEmp(''); break;
      case 'emp-editar': sheetEmp(id); break;
      case 'emp-salvar': salvarEmp(id); break;
      case 'emp-apagar': { const e = emp(id); if (e) confirmar('Apagar empreendimento?', 'Apagar "' + e.nome + '" e as ' + e.unidades.length + ' unidade(s) da tabela. As vendas já registradas continuam. Não dá para desfazer.', 'Apagar', () => { db.empreendimentos = db.empreendimentos.filter((x) => x.id !== id); salvar(); fecharSheet(); location.hash = '#/emp'; render(); toast('Empreendimento apagado.'); }); break; }
      case 'un-add': $('#f-un').insertAdjacentHTML('beforeend', unRow()); break;
      case 'un-del': { const r = el.closest('.un-row'); if ($$('#f-un .un-row').length > 1) r.remove(); else toast('Mantenha ao menos uma unidade.'); break; }
      case 'sim-link': { const r = simAtual(); if (r && r.un) { location.hash = '#/p/' + b64enc(planoDaSim(r)); } break; }
      case 'copiar-link': copiar(el.dataset.link); break;
      case 'venda-nova': sheetVenda(''); break;
      case 'venda-ver': sheetVendaVer(id); break;
      case 'venda-editar': sheetVenda(id); break;
      case 'venda-salvar': salvarVenda(id); break;
      case 'venda-apagar': { const v = db.vendas.find((x) => x.id === id); if (v) confirmar('Apagar venda?', 'Apagar o registro de "' + (v.cliente || 'cliente') + '" e seus recebimentos. Não dá para desfazer.', 'Apagar', () => { db.vendas = db.vendas.filter((x) => x.id !== id); salvar(); fecharSheet(); render(); toast('Venda apagada.'); }); break; }
      case 'rec-add': {
        const v = db.vendas.find((x) => x.id === id); if (!v) break;
        const data = $('#r-data').value, valor = C.parseBRL($('#r-val').value);
        if (!data || !(valor > 0)) { $('#r-erro').innerHTML = '<div class="alerta erro">Informe a data e um valor maior que zero.</div>'; break; }
        v.recebimentos.push({ id: uid(), data, valor }); salvar(); render(); sheetVendaVer(id); toast('Recebimento registrado.'); break;
      }
      case 'rec-del': { const v = db.vendas.find((x) => x.id === id); if (v) { v.recebimentos = v.recebimentos.filter((r) => r.id !== el.dataset.rid); salvar(); render(); sheetVendaVer(id); } break; }
      case 'tx-add': $('#tx-lista').insertAdjacentHTML('beforeend', txRow()); break;
      case 'tx-del': { if ($$('#tx-lista .tx-row').length > 1) el.closest('.tx-row').remove(); else toast('Mantenha ao menos uma faixa.'); break; }
      case 'aj-salvar': salvarAjustes(); break;
      case 'cor-add': {
        const n = $('#a-novo').value.trim();
        if (!n) { toast('Digite o nome.'); break; }
        if (db.ajustes.corretores.some((x) => x.toLowerCase() === n.toLowerCase())) { toast('Esse nome já está na lista.'); break; }
        db.ajustes.corretores.push(n); salvar(); ajustarUi(); render(); toast('Corretor adicionado.'); break;
      }
      case 'cor-del': {
        const n = el.dataset.nome;
        if (db.vendas.some((v) => v.corretor === n || v.captador === n)) { toast('Esse corretor tem vendas registradas e não pode ser removido.'); break; }
        db.ajustes.corretores = db.ajustes.corretores.filter((x) => x !== n); salvar(); ajustarUi(); salvarUi(); render(); break;
      }
      case 'exportar': exportar(); break;
      case 'restaurar': confirmar('Restaurar dados de exemplo?', 'Todos os dados atuais serão substituídos pelos dados de exemplo. Exporte um backup antes se precisar.', 'Restaurar', () => { db = S.make(hoje()); ui.sim = { empId: '', unitId: '', renda: '', cliente: '' }; ajustarUi(); salvar(); salvarUi(); fecharSheet(); location.hash = '#/emp'; render(); toast('Dados de exemplo restaurados.'); }); break;
      default: break;
    }
  });
  function aoMudar(ev) {
    const el = ev.target;
    if (el.id === 'quem') { ui.corretor = el.value; salvarUi(); render(); return; }
    if (el.id === 'imp') { importar(el.files && el.files[0]); el.value = ''; return; }
    if (el.dataset && el.dataset.sim) {
      const k = el.dataset.sim;
      if (k === 'emp') { ui.sim.empId = el.value; ui.sim.unitId = ''; salvarUi(); render(); return; }
      if (k === 'unit') ui.sim.unitId = el.value;
      if (k === 'renda') ui.sim.renda = el.value;
      if (k === 'cliente') ui.sim.cliente = el.value;
      salvarUi(); $('#sim-res').innerHTML = viewSimResultado(); return;
    }
    if (el.id === 'v-emp') {
      const e = emp(el.value);
      $('#v-outro').hidden = !!e;
      $('#v-un').innerHTML = e ? '<option value="">Escolher...</option>' + optsUnidades(e, '') : '<option value="">Sem tabela</option>';
      return;
    }
    if (el.id === 'v-un') {
      const e = emp($('#v-emp').value), u = e && e.unidades.find((x) => x.id === el.value);
      if (u) { $('#v-valor').value = numStr(u.preco); $('#v-undesc').value = u.tipologia + ', ' + String(u.m2).replace('.', ',') + ' m²'; }
    }
  }
  document.addEventListener('change', aoMudar);
  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.dataset && (el.dataset.sim === 'renda' || el.dataset.sim === 'cliente')) aoMudar(ev);
    if (['v-rc', 'v-rp', 'v-ri'].includes(el.id)) atualizarSoma();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('#sheet').firstChild) fecharSheet(); });
  window.addEventListener('hashchange', render);

  carregar();
  render();
})();
