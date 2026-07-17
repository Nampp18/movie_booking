import { inngest } from "../Inngest/index.js";
import Booking from "../models/Booking.js";
import Show from "../models/Show.js";
import { Stripe } from 'stripe';

// To check the availability of selected seats
export const checkavailabilty = async (showId, selectedSeats) => {
    try {
        const show = await Show.findById(showId);
        if (!show) {
            return false;
        }
        const occupiedSeats = show.occupiedSeats;
        const isSeatTaken = selectedSeats.some((seat) => { occupiedSeats[seat] });

        return !isSeatTaken;
    } catch (error) {
        console.log(error);
        return false;
    }
}

// Builds a VietQR image URL + bank info for a booking
const buildBankTransferInfo = (booking) => {
    const bankBin = process.env.BANK_BIN;
    const accountNumber = process.env.BANK_ACCOUNT_NUMBER;
    const accountName = process.env.BANK_ACCOUNT_NAME;
    const content = booking.transferContent;
    const amount = booking.amount;

    const qrUrl = `https://img.vietqr.io/image/${bankBin}-${accountNumber}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(accountName)}`;

    return {
        qrUrl,
        bankInfo: {
            bankName: process.env.BANK_NAME || '',
            bankBin,
            accountNumber,
            accountName,
            amount,
            content,
        }
    };
}

// Create a booking for a specific show
export const createBooking = async (req, res) => {
    try {
        const { userId } = req.auth();
        const { showId, selectedSeats, paymentMethod } = req.body;
        const origin = req.headers.origin;
        const method = paymentMethod === 'bank_transfer' ? 'bank_transfer' : 'stripe';

        const isAvailable = await checkavailabilty(showId, selectedSeats);
        if (!isAvailable) {
            return res.json({ success: false, message: "Selected seats are not available" });
        }
        const show = await Show.findById(showId).populate('movie');
        const booking = await Booking.create({
            user: userId,
            show: showId,
            amount: show.showprice * selectedSeats.length,
            bookedseats: selectedSeats,
            paymentMethod: method,
        })
        selectedSeats.forEach((seat) => {
            return show.occupiedSeats[seat] = true;
        })
        show.markModified('occupiedSeats');
        await show.save();

        // Always release seats + delete booking if unpaid after 10 minutes
        await inngest.send({
            name: "app/checkpayment",
            data: {
                bookingId: booking._id.toString(),
            }
        })

        if (method === 'bank_transfer') {
            // Short reference code so it's easy to spot in the bank transfer content
            const transferContent = `${process.env.SEPAY_TRANSFER_PREFIX || 'QS'}${booking._id.toString().slice(-8).toUpperCase()}`;
            booking.transferContent = transferContent;
            await booking.save();

            const { qrUrl, bankInfo } = buildBankTransferInfo(booking);

            return res.json({
                success: true,
                paymentMethod: 'bank_transfer',
                bookingId: booking._id.toString(),
                qrUrl,
                bankInfo,
            });
        }

        // Stripe gateway (VND is a zero-decimal currency for Stripe: no *100 needed)
        const stripeInstance = new Stripe(`${process.env.STRIPE_SECRET_KEY}`);
        const unitAmount = Math.round(booking.amount);

        const line_items = [
            {
                price_data: {
                    currency: 'vnd',
                    product_data: {
                        name: show.movie.originalTitle,
                    },
                    unit_amount: unitAmount,
                },
                quantity: 1,
            }
        ]

        const session = await stripeInstance.checkout.sessions.create({
            success_url: `${origin}/loading/my-bookings`,
            cancel_url: `${origin}/my-bookings`,
            line_items: line_items,
            mode: 'payment',
            metadata: {
                bookingId: booking._id.toString(),
            },
        })
        booking.paymentLink = session.url;
        await booking.save();

        res.json({ success: true, paymentMethod: 'stripe', url: session.url });
    } catch (error) {
        console.error("Booking creation error:", error);
        res.json({ success: false, message: error.message });
    }
}

export const getoccupiedSeats = async (req, res) => {
    try {
        const { showId } = req.params;
        const showdata = await Show.findById(showId);
        const occupiedSeats = Object.keys(showdata.occupiedSeats);

        res.json({ success: true, occupiedSeats });
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
}

// Lightweight polling endpoint used by the bank-transfer waiting page
export const getBookingStatus = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);
        if (!booking) {
            return res.json({ success: false, message: "Booking not found" });
        }
        res.json({ success: true, isPaid: booking.isPaid });
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
}

// Re-fetch bank transfer info for an already-created bank_transfer booking
// (used by "Pay Now" on the My Bookings page)
export const getBankInfo = async (req, res) => {
    try {
        const { bookingId } = req.params;
        const booking = await Booking.findById(bookingId);
        if (!booking || booking.paymentMethod !== 'bank_transfer') {
            return res.json({ success: false, message: "Booking not found" });
        }
        if (booking.isPaid) {
            return res.json({ success: false, message: "Booking already paid" });
        }
        const { qrUrl, bankInfo } = buildBankTransferInfo(booking);
        res.json({ success: true, bookingId: booking._id.toString(), qrUrl, bankInfo });
    } catch (error) {
        res.json({ success: false, message: error.message });
    }
}
