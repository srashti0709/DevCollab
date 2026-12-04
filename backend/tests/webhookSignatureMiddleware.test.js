
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import crypto from "node:crypto";
import verifyWebhookSignature from "../middleware/webhookSignatureMiddleware.js";

const originalSecret = process.env.GITHUB_WEBHOOK_SECRET;
const testSecret = "devcollab-webhook-test-secret";

const createResponse = () => {
    const res = {
        status: vi.fn(),
        json: vi.fn(),
    };

    res.status.mockReturnValue(res);

    return res;
};

const createSignature = (body) => {
    return `sha256=${crypto
        .createHmac("sha256", testSecret)
        .update(body)
        .digest("hex")}`;
};

describe("Webhook Signature Middleware", () => {
    beforeEach(() => {
        process.env.GITHUB_WEBHOOK_SECRET = testSecret;
    });

    afterEach(() => {
        if (originalSecret === undefined) {
            delete process.env.GITHUB_WEBHOOK_SECRET;
        } else {
            process.env.GITHUB_WEBHOOK_SECRET = originalSecret;
        }
    });

    it("should reject requests when the webhook secret is missing", () => {
        delete process.env.GITHUB_WEBHOOK_SECRET;

        const req = {
            body: Buffer.from('{"action":"opened"}'),
            get: vi.fn(),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(res.status).toHaveBeenCalledWith(503);
        expect(next).not.toHaveBeenCalled();
    });

    it("should reject requests with a non-Buffer body", () => {
        const req = {
            body: '{"action":"opened"}',
            get: vi.fn(),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(next).not.toHaveBeenCalled();
    });

    it("should reject requests without a signature header", () => {
        const req = {
            body: Buffer.from('{"action":"opened"}'),
            get: vi.fn().mockReturnValue(undefined),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("should reject malformed signatures", () => {
        const req = {
            body: Buffer.from('{"action":"opened"}'),
            get: vi.fn().mockReturnValue("invalid-signature"),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("should reject signatures that do not match the request body", () => {
        const body = Buffer.from('{"action":"opened"}');

        const req = {
            body,
            get: vi.fn().mockReturnValue(
                `sha256=${"a".repeat(64)}`
            ),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it("should allow requests with a valid signature", () => {
        const body = Buffer.from('{"action":"opened"}');

        const req = {
            body,
            get: vi.fn().mockReturnValue(createSignature(body)),
        };
        const res = createResponse();
        const next = vi.fn();

        verifyWebhookSignature(req, res, next);

        expect(next).toHaveBeenCalledOnce();
        expect(res.status).not.toHaveBeenCalled();
    });
});
