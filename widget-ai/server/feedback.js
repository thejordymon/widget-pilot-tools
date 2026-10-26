const categories = new Set(["Bug", "Suggestion", "General"]);

export function createFeedbackHandler({
    saveFeedback = async () => false,
    sendFeedbackEmail = async () => false,
    logger = console,
} = {}) {
    return async (req, res) => {
        const { category, message, name, contact } = req.body ?? {};
        if (typeof message !== "string" || !message.trim()) {
            return res.status(400).json({ error: "Message is required." });
        }
        if (message.length > 5000) {
            return res.status(400).json({ error: "Message is too long." });
        }
        if (!categories.has(category)) {
            return res.status(400).json({ error: "Category must be one of: Bug, Suggestion, General." });
        }
        for (const [field, value] of [["Name", name], ["Contact", contact]]) {
            if (value != null && typeof value !== "string") {
                return res.status(400).json({ error: `${field} must be text.` });
            }
        }

        const record = {
            category,
            message: message.trim(),
            name: name?.trim() || null,
            contact: contact?.trim() || null,
            user_agent: req.headers["user-agent"] || null,
        };
        let saved = false;
        let emailed = false;
        for (const [channel, deliver] of [["database", saveFeedback], ["email", sendFeedbackEmail]]) {
            try {
                const accepted = await deliver(record);
                if (channel === "database") saved = accepted === true;
                else emailed = accepted === true;
            } catch (error) {
                // Keep submitted messages/contact information and provider details
                // out of public errors and logs.
                logger.error(`[feedback] ${channel} failed`, error?.code || error?.name || "Error");
            }
        }
        if (!saved && !emailed) {
            return res.status(503).json({
                error: "We couldn't save or send your feedback. Please keep your message and try again later.",
            });
        }
        // A failed secondary channel must not encourage duplicate submissions
        // when the other channel already accepted the feedback.
        return res.json({ success: true });
    };
}
