import { describe, it, expect } from 'vitest';
import {
  BRL, mLeft, calcSpent, calcTotFix, calcTotInst, calcTotInc, calcSumGoals, calcGoalsRemaining, calcSaldo,
  normalizarBackup, calcTotPendRecv, calcMonthTotal, calcMonthRecurring, calcExtraTotal, ehExtraordinario, extrasDoMes, calcUnalloc,
  effectiveObjMonthly, calcInstMonth, monthsToGoal, quantile, buildSpendIndex, monthShareAtDay, catBaseline,
  ticketStats, unitsLeft, daysLeftInMonth, projectByPace, projectLinear, histFromSnaps,
  mergeHist, prevYM, pickBaseline, needsCatMigration,
} from '../utils.js';

describe('BRL', () => {
  it('formats 0', () => expect(BRL(0)).toMatch(/0,00/));
  it('formats positive value', () => expect(BRL(1234.56)).toMatch(/1\.234,56/));
  it('formats null/undefined as 0', () => expect(BRL(null)).toMatch(/0,00/));
  it('formats negative value', () => expect(BRL(-50)).toContain('-'));
});

describe('needsCatMigration', () => {
  it('detects the old name, ignoring case and spaces', () => {
    expect(needsCatMigration([{ id: 1, name: ' Uber ' }], 1, 'Uber')).toBe(true);
  });

  it('returns false when the category was already renamed', () => {
    expect(needsCatMigration([{ id: 1, name: 'Transporte' }], 1, 'Uber')).toBe(false);
  });

  it('returns false for a missing category', () => {
    expect(needsCatMigration([], 1, 'Uber')).toBe(false);
  });
});

describe('mLeft', () => {
  it('returns 0 for past months', () => {
    const past = '2020-01';
    expect(mLeft(past)).toBe(0);
  });

  it('returns correct count for future months', () => {
    const now = new Date();
    const futureY = now.getFullYear() + 1;
    const futureM = String(now.getMonth() + 1).padStart(2, '0');
    // Same month next year = 12 months left (current month counts as 1)
    expect(mLeft(`${futureY}-${futureM}`)).toBe(13);
  });

  it('returns 1 for current month end', () => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    expect(mLeft(ym)).toBe(1);
  });
});

describe('calcTotFix', () => {
  it('sums all fixed expenses', () => {
    const fix = [
      { id: 1, name: 'A', val: 100 },
      { id: 2, name: 'B', val: 200 },
      { id: 3, name: 'C', val: 300 },
    ];
    expect(calcTotFix(fix)).toBe(600);
  });

  it('returns 0 for empty array', () => {
    expect(calcTotFix([])).toBe(0);
  });
});

describe('calcTotInst', () => {
  it('calculates total commitment from installments', () => {
    const inst = [
      { pm: 200, end: '2030-12' },
      { pm: 150, end: '2030-06' },
    ];
    const total = calcTotInst(inst);
    expect(total).toBeGreaterThan(0);
    expect(total).toBe(200 * mLeft('2030-12') + 150 * mLeft('2030-06'));
  });
});

describe('calcTotInc', () => {
  it('sums all income values', () => {
    const inc = [{ val: 5000, got: false }, { val: 500, got: false }];
    expect(calcTotInc(inc)).toBe(5500);
  });

  it('skips received income', () => {
    const inc = [{ val: 5000, got: true }, { val: 500, got: false }];
    expect(calcTotInc(inc)).toBe(500);
  });

  it('subtracts partial advance from pending income', () => {
    const inc = [{ val: 5000, got: false, rcvd: 2000 }];
    expect(calcTotInc(inc)).toBe(3000);
  });
});

describe('calcSumGoals', () => {
  it('sums category goals', () => {
    const cats = [{ goal: 300 }, { goal: 400 }, { goal: 900 }];
    expect(calcSumGoals(cats)).toBe(1600);
  });
});

