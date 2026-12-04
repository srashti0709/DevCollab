
import prisma from "../config/prisma.js";

export const recordGitHubWebhookDelivery = async ({
    deliveryId,
    eventType,
    payload,
}) => {
    let installationId = null;

    const githubInstallationId = payload.installation?.id;

    if (
        githubInstallationId !== undefined &&
        githubInstallationId !== null
    ) {
        const installationIdString = String(githubInstallationId);

        if (!/^\d+$/.test(installationIdString) || BigInt(installationIdString) <= 0n) {
            throw new Error("Invalid GitHub installation ID.");
        }

        const installation = await prisma.gitHubAppInstallation.findUnique({
            where: {
                githubInstallationId: BigInt(installationIdString),
            },
            select: {
                id: true,
            },
        });

        installationId = installation?.id ?? null;
    }

    if (installationId && payload.repository?.id !== undefined) {
        const githubRepoIdString = String(payload.repository.id);

        if (!/^\d+$/.test(githubRepoIdString) || BigInt(githubRepoIdString) <= 0n) {
            throw new Error("Invalid GitHub repository ID.");
        }

        const repository = await prisma.repository.findUnique({
            where: {
                githubRepoId: BigInt(githubRepoIdString),
            },
            select: {
                installationId: true,
            },
        });

        if (
            repository &&
            repository.installationId !== installationId
        ) {
            throw new Error(
                "Invalid GitHub repository installation association."
            );
        }
    }

    try {
        const delivery = await prisma.webhookDelivery.create({
            data: {
                githubDeliveryId: deliveryId,
                eventType,
                installationId,
            },
        });

        return {
            duplicate: false,
            delivery,
        };
    } catch (error) {
        if (error.code !== "P2002") {
            throw error;
        }

        const existingDelivery = await prisma.webhookDelivery.findUnique({
            where: {
                githubDeliveryId: deliveryId,
            },
            select: {
                id: true,
                status: true,
                installationId: true,
            },
        });

        if (!existingDelivery || existingDelivery.status !== "FAILED") {
            return {
                duplicate: true,
                delivery: null,
            };
        }

        const retry = await prisma.webhookDelivery.updateMany({
            where: {
                githubDeliveryId: deliveryId,
                status: "FAILED",
            },
            data: {
                status: "RECEIVED",
                processedAt: null,
            },
        });

        if (retry.count === 0) {
            return {
                duplicate: true,
                delivery: null,
            };
        }

        return {
            duplicate: false,
            delivery: {
                ...existingDelivery,
                status: "RECEIVED",
            },
        };
    }
};
export const updateGitHubWebhookDeliveryStatus = async ({
    deliveryId,
    status,
}) => {
    const data = {
        status,
    };

    if (status === "PROCESSED") {
        data.processedAt = new Date();
    }

    return prisma.webhookDelivery.update({
        where: {
            githubDeliveryId: deliveryId,
        },
        data,
    });
};