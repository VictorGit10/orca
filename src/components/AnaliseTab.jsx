import { useState } from 'react';
import { P } from '../palette.js';
import { AnaliseHistSection } from './AnaliseHistSection.jsx';
import { AnalisePlanSection } from './AnalisePlanSection.jsx';

export function AnaliseTab({ D, dispatch }) {
  const [view, setView] = useState('hist');
  const btn = active => ({
    flex: 1,
    border: 'none',
    borderRadius: 10,
    background: active ? P.card : 'transparent',
    color: active ? P.text : P.dim,
    padding: '10px 14px',
    cursor: 'pointer',
    fontSize: 12,
    fontWeight: 800,
    letterSpacing: '.03em',
    transition: 'background .2s, color .2s',
    boxShadow: active ? '0 2px 8px rgba(0,0,0,.04)' : 'none',
  });

  return (
    <div style={{ padding: '0 24px 24px 24px', display: 'flex', flexDirection: 'column', gap: 24, marginTop: 20 }}>
      <div style={{ display: 'flex', gap: 4, background: P.card2, borderRadius: 12, padding: 4 }}>
        <button onClick={() => setView('hist')} style={btn(view === 'hist')}>Histórico</button>
        <button onClick={() => setView('plan')} style={btn(view === 'plan')}>Planejar</button>
      </div>
      {view === 'plan'
        ? <AnalisePlanSection D={D} dispatch={dispatch} />
        : <AnaliseHistSection D={D} />}
    </div>
  );
}
