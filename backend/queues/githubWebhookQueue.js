import { Queue } from "bullmq";
import queueRedis from "../config/queueRedis.js";

const githubWebhookQueue = new Queue("github-webhooks", {
    connection: queueRedis,

    defaultJobOptions: {
        attempts: 5,

        backoff: {
            type: "exponential",
            delay: 2000,
        },

        removeOnComplete: {
            age: 24 * 60 * 60,
            count: 1000,
        },

        removeOnFail: {
            age: 7 * 24 * 60 * 60,
        },
    },
});

export default githubWebhookQueue;