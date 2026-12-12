import { useState, useEffect } from 'react';
import { AuditRecord, FPR, PriorityAlert, CobwebSchedule, CobwebAudit } from '../types';
import { AREAS } from '../constants';

const API_BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '/api' : 'http://localhost:5000/api');

export function useStore() {
  const [records, setRecords] = useState<AuditRecord[]>([]);
  const [alerts, setAlerts] = useState<PriorityAlert[]>([]);
  const [fprs, setFprs] = useState<FPR[]>([]);
  const [cobwebSchedules, setCobwebSchedules] = useState<CobwebSchedule[]>([]);
  const [cobwebAudits, setCobwebAudits] = useState<CobwebAudit[]>([]);
  
  const [isLoading, setIsLoading] = useState(true);
  const [apiConnected, setApiConnected] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [auditsRes, alertsRes, openFprsRes, closedFprsRes, cobwebSchedulesRes, cobwebAuditsRes] = await Promise.all([
          fetch(`${API_BASE_URL}/audits`),
          fetch(`${API_BASE_URL}/alerts`),
          fetch(`${API_BASE_URL}/fprs?status=OPEN`),
          fetch(`${API_BASE_URL}/fprs?status=CLOSED&limit=10`),
          fetch(`${API_BASE_URL}/cobweb-schedule`),
          fetch(`${API_BASE_URL}/cobweb-audit`)
        ]);

        if (!auditsRes.ok || !alertsRes.ok || !openFprsRes.ok || !closedFprsRes.ok || !cobwebSchedulesRes.ok || !cobwebAuditsRes.ok) {
          throw new Error('One or more API requests failed');
        }

        const [auditsData, alertsData, openFprsData, closedFprsData, cobwebSchedulesData, cobwebAuditsData] = await Promise.all([
          auditsRes.json(),
          alertsRes.json(),
          openFprsRes.json(),
          closedFprsRes.json(),
          cobwebSchedulesRes.json(),
          cobwebAuditsRes.json()
        ]);

        setRecords(Array.isArray(auditsData) ? auditsData : []);
        setAlerts(Array.isArray(alertsData) ? alertsData : []);
        
        const openFprs = Array.isArray(openFprsData) ? openFprsData : [];
        const closedFprs = Array.isArray(closedFprsData) ? closedFprsData : [];
        setFprs([...openFprs, ...closedFprs]);

        setCobwebSchedules(Array.isArray(cobwebSchedulesData) ? cobwebSchedulesData : []);
        setCobwebAudits(Array.isArray(cobwebAuditsData) ? cobwebAuditsData : []);
        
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
      const [alertsRes, openFprsRes, closedFprsRes] = await Promise.all([
        fetch(`${API_BASE_URL}/alerts`),
        fetch(`${API_BASE_URL}/fprs?status=OPEN`),
        fetch(`${API_BASE_URL}/fprs?status=CLOSED&limit=10`)
      ]);
      if (!alertsRes.ok || !openFprsRes.ok || !closedFprsRes.ok) {
        throw new Error('One or more API requests failed');
      }
      const [alertsData, openFprsData, closedFprsData] = await Promise.all([
        alertsRes.json(),
        openFprsRes.json(),
        closedFprsRes.json()
      ]);
      setAlerts(Array.isArray(alertsData) ? alertsData : []);
      setFprs([
        ...(Array.isArray(openFprsData) ? openFprsData : []),
        ...(Array.isArray(closedFprsData) ? closedFprsData : [])
      ]);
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

  const removeAlert = (alertId: string) => {
    setAlerts(prev => prev.filter(a => a.id !== alertId));
  };

  const addFpr = async (fpr: Omit<FPR, 'id' | 'fprId'>, alertId?: string) => {
    try {
      // fprId (serial number) is assigned by the server
      const newFpr = { ...fpr, id: `FPR-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`, alertId };
      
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
      setFprs(prev => prev.map(f => f.id === id ? { ...f, ...updatedFpr } : f));
      return updatedFpr;
    } catch (err) {
      console.error('Fetch failed:', err);
      throw err;
    }
  };

  const saveCobwebAudit = async (audit: Omit<CobwebAudit, 'id'>) => {
    try {
      const newAudit = { ...audit, id: `COBWEB-${Date.now()}-${Math.random().toString(36).substring(2, 9)}` };
      const response = await fetch(`${API_BASE_URL}/cobweb-audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAudit)
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', response.status, errorText);
        throw new Error(`API failed: ${response.status}`);
      }
      
      const savedAudit = await response.json();
      setCobwebAudits(prev => [savedAudit, ...prev]);

      // If score is < 60, we also fetch alerts again to synchronize the UI
      if (audit.score < 60) {
        const alertsRes = await fetch(`${API_BASE_URL}/alerts`);
        if (alertsRes.ok) {
          const alertsData = await alertsRes.json();
          setAlerts(Array.isArray(alertsData) ? alertsData : []);
        }
      }

      return savedAudit;
    } catch (err) {
      console.error('Save cobweb audit failed:', err);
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
    removeAlert, 
    isLoading, 
    apiConnected, 
    cobwebSchedules, 
    cobwebAudits, 
    saveCobwebAudit 
  };
}
