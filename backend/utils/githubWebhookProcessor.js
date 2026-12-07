import prisma from "../config/prisma.js";
import { deleteCachedValue } from "./redisCache.js";
const invalidateRepositoryDashboardCache = async (repositoryId) => {
    const workspaceConnections = await prisma.workspaceRepository.findMany({
        where: { repositoryId },
        select: { workspaceId: true },
    });

    await Promise.all(
        workspaceConnections.map(({ workspaceId }) =>
            deleteCachedValue(`dashboard:overview:${workspaceId}`)
        )
    );
};
const toBigInt = (value) => {
    if (
        (typeof value !== "string" && typeof value !== "number") ||
        !/^\d+$/.test(String(value)) ||
        BigInt(value) <= 0n
    ) {
        return null;
    }

    return BigInt(value);
};

const getContributorId = async (sender) => {
    const githubUserId = toBigInt(sender?.id);
    const githubUsername = sender?.login;

    if (!githubUserId || !githubUsername) {
        return null;
    }

    const contributor = await prisma.contributor.upsert({
        where: { githubUserId },
        create: {
            githubUserId,
            githubUsername,
            avatarUrl: sender.avatar_url ?? null,
        },
        update: {
            githubUsername,
            avatarUrl: sender.avatar_url ?? null,
        },
        select: { id: true },
    });

    return contributor.id;
};
const processRepositoryEvent = async (repository, payload) => {
    const data = payload.repository;

    if (payload.action === "deleted") {
        return;
    }

    const visibility = ["public", "private", "internal"].includes(
        data.visibility
    )
        ? data.visibility.toUpperCase()
        : data.private
            ? "PRIVATE"
            : "PUBLIC";

    await prisma.repository.update({
        where: { id: repository.id },
        data: {
            name: data.name,
            fullName: data.full_name,
            description: data.description ?? null,
            language: data.language ?? null,
            stars: data.stargazers_count ?? 0,
            forks: data.forks_count ?? 0,
            visibility,
            defaultBranch: data.default_branch ?? null,
            htmlUrl: data.html_url,
        },
    });
};

const upsertGitHubIssue = async ({ repository, issue }) => {
    const githubIssueId = toBigInt(issue.id);

    if (!githubIssueId || issue.pull_request) {
        return null;
    }

    const existing = await prisma.issue.findUnique({
        where: { githubIssueId },
        select: { repositoryId: true },
    });

    if (existing && existing.repositoryId !== repository.id) {
        return null;
    }

    const isClosed = issue.state === "closed";

    return prisma.issue.upsert({
        where: { githubIssueId },
        create: {
            githubIssueId,
            repositoryId: repository.id,
            issueNumber: issue.number,
            title: issue.title,
            state: isClosed ? "CLOSED" : "OPEN",
            authorLogin: issue.user?.login ?? null,
            assigneeLogin: issue.assignees?.[0]?.login ?? null,
            closedAt: isClosed && issue.closed_at
                ? new Date(issue.closed_at)
                : null,
        },
        update: {
            issueNumber: issue.number,
            title: issue.title,
            state: isClosed ? "CLOSED" : "OPEN",
            authorLogin: issue.user?.login ?? null,
            assigneeLogin: issue.assignees?.[0]?.login ?? null,
            closedAt: isClosed && issue.closed_at
                ? new Date(issue.closed_at)
                : null,
        },
    });
};

const processIssueEvent = async ({
    repository,
    payload,
    deliveryId,
}) => {
    const issue = payload.issue;
    const savedIssue = await upsertGitHubIssue({ repository, issue });

    if (!savedIssue) {
        return;
    }

    const eventTypes = {
        opened: "issues.opened",
        closed: "issues.closed",
        reopened: "issues.reopened",
    };

    const eventType = eventTypes[payload.action];

    if (!eventType) {
        return;
    }

    const contributorId = await getContributorId(payload.sender);

    await prisma.contributionEvent.createMany({
        data: [{
            repositoryId: repository.id,
            contributorId,
            eventType,
            githubEventId: deliveryId,
            issueId: savedIssue.id,
            occurredAt: new Date(
                issue.updated_at || issue.created_at || Date.now()
            ),
        }],
        skipDuplicates: true,
    });
};

