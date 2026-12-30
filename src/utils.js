export const SCHEMA_VERSION = 2;

export const BRL = v =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v ?? 0);

export const ISO = () => new Date().toISOString().slice(0, 10);

export const fmtDate = d =>
  new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });

export const mLeft = end => {
  const [y, m] = end.split('-').map(Number);
  const n = new Date();
  return Math.max(0, (y - n.getFullYear()) * 12 + (m - 1 - n.getMonth()) + 1);
};

export const nowYM = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
};

const numeroDoBackup = v => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  return Number.isFinite(n) ? n : null;
};

const dataDoBackupValida = dt => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) return false;
  const [ano, mes, dia] = dt.split('-').map(Number);
  const d = new Date(ano, mes - 1, dia);
  return d.getFullYear() === ano && d.getMonth() === mes - 1 && d.getDate() === dia;
};

// Valida o mínimo para um backup virar estado do Orça. Metas ausentes ou
// inválidas viram 0; valores numéricos viram Number; lançamentos inválidos
// recusam o arquivo inteiro. Nunca importe um backup sem passar por aqui.
export const normalizarBackup = data => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('O backup precisa ser um objeto JSON.');
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(data.lastMonth || ''))) {
    throw new Error('O backup não tem um lastMonth válido (YYYY-MM).');
  }
  if (!Array.isArray(data.cats) || !Array.isArray(data.txs)) {
    throw new Error('O backup não tem as listas cats e txs.');
  }

  const cats = data.cats.map((c, i) => {
    if (!c || c.id == null) throw new Error(`Categoria ${i + 1} sem id.`);
    const goal = numeroDoBackup(c.goal);
    return { ...c, goal: goal == null ? 0 : Math.max(0, goal) };
  });
  const ids = new Set();
  cats.forEach(c => {
    const id = String(c.id);
    if (ids.has(id)) throw new Error(`Categoria duplicada: ${id}.`);
    ids.add(id);
  });

  const txIds = new Set();
  const txs = data.txs.map((t, i) => {
    if (!t || t.id == null) throw new Error(`Lançamento ${i + 1} sem id.`);
    if (txIds.has(String(t.id))) throw new Error(`Lançamento duplicado: ${t.id}.`);
    txIds.add(String(t.id));
    const dt = String(t.dt || '');
    if (!dataDoBackupValida(dt)) throw new Error(`Lançamento ${i + 1} com data inválida.`);
    const val = numeroDoBackup(t.val);
    if (val == null || val <= 0) throw new Error(`Lançamento ${i + 1} com valor inválido.`);
    const cat = numeroDoBackup(t.cat);
    if (cat == null) throw new Error(`Lançamento ${i + 1} sem categoria válida.`);
    return { ...t, dt, cat, val, reemb: t.reemb === true, extra: t.extra === true };
  });

  const numeroOuZero = v => numeroDoBackup(v) ?? 0;
  return {
    ...data,
    lastMonth: String(data.lastMonth),
    bal: numeroOuZero(data.bal),
    res: numeroOuZero(data.res),
    investGoal: numeroOuZero(data.investGoal),
    investAcumulado: numeroOuZero(data.investAcumulado),
    calc: data.calc && Array.isArray(data.calc.accts) && Array.isArray(data.calc.cards)
      ? data.calc
      : { accts: [], cards: [] },
    cats,
    txs,
    inc: Array.isArray(data.inc) ? data.inc : [],
    fix: Array.isArray(data.fix) ? data.fix : [],
    inst: Array.isArray(data.inst) ? data.inst : [],
    recv: Array.isArray(data.recv) ? data.recv : [],
    hist: Array.isArray(data.hist) ? data.hist : [],
    objs: Array.isArray(data.objs) ? data.objs : [],
  };
};

export const calcSpent = (txs, cats, cm, ca) => {
  const a = {};
  cats.forEach(c => (a[c.id] = 0));
  txs.forEach(t => {
    const d = new Date(t.dt + 'T12:00:00');
    // Visão de metas: extraordinários saem do padrão e não estouram a categoria.
    if (t.cat !== -1 && !t.reemb && !t.extra && d.getMonth() === cm && d.getFullYear() === ca)
      a[t.cat] = (a[t.cat] || 0) + t.val;
  });
  return a;
};

