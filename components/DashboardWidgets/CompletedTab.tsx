import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Users } from 'lucide-react';
import * as XLSX from 'xlsx';
import { FPR } from '../../types';
import { AREAS, SHIFT_TIMES, toLocalDateString, getFprCheckpoint } from '../../constants';
import TicketFilterBar, { TicketFilters, DEFAULT_TICKET_FILTERS, matchesTicketFilters } from './TicketFilterBar';

const PAGE_SIZE = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

// Person names are typed freely ("chaithra", "Chaithra", "Ramya "): group them case/space-insensitively
const personKey = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const displayName = (name: string) => {
  const t = name.trim().replace(/\s+/g, ' ');
  return t ? t[0].toUpperCase() + t.slice(1) : '—';
};

interface CompletedRow {
  fpr: FPR;
  person: string;
  closedOn: string;        // YYYY-MM-DD (local)
  closedApprox: boolean;   // no closeDate stored; last-updated date used instead
  daysTaken: number | null;
  onTime: boolean | null;
  autoClosed: boolean;     // closed by a passing re-audit, not by the person
  checkpoint: string;
  reason: string;
}

const toRow = (f: FPR): CompletedRow => {
  const closedRaw = f.closeDate || f.updatedAt || '';
  const closedOn = closedRaw ? toLocalDateString(new Date(closedRaw)) : '';
  const daysTaken = closedOn && f.openDate
    ? Math.max(0, Math.round((new Date(closedOn).getTime() - new Date(f.openDate).getTime()) / DAY_MS))
    : null;
  const checkpoint = getFprCheckpoint(f);
  return {
    fpr: f,
    person: displayName(f.assignPerson || ''),
    closedOn,
    closedApprox: !f.closeDate && !!closedOn,
    daysTaken,
    onTime: closedOn && f.targetDate ? closedOn <= f.targetDate : null,
    autoClosed: (f.actionTaken || '').startsWith('Passed in re-audit'),
    checkpoint,
    reason: f.issue.startsWith(`${checkpoint} - `) ? f.issue.slice(checkpoint.length + 3) : f.issue,
  };
};

const RANGES = [
  { label: 'Today', days: 0 },
  { label: '7 days', days: 6 },
  { label: '30 days', days: 29 },
  { label: 'All', days: null },
] as const;

const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return toLocalDateString(d); };

