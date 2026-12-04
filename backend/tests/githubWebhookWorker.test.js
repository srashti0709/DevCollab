
import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    workerProcessor,
    processGitHubWebhookEvent,
    updateGitHubWebhookDeliveryStatus,
} = vi.hoisted(() => ({
    workerProcessor: vi.fn(),
    processGitHubWebhookEvent: vi.fn(),
    updateGitHubWebhookDeliveryStatus: vi.fn(),
}));

vi.mock("bullmq", () => ({
    Worker: class {
        constructor(name, processor) {
            workerProcessor.mockImplementation(processor);
            this.on = vi.fn();
        }
    },
}));

vi.mock("../config/queueRedis.js", () => ({
    default: {},
}));

vi.mock("../utils/githubWebhookProcessor.js", () => ({
    processGitHubWebhookEvent,
}));

vi.mock("../utils/githubWebhookDelivery.js", () => ({
    updateGitHubWebhookDeliveryStatus,
}));

import "../queues/githubWebhookWorker.js";

describe("GitHub Webhook Worker", () => {
    beforeEach(() => {
        vi.clearAllMocks();

        processGitHubWebhookEvent.mockResolvedValue({
            processed: true,
        });

        updateGitHubWebhookDeliveryStatus.mockResolvedValue({});
    });

    it("should mark a successfully processed delivery as PROCESSED", async () => {
        const job = {
            id: "job-1",
            data: { deliveryId: "delivery-1" },
            opts: { attempts: 5 },
            attemptsMade: 0,
        };

        const result = await workerProcessor(job);

        expect(processGitHubWebhookEvent).toHaveBeenCalledWith(job.data);

        expect(updateGitHubWebhookDeliveryStatus).toHaveBeenCalledWith({
            deliveryId: "delivery-1",
            status: "PROCESSED",
        });

        expect(result).toEqual({ processed: true });
    });

    it("should not mark a delivery as FAILED before the final attempt", async () => {
        processGitHubWebhookEvent.mockRejectedValue(
            new Error("Temporary processing failure")
        );

        const job = {
            id: "job-2",
            data: { deliveryId: "delivery-2" },
            opts: { attempts: 5 },
            attemptsMade: 0,
        };

        await expect(workerProcessor(job)).rejects.toThrow(
            "Temporary processing failure"
        );

        expect(updateGitHubWebhookDeliveryStatus).not.toHaveBeenCalled();
    });

    it("should mark a delivery as FAILED after the final attempt", async () => {
        processGitHubWebhookEvent.mockRejectedValue(
            new Error("Processing failed")
        );

        const job = {
            id: "job-3",
            data: { deliveryId: "delivery-3" },
            opts: { attempts: 5 },
            attemptsMade: 4,
        };

        await expect(workerProcessor(job)).rejects.toThrow(
            "Processing failed"
        );

        expect(updateGitHubWebhookDeliveryStatus).toHaveBeenCalledWith({
            deliveryId: "delivery-3",
            status: "FAILED",
        });
    });
});
