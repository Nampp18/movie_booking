import Booking from "../models/Booking.js";
import { inngest } from "../Inngest/index.js";

// SePay sends: { id, gateway, transactionDate, accountNumber, code, content,
//   transferType ("in" | "out"), transferAmount, accumulated, subAccount,
//   referenceCode, description }
// Docs: https://docs.sepay.vn/tich-hop-webhooks.html
export const sepayWebhook = async (req, res) => {
    try {
        // API Key auth: SePay sends header "Authorization: Apikey <your_key>"
        const authHeader = req.headers["authorization"] || "";
        const expected = `Apikey ${process.env.SEPAY_API_KEY}`;
        if (!process.env.SEPAY_API_KEY || authHeader !== expected) {
            return res.status(401).json({ success: false, message: "Unauthorized" });
        }

        const { transferType, transferAmount, content, code } = req.body;

        // Only care about money coming IN to the account
        if (transferType !== "in") {
            return res.status(200).json({ success: true, message: "Ignored (not an incoming transfer)" });
        }

        const rawContent = `${content || ""} ${code || ""}`.toUpperCase().replace(/\s+/g, "");

        // Find an unpaid bank_transfer booking whose reference code appears in the content
        const candidates = await Booking.find({
            isPaid: false,
            paymentMethod: "bank_transfer",
            transferContent: { $ne: null },
        });

        const booking = candidates.find((b) =>
            rawContent.includes(b.transferContent.toUpperCase())
        );

        if (!booking) {
            // Nothing matched yet - still return 200 so SePay doesn't keep retrying forever.
            // The transaction can be reconciled manually via SePay dashboard if needed.
            return res.status(200).json({ success: true, message: "No matching booking" });
        }

        if (transferAmount < booking.amount) {
            return res.status(200).json({ success: true, message: "Amount mismatch, not confirming" });
        }

        booking.isPaid = true;
        booking.paymentLink = "";
        await booking.save();

        await inngest.send({
            name: "app/show.booked",
            data: { bookingId: booking._id.toString() },
        });

        return res.status(200).json({ success: true, message: "Booking confirmed" });
    } catch (error) {
        console.error("SePay webhook error:", error);
        // Still 200 to avoid infinite retries storming the endpoint; log for manual follow-up.
        return res.status(200).json({ success: false, message: error.message });
    }
}
