import mongoose from 'mongoose';

// Named sequence counters, e.g. { _id: 'fprId', seq: 42 }
const CounterSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 }
});

export default mongoose.model('Counter', CounterSchema);
