import express from 'express';
const router = express.Router();
import Audit from '../models/Audit.js';
import PriorityAlert from '../models/PriorityAlert.js';
import Fpr from '../models/Fpr.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Find the FPR raised from an alert
const findLinkedFpr = (alert) => {
    const conditions = [{ alertId: alert.id }, { alertIds: alert.id }];
    // FPRs created before alertId was stored on them
    if (alert.areaName && alert.section && alert.date && alert.shift) {
        conditions.push({
            alertId: { $exists: false },
            area: alert.areaName,
            section: alert.section,
            date: alert.date,
            shift: alert.shift,
            issue: new RegExp(`^${escapeRegex(alert.checkpointName)} - `)
        });
    }
    return Fpr.findOne({ $or: conditions }).sort({ createdAt: -1 });
};

// Open FPR already covering this sub-area + checkpoint, if any
const findOpenFprFor = ({ areaId, checkpointName, areaName, section }) => {
    const conditions = [{ areaId, checkpointName }];
    // FPRs created before areaId/checkpointName were stored on them
    if (areaName && section) {
        conditions.push({
            areaId: { $exists: false },
            area: areaName,
            section,
            issue: new RegExp(`^${escapeRegex(checkpointName)} - `)
        });
    }
    return Fpr.findOne({ status: { $ne: 'CLOSED' }, $or: conditions }).sort({ createdAt: -1 });
};

// Keep alerts and FPRs in step with the latest audit of each checkpoint
const syncAlerts = async ({ date, shift, auditor, areas }) => {
    const recordId = `${date}_${shift}_uid`;
    const auditKey = `${date}${shift}`; // shifts sort P < Q < R

    for (const area of areas) {
        for (const cp of area.checkpoints) {
            const key = { areaId: area.areaId, checkpointName: cp.name };

            if (cp.status === 'PASS') {
                // Passed: clear alerts from this and earlier audits, closing their FPRs
                const alerts = await PriorityAlert.find(key);
                for (const alert of alerts) {
                    if (alert.date && `${alert.date}${alert.shift}` > auditKey) continue;
                    if (alert.isAssigned) {
                        const fpr = await findLinkedFpr(alert);
                        if (fpr && fpr.status !== 'CLOSED') {
                            fpr.status = 'CLOSED';
                            fpr.actionTaken = `Passed in re-audit (${date}, Shift ${shift})`;
                            fpr.closeDate = new Date().toISOString();
                            await fpr.save();
                        }
                    }
                    await alert.deleteOne();
                }
                continue;
            }

            let alert = await PriorityAlert.findOne({ recordId, ...key });
            if (!alert) {
                alert = new PriorityAlert({
                    id: `ALERT-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
                    recordId,
                    ...key,
                    areaName: area.areaName,
                    section: area.section,
                    date,
                    shift,
                    auditor
                });
                // Issue already has an open FPR: attach this repeat to it instead of raising a new ticket
                const openFpr = await findOpenFprFor({ ...key, areaName: area.areaName, section: area.section });
                if (openFpr) {
                    alert.isAssigned = true;
                    openFpr.alertIds = [...(openFpr.alertIds || []), alert.id];
                    openFpr.repeatCount = (openFpr.repeatCount || 0) + 1;
                    openFpr.lastSeenDate = date;
                    openFpr.lastSeenShift = shift;
                    await openFpr.save();
                }
            } else if (alert.isAssigned) {
                // Failed again: resurface only if its FPR is no longer open
                const fpr = await findLinkedFpr(alert);
                if (!fpr || fpr.status === 'CLOSED') alert.isAssigned = false;
            }
            alert.status = cp.status;
            alert.reason = cp.reason;
            alert.auditor = auditor;
            await alert.save();
        }
    }
};

// Save or Update Audit Record
router.post('/audits', async (req, res) => {
    try {
        const { id, date, shift, auditor, areas } = req.body;
        let audit = await Audit.findOne({ date, shift });
        if (audit) {
            // Merge areas
            areas.forEach(newArea => {
                const existingIdx = audit.areas.findIndex(a => a.areaId === newArea.areaId);
                if (existingIdx >= 0) {
                    audit.areas[existingIdx] = newArea;
                } else {
                    audit.areas.push(newArea);
                }
            });
            audit.auditor = auditor;
            await audit.save();
        } else {
            // Create new record
            audit = new Audit({ id, date, shift, auditor, areas });
            await audit.save();
        }
        await syncAlerts({ date, shift, auditor, areas });
        res.status(200).json(audit);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Audit Records
router.get('/audits', async (req, res) => {
    try {
        const audits = await Audit.find();
        res.status(200).json(audits);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create or Update Alert
router.post('/alerts', async (req, res) => {
    try {
        const { recordId, areaId, checkpointName, status, reason } = req.body;
        let alert = await PriorityAlert.findOne({ recordId, areaId, checkpointName });
        
        if (!alert) {
            alert = new PriorityAlert(req.body);
            await alert.save();
        } else {
            // Update existing alert status/reason
            alert.status = status;
            alert.reason = reason;
            await alert.save();
        }
        res.status(201).json(alert);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Unassigned Alerts
router.get('/alerts', async (req, res) => {
    try {
        // Cobweb tracker was removed; hide the alerts it raised (left untouched in the DB)
        const alerts = await PriorityAlert.find({ isAssigned: false, areaId: { $ne: 'cobweb_recleaning' } });
        res.status(200).json(alerts);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete Alert (Legacy/optional)
router.delete('/alerts/:id', async (req, res) => {
    try {
        await PriorityAlert.findOneAndDelete({ id: req.params.id });
        res.status(200).json({ message: "Alert deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Mark Alert as Assigned
router.patch('/alerts/:id', async (req, res) => {
    try {
        const alert = await PriorityAlert.findOneAndUpdate(
            { id: req.params.id },
            { isAssigned: true },
            { new: true }
        );
        res.status(200).json(alert);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
