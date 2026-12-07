
import { describe, it, expect, vi, beforeEach } from "vitest";

const { findManyRepositories, findManyDeliveries } = vi.hoisted(() => ({
    findManyRepositories: vi.fn(),
    findManyDeliveries: vi.fn(),
}));

vi.mock("../config/prisma.js", () => ({
    default: {
        workspaceRepository: {
            findMany: findManyRepositories,
        },
        webhookDelivery: {
            findMany: findManyDeliveries,
        },
    },
}));

import {
    fetchWorkspaceSyncMonitoring,
} from "../controllers/syncMonitoringController.js";

const createResponse = () => {
    const res = {
        status: vi.fn(),
        json: vi.fn(),
    };

    res.status.mockReturnValue(res);
    res.json.mockReturnValue(res);

    return res;
};

describe("Workspace Sync Monitoring", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should reject an invalid workspace ID", async () => {
        const req = {
            params: { workspaceId: "invalid-id" },
        };
        const res = createResponse();

        await fetchWorkspaceSyncMonitoring(req, res);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(findManyRepositories).not.toHaveBeenCalled();
    });

    it("should return repository sync data and webhook delivery summary", async () => {
        const req = {
            params: {
                workspaceId: "11111111-1111-4111-8111-111111111111",
            },
        };
        const res = createResponse();

        const lastSyncedAt = new Date("2026-12-04T08:00:00Z");

        findManyRepositories.mockResolvedValue([
            {
                repository: {
                    id: "repo-1",
                    name: "DevCollab",
                    fullName: "user/DevCollab",
                    lastSyncedAt,
                    installationId: "installation-1",
                },
            },
        ]);

        findManyDeliveries.mockResolvedValue([
            {
                githubDeliveryId: "delivery-1",
                eventType: "issues",
                status: "PROCESSED",
                receivedAt: new Date(),
                processedAt: new Date(),
            },
            {
                githubDeliveryId: "delivery-2",
                eventType: "pull_request",
                status: "FAILED",
                receivedAt: new Date(),
                processedAt: null,
            },
            {
                githubDeliveryId: "delivery-3",
                eventType: "push",
                status: "RECEIVED",
                receivedAt: new Date(),
                processedAt: null,
            },
        ]);

        await fetchWorkspaceSyncMonitoring(req, res);

        expect(res.status).toHaveBeenCalledWith(200);

        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({
                success: true,
                monitoring: expect.objectContaining({
                    repositories: [
                        {
                            id: "repo-1",
                            name: "DevCollab",
                            fullName: "user/DevCollab",
                            lastSyncedAt,
                        },
                    ],
                    webhookDeliveries: expect.objectContaining({
                        scope: "installation",
                        summary: {
                            total: 3,
                            received: 1,
                            processed: 1,
                            failed: 1,
                        },
                    }),
                }),
            })
        );

        expect(findManyDeliveries).toHaveBeenCalledWith(
            expect.objectContaining({
                where: {
                    installationId: {
                        in: ["installation-1"],
                    },
                },
                take: 20,
            })
        );
    });

    it("should return empty monitoring data when no repositories are connected", async () => {
        const req = {
            params: {
                workspaceId: "11111111-1111-4111-8111-111111111111",
            },
        };
        const res = createResponse();

        findManyRepositories.mockResolvedValue([]);

        await fetchWorkspaceSyncMonitoring(req, res);

        expect(res.status).toHaveBeenCalledWith(200);
        expect(findManyDeliveries).not.toHaveBeenCalled();

        expect(res.json).toHaveBeenCalledWith({
            success: true,
            monitoring: {
                repositories: [],
                webhookDeliveries: {
                    scope: "installation",
                    summary: {
                        total: 0,
                        received: 0,
                        processed: 0,
                        failed: 0,
                    },
                    recent: [],
                },
            },
        });
    });

    it("should return 500 when database access fails", async () => {
        const req = {
            params: {
                workspaceId: "11111111-1111-4111-8111-111111111111",
            },
        };
        const res = createResponse();

        findManyRepositories.mockRejectedValue(
            new Error("Database unavailable")
        );

        await fetchWorkspaceSyncMonitoring(req, res);

        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Unable to fetch workspace sync monitoring.",
        });
    });
});
