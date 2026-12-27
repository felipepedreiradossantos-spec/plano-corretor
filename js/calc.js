/* Plano Corretor: funcoes de calculo (puras, sem DOM). Testadas em test/calc.test.js */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;

  // Taxa nominal anual (%) -> taxa mensal (fracao). Convencao: nominal / 12.
  function taxaMensal(anualPct) { return (Number(anualPct) || 0) / 100 / 12; }

  function parcelaPrice(P, i, n) {
    if (!(P > 0) || !(n > 0)) return 0;
    if (i === 0) return P / n;
    return (P * i) / (1 - Math.pow(1 + i, -n));
  }
  function primeiraParcelaSAC(P, i, n) {
    if (!(P > 0) || !(n > 0)) return 0;
    return P / n + P * i;
  }
  function primeiraParcela(P, i, n, sistema) {
    return sistema === 'sac' ? primeiraParcelaSAC(P, i, n) : parcelaPrice(P, i, n);
  }
  // Maior financiamento cuja 1a parcela cabe em parcelaMax.
  function financiamentoMax(parcelaMax, i, n, sistema) {
    if (!(parcelaMax > 0) || !(n > 0)) return 0;
    if (sistema === 'sac') return parcelaMax / (1 / n + i);
    if (i === 0) return parcelaMax * n;
    return (parcelaMax * (1 - Math.pow(1 + i, -n))) / i;
  }

  // faixas: [{ate, taxa}] ; devolve a taxa da primeira faixa que contem a renda.
  function taxaPorRenda(faixas, renda) {
    const f = (faixas || []).filter((x) => x && x.ate > 0).sort((a, b) => a.ate - b.ate);
    if (!f.length) return { taxa: 0, ate: null, foraDasFaixas: true };
    for (const x of f) if (renda <= x.ate) return { taxa: x.taxa, ate: x.ate, foraDasFaixas: false };
    const last = f[f.length - 1];
    return { taxa: last.taxa, ate: last.ate, foraDasFaixas: true };
  }

  function simular(p) {
    const prazo = p.prazo || 420;
    const pctFin = (p.pctFin == null ? 80 : p.pctFin) / 100;
    const pctRenda = (p.pctRenda == null ? 30 : p.pctRenda) / 100;
    const sistema = p.sistema === 'sac' ? 'sac' : 'price';
    const preco = Number(p.preco) || 0;
    const avaliacao = Number(p.avaliacao) || 0;
    const ato = Number(p.ato) || 0;
    const np = Math.max(1, Math.floor(p.parcelasEntrada) || 1);
    const renda = Number(p.renda) || 0;
    const i = taxaMensal(p.taxaAnual);
    const alertas = [];

    const finTeto = avaliacao * pctFin;
    const parcelaMax = renda * pctRenda;
    const finRenda = financiamentoMax(parcelaMax, i, prazo, sistema);
    let fin = Math.min(finTeto, finRenda, Math.max(0, preco - ato));
    fin = Math.max(0, Math.floor(fin * 100) / 100);
    const limitadoPelaRenda = finRenda < finTeto;

    let entradaTotal = preco - fin - ato;
    if (entradaTotal < 0) entradaTotal = 0;
    entradaTotal = r2(entradaTotal);
    const entradaMensal = r2(entradaTotal / np);
    const parcelaFin = r2(primeiraParcela(fin, i, prazo, sistema));
    const parcelaTeto = primeiraParcela(finTeto, i, prazo, sistema);
    const rendaMinima = pctRenda > 0 ? Math.ceil((parcelaTeto / pctRenda) * 100) / 100 : 0;

    if (!(renda > 0)) alertas.push({ nivel: 'aviso', texto: 'Informe a renda familiar para calcular.' });
    else if (limitadoPelaRenda) {
      alertas.push({
        nivel: 'atencao',
        texto: 'A renda informada não comporta o financiamento de ' + Math.round(pctFin * 100) + '% da avaliação. A diferença passa para a entrada. Renda familiar a partir de ' + brl(rendaMinima) + ' comporta o financiamento cheio.'
      });
    }
    if (renda > 0 && entradaMensal > renda * pctRenda) {
      alertas.push({ nivel: 'atencao', texto: 'A entrada mensal passa de ' + Math.round(pctRenda * 100) + '% da renda. Vale conferir outro imóvel ou somar renda.' });
    }
    return {
      preco, avaliacao, ato, parcelasEntrada: np, renda, taxaAnual: Number(p.taxaAnual) || 0, sistema, prazo,
      financiamentoTeto: r2(finTeto), financiamentoRenda: r2(finRenda), financiamento: fin,
      limitadoPelaRenda, comporta: renda > 0 && !limitadoPelaRenda,
      parcelaMax: r2(parcelaMax), entradaTotal, entradaMensal, parcelaFin, rendaMinima, alertas
    };
  }

  // ---- Comissao ----
  function comissaoTotal(valorVenda, pct) { return r2((Number(valorVenda) || 0) * (Number(pct) || 0) / 100); }

  // pct: {corretor, captador, imobiliaria} somando 100. A imobiliaria fica com o resto dos centavos.
  function ratear(total, pct) {
    const a = Number(pct.corretor) || 0, b = Number(pct.captador) || 0, c = Number(pct.imobiliaria) || 0, d = Number(pct.parceiro) || 0;
    if (a < 0 || b < 0 || c < 0 || d < 0 || Math.abs(a + b + c + d - 100) > 0.001) throw new Error('O rateio precisa somar 100%.');
    const cents = Math.round(total * 100);
    const cor = Math.round((cents * a) / 100);
    const cap = Math.round((cents * b) / 100);
    const par = Math.round((cents * d) / 100);
    const imo = cents - cor - cap - par;
    const out = { corretor: cor / 100, captador: cap / 100, imobiliaria: imo / 100 };
    if (d > 0 || 'parceiro' in pct) out.parceiro = par / 100;
    return out;
  }

  // Recebimentos efetivos: parcelas marcadas como recebidas (v2) ou a lista antiga de recebimentos (v1).
  function recebidos(venda) {
    if (Array.isArray(venda.parcelas)) return venda.parcelas.filter((p) => p && p.recebida).map((p) => ({ data: p.recebidaEm || p.data, valor: p.valor }));
    return venda.recebimentos || [];
  }
  function totalRecebido(venda) {
    return r2(recebidos(venda).reduce((s, r) => s + (Number(r.valor) || 0), 0));
  }
  function statusVenda(venda) {
    const total = comissaoTotal(venda.valor, venda.pct);
    const rec = totalRecebido(venda);
    if (rec <= 0) return 'a_receber';
    if (rec >= total - 0.005) return 'recebida';
    return 'parcial';
  }

  // mes: 'AAAA-MM'. Devolve totais e linhas por pessoa (corretores + 'Imobiliária').
  function painel(vendas, mes) {
    const pessoas = {};
    const get = (n) => (pessoas[n] || (pessoas[n] = { nome: n, comissao: 0, recebido: 0, aReceber: 0, recebidoMes: 0 }));
    const tot = { comissao: 0, recebido: 0, aReceber: 0, recebidoMes: 0 };
    for (const v of vendas) {
      const total = comissaoTotal(v.valor, v.pct);
      if (!(total > 0)) continue;
      const partes = ratear(total, v.rateio);
      const alvo = [[v.corretor || 'Sem corretor', partes.corretor], [v.captador || 'Imobiliária', partes.captador], ['Imobiliária', partes.imobiliaria], [v.parceiro || 'Parceiro', partes.parceiro || 0]];
      const rec = totalRecebido(v);
      const f = Math.min(1, rec / total);
      const doMes = recebidos(v).filter((r) => String(r.data || '').slice(0, 7) === mes).reduce((s, r) => s + (Number(r.valor) || 0), 0);
      const fm = doMes / total;
      for (const [nome, valor] of alvo) {
        if (!(valor > 0)) continue;
        const p = get(nome);
        p.comissao += valor; p.recebido += valor * f; p.aReceber += valor * (1 - f); p.recebidoMes += valor * fm;
      }
      tot.comissao += total; tot.recebido += Math.min(rec, total); tot.aReceber += Math.max(0, total - rec); tot.recebidoMes += doMes;
    }
    const linhas = Object.values(pessoas).map((p) => ({ nome: p.nome, comissao: r2(p.comissao), recebido: r2(p.recebido), aReceber: r2(p.aReceber), recebidoMes: r2(p.recebidoMes) }));
    linhas.sort((a, b) => (a.nome === 'Imobiliária') - (b.nome === 'Imobiliária') || b.aReceber - a.aReceber);
    return { totais: { comissao: r2(tot.comissao), recebido: r2(tot.recebido), aReceber: r2(tot.aReceber), recebidoMes: r2(tot.recebidoMes) }, porPessoa: linhas };
  }

  // ---- Formatacao / leitura ----
  function brl(n) {
    return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
  // Aceita "6.500,50", "6500,5", "6500.5", "6.500", "R$ 6.500".
  function parseBRL(s) {
    if (typeof s === 'number') return isFinite(s) ? s : 0;
    let t = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
    if (!t) return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
    const n = parseFloat(t);
    return isFinite(n) ? n : 0;
  }
  function diasDesde(iso, hojeIso) {
    const a = Date.parse(iso + 'T00:00:00Z'), b = Date.parse(hojeIso + 'T00:00:00Z');
    if (isNaN(a) || isNaN(b)) return 0;
    return Math.floor((b - a) / 86400000);
  }

  return { r2, taxaMensal, parcelaPrice, primeiraParcelaSAC, primeiraParcela, financiamentoMax, taxaPorRenda, simular, comissaoTotal, ratear, totalRecebido, statusVenda, painel, brl, parseBRL, diasDesde };
});