describe('calcGoalsRemaining', () => {
  it('desconta os gastos de cada meta e soma o restante', () => {
    const cats = [{ id: 1, goal: 900 }, { id: 2, goal: 300 }];
    expect(calcGoalsRemaining(cats, { 1: 315.1, 2: 56.4 })).toBeCloseTo(828.5);
  });

  it('não inclui categorias fora da lista de metas', () => {
    expect(calcGoalsRemaining([{ id: 1, goal: 100 }], { 1: 30, 99: 500 })).toBe(70);
  });

  it('lida com gasto ausente, meta zero e listas vazias', () => {
    expect(calcGoalsRemaining([{ id: 1, goal: 100 }], {})).toBe(100);
    expect(calcGoalsRemaining([{ id: 1, goal: 0 }], { 1: 40 })).toBe(-40);
    expect(calcGoalsRemaining([], { 1: 50 })).toBe(0);
    expect(calcGoalsRemaining(null, null)).toBe(0);
  });
});

describe('normalizarBackup', () => {
  const base = () => ({
    lastMonth: '2026-12',
    bal: '100',
    res: '0',
    investGoal: '300',
    investAcumulado: '50',
    cats: [{ id: 1, goal: '100' }, { id: 2 }],
    txs: [{ id: 't1', dt: '2026-12-01', cat: '1', val: '50,5' }],
  });

  it('normaliza metas, valores e campos numéricos', () => {
    const b = normalizarBackup(base());
    expect(b.cats[0].goal).toBe(100);
    expect(b.cats[1].goal).toBe(0);
    expect(b.txs[0].val).toBe(50.5);
    expect(b.txs[0].cat).toBe(1);
    expect(b.txs[0].reemb).toBe(false);
    expect(b.txs[0].extra).toBe(false);
    expect(b.bal).toBe(100);
    expect(b.investGoal).toBe(300);
    expect(b.investAcumulado).toBe(50);
    expect(b.calc).toEqual({ accts: [], cards: [] });
    expect(b.inc).toEqual([]);
    expect(b.objs).toEqual([]);
  });

  it('recusa lançamento com valor ou data inválidos e categoria duplicada', () => {
    const valor = base();
    valor.txs[0].val = 'abc';
    expect(() => normalizarBackup(valor)).toThrow(/valor inválido/);

    const data = base();
    data.txs[0].dt = '2026-02-31';
    expect(() => normalizarBackup(data)).toThrow(/data inválida/);

    const duplicada = base();
    duplicada.cats.push({ id: 1, goal: 10 });
    expect(() => normalizarBackup(duplicada)).toThrow(/duplicada/);
  });

  it('recusa lastMonth inválido e arquivo sem cats/txs', () => {
    expect(() => normalizarBackup({ ...base(), lastMonth: '2026-13' })).toThrow(/lastMonth válido/);
    expect(() => normalizarBackup({ ...base(), txs: null })).toThrow(/cats e txs/);
  });
});

describe('calcSaldo', () => {
  it('calculates saldo livre correctly', () => {
    const bal = 6000;
    const totInc = 4000;
    const totFix = 2100;
    const res = 400;
    const totInst = 0;
    const investGoal = 300;
    const saldo = calcSaldo(bal, totInc, totFix, res, totInst, investGoal);
    expect(saldo).toBe(6000 + 4000 - 2100 - 400 - 0 - 300);
    expect(saldo).toBe(7200);
  });

  it('handles negative saldo', () => {
    const saldo = calcSaldo(1000, 0, 2000, 0, 0);
    expect(saldo).toBe(-1000);
  });
});

