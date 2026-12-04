
import prisma from "../config/prisma.js";
import { createGitHubInstallationOctokit } from "../config/githubApp.js";
import { ensurePersonalWorkspace } from "../utils/personalWorkspace.js";
import {
    getCachedValue,
    setCachedValue,
} from "../utils/redisCache.js";

export const getPersonalWorkspace = async (req, res) => {
    try {
        const workspace = await ensurePersonalWorkspace(req.userId);

        return res.status(200).json({
            success: true,
            workspace: {
                id: workspace.id,
                name: workspace.name,
                slug: workspace.slug,
                type: workspace.type,
            },
        });
    } catch (error) {
        console.error("Fetching personal workspace failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve your personal workspace.",
        });
    }
};
export const fetchUserWorkspaces = async (req, res) => {
    try {
        await ensurePersonalWorkspace(req.userId);

        const workspaces = await prisma.workspace.findMany({
            where: {
                OR: [
                    { createdBy: req.userId },
                    {
                        members: {
                            some: { userId: req.userId },
                        },
                    },
                ],
            },
            select: {
                id: true,
                name: true,
                slug: true,
                type: true,
                createdBy: true,
                members: {
                    where: {
                        userId: req.userId,
                    },
                    select: {
                        role: true,
                    },
                },
            },
            orderBy: {
                createdAt: "asc",
            },
        });

        return res.status(200).json({
            success: true,
            workspaces: workspaces.map((workspace) => ({
                id: workspace.id,
                name: workspace.name,
                slug: workspace.slug,
                type: workspace.type,
                role:
                    workspace.createdBy === req.userId
                        ? "OWNER"
                        : workspace.members[0]?.role || "MEMBER",
            })),
        });
    } catch (error) {
        console.error("Fetching user workspaces failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve your workspaces.",
        });
    }
};

export const fetchAvailableRepositories = async (req, res) => {
    const searchTerm = req.query.search;

    if (
        searchTerm !== undefined &&
        (
            typeof searchTerm !== "string" ||
            searchTerm.trim().length > 100
        )
    ) {
        return res.status(400).json({
            success: false,
            message: "Search must be a string containing at most 100 characters.",
        });
    }

    const normalizedSearch = (searchTerm || "").trim().toLowerCase();
    try {
        const connections = await prisma.gitHubInstallationConnection.findMany({
            where: {
                userId: req.userId,
            },
            include: {
                installation: true,
            },
        });

        if (connections.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No GitHub App installation is connected to your account.",
            });
        }

        const repositoriesMap = new Map();

        for (const connection of connections) {
            const installation = connection.installation;

            const octokit = createGitHubInstallationOctokit(
                installation.githubInstallationId.toString()
            );

            let page = 1;

            while (true) {
                const { data } = await octokit.request(
                    "GET /installation/repositories",
                    {
                        per_page: 100,
                        page,
                    }
                );

                for (const repository of data.repositories) {
                    repositoriesMap.set(String(repository.id), {
                        githubRepoId: String(repository.id),
                        name: repository.name,
                        fullName: repository.full_name,
                        description: repository.description,
                        language: repository.language,
                        stars: repository.stargazers_count,
                        forks: repository.forks_count,
                        visibility: repository.visibility,
                        defaultBranch: repository.default_branch,
                        htmlUrl: repository.html_url,
                        isPrivate: repository.private,
                        ownerLogin: repository.owner.login,
                        installationId: installation.id,
                        installationAccount: installation.accountLogin,
                    });
                }

                if (data.repositories.length < 100) {
                    break;
                }

                page++;
            }
        }

        const allRepositories = Array.from(repositoriesMap.values());

        const repositories = normalizedSearch
            ? allRepositories.filter((repository) =>
                repository.name.toLowerCase().includes(normalizedSearch) ||
                repository.fullName.toLowerCase().includes(normalizedSearch)
            )
            : allRepositories;

        return res.status(200).json({
            success: true,
            totalCount: repositories.length,
            repositories,
        });
    } catch (error) {
        console.error("Fetching GitHub repositories failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch GitHub repositories.",
        });
    }
};

