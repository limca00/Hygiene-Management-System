import express from 'express';
const router = express.Router();
import Fpr from '../models/Fpr.js';
import PriorityAlert from '../models/PriorityAlert.js';
import Counter from '../models/Counter.js';

// Atomically allocate the next FPR serial number
const nextFprId = async () => {
    if (!(await Counter.exists({ _id: 'fprId' }))) {
        // First use: continue numbering from the highest existing FPR
        const last = await Fpr.findOne().sort({ fprId: -1 }).select('fprId');
        try {
            await Counter.create({ _id: 'fprId', seq: last ? last.fprId : 0 });
        } catch (err) {
            if (err.code !== 11000) throw err; // another request seeded it first
        }
    }
    const counter = await Counter.findByIdAndUpdate(
        'fprId',
        { $inc: { seq: 1 } },
        { returnDocument: 'after' }
    );
    return counter.seq;
};

// Create FPR
router.post('/fprs', async (req, res) => {
    try {
        // fprId is always assigned by the server, never trusted from the client
        const { alertId, alertIds, fprId, ...fprData } = req.body;
        // One FPR can cover several repeat occurrences of the same issue
        const ids = Array.isArray(alertIds) && alertIds.length ? alertIds : [alertId].filter(Boolean);
        const fpr = new Fpr({ ...fprData, alertId: ids[0], alertIds: ids, fprId: await nextFprId() });
        await fpr.save();
        
        if (ids.length) {
            await PriorityAlert.updateMany({ id: { $in: ids } }, { isAssigned: true });
        }
        
        res.status(201).json(fpr);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get FPRs with optional status and limit filters
router.get('/fprs', async (req, res) => {
    try {
        const { status, limit } = req.query;
        let query = {};
        if (status) {
            if (status === 'OPEN') {
                query.status = { $ne: 'CLOSED' }; // Everything not closed is considered OPEN in the dashboard view
            } else {
                query.status = status;
            }
        }
        
        let fprsQuery = Fpr.find(query);
        if (limit) {
            fprsQuery = fprsQuery.limit(parseInt(limit, 10));
        }
        // sort by newest
        fprsQuery = fprsQuery.sort({ createdAt: -1 });

        const fprs = await fprsQuery.exec();
        res.status(200).json(fprs);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update FPR
router.put('/fprs/:id', async (req, res) => {
    try {
        const fpr = await Fpr.findOneAndUpdate(
            { id: req.params.id },
            req.body,
            { returnDocument: 'after' }
        );
        if (!fpr) return res.status(404).json({ error: `FPR ${req.params.id} not found` });
        res.status(200).json(fpr);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Close FPR
router.patch('/fprs/:id/close', async (req, res) => {
    try {
        const fpr = await Fpr.findOneAndUpdate(
            { id: req.params.id },
            { 
                status: 'CLOSED',
                actionTaken: req.body.actionTaken || 'Closed via dashboard',
                closeDate: req.body.closeDate || new Date().toISOString()
            },
            { returnDocument: 'after' }
        );
        // Never report success for an FPR that wasn't updated
        if (!fpr) return res.status(404).json({ error: `FPR ${req.params.id} not found` });
        res.status(200).json(fpr);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
