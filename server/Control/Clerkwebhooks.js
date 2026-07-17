import { Webhook } from "svix";
import { inngest } from "../Inngest/index.js";

// Clerk sends: headers svix-id, svix-timestamp, svix-signature
// Body must be the RAW request body (not parsed JSON) for signature verification.
// Docs: https://clerk.com/docs/webhooks/sync-data
export const clerkWebhook = async (req, res) => {
    try {
        const signingSecret = process.env.CLERK_WEBHOOK_SIGNING_SECRET;
        if (!signingSecret) {
            console.error("CLERK_WEBHOOK_SIGNING_SECRET is not set in .env");
            return res.status(500).json({ success: false, message: "Server misconfigured" });
        }

        const wh = new Webhook(signingSecret);

        const svixHeaders = {
            "svix-id": req.headers["svix-id"],
            "svix-timestamp": req.headers["svix-timestamp"],
            "svix-signature": req.headers["svix-signature"],
        };

        let evt;
        try {
            // req.body must be the raw Buffer here (see server.js route setup)
            evt = wh.verify(req.body, svixHeaders);
        } catch (err) {
            console.error("Clerk webhook signature verification failed:", err.message);
            return res.status(401).json({ success: false, message: "Invalid signature" });
        }

        const eventType = evt.type; // e.g. "user.created", "user.updated", "user.deleted"

        switch (eventType) {
            case "user.created":
                await inngest.send({ name: "clerk/user.created", data: evt.data });
                break;
            case "user.updated":
                await inngest.send({ name: "clerk/user.updated", data: evt.data });
                break;
            case "user.deleted":
                await inngest.send({ name: "clerk/user.deleted", data: evt.data });
                break;
            default:
                // Ignore other event types we don't handle
                break;
        }

        return res.status(200).json({ success: true });
    } catch (error) {
        console.error("Clerk webhook error:", error);
        return res.status(500).json({ success: false, message: error.message });
    }
};