describe('calcSpent', () => {
  it('sums transactions by category for current month', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const txs = [
      { id: 1, dt: `${ym}-01`, cat: 1, val: 10, type: 'debito' },
      { id: 2, dt: `${ym}-05`, cat: 1, val: 20, type: 'debito' },
      { id: 3, dt: `${ym}-10`, cat: 2, val: 50, type: 'credito' },
    ];
    const cats = [{ id: 1 }, { id: 2 }];
    const spent = calcSpent(txs, cats, cm, ca);
    expect(spent[1]).toBe(30);
    expect(spent[2]).toBe(50);
  });

  it('ignores investment transactions (cat=-1)', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const txs = [
      { id: 1, dt: `${ym}-01`, cat: -1, val: 100, type: 'pix' },
      { id: 2, dt: `${ym}-05`, cat: 1, val: 50, type: 'debito' },
    ];
    const cats = [{ id: 1 }];
    const spent = calcSpent(txs, cats, cm, ca);
    expect(spent[1]).toBe(50);
  });

  it('ignores transactions from other months', () => {
    const txs = [
      { id: 1, dt: '2020-01-01', cat: 1, val: 100, type: 'debito' },
    ];
    const cats = [{ id: 1 }];
    const spent = calcSpent(txs, cats, 5, 2026);
    expect(spent[1]).toBe(0);
  });
});

describe('Monthly rollover logic', () => {
  it('zeroes balance, resets inc, removes got:true recv, and accumulates investGoal', () => {
    const prevState = {
      lastMonth: '2025-12',
      bal: 5000,
      inc: [{ id: 1, name: 'Salário', val: 5000, got: true }],
      fix: [{ id: 1, name: 'Aluguel', val: 1500 }],
      recv: [
        { id: 1, name: 'Received', val: 200, got: true, dt: '2025-11-01', txId: 'tx1' },
        { id: 2, name: 'Pending', val: 100, got: false, dt: '2025-10-01', txId: 'tx2' },
      ],
      investAcumulado: 1000,
      investGoal: 300,
      txs: [],
    };

    const next = {
      ...prevState,
      lastMonth: '2026-01',
      bal: 0,
      inc: prevState.inc.map(i => ({ ...i, got: false, rcvd: 0 })),
      fix: prevState.fix,
      recv: prevState.recv.filter(r => !r.got).map(r => ({ ...r, got: false })),
      investAcumulado: (prevState.investAcumulado || 0) + (prevState.investGoal || 0),
      investGoal: prevState.investGoal || 0,
    };

    expect(next.bal).toBe(0);
    expect(next.inc[0].got).toBe(false);
    expect(next.inc[0].rcvd).toBe(0);
    expect(next.recv).toHaveLength(1);
    expect(next.recv[0].id).toBe(2);
    expect(next.recv[0].got).toBe(false);
    expect(next.fix).toHaveLength(1);
    expect(next.investAcumulado).toBe(1300);
  });
});

describe('Remanejamento logic', () => {
  it('calculates remaining allocation correctly', () => {
    const saldo = 8500; // saldo livre já computado pelo hook
    const newGoals = 2500;
    const newInvest = 600;
    const totalAllocated = newGoals + newInvest;
    const remaining = saldo - totalAllocated;

    expect(remaining).toBe(5400);
  });

  it('detects over-allocation', () => {
    const saldo = 1000;
    const newGoals = 800;
    const newInvest = 300;
    const remaining = saldo - (newGoals + newInvest);

    expect(remaining).toBeLessThan(0);
  });
});

describe('calcSpent with reembolsáveis', () => {
  it('excludes reemb transactions from category spending', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const txs = [
      { id: 1, dt: `${ym}-01`, cat: 1, val: 50, reemb: false },
      { id: 2, dt: `${ym}-05`, cat: 1, val: 220, reemb: true },
    ];
    const cats = [{ id: 1 }];
    const spent = calcSpent(txs, cats, cm, ca);
    expect(spent[1]).toBe(50);
  });

  it('excludes reemb transactions even when reembGot is true', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const txs = [
      { id: 1, dt: `${ym}-01`, cat: 1, val: 220, reemb: true },
    ];
    const cats = [{ id: 1 }];
    const spent = calcSpent(txs, cats, cm, ca);
    expect(spent[1]).toBe(0);
  });

  it('includes normal transactions alongside reemb ones', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const txs = [
      { id: 1, dt: `${ym}-01`, cat: 2, val: 30 },
      { id: 2, dt: `${ym}-05`, cat: 2, val: 100, reemb: true },
      { id: 3, dt: `${ym}-10`, cat: 2, val: 20 },
    ];
    const cats = [{ id: 2 }];
    const spent = calcSpent(txs, cats, cm, ca);
    expect(spent[2]).toBe(50);
  });
});

