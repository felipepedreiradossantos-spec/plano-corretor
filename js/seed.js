/* Dados de exemplo FICTICIOS (nomes, bairros e valores inventados para demonstracao). */
(function (root) {
  'use strict';
  function addDias(iso, d) {
    const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d);
    return t.toISOString().slice(0, 10);
  }
  function p(id, descricao, dias, valor, recebida) {
    return { id, descricao, data: addDias(H, dias), valor, recebida, recebidaEm: recebida ? addDias(H, dias) : '', pagador: '' };
  }
  function c(id, apelido, whats, empNome, etapa, obs, dias, hist, corretor, imobId) {
    return { id, apelido, whats, empNome, etapa, obs, proximo: addDias(H, dias), ativo: true, corretor: corretor || 'Ana Souza', imobId: imobId || 'i1',
      historico: hist.map(([d, e]) => ({ data: addDias(H, d), etapa: e, acao: 'contato' })) };
  }
  // Lead ficticio: so apelido, sem CPF e sem telefone. chegada e ultimo contato em dias a partir de hoje.
  function l(id, apelido, origem, campanha, imobId, corretorId, chegada, etapa, contato, obs, vendaId) {
    return { id, apelido, origem, campanha, imobId, corretorId, chegada: addDias(H, chegada), etapa, ultimoContato: contato == null ? '' : addDias(H, contato), obs: obs || '', vendaId: vendaId || '' };
  }
  let H = '';
  root.Seed = {
    hoje() {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    make(hoje) {
      H = hoje;
      return {
        versao: 4,
        imobiliarias: [
          { id: 'i1', nome: 'Imobiliária Boa Vista', cidade: 'Salvador', financeiro: 'Paula (financeiro), (71) 3333-0000', comissaoPadrao: 4, rateioPadrao: { corretor: 50, captador: 10, imobiliaria: 40 } },
          { id: 'i2', nome: 'Lar Litoral Imóveis', cidade: 'Lauro de Freitas', financeiro: 'Rogério, (71) 3444-0000', comissaoPadrao: 5, rateioPadrao: { corretor: 40, captador: 10, imobiliaria: 50 } }
        ],
        corretores: [
          { id: 'k1', nome: 'Ana Souza', apelido: 'Ana', whats: '71 99811-2233', ativo: true, vinculos: [{ imobId: 'i1', desde: addDias(hoje, -400), pct: null }, { imobId: 'i2', desde: addDias(hoje, -120), pct: 45 }] },
          { id: 'k2', nome: 'Carlos Lima', apelido: 'Carlos', whats: '71 99722-3344', ativo: true, vinculos: [{ imobId: 'i1', desde: addDias(hoje, -300), pct: null }] },
          { id: 'k3', nome: 'Juliana Reis', apelido: 'Ju', whats: '71 99633-4455', ativo: true, vinculos: [{ imobId: 'i2', desde: addDias(hoje, -200), pct: null }] },
          { id: 'k4', nome: 'Marcos Teles', apelido: 'Marcos', whats: '', ativo: true, vinculos: [{ imobId: 'i1', desde: addDias(hoje, -30), pct: null }] }
        ],
        empreendimentos: [
          {
            id: 'e1', imobId: 'i2', construtora: 'Construtora A', nome: 'Residencial Parque das Mangueiras', bairro: 'Portão', cidade: 'Lauro de Freitas',
            status: 'em_obra', dataTabela: addDias(hoje, -8), ato: 3500, parcelasMax: 60,
            condicao: 'Entrada parcelada em até 60x até a entrega das chaves. Condição de exemplo, confira a propaganda vigente da construtora.',
            fotos: [],
            unidades: [
              { id: 'u1', tipologia: '2 quartos', m2: 41.5, preco: 215000, avaliacao: 232000 },
              { id: 'u2', tipologia: '2 quartos com varanda', m2: 45.2, preco: 238000, avaliacao: 255000 },
              { id: 'u3', tipologia: '3 quartos', m2: 54.8, preco: 279000, avaliacao: 298000 }
            ]
          },
          {
            id: 'e2', imobId: 'i1', construtora: 'Construtora B', nome: 'Mirante das Palmeiras', bairro: 'Cabula', cidade: 'Salvador',
            status: 'lancamento', dataTabela: addDias(hoje, -3), ato: 2900, parcelasMax: 100,
            condicao: 'Lançamento com entrada em até 100x. Condição de exemplo, confira a propaganda vigente da construtora.',
            fotos: [],
            unidades: [
              { id: 'u4', tipologia: '2 quartos', m2: 38.9, preco: 199000, avaliacao: 214000 },
              { id: 'u5', tipologia: '2 quartos (suíte)', m2: 43.6, preco: 227000, avaliacao: 243000 }
            ]
          },
          {
            id: 'e3', imobId: 'i1', construtora: 'Construtora A', nome: 'Condomínio Vista Verde', bairro: 'Piatã', cidade: 'Salvador',
            status: 'pronto', dataTabela: addDias(hoje, -46), ato: 5000, parcelasMax: 12,
            condicao: 'Unidades prontas para morar, entrada em até 12x. Condição de exemplo. A tabela está desatualizada: confira antes de usar.',
            fotos: [],
            unidades: [
              { id: 'u6', tipologia: '2 quartos', m2: 48, preco: 262000, avaliacao: 280000 },
              { id: 'u7', tipologia: '3 quartos', m2: 61, preco: 318000, avaliacao: 340000 }
            ]
          }
        ],
        vendas: [
          { id: 'v1', imobId: 'i2', corretorId: 'k1', cliente: 'Casal Silva', empId: 'e1', empNome: 'Residencial Parque das Mangueiras', unidade: '2 quartos, 41,5 m²', valor: 215000, pct: 5, corretor: 'Ana Souza', captador: '', parceiro: '', rateio: { corretor: 45, captador: 0, imobiliaria: 55, parceiro: 0 }, data: addDias(hoje, -40),
            parcelas: [p('p1', '1ª parcela', -12, 5375, true), p('p2', '2ª parcela', -2, 5375, true)] },
          { id: 'v2', imobId: 'i1', corretorId: 'k2', cliente: 'Dona Marta', empId: 'e2', empNome: 'Mirante das Palmeiras', unidade: '2 quartos, 38,9 m²', valor: 199000, pct: 4, corretor: 'Carlos Lima', captador: '', parceiro: '', rateio: { corretor: 60, captador: 0, imobiliaria: 40, parceiro: 0 }, data: addDias(hoje, -25),
            parcelas: [p('p3', '1ª parcela', -3, 3980, true), p('p4', '2ª parcela', 27, 3980, false)] },
          { id: 'v3', imobId: 'i1', corretorId: 'k1', cliente: 'João (Cabula)', empId: 'e2', empNome: 'Mirante das Palmeiras', unidade: '2 quartos (suíte), 43,6 m²', valor: 227000, pct: 4, corretor: 'Ana Souza', captador: '', parceiro: '', rateio: { corretor: 60, captador: 0, imobiliaria: 40, parceiro: 0 }, data: addDias(hoje, -9),
            parcelas: [p('p5', 'Assinatura do contrato', -4, 4540, false), p('p6', 'Aprovação do banco', 21, 4540, false)] },
          { id: 'v4', imobId: 'i1', corretorId: 'k2', cliente: 'Família Rocha', empId: 'e3', empNome: 'Condomínio Vista Verde', unidade: '3 quartos, 61 m²', valor: 318000, pct: 4, corretor: 'Carlos Lima', captador: 'Ana Souza', parceiro: '', rateio: { corretor: 50, captador: 10, imobiliaria: 40, parceiro: 0 }, data: addDias(hoje, -70),
            parcelas: [p('p7', 'Parcela única', -45, 12720, true)] },
          // Venda em parceria: outro corretor trouxe o cliente e fica com parte da comissao.
          { id: 'v5', imobId: 'i2', corretorId: 'k1', cliente: 'Rafael e Bia', empId: 'e1', empNome: 'Residencial Parque das Mangueiras', unidade: '3 quartos, 54,8 m²', valor: 279000, pct: 5, corretor: 'Ana Souza', captador: '', parceiro: 'Paulo Mendes (parceiro)', rateio: { corretor: 35, captador: 0, imobiliaria: 40, parceiro: 25 }, data: addDias(hoje, -6),
            parcelas: [p('p8', '1ª parcela', 9, 6975, false), p('p9', '2ª parcela', 39, 6975, false)] },
          { id: 'v6', imobId: 'i2', corretorId: 'k3', cliente: 'Leandro', empId: 'e1', empNome: 'Residencial Parque das Mangueiras', unidade: '2 quartos com varanda, 45,2 m²', valor: 238000, pct: 5, corretor: 'Juliana Reis', captador: 'Ana Souza', parceiro: '', rateio: { corretor: 40, captador: 10, imobiliaria: 50, parceiro: 0 }, data: addDias(hoje, -3),
            parcelas: [p('p10', '1ª parcela', 55, 5950, false), p('p11', '2ª parcela', 85, 5950, false)] }
        ],
        contatos: [
          c('c1', 'Bruna', '71 99876-1234', 'Mirante das Palmeiras', 'simulacao', 'Ganha cerca de R$ 4 mil, quer 2 quartos.', 0, [[-5, 'novo']]),
          c('c2', 'Seu Antônio', '', 'Condomínio Vista Verde', 'documentos', 'Falta o comprovante de renda.', -2, [[-9, 'novo'], [-4, 'simulacao']]),
          c('c3', 'Lívia', '71 98765-4321', 'Residencial Parque das Mangueiras', 'novo', 'Veio pela indicação da Dona Marta.', 1, [], 'Ana Souza', 'i2'),
          c('c4', 'Marcos e Jéssica', '71 99123-4567', 'Mirante das Palmeiras', 'aprovacao', 'Análise na Caixa desde a semana passada.', 3, [[-12, 'novo'], [-8, 'simulacao'], [-5, 'documentos']], 'Carlos Lima'),
          c('c5', 'Dona Célia', '', 'Residencial Parque das Mangueiras', 'assinatura', 'Prefere conversar depois das 18h.', 6, [[-20, 'novo'], [-10, 'aprovacao']], 'Ana Souza', 'i2')
        ],
        leads: [
          l('l1', 'Dona Marta', 'indicacao', '', 'i1', 'k2', -34, 'venda', -25, 'Comprou no Mirante.', 'v2'),
          l('l2', 'João (Cabula)', 'meta', 'Mirante lançamento', 'i1', 'k1', -20, 'venda', -9, '', 'v3'),
          l('l3', 'Leandro', 'portal', 'ZAP', 'i2', 'k3', -15, 'venda', -3, '', 'v6'),
          l('l4', 'Bruna', 'meta', 'Mirante lançamento', 'i1', 'k1', -6, 'simulacao', -1, 'Renda de R$ 4 mil.'),
          l('l5', 'Seu Antônio', 'organico', '', 'i1', 'k1', -12, 'atendimento', -6, 'Falta comprovante de renda.'),
          l('l6', 'Lívia', 'indicacao', '', 'i2', 'k1', -4, 'novo', null, 'Indicação da Dona Marta.'),
          l('l7', 'Marcos e Jéssica', 'google', 'Busca apê Cabula', 'i1', 'k2', -14, 'visita', -2, 'Análise na Caixa.'),
          l('l8', 'Dona Célia', 'meta', 'Parque das Mangueiras', 'i2', 'k1', -22, 'visita', -5, 'Depois das 18h.'),
          l('l9', 'Tiago', 'meta', 'Mirante lançamento', 'i1', 'k4', -2, 'novo', null),
          l('l10', 'Carla', 'meta', 'Mirante lançamento', 'i1', 'k4', -5, 'novo', null, 'Não respondeu ainda.'),
          l('l11', 'Renato', 'meta', 'Mirante lançamento', 'i1', 'k2', -8, 'atendimento', -7),
          l('l12', 'Priscila', 'google', 'Busca apê Cabula', 'i1', 'k1', -3, 'atendimento', -1),
          l('l13', 'Edson', 'google', 'Busca apê Cabula', 'i1', 'k2', -10, 'perdido', -6, 'Desistiu, vai esperar.'),
          l('l14', 'Fernanda', 'organico', '', 'i1', 'k4', -1, 'novo', null),
          l('l15', 'Gilson', 'portal', 'OLX', 'i1', '', -2, 'novo', null, 'Sem corretor ainda.'),
          l('l16', 'Helena', 'meta', 'Parque das Mangueiras', 'i2', 'k3', -9, 'simulacao', -4),
          l('l17', 'Igor', 'meta', 'Parque das Mangueiras', 'i2', 'k3', -7, 'atendimento', -2),
          l('l18', 'Jaqueline', 'portal', 'ZAP', 'i2', 'k1', -11, 'perdido', -8, 'Comprou com outra imobiliária.'),
          l('l19', 'Kelly', 'indicacao', '', 'i1', 'k1', -16, 'simulacao', -3),
          l('l20', 'Luan', 'meta', 'Mirante lançamento', 'i1', 'k2', -18, 'perdido', -12, 'Renda não fechou.'),
          l('l21', 'Mônica', 'outro', 'Feirão', 'i1', 'k4', -26, 'atendimento', -10),
          l('l22', 'Nelson', 'google', 'Busca apê Cabula', 'i1', 'k1', -32, 'perdido', -28),
          l('l23', 'Olívia', 'meta', 'Mirante lançamento', 'i1', 'k2', -38, 'atendimento', -20),
          l('l24', 'Paulo R.', 'organico', '', 'i2', 'k3', -40, 'perdido', -30),
          l('l25', 'Quitéria', 'meta', 'Parque das Mangueiras', 'i2', 'k1', -45, 'simulacao', -15)
        ],
        investimentos: [
          { id: 'n1', imobId: 'i1', origem: 'meta', mes: H.slice(0, 7), valor: 450 },
          { id: 'n2', imobId: 'i1', origem: 'google', mes: H.slice(0, 7), valor: 300 },
          { id: 'n3', imobId: 'i1', origem: 'portal', mes: H.slice(0, 7), valor: 120 },
          { id: 'n4', imobId: 'i2', origem: 'meta', mes: H.slice(0, 7), valor: 250 },
          { id: 'n5', imobId: 'i2', origem: 'portal', mes: H.slice(0, 7), valor: 150 },
          { id: 'n6', imobId: 'i1', origem: 'meta', mes: addDias(H.slice(0, 7) + '-01', -1).slice(0, 7), valor: 400 },
          { id: 'n7', imobId: 'i1', origem: 'google', mes: addDias(H.slice(0, 7) + '-01', -1).slice(0, 7), valor: 250 },
          { id: 'n8', imobId: 'i2', origem: 'meta', mes: addDias(H.slice(0, 7) + '-01', -1).slice(0, 7), valor: 200 }
        ],
        ajustes: {
          // Valores de referencia editaveis. Confira as taxas atuais no site da Caixa/gov.br.
          taxas: [{ ate: 2850, taxa: 4.25 }, { ate: 4700, taxa: 5.5 }, { ate: 8600, taxa: 7.66 }, { ate: 12000, taxa: 10 }],
          sistema: 'price', prazo: 420, pctFin: 80, pctRenda: 30,
          modelos: null // null = modelos padrao (Regras.MODELOS); o corretor pode editar em Ajustes
        }
      };
    }
  };
})(typeof self !== 'undefined' ? self : this);
