import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    findInstallation,
    findRepository,
    createDelivery,
    findExistingDelivery,
    updateFailedDelivery,
    updateDelivery,
} = vi.hoisted(() => ({
    findInstallation: vi.fn(),
    findRepository: vi.fn(),
    createDelivery: vi.fn(),
    findExistingDelivery: vi.fn(),
    updateFailedDelivery: vi.fn(),
    updateDelivery: vi.fn(),
}));

vi.mock("../config/prisma.js", () => ({
    default: {
        gitHubAppInstallation: {
            findUnique: findInstallation,
        },
        repository: {
            findUnique: findRepository,
        },
        webhookDelivery: {
            create: createDelivery,
            findUnique: findExistingDelivery,
            updateMany: updateFailedDelivery,
            update: updateDelivery,
        },
    },
}));

import {
    recordGitHubWebhookDelivery,
    updateGitHubWebhookDeliveryStatus,
} from "../utils/githubWebhookDelivery.js";

describe("GitHub Webhook Delivery", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should record a delivery linked to an existing installation", async () => {
        findInstallation.mockResolvedValue({ id: "installation-uuid" });
        findRepository.mockResolvedValue({
            installationId: "installation-uuid",
        });

        const delivery = { id: "delivery-uuid" };
        createDelivery.mockResolvedValue(delivery);

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "delivery-123",
            eventType: "issues",
            payload: {
                installation: { id: 12345 },
                repository: { id: 98765 },
            },
        });

        expect(findInstallation).toHaveBeenCalledWith({
            where: { githubInstallationId: 12345n },
            select: { id: true },
        });

        expect(findRepository).toHaveBeenCalledWith({
            where: { githubRepoId: 98765n },
            select: { installationId: true },
        });

        expect(createDelivery).toHaveBeenCalledWith({
            data: {
                githubDeliveryId: "delivery-123",
                eventType: "issues",
                installationId: "installation-uuid",
            },
        });

        expect(result).toEqual({
            duplicate: false,
            delivery,
        });
    });

    it("should record a delivery without an installation", async () => {
        createDelivery.mockResolvedValue({ id: "delivery-uuid" });

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "delivery-456",
            eventType: "ping",
            payload: {},
        });

        expect(findInstallation).not.toHaveBeenCalled();
        expect(result.duplicate).toBe(false);
    });

    it("should reject an invalid installation ID", async () => {
        await expect(
            recordGitHubWebhookDelivery({
                deliveryId: "delivery-789",
                eventType: "issues",
                payload: {
                    installation: { id: "invalid" },
                },
            })
        ).rejects.toThrow("Invalid GitHub installation ID.");

        expect(createDelivery).not.toHaveBeenCalled();
    });

    it("should identify an already recorded delivery", async () => {
        createDelivery.mockRejectedValue({ code: "P2002" });
        findExistingDelivery.mockResolvedValue({
            id: "existing-uuid",
            status: "PROCESSED",
        });

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "duplicate-delivery",
            eventType: "issues",
            payload: {},
        });

        expect(result).toEqual({
            duplicate: true,
            delivery: null,
        });

        expect(updateFailedDelivery).not.toHaveBeenCalled();
    });

    it("should retry a previously failed delivery", async () => {
        createDelivery.mockRejectedValue({ code: "P2002" });

        findExistingDelivery.mockResolvedValue({
            id: "existing-uuid",
            status: "FAILED",
            installationId: "installation-uuid",
        });

        updateFailedDelivery.mockResolvedValue({ count: 1 });

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "failed-delivery",
            eventType: "issues",
            payload: {},
        });

        expect(updateFailedDelivery).toHaveBeenCalledWith({
            where: {
                githubDeliveryId: "failed-delivery",
                status: "FAILED",
            },
            data: {
                status: "RECEIVED",
                processedAt: null,
            },
        });

        expect(result).toEqual({
            duplicate: false,
            delivery: {
                id: "existing-uuid",
                status: "RECEIVED",
                installationId: "installation-uuid",
            },
        });
    });

    it("should ignore a failed delivery already claimed by another retry", async () => {
        createDelivery.mockRejectedValue({ code: "P2002" });

        findExistingDelivery.mockResolvedValue({
            id: "existing-uuid",
            status: "FAILED",
        });

        updateFailedDelivery.mockResolvedValue({ count: 0 });

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "failed-delivery",
            eventType: "issues",
            payload: {},
        });

        expect(result).toEqual({
            duplicate: true,
            delivery: null,
        });
    });

    it("should propagate unexpected database errors", async () => {
        createDelivery.mockRejectedValue(
            new Error("Database unavailable")
        );

        await expect(
            recordGitHubWebhookDelivery({
                deliveryId: "delivery-error",
                eventType: "issues",
                payload: {},
            })
        ).rejects.toThrow("Database unavailable");
    });

    it("should reject a repository linked to a different installation", async () => {
        findInstallation.mockResolvedValue({
            id: "installation-uuid",
        });

        findRepository.mockResolvedValue({
            installationId: "another-installation-uuid",
        });

        await expect(
            recordGitHubWebhookDelivery({
                deliveryId: "delivery-mismatch",
                eventType: "issues",
                payload: {
                    installation: { id: 12345 },
                    repository: { id: 98765 },
                },
            })
        ).rejects.toThrow(
            "Invalid GitHub repository installation association."
        );

        expect(createDelivery).not.toHaveBeenCalled();
    });

    it("should allow a repository that is not yet stored", async () => {
        findInstallation.mockResolvedValue({
            id: "installation-uuid",
        });

        findRepository.mockResolvedValue(null);
        createDelivery.mockResolvedValue({ id: "delivery-uuid" });

        const result = await recordGitHubWebhookDelivery({
            deliveryId: "delivery-new-repository",
            eventType: "repository",
            payload: {
                installation: { id: 12345 },
                repository: { id: 98765 },
            },
        });

        expect(result.duplicate).toBe(false);
    });

    it("should update delivery status and processed timestamp", async () => {
        updateDelivery.mockResolvedValue({ id: "delivery-uuid" });

        await updateGitHubWebhookDeliveryStatus({
            deliveryId: "delivery-123",
            status: "PROCESSED",
        });

        expect(updateDelivery).toHaveBeenCalledWith({
            where: {
                githubDeliveryId: "delivery-123",
            },
            data: {
                status: "PROCESSED",
                processedAt: expect.any(Date),
            },
        });
    });
});