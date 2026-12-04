import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import crypto from "node:crypto";

const {
    recordDelivery,
    updateDeliveryStatus,
    addJob,
} = vi.hoisted(() => ({
    recordDelivery: vi.fn(),
    updateDeliveryStatus: vi.fn(),
    addJob: vi.fn(),
}));

vi.mock("../utils/githubWebhookDelivery.js", () => ({
    recordGitHubWebhookDelivery: recordDelivery,
    updateGitHubWebhookDeliveryStatus: updateDeliveryStatus,
}));

vi.mock("../queues/githubWebhookQueue.js", () => ({
    default: {
        add: addJob,
    },
}));

import app from "../app.js";

const deliveryId = crypto.randomUUID();

const createSignature = (body) => {
    return `sha256=${crypto
        .createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET)
        .update(body)
        .digest("hex")}`;
};

const createIssueBody = () => JSON.stringify({
    action: "opened",
    installation: { id: 12345 },
    repository: { id: 98765 },
    issue: {
        id: 111222,
        number: 1,
        title: "Example issue",
    },
});

const sendWebhook = (body, event = "issues") => {
    return request(app)
        .post("/api/v1/webhooks/github")
        .set("Content-Type", "application/json")
        .set("X-GitHub-Event", event)
        .set("X-GitHub-Delivery", deliveryId)
        .set("X-Hub-Signature-256", createSignature(body))
        .send(body);
};

describe("GitHub Webhook Route", () => {
    beforeEach(() => {
        vi.clearAllMocks();

        recordDelivery.mockResolvedValue({
            duplicate: false,
            delivery: {
                id: "delivery-uuid",
                installationId: "installation-uuid",
            },
        });

        addJob.mockResolvedValue({ id: deliveryId });
        updateDeliveryStatus.mockResolvedValue({});
    });

    it("should enqueue a valid supported webhook", async () => {
        const body = createIssueBody();

        const response = await sendWebhook(body);

        expect(response.status).toBe(202);
        expect(response.body).toEqual({
            success: true,
            message: "Webhook delivery queued successfully.",
            duplicate: false,
        });

        expect(recordDelivery).toHaveBeenCalledOnce();
        expect(addJob).toHaveBeenCalledWith(
            "process-webhook",
            {
                eventType: "issues",
                deliveryId,
                payload: JSON.parse(body),
                installationId: "installation-uuid",
            }
        );
        expect(updateDeliveryStatus).not.toHaveBeenCalled();
    });

    it("should mark a delivery as failed when queue submission fails", async () => {
        addJob.mockRejectedValue(new Error("Queue unavailable"));

        const response = await sendWebhook(createIssueBody());

        expect(response.status).toBe(500);
        expect(response.body.success).toBe(false);

        expect(updateDeliveryStatus).toHaveBeenCalledWith({
            deliveryId,
            status: "FAILED",
        });
    });

    it("should acknowledge unsupported events", async () => {
        const body = JSON.stringify({});

        const response = await sendWebhook(body, "push");

        expect(response.status).toBe(202);
        expect(response.body.success).toBe(true);
        expect(recordDelivery).not.toHaveBeenCalled();
        expect(addJob).not.toHaveBeenCalled();
    });

    it("should ignore duplicate deliveries", async () => {
        recordDelivery.mockResolvedValue({
            duplicate: true,
            delivery: null,
        });

        const response = await sendWebhook(createIssueBody());

        expect(response.status).toBe(202);
        expect(response.body.duplicate).toBe(true);
        expect(addJob).not.toHaveBeenCalled();
        expect(updateDeliveryStatus).not.toHaveBeenCalled();
    });

    it("should reject a webhook with an invalid signature", async () => {
        const body = '{"action":"opened"}';

        const response = await request(app)
            .post("/api/v1/webhooks/github")
            .set("Content-Type", "application/json")
            .set("X-GitHub-Event", "issues")
            .set("X-GitHub-Delivery", deliveryId)
            .set("X-Hub-Signature-256", `sha256=${"a".repeat(64)}`)
            .send(body);

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
        expect(recordDelivery).not.toHaveBeenCalled();
        expect(addJob).not.toHaveBeenCalled();
    });

    it("should reject a webhook without a signature", async () => {
        const response = await request(app)
            .post("/api/v1/webhooks/github")
            .set("Content-Type", "application/json")
            .set("X-GitHub-Event", "issues")
            .set("X-GitHub-Delivery", deliveryId)
            .send('{"action":"opened"}');

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
        expect(recordDelivery).not.toHaveBeenCalled();
        expect(addJob).not.toHaveBeenCalled();
    });
});