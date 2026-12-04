import express from "express";
import verifyWebhookSignature from "../middleware/webhookSignatureMiddleware.js";
import { parseGitHubWebhookEvent } from "../utils/githubWebhook.js";
import {
    recordGitHubWebhookDelivery,
    updateGitHubWebhookDeliveryStatus,
} from "../utils/githubWebhookDelivery.js";
import githubWebhookQueue from "../queues/githubWebhookQueue.js";

const router = express.Router();

router.post(
    "/github",
    express.raw({ type: "application/json" }),
    verifyWebhookSignature,
    async (req, res) => {
        try {
            const event = parseGitHubWebhookEvent(
                req.headers,
                req.body
            );

            if (!event.supported) {
                return res.status(202).json({
                    success: true,
                    message: "Unsupported GitHub event acknowledged.",
                    eventType: event.eventType,
                });
            }

            const result = await recordGitHubWebhookDelivery({
                deliveryId: event.deliveryId,
                eventType: event.eventType,
                payload: event.payload,
            });

            if (result.duplicate) {
                return res.status(202).json({
                    success: true,
                    message: "Duplicate webhook delivery ignored.",
                    duplicate: true,
                });
            }

            try {
                await githubWebhookQueue.add("process-webhook", {
                    eventType: event.eventType,
                    deliveryId: event.deliveryId,
                    payload: event.payload,
                    installationId: result.delivery?.installationId ?? null,
                });
            } catch (queueError) {
                try {
                    await updateGitHubWebhookDeliveryStatus({
                        deliveryId: event.deliveryId,
                        status: "FAILED",
                    });
                } catch (statusError) {
                    console.error(
                        "Unable to update failed webhook delivery:",
                        statusError.message
                    );
                }

                throw queueError;
            }

            return res.status(202).json({
                success: true,
                message: "Webhook delivery queued successfully.",
                duplicate: false,
            });
        } catch (error) {
            if (
                error.message.startsWith("Invalid GitHub") ||
                error.message.startsWith("Invalid webhook") ||
                error.message.startsWith("Webhook payload")
            ) {
                return res.status(400).json({
                    success: false,
                    message: error.message,
                });
            }

            console.error(
                "GitHub webhook processing failed:",
                error.message
            );

            return res.status(500).json({
                success: false,
                message: "Unable to process GitHub webhook.",
            });
        }
    }
);

export default router;