describe('calcTotPendRecv', () => {
  it('returns 0 for receivables in the current month', () => {
    const now = new Date();
    const cm = now.getMonth();
    const ca = now.getFullYear();
    const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
    const recv = [
      { id: 1, name: 'Reembolso', val: 220, got: false, dt: `${ym}-15`, txId: 'tx1' },
    ];
    expect(calcTotPendRecv(recv, cm, ca)).toBe(0);
  });

  it('sums pending receivables from previous months', () => {
    const recv = [
      { id: 1, name: 'Reembolso', val: 220, got: false, dt: '2025-04-15', txId: 'tx1' },
      { id: 2, name: 'Outro', val: 100, got: false, dt: '2025-03-01', txId: 'tx2' },
    ];
    expect(calcTotPendRecv(recv, 3, 2025)).toBe(100); // April sees March as previous, April as current
    expect(calcTotPendRecv(recv, 4, 2025)).toBe(320); // May sees both as previous
  });

  it('excludes got receivables', () => {
    const recv = [
      { id: 1, name: 'Reembolso', val: 220, got: true, dt: '2025-04-15', txId: 'tx1' },
    ];
    expect(calcTotPendRecv(recv, 5, 2025)).toBe(0);
  });

  it('excludes receivables without dt', () => {
    const recv = [
      { id: 1, name: 'Antigo', val: 200, got: false },
    ];
    expect(calcTotPendRecv(recv, 5, 2025)).toBe(0);
  });
});

describe('calcSaldo with totPendRecv', () => {
  it('increases saldo when totPendRecv is provided', () => {
    const saldo = calcSaldo(1000, 500, 300, 100, 0, 50, 220);
    expect(saldo).toBe(1000 + 500 + 220 - 300 - 100 - 0 - 50);
  });

  it('handles undefined totPendRecv as 0', () => {
    const saldo = calcSaldo(1000, 500, 300, 100, 0, 50);
    expect(saldo).toBe(1000 + 500 - 300 - 100 - 0 - 50);
  });

  it('handles zero totPendRecv', () => {
    const saldo = calcSaldo(1000, 500, 300, 100, 0, 50, 0);
    expect(saldo).toBe(1000 + 500 - 300 - 100 - 0 - 50);
  });
});

describe('calcMonthTotal', () => {
  const txs = [
    { dt: '2026-05-02', cat: 1, val: 30 },
    { dt: '2026-05-10', cat: 2, val: 20 },
    { dt: '2026-05-11', cat: -1, val: 300 },      // investimento não conta
    { dt: '2026-05-12', cat: 1, val: 15, reemb: true }, // reembolsável não conta
    { dt: '2026-06-01', cat: 1, val: 99 },        // outro mês
  ];

  it('sums only regular expenses of the month', () => {
    expect(calcMonthTotal(txs, 4, 2026)).toBe(50);
  });

  it('returns 0 for a month without txs', () => {
    expect(calcMonthTotal(txs, 0, 2026)).toBe(0);
  });
});

describe('prevYM', () => {
  it('returns the previous month', () => expect(prevYM('2026-08')).toBe('2026-07'));
  it('crosses the year boundary', () => expect(prevYM('2026-01')).toBe('2025-12'));
  it('keeps two-digit padding', () => expect(prevYM('2026-11')).toBe('2026-10'));
});

