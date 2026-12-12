import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, CheckCircle, X, User } from 'lucide-react';
import * as XLSX from 'xlsx';
import { FPR } from '../../types';
import { AREAS, SHIFT_TIMES, toLocalDateString, getFprCheckpoint } from '../../constants';
import TicketFilterBar, { TicketFilters, DEFAULT_TICKET_FILTERS, matchesTicketFilters } from './TicketFilterBar';

const REPORT_DEFAULTS: TicketFilters = { ...DEFAULT_TICKET_FILTERS, status: 'PENDING' };

interface Props {
  fprs: FPR[];
  onUpdateFpr: (id: string, updates: Partial<FPR>) => Promise<void>;
}

const formatDate = (d?: string | null) => (d ? toLocalDateString(new Date(d)) : '');

export default function ReportsTab({ fprs, onUpdateFpr }: Props) {
  const [filters, setFilters] = useState<TicketFilters>(REPORT_DEFAULTS);
  const [closing, setClosing] = useState<FPR | null>(null);
  const [actionText, setActionText] = useState('');
  const [actionError, setActionError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const today = toLocalDateString();

  const rows = useMemo(() => fprs
    .filter(f => matchesTicketFilters(filters, {
      date: f.openDate, // Reports filter on the day the FPR was assigned
      section: f.section,
      shift: f.shift,
      areaName: f.area,
      status: f.status,
      person: f.assignPerson,
    }))
    .sort((a, b) =>
      // Pending first (earliest target first), then closed (latest closed first)
      Number(a.status === 'CLOSED') - Number(b.status === 'CLOSED')
      || (a.status === 'CLOSED'
        ? (b.closeDate || '').localeCompare(a.closeDate || '')
        : (a.targetDate || '').localeCompare(b.targetDate || ''))
    ), [fprs, filters]);

  const summary = useMemo(() => ({
    pending: rows.filter(r => r.status !== 'CLOSED').length,
    overdue: rows.filter(r => r.status !== 'CLOSED' && r.targetDate && r.targetDate < today).length,
    closed: rows.filter(r => r.status === 'CLOSED').length,
  }), [rows, today]);

  const extraSubAreas = useMemo(() => {
    const known = new Set(AREAS.map(a => a.name));
    return Array.from(new Set(fprs.map(f => f.area).filter(a => a && !known.has(a))));
  }, [fprs]);
  const knownPeople = useMemo(() => fprs.map(f => f.assignPerson), [fprs]);

  const exportExcel = () => {
    const data = rows.map(f => ({
      'FPR No': f.fprId,
      'Assigned On': f.openDate,
      'Target Date': f.targetDate,
      'Line': f.section,
      'Shift': f.shift ? `${f.shift} (${SHIFT_TIMES[f.shift as keyof typeof SHIFT_TIMES] ?? ''})` : '',
      'Sub-area': f.area,
      'Checkpoint': getFprCheckpoint(f),
      'Result': f.checkpointStatus,
      'Issue': f.issue,
      'Remarks': f.remarks || '',
      'Seen Again': f.repeatCount ? `${f.repeatCount}× (last ${f.lastSeenDate} ${f.lastSeenShift})` : '',
      'Assigned FPR': f.assignPerson,
      'Status': f.status,
      'Closed On': formatDate(f.closeDate),
      'Action Taken': f.actionTaken || '',
      'Audit Date': f.date,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FPR Report');
    const who = filters.person.trim().replace(/[^\w-]+/g, '_') || 'All';
    XLSX.writeFile(wb, `FPR_Report_${who}_${today}.xlsx`);
  };

  const openClose = (fpr: FPR) => {
    setClosing(fpr);
    setActionText(fpr.actionTaken || '');
    setActionError(false);
  };

  const submitClose = async () => {
    if (!closing || isSaving) return;
    if (!actionText.trim()) {
      setActionError(true);
      return;
    }
    setIsSaving(true);
    try {
      await onUpdateFpr(closing.id, {
        status: 'CLOSED',
        actionTaken: actionText.trim(),
        closeDate: new Date().toISOString(),
      });
      setClosing(null);
    } catch (err) {
      // Error toast already shown; keep the dialog and text for a retry
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const personName = filters.person.trim();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <TicketFilterBar
        filters={filters}
        onChange={setFilters}
        defaults={REPORT_DEFAULTS}
        fields={['person', 'date', 'line', 'shift', 'subArea', 'status']}
        dateLabel="Assigned Date"
        extraSubAreas={extraSubAreas}
        knownPeople={knownPeople}
      />

      <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '16px' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
          <User color="#00bcd4" size={22} />
          <h2 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, margin: 0, flex: 1, minWidth: '160px' }}>
            {personName ? `Tasks for ${personName}` : 'FPR Report'}
          </h2>
          <button onClick={exportExcel} disabled={rows.length === 0} className="export-btn">
            <FileSpreadsheet size={16} /> Export to Excel
          </button>
        </div>

        {/* Summary */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
          <span className="report-pill" style={{ color: '#f59e0b' }}>{summary.pending} Pending</span>
          <span className="report-pill" style={{ color: '#ef4444' }}>{summary.overdue} Overdue</span>
          <span className="report-pill" style={{ color: '#22c55e' }}>{summary.closed} Closed</span>
        </div>

        {rows.length === 0 ? (
          <div className="empty-state">
            <div className="empty-state-icon">📄</div>
            <p className="empty-state-text">
              {personName ? `No tasks found for "${personName}" with these filters.` : 'No FPRs match the selected filters.'}
            </p>
          </div>
        ) : (
          <div className="report-table-wrap">
            <table className="report-table">
              <thead>
                <tr>
                  <th>FPR</th>
                  <th>Assigned On</th>
                  <th>Target</th>
                  <th>Line</th>
                  <th>Shift</th>
                  <th>Sub-area</th>
                  <th>Checkpoint</th>
                  <th>Issue / Remarks</th>
                  <th>Assigned FPR</th>
                  <th>Status</th>
                  <th>Closed On / Action Taken</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(f => {
                  const cp = getFprCheckpoint(f);
                  const reason = f.issue.startsWith(`${cp} - `) ? f.issue.slice(cp.length + 3) : f.issue;
                  const isClosed = f.status === 'CLOSED';
                  const isOverdue = !isClosed && !!f.targetDate && f.targetDate < today;
                  return (
                    <tr key={f.id}>
                      <td className="mono">#{String(f.fprId).padStart(3, '0')}</td>
                      <td className="mono">{f.openDate}</td>
                      <td className="mono" style={{ color: isOverdue ? '#ef4444' : undefined }}>
                        {f.targetDate}
                        {isOverdue && <span className="overdue-label" style={{ display: 'block' }}>OVERDUE</span>}
                      </td>
                      <td>{f.section}</td>
                      <td>{f.shift}</td>
                      <td style={{ fontWeight: 700, color: '#e2e8f0' }}>{f.area}</td>
                      <td>
                        <span style={{ color: f.checkpointStatus === 'FAIL' ? '#f87171' : '#fbbf24' }}>
                          {f.checkpointStatus === 'FAIL' ? '❌' : '⚠️'}
                        </span>{' '}
                        {cp}
                      </td>
                      <td className="wrap">
                        {reason}
                        {f.remarks && <div style={{ color: '#94a3b8', marginTop: '4px' }}>📝 {f.remarks}</div>}
                        {!!f.repeatCount && (
                          <div className="seen-again">🔁 Seen again ×{f.repeatCount} · last {f.lastSeenDate} {f.lastSeenShift}</div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700, color: '#00bcd4' }}>{f.assignPerson}</td>
                      <td>
                        <span className={`status-pill status-${f.status.replace(' ', '-').toLowerCase()}`}>{f.status}</span>
                      </td>
                      <td className="wrap">
                        {isClosed ? (
                          <>
                            <span className="mono">{formatDate(f.closeDate)}</span>
                            {f.actionTaken && <div style={{ color: '#4ade80', marginTop: '4px' }}>{f.actionTaken}</div>}
                          </>
                        ) : '—'}
                      </td>
                      <td>
                        {!isClosed && (
                          <button onClick={() => openClose(f)} className="table-close-btn">
                            <CheckCircle size={14} /> Close
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── CLOSE DIALOG ── */}
      {closing && (
        <div
          style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 70, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget && !isSaving) setClosing(null); }}
        >
          <div style={{ backgroundColor: '#0f1e2e', borderTop: '1px solid #1e3a4a', borderRadius: '20px 20px 0 0', padding: '20px', width: '100%', maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <h3 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, margin: 0 }}>
                Close FPR #{String(closing.fprId).padStart(3, '0')}
              </h3>
              <button onClick={() => setClosing(null)} disabled={isSaving} style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}>
                <X size={22} />
              </button>
            </div>
            <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '10px', padding: '12px', marginBottom: '14px' }}>
              <p style={{ color: '#64748b', fontSize: '12px', margin: '0 0 4px' }}>
                {closing.section} · Shift {closing.shift} · {closing.area}
              </p>
              <p style={{ color: '#e2e8f0', fontSize: '14px', fontWeight: 600, margin: 0, wordBreak: 'break-word' }}>{closing.issue}</p>
            </div>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '6px' }}>
              Action Taken / Remarks
            </label>
            <textarea
              value={actionText}
              autoFocus
              onChange={e => { setActionText(e.target.value); setActionError(false); }}
              placeholder="Describe the action taken to resolve this issue..."
              className={`mobile-input ${actionError ? 'input-error' : ''}`}
              style={{ minHeight: '100px', resize: 'vertical', lineHeight: '1.5' }}
            />
            {actionError && <p className="validation-msg">Please describe the action taken before closing.</p>}
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
              <button onClick={() => setClosing(null)} disabled={isSaving} className="dialog-btn-secondary">Cancel</button>
              <button onClick={submitClose} disabled={isSaving} className="dialog-btn-primary">
                <CheckCircle size={18} /> {isSaving ? 'Closing...' : 'Close FPR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