export default function CompletedTab({ fprs }: { fprs: FPR[] }) {
  const [from, setFrom] = useState(daysAgo(29));
  const [to, setTo] = useState(toLocalDateString());
  const [filters, setFilters] = useState<TicketFilters>(DEFAULT_TICKET_FILTERS);
  const [shown, setShown] = useState(PAGE_SIZE);

  const allClosed = useMemo(() => fprs.filter(f => f.status === 'CLOSED').map(toRow), [fprs]);

  const rows = useMemo(() => allClosed
    .filter(r =>
      (!from || r.closedOn >= from) && (!to || r.closedOn <= to)
      && matchesTicketFilters(filters, {
        section: r.fpr.section,
        shift: r.fpr.shift,
        areaName: r.fpr.area,
        checkpoint: r.checkpoint,
        person: r.fpr.assignPerson,
      }))
    .sort((a, b) => b.closedOn.localeCompare(a.closedOn) || (b.fpr.fprId - a.fpr.fprId)),
  [allClosed, from, to, filters]);

  // Person-wise summary of the filtered rows
  const byPerson = useMemo(() => {
    const m = new Map<string, { name: string; closed: number; onTime: number; withTarget: number; days: number; withDays: number; auto: number }>();
    rows.forEach(r => {
      const k = personKey(r.fpr.assignPerson || '');
      const p = m.get(k) || { name: r.person, closed: 0, onTime: 0, withTarget: 0, days: 0, withDays: 0, auto: 0 };
      p.closed++;
      if (r.onTime !== null) { p.withTarget++; if (r.onTime) p.onTime++; }
      if (r.daysTaken !== null) { p.withDays++; p.days += r.daysTaken; }
      if (r.autoClosed) p.auto++;
      m.set(k, p);
    });
    return Array.from(m.values())
      .map(p => ({
        ...p,
        onTimePct: p.withTarget ? Math.round((p.onTime / p.withTarget) * 100) : null,
        avgDays: p.withDays ? +(p.days / p.withDays).toFixed(1) : null,
      }))
      .sort((a, b) => b.closed - a.closed);
  }, [rows]);

  const totals = useMemo(() => {
    const withTarget = rows.filter(r => r.onTime !== null);
    const withDays = rows.filter(r => r.daysTaken !== null);
    return {
      closed: rows.length,
      onTimePct: withTarget.length ? Math.round(withTarget.filter(r => r.onTime).length / withTarget.length * 100) : null,
      avgDays: withDays.length ? +(withDays.reduce((s, r) => s + (r.daysTaken || 0), 0) / withDays.length).toFixed(1) : null,
      auto: rows.filter(r => r.autoClosed).length,
    };
  }, [rows]);

  const extraSubAreas = useMemo(() => {
    const known = new Set(AREAS.map(a => a.name));
    return Array.from(new Set(fprs.map(f => f.area).filter(a => a && !known.has(a))));
  }, [fprs]);
  const knownPeople = useMemo(
    () => Array.from(new Map(fprs.map(f => [personKey(f.assignPerson || ''), displayName(f.assignPerson || '')])).values()),
    [fprs]
  );

  const activeRange = RANGES.find(r => (r.days === null ? !from && !to : from === daysAgo(r.days) && to === toLocalDateString()));
  const setRange = (days: number | null) => {
    setFrom(days === null ? '' : daysAgo(days));
    setTo(days === null ? '' : toLocalDateString());
    setShown(PAGE_SIZE);
  };

  const exportExcel = () => {
    const detail = rows.map(r => ({
      'FPR No': r.fpr.fprId,
      'Line': r.fpr.section,
      'Sub-area': r.fpr.area,
      'Shift': r.fpr.shift ? `${r.fpr.shift} (${SHIFT_TIMES[r.fpr.shift as keyof typeof SHIFT_TIMES] ?? ''})` : '',
      'Audit Date': r.fpr.date,
      'Auditor': r.fpr.auditor || '',
      'Checkpoint': r.checkpoint,
      'Result': r.fpr.checkpointStatus,
      'Issue': r.reason,
      'Remarks (assigner)': r.fpr.remarks || '',
      'Seen Again': r.fpr.repeatCount ? `${r.fpr.repeatCount}×` : '',
      'Assigned FPR': r.person,
      'Assigned On': r.fpr.openDate || '',
      'Target Date': r.fpr.targetDate || '',
      'Closed On': r.closedOn + (r.closedApprox ? ' (approx.)' : ''),
      'Days Taken': r.daysTaken ?? '',
      'On Time': r.onTime === null ? '' : r.onTime ? 'Yes' : 'No',
      'Closed By': r.autoClosed ? 'Auto (passed re-audit)' : 'FPR',
      'Action Taken': r.fpr.actionTaken || '',
    }));
    const summary = byPerson.map(p => ({
      'Person': p.name,
      'Tasks Closed': p.closed,
      'On Time %': p.onTimePct ?? '',
      'Avg Days to Close': p.avgDays ?? '',
      'Auto-closed by Re-audit': p.auto,
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detail), 'Completed Tasks');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summary), 'By Person');
    const who = filters.person.trim().replace(/[^\w-]+/g, '_') || 'All';
    const period = from || to ? `${from || 'start'}_to_${to || 'today'}` : 'all-time';
    XLSX.writeFile(wb, `Completed_FPRs_${who}_${period}.xlsx`);
  };

  const personName = filters.person.trim();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Closed-date range */}
      <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '14px' }}>
        <h2 style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 10px' }}>
          Closed Between
        </h2>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '10px' }}>
          {RANGES.map(r => (
            <button
              key={r.label}
              onClick={() => setRange(r.days)}
              className={`date-quick-btn ${activeRange === r ? 'active' : ''}`}
              style={{ minHeight: '36px' }}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '10px' }}>
          <input type="date" value={from} onChange={e => { setFrom(e.target.value); setShown(PAGE_SIZE); }} className="mobile-input" aria-label="Closed from" />
          <input type="date" value={to} onChange={e => { setTo(e.target.value); setShown(PAGE_SIZE); }} className="mobile-input" aria-label="Closed to" />
        </div>
      </div>

      <TicketFilterBar
        filters={filters}
        onChange={f => { setFilters(f); setShown(PAGE_SIZE); }}
        fields={['person', 'line', 'shift', 'subArea', 'checkpoint']}
        dateLabel=""
        extraSubAreas={extraSubAreas}
        knownPeople={knownPeople}
      />

      {/* Summary + per-person table */}
      <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <CheckCircle2 color="#22c55e" size={22} />
          <h2 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, margin: 0, flex: 1, minWidth: '160px' }}>
            {personName ? `Completed by ${personName}` : 'Completed Tasks'}
          </h2>
          <button onClick={exportExcel} disabled={rows.length === 0} className="export-btn">
            <FileSpreadsheet size={16} /> Download Excel
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' }}>
          <span className="report-pill" style={{ color: '#22c55e' }}>{totals.closed} Closed</span>
          <span className="report-pill" style={{ color: '#00bcd4' }}>{totals.onTimePct ?? '—'}% On time</span>
          <span className="report-pill" style={{ color: '#fbbf24' }}>{totals.avgDays ?? '—'} days avg</span>
          <span className="report-pill" style={{ color: '#94a3b8' }}>{totals.auto} Auto-closed</span>
        </div>

        {byPerson.length > 0 && (
          <>
            <p style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 8px' }}>
              <Users size={14} /> By person
            </p>
            <div className="report-table-wrap" style={{ marginBottom: '16px' }}>
              <table className="report-table" style={{ minWidth: '460px' }}>
                <thead>
                  <tr><th>Person</th><th>Closed</th><th>On time</th><th>Avg days</th><th>Auto-closed</th></tr>
                </thead>
                <tbody>
                  {byPerson.map(p => (
                    <tr
                      key={p.name}
                      onClick={() => { setFilters({ ...filters, person: p.name }); setShown(PAGE_SIZE); }}
                      style={{ cursor: 'pointer' }}
                      title={`Show only ${p.name}`}
                    >
                      <td style={{ fontWeight: 700, color: '#00bcd4' }}>{p.name}</td>
                      <td>{p.closed}</td>
                      <td style={{ color: p.onTimePct === null ? undefined : p.onTimePct >= 80 ? '#22c55e' : p.onTimePct >= 60 ? '#f59e0b' : '#ef4444' }}>
                        {p.onTimePct === null ? '—' : `${p.onTimePct}%`}
                      </td>
                      <td>{p.avgDays ?? '—'}</td>
                      <td>{p.auto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Detail table */}
        {rows.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📁</div>
            <p className="empty-state-text">
              {personName ? `No completed tasks for "${personName}" in this period.` : 'No completed tasks in this period.'}
            </p>
          </div>
        ) : (
          <>
            <div className="report-table-wrap">
              <table className="report-table" style={{ minWidth: '1400px' }}>
                <thead>
                  <tr>
                    <th>FPR</th>
                    <th>Closed On</th>
                    <th>Assigned FPR</th>
                    <th>Line</th>
                    <th>Sub-area</th>
                    <th>Shift</th>
                    <th>Audit Date</th>
                    <th>Checkpoint</th>
                    <th>Issue / Remarks</th>
                    <th>Assigned On</th>
                    <th>Target</th>
                    <th>Days</th>
                    <th>Action Taken</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, shown).map(r => (
                    <tr key={r.fpr.id}>
                      <td className="mono">#{String(r.fpr.fprId).padStart(3, '0')}</td>
                      <td className="mono">
                        {r.closedOn || '—'}
                        {r.closedApprox && <span style={{ display: 'block', color: '#64748b', fontSize: '11px' }}>approx.</span>}
                      </td>
                      <td style={{ fontWeight: 700, color: '#00bcd4' }}>{r.person}</td>
                      <td>{r.fpr.section}</td>
                      <td style={{ fontWeight: 700, color: '#e2e8f0' }}>{r.fpr.area}</td>
                      <td>{r.fpr.shift}</td>
                      <td className="mono">{r.fpr.date}</td>
                      <td>
                        <span style={{ color: r.fpr.checkpointStatus === 'FAIL' ? '#f87171' : '#fbbf24' }}>
                          {r.fpr.checkpointStatus === 'FAIL' ? '❌' : '⚠️'}
                        </span>{' '}
                        {r.checkpoint}
                      </td>
                      <td className="wrap">
                        {r.reason}
                        {r.fpr.remarks && <div style={{ color: '#94a3b8', marginTop: '4px' }}>📝 {r.fpr.remarks}</div>}
                        {!!r.fpr.repeatCount && <div className="seen-again">🔁 Seen again ×{r.fpr.repeatCount}</div>}
                      </td>
                      <td className="mono">{r.fpr.openDate}</td>
                      <td className="mono">{r.fpr.targetDate}</td>
                      <td>
                        {r.daysTaken ?? '—'}
                        {r.onTime !== null && (
                          <span className={`status-pill ${r.onTime ? 'status-closed' : 'status-open'}`} style={{ display: 'block', marginTop: '4px', width: 'fit-content' }}>
                            {r.onTime ? 'On time' : 'Late'}
                          </span>
                        )}
                      </td>
                      <td className="wrap" style={{ color: '#4ade80' }}>
                        {r.autoClosed && <span className="repeat-badge" style={{ display: 'inline-block', marginBottom: '4px' }}>Auto</span>}
                        <div>{r.fpr.actionTaken || '—'}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ color: '#64748b', fontSize: '12px' }}>
                Showing {Math.min(shown, rows.length)} of {rows.length} · the Excel download always includes all {rows.length}
              </span>
              {shown < rows.length && (
                <button onClick={() => setShown(s => s + PAGE_SIZE)} className="date-quick-btn" style={{ minHeight: '36px' }}>
                  Show {Math.min(PAGE_SIZE, rows.length - shown)} more
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
