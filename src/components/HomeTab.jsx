import { useMemo, useState } from 'react';
import { P } from '../palette.js';
import {
  BRL, calcUnalloc, buildSpendIndex, monthShareAtDay, quantile, projectByPace, projectLinear,
  daysLeftInMonth, ticketStats, unitsLeft, calcExtraTotal, nowYM,
} from '../utils.js';
import { Row, Box, HeroAmount } from './atoms.jsx';

const unitLabel = name => {
  const n = String(name || '').trim().toLowerCase();
  if (n === 'transporte' || n === 'uber') return 'corridas';
  if (n === 'comer fora' || n === 'restaurantes') return 'refeições';
  if (n === 'mercado') return 'compras';
  return 'gastos';
};

export function HomeTab({ D, spent, monthTotal, saldo, sumGoals, objsMonthly = 0, totPendRecv, onRemanejo, onCategoryClick, onInvest }) {
  const totalSpent = Object.values(spent).reduce((s, v) => s + v, 0);
  const investGoal = D.investGoal || 0;
  // O herói é o dinheiro que ainda pode ser gasto nas categorias. Investimento
  // e aportes de objetivos já são compromissos do mês e não entram aqui.
  const remaining = saldo - investGoal - objsMonthly - monthTotal;
  const unalloc = calcUnalloc(saldo, D.cats, investGoal, objsMonthly);
  const hasUnalloc = Math.abs(unalloc) > 0.5;
  // A diferença para a soma das categorias é só o não alocado e os
  // extraordinários, que saem do caixa mas não das metas.
  const catRemaining = sumGoals - totalSpent;
  const catGap = remaining - catRemaining;
  const [adv, setAdv] = useState(false);

  const today = new Date();
  const ym = nowYM();
  const day = today.getDate();
  const [ca, cm] = ym.split('-').map(Number);
  const daysLeft = daysLeftInMonth(ym, day);
  // "Quanto dá para gastar" é o restante do mês: já sem investimento/objetivos,
  // mas ainda incluindo o que não foi distribuído e descontando os extras.
  const perDay = remaining / daysLeft;
  const pendingIncome = (D.inc || []).reduce(
    (s, i) => i.got ? s : s + Math.max(0, (Number(i.val) || 0) - (Number(i.rcvd) || 0)),
    0,
  );

  const index = useMemo(() => buildSpendIndex(D.txs, { excludeExtra: true }), [D.txs]);
  const closedMonths = useMemo(
    () => [...new Set(D.txs.map(t => t.dt.slice(0, 7)))].filter(m => m < ym).sort(),
    [D.txs, ym],
  );
  const shares = useMemo(
    () => closedMonths.map(m => monthShareAtDay(index, m, day)).filter(s => s >= 0.1),
    [closedMonths, index, day],
  );
  const medianShare = quantile(shares, 0.5);
  const p25 = quantile(shares, 0.25);
  const p75 = quantile(shares, 0.75);
  const recurringSpent = totalSpent;
  const linear = projectLinear(recurringSpent, day, ym);
  const projected = projectByPace(recurringSpent, medianShare);
  const projectedLow = p75 ? recurringSpent / p75 : null;
  const projectedHigh = p25 ? recurringSpent / p25 : null;
  const useLinear = shares.length < 3 || projected == null;
  const projection = useLinear ? linear : projected;
  const extraTotal = useMemo(() => calcExtraTotal(D.txs, cm - 1, ca), [D.txs, cm, ca]);
  const diffGoals = projection != null ? projection - sumGoals : null;
  const closedTxs = useMemo(() => {
    const recent = closedMonths.slice(-6);
    return D.txs.filter(t => recent.includes(t.dt.slice(0, 7)));
  }, [D.txs, closedMonths]);

  const catRows = D.cats.map(c => {
    const g = spent[c.id] || 0;
    const rem = c.goal - g;
    const ticket = ticketStats(closedTxs, c.id);
    const units = unitsLeft(c.goal, g, ticket?.median);
    return { c, g, rem, ticket, units, perDay: rem / daysLeft };
  });
  const rowById = Object.fromEntries(catRows.map(r => [r.c.id, r]));

  const methodLabel = useLinear
    ? 'projeção linear — histórico curto'
    : `pela curva dos últimos ${shares.length} meses`;

  return (
    <div style={{ padding: '0 24px 24px 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* RESTANTE DO MÊS - Centered Hero */}
      <div className="fade-up" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 24, paddingBottom: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim, marginBottom: 8 }}>
          Restante do Mês
        </div>
        <HeroAmount value={remaining} color={remaining < -0.5 ? P.rb : remaining > 0.5 ? P.gb : P.text} size={56} />
        <div style={{ fontSize: 14, color: P.dim, fontWeight: 500, marginTop: 12 }}>
          {remaining < -0.5 ? 'acima do orçamento previsto' : remaining > 0.5 ? 'disponível para gastar' : 'orçamento totalmente utilizado'}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', columnGap: 8, rowGap: 2, marginTop: 8, fontSize: 11.5, color: P.dim2, fontWeight: 600, maxWidth: 360, lineHeight: 1.5 }}>
          <span>Soma das categorias: {BRL(catRemaining)}</span>
          {Math.abs(catGap) > 0.5 && (
            <>
              {unalloc > 0.5 && <span>+ {BRL(unalloc)} não distribuído</span>}
              {unalloc < -0.5 && <span>− {BRL(-unalloc)} de metas acima do saldo</span>}
              {extraTotal > 0.5 && <span>− {BRL(extraTotal)} fora do padrão</span>}
            </>
          )}
        </div>

        {pendingIncome > 0 && (
          <div style={{ fontSize: 12, color: P.dim2, fontWeight: 600, marginTop: 6 }}>
            inclui {BRL(pendingIncome)} a receber
          </div>
        )}

        {totPendRecv > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, fontSize: 13, color: P.ab, fontWeight: 600 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 16 }}>schedule</span>
            {BRL(totPendRecv)} aguardando ressarcimento
          </div>
        )}

        {hasUnalloc && (
          <button onClick={onRemanejo} style={{ marginTop: 20, display: 'flex', alignItems: 'center', gap: 6, border: 'none', background: 'none', color: unalloc > 0 ? P.gb : P.rb, cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
            <span className="material-symbols-outlined" style={{ fontSize: 18 }}>{unalloc > 0 ? 'add_circle' : 'error'}</span>
            {unalloc > 0 ? `Distribuir ${BRL(unalloc)}` : `Metas ${BRL(-unalloc)} acima do saldo`}
          </button>
        )}

        <button onClick={() => setAdv(v => !v)} aria-expanded={adv} style={{ marginTop: 16, border: 'none', background: 'none', color: P.dim, cursor: 'pointer', fontSize: 12, fontWeight: 700, letterSpacing: '.02em' }}>
          {adv ? '‹ Recolher' : 'Avançado ›'}
        </button>
      </div>

      {adv && (
        <>
          <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 20, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
            <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim, marginBottom: 14 }}>Quanto dá para gastar</div>
            <div style={{ fontSize: 11.5, color: P.dim2, marginBottom: 10 }}>{BRL(perDay)}/dia nos {daysLeft} dias restantes</div>

            <div style={{ height: 1, background: P.bd, margin: '0 0 14px' }} />
            {day < 5 ? (
              <div style={{ fontSize: 12.5, color: P.dim }}>Mês começando — projeção a partir do dia 5.</div>
            ) : projection != null ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                  <span style={{ fontSize: 13, color: P.dim }}>Projeção de fechamento</span>
                  <span style={{ fontSize: 18, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums' }}>{BRL(projection)}</span>
                </div>
                <div style={{ fontSize: 11.5, color: P.dim2, marginTop: 4 }}>
                  {!useLinear && projectedLow != null && projectedHigh != null
                    ? `faixa ${BRL(projectedLow)}–${BRL(projectedHigh)} · ${methodLabel}`
                    : methodLabel}
                  {' · sem extraordinários'}
                </div>
                {diffGoals != null && (
                  <div style={{ fontSize: 12, fontWeight: 700, color: diffGoals > 0 ? P.rb : P.gb, marginTop: 8 }}>
                    {diffGoals > 0 ? `Pode faltar ${BRL(diffGoals)}` : `Deve sobrar ${BRL(-diffGoals)}`} vs. metas
                  </div>
                )}
                {extraTotal > 0 && (
                  <div style={{ fontSize: 11.5, color: P.inv, marginTop: 4 }}>já gastos fora do padrão: {BRL(extraTotal)}</div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 12.5, color: P.dim }}>Histórico insuficiente para projetar.</div>
            )}
          </div>

        </>
      )}

      {/* METAS MENSAIS */}
      <div style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim }}>Metas Mensais</div>
          <button onClick={onRemanejo} aria-label="Editar metas" style={{ background: 'none', border: 'none', color: P.dim, cursor: 'pointer', display: 'flex' }}>
            <span className="material-symbols-outlined" style={{ fontSize: 20 }}>tune</span>
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {D.cats.map((c, idx) => {
            const g = spent[c.id] || 0, p = Math.min(100, c.goal > 0 ? g / c.goal * 100 : 100), over = g > c.goal;
            const rem = c.goal - g;
            return (
              <div key={c.id} className="fade-up" style={{ animationDelay: `${(idx + 1) * 30}ms`, cursor: 'pointer' }} onClick={() => onCategoryClick && onCategoryClick(c.id)}>
                <Box sx={{ padding: 0, boxShadow: 'none', borderRadius: 0, background: 'none' }}>
                  <Row
                    a={
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: over ? P.rb : c.hue, flexShrink: 0 }} />
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                          <span style={{ fontWeight: 700, fontSize: 15, color: P.text, marginBottom: 2 }}>{c.name}</span>
                          <span style={{ fontSize: 12, color: P.dim2 }}>{BRL(g)} / {BRL(c.goal)}</span>
                        </div>
                      </div>
                    }
                    b={
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                        <span style={{ fontSize: 14, fontWeight: 800, color: over ? P.rb : P.text, fontVariantNumeric: 'tabular-nums' }}>{over ? `-${BRL(Math.abs(rem))}` : BRL(rem)}</span>
                        <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: '.06em', color: P.dim2 }}>{over ? 'ACIMA' : 'RESTANTE'}</span>
                      </div>
                    }
                  />
                  <div style={{ background: P.card3, height: 2, overflow: 'hidden', marginTop: 14, borderRadius: 2 }}>
                    <div style={{ height: '100%', width: `${p}%`, background: over ? P.rb : p > 80 ? P.ab : c.hue, transition: 'width .5s cubic-bezier(.22,1,.36,1)' }} />
                  </div>
                  {adv && rowById[c.id] && (
                    <div style={{ fontSize: 11.5, color: P.dim2, marginTop: 6 }}>
                      {rowById[c.id].rem > 0 ? `restam ${BRL(rowById[c.id].rem)}` : `acima em ${BRL(-rowById[c.id].rem)}`}
                      {rowById[c.id].units != null && rowById[c.id].ticket && rowById[c.id].ticket.count >= 4
                        ? (rowById[c.id].units > 0
                          ? ` · ~${rowById[c.id].units} ${unitLabel(c.name)} de ${BRL(rowById[c.id].ticket.median)}`
                          : ' · não dá para mais um')
                        : ''}
                      {rowById[c.id].rem > 0 ? ` · ${BRL(rowById[c.id].perDay)}/dia` : ''}
                    </div>
                  )}
                </Box>
              </div>
            );
          })}
        </div>
        {extraTotal > 0 && (
          <div style={{ fontSize: 11.5, color: P.inv, fontWeight: 700, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${P.bd}` }}>
            Fora do padrão este mês: {BRL(extraTotal)} (não entra nas metas)
          </div>
        )}
      </div>

      {/* INVESTIMENTOS CARD */}
      <div className="fade-up" style={{ animationDelay: `${(D.cats.length + 1) * 30}ms`, borderRadius: 20, padding: 24, background: `linear-gradient(135deg, #e0e7ff 0%, #ede9fe 100%)`, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#4338ca', marginBottom: 8 }}>Investimentos</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
            <span style={{ fontSize: 24, fontWeight: 800, color: '#312e81', letterSpacing: '-0.02em' }}>{BRL(D.investGoal || 0)}</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#4f46e5' }}>/mês</span>
          </div>
        </div>
        <button onClick={onInvest} aria-label="Abrir pote de investimentos" style={{ position: 'absolute', right: 24, top: 24, width: 36, height: 36, borderRadius: '50%', background: '#4f46e5', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 2, boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)' }}>
          <span className="material-symbols-outlined" style={{ fontSize: 20 }}>arrow_forward</span>
        </button>
      </div>
    </div>
  );
}