export const calcTotFix = fix => fix.reduce((s, g) => s + g.val, 0);

export const calcTotInst = inst => inst.reduce((s, p) => s + p.pm * mLeft(p.end), 0);

export const calcTotInc = inc => inc.reduce((s, e) => {
  if (e.got) return s;
  return s + Math.max(0, e.val - (e.rcvd || 0));
}, 0);

export const calcSumGoals = cats => (cats || []).reduce((s, c) => s + (Number(c.goal) || 0), 0);

// Restante das metas do mês: o valor que o usuário alocou para as categorias
// (soma das metas) menos o que já foi gasto nelas. É o número grande da Home.
// Não é o saldo livre: os gastos do mês consomem as metas, não o saldo.
export const calcGoalsRemaining = (cats, spent) =>
  (cats || []).reduce(
    (s, c) => s + (Number(c.goal) || 0) - (Number(spent?.[c.id]) || 0),
    0,
  );

// Usado pela migração de nome de categoria. O rename só roda se o nome atual
// ainda for o antigo; assim o evento é idempotente e não desfaz um nome novo.
export const needsCatMigration = (cats, id, from) =>
  (cats || []).some(c => c.id === id && String(c.name).trim().toLowerCase() === String(from).trim().toLowerCase());

export const calcTotPendRecv = (recv, cm, ca) =>
  recv.reduce((s, r) => {
    if (r.got) return s;
    if (!r.dt) return s;
    const d = new Date(r.dt + 'T12:00:00');
    const isCurrentMonth = d.getMonth() === cm && d.getFullYear() === ca;
    return isCurrentMonth ? s : s + r.val;
  }, 0);

export const calcSaldo = (bal, totInc, totFix, res, totInst, investReserve, totPendRecv, objsSaved = 0) =>
  bal + totInc + (totPendRecv || 0) - totFix - res - totInst - (investReserve || 0) - (objsSaved || 0);

// Disponível para alocar: saldo livre menos metas de categorias, investimento e
// aportes mensais dos objetivos. A soma dos aportes é um compromisso do mês.
export const calcUnalloc = (saldo, cats, investGoal = 0, objsMonthly = 0) =>
  saldo - calcSumGoals(cats) - (investGoal || 0) - (objsMonthly || 0);

// Aporte mensal efetivo dos objetivos: não conta duas vezes no mesmo mês
// (o botão "+ Aporte" marca paidYm) nem depois que o alvo foi atingido.
export const effectiveObjMonthly = (objs, ym) =>
  (objs || []).reduce((s, o) => {
    if (String(o.paidYm || '') === String(ym)) return s;
    const target = Number(o.target) || 0;
    const saved = Number(o.saved) || 0;
    if (target > 0 && saved >= target) return s;
    return s + (Number(o.monthly) || 0);
  }, 0);

// Total gasto num mês para CAIXA: inclui extraordinários (o dinheiro saiu),
// mas continua excluindo investimento e reembolsáveis.
export const calcMonthTotal = (txs, cm, ca) =>
  txs.reduce((s, t) => {
    const d = new Date(t.dt + 'T12:00:00');
    if (t.cat !== -1 && !t.reemb && d.getMonth() === cm && d.getFullYear() === ca) return s + t.val;
    return s;
  }, 0);

// Gasto recorrente do mês: a visão que alimenta médias e projeções.
export const calcMonthRecurring = (txs, cm, ca) =>
  txs.reduce((s, t) => {
    const d = new Date(t.dt + 'T12:00:00');
    if (t.cat !== -1 && !t.reemb && !t.extra && d.getMonth() === cm && d.getFullYear() === ca) return s + t.val;
    return s;
  }, 0);

// Extraordinário que conta: fora das metas/médias, entra no caixa e no total de
// extraordinários do mês. Reembolsável e saque de investimento ficam de fora
// mesmo que um dado antigo tenha as duas flags ligadas.
export const ehExtraordinario = t => !!t?.extra && t.cat !== -1 && !t.reemb;

