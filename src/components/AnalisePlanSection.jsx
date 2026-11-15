import { useMemo, useState } from 'react';
import { P } from '../palette.js';
import {
  BRL, calcSpent, calcExtraTotal, calcSumGoals, nowYM, buildSpendIndex,
  monthShareAtDay, quantile, projectByPace, projectLinear, daysLeftInMonth, monthsToGoal,
} from '../utils.js';

const inputStyle = {
  width: '100%', background: 'transparent', border: 'none', borderBottom: `2px solid ${P.bd}55`,
  borderRadius: 0, padding: '10px 2px', color: P.text, fontSize: 15, fontWeight: 600, outline: 'none',
};

function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim, marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  );
}

function ObjetivoForm({ initial, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    target: initial?.target ? String(initial.target) : '',
    monthly: initial?.monthly ? String(initial.monthly) : '',
    saved: initial?.saved ? String(initial.saved) : '',
  });
  const up = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const valid = form.name.trim().length > 0 && Number(form.target) > 0;
  return (
    <div style={{ background: P.card, borderRadius: 16, padding: 16, marginBottom: 14, border: `1px solid ${P.bl}30` }}>
      <Field label="Nome do objetivo">
        <input autoFocus value={form.name} onChange={e => up('name', e.target.value)} placeholder="Ex.: TV nova" style={inputStyle} />
      </Field>
      <div style={{ display: 'flex', gap: 12 }}>
        <div style={{ flex: 1 }}>
          <Field label="Valor-alvo">
            <input type="number" inputMode="decimal" value={form.target} onChange={e => up('target', e.target.value)} placeholder="0,00" style={inputStyle} />
          </Field>
        </div>
        <div style={{ flex: 1 }}>
          <Field label="Aporte/mês">
            <input type="number" inputMode="decimal" value={form.monthly} onChange={e => up('monthly', e.target.value)} placeholder="0,00" style={inputStyle} />
          </Field>
        </div>
      </div>
      {initial && (
        <Field label="Já guardado">
          <input type="number" inputMode="decimal" value={form.saved} onChange={e => up('saved', e.target.value)} placeholder="0,00" style={inputStyle} />
        </Field>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <button
          disabled={!valid}
          onClick={() => onSave({
            name: form.name.trim() || 'Objetivo',
            target: Math.max(0, parseFloat(form.target || 0)),
            monthly: Math.max(0, parseFloat(form.monthly || 0)),
            saved: initial ? Math.max(0, parseFloat(form.saved || 0)) : 0,
          })}
          style={{ flex: 1, border: 'none', borderRadius: 10, background: valid ? P.gb : P.bd2, color: '#fff', padding: '12px', cursor: valid ? 'pointer' : 'default', fontWeight: 800, fontSize: 13 }}
        >
          Salvar objetivo
        </button>
        <button onClick={onCancel} style={{ flex: 1, border: 'none', borderRadius: 10, background: P.card2, color: P.dim, padding: '12px', cursor: 'pointer', fontWeight: 800, fontSize: 13 }}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

export function AnalisePlanSection({ D, dispatch }) {
  const today = new Date();
  const ym = nowYM();
  const day = today.getDate();
  const [ca, cm] = ym.split('-').map(Number);
  const daysLeft = daysLeftInMonth(ym, day);
  const [form, setForm] = useState(null);
  const objs = D.objs || [];

  const spent = useMemo(() => calcSpent(D.txs, D.cats, cm - 1, ca), [D.txs, D.cats, cm, ca]);
  const recurringSpent = useMemo(() => Object.values(spent).reduce((s, v) => s + v, 0), [spent]);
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
  const linear = projectLinear(recurringSpent, day, ym);
  const projected = projectByPace(recurringSpent, medianShare);
  const useLinear = shares.length < 3 || projected == null;
  const projection = useLinear ? linear : projected;
  const projectedLow = p75 ? recurringSpent / p75 : null;
  const projectedHigh = p25 ? recurringSpent / p25 : null;
  const extraTotal = useMemo(() => calcExtraTotal(D.txs, cm - 1, ca), [D.txs, cm, ca]);
  const totalGoal = calcSumGoals(D.cats);
  const diffGoals = projection != null ? projection - totalGoal : null;

  const save = (data) => {
    if (form?.id) {
      dispatch({ type: 'UPD_OBJ', payload: { id: form.id, ...data } });
    } else {
      dispatch({ type: 'ADD_OBJ', payload: data });
    }
    setForm(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim, marginBottom: 14 }}>Projeção do mês</div>
        {day < 5 ? (
          <div style={{ fontSize: 13, color: P.dim }}>Mês começando — a projeção aparece a partir do dia 5.</div>
        ) : projection != null ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <span style={{ fontSize: 13, color: P.dim }}>Fechamento estimado</span>
              <span style={{ fontSize: 22, fontWeight: 800, color: P.text, fontVariantNumeric: 'tabular-nums' }}>{BRL(projection)}</span>
            </div>
            <div style={{ fontSize: 11.5, color: P.dim2, marginTop: 5 }}>
              {!useLinear && projectedLow != null && projectedHigh != null
                ? `faixa ${BRL(projectedLow)}–${BRL(projectedHigh)} · `
                : ''}
              {useLinear ? 'projeção linear — histórico curto' : `pela curva dos últimos ${shares.length} meses`} · sem extraordinários
            </div>
            {diffGoals != null && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${P.bd}`, display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ fontSize: 12.5, color: P.dim }}>Metas do mês: {BRL(totalGoal)}</span>
                <span style={{ fontSize: 12.5, fontWeight: 800, color: diffGoals > 0 ? P.rb : P.gb }}>
                  {diffGoals > 0 ? `pode faltar ${BRL(diffGoals)}` : `deve sobrar ${BRL(-diffGoals)}`}
                </span>
              </div>
            )}
            {extraTotal > 0 && <div style={{ fontSize: 11.5, color: P.inv, marginTop: 6 }}>já gastos fora do padrão: {BRL(extraTotal)}</div>}
            <div style={{ fontSize: 11.5, color: P.dim2, marginTop: 8 }}>{BRL(recurringSpent / daysLeft)}/dia no ritmo atual · restam {daysLeft} dias</div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: P.dim }}>Histórico insuficiente para projetar.</div>
        )}
      </div>

      <div className="fade-up" style={{ background: P.card, borderRadius: 20, padding: 24, boxShadow: '0 4px 24px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em', textTransform: 'uppercase', color: P.dim }}>Objetivos</div>
          {!form && (
            <button onClick={() => setForm({})} style={{ border: 'none', background: `${P.bl}12`, color: P.bl, borderRadius: 8, padding: '8px 12px', cursor: 'pointer', fontWeight: 800, fontSize: 11 }}>
              + Novo
            </button>
          )}
        </div>
        <div style={{ fontSize: 12, color: P.dim, marginBottom: 16 }}>
          O aporte mensal é reservado do saldo livre, como a meta de investimento. O valor guardado sai do saldo e fica no pote. O app só faz a conta — mover o dinheiro é com você.
        </div>

        {form && (
          <ObjetivoForm
            initial={form.id ? objs.find(o => o.id === form.id) : null}
            onSave={save}
            onCancel={() => setForm(null)}
          />
        )}

        {objs.length === 0 && !form && (
          <div style={{ fontSize: 13, color: P.dim, padding: '16px 0' }}>
            Guardando para algo? Crie um objetivo — ex.: TV nova, viagem.
          </div>
        )}

        {objs.map(o => {
          const target = Number(o.target) || 0;
          const saved = Number(o.saved) || 0;
          const monthly = Number(o.monthly) || 0;
          const pct = target > 0 ? Math.min(100, saved / target * 100) : 0;
          const falta = Math.max(0, target - saved);
          const eta = monthsToGoal(target, saved, monthly);
          const done = target > 0 && saved >= target;
          const alreadyPaid = String(o.paidYm || '') === ym;
          return (
            <div key={o.id} style={{ padding: '14px 0', borderBottom: `1px solid ${P.bd}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
                <span style={{ fontSize: 15, fontWeight: 700, color: P.text }}>{o.name}</span>
                <span style={{ fontSize: 13, fontWeight: 800, color: done ? P.gb : P.text, fontVariantNumeric: 'tabular-nums' }}>{BRL(saved)} / {BRL(target)}</span>
              </div>
              <div style={{ height: 4, borderRadius: 2, background: P.card3, overflow: 'hidden', marginTop: 8 }}>
                <div style={{ height: '100%', width: `${pct}%`, borderRadius: 2, background: done ? P.gb : P.bl, transition: 'width .3s' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginTop: 6 }}>
                <span style={{ fontSize: 11.5, color: done ? P.gb : P.dim2 }}>
                  {done ? 'Atingido ✓' : `faltam ${BRL(falta)}`}
                  {!done && eta != null && monthly > 0 ? ` · ≈ ${eta} ${eta === 1 ? 'mês' : 'meses'} no ritmo de ${BRL(monthly)}` : ''}
                  {!done && monthly === 0 ? ' · defina um aporte para ter uma previsão' : ''}
                </span>
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  {!done && monthly > 0 && (
                    <button
                      disabled={alreadyPaid}
                      onClick={() => dispatch({ type: 'UPD_OBJ', payload: { id: o.id, saved: Math.min(target || Infinity, saved + monthly), paidYm: ym } })}
                      style={{ border: 'none', background: alreadyPaid ? P.card2 : `${P.gb}12`, color: alreadyPaid ? P.dim2 : P.gb, borderRadius: 8, padding: '6px 10px', cursor: alreadyPaid ? 'default' : 'pointer', fontWeight: 800, fontSize: 11 }}
                    >
                      {alreadyPaid ? 'Aporte do mês ✓' : '+ Aporte'}
                    </button>
                  )}
                  <button onClick={() => setForm({ id: o.id })} style={{ border: 'none', background: P.card2, color: P.dim, borderRadius: 8, padding: '6px 10px', cursor: 'pointer', fontWeight: 700, fontSize: 11 }}>Editar</button>
                  <button
                    aria-label={`Excluir ${o.name}`}
                    onClick={() => {
                      if (window.confirm(`Excluir "${o.name}"? ${BRL(saved)} voltam ao saldo livre.`)) {
                        dispatch({ type: 'DEL_OBJ', payload: o.id });
                      }
                    }}
                    style={{ border: 'none', background: 'none', color: P.bd2, borderRadius: 8, padding: '6px 4px', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