export const connectRepository = async (req, res) => {
    try {
        const { workspaceId } = req.params;
        const { githubRepoId, installationId } = req.body;

        if (
            typeof workspaceId !== "string" ||
            typeof githubRepoId !== "string" ||
            !/^\d+$/.test(githubRepoId) ||
            typeof installationId !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid workspace, repository, and installation IDs are required.",
            });
        }

        // Verify that the authenticated user belongs to this workspace.
        const membership = await prisma.workspaceMember.findUnique({
            where: {
                workspaceId_userId: {
                    workspaceId,
                    userId: req.userId,
                },
            },
        });

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to connect repositories to this workspace.",
            });
        }

        // Verify that this installation is connected to the authenticated user.
        const installationConnection =
            await prisma.gitHubInstallationConnection.findFirst({
                where: {
                    userId: req.userId,
                    installationId,
                },
                include: {
                    installation: true,
                },
            });

        if (!installationConnection) {
            return res.status(403).json({
                success: false,
                message: "This GitHub App installation is not connected to your account.",
            });
        }

        const installation = installationConnection.installation;

        const octokit = createGitHubInstallationOctokit(
            installation.githubInstallationId.toString()
        );

        // Verify that GitHub actually exposes this repository to the installation.
        let githubRepository = null;
        let page = 1;

        while (true) {
            const { data } = await octokit.request(
                "GET /installation/repositories",
                {
                    per_page: 100,
                    page,
                }
            );

            githubRepository = data.repositories.find(
                (repository) => String(repository.id) === githubRepoId
            );

            if (githubRepository || data.repositories.length < 100) {
                break;
            }

            page++;
        }

        if (!githubRepository) {
            return res.status(404).json({
                success: false,
                message: "Repository is not available through this GitHub App installation.",
            });
        }

        const visibility = String(
            githubRepository.visibility || (
                githubRepository.private ? "private" : "public"
            )
        ).toUpperCase();

        if (!["PUBLIC", "PRIVATE", "INTERNAL"].includes(visibility)) {
            throw new Error("GitHub returned an unsupported repository visibility.");
        }

        // Save the repository and its workspace connection atomically.
        const result = await prisma.$transaction(async (transaction) => {
            const repository = await transaction.repository.upsert({
                where: {
                    githubRepoId: BigInt(githubRepository.id),
                },
                update: {
                    name: githubRepository.name,
                    fullName: githubRepository.full_name,
                    description: githubRepository.description,
                    language: githubRepository.language,
                    stars: githubRepository.stargazers_count,
                    forks: githubRepository.forks_count,
                    visibility,
                    defaultBranch: githubRepository.default_branch,
                    htmlUrl: githubRepository.html_url,
                    installationId: installation.id,
                },
                create: {
                    githubRepoId: BigInt(githubRepository.id),
                    name: githubRepository.name,
                    fullName: githubRepository.full_name,
                    description: githubRepository.description,
                    language: githubRepository.language,
                    stars: githubRepository.stargazers_count,
                    forks: githubRepository.forks_count,
                    visibility,
                    defaultBranch: githubRepository.default_branch,
                    htmlUrl: githubRepository.html_url,
                    installationId: installation.id,
                },
            });

            const workspaceRepository =
                await transaction.workspaceRepository.upsert({
                    where: {
                        workspaceId_repositoryId: {
                            workspaceId,
                            repositoryId: repository.id,
                        },
                    },
                    update: {},
                    create: {
                        workspaceId,
                        repositoryId: repository.id,
                        connectedBy: req.userId,
                    },
                    include: {
                        repository: true,
                    },
                });

            return workspaceRepository;
        });

        const repositoryResponse = {
            ...result.repository,
            githubRepoId: result.repository.githubRepoId.toString(),
        };

        return res.status(200).json({
            success: true,
            message: "Repository connected to workspace successfully.",
            repository: repositoryResponse,
            connectedAt: result.connectedAt,
        });
    } catch (error) {
        console.error("Connecting GitHub repository failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to connect repository to workspace.",
        });
    }
};

export const fetchConnectedRepositories = async (req, res) => {
    try {
        const { workspaceId } = req.params;

        if (!workspaceId) {
            return res.status(400).json({
                success: false,
                message: "Workspace ID is required.",
            });
        }

        // Verify that the authenticated user belongs to this workspace.
        const membership = await prisma.workspaceMember.findUnique({
            where: {
                workspaceId_userId: {
                    workspaceId,
                    userId: req.userId,
                },
            },
        });

        if (!membership) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view this workspace's repositories.",
            });
        }

        const connections = await prisma.workspaceRepository.findMany({
            where: {
                workspaceId,
            },
            include: {
                repository: true,
                connector: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
            },
            orderBy: {
                connectedAt: "desc",
            },
        });

        const repositories = connections.map((connection) => ({
            ...connection.repository,
            githubRepoId: connection.repository.githubRepoId.toString(),
            connectedAt: connection.connectedAt,
            connectedBy: connection.connector,
        }));

        return res.status(200).json({
            success: true,
            workspaceId,
            totalCount: repositories.length,
            repositories,
        });
    } catch (error) {
        console.error("Fetching connected repositories failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch connected repositories.",
        });
    }
};