const processPullRequestEvent = async ({
    repository,
    payload,
    deliveryId,
}) => {
    const pullRequest = payload.pull_request;
    const githubPrId = toBigInt(pullRequest.id);

    if (!githubPrId) {
        return;
    }

    const existing = await prisma.pullRequest.findUnique({
        where: { githubPrId },
        select: { repositoryId: true },
    });

    if (existing && existing.repositoryId !== repository.id) {
        return;
    }

    const mergedAt = pullRequest.merged_at
        ? new Date(pullRequest.merged_at)
        : null;

    const state = mergedAt
        ? "MERGED"
        : pullRequest.state === "closed"
            ? "CLOSED"
            : "OPEN";

    const savedPullRequest = await prisma.pullRequest.upsert({
        where: { githubPrId },
        create: {
            githubPrId,
            repositoryId: repository.id,
            prNumber: pullRequest.number,
            title: pullRequest.title,
            state,
            authorLogin: pullRequest.user?.login ?? null,
            baseBranch: pullRequest.base?.ref ?? null,
            headBranch: pullRequest.head?.ref ?? null,
            mergedAt,
        },
        update: {
            prNumber: pullRequest.number,
            title: pullRequest.title,
            state,
            authorLogin: pullRequest.user?.login ?? null,
            baseBranch: pullRequest.base?.ref ?? null,
            headBranch: pullRequest.head?.ref ?? null,
            mergedAt,
        },
    });

    const eventTypes = {
        opened: "pull_request.opened",
        reopened: "pull_request.reopened",
        closed: mergedAt
            ? "pull_request.merged"
            : "pull_request.closed",
    };

    const eventType = eventTypes[payload.action];

    if (!eventType) {
        return;
    }

    const contributorId = await getContributorId(payload.sender);

    await prisma.contributionEvent.createMany({
        data: [{
            repositoryId: repository.id,
            contributorId,
            eventType,
            githubEventId: deliveryId,
            pullRequestId: savedPullRequest.id,
            occurredAt: new Date(
                mergedAt ||
                pullRequest.updated_at ||
                pullRequest.created_at ||
                Date.now()
            ),
        }],
        skipDuplicates: true,
    });
};
const processIssueCommentEvent = async ({
    repository,
    payload,
    deliveryId,
}) => {
    const issue = payload.issue;
    const comment = payload.comment;

    const eventTypes = {
        created: "issue_comment.created",
        edited: "issue_comment.edited",
        deleted: "issue_comment.deleted",
    };

    const eventType = eventTypes[payload.action];

    if (!eventType) {
        return;
    }

    let issueId = null;
    let pullRequestId = null;

    if (issue.pull_request) {
        const pullRequest = await prisma.pullRequest.findFirst({
            where: {
                repositoryId: repository.id,
                prNumber: issue.number,
            },
            select: { id: true },
        });

        pullRequestId = pullRequest?.id ?? null;
    } else {
        const savedIssue = await upsertGitHubIssue({
            repository,
            issue,
        });

        issueId = savedIssue?.id ?? null;
    }

    if (!issueId && !pullRequestId) {
        return;
    }

    const contributorId = await getContributorId(payload.sender);

    await prisma.contributionEvent.createMany({
        data: [{
            repositoryId: repository.id,
            contributorId,
            eventType,
            githubEventId: deliveryId,
            issueId,
            pullRequestId,
            occurredAt: new Date(
                comment.updated_at ||
                comment.created_at ||
                Date.now()
            ),
        }],
        skipDuplicates: true,
    });
};
export const processGitHubWebhookEvent = async ({
    eventType,
    deliveryId,
    payload,
    installationId,
}) => {
    if (!installationId) {
        return { processed: false, reason: "Unknown installation." };
    }

    if (
        eventType === "installation" ||
        eventType === "installation_repositories"
    ) {
        return { processed: true };
    }

    const githubRepoId = toBigInt(payload.repository?.id);

    if (!githubRepoId) {
        return { processed: true, reason: "No repository to process." };
    }

    const repository = await prisma.repository.findFirst({
        where: {
            githubRepoId,
            installationId,
        },
        select: {
            id: true,
        },
    });

    if (!repository) {
        return { processed: false, reason: "Unknown repository." };
    }

    if (eventType === "repository") {
        await processRepositoryEvent(repository, payload);
    }

    if (eventType === "issues") {
        await processIssueEvent({
            repository,
            payload,
            deliveryId,
        });
    }

    if (eventType === "pull_request") {
        await processPullRequestEvent({ repository, payload, deliveryId });
    }
    if (eventType === "issue_comment") {
        await processIssueCommentEvent({
            repository,
            payload,
            deliveryId,
        });
    }

    await prisma.repository.update({
        where: { id: repository.id },
        data: {
            lastSyncedAt: new Date(),
        },
    });

    await invalidateRepositoryDashboardCache(repository.id);

    return { processed: true };
};