describe('histFromSnaps', () => {
  // Um SNAPSHOT_MONTHLY é gravado DEPOIS do rollover: seu payload.lastMonth é o
  // mês que começa, e as metas/reserva dentro dele são as do mês que FECHOU.
  it('atribui o snapshot ao mês que fechou, não ao que começou', () => {
    const snaps = [
      { payload: { lastMonth: '2026-05', cats: [{ id: 1, goal: 300 }], res: 400, bal: 0, investAcumulado: 900 } },
      { payload: { lastMonth: '2026-06', cats: [], res: 450, bal: 0, investAcumulado: 1200 } },
    ];
    const hist = histFromSnaps(snaps);
    expect(hist).toHaveLength(2);
    expect(hist[0]).toEqual({ m: '2026-04', cats: { 1: 300 }, res: 400, bal: 0, inv: 900 });
    expect(hist[1].m).toBe('2026-05');
  });

  it('usa payload.hist quando o snapshot já traz o histórico (v1.2+)', () => {
    const snaps = [{ payload: { lastMonth: '2026-06', hist: [{ m: '2026-05', res: 999, cats: {} }] } }];
    expect(histFromSnaps(snaps)).toEqual([{ m: '2026-05', res: 999, cats: {} }]);
  });

  it('drops snapshots without lastMonth and handles null input', () => {
    expect(histFromSnaps([{ payload: {} }, { payload: null }])).toEqual([]);
    expect(histFromSnaps(null)).toEqual([]);
  });
});

describe('mergeHist', () => {
  it('merges and dedupes by month, base (local) wins', () => {
    const base = [{ m: '2026-05', res: 400 }, { m: '2026-06', res: 450 }];
    const extra = [{ m: '2026-06', res: 460 }, { m: '2026-07', res: 500 }];
    const merged = mergeHist(base, extra);
    expect(merged.map(h => h.m)).toEqual(['2026-05', '2026-06', '2026-07']);
    expect(merged[1].res).toBe(450); // registro local preservado
  });

  it('sorts ascending and caps at 36', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ m: `20${String(i).padStart(2, '0')}-01`, res: i }));
    const merged = mergeHist([], many);
    expect(merged).toHaveLength(36);
    expect(merged[0].m).toBe('2004-01');
    expect(merged.at(-1).m).toBe('2039-01');
  });

  it('descarta meses anteriores a minM (meses fantasma do backfill)', () => {
    const extra = [{ m: '2026-03', res: 1 }, { m: '2026-04', res: 2 }, { m: '2026-05', res: 3 }];
    expect(mergeHist([], extra, '2026-04').map(h => h.m)).toEqual(['2026-04', '2026-05']);
  });

  it('handles null/undefined inputs', () => {
    expect(mergeHist(null, null)).toEqual([]);
  });
});

describe('pickBaseline', () => {
  const snap = (ts, nTx) => ({ device_ts: ts, payload: { txs: Array.from({ length: nTx }, (_, i) => ({ id: i })) } });

  it('escolhe o snapshot mais recente quando todos são consistentes', () => {
    const escolhido = pickBaseline([snap(100, 10), snap(300, 30), snap(200, 20)]);
    expect(escolhido.device_ts).toBe(300);
  });

  it('rejeita um baseline que perdeu quase todas as transações', () => {
    // O mais recente tem 2 txs, mas um anterior tinha 300 — estado incompleto
    const escolhido = pickBaseline([snap(100, 300), snap(200, 2)]);
    expect(escolhido.device_ts).toBe(100);
  });

  it('aceita reduções normais (exclusões de lançamentos)', () => {
    const escolhido = pickBaseline([snap(100, 30), snap(200, 28)]);
    expect(escolhido.device_ts).toBe(200);
  });

  it('prefere snapshot de schemaVersion mais alta', () => {
    const novo = { device_ts: 100, payload: { schemaVersion: 2, txs: [{ id: 1 }] } };
    const antigo = { device_ts: 300, payload: { txs: [{ id: 1 }, { id: 2 }] } };
    expect(pickBaseline([antigo, novo]).payload.schemaVersion).toBe(2);
  });

  it('handles empty input', () => expect(pickBaseline([])).toBe(null));
});

