/* Plano Corretor (versao de demonstracao). HTML + JS puro, dados no localStorage. */
(function () {
  'use strict';
  const C = window.Calc, S = window.Seed, R = window.Regras, E = window.Equipe, L = window.Leads;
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
  const STATUS_PARC = { prevista: ['Prevista', 'cinza'], recebida: ['Recebida', 'verde'], atrasada: ['Atrasada', 'aviso'] };

  // ---------- armazenamento (todo acesso protegido) ----------
  const memStore = {};
  let storageOk = true;
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { storageOk = false; return memStore[k] == null ? null : memStore[k]; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { storageOk = false; memStore[k] = v; } }

  function normalizar(d) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.empreendimentos) || !Array.isArray(d.vendas)) return null;
    // Versao 1/2 -> 3: imobiliarias e corretores com vinculos (v1/v2 viram a "Imobiliaria Exemplo").
    d = E.migrarV3(Object.assign({}, d, { ajustes: d.ajustes && typeof d.ajustes === 'object' ? d.ajustes : {} }), uid);
    const base = S.make(S.hoje()).ajustes;
    const a = Object.assign({}, base, d.ajustes);
    if (!Array.isArray(a.taxas) || !a.taxas.length) a.taxas = base.taxas;
    a.taxas = a.taxas.map((t) => ({ ate: Number(t.ate) || 0, taxa: Number(t.taxa) || 0 })).filter((t) => t.ate > 0);
    a.sistema = a.sistema === 'sac' ? 'sac' : 'price';
    // Modelos de mensagem: guarda so o que o corretor mudou; o resto sai do padrao.
    const mods = {};
    if (a.modelos && typeof a.modelos === 'object') Object.keys(a.modelos).forEach((k) => { if ((R.ETAPAS[k] || k === 'cobranca') && typeof a.modelos[k] === 'string' && a.modelos[k].trim()) mods[k] = a.modelos[k].slice(0, 600); });
    a.modelos = mods;
    const emps = d.empreendimentos.filter((e) => e && typeof e === 'object').map((e) => ({
      id: String(e.id || uid()), imobId: String(e.imobId || ''), construtora: String(e.construtora || ''), nome: String(e.nome || 'Sem nome'), bairro: String(e.bairro || ''), cidade: String(e.cidade || ''),
      status: STATUS_EMP[e.status] ? e.status : 'lancamento', dataTabela: String(e.dataTabela || ''), ato: Number(e.ato) || 0, parcelasMax: Math.max(1, parseInt(e.parcelasMax, 10) || 1),
      condicao: String(e.condicao || ''), fotos: Array.isArray(e.fotos) ? e.fotos.map(String).filter((u) => /^https?:\/\//i.test(u)) : [],
      unidades: (Array.isArray(e.unidades) ? e.unidades : []).filter((u) => u && typeof u === 'object').map((u) => ({ id: String(u.id || uid()), tipologia: String(u.tipologia || ''), m2: Number(u.m2) || 0, preco: Number(u.preco) || 0, avaliacao: Number(u.avaliacao) || 0 }))
    }));
    const vendas = d.vendas.filter((v) => { try { C.ratear(1, v.rateio); return true; } catch (e) { return false; } });
    // Versao 3 -> 4: leads e investimento em anuncio (backup antigo entra com as listas vazias).
    return L.migrarV4({ versao: 3, imobiliarias: d.imobiliarias, corretores: d.corretores, empreendimentos: emps, vendas, contatos: d.contatos, ajustes: a, leads: d.leads, investimentos: d.investimentos }, uid);
  }

  let db, ui;
  function carregar() {
    let d = null;
    try { const raw = lsGet(KEY); if (raw) d = normalizar(JSON.parse(raw)); } catch (e) { d = null; }
    const migrou = d && (function () { try { return JSON.parse(lsGet(KEY)).versao !== 4; } catch (e) { return false; } })();
    db = d || normalizar(S.make(S.hoje()));
    if (!d || migrou) salvar();
    let u = {};
    try { const raw = lsGet(UIKEY); if (raw) u = JSON.parse(raw) || {}; } catch (e) { u = {}; }
    ui = Object.assign({ perfil: '', corretor: '', minha: '', sim: { empId: '', unitId: '', renda: '', cliente: '' } }, u);
    if (!ui.sim || typeof ui.sim !== 'object') ui.sim = { empId: '', unitId: '', renda: '', cliente: '' };
    ui.leads = Object.assign({ mes: '', etapa: '', cor: '', mesPainel: '' }, ui.leads && typeof ui.leads === 'object' ? ui.leads : {});
    ajustarUi();
  }
  function salvar() { try { lsSet(KEY, JSON.stringify(db)); } catch (e) { storageOk = false; } }
  function salvarUi() { try { lsSet(UIKEY, JSON.stringify(ui)); } catch (e) { /* sem persistencia de interface */ } }
  // Perfil da demonstracao: 'imob:<id>' (uma imobiliaria) ou 'cor:<id>' (um corretor).
  function ajustarUi() {
    const p = String(ui.perfil || '');
    if (p.startsWith('imob:') && E.imobPorId(db, p.slice(5))) { /* ok */ } else if (p.startsWith('cor:') && E.corPorId(db, p.slice(4))) { /* ok */ } else {
      const antigo = p === 'corretor' && db.corretores.find((c) => c.nome === ui.corretor);
      ui.perfil = antigo ? 'cor:' + antigo.id : 'imob:' + db.imobiliarias[0].id;
    }
    delete ui.corretor;
    if (ehImob() && !pessoasMinha().includes(ui.minha)) ui.minha = pessoasMinha()[0] || '';
    if (ui.sim.empId && !empsVisiveis().some((e) => e.id === ui.sim.empId)) { ui.sim.empId = ''; ui.sim.unitId = ''; }
  }
  const ehImob = () => String(ui.perfil).startsWith('imob:');
  const imobAtual = () => (ehImob() ? E.imobPorId(db, ui.perfil.slice(5)) : null);
  const corAtual = () => (ehImob() ? null : E.corPorId(db, ui.perfil.slice(4)));
  const nomeCor = () => { const c = corAtual(); return c ? c.nome : ''; };
  const nomeImob = (id) => { const i = E.imobPorId(db, id); return i ? i.nome : 'Sem imobiliária'; };
  // Imobiliarias que o perfil enxerga: a propria, ou as do corretor.
  const imobsVisiveis = () => (ehImob() ? [imobAtual()] : E.imobsDoCorretor(db, corAtual().id));
  const idsVisiveis = () => imobsVisiveis().map((i) => i.id);
  const empsVisiveis = () => { const ids = idsVisiveis(); return db.empreendimentos.filter((e) => ids.includes(e.imobId)); };
  // Nomes que podem ter comissao nesta imobiliaria: corretores vinculados e parceiros das vendas dela.
  function pessoasMinha() {
    const im = imobAtual(); if (!im) return [];
    const s = E.corretoresDaImob(db, im.id).map((c) => c.nome);
    E.vendasDaImob(db.vendas, im.id).forEach((v) => [v.corretor, v.captador, v.parceiro].forEach((n) => { if (n && !s.includes(n)) s.push(n); }));
    return s;
  }
  const modelo = (k) => (db.ajustes.modelos && db.ajustes.modelos[k]) || (k === 'cobranca' ? R.MODELO_COBRANCA : R.MODELOS[k]);
  const fmtWhats = (n) => { const d = String(n || '').replace(/^55/, ''); return d.length === 11 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7) : d.length === 10 ? '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6) : ''; };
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
    return { emp: e.nome, cons: e.construtora, bai: e.bairro, cid: e.cidade, st: e.status, un: u.tipologia, m2: u.m2, dt: e.dataTabela, pr: u.preco, at: r.sim.ato, np: r.sim.parcelasEntrada, em: r.sim.entradaMensal, fi: r.sim.financiamento, pf: r.sim.parcelaFin, sis: r.sim.sistema, pz: r.sim.prazo, tx: r.sim.taxaAnual, cond: e.condicao, fotos: (e.fotos || []).slice(0, 4), cli: (ui.sim.cliente || '').trim(), cor: ehImob() ? '' : nomeCor() };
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
    const e = emp(ui.sim.empId) || empsVisiveis()[0];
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
    h += '<button class="btn sec bloco" style="margin-top:8px" data-act="sim-lembrete">Criar lembrete para este cliente</button>';
    return h;
  }

  function optsUnidades(e, sel) {
    return e.unidades.map((u) => '<option value="' + esc(u.id) + '"' + (u.id === sel ? ' selected' : '') + '>' + esc(u.tipologia + ' · ' + String(u.m2).replace('.', ',') + ' m² · ' + brl(u.preco)) + '</option>').join('');
  }
  function viewSim() {
    const lista = empsVisiveis();
    if (!lista.length) return '<div class="cab"><h1>Simulador</h1></div><div class="vazio">Nenhum empreendimento cadastrado. ' + (ehImob() ? 'Cadastre em Empreendimentos.' : 'Peça à imobiliária para cadastrar.') + '</div>';
    const e = (ui.sim.empId && lista.find((x) => x.id === ui.sim.empId)) || lista[0];
    ui.sim.empId = e.id;
    if (!e.unidades.find((u) => u.id === ui.sim.unitId)) ui.sim.unitId = e.unidades[0] ? e.unidades[0].id : '';
    return '<div class="cab"><h1>Simulador</h1></div>' +
      '<div class="card"><label for="s-emp" style="margin-top:0">Empreendimento</label><select id="s-emp" data-sim="emp">' +
      lista.map((x) => '<option value="' + esc(x.id) + '"' + (x.id === e.id ? ' selected' : '') + '>' + esc(x.nome + ' (' + x.bairro + ')' + (ehImob() || imobsVisiveis().length < 2 ? '' : ' · ' + nomeImob(x.imobId))) + '</option>').join('') + '</select>' +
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
    if (!ehImob()) h += '<p class="sub">Tabelas cadastradas pelas imobiliárias em que você trabalha. Toque num empreendimento para ver as unidades e simular.</p>';
    const lista = empsVisiveis();
    if (!lista.length) h += '<div class="vazio">Nenhum empreendimento ainda.' + (ehImob() ? ' Toque em "+ Novo".' : '') + '</div>';
    h += lista.map((e) => {
      const min = e.unidades.reduce((m, u) => (u.preco && (!m || u.preco < m) ? u.preco : m), 0);
      return '<div class="card clic" data-act="emp-ver" data-id="' + esc(e.id) + '"><h2>' + esc(e.nome) + '</h2><div class="sub">' + esc(e.construtora) + ' · ' + esc([e.bairro, e.cidade].filter(Boolean).join(', ')) + '</div>' + (ehImob() ? '' : '<div class="mini">' + esc(nomeImob(e.imobId)) + '</div>') + chipsEmp(e) +
        '<div class="linha"><span class="sub">' + e.unidades.length + ' tipologia(s)</span><span class="v">' + (min ? 'a partir de ' + brl(min) : '') + '</span></div></div>';
    }).join('');
    return h;
  }
  function viewEmpDetalhe(id) {
    const e = emp(id) && empsVisiveis().includes(emp(id)) ? emp(id) : null;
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
    const ant = id ? emp(id) : null;
    const obj = { id: id || uid(), imobId: ant ? ant.imobId : imobAtual().id, construtora: val('#f-cons'), nome: val('#f-nome'), bairro: val('#f-bai'), cidade: val('#f-cid'), status: $('#f-st').value, dataTabela: val('#f-dt'), ato: C.parseBRL($('#f-ato').value), parcelasMax: parc, condicao: val('#f-cond'), fotos: $('#f-fotos').value.split('\n').map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x)).slice(0, 6), unidades: unidades.map((u) => ({ id: u.id, tipologia: u.tipologia || 'Unidade', m2: u.m2, preco: u.preco, avaliacao: u.avaliacao })) };
    const i = db.empreendimentos.findIndex((x) => x.id === obj.id);
    if (i >= 0) db.empreendimentos[i] = obj; else db.empreendimentos.push(obj);
    salvar(); fecharSheet(); render(); toast('Empreendimento salvo.');
  }

  // ---------- comissoes ----------
  const mesAtual = () => hoje().slice(0, 7);
  function vendasVisiveis() {
    return ehImob() ? E.vendasDaImob(db.vendas, imobAtual().id) : E.vendasDoCorretor(db.vendas, corAtual());
  }
  function viewCom() {
    const p = C.painel(vendasVisiveis(), mesAtual());
    let h = '<div class="cab"><h1>Comissões</h1><button class="btn peq" data-act="venda-nova">+ Registrar venda</button></div>' +
      '<p class="sub">Somente registro de controle. O sistema não movimenta dinheiro.</p>';
    if (ehImob()) {
      h += '<div class="num"><div class="card"><div class="rot">Total a receber</div><div class="val">' + brl(p.totais.aReceber) + '</div></div><div class="card"><div class="rot">Recebido no mês</div><div class="val">' + brl(p.totais.recebidoMes) + '</div></div></div>';
      h += '<div class="card"><h2>Por corretor</h2>' + (p.porPessoa.length ? '<table class="tab"><thead><tr><th>Nome</th><th class="d">A receber</th><th class="d">Recebido no mês</th></tr></thead><tbody>' +
        p.porPessoa.map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="d">' + brl(x.aReceber) + '</td><td class="d">' + brl(x.recebidoMes) + '</td></tr>').join('') + '</tbody></table>' : '<div class="vazio">Sem vendas.</div>') + '</div>';
    } else {
      const eu = p.porPessoa.find((x) => x.nome === nomeCor()) || { aReceber: 0, recebidoMes: 0 };
      h += '<div class="num"><div class="card"><div class="rot">Meu a receber</div><div class="val">' + brl(eu.aReceber) + '</div></div><div class="card"><div class="rot">Recebi no mês</div><div class="val">' + brl(eu.recebidoMes) + '</div></div></div>';
    }
    const vs = vendasVisiveis().slice().sort((a, b) => String(b.data).localeCompare(String(a.data)));
    h += '<h2 style="margin:6px 0 8px">Vendas registradas</h2>';
    if (!vs.length) h += '<div class="vazio">Nenhuma venda registrada.</div>';
    h += vs.map((v) => {
      const total = C.comissaoTotal(v.valor, v.pct), st = STATUS_VENDA[C.statusVenda(v)];
      return '<div class="card clic" data-act="venda-ver" data-id="' + esc(v.id) + '"><div style="display:flex;justify-content:space-between;gap:8px"><h2>' + esc(v.cliente || 'Cliente') + '</h2><span class="chip ' + st[1] + '">' + st[0] + '</span></div>' +
        '<div class="sub">' + esc(v.empNome) + (v.unidade ? ' · ' + esc(v.unidade) : '') + '</div>' +
        '<div class="linha"><span class="sub">Venda ' + esc(fmtData(v.data)) + ' · ' + esc(v.corretor) + (ehImob() ? '' : ' · ' + esc(nomeImob(v.imobId))) + '</span><span class="v">' + brl(total) + '</span></div>' +
        '<div class="mini">Recebido ' + brl(C.totalRecebido(v)) + ' de ' + brl(total) + ' (comissão de ' + pctStr(v.pct) + ' sobre ' + brl(v.valor) + ')</div></div>';
    }).join('');
    return h;
  }
  // Barrinha por parte da comissao. destaque = nomes da pessoa que esta olhando (verde).
  function barrasPartes(pv, destaque) {
    return pv.partes.map((p) => {
      const minha = destaque && destaque.includes(p.papel);
      return '<div class="parte"><div class="parte-l"><span>' + esc(p.rotulo) + (p.nome && p.nome !== p.rotulo ? ': ' + esc(p.nome) : '') + ' (' + pctStr(p.pct) + ')</span><span class="v">' + brl(p.valor) + '</span></div>' +
        '<div class="barra"><span class="' + (minha ? 'eu' : '') + '" style="width:' + Math.max(0, Math.min(100, p.pct)) + '%"></span></div></div>';
    }).join('');
  }
  function linhaParcela(v, p, opts) {
    opts = opts || {};
    const st = R.statusParcela(p, hoje()), c = STATUS_PARC[st];
    let h = '<div class="parc"><div class="parc-l"><div><b>' + esc(p.descricao || 'Parcela') + '</b> <span class="chip ' + c[1] + '">' + c[0] + '</span>' +
      '<div class="mini">' + (st === 'recebida' ? 'Recebida em ' + esc(fmtData(p.recebidaEm || p.data)) : 'Prevista para ' + esc(fmtData(p.data))) + (p.pagador ? ' · paga por ' + esc(p.pagador) : '') + '</div></div>' +
      '<div class="v">' + brl(opts.minha != null ? opts.minha : p.valor) + (opts.minha != null && opts.minha !== p.valor ? '<div class="mini">de ' + brl(p.valor) + '</div>' : '') + '</div></div>';
    if (opts.acoes !== false) {
      h += '<div class="parc-acoes">' + (st === 'recebida' ? '<button class="linkbtn mini" data-act="parc-toggle" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '">desfazer</button>' : '<button class="btn verde peq" data-act="parc-toggle" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '">Marcar como recebida</button>') +
        (st === 'atrasada' ? '<button class="btn sec peq" data-act="cobrar" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '">Cobrar com educação</button>' : '') +
        (opts.remover !== false ? '<button class="linkbtn mini" data-act="parc-del" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '">remover</button>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function sheetVendaVer(id) {
    const v = db.vendas.find((x) => x.id === id); if (!v) return;
    const total = C.comissaoTotal(v.valor, v.pct), rec = C.totalRecebido(v), saldo = Math.max(0, C.r2(total - rec)), st = STATUS_VENDA[C.statusVenda(v)];
    const pv = R.partesVenda(v, nomeImob(v.imobId));
    const cad = C.r2((v.parcelas || []).reduce((s, p) => s + (Number(p.valor) || 0), 0)), semParc = Math.max(0, C.r2(total - cad));
    const parcelas = (v.parcelas || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
    abrirSheet('<h2>' + esc(v.cliente || 'Cliente') + ' <span class="chip ' + st[1] + '">' + st[0] + '</span></h2><div class="sub">' + esc(v.empNome) + (v.unidade ? ' · ' + esc(v.unidade) : '') + ' · venda em ' + esc(fmtData(v.data)) + '</div><div class="mini">' + esc(nomeImob(v.imobId)) + '</div>' +
      '<div class="card" style="margin-top:10px"><div class="linha"><span>Valor da venda</span><span class="v">' + brl(v.valor) + '</span></div><div class="linha"><span>Comissão (' + pctStr(v.pct) + ')</span><span class="v">' + brl(total) + '</span></div>' +
      '<h3 style="margin:10px 0 4px">Como a comissão se divide</h3>' + barrasPartes(pv, null) + '</div>' +
      '<div class="card"><h2>Parcelas da comissão</h2><p class="sub">Recebido ' + brl(rec) + ' · falta ' + brl(saldo) + (semParc > 0 ? ' · ' + brl(semParc) + ' ainda sem parcela cadastrada' : '') + '</p>' +
      (parcelas.length ? parcelas.map((p) => linhaParcela(v, p)).join('') : '<p class="mini">Nenhuma parcela cadastrada.</p>') +
      '<h3 style="margin:12px 0 0">Adicionar parcela</h3>' +
      '<label>Descrição</label><input id="p-desc" maxlength="60" placeholder="Ex.: 1ª parcela, assinatura do contrato" value="' + (parcelas.length ? (parcelas.length + 1) + 'ª parcela' : '1ª parcela') + '">' +
      '<div class="grade2"><div><label>Data prevista</label><input id="p-data" type="date" value="' + hoje() + '"></div><div><label>Valor (R$)</label><input id="p-val" inputmode="decimal" value="' + esc(semParc > 0 ? numStr(semParc) : '') + '"></div></div>' +
      '<label>Quem paga (opcional)</label><input id="p-pag" maxlength="60" placeholder="Ex.: construtora, imobiliária">' +
      '<label class="check"><input type="checkbox" id="p-rec"> Já recebida</label><div id="p-erro"></div>' +
      '<button class="btn verde bloco" style="margin-top:10px" data-act="parc-add" data-id="' + esc(v.id) + '">Adicionar parcela</button>' +
      '<p class="nota">Só registro de controle. O sistema não movimenta dinheiro.</p></div>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Fechar</button><button class="btn sec" data-act="venda-editar" data-id="' + esc(v.id) + '">Editar</button><button class="btn perigo" data-act="venda-apagar" data-id="' + esc(v.id) + '">Apagar</button></div>');
  }
  // Corretores vinculados a uma imobiliaria (ativos, mais o atual da venda se estiver inativo).
  function corsDaImob(imobId, incluir) {
    return E.corretoresDaImob(db, imobId).filter((c) => c.ativo || (incluir && (c.id === incluir || c.nome === incluir)));
  }
  function optsCor(imobId, selId) {
    const cs = corsDaImob(imobId, selId);
    return cs.length ? cs.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === selId ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') : '<option value="">Nenhum corretor vinculado</option>';
  }
  function optsCap(imobId, sel) {
    return '<option value="">Ninguém</option>' + corsDaImob(imobId, sel).map((c) => '<option' + (c.nome === sel ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('');
  }
  function optsEmpImob(imobId, sel) {
    return '<option value="">Outro (não listado)</option>' + db.empreendimentos.filter((x) => x.imobId === imobId).map((x) => '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.nome) + '</option>').join('');
  }
  function textoFonte(imobId, corId) {
    const pd = E.padraoVenda(db, imobId, corId), c = E.corPorId(db, corId);
    return pd.fonte === 'vinculo' ? 'Sugerido pelo vínculo de ' + (c ? c.apelido || c.nome : 'corretor') + ' (' + pctStr(pd.rateio.corretor) + ' para o corretor). Pode mudar.' : 'Sugerido pelo padrão de ' + nomeImob(imobId) + '. Pode mudar.';
  }
  function aplicarPadraoVenda() {
    const imobId = $('#v-imob').value, corId = $('#v-cor').value, pd = E.padraoVenda(db, imobId, corId);
    $('#v-pct').value = numStr(pd.pct);
    $('#v-rc').value = numStr(pd.rateio.corretor); $('#v-rp').value = numStr(pd.rateio.captador); $('#v-ri').value = numStr(pd.rateio.imobiliaria); $('#v-rx').value = '0';
    $('#v-fonte').textContent = textoFonte(imobId, corId);
    atualizarSoma();
  }
  function sheetVenda(id, preset) {
    const e0 = id ? db.vendas.find((x) => x.id === id) : null;
    const pr = !e0 && preset ? preset : null;
    const imobs = imobsVisiveis();
    if (!imobs.length) { toast('Este corretor não está vinculado a nenhuma imobiliária.'); return; }
    const imobId = e0 ? e0.imobId : (pr && imobs.some((i) => i.id === pr.imobId) ? pr.imobId : imobs[0].id);
    const corId = e0 ? (e0.corretorId || ((db.corretores.find((c) => c.nome === e0.corretor) || {}).id || '')) : (pr && pr.corretorId && ehImob() ? pr.corretorId : ehImob() ? ((corsDaImob(imobId)[0] || {}).id || '') : corAtual().id);
    const pd = E.padraoVenda(db, imobId, corId);
    const empsI = db.empreendimentos.filter((x) => x.imobId === imobId);
    const v = e0 || { cliente: pr ? pr.cliente : '', empId: empsI[0] ? empsI[0].id : '', empNome: '', unidade: '', valor: '', pct: pd.pct, captador: '', parceiro: '', rateio: pd.rateio, data: hoje() };
    const em = emp(v.empId);
    const lista = imobs.concat(imobs.some((i) => i.id === imobId) ? [] : [E.imobPorId(db, imobId)].filter(Boolean));
    const imobSel = lista.length > 1
      ? '<label>Imobiliária</label><select id="v-imob">' + lista.map((i) => '<option value="' + esc(i.id) + '"' + (i.id === imobId ? ' selected' : '') + '>' + esc(i.nome) + '</option>').join('') + '</select>'
      : '<input type="hidden" id="v-imob" value="' + esc(imobId) + '"><div class="linha"><span>Imobiliária</span><span class="v">' + esc(nomeImob(imobId)) + '</span></div>';
    const corSel = ehImob()
      ? '<label>Corretor</label><select id="v-cor">' + optsCor(imobId, corId) + '</select>'
      : '<input type="hidden" id="v-cor" value="' + esc(corId) + '"><label>Corretor</label><input value="' + esc(nomeCor()) + '" disabled>';
    abrirSheet('<h2>' + (e0 ? 'Editar venda' : 'Registrar venda') + '</h2><div id="v-erro"></div>' + (pr && pr.leadId ? '<input type="hidden" id="v-lead" value="' + esc(pr.leadId) + '"><p class="sub">Venda do lead "' + esc(pr.cliente) + '".</p>' : '') + imobSel +
      '<label>Cliente (apelido, sem CPF nem telefone)</label><input id="v-cli" maxlength="40" value="' + esc(v.cliente) + '" placeholder="Ex.: Casal Silva">' +
      '<label>Empreendimento</label><select id="v-emp">' + optsEmpImob(imobId, v.empId) + '</select>' +
      '<div id="v-outro" ' + (em ? 'hidden' : '') + '><label>Nome do empreendimento</label><input id="v-empnome" maxlength="80" value="' + esc(v.empNome) + '"></div>' +
      '<label>Unidade da tabela (preenche valor e descrição)</label><select id="v-un">' + (em ? '<option value="">Escolher...</option>' + optsUnidades(em, '') : '<option value="">Sem tabela</option>') + '</select>' +
      '<label>Descrição da unidade</label><input id="v-undesc" maxlength="80" value="' + esc(v.unidade) + '">' +
      '<div class="grade2"><div><label>Valor da venda (R$)</label><input id="v-valor" inputmode="decimal" value="' + esc(numStr(v.valor)) + '"></div><div><label>Comissão (%)</label><input id="v-pct" inputmode="decimal" value="' + esc(numStr(v.pct)) + '"></div></div>' +
      '<div class="grade2"><div>' + corSel + '</div><div><label>Captador (opcional)</label><select id="v-cap">' + optsCap(imobId, v.captador) + '</select></div></div>' +
      '<label>Outro corretor / parceiro (opcional, quando a venda é dividida com alguém de fora)</label><input id="v-par" maxlength="60" value="' + esc(v.parceiro || '') + '" placeholder="Ex.: Paulo Mendes">' +
      '<label>Data da venda</label><input id="v-data" type="date" value="' + esc(v.data) + '">' +
      '<h3 style="margin-top:14px">Rateio da comissão (%)</h3><p class="nota" id="v-fonte">' + (e0 ? 'Valores desta venda. Trocar a imobiliária ou o corretor aplica o padrão de novo.' : esc(textoFonte(imobId, corId))) + '</p>' +
      '<div class="grade3"><div><label>Corretor</label><input id="v-rc" inputmode="decimal" value="' + esc(numStr(v.rateio.corretor)) + '"></div><div><label>Captador</label><input id="v-rp" inputmode="decimal" value="' + esc(numStr(v.rateio.captador)) + '"></div><div><label>Imobiliária</label><input id="v-ri" inputmode="decimal" value="' + esc(numStr(v.rateio.imobiliaria)) + '"></div></div>' +
      '<div class="grade2"><div><label>Parceiro</label><input id="v-rx" inputmode="decimal" value="' + esc(numStr(v.rateio.parceiro || 0)) + '"></div><div></div></div>' +
      '<p class="nota" id="v-soma"></p><p class="nota">Sem captador, a parte do captador fica com a imobiliária. A parte do parceiro só vale se houver um parceiro informado.</p>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="venda-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>');
    atualizarSoma();
  }
  function atualizarSoma() {
    const el = $('#v-soma'); if (!el) return;
    const s = ['#v-rc', '#v-rp', '#v-ri', '#v-rx'].reduce((t, q) => t + C.parseBRL($(q).value), 0);
    const ok = Math.abs(s - 100) < 0.001;
    el.innerHTML = 'Soma do rateio: <b style="color:' + (ok ? 'var(--green-ink)' : 'var(--danger)') + '">' + pctStr(s) + '</b>' + (ok ? '' : ' (precisa ser 100%)');
  }
  function salvarVenda(id) {
    const erro = (m) => { $('#v-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('.sheet').scrollTop = 0; };
    const empId = $('#v-emp').value, e = emp(empId), imobId = $('#v-imob').value, cor = E.corPorId(db, $('#v-cor').value);
    const v = { id: id || uid(), imobId, corretorId: cor ? cor.id : '', cliente: $('#v-cli').value.trim(), empId, empNome: e ? e.nome : $('#v-empnome').value.trim(), unidade: $('#v-undesc').value.trim(), valor: C.parseBRL($('#v-valor').value), pct: C.parseBRL($('#v-pct').value), corretor: cor ? cor.nome : '', captador: $('#v-cap').value, data: $('#v-data').value, parceiro: $('#v-par').value.trim(), rateio: { corretor: C.parseBRL($('#v-rc').value), captador: C.parseBRL($('#v-rp').value), imobiliaria: C.parseBRL($('#v-ri').value), parceiro: C.parseBRL($('#v-rx').value) }, parcelas: [] };
    if (!v.cliente) return erro('Informe o apelido do cliente.');
    if (!v.empNome) return erro('Informe o empreendimento.');
    if (!(v.valor > 0)) return erro('Informe o valor da venda.');
    if (!(v.pct > 0 && v.pct <= 100)) return erro('A comissão deve estar entre 0 e 100%.');
    if (!E.imobPorId(db, imobId)) return erro('Escolha a imobiliária.');
    if (!v.corretor) return erro('Escolha o corretor (vincule corretores à imobiliária em Equipe).');
    if (v.captador && v.captador === v.corretor) return erro('O captador não pode ser o mesmo corretor da venda.');
    if (!v.data) return erro('Informe a data da venda.');
    if (v.rateio.parceiro > 0 && !v.parceiro) return erro('Informe o nome do parceiro ou deixe a parte dele em 0%.');
    if (v.parceiro && !(v.rateio.parceiro > 0)) return erro('Informe a % do parceiro (ou apague o nome dele).');
    try { C.ratear(1, v.rateio); } catch (err) { return erro(err.message); }
    const i = db.vendas.findIndex((x) => x.id === v.id);
    if (i >= 0) { v.parcelas = db.vendas[i].parcelas || []; db.vendas[i] = v; } else db.vendas.push(v);
    const lid = $('#v-lead') && $('#v-lead').value, ld = lid && db.leads.find((x) => x.id === lid);
    if (ld) { ld.vendaId = v.id; ld.etapa = 'venda'; }
    salvar(); fecharSheet(); render(); toast('Venda salva.');
  }

  // ---------- leads (v4) ----------
  const ETAPA_CHIP = { novo: '', atendimento: '', simulacao: '', visita: '', venda: 'verde', perdido: 'cinza' };
  const corNome = (id) => { const c = E.corPorId(db, id); return c ? c.nome : ''; };
  function leadsVisiveis() {
    return ehImob() ? L.leadsDaImob(db.leads, imobAtual().id) : L.leadsDoCorretor(db.leads, corAtual().id);
  }
  function leadsFiltrados() {
    const f = ui.leads;
    return leadsVisiveis().filter((l) => (!f.mes || L.mesDe(l.chegada) === f.mes) && (!f.etapa || l.etapa === f.etapa) && (!ehImob() || !f.cor || (f.cor === '-' ? !l.corretorId : l.corretorId === f.cor)))
      .sort((a, b) => (L.semContato(b, hoje()) - L.semContato(a, hoje())) || String(b.chegada).localeCompare(String(a.chegada)));
  }
  function optsMeses(sel, todos) {
    return (todos ? '<option value="">Todos os meses</option>' : '') + L.mesesDisponiveis(db, hoje()).map((m) => '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + esc(E.rotuloMes(m)) + '</option>').join('');
  }
  const optsDe = (obj, sel) => Object.keys(obj).map((k) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(obj[k]) + '</option>').join('');
  function abasLeads(atual) {
    return '<div class="abas" role="tablist"><a href="#/leads" role="tab"' + (atual === 'lista' ? ' aria-selected="true"' : '') + '>Lista</a><a href="#/leads/painel" role="tab"' + (atual === 'painel' ? ' aria-selected="true"' : '') + '>Painel</a></div>';
  }
  function cabLeads(aba) { return '<div class="cab"><h1>Leads</h1><button class="btn peq" data-act="lead-novo">+ Novo lead</button></div>' + abasLeads(aba); }
  function alertaSemContato(ls) {
    if (!ls.length) return '';
    const nomes = ls.slice(0, 3).map((l) => esc(l.apelido) + ' (' + L.diasSemContato(l, hoje()) + ' dias)').join(', ');
    return '<div class="alerta atencao"><b>' + ls.length + ' lead(s) sem contato há mais de ' + L.DIAS_ALERTA + ' dias:</b> ' + nomes + (ls.length > 3 ? ' e mais ' + (ls.length - 3) : '') + '.</div>';
  }
  function cardLead(l) {
    const dias = L.diasSemContato(l, hoje()), atraso = L.semContato(l, hoje());
    const quem = ehImob() ? ' · ' + esc(corNome(l.corretorId) || 'sem corretor') : (imobsVisiveis().length > 1 ? ' · ' + esc(nomeImob(l.imobId)) : '');
    return '<div class="card clic lead" data-act="lead-editar" data-id="' + esc(l.id) + '"><div class="lead-l"><h2>' + esc(l.apelido) + '</h2><span class="chip ' + ETAPA_CHIP[l.etapa] + '">' + esc(L.ETAPAS[l.etapa]) + '</span></div>' +
      '<div class="sub">' + esc(L.ORIGENS[l.origem]) + (l.campanha ? ' · ' + esc(l.campanha) : '') + quem + '</div>' +
      '<div class="mini">Chegou ' + esc(fmtData(l.chegada) || '—') + ' · último contato ' + esc(fmtData(l.ultimoContato) || 'nenhum') + (atraso ? ' <span class="chip aviso">' + dias + ' dias sem contato</span>' : '') + (l.etapa === 'venda' && !l.vendaId ? ' <span class="chip aviso">venda não registrada</span>' : '') + '</div>' +
      (l.obs ? '<div class="mini">' + esc(l.obs) + '</div>' : '') + '</div>';
  }
  function viewLeads(arg) {
    if (arg === 'painel') return ehImob() ? viewPainelImob() : viewPainelCorretor();
    const f = ui.leads, todos = leadsVisiveis(), ls = leadsFiltrados();
    let h = cabLeads('lista') + alertaSemContato(L.alertas(todos, hoje()));
    const selCor = ehImob() ? '<div><label for="lf-cor">Corretor</label><select id="lf-cor"><option value="">Todos</option>' + corsDaImob(imobAtual().id).map((c) => '<option value="' + esc(c.id) + '"' + (c.id === f.cor ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '<option value="-"' + (f.cor === '-' ? ' selected' : '') + '>Sem corretor</option></select></div>' : '';
    h += '<div class="card filtros"><div class="grade' + (ehImob() ? '3' : '2') + '"><div><label for="lf-mes">Mês de chegada</label><select id="lf-mes">' + optsMeses(f.mes, true) + '</select></div>' +
      '<div><label for="lf-etapa">Etapa</label><select id="lf-etapa"><option value="">Todas</option>' + optsDe(L.ETAPAS, f.etapa) + '</select></div>' + selCor + '</div>' +
      '<div class="acoes"><label class="btn sec peq arq">Importar CSV<input type="file" id="lead-csv" accept=".csv,text/csv,text/plain"></label><button class="btn sec peq" data-act="csv-exportar">Exportar CSV' + (ls.length !== todos.length ? ' (' + ls.length + ')' : '') + '</button></div>' +
      '<p class="nota">CSV com as colunas apelido, origem, campanha, data, corretor (vírgula ou ponto e vírgula). Sem CPF nem telefone.</p></div>';
    h += '<p class="sub">' + ls.length + ' lead(s)' + (ls.length !== todos.length ? ' de ' + todos.length : '') + '.</p>';
    if (!ls.length) h += '<div class="vazio">' + (todos.length ? 'Nenhum lead com estes filtros.' : 'Nenhum lead ainda. Cadastre ou importe um CSV.') + '</div>';
    return h + ls.map(cardLead).join('');
  }
  function sheetLead(id) {
    const l0 = id ? db.leads.find((x) => x.id === id) : null;
    const imobs = imobsVisiveis();
    if (!imobs.length) { toast('Este corretor não está vinculado a nenhuma imobiliária.'); return; }
    const l = l0 || { apelido: '', origem: 'meta', campanha: '', imobId: imobs[0].id, corretorId: ehImob() ? '' : corAtual().id, chegada: hoje(), etapa: 'novo', ultimoContato: '', obs: '', vendaId: '' };
    const imobSel = imobs.length > 1
      ? '<label>Imobiliária</label><select id="l-imob">' + imobs.map((i) => '<option value="' + esc(i.id) + '"' + (i.id === l.imobId ? ' selected' : '') + '>' + esc(i.nome) + '</option>').join('') + '</select>'
      : '<input type="hidden" id="l-imob" value="' + esc(imobs[0].id) + '">';
    const corSel = ehImob()
      ? '<label>Corretor (trocar aqui passa o lead para outro)</label><select id="l-cor"><option value="">Sem corretor</option>' + corsDaImob(l.imobId, l.corretorId).map((c) => '<option value="' + esc(c.id) + '"' + (c.id === l.corretorId ? ' selected' : '') + '>' + esc(c.nome) + '</option>').join('') + '</select>'
      : '<input type="hidden" id="l-cor" value="' + esc(l.corretorId) + '">';
    const venda = l.vendaId && db.vendas.find((v) => v.id === l.vendaId);
    abrirSheet('<h2>' + (l0 ? 'Lead' : 'Novo lead') + '</h2><div id="l-erro"></div>' +
      '<label>Apelido (sem CPF nem telefone)</label><input id="l-apelido" maxlength="40" value="' + esc(l.apelido) + '" placeholder="Ex.: Casal Pituaçu">' +
      '<div class="grade2"><div><label>Origem</label><select id="l-origem">' + optsDe(L.ORIGENS, l.origem) + '</select></div><div><label>Campanha (opcional)</label><input id="l-camp" maxlength="60" value="' + esc(l.campanha) + '"></div></div>' +
      imobSel + corSel +
      '<div class="grade2"><div><label>Chegada</label><input id="l-cheg" type="date" value="' + esc(l.chegada) + '"></div><div><label>Etapa</label><select id="l-etapa">' + optsDe(L.ETAPAS, l.etapa) + '</select></div></div>' +
      '<label>Último contato</label><div class="linha-in"><input id="l-ult" type="date" value="' + esc(l.ultimoContato) + '"><button type="button" class="btn sec peq" data-act="lead-hoje">Hoje</button></div>' +
      '<label>Observação</label><textarea id="l-obs" maxlength="200">' + esc(l.obs) + '</textarea>' +
      (venda ? '<div class="alerta">Venda registrada: ' + esc(venda.empNome || venda.cliente) + ', ' + brl(venda.valor) + '. <button class="btn sec peq" data-act="venda-ver" data-id="' + esc(venda.id) + '">Ver venda</button></div>' : '') +
      (l0 && l.etapa === 'venda' && !venda ? '<div class="alerta atencao">Este lead está em Venda, mas a venda não foi registrada. <button class="btn sec peq" data-act="lead-venda" data-id="' + esc(l.id) + '">Registrar a venda</button></div>' : '') +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="lead-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>' +
      (l0 ? '<div class="acoes"><button class="btn perigo peq" data-act="lead-apagar" data-id="' + esc(l0.id) + '">Apagar lead</button></div>' : ''));
  }
  function salvarLead(id) {
    const erro = (m) => { $('#l-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('.sheet').scrollTop = 0; };
    const l0 = id ? db.leads.find((x) => x.id === id) : null;
    const bruto = $('#l-apelido').value.trim();
    const n = L.normalizarLead({ id: id || uid(), apelido: bruto, origem: $('#l-origem').value, campanha: $('#l-camp').value, imobId: $('#l-imob').value, corretorId: $('#l-cor').value, chegada: $('#l-cheg').value, etapa: $('#l-etapa').value, ultimoContato: $('#l-ult').value, obs: $('#l-obs').value, vendaId: l0 ? l0.vendaId : '' }, uid);
    if (!bruto || !n.apelido) return erro('Informe um apelido (sem CPF nem telefone).');
    if (!n.chegada) return erro('Informe a data de chegada.');
    if (!E.imobPorId(db, n.imobId)) return erro('Escolha a imobiliária.');
    if (n.ultimoContato && n.ultimoContato < n.chegada) return erro('O último contato não pode ser antes da chegada.');
    if (n.ultimoContato && n.ultimoContato > hoje()) return erro('O último contato não pode ser no futuro.');
    const i = db.leads.findIndex((x) => x.id === n.id);
    if (i >= 0) db.leads[i] = n; else db.leads.push(n);
    salvar(); fecharSheet(); render();
    const trocou = l0 && l0.corretorId !== n.corretorId;
    toast(trocou ? 'Lead passado para ' + (corNome(n.corretorId) || 'ninguém (sem corretor)') + '.' : 'Lead salvo.' + (n.apelido !== bruto.replace(/\s+/g, ' ') ? ' Números tirados do apelido.' : ''));
    if (n.etapa === 'venda' && !n.vendaId && (!l0 || l0.etapa !== 'venda')) {
      confirmFn = () => leadParaVenda(n.id);
      abrirSheet('<h2>Virou venda!</h2><p>Quer registrar a venda de "' + esc(n.apelido) + '" agora? Cliente, imobiliária e corretor já vão preenchidos.</p><div class="acoes"><button class="btn sec" data-act="fechar">Depois</button><button class="btn verde" data-act="confirmar-ok">Registrar a venda</button></div>', true);
    }
  }
  function leadParaVenda(id) {
    const l = db.leads.find((x) => x.id === id); if (!l) return;
    sheetVenda('', Object.assign(L.vendaDoLead(l, db), { leadId: l.id }));
  }
  function exportarCSV() {
    const ls = leadsFiltrados();
    if (!ls.length) { toast('Nenhum lead para exportar.'); return; }
    try {
      const blob = new Blob(['﻿' + L.gerarCSV(ls, db)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = 'leads-' + hoje() + '.csv'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast(ls.length + ' lead(s) exportado(s).');
    } catch (e) { toast('Não foi possível gerar o arquivo neste navegador.'); }
  }
  // Importacao em duas etapas: le o arquivo, mostra a previa e so grava depois do "Importar".
  let csvPendente = null;
  function lerCsvLeads(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast('Arquivo grande demais (máximo 2 MB).'); return; }
    const rd = new FileReader();
    rd.onload = () => { csvPendente = null; previaCsv(String(rd.result || ''), file.name); };
    rd.onerror = () => toast('Não consegui ler o arquivo.');
    rd.readAsText(file);
  }
  function previaCsv(texto, nome, imobEscolhida) {
    const imobs = imobsVisiveis(); if (!imobs.length) { toast('Este corretor não está vinculado a nenhuma imobiliária.'); return; }
    const imobId = imobEscolhida || imobs[0].id;
    const cors = ehImob() ? E.corretoresDaImob(db, imobId) : [corAtual()];
    const r = L.parseCSV(texto, cors);
    csvPendente = { texto, nome, imobId, r };
    if (!r.ok) { abrirSheet('<h2>Importar leads</h2><div class="alerta erro">' + esc(r.erro) + '</div><div class="acoes"><button class="btn sec" data-act="fechar">Fechar</button></div>', true); return; }
    const max = 50, mostra = r.linhas.slice(0, max);
    const st = (x) => (x.erro ? '<span class="chip aviso">não entra: ' + esc(x.erro) + '</span>' : x.avisos.length ? '<span class="mini">' + esc(x.avisos.join('; ')) + '</span>' : '<span class="chip verde">ok</span>');
    abrirSheet('<h2>Importar leads: prévia</h2><p class="sub">' + esc(nome || 'arquivo') + '. Nada foi gravado ainda.</p>' +
      (imobs.length > 1 ? '<label for="csv-imob">Os leads vão para a imobiliária</label><select id="csv-imob">' + imobs.map((i) => '<option value="' + esc(i.id) + '"' + (i.id === imobId ? ' selected' : '') + '>' + esc(i.nome) + '</option>').join('') + '</select>' : '<p class="sub">Vão para ' + esc(nomeImob(imobId)) + (ehImob() ? '' : ', com você como corretor') + '.</p>') +
      '<div class="num"><div class="card"><div class="rot">Entram</div><div class="val">' + r.validas + '</div></div><div class="card"><div class="rot">Não entram</div><div class="val">' + r.comErro + '</div></div></div>' +
      '<div class="rolar"><table class="tab"><thead><tr><th>Linha</th><th>Apelido</th><th>Origem</th><th>Chegada</th>' + (ehImob() ? '<th>Corretor</th>' : '') + '<th>Situação</th></tr></thead><tbody>' +
      mostra.map((x) => '<tr><td>' + x.n + '</td><td>' + esc(x.apelido || '—') + '</td><td>' + esc(L.ORIGENS[x.origem]) + '</td><td>' + esc(fmtData(x.chegada) || 'hoje') + '</td>' + (ehImob() ? '<td>' + esc(x.corretorNome || '—') + '</td>' : '') + '<td>' + st(x) + '</td></tr>').join('') + '</tbody></table></div>' +
      (r.linhas.length > max ? '<p class="nota">Mostrando ' + max + ' de ' + r.linhas.length + ' linhas.</p>' : '') +
      '<p class="nota">Todos entram na etapa Novo. Leads repetidos não são detectados: confira antes.</p>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="csv-confirmar"' + (r.validas ? '' : ' disabled') + '>Importar ' + r.validas + ' lead(s)</button></div>');
  }
  function confirmarCsv() {
    const p = csvPendente; if (!p || !p.r.ok || !p.r.validas) return;
    let novos = L.leadsDoImport(p.r.linhas, p.imobId, hoje(), uid);
    if (!ehImob()) novos = novos.map((l) => Object.assign(l, { corretorId: corAtual().id }));
    db.leads = db.leads.concat(novos); csvPendente = null;
    ui.leads.mes = ''; ui.leads.etapa = ''; salvarUi(); salvar(); fecharSheet(); render(); toast(novos.length + ' lead(s) importado(s).');
  }
  // ---- investimento por origem e mes (so imobiliaria) ----
  function sheetInvest(id, mesPreset) {
    const i0 = id ? db.investimentos.find((x) => x.id === id) : null;
    const v = i0 || { origem: 'meta', mes: mesPreset || mesAtual(), valor: '' };
    abrirSheet('<h2>' + (i0 ? 'Editar investimento' : 'Lançar investimento') + '</h2><p class="sub">Quanto ' + esc(imobAtual().nome) + ' gastou em anúncio por origem no mês. Serve para o custo por lead e por venda.</p><div id="i-erro"></div>' +
      '<div class="grade2"><div><label>Origem</label><select id="i-origem">' + optsDe(L.ORIGENS, v.origem) + '</select></div><div><label>Mês</label><input id="i-mes" type="month" value="' + esc(v.mes) + '"></div></div>' +
      '<label>Valor investido (R$)</label><input id="i-valor" inputmode="decimal" value="' + esc(numStr(v.valor)) + '" placeholder="Ex.: 350">' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="inv-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>' +
      (i0 ? '<div class="acoes"><button class="btn perigo peq" data-act="inv-apagar" data-id="' + esc(i0.id) + '">Apagar</button></div>' : ''));
  }
  function salvarInvest(id) {
    const erro = (m) => { $('#i-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; };
    const txt = String($('#i-valor').value).trim();
    const n = L.normalizarInvest({ id: id || uid(), imobId: imobAtual().id, origem: $('#i-origem').value, mes: $('#i-mes').value, valor: C.parseBRL(txt) }, uid);
    if (!n.mes) return erro('Informe o mês (ano e mês).');
    if (!txt || !(n.valor >= 0)) return erro('Informe o valor (pode ser 0).');
    // Um lancamento por origem e mes: se ja existir outro, este valor substitui o antigo.
    const igual = db.investimentos.find((x) => x.id !== n.id && x.imobId === n.imobId && x.origem === n.origem && x.mes === n.mes);
    db.investimentos = db.investimentos.filter((x) => x !== igual);
    const i = db.investimentos.findIndex((x) => x.id === n.id);
    if (i >= 0) db.investimentos[i] = n; else db.investimentos.push(n);
    ui.leads.mesPainel = n.mes; salvarUi(); salvar(); fecharSheet(); render();
    toast(igual ? 'Valor de ' + L.ORIGENS[n.origem] + ' em ' + E.rotuloMes(n.mes) + ' atualizado.' : 'Investimento salvo.');
  }
  const custo = (v) => (v == null ? '—' : brl(v));
  function filtroMesPainel() {
    const m = ui.leads.mesPainel || mesAtual();
    return { m, html: '<div class="card filtros"><label for="lp-mes" style="margin-top:0">Mês</label><select id="lp-mes">' + optsMeses(m, false) + '</select></div>' };
  }
  function viewPainelImob() {
    const im = imobAtual(), f = filtroMesPainel(), p = L.painelImob(db, im.id, f.m, hoje());
    let h = cabLeads('painel') + f.html + alertaSemContato(p.semContato);
    h += '<div class="num num4"><div class="card"><div class="rot">Vendas no mês</div><div class="val">' + p.vendas + '</div><div class="mini">VGV ' + brl(p.vgv) + '</div></div>' +
      '<div class="card"><div class="rot">Comissão a pagar</div><div class="val">' + brl(p.comissaoAPagar) + '</div><div class="mini">corretor, captador e parceiro</div></div>' +
      '<div class="card"><div class="rot">Leads no mês</div><div class="val">' + p.leads + '</div><div class="mini">' + p.leadsVenda + (p.leadsVenda === 1 ? ' virou venda (' : ' viraram venda (') + pctStr(p.conversao) + ')</div></div>' +
      '<div class="card"><div class="rot">Investimento</div><div class="val">' + brl(p.investimento) + '</div><div class="mini">por lead ' + custo(p.custoLead) + ' · por venda ' + custo(p.custoVenda) + '</div></div></div>';
    h += '<div class="card"><h2>Por corretor</h2>' + (p.porCorretor.length ? '<div class="rolar"><table class="tab"><thead><tr><th>Corretor</th><th class="d">Leads</th><th class="d">Vendas</th><th class="d">Conv.</th><th class="d">Comissão</th></tr></thead><tbody>' +
      p.porCorretor.map((x) => '<tr><td>' + esc(x.nome) + '</td><td class="d">' + x.leads + '</td><td class="d">' + x.vendas + '</td><td class="d">' + (x.leads ? pctStr(x.conversao) : '—') + '</td><td class="d">' + brl(x.comissao) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="vazio">Nenhum corretor vinculado.</div>') +
      '<p class="nota">Leads e vendas: leads que chegaram no mês e quantos deles estão em Venda. Comissão: a parte de cada um nas vendas registradas no mês.</p></div>';
    h += '<div class="card"><h2>Por origem</h2>' + (p.porOrigem.length ? '<div class="rolar"><table class="tab"><thead><tr><th>Origem</th><th class="d">Leads</th><th class="d">Vendas</th><th class="d">Invest.</th><th class="d">Por lead</th></tr></thead><tbody>' +
      p.porOrigem.map((x) => '<tr><td>' + esc(x.rotulo) + (x.custoVenda != null ? '<div class="mini">por venda ' + brl(x.custoVenda) + '</div>' : '') + '</td><td class="d">' + x.leads + '</td><td class="d">' + x.vendas + '</td><td class="d">' + (x.investimento ? brl(x.investimento) : '—') + '</td><td class="d">' + custo(x.custoLead) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="vazio">Sem leads nem investimento neste mês.</div>') + '</div>';
    const invs = db.investimentos.filter((x) => x.imobId === im.id && x.mes === f.m);
    h += '<div class="card"><div class="cab" style="margin:0 0 4px"><h2>Investimento em anúncio</h2><button class="btn sec peq" data-act="inv-novo" data-id="' + f.m + '">+ Lançar</button></div><p class="sub">' + esc(E.rotuloMes(f.m)) + '. Valor lançado à mão (o sistema ainda não lê o Meta nem o Google).</p>' +
      (invs.length ? invs.map((x) => '<div class="linha clic" data-act="inv-editar" data-id="' + esc(x.id) + '"><span>' + esc(L.ORIGENS[x.origem]) + '</span><span class="v">' + brl(x.valor) + '</span></div>').join('') : '<div class="vazio">Nenhum investimento lançado neste mês.</div>') + '</div>';
    return h;
  }
  function viewPainelCorretor() {
    const c = corAtual(), f = filtroMesPainel(), p = L.painelCorretor(db, c.id, f.m, hoje()), res = E.resumoCorretor(db, c.id, hoje()), t = res.total;
    let h = cabLeads('painel') + f.html + alertaSemContato(p.semContato);
    h += '<div class="num num4"><div class="card"><div class="rot">Meus leads no mês</div><div class="val">' + p.leads + '</div><div class="mini">' + p.emAberto + ' em aberto no total</div></div>' +
      '<div class="card"><div class="rot">Viraram venda</div><div class="val">' + p.vendas + '</div><div class="mini">' + (p.leads ? pctStr(p.conversao) + ' dos leads do mês' : 'sem leads no mês') + '</div></div>' +
      '<div class="card"><div class="rot">Comissão a receber</div><div class="val">' + brl(t.aReceber) + '</div><div class="mini">todas as imobiliárias</div></div>' +
      '<div class="card"><div class="rot">Próximo recebimento</div><div class="val">' + (t.proxima ? brl(t.proxima.valor) : '—') + '</div>' + (t.proxima ? '<div class="mini">' + esc(fmtData(t.proxima.data)) + ' · ' + esc(t.proxima.imobNome) + '</div>' : '') + '</div></div>';
    if (t.porImob.length) h += '<div class="card"><h2>A receber por imobiliária</h2>' + t.porImob.map((x) => '<div class="linha"><span>' + esc(x.imobNome) + (x.atrasado > 0 ? '<div class="mini">atrasado ' + brl(x.atrasado) + '</div>' : '') + '</span><span class="v">' + brl(x.aReceber) + '</span></div>').join('') + '</div>';
    const prox = E.linhaDoTempo(res.grupos).filter((m) => m.mes >= mesAtual() && (m.previsto + m.atrasado) > 0).slice(0, 4);
    h += '<div class="card"><h2>Próximos recebimentos, mês a mês</h2>' + (prox.length ? prox.map((m) => '<div class="linha"><span>' + esc(E.rotuloMes(m.mes)) + '<div class="mini">' + m.itens.filter((i) => i.status !== 'recebida').length + ' parcela(s)</div></span><span class="v">' + brl(C.r2(m.previsto + m.atrasado)) + '</span></div>').join('') : '<div class="vazio">Nenhuma parcela prevista.</div>') +
      '<p class="nota"><a href="#/minha">Ver tudo em Minha comissão</a></p></div>';
    return h;
  }

  // ---------- lembretes ----------
  function contatosVisiveis() {
    const cs = db.contatos || [];
    if (ehImob()) { const id = imobAtual().id, nomes = E.corretoresDaImob(db, id).map((c) => c.nome); return cs.filter((c) => c.imobId === id || (!c.imobId && (!c.corretor || nomes.includes(c.corretor)))); }
    return cs.filter((c) => c.corretor === nomeCor() || (!c.corretor && (!c.imobId || idsVisiveis().includes(c.imobId))));
  }
  function atrasadasVisiveis() { return R.parcelasAtrasadas(vendasVisiveis(), ehImob() ? '' : nomeCor(), hoje()); }
  function contarLembretes() {
    const k = R.classificar(contatosVisiveis(), hoje());
    return k.hoje.length + k.atrasados.length + atrasadasVisiveis().length;
  }
  function cardContato(c, quando) {
    const d = c.proximo ? C.diasDesde(hoje(), c.proximo) : null;
    const rot = !c.proximo ? 'Sem data' : d === 0 ? 'Hoje' : d < 0 ? 'Atrasado ' + (-d) + (d === -1 ? ' dia' : ' dias') : fmtData(c.proximo);
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h2>' + esc(c.apelido) + '</h2><span class="chip ' + (quando === 'atrasado' ? 'aviso' : quando === 'hoje' ? 'verde' : 'cinza') + '">' + esc(rot) + '</span></div>' +
      '<div class="sub">' + esc(R.ETAPAS[c.etapa]) + (c.empNome ? ' · ' + esc(c.empNome) : '') + (ehImob() && c.corretor ? ' · ' + esc(c.corretor) : '') + '</div>' +
      (c.obs ? '<div class="mini" style="margin-top:4px">' + esc(c.obs) + '</div>' : '') +
      '<div class="acoes"><button class="btn verde peq" data-act="ct-chamar" data-id="' + esc(c.id) + '">Chamar no WhatsApp</button><button class="btn sec peq" data-act="ct-editar" data-id="' + esc(c.id) + '">Editar</button></div></div>';
  }
  function cardCobranca(x) {
    const v = x.venda, p = x.parcela, d = -C.diasDesde(hoje(), p.data);
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h2>Comissão: ' + esc(v.cliente || 'Cliente') + '</h2><span class="chip aviso">Atrasada ' + d + (d === 1 ? ' dia' : ' dias') + '</span></div>' +
      '<div class="sub">' + esc(p.descricao || 'Parcela') + ' de ' + brl(p.valor) + ' prevista para ' + esc(fmtData(p.data)) + ' · ' + esc(v.empNome) + (p.pagador ? ' · paga por ' + esc(p.pagador) : '') + '</div>' +
      '<div class="acoes"><button class="btn sec peq" data-act="cobrar" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '">Cobrar com educação</button><button class="btn verde peq" data-act="parc-toggle" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '" data-de="lem">Já recebi</button></div></div>';
  }
  function viewLem() {
    const k = R.classificar(contatosVisiveis(), hoje()), atr = atrasadasVisiveis();
    let h = '<div class="cab"><h1>Lembretes</h1><button class="btn peq" data-act="ct-novo">+ Contato</button></div>' +
      '<p class="sub">Quem chamar e quando. O sistema não envia nada sozinho: você toca em "Chamar no WhatsApp", confere a mensagem e envia pelo seu WhatsApp.</p>';
    const bloco = (titulo, n, corpo) => '<h2 class="lem-tit">' + titulo + ' <span class="mini">(' + n + ')</span></h2>' + (n ? corpo : '<div class="vazio peq">Nada aqui.</div>');
    h += bloco('Hoje', k.hoje.length, k.hoje.map((c) => cardContato(c, 'hoje')).join(''));
    h += bloco('Atrasados', k.atrasados.length + atr.length, k.atrasados.map((c) => cardContato(c, 'atrasado')).join('') + atr.map(cardCobranca).join(''));
    h += bloco('Próximos 7 dias', k.proximos.length, k.proximos.map((c) => cardContato(c, 'prox')).join(''));
    const depois = k.depois.concat(k.semData);
    if (depois.length) h += '<h2 class="lem-tit">Mais adiante <span class="mini">(' + depois.length + ')</span></h2>' + depois.map((c) => cardContato(c, 'depois')).join('');
    const enc = contatosVisiveis().filter((c) => c.ativo === false);
    if (enc.length) h += '<details class="card"><summary>Encerrados (' + enc.length + ')</summary>' + enc.map((c) => '<div class="linha"><span>' + esc(c.apelido) + '<div class="mini">' + esc(R.ETAPAS[c.etapa]) + (c.empNome ? ' · ' + esc(c.empNome) : '') + '</div></span><span><button class="linkbtn" data-act="ct-reabrir" data-id="' + esc(c.id) + '">reabrir</button> · <button class="linkbtn" data-act="ct-apagar" data-id="' + esc(c.id) + '">apagar</button></span></div>').join('') + '</details>';
    return h;
  }
  function optsEtapas(sel) { return Object.keys(R.ETAPAS).map((k) => '<option value="' + k + '"' + (k === sel ? ' selected' : '') + '>' + esc(R.ETAPAS[k]) + '</option>').join(''); }
  function sheetContato(id, preset) {
    const c0 = id ? (db.contatos || []).find((x) => x.id === id) : null;
    const c = c0 || Object.assign({ apelido: '', whats: '', empNome: '', etapa: 'novo', obs: '', proximo: hoje(), historico: [] }, preset || {});
    abrirSheet('<h2>' + (c0 ? 'Editar contato' : 'Novo contato') + '</h2><div id="c-erro"></div>' +
      '<label>Apelido do cliente</label><input id="c-ap" maxlength="40" value="' + esc(c.apelido) + '" placeholder="Ex.: Bruna">' +
      '<label>WhatsApp com DDD (opcional, fica salvo só neste aparelho)</label><input id="c-wa" inputmode="tel" autocomplete="off" maxlength="20" value="' + esc(fmtWhats(c.whats) || c.whats) + '" placeholder="Ex.: 71 99999-9999">' +
      '<label>Empreendimento</label><input id="c-emp" maxlength="80" list="c-emp-l" value="' + esc(c.empNome) + '"><datalist id="c-emp-l">' + empsVisiveis().map((e) => '<option value="' + esc(e.nome) + '">').join('') + '</datalist>' +
      '<div class="grade2"><div><label>Etapa</label><select id="c-et">' + optsEtapas(c.etapa) + '</select></div><div><label>Próximo contato</label><input id="c-px" type="date" value="' + esc(c.proximo) + '"></div></div>' +
      '<label>Observação (sem CPF nem dado sensível)</label><textarea id="c-obs" maxlength="200">' + esc(c.obs) + '</textarea>' +
      (c0 && c0.historico.length ? '<h3 style="margin-top:12px">Histórico</h3>' + c0.historico.slice().reverse().slice(0, 8).map((x) => '<div class="linha"><span class="mini">' + esc(fmtData(x.data)) + '</span><span class="mini">' + (x.acao === 'encerrado' ? 'Encerrado' : 'Contato') + ' · ' + esc(R.ETAPAS[x.etapa]) + '</span></div>').join('') : '') +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="ct-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>' +
      (c0 ? '<div class="acoes">' + (c0.ativo ? '<button class="btn sec" data-act="ct-encerrar" data-id="' + esc(id) + '">Encerrar contato</button>' : '') + '<button class="btn perigo" data-act="ct-apagar" data-id="' + esc(id) + '">Apagar</button></div>' : ''));
  }
  function salvarContato(id) {
    const erro = (m) => { $('#c-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('.sheet').scrollTop = 0; };
    const ap = $('#c-ap').value.trim(), waTxt = $('#c-wa').value.trim(), wa = R.normalizarWhats(waTxt), px = $('#c-px').value;
    if (!ap) return erro('Informe o apelido do cliente.');
    if (waTxt && !wa) return erro('O WhatsApp não parece certo. Use DDD + número, ex.: 71 99999-9999.');
    if (px && !R.dataOk(px)) return erro('Data do próximo contato inválida.');
    db.contatos = db.contatos || [];
    const i = db.contatos.findIndex((x) => x.id === id), antigo = i >= 0 ? db.contatos[i] : null;
    const c = { id: antigo ? antigo.id : uid(), apelido: ap.slice(0, 40), whats: wa, empNome: $('#c-emp').value.trim(), etapa: R.ETAPAS[$('#c-et').value] ? $('#c-et').value : 'novo', obs: $('#c-obs').value.trim(), proximo: px, ativo: antigo ? antigo.ativo : true, corretor: antigo ? antigo.corretor : (ehImob() ? '' : nomeCor()), imobId: antigo ? (antigo.imobId || '') : (ehImob() ? imobAtual().id : (imobsVisiveis().length === 1 ? imobsVisiveis()[0].id : '')), historico: antigo ? antigo.historico : [] };
    if (i >= 0) db.contatos[i] = c; else db.contatos.push(c);
    salvar(); fecharSheet(); render(); toast(antigo ? 'Contato salvo.' : 'Lembrete criado.');
  }
  // Mensagem editavel + link do WhatsApp. Depois de abrir o WhatsApp, o corretor diz o que aconteceu.
  function sheetChamar(id) {
    const c = (db.contatos || []).find((x) => x.id === id); if (!c) return;
    const txt = R.preencher(modelo(c.etapa), { apelido: c.apelido, empreendimento: c.empNome });
    abrirSheet('<h2>Chamar ' + esc(c.apelido) + '</h2><div class="sub">' + esc(R.ETAPAS[c.etapa]) + (c.whats ? ' · ' + esc(fmtWhats(c.whats)) : '') + '</div>' +
      '<label for="w-texto">Mensagem (pode editar antes de enviar)</label><textarea id="w-texto" rows="6" maxlength="1000">' + esc(txt) + '</textarea>' +
      (c.whats ? '' : '<p class="nota">Sem número salvo: o WhatsApp vai abrir para você escolher o contato.</p>') +
      '<a class="btn verde bloco" style="margin-top:10px" id="w-link" target="_blank" rel="noopener" data-act="wa-abrir" href="#">Abrir no WhatsApp</a>' +
      '<p class="nota">Nada é enviado sozinho: a mensagem abre no seu WhatsApp e você decide se envia.</p>' +
      '<div id="depois" class="card" style="margin-top:12px"><h3>Depois de chamar</h3><p class="sub">Feito? Escolha quando lembrar de novo.</p>' +
      '<div class="acoes">' + [2, 7, 15].map((d) => '<button class="btn sec peq" data-act="ct-adiar" data-id="' + esc(c.id) + '" data-dias="' + d + '">Lembrar em ' + d + ' dias</button>').join('') + '</div>' +
      '<div class="acoes"><button class="btn perigo peq" data-act="ct-encerrar" data-id="' + esc(c.id) + '">Encerrar contato</button><button class="btn sec peq" data-act="fechar">Agora não</button></div></div>');
    atualizarLinkWhats(c.whats);
  }
  function atualizarLinkWhats(num) {
    const a = $('#w-link'), t = $('#w-texto'); if (!a || !t) return;
    if (num !== undefined) a.dataset.num = num || '';
    const n = a.dataset.num || '';
    a.href = n ? R.linkWhats(n, t.value) : 'https://wa.me/?text=' + encodeURIComponent(t.value);
  }
  function sheetCobrar(vendaId, parcelaId) {
    const v = db.vendas.find((x) => x.id === vendaId), p = v && (v.parcelas || []).find((x) => x.id === parcelaId); if (!p) return;
    const txt = R.mensagemCobranca(modelo('cobranca'), v, p, p.valor, fmtData);
    abrirSheet('<h2>Cobrar com educação</h2><div class="sub">' + esc(p.descricao || 'Parcela') + ' de ' + brl(p.valor) + ' · ' + esc(v.cliente) + ' · prevista para ' + esc(fmtData(p.data)) + '</div>' +
      '<label for="w-texto">Mensagem para quem paga' + (p.pagador ? ' (' + esc(p.pagador) + ')' : '') + '</label><textarea id="w-texto" rows="6" maxlength="1000">' + esc(txt) + '</textarea>' +
      '<a class="btn verde bloco" style="margin-top:10px" id="w-link" target="_blank" rel="noopener" data-act="wa-abrir" href="#">Abrir no WhatsApp</a>' +
      '<p class="nota">Nada é enviado sozinho: o WhatsApp abre para você escolher o contato e decidir se envia. O modelo desta mensagem fica em Ajustes.</p>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Fechar</button><button class="btn verde" data-act="parc-toggle" data-id="' + esc(v.id) + '" data-pid="' + esc(p.id) + '" data-de="lem">Já recebi</button></div>');
    atualizarLinkWhats('');
  }

  // ---------- minha comissao ----------
  function cardVendaMinha(x) {
    const v = x.venda;
    return '<div class="card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><h2>' + esc(v.cliente || 'Cliente') + '</h2><span class="v" style="font-weight:650;color:var(--navy)">' + brl(x.minha) + '</span></div>' +
      '<div class="sub">' + esc(v.empNome) + ' · venda em ' + esc(fmtData(v.data)) + ' · comissão total ' + brl(x.total) + '</div>' +
      '<div style="margin-top:8px">' + barrasPartes(x, x.papeis) + '</div>' +
      '<h3 style="margin:10px 0 2px">Parcelas (a sua parte)</h3>' +
      (x.parcelas.length ? x.parcelas.map((p) => linhaParcela(v, p, { minha: p.minha, remover: false })).join('') : '<p class="mini">Nenhuma parcela cadastrada.</p>') +
      (x.semParcela > 0 ? '<p class="nota">' + brl(x.semParcela) + ' da comissão total ainda sem parcela cadastrada.</p>' : '') +
      '<div class="acoes"><button class="btn sec peq" data-act="venda-ver" data-id="' + esc(v.id) + '">Ver venda e parcelas</button></div></div>';
  }
  const ST_ITEM = { recebida: ['Recebida', 'verde'], atrasada: ['Atrasada', 'aviso'], prevista: ['Prevista', 'cinza'] };
  function viewLinhaTempo(grupos) {
    const meses = E.linhaDoTempo(grupos); if (!meses.length) return '';
    const varias = grupos.length > 1;
    return '<div class="card"><h2>Mês a mês</h2><p class="sub">Quando cada parcela da sua parte entra (recebida no mês em que entrou; as outras no mês previsto).</p>' +
      meses.map((m) => '<div class="mes"><div class="mes-l"><b>' + esc(E.rotuloMes(m.mes)) + '</b><span class="v">' + brl(m.total) + '</span></div>' +
        '<div class="mini">' + [m.recebido ? 'recebido ' + brl(m.recebido) : '', m.previsto ? 'previsto ' + brl(m.previsto) : '', m.atrasado ? 'atrasado ' + brl(m.atrasado) : ''].filter(Boolean).join(' · ') + '</div>' +
        m.itens.map((i) => '<div class="item"><span>' + esc(fmtData(i.data).slice(0, 5)) + ' · ' + esc(i.cliente || 'Cliente') + (varias ? ' · ' + esc(i.imobNome) : '') + ' <span class="chip ' + ST_ITEM[i.status][1] + '">' + ST_ITEM[i.status][0] + '</span></span><span class="v">' + brl(i.valor) + '</span></div>').join('') + '</div>').join('') + '</div>';
  }
  function viewMinha() {
    let quem, res, h;
    if (ehImob()) {
      const nomes = pessoasMinha(); quem = ui.minha;
      h = '<div class="cab"><h1>Comissão do corretor</h1></div><div class="card"><label for="minha-quem" style="margin-top:0">Ver a comissão de</label><select id="minha-quem">' + nomes.map((n) => '<option' + (n === quem ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select><p class="nota">Só as vendas de ' + esc(imobAtual().nome) + '. <a href="#/equipe">Voltar para Equipe</a></p></div>';
      if (!quem) return h + '<div class="vazio">Vincule corretores em Equipe.</div>';
      res = E.resumoPorNome(db, quem, hoje(), imobAtual().id);
    } else {
      const c = corAtual(); quem = c.nome;
      res = E.resumoCorretor(db, c.id, hoje());
      h = '<div class="cab"><h1>Minha comissão</h1></div>';
      const vs = c.vinculos.map((v) => ({ v, im: E.imobPorId(db, v.imobId) })).filter((x) => x.im);
      h += '<div class="card"><h2>Onde você trabalha</h2>' + (vs.length ? vs.map((x) => {
        const pd = E.padraoVenda(db, x.im.id, c.id);
        return '<div class="linha"><span><b>' + esc(x.im.nome) + '</b><div class="mini">' + esc(x.im.cidade || '') + (x.v.desde ? (x.im.cidade ? ' · ' : '') + 'desde ' + esc(fmtData(x.v.desde)) : '') + (x.im.financeiro ? '<br>Financeiro: ' + esc(x.im.financeiro) : '') + '</div></span>' +
          '<span class="v">' + pctStr(pd.rateio.corretor) + '<div class="mini">da comissão de ' + pctStr(pd.pct) + (pd.fonte === 'vinculo' ? ' (combinado seu)' : ' (padrão)') + '</div></span></div>';
      }).join('') : '<p class="sub">Você ainda não está vinculado a nenhuma imobiliária.</p>') + '</div>';
    }
    const t = res.total;
    h += '<p class="sub">A parte de ' + esc(quem) + ' em cada venda, já descontado o que vai para a imobiliária, captador e parceiro. Só registro: o sistema não movimenta dinheiro.</p>';
    h += '<div class="num num4"><div class="card"><div class="rot">A receber (total)</div><div class="val">' + brl(t.aReceber) + '</div></div>' +
      '<div class="card"><div class="rot">Recebido no mês</div><div class="val">' + brl(t.recebidoMes) + '</div></div>' +
      '<div class="card"><div class="rot">Próxima parcela</div><div class="val">' + (t.proxima ? brl(t.proxima.valor) : '—') + '</div>' + (t.proxima ? '<div class="mini">' + esc(fmtData(t.proxima.data)) + ' · ' + esc(t.proxima.cliente) + (ehImob() ? '' : '<br>' + esc(t.proxima.imobNome)) + '</div>' : '') + '</div>' +
      '<div class="card"><div class="rot">Atrasado</div><div class="val"' + (t.atrasado > 0 ? ' style="color:var(--warn-ink)"' : '') + '>' + brl(t.atrasado) + '</div>' + (t.qtdAtrasadas ? '<div class="mini">' + t.qtdAtrasadas + ' parcela(s)</div>' : '') + '</div></div>';
    if (!res.grupos.length) return h + '<div class="vazio">Nenhuma venda com ' + esc(quem) + '.</div>';
    if (!ehImob()) {
      h += '<div class="card"><h2>Por imobiliária</h2>' + t.porImob.map((x) => '<div class="linha"><span><b>' + esc(x.imobNome) + '</b><div class="mini">' + (x.proxima ? 'próxima ' + esc(fmtData(x.proxima.data)) + ': ' + brl(x.proxima.valor) : 'sem parcela prevista') + (x.atrasado > 0 ? ' · <span style="color:var(--warn-ink)">atrasado ' + brl(x.atrasado) + '</span>' : '') + '</div></span><span class="v">' + brl(x.aReceber) + '<div class="mini">a receber</div></span></div>').join('') + '</div>';
    }
    h += viewLinhaTempo(res.grupos);
    h += res.grupos.map((g) => '<h2 class="grupo">' + esc(g.imobNome) + '<span class="mini">' + g.vendas.length + ' venda(s) · a receber ' + brl(g.resumo.aReceber) + '</span></h2>' + g.vendas.map(cardVendaMinha).join('')).join('');
    return h;
  }

  // ---------- equipe (imobiliarias e corretores) ----------
  function parteTexto(cor, imobId) {
    const v = E.vinculo(cor, imobId), pd = E.padraoVenda(db, imobId, cor.id);
    return pctStr(pd.rateio.corretor) + (v && v.pct != null ? ' (combinado)' : ' (padrão)');
  }
  function viewEquipe() {
    const im = imobAtual(), cs = E.corretoresDaImob(db, im.id), rt = im.rateioPadrao;
    let h = '<div class="cab"><h1>Equipe</h1></div>';
    h += '<div class="card"><h2>' + esc(im.nome) + '</h2><div class="sub">' + esc(im.cidade || 'Cidade não informada') + (im.financeiro ? ' · Financeiro: ' + esc(im.financeiro) : '') + '</div>' +
      '<div class="linha"><span>Comissão padrão</span><span class="v">' + pctStr(im.comissaoPadrao) + '</span></div>' +
      '<div class="linha"><span>Rateio padrão</span><span class="v">corretor ' + pctStr(rt.corretor) + ' · captador ' + pctStr(rt.captador) + ' · imobiliária ' + pctStr(rt.imobiliaria) + '</span></div>' +
      '<div class="acoes"><button class="btn sec peq" data-act="imob-editar" data-id="' + esc(im.id) + '">Editar imobiliária</button></div></div>';
    h += '<div class="card"><h2>Corretores vinculados (' + cs.length + ')</h2><p class="sub">Cada corretor vê só a parte dele, separada por imobiliária, com as datas de cada parcela.</p>' +
      (cs.length ? cs.map((c) => {
        const v = E.vinculo(c, im.id), outras = E.imobsDoCorretor(db, c.id).filter((x) => x.id !== im.id).map((x) => x.nome);
        return '<div class="pessoa"><div class="linha"><span><b>' + esc(c.nome) + '</b>' + (c.ativo ? '' : ' <span class="chip cinza">Inativo</span>') +
          '<div class="mini">' + [c.whats ? fmtWhats(c.whats) : 'sem WhatsApp', v && v.desde ? 'desde ' + fmtData(v.desde) : '', outras.length ? 'também em ' + outras.join(', ') : ''].filter(Boolean).map(esc).join(' · ') + '</div></span>' +
          '<span class="v">' + esc(parteTexto(c, im.id)) + '<div class="mini">parte do corretor</div></span></div>' +
          '<div class="parc-acoes"><button class="btn sec peq" data-act="cor-comissao" data-nome="' + esc(c.nome) + '">Ver comissão</button><button class="linkbtn mini" data-act="cor-editar" data-id="' + esc(c.id) + '">editar</button><button class="linkbtn mini" data-act="cor-desv" data-id="' + esc(c.id) + '">desvincular</button></div></div>';
      }).join('') : '<p class="sub">Nenhum corretor vinculado ainda.</p>') +
      '<div class="acoes"><button class="btn" data-act="vinc-abrir">Vincular corretor</button></div></div>';
    const todos = db.corretores;
    h += '<div class="card"><h2>Todos os corretores (' + todos.length + ')</h2><p class="sub">Um corretor pode trabalhar com mais de uma imobiliária.</p>' +
      todos.map((c) => '<div class="linha"><span>' + esc(c.nome) + (c.ativo ? '' : ' <span class="chip cinza">Inativo</span>') + '<div class="mini">' + esc(E.imobsDoCorretor(db, c.id).map((x) => x.nome).join(', ') || 'sem imobiliária') + '</div></span><button class="linkbtn" data-act="cor-editar" data-id="' + esc(c.id) + '">editar</button></div>').join('') +
      '<div class="acoes"><button class="btn sec" data-act="cor-novo">+ Novo corretor</button></div></div>';
    h += '<div class="card"><h2>Imobiliárias (' + db.imobiliarias.length + ')</h2>' +
      db.imobiliarias.map((i) => '<div class="linha"><span><b>' + esc(i.nome) + '</b>' + (i.id === im.id ? ' <span class="chip">Você está aqui</span>' : '') + '<div class="mini">' + esc(i.cidade || '') + (i.cidade ? ' · ' : '') + E.corretoresDaImob(db, i.id).length + ' corretor(es) · ' + E.vendasDaImob(db.vendas, i.id).length + ' venda(s)</div></span><span>' +
        (i.id === im.id ? '' : '<button class="linkbtn" data-act="perfil-ir" data-p="imob:' + esc(i.id) + '">entrar</button> ') + '<button class="linkbtn" data-act="imob-editar" data-id="' + esc(i.id) + '">editar</button></span></div>').join('') +
      '<div class="acoes"><button class="btn sec" data-act="imob-nova">+ Nova imobiliária</button></div></div>';
    return h;
  }
  function sheetImob(id) {
    const i = id ? E.imobPorId(db, id) : E.normalizarImob({ nome: '', cidade: '' }, uid), rt = i.rateioPadrao;
    abrirSheet('<h2>' + (id ? 'Editar imobiliária' : 'Nova imobiliária') + '</h2><div id="i-erro"></div>' +
      '<label>Nome</label><input id="i-nome" maxlength="60" value="' + esc(i.nome) + '" placeholder="Ex.: Imobiliária Boa Vista">' +
      '<label>Cidade</label><input id="i-cid" maxlength="60" value="' + esc(i.cidade) + '" placeholder="Ex.: Salvador">' +
      '<label>Financeiro (opcional: quem paga a comissão, contato)</label><input id="i-fin" maxlength="80" value="' + esc(i.financeiro) + '" placeholder="Ex.: Paula, (71) 3333-0000">' +
      '<div class="grade2"><div><label>Comissão padrão (%)</label><input id="i-com" inputmode="decimal" value="' + esc(numStr(i.comissaoPadrao)) + '"></div><div></div></div>' +
      '<h3 style="margin-top:12px">Rateio padrão (%)</h3><div class="grade3"><div><label>Corretor</label><input id="i-rc" inputmode="decimal" value="' + esc(numStr(rt.corretor)) + '"></div><div><label>Captador</label><input id="i-rp" inputmode="decimal" value="' + esc(numStr(rt.captador)) + '"></div><div><label>Imobiliária</label><input id="i-ri" inputmode="decimal" value="' + esc(numStr(rt.imobiliaria)) + '"></div></div>' +
      '<p class="nota">Vale para vendas novas. Um corretor pode ter uma parte própria combinada no vínculo dele.</p>' +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="imob-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>' +
      (id ? '<div class="acoes"><button class="btn perigo" data-act="imob-apagar" data-id="' + esc(id) + '">Apagar imobiliária</button></div>' : ''));
  }
  function salvarImob(id) {
    const erro = (m) => { $('#i-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; };
    const nome = $('#i-nome').value.trim(), com = C.parseBRL($('#i-com').value);
    const rateio = { corretor: C.parseBRL($('#i-rc').value), captador: C.parseBRL($('#i-rp').value), imobiliaria: C.parseBRL($('#i-ri').value) };
    if (!nome) return erro('Digite o nome da imobiliária.');
    if (db.imobiliarias.some((x) => x.id !== id && x.nome.toLowerCase() === nome.toLowerCase())) return erro('Já existe uma imobiliária com esse nome.');
    if (!(com > 0 && com <= 100)) return erro('A comissão padrão deve ficar entre 0 e 100%.');
    try { C.ratear(1, rateio); } catch (e) { return erro('O rateio padrão precisa somar 100%.'); }
    const dados = E.normalizarImob({ id: id || uid(), nome, cidade: $('#i-cid').value.trim(), financeiro: $('#i-fin').value.trim(), comissaoPadrao: com, rateioPadrao: rateio }, uid);
    if (id) db.imobiliarias = db.imobiliarias.map((x) => (x.id === id ? dados : x)); else db.imobiliarias.push(dados);
    salvar(); fecharSheet(); render(); toast(id ? 'Imobiliária salva.' : 'Imobiliária cadastrada. Toque em "entrar" para ver como ela.');
  }
  function apagarImobFluxo(id) {
    const i = E.imobPorId(db, id), chk = E.podeApagarImob(db, id); if (!i) return;
    if (chk.ultima) { toast('Mantenha ao menos uma imobiliária.'); return; }
    const fim = (novo) => { db = Object.assign({}, novo, { leads: (novo.leads || []).filter((l) => l.imobId !== id), investimentos: (novo.investimentos || []).filter((x) => x.imobId !== id) }); ajustarUi(); salvar(); salvarUi(); fecharSheet(); if (location.hash === '#/equipe' && !ehImob()) location.hash = '#/minha'; render(); toast('Imobiliária apagada.'); };
    if (chk.vendas > 0) {
      const outras = db.imobiliarias.filter((x) => x.id !== id);
      abrirSheet('<h2>Mover as vendas antes</h2><p class="sub">' + esc(i.nome) + ' tem ' + chk.vendas + ' venda(s)' + (chk.empreendimentos ? ' e ' + chk.empreendimentos + ' empreendimento(s)' : '') + '. Para não perder a comissão de ninguém, elas vão para outra imobiliária.</p>' +
        '<label>Mover para</label><select id="mv-para">' + outras.map((x) => '<option value="' + esc(x.id) + '">' + esc(x.nome) + '</option>').join('') + '</select>' +
        '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn perigo" data-act="imob-mover" data-id="' + esc(id) + '">Mover e apagar</button></div>', true);
      return;
    }
    confirmar('Apagar imobiliária?', 'Apagar "' + i.nome + '"' + (chk.empreendimentos ? ', com ' + chk.empreendimentos + ' empreendimento(s) da tabela dela' : '') + '. ' + (function () { const nl = db.leads.filter((l) => l.imobId === id).length; return nl ? 'Os ' + nl + ' lead(s) dela também são apagados. ' : ''; })() + 'Os corretores continuam cadastrados, só perdem o vínculo com ela. Não dá para desfazer.', 'Apagar', () => fim(E.apagarImob(db, id)));
  }
  function sheetVincular() {
    const im = imobAtual(), fora = db.corretores.filter((c) => c.ativo && !E.vinculo(c, im.id));
    abrirSheet('<h2>Vincular corretor</h2><p class="sub">A ' + esc(im.nome) + '.</p><div id="vc-erro"></div>' +
      (fora.length ? '<label>Corretor já cadastrado</label><select id="vc-cor">' + fora.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.nome) + ' (' + esc(E.imobsDoCorretor(db, c.id).map((x) => x.nome).join(', ') || 'sem imobiliária') + ')</option>').join('') + '</select>' +
        '<div class="grade2"><div><label>Desde</label><input id="vc-desde" type="date" value="' + hoje() + '"></div><div><label>Parte do corretor (%, opcional)</label><input id="vc-pct" inputmode="decimal" placeholder="padrão ' + esc(numStr(im.rateioPadrao.corretor)) + '"></div></div>' +
        '<div class="acoes"><button class="btn" data-act="vinc-salvar">Vincular</button></div>' : '<p class="sub">Todos os corretores ativos já estão vinculados aqui.</p>') +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn sec" data-act="cor-novo" data-imob="' + esc(im.id) + '">Cadastrar corretor novo</button></div>');
  }
  function pctOpc(txt) { const t = String(txt || '').trim(); if (!t) return { ok: true, v: null }; const n = C.parseBRL(t); return { ok: n >= 0 && n <= 100, v: n }; }
  function sheetCorretor(id, imobPreset) {
    const c = id ? E.corPorId(db, id) : { nome: '', apelido: '', whats: '', ativo: true, vinculos: imobPreset ? [{ imobId: imobPreset, desde: hoje(), pct: null }] : [] };
    abrirSheet('<h2>' + (id ? 'Editar corretor' : 'Novo corretor') + '</h2><div id="k-erro"></div>' +
      '<label>Nome completo</label><input id="k-nome" maxlength="60" value="' + esc(c.nome) + '" placeholder="Ex.: Ana Souza">' +
      '<div class="grade2"><div><label>Apelido</label><input id="k-ap" maxlength="30" value="' + esc(c.apelido) + '" placeholder="Ex.: Ana"></div><div><label>WhatsApp</label><input id="k-wa" inputmode="tel" maxlength="20" value="' + esc(fmtWhats(c.whats)) + '" placeholder="(71) 99999-0000"></div></div>' +
      '<label class="check"><input type="checkbox" id="k-ativo"' + (c.ativo ? ' checked' : '') + '> Ativo (desmarque para tirar das vendas novas sem apagar o histórico)</label>' +
      '<h3 style="margin-top:14px">Imobiliárias onde trabalha</h3><p class="nota">Marque uma ou mais. A parte própria é opcional: vazia, vale o rateio padrão da imobiliária.</p>' +
      db.imobiliarias.map((i) => {
        const v = E.vinculo(c, i.id);
        return '<div class="vinc"><label class="check" style="margin-top:0"><input type="checkbox" class="kv-chk" data-imob="' + esc(i.id) + '"' + (v ? ' checked' : '') + '> <b>' + esc(i.nome) + '</b>' + (i.cidade ? ' · ' + esc(i.cidade) : '') + '</label>' +
          '<div class="grade2"><div><label>Desde</label><input type="date" class="kv-desde" data-imob="' + esc(i.id) + '" value="' + esc(v ? v.desde : hoje()) + '"></div><div><label>Parte do corretor (%)</label><input class="kv-pct" data-imob="' + esc(i.id) + '" inputmode="decimal" value="' + esc(v && v.pct != null ? numStr(v.pct) : '') + '" placeholder="padrão ' + esc(numStr(i.rateioPadrao.corretor)) + '"></div></div></div>';
      }).join('') +
      '<div class="acoes"><button class="btn sec" data-act="fechar">Cancelar</button><button class="btn" data-act="cor-salvar" data-id="' + esc(id || '') + '">Salvar</button></div>');
  }
  function salvarCorretor(id) {
    const erro = (m) => { $('#k-erro').innerHTML = '<div class="alerta erro">' + esc(m) + '</div>'; $('#sheet .painel, #sheet > div') && $('#k-erro').scrollIntoView({ block: 'nearest' }); };
    const nome = $('#k-nome').value.trim().replace(/\s+/g, ' ');
    if (!nome) return erro('Digite o nome do corretor.');
    if (db.corretores.some((x) => x.id !== id && x.nome.toLowerCase() === nome.toLowerCase())) return erro('Já existe um corretor com esse nome. Use um sobrenome para diferenciar.');
    const wa = $('#k-wa').value.trim(), whats = R.normalizarWhats(wa);
    if (wa && !whats) return erro('WhatsApp inválido. Use DDD e número, ex.: (71) 99999-0000.');
    const vinculos = [];
    for (const ch of $$('.kv-chk')) {
      if (!ch.checked) continue;
      const im = ch.dataset.imob, pc = pctOpc($('.kv-pct[data-imob="' + im + '"]').value);
      if (!pc.ok) return erro('A parte do corretor em ' + nomeImob(im) + ' deve ficar entre 0 e 100%.');
      vinculos.push({ imobId: im, desde: $('.kv-desde[data-imob="' + im + '"]').value, pct: pc.v });
    }
    const base = { nome, apelido: $('#k-ap').value.trim() || nome.split(' ')[0], whats, ativo: $('#k-ativo').checked, vinculos };
    if (id) {
      if (E.corPorId(db, id).nome !== nome) db = E.renomearCorretor(db, id, nome);
      db.corretores = db.corretores.map((x) => (x.id === id ? E.normalizarCorretor(Object.assign({ id }, base), uid) : x));
    } else db.corretores.push(E.normalizarCorretor(Object.assign({ id: uid() }, base), uid));
    ajustarUi(); salvar(); salvarUi(); fecharSheet(); render();
    toast(id ? 'Corretor salvo.' : (vinculos.length ? 'Corretor cadastrado e vinculado.' : 'Corretor cadastrado, ainda sem imobiliária.'));
  }

  // ---------- modelos de mensagem (em Ajustes) ----------
  function viewModelos() {
    const ks = Object.keys(R.ETAPAS).concat('cobranca');
    return '<div class="card"><h2>Mensagens do WhatsApp</h2><p class="sub">Modelos usados em Lembretes. Use {apelido} e {empreendimento}; na cobrança, {cliente}, {empreendimento}, {data} e {valor}.</p>' +
      ks.map((k) => '<label for="m-' + k + '">' + esc(k === 'cobranca' ? 'Cobrança de parcela de comissão' : R.ETAPAS[k]) + '</label><textarea id="m-' + k + '" class="m-txt" data-k="' + k + '" rows="3" maxlength="600">' + esc(modelo(k)) + '</textarea>').join('') +
      '<div class="acoes"><button class="btn" data-act="mod-salvar">Salvar mensagens</button><button class="btn sec" data-act="mod-padrao">Voltar ao padrão</button></div></div>';
  }
  function salvarModelos() {
    const mods = {};
    $$('.m-txt').forEach((t) => { const k = t.dataset.k, v = t.value.trim(), pad = k === 'cobranca' ? R.MODELO_COBRANCA : R.MODELOS[k]; if (v && v !== pad) mods[k] = v.slice(0, 600); });
    db.ajustes.modelos = mods; salvar(); render(); toast('Mensagens salvas.');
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
    h += '<button class="btn bloco" data-act="aj-salvar">Salvar ajustes</button><p class="nota">Imobiliárias, comissão padrão e corretores ficam em Equipe (perfil da imobiliária).</p>';
    h += viewModelos();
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
    taxas.sort((x, y) => x.ate - y.ate);
    Object.assign(a, { taxas, sistema: $('#a-sis').value === 'sac' ? 'sac' : 'price', prazo, pctFin: pf, pctRenda: pr });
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
      confirmar('Importar backup?', 'Isso substitui os dados atuais (' + d.empreendimentos.length + ' empreendimentos, ' + d.vendas.length + ' vendas, ' + d.contatos.length + ' contatos e ' + d.leads.length + ' leads do arquivo). Exporte antes se quiser guardar os atuais.', 'Importar', () => { db = d; ajustarUi(); salvar(); salvarUi(); fecharSheet(); render(); toast('Backup importado.'); });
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
    lem: '<svg viewBox="0 0 24 24"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6M10 19a2 2 0 0 0 4 0"/></svg>',
    minha: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/></svg>',
    equipe: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 3-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5M18 14c2 .6 3 2.4 3 5"/></svg>',
    leads: '<svg viewBox="0 0 24 24"><path d="M3 5h18l-7 8v6l-4 2v-8z"/></svg>',
    aj: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>'
  };
  function renderTopo() {
    const opt = (v, t) => '<option value="' + esc(v) + '"' + (ui.perfil === v ? ' selected' : '') + '>' + esc(t) + '</option>';
    $('#topo').className = 'topo';
    $('#topo').innerHTML = '<div class="topo-l1"><span class="marca">Plano Corretor</span><span class="demo">demonstração</span><a class="engr" href="#/ajustes" aria-label="Ajustes"' + (parseRota().nome === 'ajustes' ? ' aria-current="page"' : '') + '>' + ICONS.aj + '</a></div>' +
      '<div class="quem"><label for="perfil">Ver como</label><select id="perfil">' +
      '<optgroup label="Imobiliárias">' + db.imobiliarias.map((i) => opt('imob:' + i.id, 'Imobiliária: ' + i.nome)).join('') + '</optgroup>' +
      '<optgroup label="Corretores">' + db.corretores.map((c) => opt('cor:' + c.id, 'Corretor: ' + c.nome + (c.ativo ? '' : ' (inativo)'))).join('') + '</optgroup></select></div>';
  }
  function renderNav(r) {
    const n = contarLembretes();
    const itens = [['emp', 'Imóveis', '#/emp'], ['sim', 'Simular', '#/sim'], ['leads', 'Leads', '#/leads'], ['lem', 'Lembretes', '#/lem'], ['com', 'Comissões', '#/com'], ehImob() ? ['equipe', 'Equipe', '#/equipe'] : ['minha', 'Comissão', '#/minha']];
    const atual = (k) => r.nome === k || (ehImob() && r.nome === 'minha' && k === 'equipe');
    $('#nav').innerHTML = itens.map((i) => '<a href="' + i[2] + '"' + (atual(i[0]) ? ' aria-current="page"' : '') + '><span class="ic">' + ICONS[i[0]] + (i[0] === 'lem' && n ? '<b class="cont" aria-label="' + n + ' para hoje ou atrasados">' + (n > 99 ? '99+' : n) + '</b>' : '') + '</span>' + i[1] + '</a>').join('');
  }
  function parseRota() {
    const h = location.hash.replace(/^#\/?/, '').split('/');
    const n = h[0] || 'emp';
    if (n === 'p') return { nome: 'p', arg: h.slice(1).join('/') };
    if (n === 'sim' || n === 'com' || n === 'ajustes' || n === 'lem' || n === 'minha' || n === 'equipe' || n === 'leads') return { nome: n, arg: h[1] };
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
    else if (r.nome === 'lem') h = viewLem();
    else if (r.nome === 'minha') h = viewMinha();
    else if (r.nome === 'equipe') h = ehImob() ? viewEquipe() : viewMinha();
    else if (r.nome === 'leads') h = viewLeads(r.arg);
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
      case 'perfil-ir': ui.perfil = el.dataset.p; ajustarUi(); salvarUi(); window.scrollTo(0, 0); render(); toast('Agora você vê como ' + nomeImob(ui.perfil.slice(5)) + '.'); break;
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
      case 'venda-apagar': { const v = db.vendas.find((x) => x.id === id); if (v) confirmar('Apagar venda?', 'Apagar o registro de "' + (v.cliente || 'cliente') + '" e suas parcelas. Não dá para desfazer.', 'Apagar', () => { db.vendas = db.vendas.filter((x) => x.id !== id); db.leads.forEach((l) => { if (l.vendaId === id) l.vendaId = ''; }); salvar(); fecharSheet(); render(); toast('Venda apagada.'); }); break; }
      case 'parc-add': {
        const v = db.vendas.find((x) => x.id === id); if (!v) break;
        const data = $('#p-data').value, valor = C.parseBRL($('#p-val').value), rec = $('#p-rec').checked;
        if (!R.dataOk(data) || !(valor > 0)) { $('#p-erro').innerHTML = '<div class="alerta erro">Informe a data e um valor maior que zero.</div>'; break; }
        v.parcelas = v.parcelas || [];
        v.parcelas.push({ id: uid(), descricao: $('#p-desc').value.trim().slice(0, 60) || 'Parcela', data, valor, recebida: rec, recebidaEm: rec ? hoje() : '', pagador: $('#p-pag').value.trim().slice(0, 60) });
        salvar(); render(); sheetVendaVer(id); toast('Parcela adicionada.'); break;
      }
      case 'parc-toggle': {
        const v = db.vendas.find((x) => x.id === id), p = v && (v.parcelas || []).find((x) => x.id === el.dataset.pid); if (!p) break;
        p.recebida = !p.recebida; p.recebidaEm = p.recebida ? hoje() : '';
        salvar(); render();
        if (el.dataset.de === 'lem') fecharSheet(); else if ($('#sheet').firstChild && $('#p-data')) sheetVendaVer(id);
        toast(p.recebida ? 'Parcela marcada como recebida.' : 'Recebimento desfeito.'); break;
      }
      case 'parc-del': {
        const v = db.vendas.find((x) => x.id === id), p = v && (v.parcelas || []).find((x) => x.id === el.dataset.pid); if (!p) break;
        confirmar('Remover parcela?', 'Remover "' + (p.descricao || 'Parcela') + '" de ' + brl(p.valor) + '. Não dá para desfazer.', 'Remover', () => { v.parcelas = v.parcelas.filter((x) => x.id !== p.id); salvar(); render(); sheetVendaVer(id); toast('Parcela removida.'); });
        break;
      }
      case 'cobrar': sheetCobrar(id, el.dataset.pid); break;
      case 'sim-lembrete': {
        const r = simAtual();
        sheetContato('', { apelido: ui.sim.cliente || '', empNome: r && r.emp ? r.emp.nome : '', etapa: 'simulacao', proximo: R.addDias(hoje(), 2), obs: r && r.renda ? 'Simulação com renda de ' + brl(r.renda) + '.' : '' });
        break;
      }
      case 'ct-novo': sheetContato(''); break;
      case 'ct-editar': sheetContato(id); break;
      case 'ct-salvar': salvarContato(id); break;
      case 'ct-chamar': sheetChamar(id); break;
      case 'wa-abrir': { atualizarLinkWhats(); const d = $('#depois'); if (d) { d.classList.add('foco'); setTimeout(() => d.scrollIntoView({ block: 'nearest' }), 50); } break; }
      case 'ct-adiar': {
        const i = (db.contatos || []).findIndex((x) => x.id === id); if (i < 0) break;
        const dias = parseInt(el.dataset.dias, 10) || 2;
        db.contatos[i] = R.adiar(db.contatos[i], dias, hoje()); salvar(); fecharSheet(); render(); toast('Vou lembrar em ' + dias + ' dias.'); break;
      }
      case 'ct-encerrar': {
        const i = (db.contatos || []).findIndex((x) => x.id === id); if (i < 0) break;
        db.contatos[i] = R.encerrar(db.contatos[i], hoje()); salvar(); fecharSheet(); render(); toast('Contato encerrado.'); break;
      }
      case 'ct-reabrir': {
        const c = (db.contatos || []).find((x) => x.id === id); if (!c) break;
        c.ativo = true; if (!R.dataOk(c.proximo) || c.proximo < hoje()) c.proximo = hoje(); salvar(); render(); toast('Contato reaberto.'); break;
      }
      case 'ct-apagar': {
        const c = (db.contatos || []).find((x) => x.id === id); if (!c) break;
        confirmar('Apagar contato?', 'Apagar "' + c.apelido + '" e o histórico dele. Não dá para desfazer.', 'Apagar', () => { db.contatos = db.contatos.filter((x) => x.id !== id); salvar(); fecharSheet(); render(); toast('Contato apagado.'); });
        break;
      }
      case 'mod-salvar': salvarModelos(); break;
      case 'mod-padrao': confirmar('Voltar ao padrão?', 'As mensagens que você editou voltam ao texto original.', 'Voltar ao padrão', () => { db.ajustes.modelos = {}; salvar(); fecharSheet(); render(); toast('Mensagens no padrão.'); }); break;
      case 'tx-add': $('#tx-lista').insertAdjacentHTML('beforeend', txRow()); break;
      case 'tx-del': { if ($$('#tx-lista .tx-row').length > 1) el.closest('.tx-row').remove(); else toast('Mantenha ao menos uma faixa.'); break; }
      case 'aj-salvar': salvarAjustes(); break;
      case 'imob-nova': sheetImob(''); break;
      case 'imob-editar': sheetImob(id); break;
      case 'imob-salvar': salvarImob(id); break;
      case 'imob-apagar': apagarImobFluxo(id); break;
      case 'imob-mover': {
        const para = $('#mv-para').value, i = E.imobPorId(db, id), dest = E.imobPorId(db, para); if (!i || !dest) break;
        confirmar('Mover e apagar?', 'As vendas, empreendimentos e leads de "' + i.nome + '" passam para "' + dest.nome + '", e "' + i.nome + '" é apagada. Não dá para desfazer.', 'Mover e apagar', () => {
          const mv = (x) => (x.imobId === id ? Object.assign({}, x, { imobId: para }) : x);
          db = E.apagarImob(E.moverVendas(Object.assign({}, db, { leads: db.leads.map(mv), investimentos: db.investimentos.map(mv) }), id, para), id); ajustarUi(); salvar(); salvarUi(); fecharSheet(); render(); toast('Vendas movidas para ' + dest.nome + '.');
        }); break;
      }
      case 'vinc-abrir': sheetVincular(); break;
      case 'vinc-salvar': {
        const c = E.corPorId(db, $('#vc-cor').value), pc = pctOpc($('#vc-pct').value); if (!c) break;
        if (!pc.ok) { $('#vc-erro').innerHTML = '<div class="alerta erro">A parte do corretor deve ficar entre 0 e 100%.</div>'; break; }
        const nv = E.vincular(c, imobAtual().id, $('#vc-desde').value, pc.v);
        db.corretores = db.corretores.map((x) => (x.id === c.id ? nv : x)); salvar(); fecharSheet(); render(); toast(c.nome + ' vinculado a ' + imobAtual().nome + '.'); break;
      }
      case 'cor-novo': sheetCorretor('', el.dataset.imob || ''); break;
      case 'cor-editar': sheetCorretor(id); break;
      case 'cor-salvar': salvarCorretor(id); break;
      case 'cor-comissao': ui.minha = el.dataset.nome; salvarUi(); location.hash = '#/minha'; break;
      case 'cor-desv': {
        const c = E.corPorId(db, id), im = imobAtual(); if (!c) break;
        const n = E.vendasDoCorretor(E.vendasDaImob(db.vendas, im.id), c).length;
        confirmar('Desvincular ' + c.nome + '?', c.nome + ' deixa de aparecer nas vendas novas de ' + im.nome + '.' + (n ? ' As ' + n + ' venda(s) já registradas continuam com as parcelas e a parte dele.' : ''), 'Desvincular', () => {
          db.corretores = db.corretores.map((x) => (x.id === id ? E.desvincular(x, im.id) : x)); ajustarUi(); salvar(); salvarUi(); fecharSheet(); render(); toast('Desvinculado.');
        }); break;
      }
      case 'lead-novo': sheetLead(''); break;
      case 'lead-editar': sheetLead(id); break;
      case 'lead-salvar': salvarLead(id); break;
      case 'lead-hoje': $('#l-ult').value = hoje(); break;
      case 'lead-venda': leadParaVenda(id); break;
      case 'lead-apagar': { const l = db.leads.find((x) => x.id === id); if (l) confirmar('Apagar lead?', 'Apagar "' + l.apelido + '".' + (l.vendaId ? ' A venda registrada continua.' : '') + ' Não dá para desfazer.', 'Apagar', () => { db.leads = db.leads.filter((x) => x.id !== id); salvar(); fecharSheet(); render(); toast('Lead apagado.'); }); break; }
      case 'csv-exportar': exportarCSV(); break;
      case 'csv-confirmar': confirmarCsv(); break;
      case 'inv-novo': sheetInvest('', id); break;
      case 'inv-editar': sheetInvest(id); break;
      case 'inv-salvar': salvarInvest(id); break;
      case 'inv-apagar': { const x = db.investimentos.find((i) => i.id === id); if (x) confirmar('Apagar investimento?', 'Apagar ' + L.ORIGENS[x.origem] + ' em ' + E.rotuloMes(x.mes) + ' (' + brl(x.valor) + ').', 'Apagar', () => { db.investimentos = db.investimentos.filter((i) => i.id !== id); salvar(); fecharSheet(); render(); toast('Investimento apagado.'); }); break; }
      case 'exportar': exportar(); break;
      case 'restaurar': confirmar('Restaurar dados de exemplo?', 'Todos os dados atuais (inclusive leads e investimentos) serão substituídos pelos dados de exemplo. Exporte um backup antes se precisar.', 'Restaurar', () => { db = normalizar(S.make(hoje())); ui.sim = { empId: '', unitId: '', renda: '', cliente: '' }; ui.leads = { mes: '', etapa: '', cor: '', mesPainel: '' }; ajustarUi(); salvar(); salvarUi(); fecharSheet(); location.hash = '#/emp'; render(); toast('Dados de exemplo restaurados.'); }); break;
      default: break;
    }
  });
  function aoMudar(ev) {
    const el = ev.target;
    if (el.id === 'perfil') { ui.perfil = el.value; ui.leads.cor = ''; ajustarUi(); salvarUi(); if (/^#\/(equipe|emp\/)/.test(location.hash) || (location.hash === '#/minha' && ehImob())) location.hash = ehImob() ? '#/equipe' : '#/minha'; render(); return; }
    if (el.id === 'v-imob') {
      const i = el.value;
      $('#v-emp').innerHTML = optsEmpImob(i, ''); $('#v-outro').hidden = false; $('#v-un').innerHTML = '<option value="">Sem tabela</option>';
      if ($('#v-cor').tagName === 'SELECT') $('#v-cor').innerHTML = optsCor(i, '');
      $('#v-cap').innerHTML = optsCap(i, '');
      aplicarPadraoVenda(); return;
    }
    if (el.id === 'v-cor') { aplicarPadraoVenda(); return; }
    if (el.id === 'minha-quem') { ui.minha = el.value; salvarUi(); render(); return; }
    if (el.id === 'imp') { importar(el.files && el.files[0]); el.value = ''; return; }
    if (el.id === 'lead-csv') { lerCsvLeads(el.files && el.files[0]); el.value = ''; return; }
    if (el.id === 'csv-imob') { if (csvPendente) previaCsv(csvPendente.texto, csvPendente.nome, el.value); return; }
    if (el.id === 'lf-mes' || el.id === 'lf-etapa' || el.id === 'lf-cor' || el.id === 'lp-mes') {
      ui.leads[{ 'lf-mes': 'mes', 'lf-etapa': 'etapa', 'lf-cor': 'cor', 'lp-mes': 'mesPainel' }[el.id]] = el.value; salvarUi(); render(); return;
    }
    if (el.id === 'l-imob' && $('#l-cor') && $('#l-cor').tagName === 'SELECT') {
      $('#l-cor').innerHTML = '<option value="">Sem corretor</option>' + corsDaImob(el.value).map((c) => '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>').join(''); return;
    }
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
    if (['v-rc', 'v-rp', 'v-ri', 'v-rx'].includes(el.id)) atualizarSoma();
    if (el.id === 'w-texto') atualizarLinkWhats();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $('#sheet').firstChild) fecharSheet(); });
  window.addEventListener('hashchange', render);

  carregar();
  render();
})();
