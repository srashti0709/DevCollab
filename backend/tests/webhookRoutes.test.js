
import { describe, it, expect } from "vitest";
import request from "supertest";
import crypto from "node:crypto";
import app from "../app.js";

const createSignature = (body) => {
    return `sha256=${crypto
        .createHmac("sha256", process.env.GITHUB_WEBHOOK_SECRET)
        .update(body)
        .digest("hex")}`;
};

describe("GitHub Webhook Route", () => {
    it("should accept a webhook with a valid signature", async () => {
        const body = JSON.stringify({
            action: "opened",
        });

        const response = await request(app)
            .post("/api/v1/webhooks/github")
            .set("Content-Type", "application/json")
            .set("X-Hub-Signature-256", createSignature(body))
            .send(body);

        expect(response.status).toBe(202);
        expect(response.body).toEqual({
            success: true,
            message: "Webhook signature verified successfully.",
        });
    });

    it("should reject a webhook with an invalid signature", async () => {
        const response = await request(app)
            .post("/api/v1/webhooks/github")
            .set("Content-Type", "application/json")
            .set("X-Hub-Signature-256", `sha256=${"a".repeat(64)}`)
            .send('{"action":"opened"}');

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
    });

    it("should reject a webhook without a signature", async () => {
        const response = await request(app)
            .post("/api/v1/webhooks/github")
            .set("Content-Type", "application/json")
            .send('{"action":"opened"}');

        expect(response.status).toBe(401);
        expect(response.body.success).toBe(false);
    });
});