// Lista dos extraordinários de um mês 'YYYY-MM' (o mês inteiro, inclusive
// lançamentos futuros do mesmo mês — mesma regra de calcMonthTotal/HistTab).
export const extrasDoMes = (txs, ym) =>
  (txs || []).filter(t => ehExtraordinario(t) && String(t.dt || '').slice(0, 7) === ym);

// Extraordinários do mês: saem do caixa, mas não das metas/médias.
// cm é 0-based, como nas demais funções de gasto (maio = 4).
export const calcExtraTotal = (txs, cm, ca) => {
  const ym = `${ca}-${String(cm + 1).padStart(2, '0')}`;
  return extrasDoMes(txs, ym).reduce((s, t) => s + (Number(t.val) || 0), 0);
};

// Parcela efetivamente devida no mês (estoque de inst vs. fluxo mensal).
export const calcInstMonth = (inst, ym) =>
  (inst || []).reduce((s, p) => {
    const end = String(p.end || '');
    if (!end || end < ym) return s;
    const start = p.start ? String(p.start) : '';
    if (start && start > ym) return s;
    return s + (Number(p.pm) || 0);
  }, 0);

export const monthsToGoal = (target, saved, monthly) => {
  const falta = Math.max(0, (Number(target) || 0) - (Number(saved) || 0));
  if (!falta) return 0;
  const m = Number(monthly) || 0;
  return m > 0 ? Math.ceil(falta / m) : null;
};