const sampleTxs = [
  { id: 't1', dt: '2026-05-01', cat: 1, val: 10, reemb: false, extra: false },
  { id: 't2', dt: '2026-05-02', cat: 1, val: 20, extra: true },
  { id: 't3', dt: '2026-05-03', cat: 1, val: 30, reemb: true },
  { id: 't4', dt: '2026-05-04', cat: -1, val: 40 },
  { id: 't5', dt: '2026-05-05', cat: 2, val: 50 },
  { id: 't6', dt: '2026-06-01', cat: 1, val: 60 },
];

describe('extraordinário e visões de gasto', () => {
  const cats = [{ id: 1, goal: 100 }, { id: 2, goal: 100 }];

  it('calcSpent ignora extraordinários, reembolsáveis e investimento', () => {
    const spent = calcSpent(sampleTxs, cats, 4, 2026);
    expect(spent[1]).toBe(10);
    expect(spent[2]).toBe(50);
  });

  it('calcMonthTotal inclui extraordinários (caixa), mas não reembolso/investimento', () => {
    expect(calcMonthTotal(sampleTxs, 4, 2026)).toBe(80);
  });

  it('calcMonthRecurring remove extraordinários', () => {
    expect(calcMonthRecurring(sampleTxs, 4, 2026)).toBe(60);
  });

  it('calcExtraTotal soma só extraordinários do mês', () => {
    expect(calcExtraTotal(sampleTxs, 4, 2026)).toBe(20);
    expect(calcExtraTotal(sampleTxs, 5, 2026)).toBe(0);
  });

  it('ehExtraordinario exclui reembolsável, investimento e flag falsa', () => {
    expect(ehExtraordinario({ id: 'a', dt: '2026-05-01', cat: 1, val: 20, extra: true })).toBe(true);
    expect(ehExtraordinario({ id: 'b', dt: '2026-05-01', cat: 1, val: 20, extra: true, reemb: true })).toBe(false);
    expect(ehExtraordinario({ id: 'c', dt: '2026-05-01', cat: -1, val: 20, extra: true })).toBe(false);
    expect(ehExtraordinario({ id: 'd', dt: '2026-05-01', cat: 1, val: 20, extra: false })).toBe(false);
    expect(ehExtraordinario({ id: 'e', dt: '2026-05-01', cat: 1, val: 20 })).toBe(false);
  });

  it('extrasDoMes lista os mesmos itens que calcExtraTotal soma', () => {
    const lista = extrasDoMes(sampleTxs, '2026-05');
    expect(lista.map(t => t.id)).toEqual(['t2']);
    expect(lista.reduce((s, t) => s + t.val, 0)).toBe(calcExtraTotal(sampleTxs, 4, 2026));
  });

  it('extrasDoMes tolera lista ausente e lançamento sem data', () => {
    expect(extrasDoMes(undefined, '2026-05')).toEqual([]);
    expect(extrasDoMes([{ id: 'x', cat: 1, val: 10, extra: true }], '2026-05')).toEqual([]);
  });

  it('lançamento legado com reemb e extra ligados não conta como extraordinário', () => {
    const txs = [{ id: 'x', dt: '2026-05-10', cat: 1, val: 99, reemb: true, extra: true }];
    expect(extrasDoMes(txs, '2026-05')).toEqual([]);
    expect(calcExtraTotal(txs, 4, 2026)).toBe(0);
    expect(calcMonthTotal(txs, 4, 2026)).toBe(0);
    expect(calcMonthRecurring(txs, 4, 2026)).toBe(0);
  });

  it('calcExtraTotal coage valor em string e fecha em janeiro e dezembro', () => {
    const txs = [
      { id: 'j', dt: '2026-01-10', cat: 1, val: '50', extra: true },
      { id: 'd', dt: '2026-12-31', cat: 1, val: 70, extra: true },
    ];
    expect(calcExtraTotal(txs, 0, 2026)).toBe(50);
    expect(calcExtraTotal(txs, 11, 2026)).toBe(70);
  });

  it('gasto do mês = recorrente + extraordinário, sem contar reembolso nem investimento', () => {
    expect(calcMonthTotal(sampleTxs, 4, 2026)).toBe(calcMonthRecurring(sampleTxs, 4, 2026) + calcExtraTotal(sampleTxs, 4, 2026));
  });
});

