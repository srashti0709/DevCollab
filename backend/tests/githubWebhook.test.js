import { describe, it, expect } from "vitest";
import { parseGitHubWebhookEvent } from "../utils/githubWebhook.js";
import crypto from "node:crypto";

const deliveryId = crypto.randomUUID();

const createHeaders = (eventType = "issues", id = deliveryId) => ({
    "x-github-event": eventType,
    "x-github-delivery": id,
});

const createBody = (
    payload = {
        action: "opened",
        installation: {
            id: 123456,
        },
        repository: {
            id: 987654,
        },
        issue: {
            id: 111222,
            number: 1,
            title: "Example issue",
        },
    }
) => Buffer.from(JSON.stringify(payload));

describe("GitHub Webhook Event Parser", () => {
    it("should parse a supported issues event", () => {
        const result = parseGitHubWebhookEvent(
            createHeaders(),
            createBody()
        );

        expect(result.eventType).toBe("issues");
        expect(result.deliveryId).toBe(deliveryId);
        expect(result.action).toBe("opened");
        expect(result.supported).toBe(true);
    });

    it("should identify an unsupported event", () => {
        const result = parseGitHubWebhookEvent(
            createHeaders("push"),
            createBody()
        );

        expect(result.supported).toBe(false);
    });

    it("should reject a missing event type", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders(""),
                createBody()
            )
        ).toThrow("Invalid GitHub event type.");
    });

    it("should reject an invalid delivery ID", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issues", "invalid-id"),
                createBody()
            )
        ).toThrow("Invalid GitHub delivery ID.");
    });

    it("should reject a non-Buffer body", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders(),
                '{"action":"opened"}'
            )
        ).toThrow("Invalid webhook request body.");
    });

    it("should reject invalid JSON", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders(),
                Buffer.from("{invalid}")
            )
        ).toThrow("Invalid webhook JSON payload.");
    });

    it("should reject a JSON array payload", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders(),
                Buffer.from("[]")
            )
        ).toThrow("Webhook payload must be a JSON object.");
    });
    it("should reject an issues event without an installation", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issues"),
                createBody({
                    repository: { id: 987654 },
                    issue: {
                        id: 111222,
                        number: 1,
                        title: "Example issue",
                    },
                })
            )
        ).toThrow("Invalid GitHub installation payload.");
    });

    it("should reject an issues event with an invalid repository ID", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issues"),
                createBody({
                    installation: { id: 123456 },
                    repository: { id: "invalid" },
                    issue: {
                        id: 111222,
                        number: 1,
                        title: "Example issue",
                    },
                })
            )
        ).toThrow("Invalid GitHub repository payload.");
    });

    it("should reject an issues event with an invalid issue object", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issues"),
                createBody({
                    installation: { id: 123456 },
                    repository: { id: 987654 },
                    issue: { id: 111222 },
                })
            )
        ).toThrow("Invalid GitHub issue payload.");
    });

    it("should reject an installation event with an invalid installation ID", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("installation"),
                createBody({
                    installation: { id: "invalid" },
                })
            )
        ).toThrow("Invalid GitHub installation ID.");
    });
    it("should parse a supported issue_comment event", () => {
        const result = parseGitHubWebhookEvent(
            createHeaders("issue_comment"),
            createBody({
                action: "created",
                installation: { id: 123456 },
                repository: { id: 987654 },
                issue: {
                    id: 111222,
                    number: 1,
                    title: "Example issue",
                },
                comment: {
                    id: 333444,
                },
            })
        );

        expect(result.eventType).toBe("issue_comment");
        expect(result.action).toBe("created");
        expect(result.supported).toBe(true);
    });

    it("should reject an issue_comment event without an issue", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issue_comment"),
                createBody({
                    action: "created",
                    installation: { id: 123456 },
                    repository: { id: 987654 },
                    comment: { id: 333444 },
                })
            )
        ).toThrow("Invalid GitHub issue comment payload.");
    });

    it("should reject an issue_comment event with an invalid comment ID", () => {
        expect(() =>
            parseGitHubWebhookEvent(
                createHeaders("issue_comment"),
                createBody({
                    action: "created",
                    installation: { id: 123456 },
                    repository: { id: 987654 },
                    issue: {
                        id: 111222,
                        number: 1,
                    },
                    comment: { id: "invalid" },
                })
            )
        ).toThrow("Invalid GitHub issue comment payload.");
    });
});