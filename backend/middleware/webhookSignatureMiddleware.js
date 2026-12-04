
import crypto from "node:crypto";

const verifyWebhookSignature = (req, res, next) => {
    const secret = process.env.GITHUB_WEBHOOK_SECRET;

    if (!secret) {
        return res.status(503).json({
            success: false,
            message: "Webhook signature verification is not configured.",
        });
    }

    if (!Buffer.isBuffer(req.body)) {
        return res.status(400).json({
            success: false,
            message: "Invalid webhook request body.",
        });
    }

    const signature = req.get("X-Hub-Signature-256");

    if (
        !signature ||
        !/^sha256=[a-f0-9]{64}$/i.test(signature)
    ) {
        return res.status(401).json({
            success: false,
            message: "Invalid webhook signature.",
        });
    }

    const expectedSignature = crypto
        .createHmac("sha256", secret)
        .update(req.body)
        .digest();

    const receivedSignature = Buffer.from(
        signature.slice("sha256=".length),
        "hex"
    );

    if (!crypto.timingSafeEqual(expectedSignature, receivedSignature)) {
        return res.status(401).json({
            success: false,
            message: "Invalid webhook signature.",
        });
    }

    next();
};

export default verifyWebhookSignature;