export const fetchRepositoryDetails = async (req, res) => {
    try {
        const { repositoryId } = req.params;

        if (
            typeof repositoryId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(repositoryId)
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid repository ID is required.",
            });
        }

        const repository = await prisma.repository.findFirst({
            where: {
                id: repositoryId,
                workspaceConnections: {
                    some: {
                        workspace: {
                            members: {
                                some: {
                                    userId: req.userId,
                                },
                            },
                        },
                    },
                },
            },
            include: {
                workspaceConnections: {
                    include: {
                        workspace: {
                            select: {
                                id: true,
                                name: true,
                                type: true,
                            },
                        },
                    },
                },
                installation: {
                    select: {
                        accountLogin: true,
                        accountType: true,
                    },
                },
                _count: {
                    select: {
                        issues: true,
                        pullRequests: true,
                        contributionEvents: true,
                    },
                },
            },
        });

        if (!repository) {
            return res.status(404).json({
                success: false,
                message: "Repository not found or you are not authorized to access it.",
            });
        }

        return res.status(200).json({
            success: true,
            repository: {
                ...repository,
                githubRepoId: repository.githubRepoId.toString(),
                workspaces: repository.workspaceConnections.map(
                    (connection) => connection.workspace
                ),
                workspaceConnections: undefined,
                installation: repository.installation,
                statistics: repository._count,
            },
        });
    } catch (error) {
        console.error("Fetching repository details failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch repository details.",
        });
    }
};


