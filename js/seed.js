/* Dados de exemplo FICTICIOS (nomes, bairros e valores inventados para demonstracao). */
(function (root) {
  'use strict';
  function addDias(iso, d) {
    const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + d);
    return t.toISOString().slice(0, 10);
  }
  root.Seed = {
    hoje() {
      const d = new Date();
      const p = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    },
    make(hoje) {
      return {
        versao: 1,
        empreendimentos: [
          {
            id: 'e1', construtora: 'Construtora A', nome: 'Residencial Parque das Mangueiras', bairro: 'Portão', cidade: 'Lauro de Freitas',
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
            id: 'e2', construtora: 'Construtora B', nome: 'Mirante das Palmeiras', bairro: 'Cabula', cidade: 'Salvador',
            status: 'lancamento', dataTabela: addDias(hoje, -3), ato: 2900, parcelasMax: 100,
            condicao: 'Lançamento com entrada em até 100x. Condição de exemplo, confira a propaganda vigente da construtora.',
            fotos: [],
            unidades: [
              { id: 'u4', tipologia: '2 quartos', m2: 38.9, preco: 199000, avaliacao: 214000 },
              { id: 'u5', tipologia: '2 quartos (suíte)', m2: 43.6, preco: 227000, avaliacao: 243000 }
            ]
          },
          {
            id: 'e3', construtora: 'Construtora A', nome: 'Condomínio Vista Verde', bairro: 'Piatã', cidade: 'Salvador',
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
          { id: 'v1', cliente: 'Casal Silva', empId: 'e1', empNome: 'Residencial Parque das Mangueiras', unidade: '2 quartos, 41,5 m²', valor: 215000, pct: 4, corretor: 'Ana Souza', captador: 'Carlos Lima', rateio: { corretor: 50, captador: 10, imobiliaria: 40 }, data: addDias(hoje, -40), recebimentos: [{ id: 'r1', data: addDias(hoje, -12), valor: 4300 }, { id: 'r2', data: addDias(hoje, -2), valor: 4300 }] },
          { id: 'v2', cliente: 'Dona Marta', empId: 'e2', empNome: 'Mirante das Palmeiras', unidade: '2 quartos, 38,9 m²', valor: 199000, pct: 4, corretor: 'Carlos Lima', captador: '', rateio: { corretor: 60, captador: 0, imobiliaria: 40 }, data: addDias(hoje, -25), recebimentos: [{ id: 'r3', data: addDias(hoje, -3), valor: 3980 }] },
          { id: 'v3', cliente: 'João (Cabula)', empId: 'e2', empNome: 'Mirante das Palmeiras', unidade: '2 quartos (suíte), 43,6 m²', valor: 227000, pct: 4, corretor: 'Ana Souza', captador: '', rateio: { corretor: 60, captador: 0, imobiliaria: 40 }, data: addDias(hoje, -9), recebimentos: [] },
          { id: 'v4', cliente: 'Família Rocha', empId: 'e3', empNome: 'Condomínio Vista Verde', unidade: '3 quartos, 61 m²', valor: 318000, pct: 4, corretor: 'Carlos Lima', captador: 'Ana Souza', rateio: { corretor: 50, captador: 10, imobiliaria: 40 }, data: addDias(hoje, -70), recebimentos: [{ id: 'r4', data: addDias(hoje, -45), valor: 12720 }] }
        ],
        ajustes: {
          imobiliaria: 'Imobiliária Exemplo',
          // Valores de referencia editaveis. Confira as taxas atuais no site da Caixa/gov.br.
          taxas: [{ ate: 2850, taxa: 4.25 }, { ate: 4700, taxa: 5.5 }, { ate: 8600, taxa: 7.66 }, { ate: 12000, taxa: 10 }],
          sistema: 'price', prazo: 420, pctFin: 80, pctRenda: 30,
          comissaoPadrao: 4, rateioPadrao: { corretor: 50, captador: 10, imobiliaria: 40 },
          corretores: ['Ana Souza', 'Carlos Lima']
        }
      };
    }
  };
})(typeof self !== 'undefined' ? self : this);
