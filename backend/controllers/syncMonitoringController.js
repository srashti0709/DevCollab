
import prisma from "../config/prisma.js";

export const fetchWorkspaceSyncMonitoring = async (req, res) => {
    try {
        const { workspaceId } = req.params;

        if (
            typeof workspaceId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspaceId)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid workspace ID is required.",
            });
        }

        const connections = await prisma.workspaceRepository.findMany({
            where: { workspaceId },
            select: {
                repository: {
                    select: {
                        id: true,
                        name: true,
                        fullName: true,
                        lastSyncedAt: true,
                        installationId: true,
                    },
                },
            },
        });

        const repositories = connections.map(
            ({ repository }) => ({
                id: repository.id,
                name: repository.name,
                fullName: repository.fullName,
                lastSyncedAt: repository.lastSyncedAt,
            })
        );

        const installationIds = [
            ...new Set(
                connections.map(
                    ({ repository }) => repository.installationId
                )
            ),
        ];

        const deliveries = installationIds.length
            ? await prisma.webhookDelivery.findMany({
                where: {
                    installationId: {
                        in: installationIds,
                    },
                },
                select: {
                    githubDeliveryId: true,
                    eventType: true,
                    status: true,
                    receivedAt: true,
                    processedAt: true,
                },
                orderBy: {
                    receivedAt: "desc",
                },
                take: 20,
            })
            : [];

        const deliverySummary = {
            total: deliveries.length,
            received: deliveries.filter(
                (delivery) => delivery.status === "RECEIVED"
            ).length,
            processed: deliveries.filter(
                (delivery) => delivery.status === "PROCESSED"
            ).length,
            failed: deliveries.filter(
                (delivery) => delivery.status === "FAILED"
            ).length,
        };

        return res.status(200).json({
            success: true,
            monitoring: {
                repositories,
                webhookDeliveries: {
                    scope: "installation",
                    summary: deliverySummary,
                    recent: deliveries,
                },
            },
        });
    } catch (error) {
        console.error(
            "Fetching workspace sync monitoring failed:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to fetch workspace sync monitoring.",
        });
    }
};
