
import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    findRepository,
    updateRepository,
    findIssue,
    upsertIssue,
    findPullRequest,
    upsertPullRequest,
    findContributor,
    upsertContributor,
    createContributionEvents,
    findPullRequestByNumber,
    findWorkspaceConnections,
} = vi.hoisted(() => ({
    findRepository: vi.fn(),
    updateRepository: vi.fn(),
    findIssue: vi.fn(),
    upsertIssue: vi.fn(),
    findPullRequest: vi.fn(),
    upsertPullRequest: vi.fn(),
    findContributor: vi.fn(),
    upsertContributor: vi.fn(),
    createContributionEvents: vi.fn(),
    findPullRequestByNumber: vi.fn(),
    findWorkspaceConnections: vi.fn(),
}));

vi.mock("../config/prisma.js", () => ({
    default: {
        repository: {
            findFirst: findRepository,
            update: updateRepository,
        },
        issue: {
            findUnique: findIssue,
            upsert: upsertIssue,
        },
        pullRequest: {
            findUnique: findPullRequest,
            upsert: upsertPullRequest,
            findFirst: findPullRequestByNumber,
        },
        contributor: {
            findUnique: findContributor,
            upsert: upsertContributor,
        },
        contributionEvent: {
            createMany: createContributionEvents,
        },
        workspaceRepository: {
            findMany: findWorkspaceConnections,
        },
    },
}));

vi.mock("../utils/redisCache.js", () => ({
    deleteCachedValue: vi.fn().mockResolvedValue(undefined),
}));

import { processGitHubWebhookEvent } from "../utils/githubWebhookProcessor.js";
import { deleteCachedValue } from "../utils/redisCache.js";

