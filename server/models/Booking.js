import mongoose from 'mongoose';
import { Schema } from 'mongoose';

const bookingSchema = new Schema({
    user: {type: String, required: true, ref: 'User'},
    show: {type: String,required: true, ref: 'Show'},
    amount: {type: Number,required:true},
    bookedseats: {type: Array,required: true},
    isPaid: { type : Boolean, default: false},
    paymentLink : {type : String},
    paymentMethod: { type: String, enum: ['stripe', 'bank_transfer'], default: 'stripe' },
    transferContent: { type: String }
},{timestamps:true});

export default mongoose.model('Booking', bookingSchema);
