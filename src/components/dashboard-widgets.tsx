import type { ReactNode } from 'react';
import { ArrowDownLeft, ArrowUpLeft, TrendingUp } from 'lucide-react';
import { cn } from '@/utils/cn';
import { formatMoney, formatNumber } from '@/utils/money';

export function KpiCard({ label, value, icon, tone = 'teal', foot, trend, onClick, privacy = false, currency = 'ج.م' }: { label: string; value: number | string; icon: ReactNode; tone?: 'teal' | 'gold' | 'blue' | 'red' | 'purple'; foot?: string; trend?: 'up' | 'down'; onClick?: () => void; privacy?: boolean; currency?: string }) {
  const colors = { teal: ['#e7f5f0', '#218b72'], gold: ['#fff4df', '#bf8a36'], blue: ['#ebf2fb', '#5a83b9'], red: ['#fceded', '#c55e5e'], purple: ['#f1edfb', '#8870ba'] };
  return <button className="kpi-card" onClick={onClick}><div className="kpi-top"><span className="kpi-label">{label}</span><span className="kpi-icon" style={{ background: colors[tone][0], color: colors[tone][1] }}>{icon}</span></div><div className="kpi-value">{typeof value === 'number' ? formatMoney(value, currency, 2, privacy) : value}</div>{foot && <div className={cn('kpi-foot', trend === 'up' && 'positive', trend === 'down' && 'warning')}>{trend === 'up' ? <ArrowUpLeft size={12} /> : trend === 'down' ? <ArrowDownLeft size={12} /> : <TrendingUp size={12} />}{foot}</div>}<span className="kpi-accent" style={{ background: colors[tone][1] }} /></button>;
}

export function MiniBarChart({ values, labels, privacy = false }: { values: number[]; labels: string[]; privacy?: boolean }) {
  const max = Math.max(...values, 1);
  const width = 720; const height = 220; const padX = 25; const padTop = 18; const chartH = 155; const barW = Math.min(48, (width - padX * 2) / values.length * .54);
  const points = values.map((value, index) => `${padX + index * ((width - padX * 2) / Math.max(values.length - 1, 1))},${padTop + chartH - (value / max) * chartH}`).join(' ');
  return <div className="chart-wrap"><svg className="chart-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="رسم المبيعات">
    {[0, 1, 2, 3].map(line => { const y = padTop + (chartH / 3) * line; return <g key={line}><line className="chart-grid-line" x1={padX} x2={width - padX} y1={y} y2={y} /><text className="chart-label" x={width - padX + 3} y={y + 3} textAnchor="start">{privacy ? '••' : formatNumber(Math.round(max * (1 - line / 3)))}</text></g>; })}
    {values.map((value, index) => { const x = padX + index * ((width - padX * 2) / Math.max(values.length - 1, 1)); const h = (value / max) * chartH; return <g key={`${labels[index]}-${index}`}><rect className="chart-bar" x={x - barW / 2} y={padTop + chartH - h} width={barW} height={Math.max(h, 2)} /><text className="chart-label" x={x} y={padTop + chartH + 24} textAnchor="middle">{labels[index]}</text></g>; })}
    <polyline className="chart-line" points={points} />{values.map((value, index) => { const x = padX + index * ((width - padX * 2) / Math.max(values.length - 1, 1)); const y = padTop + chartH - (value / max) * chartH; return <circle className="chart-point" key={index} cx={x} cy={y} r={3.5} />; })}
  </svg></div>;
}

export function DonutChart({ segments, centerLabel, centerValue }: { segments: { label: string; value: number; color: string }[]; centerLabel: string; centerValue: string }) {
  const total = Math.max(segments.reduce((sum, segment) => sum + segment.value, 0), 1);
  let offset = 0;
  const radius = 52; const circumference = 2 * Math.PI * radius;
  return <div style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}><div style={{ position: 'relative', width: 145, height: 145, flexShrink: 0 }}><svg viewBox="0 0 130 130" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}><circle cx="65" cy="65" r={radius} fill="none" stroke="var(--border)" strokeWidth="14" />{segments.map(segment => { const length = segment.value / total * circumference; const circle = <circle key={segment.label} cx="65" cy="65" r={radius} fill="none" stroke={segment.color} strokeWidth="14" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} strokeLinecap="butt" />; offset += length; return circle; })}</svg><div style={{ position: 'absolute', inset: 0, display: 'grid', placeContent: 'center', textAlign: 'center' }}><strong style={{ fontFamily: 'Cairo', fontSize: 18 }}>{centerValue}</strong><span style={{ color: 'var(--muted)', fontSize: 10, marginTop: 3 }}>{centerLabel}</span></div></div><div style={{ flex: 1, minWidth: 125 }}>{segments.map(segment => <div key={segment.label} style={{ display: 'flex', alignItems: 'center', gap: 7, margin: '10px 0', fontSize: 11 }}><i style={{ width: 8, height: 8, borderRadius: 2, background: segment.color }} /><span style={{ color: 'var(--muted)', flex: 1 }}>{segment.label}</span><strong className="mono">{formatNumber(segment.value)}</strong></div>)}</div></div>;
}