export const compareRepositories = async (req, res) => {
    try {
        const { ids } = req.query;

        if (typeof ids !== "string") {
            return res.status(400).json({
                success: false,
                message: "Provide 2 to 4 repository IDs to compare.",
            });
        }

        const repositoryIds = ids.split(",").map((id) => id.trim());

        const isValidUUID = (id) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

        if (
            repositoryIds.length < 2 ||
            repositoryIds.length > 4 ||
            repositoryIds.some((id) => !isValidUUID(id)) ||
            new Set(repositoryIds).size !== repositoryIds.length
        ) {
            return res.status(400).json({
                success: false,
                message: "Provide 2 to 4 unique, valid repository IDs.",
            });
        }

        const repositories = await prisma.repository.findMany({
            where: {
                id: { in: repositoryIds },
                workspaceConnections: {
                    some: {
                        workspace: {
                            members: {
                                some: { userId: req.userId },
                            },
                        },
                    },
                },
            },
            select: {
                id: true,
                name: true,
                fullName: true,
                description: true,
                language: true,
                stars: true,
                forks: true,
                visibility: true,
                defaultBranch: true,
                htmlUrl: true,
                installation: {
                    select: {
                        githubInstallationId: true,
                    },
                },
            },
        });

        if (repositories.length !== repositoryIds.length) {
            return res.status(404).json({
                success: false,
                message:
                    "One or more repositories were not found or you are not authorized to access them.",
            });
        }

        const repositoryMap = new Map(
            repositories.map((repository) => [repository.id, repository])
        );

        const comparison = [];

        for (const id of repositoryIds) {
            const repository = repositoryMap.get(id);
            const [owner, repo] = repository.fullName.split("/");

            if (!owner || !repo) {
                throw new Error("Invalid repository information.");
            }

            const octokit = createGitHubInstallationOctokit(
                repository.installation.githubInstallationId.toString()
            );

            const [issues, pullRequests] = await Promise.all([
                octokit.paginate(octokit.rest.issues.listForRepo, {
                    owner,
                    repo,
                    state: "all",
                    per_page: 100,
                }),
                octokit.paginate(octokit.rest.pulls.list, {
                    owner,
                    repo,
                    state: "all",
                    per_page: 100,
                }),
            ]);

            const actualIssues = issues.filter(
                (issue) => !issue.pull_request
            );

            const issueStats = {
                total: actualIssues.length,
                open: actualIssues.filter(
                    (issue) => issue.state === "open"
                ).length,
                closed: actualIssues.filter(
                    (issue) => issue.state === "closed"
                ).length,
            };

            const pullRequestStats = {
                total: pullRequests.length,
                open: pullRequests.filter(
                    (pr) => pr.state === "open"
                ).length,
                closed: pullRequests.filter(
                    (pr) => pr.state === "closed" && !pr.merged_at
                ).length,
                merged: pullRequests.filter(
                    (pr) => Boolean(pr.merged_at)
                ).length,
            };

            const repositoryDetails = Object.fromEntries(
                Object.entries(repository).filter(
                    ([key]) => key !== "installation"
                )
            );

            comparison.push({
                ...repositoryDetails,
                statistics: {
                    issues: issueStats,
                    pullRequests: pullRequestStats,
                },
            });
        }

        return res.status(200).json({
            success: true,
            totalCount: comparison.length,
            repositories: comparison,
        });
    } catch (error) {
        console.error("Comparing repositories failed:", error.message);

        if (error.status === 403 || error.status === 401) {
            return res.status(502).json({
                success: false,
                message:
                    "GitHub App is not authorized to compare one or more repositories.",
            });
        }

        if (error.status === 404) {
            return res.status(404).json({
                success: false,
                message:
                    "One or more repositories could not be found on GitHub.",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Unable to compare repositories.",
        });
    }
};

export const fetchDashboardOverview = async (req, res) => {
    try {
        const workspaceId =
            req.params.workspaceId ||
            (await ensurePersonalWorkspace(req.userId)).id;

        const cacheKey = `dashboard:overview:${workspaceId}`;

        const cachedOverview = await getCachedValue(cacheKey);

        if (cachedOverview) {
            return res.status(200).json(cachedOverview);
        }

        const connections = await prisma.workspaceRepository.findMany({
            where: {
                workspaceId,
                workspace: {
                    members: {
                        some: { userId: req.userId },
                    },
                },
            },
            select: {
                repositoryId: true,
                repository: {
                    select: {
                        id: true,
                        name: true,
                        fullName: true,
                        language: true,
                        stars: true,
                        forks: true,
                    },
                },
            },
        });

        const repositoryIds = connections.map(
            (connection) => connection.repositoryId
        );

        if (repositoryIds.length === 0) {
            const response = {
                success: true,
                overview: {
                    totalRepositories: 0,
                    totalIssues: 0,
                    openIssues: 0,
                    totalPullRequests: 0,
                    openPullRequests: 0,
                    mergedPullRequests: 0,
                    totalContributors: 0,
                },
                repositories: [],
            };

            await setCachedValue(cacheKey, response, 60);

            return res.status(200).json(response);
        }

        const [
            totalIssues,
            openIssues,
            totalPullRequests,
            openPullRequests,
            mergedPullRequests,
            contributors,
        ] = await Promise.all([
            prisma.issue.count({
                where: { repositoryId: { in: repositoryIds } },
            }),
            prisma.issue.count({
                where: {
                    repositoryId: { in: repositoryIds },
                    state: "OPEN",
                },
            }),
            prisma.pullRequest.count({
                where: { repositoryId: { in: repositoryIds } },
            }),
            prisma.pullRequest.count({
                where: {
                    repositoryId: { in: repositoryIds },
                    state: "OPEN",
                },
            }),
            prisma.pullRequest.count({
                where: {
                    repositoryId: { in: repositoryIds },
                    state: "MERGED",
                },
            }),
            prisma.contributionEvent.findMany({
                where: {
                    repositoryId: { in: repositoryIds },
                    contributorId: { not: null },
                },
                select: { contributorId: true },
                distinct: ["contributorId"],
            }),
        ]);

        const response = {
            success: true,
            overview: {
                totalRepositories: repositoryIds.length,
                totalIssues,
                openIssues,
                totalPullRequests,
                openPullRequests,
                mergedPullRequests,
                totalContributors: contributors.length,
            },
            repositories: connections.map(
                (connection) => connection.repository
            ),
        };

        await setCachedValue(cacheKey, response, 60);

        return res.status(200).json(response);
    } catch (error) {
        console.error("Fetching dashboard overview failed:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch dashboard overview.",
        });
    }
};
export const fetchWorkspaceRepositoryAnalytics = async (req, res) => {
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
            where: {
                workspaceId,
                workspace: {
                    members: {
                        some: {
                            userId: req.userId,
                        },
                    },
                },
            },
            select: {
                connectedAt: true,
                repository: {
                    select: {
                        id: true,
                        name: true,
                        fullName: true,
                        description: true,
                        language: true,
                        stars: true,
                        forks: true,
                        visibility: true,
                        defaultBranch: true,
                        htmlUrl: true,
                        lastSyncedAt: true,
                    },
                },
            },
            orderBy: {
                connectedAt: "desc",
            },
        });

        const repositories = connections.map((connection) => ({
            ...connection.repository,
            connectedAt: connection.connectedAt,
        }));

        const visibilityDistribution = {
            PUBLIC: 0,
            PRIVATE: 0,
            INTERNAL: 0,
        };

        repositories.forEach((repository) => {
            visibilityDistribution[repository.visibility]++;
        });

        const totalStars = repositories.reduce(
            (total, repository) => total + repository.stars,
            0
        );

        const totalForks = repositories.reduce(
            (total, repository) => total + repository.forks,
            0
        );
        const languageDistribution = repositories.reduce((distribution, repository) => {
            const language = repository.language || "Unknown";

            distribution[language] = (distribution[language] || 0) + 1;

            return distribution;
        }, {});

        const mostStarredRepositories = [...repositories]
            .sort((a, b) => b.stars - a.stars)
            .slice(0, 5);

        return res.status(200).json({
            success: true,
            analytics: {
                totalRepositories: repositories.length,
                totalStars,
                totalForks,
                languageDistribution,
                visibilityDistribution,
                mostStarredRepositories,
                repositories,
            },
        });
    } catch (error) {
        console.error(
            "Fetching workspace repository analytics failed:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to fetch repository analytics.",
        });
    }
};

