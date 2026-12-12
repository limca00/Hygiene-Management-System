import mongoose from 'mongoose';

const FprSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    fprId: { type: Number, required: true },
    area: { type: String, required: true },
    section: { type: String, required: true },
    issue: { type: String, required: true },
    checkpointStatus: { type: String, enum: ['PARTIAL', 'FAIL'], required: true },
    assignPerson: { type: String, required: true },
    targetDate: { type: String },
    status: { type: String, enum: ['OPEN', 'IN PROGRESS', 'CLOSED'], default: 'OPEN' },
    actionTaken: { type: String, default: '' },
    openDate: { type: String },
    closeDate: { type: String, default: null },
    shift: { type: String },
    auditor: { type: String },
    date: { type: String },
    alertId: { type: String }, // PriorityAlert this FPR was raised from
    alertIds: [{ type: String }], // all repeat occurrences this FPR covers (includes alertId)
    areaId: { type: String },
    checkpointName: { type: String },
    remarks: { type: String, default: '' }, // notes from the person assigning the FPR
    // Repeat failures recorded while this FPR was open (instead of new pending tickets)
    repeatCount: { type: Number, default: 0 },
    lastSeenDate: { type: String },
    lastSeenShift: { type: String }
}, { timestamps: true, id: false });

FprSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Fpr', FprSchema);