describe('objetivos e alocação', () => {
  it('calcSaldo subtrai o pote de objetivos', () => {
    expect(calcSaldo(1000, 500, 200, 100, 50, 0, 0, 75)).toBe(1075);
    expect(calcSaldo(1000, 500, 200, 100, 50, 0, 0)).toBe(1150);
  });

  it('calcUnalloc desconta metas, investimento e aportes de objetivos', () => {
    const cats = [{ id: 1, goal: 300 }, { id: 2, goal: 200 }];
    expect(calcUnalloc(1000, cats, 100, 50)).toBe(350);
  });

  it('calcInstMonth conta só parcelas ativas no mês', () => {
    const inst = [
      { pm: 50, end: '2026-05' },
      { pm: 30, end: '2026-04' },
      { pm: 20, end: '2026-06', start: '2026-06' },
    ];
    expect(calcInstMonth(inst, '2026-05')).toBe(50);
    expect(calcInstMonth(inst, '2026-06')).toBe(20);
  });

  it('effectiveObjMonthly não conta aporte já pago no mês nem objetivo atingido', () => {
    const objs = [
      { target: 1000, saved: 100, monthly: 100, paidYm: '2026-11' },
      { target: 1000, saved: 100, monthly: 200 },
      { target: 500, saved: 500, monthly: 50 },
    ];
    expect(effectiveObjMonthly(objs, '2026-11')).toBe(200);
    expect(effectiveObjMonthly(objs, '2026-12')).toBe(300);
  });

  it('monthsToGoal calcula meses e lida com aporte zero', () => {
    expect(monthsToGoal(1000, 400, 200)).toBe(3);
    expect(monthsToGoal(1000, 400, 0)).toBe(null);
    expect(monthsToGoal(1000, 1000, 200)).toBe(0);
  });
});

describe('projeções e ticket', () => {
  it('quantile interpola e lida com vazio', () => {
    expect(quantile([1, 2, 3, 4], 0.5)).toBe(2.5);
    expect(quantile([], 0.5)).toBe(null);
  });

  it('buildSpendIndex e monthShareAtDay calculam a curva do mês', () => {
    const index = buildSpendIndex(sampleTxs);
    expect(index['2026-05'].total).toBe(60);
    expect(index['2026-05'].byCat[1]).toBe(10);
    expect(index['2026-05'].byCat[2]).toBe(50);
    expect(monthShareAtDay(index, '2026-05', 1)).toBeCloseTo(10 / 60);
    expect(monthShareAtDay(index, '2026-05', 5)).toBe(1);
    expect(monthShareAtDay(index, '2026-05', 1, 2)).toBe(0);
  });

  it('catBaseline usa a mediana dos meses fechados', () => {
    const index = buildSpendIndex([
      { dt: '2026-04-01', cat: 1, val: 10 },
      { dt: '2026-05-01', cat: 1, val: 30 },
      { dt: '2026-05-02', cat: 1, val: 50 },
    ]);
    expect(catBaseline(index, ['2026-04', '2026-05'], 1)).toBe(45);
  });

  it('ticketStats ignora extras/reembolsáveis e calcula mediana', () => {
    const stats = ticketStats(sampleTxs.filter(t => t.dt.startsWith('2026-05')), 1);
    expect(stats.count).toBe(1);
    expect(stats.median).toBe(10);
  });

  it('unitsLeft usa o ticket mediano e nunca fica negativo', () => {
    expect(unitsLeft(100, 40, 10)).toBe(6);
    expect(unitsLeft(100, 120, 10)).toBe(0);
    expect(unitsLeft(100, 40, 0)).toBe(null);
  });

  it('daysLeftInMonth e projeções', () => {
    expect(daysLeftInMonth('2026-05', 10)).toBe(22);
    expect(projectByPace(60, 0.5)).toBe(120);
    expect(projectByPace(60, 0.05)).toBe(null);
    expect(projectLinear(60, 10, '2026-05')).toBe(186);
  });
});
