import { Worker } from "bullmq";
import queueRedis from "../config/queueRedis.js";
import { processGitHubWebhookEvent } from "../utils/githubWebhookProcessor.js";
import { updateGitHubWebhookDeliveryStatus } from "../utils/githubWebhookDelivery.js";

const githubWebhookWorker = new Worker(
    "github-webhooks",
    async (job) => {
        try {
            const result = await processGitHubWebhookEvent(job.data);

            await updateGitHubWebhookDeliveryStatus({
                deliveryId: job.data.deliveryId,
                status: "PROCESSED",
            });

            if (result.processed === false) {
                console.warn(
                    `GitHub webhook job ${job.id} was skipped:`,
                    result.reason
                );
            }

            return result;
        } catch (error) {
            const maxAttempts = job.opts.attempts || 1;
            const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;

            if (isFinalAttempt) {
                await updateGitHubWebhookDeliveryStatus({
                    deliveryId: job.data.deliveryId,
                    status: "FAILED",
                });
            }

            throw error;
        }
    },
    {
        connection: queueRedis,
        concurrency: 5,
    }
);

githubWebhookWorker.on("completed", (job) => {
    console.log(`GitHub webhook job ${job.id} completed.`);
});

githubWebhookWorker.on("failed", (job, error) => {
    console.error(
        `GitHub webhook job ${job?.id} failed:`,
        error.message
    );
});

export default githubWebhookWorker;