describe("GitHub Webhook Processor", () => {
    beforeEach(() => {
        vi.clearAllMocks();

        findRepository.mockResolvedValue({ id: "repository-uuid" });
        findIssue.mockResolvedValue(null);
        findPullRequest.mockResolvedValue(null);
        findContributor.mockResolvedValue({ id: "contributor-uuid" });
        upsertIssue.mockResolvedValue({ id: "issue-uuid" });
        upsertPullRequest.mockResolvedValue({ id: "pr-uuid" });
        upsertContributor.mockResolvedValue({ id: "contributor-uuid" });
        createContributionEvents.mockResolvedValue({ count: 1 });
        updateRepository.mockResolvedValue({});
        findWorkspaceConnections.mockResolvedValue([]);
        findPullRequestByNumber.mockResolvedValue({ id: "pr-uuid" });
        deleteCachedValue.mockResolvedValue(undefined);
    });

    it("should ignore events from unknown installations", async () => {
        const result = await processGitHubWebhookEvent({
            eventType: "issues",
            deliveryId: "delivery-1",
            installationId: null,
            payload: {},
        });

        expect(result.processed).toBe(false);
        expect(findRepository).not.toHaveBeenCalled();
    });

    it("should ignore events for unknown repositories", async () => {
        findRepository.mockResolvedValue(null);

        const result = await processGitHubWebhookEvent({
            eventType: "issues",
            deliveryId: "delivery-2",
            installationId: "installation-uuid",
            payload: {
                repository: { id: 98765 },
            },
        });

        expect(result.processed).toBe(false);
        expect(findIssue).not.toHaveBeenCalled();
    });

    it("should upsert an issue and record its opened event", async () => {
        const result = await processGitHubWebhookEvent({
            eventType: "issues",
            deliveryId: "delivery-3",
            installationId: "installation-uuid",
            payload: {
                action: "opened",
                repository: { id: 98765 },
                issue: {
                    id: 111222,
                    number: 1,
                    title: "Example issue",
                    state: "open",
                    user: { login: "developer" },
                    assignees: [{ login: "reviewer" }],
                    created_at: "2026-12-04T10:00:00Z",
                    updated_at: "2026-12-04T10:00:00Z",
                },
                sender: {
                    id: 12345,
                    login: "developer",
                    avatar_url: "https://example.com/avatar.png",
                },
            },
        });

        expect(result.processed).toBe(true);

        expect(upsertIssue).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { githubIssueId: 111222n },
                create: expect.objectContaining({
                    repositoryId: "repository-uuid",
                    issueNumber: 1,
                    title: "Example issue",
                    state: "OPEN",
                    authorLogin: "developer",
                    assigneeLogin: "reviewer",
                }),
            })
        );

        expect(upsertContributor).toHaveBeenCalledWith({
            where: { githubUserId: 12345n },
            create: {
                githubUserId: 12345n,
                githubUsername: "developer",
                avatarUrl: "https://example.com/avatar.png",
            },
            update: {
                githubUsername: "developer",
                avatarUrl: "https://example.com/avatar.png",
            },
            select: { id: true },
        });

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    repositoryId: "repository-uuid",
                    contributorId: "contributor-uuid",
                    eventType: "issues.opened",
                    githubEventId: "delivery-3",
                    issueId: "issue-uuid",
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should record merged pull requests with MERGED state", async () => {
        const result = await processGitHubWebhookEvent({
            eventType: "pull_request",
            deliveryId: "delivery-4",
            installationId: "installation-uuid",
            payload: {
                action: "closed",
                repository: { id: 98765 },
                pull_request: {
                    id: 333444,
                    number: 5,
                    title: "Add feature",
                    state: "closed",
                    merged_at: "2026-12-04T11:00:00Z",
                    updated_at: "2026-12-04T11:00:00Z",
                    user: { login: "developer" },
                    base: { ref: "main" },
                    head: { ref: "feature" },
                },
                sender: {
                    id: 12345,
                    login: "developer",
                },
            },
        });

        expect(result.processed).toBe(true);

        expect(upsertPullRequest).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { githubPrId: 333444n },
                create: expect.objectContaining({
                    repositoryId: "repository-uuid",
                    prNumber: 5,
                    state: "MERGED",
                    authorLogin: "developer",
                    baseBranch: "main",
                    headBranch: "feature",
                }),
            })
        );

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    eventType: "pull_request.merged",
                    githubEventId: "delivery-4",
                    pullRequestId: "pr-uuid",
                    contributorId: "contributor-uuid",
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should record comments on existing issues", async () => {
        findIssue.mockResolvedValue({
            id: "issue-uuid",
            repositoryId: "repository-uuid",
        });

        const result = await processGitHubWebhookEvent({
            eventType: "issue_comment",
            deliveryId: "delivery-comment-1",
            installationId: "installation-uuid",
            payload: {
                action: "created",
                repository: { id: 98765 },
                issue: {
                    id: 111222,
                    number: 1,
                },
                comment: {
                    id: 333444,
                    created_at: "2026-12-07T10:00:00Z",
                },
                sender: {
                    id: 12345,
                    login: "developer",
                },
            },
        });

        expect(result.processed).toBe(true);

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    repositoryId: "repository-uuid",
                    contributorId: "contributor-uuid",
                    eventType: "issue_comment.created",
                    githubEventId: "delivery-comment-1",
                    issueId: "issue-uuid",
                    pullRequestId: null,
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should create a missing issue before recording its comment", async () => {
        findIssue.mockResolvedValue(null);

        const result = await processGitHubWebhookEvent({
            eventType: "issue_comment",
            deliveryId: "delivery-comment-3",
            installationId: "installation-uuid",
            payload: {
                action: "created",
                repository: { id: 98765 },
                issue: {
                    id: 111222,
                    number: 8,
                    title: "DevCollab Webhook Integration Test",
                    state: "open",
                    user: { login: "developer" },
                    assignees: [],
                    created_at: "2026-12-07T10:00:00Z",
                },
                comment: {
                    id: 333555,
                    created_at: "2026-12-07T10:05:00Z",
                },
                sender: {
                    id: 12345,
                    login: "developer",
                },
            },
        });

        expect(result.processed).toBe(true);
        expect(upsertIssue).toHaveBeenCalled();

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    contributorId: "contributor-uuid",
                    eventType: "issue_comment.created",
                    githubEventId: "delivery-comment-3",
                    issueId: "issue-uuid",
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should record comments on existing pull requests", async () => {
        findPullRequestByNumber.mockResolvedValue({
            id: "pr-uuid",
        });

        const result = await processGitHubWebhookEvent({
            eventType: "issue_comment",
            deliveryId: "delivery-comment-2",
            installationId: "installation-uuid",
            payload: {
                action: "created",
                repository: { id: 98765 },
                issue: {
                    id: 555666,
                    number: 5,
                    pull_request: {
                        url: "https://api.github.com/repos/owner/repo/pulls/5",
                    },
                },
                comment: {
                    id: 777888,
                    created_at: "2026-12-07T11:00:00Z",
                },
                sender: {
                    id: 12345,
                    login: "developer",
                },
            },
        });

        expect(result.processed).toBe(true);

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    repositoryId: "repository-uuid",
                    contributorId: "contributor-uuid",
                    eventType: "issue_comment.created",
                    githubEventId: "delivery-comment-2",
                    issueId: null,
                    pullRequestId: "pr-uuid",
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should update metadata for an existing repository", async () => {
        const result = await processGitHubWebhookEvent({
            eventType: "repository",
            deliveryId: "delivery-5",
            installationId: "installation-uuid",
            payload: {
                action: "edited",
                repository: {
                    id: 98765,
                    name: "updated-repo",
                    full_name: "owner/updated-repo",
                    description: "Updated description",
                    language: "JavaScript",
                    stargazers_count: 10,
                    forks_count: 2,
                    visibility: "private",
                    default_branch: "main",
                    html_url: "https://github.com/owner/updated-repo",
                },
            },
        });

        expect(result.processed).toBe(true);

        expect(updateRepository).toHaveBeenCalledWith({
            where: { id: "repository-uuid" },
            data: expect.objectContaining({
                name: "updated-repo",
                fullName: "owner/updated-repo",
                visibility: "PRIVATE",
                stars: 10,
                forks: 2,
            }),
        });
    });

    it("should skip contributor linking when sender details are missing", async () => {
        await processGitHubWebhookEvent({
            eventType: "issues",
            deliveryId: "delivery-6",
            installationId: "installation-uuid",
            payload: {
                action: "opened",
                repository: { id: 98765 },
                issue: {
                    id: 111222,
                    number: 1,
                    title: "Example issue",
                    state: "open",
                    user: { login: "developer" },
                },
                sender: { id: 12345 },
            },
        });

        expect(upsertContributor).not.toHaveBeenCalled();

        expect(createContributionEvents).toHaveBeenCalledWith({
            data: [
                expect.objectContaining({
                    contributorId: null,
                }),
            ],
            skipDuplicates: true,
        });
    });

    it("should invalidate dashboard caches for connected workspaces", async () => {
        findWorkspaceConnections.mockResolvedValue([
            { workspaceId: "workspace-1" },
            { workspaceId: "workspace-2" },
        ]);

        await processGitHubWebhookEvent({
            eventType: "repository",
            deliveryId: "delivery-7",
            installationId: "installation-uuid",
            payload: {
                action: "edited",
                repository: {
                    id: 98765,
                    name: "updated-repo",
                    full_name: "owner/updated-repo",
                    html_url: "https://github.com/owner/updated-repo",
                },
            },
        });

        expect(updateRepository).toHaveBeenCalledWith({
            where: { id: "repository-uuid" },
            data: {
                lastSyncedAt: expect.any(Date),
            },
        });

        expect(findWorkspaceConnections).toHaveBeenCalledWith({
            where: { repositoryId: "repository-uuid" },
            select: { workspaceId: true },
        });

        expect(deleteCachedValue).toHaveBeenCalledTimes(2);
        expect(deleteCachedValue).toHaveBeenCalledWith(
            "dashboard:overview:workspace-1"
        );
        expect(deleteCachedValue).toHaveBeenCalledWith(
            "dashboard:overview:workspace-2"
        );
    });
});
