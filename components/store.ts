import { useState, useEffect } from 'react';
import { AuditRecord, FPR, PriorityAlert } from '../types';
import { AREAS } from '../constants';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export function useStore() {
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [alerts, setAlerts] = useState<PriorityAlert[]>([]);
  const [fprs, setFprs] = useState<FPR[]>([]);
  
  const [isLoading, setIsLoading] = useState(true);
  const [apiConnected, setApiConnected] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        // All FPRs (open and closed) — the Reports tab needs the full history
        const [auditsRes, alertsRes, fprsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/audits`),
          fetch(`${API_BASE_URL}/alerts`),
          fetch(`${API_BASE_URL}/fprs`)
        ]);

        if (!auditsRes.ok || !alertsRes.ok || !fprsRes.ok) {
          throw new Error('One or more API requests failed');
        }

        const [auditsData, alertsData, fprsData] = await Promise.all([
          auditsRes.json(),
          alertsRes.json(),
          fprsRes.json()
        ]);

        setRecords(Array.isArray(auditsData) ? auditsData : []);
        setAlerts(Array.isArray(alertsData) ? alertsData : []);
        
        setFprs(Array.isArray(fprsData) ? fprsData : []);

        
        setApiConnected(true);
      } catch (err) {
        console.error('Initial data fetch failed:', err);
        setApiConnected(false);
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, []);

  // Reload alerts and FPRs after the server has changed them.
  // Never throws: the save that triggered it has already succeeded.
  const refreshTickets = async () => {
    try {
      const [alertsRes, fprsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/alerts`),
        fetch(`${API_BASE_URL}/fprs`)
      ]);
      if (!alertsRes.ok || !fprsRes.ok) {
        throw new Error('One or more API requests failed');
      }
      const [alertsData, fprsData] = await Promise.all([alertsRes.json(), fprsRes.json()]);
      setAlerts(Array.isArray(alertsData) ? alertsData : []);
      setFprs(Array.isArray(fprsData) ? fprsData : []);
    } catch (err) {
      console.error('Failed to refresh alerts/FPRs:', err);
    }
  };

  const saveAudit = async (record: AuditRecord) => {
    try {
      // Area name/section let the server build alerts for failed checkpoints
      const payload = {
        ...record,
        areas: record.areas.map(a => {
          const areaDef = AREAS.find(x => x.id === a.areaId);
          return { ...a, areaName: areaDef?.name, section: areaDef?.section };
        })
      };
      const response = await fetch(`${API_BASE_URL}/audits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', response.status, errorText);
        throw new Error(`Failed to save. Please check your connection. (${response.status})`);
      }
      
      const savedRecord = await response.json();

      setRecords(prev => {
        const existingIdx = prev.findIndex(r => r.date === record.date && r.shift === record.shift);
        let next = [...prev];
        if (existingIdx >= 0) {
          const existingRecord = next[existingIdx];
          const newAreas = [...existingRecord.areas];
          record.areas.forEach(newArea => {
            const areaIdx = newAreas.findIndex(a => a.areaId === newArea.areaId);
            if (areaIdx >= 0) newAreas[areaIdx] = newArea;
            else newAreas.push(newArea);
          });
          next[existingIdx] = { ...existingRecord, areas: newAreas };
        } else {
          next.push(record);
        }
        return next;
      });

      // Server raised/cleared alerts and may have auto-closed FPRs
      await refreshTickets();
      return savedRecord;
    } catch (err) {
      console.error('Fetch failed:', err);
      throw err;
    }
  };

  const removeAlerts = (alertIds: string[]) => {
    setAlerts(prev => prev.filter(a => !alertIds.includes(a.id)));
  };

  // alertIds: every repeat occurrence this FPR covers
  const addFpr = async (fpr: Omit<FPR, 'id' | 'fprId'>, alertIds: string[] = []) => {
    try {
      // fprId (serial number) is assigned by the server
      const newFpr = { ...fpr, id: `FPR-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`, alertIds };
      
      const response = await fetch(`${API_BASE_URL}/fprs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newFpr)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', response.status, errorText);
        throw new Error(`API failed: ${response.status}`);
      }
      
      const savedFpr = await response.json();
      setFprs(prev => [...prev, savedFpr]);
      return savedFpr;
    } catch (err) {
      console.error('Fetch failed:', err);
      throw err;
    }
  };

  const updateFpr = async (id: string, updates: Partial<FPR>) => {
    try {
      let response;
      if (updates.status === 'CLOSED') {
        response = await fetch(`${API_BASE_URL}/fprs/${id}/close`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            actionTaken: updates.actionTaken || 'Closed via dashboard',
            closeDate: updates.closeDate || new Date().toISOString()
          })
        });
      } else {
        response = await fetch(`${API_BASE_URL}/fprs/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updates)
        });
      }
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', response.status, errorText);
        throw new Error(`API failed: ${response.status}`);
      }
      
      const updatedFpr = await response.json();
      if (!updatedFpr || (updates.status === 'CLOSED' && updatedFpr.status !== 'CLOSED')) {
        throw new Error(`FPR ${id} was not updated on the server`);
      }
      setFprs(prev => prev.map(f => f.id === id ? { ...f, ...updatedFpr } : f));
      return updatedFpr;
    } catch (err) {
      console.error('Fetch failed:', err);
      throw err;
    }
  };

  return { 
    records, 
    fprs, 
    alerts, 
    saveAudit, 
    addFpr, 
    updateFpr, 
    removeAlerts, 
    isLoading, 
    apiConnected
  };
}
