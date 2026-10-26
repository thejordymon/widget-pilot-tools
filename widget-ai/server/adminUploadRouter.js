import express from "express";
import rateLimit from "express-rate-limit";

// Authentication must run before the large-body parser. Keep the parser scoped
// to this router so ordinary API requests retain their smaller body limit.
export function createAdminUploadRouter({
    authenticate,
    maxRequests = 20,
    windowMs = 15 * 60 * 1000,
    bodyLimit = "20mb",
}) {
    const router = express.Router();
    const limiter = rateLimit({
        windowMs,
        max: maxRequests,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            error: "Too many upload attempts. Please wait a few minutes and try again.",
        },
    });

    router.use(limiter, authenticate, express.json({ limit: bodyLimit }));
    router.use((req, res, next) => {
        if (typeof req.body?.csvText !== "string" || !req.body.csvText.trim()) {
            return res.status(400).json({ error: "A non-empty csvText string is required." });
        }
        next();
    });
    router.use((error, _req, res, next) => {
        if (error.type === "entity.too.large") {
            return res.status(413).json({ error: "Upload exceeds the allowed file size." });
        }
        if (error.type === "entity.parse.failed") {
            return res.status(400).json({ error: "Upload body must be valid JSON." });
        }
        next(error);
    });

    return router;
}
