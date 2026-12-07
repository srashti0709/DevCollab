
import { Router } from "express";

import requireAuth from "../middleware/authMiddleware.js";
import { requireWorkspaceMember } from "../middleware/workspaceMiddleware.js";

import {
    startGitHubInstallation,
    handleGitHubInstallationCallback,
} from "../controllers/githubInstallationController.js";

import {
    fetchAvailableRepositories,
    getPersonalWorkspace,
    fetchUserWorkspaces,
    fetchDashboardOverview,
    connectRepository,
    fetchConnectedRepositories,
    fetchRepositoryDetails,
    compareRepositories,
    fetchWorkspaceRepositoryAnalytics,
} from "../controllers/githubRepositoryController.js";

import {
    addRepositoryFavorite,
    removeRepositoryFavorite,
    fetchRepositoryFavorites,
} from "../controllers/repositoryFavoriteController.js";

import {
    fetchRepositoryIssues,
    fetchIssueDetails,
    fetchIssueTimeline,
    fetchWorkspaceIssueAnalytics,
} from "../controllers/githubIssueController.js";

import {
    saveIssue,
    removeSavedIssue,
    fetchSavedIssues,
} from "../controllers/savedIssueController.js";

import {
    fetchRepositoryPullRequests,
    fetchPullRequestDetails,
    fetchPullRequestReviews,
    fetchPullRequestTimeline,
    fetchPullRequestLinkedIssues,
} from "../controllers/githubPullRequestController.js";

import {
    fetchRepositoryContributors,
    fetchContributorProfile,
    fetchContributionStatistics,
    fetchContributorLeaderboard,
    fetchRepositoryActivityGraph,
    compareContributors,
    fetchContributionTimeline,
} from "../controllers/githubContributorController.js";
import {
    fetchWorkspaceSyncMonitoring,
} from "../controllers/syncMonitoringController.js";

const router = Router();

// GitHub App installation
router.get(
    "/installations/start",
    requireAuth,
    startGitHubInstallation
);

router.get(
    "/installations/setup",
    handleGitHubInstallationCallback
);

// Personal workspace
router.get(
    "/workspace/personal",
    requireAuth,
    getPersonalWorkspace
);
// User workspaces
router.get(
    "/workspaces",
    requireAuth,
    fetchUserWorkspaces
);

// Dashboard overview
router.get(
    "/dashboard/overview",
    requireAuth,
    fetchDashboardOverview
);
router.get(
    "/workspaces/:workspaceId/dashboard/issues",
    requireAuth,
    requireWorkspaceMember,
    fetchWorkspaceIssueAnalytics
);
router.get(
    "/workspaces/:workspaceId/dashboard/repositories",
    requireAuth,
    requireWorkspaceMember,
    fetchWorkspaceRepositoryAnalytics
);
// Workspace dashboard overview
router.get(
    "/workspaces/:workspaceId/dashboard/overview",
    requireAuth,
    requireWorkspaceMember,
    fetchDashboardOverview
);
router.get(
    "/workspaces/:workspaceId/sync-status",
    requireAuth,
    requireWorkspaceMember,
    fetchWorkspaceSyncMonitoring
);
// Available repositories
router.get(
    "/repositories/available",
    requireAuth,
    fetchAvailableRepositories
);

// Repository favorites
router.get(
    "/repositories/favorites",
    requireAuth,
    fetchRepositoryFavorites
);

router.post(
    "/repositories/:repositoryId/favorite",
    requireAuth,
    addRepositoryFavorite
);

router.delete(
    "/repositories/:repositoryId/favorite",
    requireAuth,
    removeRepositoryFavorite
);

// Repository comparison
router.get(
    "/repositories/compare",
    requireAuth,
    compareRepositories
);

// Saved issues
router.get(
    "/issues/saved",
    requireAuth,
    fetchSavedIssues
);

router.post(
    "/repositories/:repositoryId/issues/:issueNumber/save",
    requireAuth,
    saveIssue
);

router.delete(
    "/repositories/:repositoryId/issues/:issueNumber/save",
    requireAuth,
    removeSavedIssue
);

// Repository issues
router.get(
    "/repositories/:repositoryId/issues",
    requireAuth,
    fetchRepositoryIssues
);

router.get(
    "/repositories/:repositoryId/issues/:issueNumber/timeline",
    requireAuth,
    fetchIssueTimeline
);

router.get(
    "/repositories/:repositoryId/issues/:issueNumber",
    requireAuth,
    fetchIssueDetails
);

// Pull requests
router.get(
    "/repositories/:repositoryId/pull-requests",
    requireAuth,
    fetchRepositoryPullRequests
);

router.get(
    "/repositories/:repositoryId/pull-requests/:pullRequestNumber",
    requireAuth,
    fetchPullRequestDetails
);

router.get(
    "/repositories/:repositoryId/pull-requests/:pullRequestNumber/timeline",
    requireAuth,
    fetchPullRequestTimeline
);

router.get(
    "/repositories/:repositoryId/pull-requests/:pullRequestNumber/reviews",
    requireAuth,
    fetchPullRequestReviews
);

router.get(
    "/repositories/:repositoryId/pull-requests/:pullRequestNumber/linked-issues",
    requireAuth,
    fetchPullRequestLinkedIssues
);

// Contributors
router.get(
    "/repositories/:repositoryId/contributors",
    requireAuth,
    fetchRepositoryContributors
);

router.get(
    "/repositories/:repositoryId/contributors/:username/profile",
    requireAuth,
    fetchContributorProfile
);

router.get(
    "/repositories/:repositoryId/contribution-statistics",
    requireAuth,
    fetchContributionStatistics
);

router.get(
    "/repositories/:repositoryId/contributor-leaderboard",
    requireAuth,
    fetchContributorLeaderboard
);

router.get(
    "/repositories/:repositoryId/activity-graph",
    requireAuth,
    fetchRepositoryActivityGraph
);

router.get(
    "/repositories/:repositoryId/compare-contributors",
    requireAuth,
    compareContributors
);

router.get(
    "/repositories/:repositoryId/contribution-timeline",
    requireAuth,
    fetchContributionTimeline
);

// Repository details
router.get(
    "/repositories/:repositoryId",
    requireAuth,
    fetchRepositoryDetails
);

// Workspace repositories
router.get(
    "/workspaces/:workspaceId/repositories",
    requireAuth,
    fetchConnectedRepositories
);

router.post(
    "/workspaces/:workspaceId/repositories",
    requireAuth,
    connectRepository
);

export default router;
