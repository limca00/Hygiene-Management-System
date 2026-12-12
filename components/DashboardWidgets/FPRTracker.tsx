import React, { useState } from 'react';
import { ClipboardList, Download, CheckCircle } from 'lucide-react';
import { FPR } from '../../types';
import { toLocalDateString, getFprCheckpoint } from '../../constants';
import * as XLSX from 'xlsx';

// Shows the FPRs it is given (already filtered by the Tickets filter bar)
export default function FPRTracker({ fprs, onUpdate }: { fprs: FPR[]; onUpdate: (id: string, updates: Partial<FPR>) => Promise<void> }) {
  const [actionTexts, setActionTexts] = useState<Record<string, string>>({});
  const [errorIds, setErrorIds] = useState<Set<string>>(new Set());

  const pendingFprs = fprs
    .filter(f => f.status !== 'CLOSED')
    .sort((a, b) => (a.openDate || '').localeCompare(b.openDate || ''));

  const closedFprs = fprs
    .filter(f => f.status === 'CLOSED')
    .sort((a, b) => (b.closeDate || '').localeCompare(a.closeDate || ''));

  const handleActionChange = (id: string, text: string) => {
    setActionTexts(prev => ({ ...prev, [id]: text }));
    const newErrors = new Set(errorIds);
    newErrors.delete(id);
    setErrorIds(newErrors);
  };

  const handleClose = async (fpr: FPR) => {
    const text = actionTexts[fpr.id] || fpr.actionTaken;
    if (!text || !text.trim()) {
      const newErrors = new Set(errorIds);
      newErrors.add(fpr.id);
      setErrorIds(newErrors);
      return;
    }
    try {
      await onUpdate(fpr.id, {
        status: 'CLOSED',
        actionTaken: text.trim(),
        closeDate: new Date().toISOString()
      });
    } catch (err) {
      // Error toast already shown; keep the typed action so it can be retried
      console.error(err);
      return;
    }
    setActionTexts(prev => {
      const next = { ...prev };
      delete next[fpr.id];
      return next;
    });
  };
  const exportExcel = () => {
    const data = [...pendingFprs, ...closedFprs].map(fpr => ({
      'Serial No': fpr.fprId,
      'Line': fpr.section,
      'Shift': fpr.shift,
      'Sub-area': fpr.area,
      'Checkpoint': getFprCheckpoint(fpr),
      'Issue': fpr.issue,
      'Remarks': fpr.remarks || '',
      'Seen Again': fpr.repeatCount ? `${fpr.repeatCount}× (last ${fpr.lastSeenDate} ${fpr.lastSeenShift})` : '',
      'Assigned FPR': fpr.assignPerson,
      'Target Date': fpr.targetDate,
      'Status': fpr.status,
      'Action Taken': fpr.actionTaken || '',
      'Open Date': fpr.openDate,
      'Close Date': fpr.closeDate ? toLocalDateString(new Date(fpr.closeDate)) : ''
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'FPRs');
    XLSX.writeFile(wb, `FPR_Tracker_${toLocalDateString()}.xlsx`);
  };

  const today = toLocalDateString();

  return (
    <div style={{ backgroundColor: '#1a2a3a', border: '1px solid #1e3a4a', borderRadius: '14px', padding: '16px' }}>

      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
        <ClipboardList color="#00bcd4" size={22} />
        <div style={{ flex: 1 }}>
          <h2 style={{ color: '#e2e8f0', fontSize: '18px', fontWeight: 700, margin: 0 }}>FPR Tracker</h2>
          <p style={{ color: '#64748b', fontSize: '12px', margin: '2px 0 0' }}>
            {pendingFprs.length} pending · {closedFprs.length} closed
          </p>
        </div>
        <button
          onClick={exportExcel}
          disabled={fprs.length === 0}
          style={{
            minWidth: '48px',
            minHeight: '48px',
            backgroundColor: '#0d1b2a',
            border: '1.5px solid #334155',
            color: '#94a3b8',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: fprs.length === 0 ? 'not-allowed' : 'pointer',
            fontFamily: 'Inter, sans-serif',
          }}
          title="Export to Excel"
        >
          <Download size={18} />
        </button>
      </div>

      {fprs.length === 0 && (
        <div className="empty-state">
          <div className="empty-state-icon">📋</div>
          <p className="empty-state-text">No FPRs match the selected filters.</p>
        </div>
      )}

      {/* ── PENDING (Open + In Progress) ── */}
      {pendingFprs.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {pendingFprs.map((fpr: FPR) => {
            const isError = errorIds.has(fpr.id);
            const cpName = getFprCheckpoint(fpr);
            const cpReason = fpr.issue.startsWith(`${cpName} - `) ? fpr.issue.slice(cpName.length + 3) : fpr.issue;
            const isOverdue = fpr.targetDate && fpr.targetDate < today;

            return (
              <div key={fpr.id} className="fpr-card">
                {/* Card header */}
                <div className="fpr-card-header">
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '8px', marginBottom: '6px' }}>
                    <div style={{ flex: 1 }}>
                      <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#475569', display: 'block', marginBottom: '2px' }}>
                        #{String(fpr.fprId).padStart(3, '0')}
                      </span>
                      <p style={{ fontSize: '15px', fontWeight: 700, color: '#e2e8f0', margin: 0, wordBreak: 'break-word' }}>
                        {fpr.area}
                      </p>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', flexShrink: 0 }}>
                      <span className="badge-section">{fpr.section} · Shift {fpr.shift}</span>
                      <span style={{
                        fontSize: '11px', fontWeight: 800, padding: '2px 8px', borderRadius: '6px',
                        backgroundColor: fpr.status === 'IN PROGRESS' ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)',
                        color: fpr.status === 'IN PROGRESS' ? '#f59e0b' : '#ef4444',
                      }}>
                        🔴 {fpr.status}
                      </span>
                    </div>
                  </div>

                  {/* Issue */}
                  <div style={{ backgroundColor: '#1a2a3a', borderRadius: '8px', padding: '8px 10px' }}>
                    <p style={{ fontSize: '13px', fontWeight: 700, color: '#e2e8f0', margin: '0 0 2px' }}>
                      {cpName}
                    </p>
                    {cpReason && (
                      <p style={{ fontSize: '13px', color: '#64748b', margin: 0, wordBreak: 'break-word' }}>
                        {cpReason}
                      </p>
                    )}
                  </div>
                  {fpr.remarks && (
                    <p style={{ fontSize: '13px', color: '#94a3b8', margin: '8px 0 0', wordBreak: 'break-word' }}>
                      📝 <strong style={{ color: '#cbd5e1' }}>Remarks:</strong> {fpr.remarks}
                    </p>
                  )}
                  {!!fpr.repeatCount && (
                    <p className="seen-again">
                      🔁 Seen again ×{fpr.repeatCount} while open · last {fpr.lastSeenDate} Shift {fpr.lastSeenShift}
                    </p>
                  )}
                </div>

                {/* Card body */}
                <div className="fpr-card-body">
                  {/* Assigned + Target */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', gap: '8px' }}>
                    <div>
                      <p style={{ fontSize: '11px', color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 2px' }}>
                        Assigned To
                      </p>
                      <p style={{ fontSize: '14px', fontWeight: 700, color: '#00bcd4', margin: 0 }}>{fpr.assignPerson}</p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <p style={{ fontSize: '11px', color: '#475569', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', margin: '0 0 2px' }}>
                        Target Date
                      </p>
                      <p style={{
                        fontSize: '13px',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        color: isOverdue ? '#ef4444' : '#94a3b8',
                        margin: 0,
                      }}>
                        {fpr.targetDate}
                      </p>
                      {isOverdue && (
                        <span className="overdue-label">OVERDUE</span>
                      )}
                    </div>
                  </div>

                  {/* Status selector */}
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, display: 'block', marginBottom: '5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Update Status
                    </label>
                    <select
                      value={fpr.status}
                      onChange={e => onUpdate(fpr.id, { status: e.target.value as any }).catch(console.error) /* select reverts on failure */}
                      className="mobile-input"
                    >
                      <option value="OPEN">OPEN</option>
                      <option value="IN PROGRESS">IN PROGRESS</option>
                    </select>
                  </div>

                  {/* Action Taken */}
                  <div style={{ marginBottom: '10px' }}>
                    <label style={{ fontSize: '12px', color: '#64748b', fontWeight: 600, display: 'block', marginBottom: '5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Action Taken
                    </label>
                    <textarea
                      placeholder="Describe the action taken to resolve this issue..."
                      value={actionTexts[fpr.id] ?? (fpr.actionTaken || '')}
                      onChange={e => handleActionChange(fpr.id, e.target.value)}
                      className={`mobile-input ${isError ? 'input-error' : ''}`}
                      style={{ minHeight: '100px', resize: 'vertical', lineHeight: '1.5' }}
                    />
                    {isError && (
                      <p className="validation-msg">Please describe the action taken before closing.</p>
                    )}
                  </div>

                  {/* Close Button */}
                  <button
                    onClick={() => handleClose(fpr)}
                    style={{
                      width: '100%',
                      minHeight: '48px',
                      backgroundColor: '#22c55e',
                      color: '#0d1b2a',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: 'pointer',
                      fontFamily: 'Inter, sans-serif',
                    }}
                  >
                    <CheckCircle size={18} />
                    Close FPR
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── CLOSED ── */}
      {closedFprs.length > 0 && (
        <>
          <p style={{ color: '#64748b', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', margin: pendingFprs.length > 0 ? '20px 0 10px' : '0 0 10px' }}>
            Closed
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {closedFprs.map((fpr: FPR) => {
            const cpName = getFprCheckpoint(fpr);
            const cpReason = fpr.issue.startsWith(`${cpName} - `) ? fpr.issue.slice(cpName.length + 3) : fpr.issue;
            const closedOn = fpr.closeDate
              ? toLocalDateString(new Date(fpr.closeDate))
              : '-';

            return (
              <div key={fpr.id} style={{
                backgroundColor: '#0d1b2a',
                border: '1px solid #1e3a4a',
                borderLeft: '4px solid #22c55e',
                borderRadius: '12px',
                padding: '14px 16px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px', gap: '8px' }}>
                  <div style={{ flex: 1 }}>
                    <span style={{ fontSize: '11px', color: '#475569', fontFamily: 'monospace' }}>#{String(fpr.fprId).padStart(3, '0')}</span>
                    <p style={{ fontSize: '15px', fontWeight: 700, color: '#94a3b8', margin: '2px 0 0', wordBreak: 'break-word' }}>
                      {fpr.area}
                    </p>
                  </div>
                  <span style={{
                    fontSize: '11px', fontWeight: 800, padding: '3px 8px', borderRadius: '6px',
                    backgroundColor: 'rgba(34,197,94,0.15)', color: '#22c55e', flexShrink: 0,
                  }}>
                    ✅ CLOSED
                  </span>
                </div>

                <p style={{ fontSize: '13px', fontWeight: 700, color: '#64748b', margin: '0 0 2px' }}>{cpName}</p>
                {cpReason && (
                  <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 8px', wordBreak: 'break-word' }}>{cpReason}</p>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '13px', color: '#64748b' }}>
                    Assigned to: <strong style={{ color: '#94a3b8' }}>{fpr.assignPerson}</strong>
                  </span>
                  <span style={{ fontSize: '12px', fontFamily: 'monospace', color: '#475569' }}>
                    Closed: {closedOn}
                  </span>
                </div>

                {fpr.actionTaken && (
                  <div style={{ backgroundColor: 'rgba(34,197,94,0.06)', border: '1px solid rgba(34,197,94,0.2)', borderRadius: '8px', padding: '10px 12px' }}>
                    <p style={{ fontSize: '12px', fontWeight: 600, color: '#22c55e', margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Action Taken
                    </p>
                    <p style={{ fontSize: '14px', color: '#4ade80', margin: 0, wordBreak: 'break-word', lineHeight: '1.5' }}>
                      "{fpr.actionTaken}"
                    </p>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </>
      )}
    </div>
  );
}
