import { useState, useMemo } from 'react';
import { P } from '../palette.js';
import { BRL, nowYM, prevYM, calcSpent, calcMonthTotal, calcMonthRecurring, calcExtraTotal, calcInstMonth } from '../utils.js';
import { Lbl, EmptyState } from './atoms.jsx';

const monLabel = m => new Date(m + '-15').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

// Variação percentual entre dois meses. Gasto MAIOR é ruim (vermelho); menor é bom.
function Trend({ cur, prev, invert = false }) {
  if (prev == null || prev === 0) return null;
  const d = cur - prev;
  if (Math.abs(d) < 0.005) return <span style={{ fontSize: 11.5, fontWeight: 700, color: P.dim2 }}>estável</span>;
  const pct = Math.round(Math.abs(d / prev) * 100);
  const up = d > 0;
  const good = invert ? up : !up;
  return (
    <span style={{ fontSize: 11.5, fontWeight: 700, color: good ? P.gb : P.rb, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      {up ? '▲' : '▼'} {pct}% <span style={{ color: P.dim2, fontWeight: 600 }}>vs. mês anterior</span>
    </span>
  );
}

// Metas de uma categoria num dado mês: usa o snapshot do histórico quando existe,
// senão o valor atual (único disponível para o mês corrente).
const goalFor = (histRec, cat, ym, isCurrent) => {
  if (isCurrent) return cat.goal;
  return histRec?.cats?.[cat.id] ?? null;
};

function CatBudgetRow({ name, hue, goal, spent }) {
  const pct = goal > 0 ? spent / goal : null;
  const color = pct == null ? P.dim : pct > 1 ? P.rb : pct > 0.8 ? P.ab : P.gb;
  return (
    <div style={{ padding: '12px 0' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 7, gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <div style={{ width: 8, height: 8, borderRadius: '50%', background: hue, flexShrink: 0 }} />
          <span style={{ fontSize: 14, fontWeight: 600, color: P.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 700, color, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
          {BRL(spent)}{goal > 0 && <span style={{ fontSize: 12, fontWeight: 500, color: P.dim }}> / {BRL(goal)}</span>}
        </span>
      </div>
      {goal > 0 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 5 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: spent > goal ? P.rb : P.dim2, fontVariantNumeric: 'tabular-nums' }}>
            {spent > goal
              ? `${BRL(spent - goal)} acima da meta`
              : `${BRL(goal - spent)} de folga`}
          </span>
        </div>
      )}
      {goal > 0 && (
        <div style={{ height: 4, borderRadius: 2, background: P.card3, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${Math.min(100, (pct || 0) * 100)}%`, borderRadius: 2, background: color, transition: 'width .3s' }} />
        </div>
      )}
    </div>
  );
}

function MonthBars({ months, totalByMonth, selMon, onSelect }) {
  const max = Math.max(...months.map(m => totalByMonth[m] || 0), 1);
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 120, paddingTop: 6 }}>
      {months.map(m => {
        const v = totalByMonth[m] || 0;
        const h = Math.max(4, (v / max) * 96);
        const active = m === selMon;
        return (
          <button key={m} onClick={() => onSelect(m)} style={{ flex: 1, border: 'none', background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 0, minWidth: 0 }}>
            <span style={{ fontSize: 10.5, fontWeight: 700, color: P.dim, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{v > 0 ? Math.round(v / 100) / 10 + 'k' : '—'}</span>
            <div style={{ width: '100%', maxWidth: 44, height: h, borderRadius: 6, background: active ? P.g : P.card3, transition: 'background .2s' }} />
            <span style={{ fontSize: 9.5, fontWeight: active ? 800 : 600, color: active ? P.gb : P.dim2, textTransform: 'capitalize', whiteSpace: 'nowrap' }}>{monLabel(m)}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AnaliseHistSection({ D }) {
  const ym = nowYM();
  const hist = useMemo(() => D.hist || [], [D.hist]);
  const histByM = useMemo(() => Object.fromEntries(hist.map(h => [h.m, h])), [hist]);
  const catMap = useMemo(() => Object.fromEntries(D.cats.map(c => [c.id, c])), [D.cats]);

  const months = useMemo(() => {
    const s = new Set([...D.txs.map(t => t.dt.slice(0, 7)), ...hist.map(h => h.m), ym]);
    return [...s].filter(Boolean).sort((a, b) => b.localeCompare(a)).slice(0, 8);
  }, [D.txs, hist, ym]);

  const [selMon, setSelMon] = useState(ym);

  const totalByMonth = useMemo(() => {
    const map = {};
    months.forEach(m => {
      const [ca, cm] = m.split('-').map(Number);
      map[m] = calcMonthTotal(D.txs, cm - 1, ca);
    });
    return map;
  }, [months, D.txs]);

  const recurringByMonth = useMemo(() => {
    const map = {};
    months.forEach(m => {
      const [ca, cm] = m.split('-').map(Number);
      map[m] = calcMonthRecurring(D.txs, cm - 1, ca);
    });
    return map;
  }, [months, D.txs]);

  const [ca, cm] = selMon.split('-').map(Number);
  const spent = useMemo(() => calcSpent(D.txs, D.cats, cm - 1, ca), [D.txs, D.cats, cm, ca]);
  const histRec = selMon === ym ? null : histByM[selMon];
  const totalSpent = totalByMonth[selMon] || 0;
  const extraTotal = useMemo(() => calcExtraTotal(D.txs, cm - 1, ca), [D.txs, cm, ca]);
  const fixTot = selMon === ym ? (D.fix || []).reduce((s, f) => s + (Number(f.val) || 0), 0) : histRec?.fixTot;
  const instMonth = selMon === ym ? calcInstMonth(D.inst, selMon) : histRec?.instMonth;
  const incTot = selMon === ym ? (D.inc || []).reduce((s, i) => s + (Number(i.val) || 0), 0) : histRec?.incTot;
  const saidaTotal = fixTot != null && instMonth != null ? fixTot + instMonth + totalSpent : null;
  const sobra = saidaTotal != null && incTot != null ? incTot - saidaTotal : null;
  const taxa = sobra != null && incTot > 0 ? sobra / incTot : null;
  const top5 = useMemo(
    () => D.txs.filter(t => t.dt.startsWith(selMon) && t.cat !== -1).sort((a, b) => Number(b.val) - Number(a.val)).slice(0, 5),
    [D.txs, selMon],
  );

  // Mês anterior ao selecionado, para as comparações de tendência.
  // No mês corrente, comparar com o mesmo período do mês passado; comparar
  // um mês parcial com um mês fechado faz o gasto parecer uma queda falsa.
  const isCurrent = selMon === ym;
  const prevMon = prevYM(selMon);
  const prevTotal = useMemo(() => {
    const [pa, pm] = prevMon.split('-').map(Number);
    const has = D.txs.some(t => t.dt.startsWith(prevMon));
    if (!has) return null;
    if (!isCurrent) return calcMonthTotal(D.txs, pm - 1, pa);
    const day = new Date().getDate();
    return D.txs.reduce((s, t) => {
      if (!t.dt.startsWith(prevMon) || t.cat === -1 || t.reemb) return s;
      return Number(t.dt.slice(8, 10)) <= day ? s + Number(t.val) : s;
    }, 0);
  }, [D.txs, prevMon, isCurrent]);

  // Soma das metas vigentes no mês selecionado (só as categorias que têm meta)
  const totalGoal = useMemo(
    () => D.cats.reduce((acc, c) => acc + (goalFor(histRec, c, selMon, selMon === ym) ?? 0), 0),
    [D.cats, histRec, selMon, ym]
  );
  const totalCatSpent = useMemo(
    () => D.cats.reduce((acc, c) => acc + (spent[c.id] || 0), 0),
    [D.cats, spent]
  );
  const saques = useMemo(() => D.txs.filter(t => t.cat === -1 && t.dt.startsWith(selMon)).reduce((s, t) => s + t.val, 0), [D.txs, selMon]);
  const potInvest = selMon === ym ? (D.investAcumulado || 0) : (histRec?.inv ?? null);

  // Evolução da reserva: meses no histórico + mês corrente (valor vivo)
  const resPoints = useMemo(() => {
    const pts = hist.map(h => ({ m: h.m, res: h.res }));
    if (!pts.some(p => p.m === ym)) pts.push({ m: ym, res: D.res });
    return pts.sort((a, b) => a.m.localeCompare(b.m)).slice(-8);
  }, [hist, D.res, ym]);

  // Média só dos meses FECHADOS — incluir o mês corrente (parcial) distorceria
  const mediaMeses = useMemo(() => {
    const fechados = months.filter(m => m !== ym).map(m => recurringByMonth[m] || 0).filter(v => v > 0);
    if (fechados.length < 2) return null;
    return fechados.reduce((a, b) => a + b, 0) / fechados.length;
  }, [months, recurringByMonth, ym]);

  const selHasData = D.txs.some(t => t.dt.startsWith(selMon)) || histRec || selMon === ym;
  const fmt = v => v == null ? '—' : BRL(v);
  const rowS = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '7px 0', gap: 12 };

  return (<div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

    {/* Seletor de mês */}
    <div style={{ overflowX: 'auto', display: 'flex', gap: 10, paddingBottom: 4, width: '100%', minWidth: 0, scrollbarWidth: 'none' }}>
      {months.map(m => (
        <button key={m} onClick={() => setSelMon(m)} style={{ border: 'none', borderRadius: 12, background: selMon === m ? '#0f766e' : P.card, color: selMon === m ? '#fff' : P.text, padding: '10px 20px', cursor: 'pointer', fontSize: 14, fontWeight: selMon === m ? 700 : 500, textTransform: 'capitalize', transition: 'all .2s', boxShadow: '0 2px 8px rgba(0,0,0,0.02)', flexShrink: 0 }}>{monLabel(m)}</button>
      ))}
    </div>

    {/* Resumo do mês selecionado */}
    {selHasData ? (<>
      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <Lbl t={`Resumo de ${monLabel(selMon)}`} />
        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1, background: P.card2, borderRadius: 14, padding: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim, marginBottom: 6 }}>Gasto variável</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{BRL(totalSpent)}</div>
            <div style={{ marginTop: 5 }}><Trend cur={totalSpent} prev={prevTotal} /></div>
            {isCurrent && <div style={{ fontSize: 10.5, color: P.dim2, marginTop: 3 }}>vs. mesmos dias do mês anterior</div>}
          </div>
          <div style={{ flex: 1, background: `${P.inv}0d`, borderRadius: 14, padding: 16 }}>
            <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.inv, marginBottom: 6 }}>Pote de investimentos</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: P.inv, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{fmt(potInvest)}</div>
            {saques > 0 && <div style={{ fontSize: 10.5, color: P.dim2, marginTop: 4 }}>saques no mês: {BRL(saques)}</div>}
          </div>
        </div>
      </div>

      {/* Saída total do mês */}
      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <Lbl t="Saída do mês" />
        <div style={rowS}><span style={{ fontSize: 13, color: P.dim }}>Fixos</span><span style={{ fontSize: 13, fontWeight: 700, color: P.text }}>{fmt(fixTot)}</span></div>
        <div style={rowS}><span style={{ fontSize: 13, color: P.dim }}>Parcelas</span><span style={{ fontSize: 13, fontWeight: 700, color: P.text }}>{fmt(instMonth)}</span></div>
        <div style={rowS}><span style={{ fontSize: 13, color: P.dim }}>Variável</span><span style={{ fontSize: 13, fontWeight: 700, color: P.text }}>{BRL(totalSpent)}</span></div>
        {extraTotal > 0 && (
          <div style={{ ...rowS, padding: '0 0 7px 0' }}>
            <span style={{ fontSize: 11.5, color: P.inv }}>dos quais extraordinários</span>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: P.inv }}>{BRL(extraTotal)}</span>
          </div>
        )}
        <div style={{ ...rowS, borderTop: `1px solid ${P.bd}`, marginTop: 4 }}>
          <span style={{ fontSize: 13, fontWeight: 800, color: P.text }}>Saída total</span>
          <span style={{ fontSize: 15, fontWeight: 800, color: P.text }}>{fmt(saidaTotal)}</span>
        </div>
        <div style={rowS}><span style={{ fontSize: 13, color: P.dim }}>Entradas</span><span style={{ fontSize: 13, fontWeight: 700, color: P.gb }}>{fmt(incTot)}</span></div>
        <div style={rowS}>
          <span style={{ fontSize: 13, color: P.dim }}>Sobra</span>
          <span style={{ fontSize: 15, fontWeight: 800, color: sobra == null ? P.dim : sobra >= 0 ? P.gb : P.rb }}>{fmt(sobra)}</span>
        </div>
        <div style={rowS}>
          <span style={{ fontSize: 13, color: P.dim }}>Taxa de poupança</span>
          <span style={{ fontSize: 13, fontWeight: 800, color: taxa == null ? P.dim : taxa >= 0 ? P.gb : P.rb }}>{taxa == null ? '—' : `${(taxa * 100).toFixed(1)}%`}</span>
        </div>
        {selMon !== ym && (fixTot == null || instMonth == null || incTot == null) && (
          <div style={{ fontSize: 11, color: P.dim2, marginTop: 8 }}>Meses antigos sem fixos/parcelas/entradas gravados aparecem como —. O variável vem das transações.</div>
        )}
      </div>

      {/* Metas vs gasto por categoria */}
      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <Lbl t="Meta × Gasto por categoria" />
        {histRec && <div style={{ fontSize: 11, color: P.dim2, marginBottom: 4 }}>Metas de como estavam em {monLabel(selMon)}</div>}
        {D.cats.map(c => (
          <CatBudgetRow key={c.id} name={c.name} hue={c.hue} goal={goalFor(histRec, c, selMon, selMon === ym) ?? 0} spent={spent[c.id] || 0} />
        ))}
        {totalGoal > 0 && (
          <div style={{ marginTop: 10, paddingTop: 14, borderTop: `1px solid ${P.bd}`, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, letterSpacing: '.04em', textTransform: 'uppercase', color: P.dim }}>Total</span>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums' }}>
                {BRL(totalCatSpent)}<span style={{ fontSize: 12, fontWeight: 500, color: P.dim }}> / {BRL(totalGoal)}</span>
              </div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: totalCatSpent > totalGoal ? P.rb : P.gb, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
                {totalCatSpent > totalGoal
                  ? `${BRL(totalCatSpent - totalGoal)} acima do orçado`
                  : `${BRL(totalGoal - totalCatSpent)} dentro do orçado`}
              </div>
            </div>
          </div>
        )}
        {extraTotal > 0 && (
          <div style={{ fontSize: 11.5, color: P.inv, fontWeight: 700, marginTop: 10 }}>
            Fora do padrão este mês: {BRL(extraTotal)} (não entra nas metas)
          </div>
        )}
      </div>

      {/* Top 5 gastos */}
      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <Lbl t="Top 5 gastos do mês" />
        {top5.length === 0 ? (
          <div style={{ fontSize: 13, color: P.dim }}>Sem gastos neste mês.</div>
        ) : top5.map(t => {
          const c = catMap[t.cat] || (t.cat === -1 ? { name: 'Investimento', hue: P.inv } : null);
          return (
            <div key={t.id} style={rowS}>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: c?.hue || P.dim, flexShrink: 0 }} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: P.text }}>{c?.name || '—'}</span>
                  {t.extra && <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', color: P.inv }}>extra</span>}
                  {t.reemb && <span style={{ fontSize: 9, fontWeight: 800, textTransform: 'uppercase', color: P.ab }}>reemb.</span>}
                </div>
                <div style={{ fontSize: 11.5, color: P.dim2, marginLeft: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t.dt.slice(8, 10)}/{t.dt.slice(5, 7)} · {t.note || 'Despesa'}
                </div>
              </div>
              <span style={{ fontSize: 14, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{BRL(t.val)}</span>
            </div>
          );
        })}
      </div>
    </>) : <EmptyState icon="📊" text="Sem dados para este mês" />}

    {/* Evolução do gasto mensal */}
    <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
      <Lbl t="Gasto mensal (caixa, últimos meses)" />
      <MonthBars months={[...months].reverse()} totalByMonth={totalByMonth} selMon={selMon} onSelect={setSelMon} />
      <div style={{ fontSize: 10.5, color: P.dim2, marginTop: 6 }}>— = sem registros no mês</div>
      {mediaMeses != null && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14, paddingTop: 12, borderTop: `1px solid ${P.bd}`, gap: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: P.dim }}>Média dos meses fechados (sem extraordinários)</span>
          <span style={{ fontSize: 14, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums' }}>{BRL(mediaMeses)}</span>
        </div>
      )}
      {selMon === ym && <div style={{ fontSize: 11, color: P.dim2, marginTop: 8 }}>Mês em andamento — valor parcial</div>}
    </div>

    {/* Evolução da reserva */}
    <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
      <Lbl t="Reserva de emergência" />
      {resPoints.length <= 1 ? (
        <div style={{ fontSize: 12.5, color: P.dim }}>O histórico da reserva começa a ser registrado a partir deste mês.</div>
      ) : resPoints.map((p, i) => {
        const prev = i > 0 ? resPoints[i - 1].res : null;
        const delta = prev == null ? null : p.res - prev;
        return (
          <div key={p.m} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: i < resPoints.length - 1 ? `1px solid ${P.bd}` : 'none' }}>
            <span style={{ fontSize: 13, color: P.dim, textTransform: 'capitalize', fontWeight: 600 }}>{monLabel(p.m)}</span>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              {delta != null && delta !== 0 && (
                <span style={{ fontSize: 11.5, fontWeight: 700, color: delta > 0 ? P.gb : P.rb, fontVariantNumeric: 'tabular-nums' }}>{delta > 0 ? '+' : '−'}{BRL(Math.abs(delta)).replace('R$', '')}</span>
              )}
              <span style={{ fontSize: 15, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums' }}>{BRL(p.res)}</span>
            </div>
          </div>
        );
      })}
    </div>
  </div>);
}