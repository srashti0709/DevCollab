
import express from "express";
import verifyWebhookSignature from "../middleware/webhookSignatureMiddleware.js";

const router = express.Router();

router.post(
    "/github",
    express.raw({ type: "application/json" }),
    verifyWebhookSignature,
    (req, res) => {
        return res.status(202).json({
            success: true,
            message: "Webhook signature verified successfully.",
        });
    }
);

export default router;