export const quantile = (values, q) => {
  const arr = (values || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  if (!arr.length) return null;
  const pos = (arr.length - 1) * Math.max(0, Math.min(1, q));
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return lo === hi ? arr[lo] : arr[lo] + (arr[hi] - arr[lo]) * (pos - lo);
};

// Índice de gasto por mês, categoria e dia. Base das projeções e do ticket.
// Por padrão exclui extraordinários; o caixa continua usando calcMonthTotal.
export const buildSpendIndex = (txs, { excludeExtra = true } = {}) => {
  const index = {};
  (txs || []).forEach(t => {
    if (t.cat === -1 || t.reemb) return;
    if (excludeExtra && t.extra) return;
    const ym = String(t.dt).slice(0, 7);
    const day = Number(String(t.dt).slice(8, 10));
    const val = Number(t.val) || 0;
    const m = index[ym] || (index[ym] = { total: 0, byCat: {}, byDay: {}, byDayCat: {} });
    m.total += val;
    m.byCat[t.cat] = (m.byCat[t.cat] || 0) + val;
    m.byDay[day] = (m.byDay[day] || 0) + val;
    m.byDayCat[t.cat] = m.byDayCat[t.cat] || {};
    m.byDayCat[t.cat][day] = (m.byDayCat[t.cat][day] || 0) + val;
  });
  return index;
};

// Fração do gasto do mês que já ocorreu até um dia. É a curva que corrige a
// projeção linear: no começo do mês o gasto é naturalmente mais concentrado.
export const monthShareAtDay = (index, ym, day, catId = null) => {
  const m = index?.[ym];
  if (!m) return 0;
  const total = catId == null ? m.total : (m.byCat[catId] || 0);
  if (!total) return 0;
  const byDay = catId == null ? m.byDay : (m.byDayCat[catId] || {});
  let sum = 0;
  for (let d = 1; d <= day; d++) sum += byDay[d] || 0;
  return sum / total;
};

export const catBaseline = (index, months, catId) => {
  const vals = (months || []).map(m => index?.[m]?.byCat?.[catId] || 0).filter(v => v > 0);
  return vals.length ? quantile(vals, 0.5) : null;
};

export const ticketStats = (txs, catId, { excludeExtra = true } = {}) => {
  const vals = (txs || [])
    .filter(t => t.cat === catId && !t.reemb && (!excludeExtra || !t.extra))
    .map(t => Number(t.val) || 0)
    .filter(v => v > 0);
  if (!vals.length) return null;
  return {
    avg: vals.reduce((s, v) => s + v, 0) / vals.length,
    median: quantile(vals, 0.5),
    count: vals.length,
  };
};

export const unitsLeft = (goal, spent, ticket) => {
  if (!ticket || ticket <= 0) return null;
  return Math.max(0, Math.floor(((Number(goal) || 0) - (Number(spent) || 0)) / ticket));
};

export const daysInMonth = ym => {
  const [y, m] = String(ym).split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

export const daysLeftInMonth = (ym, day) =>
  Math.max(1, daysInMonth(ym) - (Number(day) || 1) + 1);

export const projectByPace = (spentToDate, shareAtDay) => {
  if (!shareAtDay || shareAtDay < 0.1) return null;
  return (Number(spentToDate) || 0) / shareAtDay;
};

export const projectLinear = (spentToDate, day, ym) =>
  (Number(spentToDate) || 0) / Math.max(1, Number(day) || 1) * daysInMonth(ym);

// Mês anterior a um 'YYYY-MM'
export const prevYM = ym => {
  const [y, m] = ym.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
};

// Reconstrói registros de histórico mensal a partir de snapshots do Supabase.
//
// Um SNAPSHOT_MONTHLY é gravado DEPOIS do rollover, então seu payload já é o
// estado do mês novo: `payload.lastMonth` é o mês que está começando e o mês
// que ele de fato descreve (metas e reserva vigentes) é o ANTERIOR. Snapshots
// gravados pela v1.2+ já trazem `payload.hist` pronto — nesses, usamos o
// histórico embutido em vez de reconstruir.
export const histFromSnaps = snaps =>
  (snaps || []).flatMap(s => {
    const p = s.payload || {};
    if (Array.isArray(p.hist) && p.hist.length) return p.hist.filter(h => h && h.m);
    if (!p.lastMonth) return [];
    return [{
      m: prevYM(p.lastMonth),
      cats: Object.fromEntries((p.cats || []).map(c => [c.id, c.goal])),
      res: p.res || 0,
      bal: p.bal || 0,
      inv: p.investAcumulado || 0,
    }];
  });

// Mescla históricos por mês (base local vence extra/snapshot em caso de
// divergência) — mais antigo primeiro, cap 36. `minM` descarta meses anteriores
// ao início real dos dados, evitando meses fantasma vindos do backfill.
export const mergeHist = (base, extra, minM) => {
  const map = new Map((extra || []).filter(h => h && h.m).map(h => [h.m, h]));
  (base || []).filter(h => h && h.m).forEach(h => map.set(h.m, h));
  return [...map.values()]
    .filter(h => !minM || h.m >= minM)
    .sort((a, b) => a.m.localeCompare(b.m))
    .slice(-36);
};

// Escolhe o snapshot que serve de baseline. Normalmente é o mais recente, mas
// um snapshot pode ter sido gravado a partir de um estado local incompleto
// (ex.: aparelho que abriu o app antes de terminar o catch-up). Um baseline
// desses "congela" o app num passado errado, então rejeitamos o candidato
// quando um snapshot MAIS ANTIGO tem mais que o dobro das transações dele.
export const pickBaseline = snaps => {
  const ord = [...(snaps || [])].sort((a, b) => Number(b.device_ts) - Number(a.device_ts));
  if (!ord.length) return null;
  // Snapshots de clientes antigos não conhecem os campos novos (extra, objs,
  // totais do hist). Prefira a maior schemaVersion; se só existir a antiga,
  // ainda dá para usar, mas o README pede para atualizar todos os aparelhos.
  const version = s => Number(s?.payload?.schemaVersion) || 1;
  const maxV = Math.max(...ord.map(version));
  const pool = ord.filter(s => version(s) === maxV);
  const nTx = s => (s?.payload?.txs || []).length;
  for (let i = 0; i < pool.length; i++) {
    const older = pool.slice(i + 1);
    if (!older.some(o => nTx(o) > nTx(pool[i]) * 2 + 1)) return pool[i];
  }
  return pool[0] || null;
};
