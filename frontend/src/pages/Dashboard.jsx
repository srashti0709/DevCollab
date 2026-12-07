import ResolutionAnalysis from "../components/ResolutionAnalysis";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import ActivityTrends from "../components/ActivityTrends";

/* ------------------------------------------------------------------ */
/* Animations                                                          */
/* ------------------------------------------------------------------ */
const styles = `
@keyframes dc-cell {
  from { opacity: 0; transform: scale(0.4); }
  to { opacity: 1; transform: scale(1); }
}
@keyframes dc-grid-move {
  from { background-position: 0 0; }
  to { background-position: 0 56px; }
}
@keyframes dc-rise {
  from { opacity: 0; transform: translate3d(0, 22px, 0); }
  to { opacity: 1; transform: translate3d(0, 0, 0); }
}
.dc-rise { opacity: 0; animation: dc-rise 0.8s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
.dc-grid { animation: dc-grid-move 3s linear infinite; }

@media (prefers-reduced-motion: reduce) {
  .dc-rise, .dc-grid { opacity: 1; animation: none; }
}
`;

/* ------------------------------------------------------------------ */
/* 3D tilt card                                                         */
/* ------------------------------------------------------------------ */
function TiltCard({ children, className = "" }) {
    const ref = useRef(null);

    const handleMove = (e) => {
        const el = ref.current;
        if (!el) return;

        const rect = el.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;

        el.style.transform = `perspective(900px) rotateX(${(0.5 - y) * 10}deg) rotateY(${(x - 0.5) * 12}deg) translateZ(8px)`;
        el.style.setProperty("--mx", `${x * 100}%`);
        el.style.setProperty("--my", `${y * 100}%`);
    };

    const handleLeave = () => {
        if (ref.current) {
            ref.current.style.transform =
                "perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0)";
        }
    };

    return (
        <div
            ref={ref}
            onMouseMove={handleMove}
            onMouseLeave={handleLeave}
            className={`group relative overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60 p-6 backdrop-blur-sm transition-[transform,border-color] duration-200 ease-out will-change-transform hover:border-indigo-400/50 ${className}`}
            style={{ transformStyle: "preserve-3d" }}
        >
            <div
                className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{
                    background:
                        "radial-gradient(320px circle at var(--mx, 50%) var(--my, 50%), rgba(129,140,248,0.22), transparent 60%)",
                }}
            />
            <div className="relative">{children}</div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Dashboard overview stat                                              */
/* ------------------------------------------------------------------ */
function OverviewStat({ label, value, color, icon }) {
    return (
        <div className="rounded-xl border border-white/10 bg-slate-950/50 p-5 transition hover:border-indigo-400/30">
            <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-400">{label}</span>
                <span className={`text-xl ${color}`}>{icon}</span>
            </div>

            <p className="mt-4 text-3xl font-bold tabular-nums">
                {value}
            </p>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Pull request helpers                                                 */
/* ------------------------------------------------------------------ */
const statusStyles = {
    OPEN: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    CLOSED: "border-rose-500/30 bg-rose-500/10 text-rose-300",
    MERGED: "border-violet-500/30 bg-violet-500/10 text-violet-300",
};

function formatDate(date) {
    if (!date) return "Date unavailable";

    return new Date(date).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function PullRequestStat({ label, value, color, icon }) {
    return (
        <div className="rounded-xl border border-white/10 bg-slate-950/50 p-4">
            <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-slate-400">{label}</span>
                <span className={`text-lg ${color}`}>{icon}</span>
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums">{value}</p>
        </div>
    );
}

function IssueAnalyticsOverview({ analytics, loading, error, dateRange }) {
    if (loading) {
        return (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <p className="text-sm text-gray-400">
                    Loading issue analytics...
                </p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
                <p className="text-sm text-red-300">{error}</p>
            </section>
        );
    }

    if (!analytics) return null;

    const issueRecords = (analytics.issueResolutionRecords || []).filter(
        (issue) => {
            if (!dateRange || !issue.createdAt) return false;

            const createdDate = new Date(issue.createdAt);

            if (Number.isNaN(createdDate.getTime())) return false;

            const dateKey = [
                createdDate.getFullYear(),
                String(createdDate.getMonth() + 1).padStart(2, "0"),
                String(createdDate.getDate()).padStart(2, "0"),
            ].join("-");

            return (
                dateKey >= dateRange.start &&
                dateKey <= dateRange.end
            );
        }
    );

    const totalIssues = issueRecords.length;
    const openIssues = issueRecords.filter(
        (issue) => issue.state === "open"
    ).length;
    const closedIssues = issueRecords.filter(
        (issue) => issue.state === "closed"
    ).length;

    const stats = [
        { label: "Issues Created", value: totalIssues },
        { label: "Open Issues", value: openIssues },
        { label: "Closed Issues", value: closedIssues },
        {
            label: "Unassigned (All-time)",
            value: analytics.unassignedIssues,
        },
    ];

    const openPercentage = totalIssues
        ? (openIssues / totalIssues) * 100
        : 0;
    return (
        <section className="space-y-5">
            <div>
                <h2 className="text-xl font-semibold text-white">
                    Issue Analytics
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                    Issue creation and current status for the selected period. Repository breakdown and labels are all-time.
                </p>
            </div>

            {analytics.failedCount > 0 && (
                <p className="rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-3 text-sm text-yellow-300">
                    Analytics could not be loaded for{" "}
                    {analytics.failedCount} repository/repositories.
                </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {stats.map((stat) => (
                    <div
                        key={stat.label}
                        className="rounded-2xl border border-white/10 bg-white/[0.03] p-5"
                    >
                        <p className="text-sm text-gray-400">{stat.label}</p>
                        <p className="mt-3 text-3xl font-semibold text-white">
                            {stat.value ?? 0}
                        </p>
                    </div>
                ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="font-semibold text-white">Issue Status</h3>

                <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-white/10">
                    <div
                        className="bg-lime-400"
                        style={{ width: `${openPercentage}%` }}
                    />
                    <div className="flex-1 bg-cyan-400" />
                </div>

                <div className="mt-3 flex flex-wrap gap-5 text-sm text-gray-400">
                    <span>Open: {openIssues}</span>
                    <span>Closed: {closedIssues}</span>
                </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="font-semibold text-white">
                    Repository Breakdown
                </h3>

                {analytics.repositoryBreakdown?.length ? (
                    <div className="mt-4 space-y-3">
                        {analytics.repositoryBreakdown.map((repo) => (
                            <div
                                key={repo.repositoryId}
                                className="rounded-xl border border-white/10 p-4"
                            >
                                <p className="font-medium text-white">
                                    {repo.repositoryName}
                                </p>
                                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-gray-400">
                                    <span>Total: {repo.totalIssues}</span>
                                    <span>Open: {repo.openIssues}</span>
                                    <span>Closed: {repo.closedIssues}</span>
                                    <span>Unassigned: {repo.unassignedIssues}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="mt-3 text-sm text-gray-400">
                        No repository issue data available.
                    </p>
                )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="font-semibold text-white">Top Issue Labels</h3>

                {analytics.labelDistribution?.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                        {analytics.labelDistribution.map((label) => (
                            <span
                                key={label.name}
                                className="rounded-full border border-lime-400/20 bg-lime-400/10 px-3 py-1 text-sm text-lime-300"
                            >
                                {label.name} ({label.count})
                            </span>
                        ))}
                    </div>
                ) : (
                    <p className="mt-3 text-sm text-gray-400">
                        No issue labels found.
                    </p>
                )}
            </div>
        </section>
    );
}
function PRAnalyticsOverview({ analytics, stats }) {
    const statusItems = [
        { label: "Open", value: stats.open, color: "bg-emerald-400" },
        { label: "Merged", value: stats.merged, color: "bg-violet-400" },
        { label: "Closed", value: stats.closed, color: "bg-rose-400" },
    ];

    return (
        <section className="mt-12 space-y-5">
            <div>
                <h3 className="text-xl font-semibold text-white">
                    PR Analytics
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                    Understand pull request distribution and merge activity.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[
                    { label: "Draft PRs", value: analytics.draft },
                    { label: "Non-Draft PRs", value: analytics.nonDraft },
                    { label: "Merge Rate", value: `${analytics.mergeRate}%` },
                    {
                        label: "Repositories with PRs",
                        value: analytics.repositories.length,
                    },
                ].map((item) => (
                    <div
                        key={item.label}
                        className="rounded-2xl border border-white/10 bg-slate-900/60 p-5"
                    >
                        <p className="text-sm text-slate-400">{item.label}</p>
                        <p className="mt-3 text-3xl font-semibold text-white">
                            {item.value}
                        </p>
                    </div>
                ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <h4 className="font-semibold text-white">
                    PR Status Distribution
                </h4>

                <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/10">
                    {statusItems.map((item) => (
                        <div
                            key={item.label}
                            className={item.color}
                            style={{
                                width: `${stats.total
                                    ? (item.value / stats.total) * 100
                                    : 0
                                    }%`,
                            }}
                        />
                    ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-5">
                    {statusItems.map((item) => (
                        <div
                            key={item.label}
                            className="flex items-center gap-2 text-sm text-slate-400"
                        >
                            <span
                                className={`h-2.5 w-2.5 rounded-full ${item.color}`}
                            />
                            {item.label}: {item.value}
                        </div>
                    ))}
                </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <h4 className="font-semibold text-white">
                    Repository-wise PR Breakdown
                </h4>

                {analytics.repositories.length === 0 ? (
                    <p className="mt-4 text-sm text-slate-400">
                        No pull requests found across connected repositories.
                    </p>
                ) : (
                    <div className="mt-4 space-y-3">
                        {analytics.repositories.map((repository) => (
                            <div
                                key={repository.repositoryId}
                                className="rounded-xl border border-white/10 p-4"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-medium text-white">
                                        {repository.repositoryName}
                                    </p>
                                    <span className="text-sm text-indigo-300">
                                        {repository.total} PRs
                                    </span>
                                </div>

                                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-400">
                                    <span>Open: {repository.open}</span>
                                    <span>Merged: {repository.merged}</span>
                                    <span>Closed: {repository.closed}</span>
                                    <span>Draft: {repository.draft}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function RepositoryAnalyticsOverview({ analytics, loading, error }) {
    if (loading) {
        return (
            <section className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <p className="text-sm text-gray-400">
                    Loading repository analytics...
                </p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="mt-12 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
                <p className="text-sm text-red-300">{error}</p>
            </section>
        );
    }

    if (!analytics) return null;

    const stats = [
        {
            label: "Total Repositories",
            value: analytics.totalRepositories,
            color: "text-indigo-300",
        },
        {
            label: "Total Stars",
            value: analytics.totalStars,
            color: "text-yellow-300",
        },
        {
            label: "Total Forks",
            value: analytics.totalForks,
            color: "text-cyan-300",
        },
    ];

    const visibilityItems = [
        {
            label: "Public",
            value: analytics.visibilityDistribution.PUBLIC,
            color: "bg-emerald-400",
        },
        {
            label: "Private",
            value: analytics.visibilityDistribution.PRIVATE,
            color: "bg-violet-400",
        },
        {
            label: "Internal",
            value: analytics.visibilityDistribution.INTERNAL,
            color: "bg-amber-400",
        },
    ];

    return (
        <section className="mt-12 space-y-5">
            <div>
                <h3 className="text-xl font-semibold text-white">
                    Repository Analytics
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                    Explore repository statistics and visibility across your workspace.
                </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {stats.map((item) => (
                    <div
                        key={item.label}
                        className="rounded-2xl border border-white/10 bg-slate-900/60 p-5"
                    >
                        <p className="text-sm text-slate-400">
                            {item.label}
                        </p>
                        <p className={`mt-3 text-3xl font-semibold ${item.color}`}>
                            {(item.value ?? 0).toLocaleString("en-IN")}
                        </p>
                    </div>
                ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <h4 className="font-semibold text-white">
                    Repository Visibility
                </h4>

                <div className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/10">
                    {visibilityItems.map((item) => (
                        <div
                            key={item.label}
                            className={item.color}
                            style={{
                                width: `${analytics.totalRepositories
                                    ? (item.value / analytics.totalRepositories) * 100
                                    : 0
                                    }%`,
                            }}
                        />
                    ))}
                </div>

                <div className="mt-4 flex flex-wrap gap-5">
                    {visibilityItems.map((item) => (
                        <div
                            key={item.label}
                            className="flex items-center gap-2 text-sm text-slate-400"
                        >
                            <span className={`h-2.5 w-2.5 rounded-full ${item.color}`} />
                            {item.label}: {item.value}
                        </div>
                    ))}
                </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <h4 className="font-semibold text-white">
                    Most-Starred Repositories
                </h4>

                {analytics.mostStarredRepositories?.length ? (
                    <div className="mt-4 space-y-3">
                        {analytics.mostStarredRepositories.map((repo, index) => (
                            <div
                                key={repo.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-4"
                            >
                                <div className="flex min-w-0 items-center gap-3">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/15 text-sm font-semibold text-indigo-300">
                                        {index + 1}
                                    </span>
                                    <div className="min-w-0">
                                        <a
                                            href={repo.htmlUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-medium text-white transition hover:text-indigo-300"
                                        >
                                            {repo.fullName}
                                        </a>
                                        <p className="mt-1 text-xs text-slate-500">
                                            {repo.visibility} · {repo.defaultBranch || "No default branch"}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex gap-4 text-sm text-slate-400">
                                    <span>★ {repo.stars}</span>
                                    <span>⑂ {repo.forks}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="mt-3 text-sm text-slate-400">
                        No repositories available.
                    </p>
                )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                <h4 className="font-semibold text-white">
                    Repository-wise Statistics
                </h4>

                {analytics.repositories?.length ? (
                    <div className="mt-4 space-y-3">
                        {analytics.repositories.map((repo) => (
                            <div
                                key={repo.id}
                                className="rounded-xl border border-white/10 p-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <a
                                            href={repo.htmlUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="font-medium text-white hover:text-indigo-300"
                                        >
                                            {repo.fullName}
                                        </a>
                                        <p className="mt-1 text-sm text-slate-500">
                                            {repo.description || "No description available"}
                                        </p>
                                    </div>

                                    <span className="rounded-full border border-indigo-400/20 bg-indigo-400/10 px-3 py-1 text-xs text-indigo-300">
                                        {repo.visibility}
                                    </span>
                                </div>

                                <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-400">
                                    <span>★ {repo.stars} Stars</span>
                                    <span>⑂ {repo.forks} Forks</span>
                                    <span>Language: {repo.language || "Unknown"}</span>
                                    <span>Branch: {repo.defaultBranch || "Unknown"}</span>
                                </div>

                                <p className="mt-3 text-xs text-slate-500">
                                    Last synced: {formatDate(repo.lastSyncedAt)}
                                </p>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="mt-3 text-sm text-slate-400">
                        No connected repositories found.
                    </p>
                )}
            </div>
        </section>
    );
}


/* ------------------------------------------------------------------ */
/* Language distribution                                                */
/* ------------------------------------------------------------------ */
function LanguageDistributionOverview({ distribution, loading, error }) {
    if (loading) {
        return (
            <section className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <p className="text-sm text-slate-400">
                    Loading language distribution...
                </p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="mt-12 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
                <p className="text-sm text-red-300">{error}</p>
            </section>
        );
    }

    const languageItems = Object.entries(distribution || {})
        .map(([language, count]) => ({
            language,
            count: Number(count) || 0,
        }))
        .filter((item) => item.count > 0)
        .sort((a, b) => b.count - a.count);

    const total = languageItems.reduce((sum, item) => sum + item.count, 0);

    const colors = [
        "bg-indigo-400",
        "bg-cyan-400",
        "bg-violet-400",
        "bg-emerald-400",
        "bg-amber-400",
        "bg-rose-400",
        "bg-sky-400",
        "bg-fuchsia-400",
    ];

    return (
        <section className="mt-12 space-y-5">
            <div>
                <h3 className="text-xl font-semibold text-white">
                    Language Distribution
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                    Programming languages used across your connected repositories.
                </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
                {languageItems.length > 0 ? (
                    <>
                        <div className="flex h-4 overflow-hidden rounded-full bg-white/10">
                            {languageItems.map((item, index) => (
                                <div
                                    key={item.language}
                                    className={`${colors[index % colors.length]} transition-all duration-500`}
                                    style={{
                                        width: `${(item.count / total) * 100}%`,
                                    }}
                                    title={`${item.language}: ${item.count} repositories`}
                                />
                            ))}
                        </div>

                        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {languageItems.map((item, index) => {
                                const percentage = (item.count / total) * 100;

                                return (
                                    <div
                                        key={item.language}
                                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4"
                                    >
                                        <div className="flex min-w-0 items-center gap-3">
                                            <span
                                                className={`h-3 w-3 shrink-0 rounded-full ${colors[index % colors.length]}`}
                                            />
                                            <span className="truncate text-sm font-medium text-slate-200">
                                                {item.language}
                                            </span>
                                        </div>

                                        <div className="shrink-0 text-right">
                                            <p className="text-sm font-semibold text-white">
                                                {item.count} {item.count === 1 ? "repository" : "repositories"}
                                            </p>
                                            <p className="mt-0.5 text-xs text-slate-400">
                                                {percentage.toFixed(1)}%
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <p className="mt-5 text-xs text-slate-500">
                            Based on {total} connected repositories with language data.
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-slate-400">
                        No language information is available for the connected repositories yet.
                    </p>
                )}
            </div>
        </section>
    );
}

/* ------------------------------------------------------------------ */
/* Pull request dashboard                                               */
/* ------------------------------------------------------------------ */
function PullRequestOverview({
    pullRequests,
    stats,
    loading,
    error,
    partialErrors,
    hasRepositories,
}) {
    const recentPullRequests = useMemo(
        () =>
            [...pullRequests]
                .sort(
                    (a, b) =>
                        new Date(b.updatedAt || 0) -
                        new Date(a.updatedAt || 0)
                )
                .slice(0, 6),
        [pullRequests]
    );

    return (
        <section className="mt-16">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <p className="text-sm font-medium text-indigo-400">
                        GitHub integration
                    </p>
                    <h3 className="mt-1 text-2xl font-bold">
                        Pull Request Overview
                    </h3>
                    <p className="mt-1 text-sm text-slate-400">
                        Track pull requests across your connected repositories.
                    </p>
                </div>

                <Link
                    to="/pull-requests"
                    className="rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-4 py-2 text-sm font-semibold text-indigo-300 transition hover:border-indigo-400 hover:bg-indigo-500/20 hover:text-white"
                >
                    View all pull requests →
                </Link>
            </div>

            {loading ? (
                <div className="mt-6 rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center">
                    <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-400/20 border-t-indigo-400" />
                    <p className="mt-4 text-sm text-slate-400">
                        Fetching pull requests from GitHub...
                    </p>
                </div>
            ) : error ? (
                <div className="mt-6 rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6">
                    <p className="font-medium text-rose-300">
                        Unable to load pull requests
                    </p>
                    <p className="mt-2 text-sm text-slate-400">{error}</p>
                </div>
            ) : !hasRepositories ? (
                <div className="mt-6 rounded-2xl border border-white/10 bg-slate-900/60 p-8 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-500/10 text-2xl text-indigo-300">
                        ↗
                    </div>
                    <h4 className="mt-4 font-semibold">
                        No connected repositories yet
                    </h4>
                    <p className="mx-auto mt-2 max-w-md text-sm text-slate-400">
                        Connect a GitHub repository to start tracking its pull
                        requests directly from your dashboard.
                    </p>
                    <Link
                        to="/repositories"
                        className="mt-5 inline-flex rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-400"
                    >
                        Connect repository
                    </Link>
                </div>
            ) : (
                <>
                    <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <PullRequestStat
                            label="Total PRs"
                            value={stats.total}
                            color="text-indigo-300"
                            icon="↗"
                        />
                        <PullRequestStat
                            label="Open"
                            value={stats.open}
                            color="text-emerald-300"
                            icon="○"
                        />
                        <PullRequestStat
                            label="Merged"
                            value={stats.merged}
                            color="text-violet-300"
                            icon="✓"
                        />
                        <PullRequestStat
                            label="Closed"
                            value={stats.closed}
                            color="text-rose-300"
                            icon="×"
                        />
                    </div>

                    {partialErrors > 0 && (
                        <p className="mt-4 text-xs text-amber-300">
                            Some repositories could not be loaded. The
                            statistics may be incomplete.
                        </p>
                    )}

                    <div className="mt-8">
                        <div className="mb-4 flex items-center justify-between">
                            <h4 className="font-semibold">Recent Pull Requests</h4>
                            <span className="text-xs text-slate-500">
                                Latest 6
                            </span>
                        </div>

                        {recentPullRequests.length === 0 ? (
                            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-8 text-center">
                                <p className="font-medium text-slate-300">
                                    No pull requests found
                                </p>
                                <p className="mt-2 text-sm text-slate-500">
                                    Your connected repositories don't have any
                                    pull requests yet.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60">
                                {recentPullRequests.map((pr, index) => (
                                    <div
                                        key={`${pr.repositoryId}-${pr.number}`}
                                        className={`flex flex-wrap items-center justify-between gap-4 p-5 transition hover:bg-white/[0.03] ${index !== recentPullRequests.length - 1
                                            ? "border-b border-white/10"
                                            : ""
                                            }`}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <a
                                                href={pr.htmlUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="font-medium text-slate-100 transition hover:text-indigo-300"
                                            >
                                                {pr.title}
                                            </a>

                                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                                <span>#{pr.number}</span>
                                                <span>{pr.repositoryName}</span>
                                                <span>by {pr.author || "Unknown"}</span>
                                                <span>
                                                    Updated {formatDate(pr.updatedAt)}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            {pr.isDraft && (
                                                <span className="rounded-full border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                                                    Draft
                                                </span>
                                            )}
                                            <span
                                                className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusStyles[pr.state] ||
                                                    "border-slate-600 bg-slate-800 text-slate-300"
                                                    }`}
                                            >
                                                {pr.state}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}
        </section>
    );
}

/* ------------------------------------------------------------------ */
/* Quick-start cards                                                    */
/* ------------------------------------------------------------------ */
const iconProps = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round",
    strokeLinejoin: "round",
};

const cards = [
    {
        title: "Start a project",
        text: "Set up a shared space for your repo, tasks and discussions.",
        icon: (
            <svg {...iconProps}>
                <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <path d="M12 11v4M10 13h4" />
            </svg>
        ),
    },
    {
        title: "Invite teammates",
        text: "Bring collaborators in and decide who can see what.",
        icon: (
            <svg {...iconProps}>
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
                <path d="M19 8v6M16 11h6" />
            </svg>
        ),
    },
    {
        title: "Connect GitHub",
        text: "Link your repositories so pull requests show up here.",
        icon: (
            <svg {...iconProps}>
                <circle cx="6" cy="6" r="2.5" />
                <circle cx="6" cy="18" r="2.5" />
                <circle cx="18" cy="9" r="2.5" />
                <path d="M6 8.5v7M18 11.5c0 3-4 3-10.5 5.2" />
            </svg>
        ),
    },
];

/* ------------------------------------------------------------------ */
/* Dashboard                                                            */
/* ------------------------------------------------------------------ */
function Dashboard() {
    const { user } = useAuth();
    const name = user?.displayName || "Developer";
    const initial = name.trim().charAt(0).toUpperCase();

    const [workspaces, setWorkspaces] = useState([]);
    const [selectedWorkspaceId, setSelectedWorkspaceId] = useState("");
    const [loadingWorkspaces, setLoadingWorkspaces] = useState(true);
    const [workspaceError, setWorkspaceError] = useState("");

    const [overview, setOverview] = useState(null);
    const [loadingOverview, setLoadingOverview] = useState(false);
    const [overviewError, setOverviewError] = useState("");
    const [syncMonitoring, setSyncMonitoring] = useState(null);
    const [loadingSyncMonitoring, setLoadingSyncMonitoring] = useState(false);
    const [syncMonitoringError, setSyncMonitoringError] = useState("");
    const [refreshingSyncMonitoring, setRefreshingSyncMonitoring] = useState(false);

    const [pullRequests, setPullRequests] = useState([]);
    const [loadingPullRequests, setLoadingPullRequests] = useState(true);
    const [pullRequestError, setPullRequestError] = useState("");
    const [partialErrors, setPartialErrors] = useState(0);
    const [issueAnalytics, setIssueAnalytics] = useState(null);
    const [commitActivities, setCommitActivities] = useState([]);
    const [commitActivityFailures, setCommitActivityFailures] = useState(0);
    const [commitActivityProcessing, setCommitActivityProcessing] = useState(0);
    const [loadingIssueAnalytics, setLoadingIssueAnalytics] = useState(true);
    const [issueAnalyticsError, setIssueAnalyticsError] = useState("");
    const [hasRepositories, setHasRepositories] = useState(false);
    const [repositoryAnalytics, setRepositoryAnalytics] = useState(null);
    const [loadingRepositoryAnalytics, setLoadingRepositoryAnalytics] = useState(true);
    const [repositoryAnalyticsError, setRepositoryAnalyticsError] = useState("");
    const [activityPeriod, setActivityPeriod] = useState("30");
    const [customStart, setCustomStart] = useState("");
    const [customEnd, setCustomEnd] = useState("");
    const defaultWidgets = [
        { id: "issues", label: "Issue Analytics" },
        { id: "pullRequests", label: "Pull Request Analytics" },
        { id: "repositories", label: "Repository Analytics" },
        { id: "languages", label: "Language Distribution" },
        { id: "activity", label: "Activity Trends" },
        { id: "resolution", label: "Resolution Analysis" },
        { id: "pullRequestOverview", label: "Pull Request Overview" },
        { id: "syncMonitoring", label: "Sync Monitoring" },
    ];

    const [widgets, setWidgets] = useState(() => {
        try {
            const saved = localStorage.getItem("devcollab-dashboard-widgets");
            if (!saved) return defaultWidgets;

            const savedWidgets = JSON.parse(saved);
            const existingIds = savedWidgets.map((widget) => widget.id);

            return [
                ...savedWidgets,
                ...defaultWidgets.filter(
                    (widget) => !existingIds.includes(widget.id)
                ),
            ];
        } catch {
            return defaultWidgets;
        }
    });

    const [showWidgetSettings, setShowWidgetSettings] = useState(false);

    useEffect(() => {
        localStorage.setItem(
            "devcollab-dashboard-widgets",
            JSON.stringify(widgets)
        );
    }, [widgets]);

    const moveWidget = (index, direction) => {
        setWidgets((current) => {
            const updated = [...current];
            const target = index + direction;

            if (target < 0 || target >= updated.length) return current;

            [updated[index], updated[target]] = [
                updated[target],
                updated[index],
            ];

            return updated;
        });
    };

    const toggleWidget = (id) => {
        setWidgets((current) =>
            current.map((widget) =>
                widget.id === id
                    ? { ...widget, visible: widget.visible === false }
                    : widget
            )
        );
    };

    const resetWidgets = () => {
        setWidgets(defaultWidgets);
    };

    const today = new Date();
    const todayKey = [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0"),
    ].join("-");

    const dateRange = useMemo(() => {
        if (activityPeriod === "custom") {
            if (!customStart || !customEnd) return null;

            if (
                customStart > customEnd ||
                customEnd > todayKey
            ) {
                return null;
            }

            return { start: customStart, end: customEnd };
        }

        const days = Number(activityPeriod);
        const start = new Date(
            today.getFullYear(),
            today.getMonth(),
            today.getDate() - days + 1
        );

        const startKey = [
            start.getFullYear(),
            String(start.getMonth() + 1).padStart(2, "0"),
            String(start.getDate()).padStart(2, "0"),
        ].join("-");

        return { start: startKey, end: todayKey };
    }, [activityPeriod, customStart, customEnd, todayKey]);

    // Load all workspaces available to the current user.
    useEffect(() => {
        let cancelled = false;

        const loadWorkspaces = async () => {
            setLoadingWorkspaces(true);
            setWorkspaceError("");

            try {
                const response = await fetch("/api/github/workspaces", {
                    credentials: "include",
                });

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load your workspaces."
                    );
                }

                if (cancelled) return;

                const availableWorkspaces = data.workspaces || [];

                setWorkspaces(availableWorkspaces);

                const defaultWorkspace =
                    availableWorkspaces.find(
                        (workspace) => workspace.type === "PERSONAL"
                    ) || availableWorkspaces[0];

                setSelectedWorkspaceId(defaultWorkspace?.id || "");
            } catch (error) {
                if (!cancelled) {
                    setWorkspaceError(
                        error.message || "Unable to load your workspaces."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingWorkspaces(false);
                }
            }
        };

        loadWorkspaces();

        return () => {
            cancelled = true;
        };
    }, []);

    // Load analytics and pull requests for the selected workspace.
    // Load analytics and pull requests for the selected workspace.
    useEffect(() => {
        if (!selectedWorkspaceId) return;

        let cancelled = false;

        const loadOverview = async () => {
            setLoadingOverview(true);
            setOverview(null);
            setOverviewError("");

            try {
                const response = await fetch(
                    `/api/github/workspaces/${selectedWorkspaceId}/dashboard/overview`,
                    { credentials: "include" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load dashboard analytics."
                    );
                }

                if (!cancelled) {
                    setOverview(data.overview);
                }
            } catch (error) {
                if (!cancelled) {
                    setOverview(null);
                    setOverviewError(
                        error.message || "Unable to load dashboard analytics."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingOverview(false);
                }
            }
        };
        const loadIssueAnalytics = async () => {
            setLoadingIssueAnalytics(true);
            setIssueAnalytics(null);
            setIssueAnalyticsError("");

            try {
                const response = await fetch(
                    `/api/github/workspaces/${selectedWorkspaceId}/dashboard/issues`,
                    { credentials: "include" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load issue analytics."
                    );
                }

                if (!cancelled) {
                    setIssueAnalytics(data.analytics);
                }
            } catch (error) {
                if (!cancelled) {
                    setIssueAnalyticsError(
                        error.message || "Unable to load issue analytics."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingIssueAnalytics(false);
                }
            }
        };
        const loadRepositoryAnalytics = async () => {
            setLoadingRepositoryAnalytics(true);
            setRepositoryAnalytics(null);
            setRepositoryAnalyticsError("");

            try {
                const response = await fetch(
                    `/api/github/workspaces/${selectedWorkspaceId}/dashboard/repositories`,
                    { credentials: "include" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load repository analytics."
                    );
                }

                if (!cancelled) {
                    setRepositoryAnalytics(data.analytics);
                }
            } catch (error) {
                if (!cancelled) {
                    setRepositoryAnalyticsError(
                        error.message || "Unable to load repository analytics."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingRepositoryAnalytics(false);
                }
            }
        };


        const loadPullRequests = async () => {
            setLoadingPullRequests(true);
            setPullRequestError("");
            setPullRequests([]);
            setPartialErrors(0);
            setHasRepositories(false);

            setCommitActivities([]);
            setCommitActivityFailures(0);
            setCommitActivityProcessing(0);

            try {
                const response = await fetch(
                    `/api/github/workspaces/${selectedWorkspaceId}/repositories`,
                    { credentials: "include" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load connected repositories."
                    );
                }

                const repositories = data.repositories || [];

                if (cancelled) return;

                setHasRepositories(repositories.length > 0);

                if (repositories.length === 0) return;

                const repositoryResults = await Promise.all(
                    repositories.map(async (repository) => {
                        const [prResult, activityResult] =
                            await Promise.allSettled([
                                (async () => {
                                    const prResponse = await fetch(
                                        `/api/github/repositories/${repository.id}/pull-requests`,
                                        { credentials: "include" }
                                    );

                                    const prData = await prResponse.json();

                                    if (!prResponse.ok || !prData.success) {
                                        throw new Error(
                                            prData.message ||
                                            `Unable to load PRs for ${repository.fullName}.`
                                        );
                                    }

                                    return (prData.pullRequests || []).map((pr) => ({
                                        ...pr,
                                        repositoryId: repository.id,
                                        repositoryName: repository.fullName,
                                    }));
                                })(),

                                (async () => {
                                    const activityResponse = await fetch(
                                        `/api/github/repositories/${repository.id}/activity-graph`,
                                        { credentials: "include" }
                                    );

                                    const activityData =
                                        await activityResponse.json();

                                    if (activityResponse.status === 202) {
                                        return {
                                            processing: true,
                                            activity: null,
                                        };
                                    }

                                    if (
                                        !activityResponse.ok ||
                                        !activityData.success
                                    ) {
                                        throw new Error(
                                            activityData.message ||
                                            `Unable to load commit activity for ${repository.fullName}.`
                                        );
                                    }

                                    return {
                                        processing: false,
                                        activity: {
                                            repositoryId: repository.id,
                                            repositoryName: repository.fullName,
                                            activity: activityData.activity,
                                        },
                                    };
                                })(),
                            ]);

                        return {
                            repository,
                            prResult,
                            activityResult,
                        };
                    })
                );

                if (cancelled) return;

                const successfulPullRequests = [];
                const successfulCommitActivities = [];

                let failedPullRequests = 0;
                let failedCommitActivities = 0;
                let processingCommitActivities = 0;

                repositoryResults.forEach(
                    ({ prResult, activityResult }) => {
                        if (prResult.status === "fulfilled") {
                            successfulPullRequests.push(...prResult.value);
                        } else {
                            failedPullRequests += 1;
                        }

                        if (activityResult.status === "fulfilled") {
                            const result = activityResult.value;

                            if (result.processing) {
                                processingCommitActivities += 1;
                            } else if (result.activity) {
                                successfulCommitActivities.push(
                                    result.activity
                                );
                            }
                        } else {
                            failedCommitActivities += 1;
                        }
                    }
                );

                setPullRequests(successfulPullRequests);
                setPartialErrors(failedPullRequests);

                setCommitActivities(successfulCommitActivities);
                setCommitActivityFailures(failedCommitActivities);
                setCommitActivityProcessing(processingCommitActivities);
            } catch (error) {
                if (!cancelled) {
                    setPullRequestError(
                        error.message || "Unable to load pull requests."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingPullRequests(false);
                }
            }
        };


        loadOverview();
        loadPullRequests();
        loadIssueAnalytics();
        loadRepositoryAnalytics();

        return () => {
            cancelled = true;
        };
    }, [selectedWorkspaceId]);
    useEffect(() => {
        if (!selectedWorkspaceId) return;

        let cancelled = false;

        const loadSyncMonitoring = async () => {
            setLoadingSyncMonitoring(true);
            setSyncMonitoringError("");

            try {
                const response = await fetch(
                    `/api/github/workspaces/${selectedWorkspaceId}/sync-status`,
                    { credentials: "include" }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Unable to load sync monitoring."
                    );
                }

                if (!cancelled) {
                    setSyncMonitoring(data.monitoring);
                }
            } catch (error) {
                if (!cancelled) {
                    setSyncMonitoringError(
                        error.message || "Unable to load sync monitoring."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoadingSyncMonitoring(false);
                }
            }
        };

        loadSyncMonitoring();

        return () => {
            cancelled = true;
        };
    }, [selectedWorkspaceId]);
    const refreshSyncMonitoring = async () => {
        if (!selectedWorkspaceId) return;

        setRefreshingSyncMonitoring(true);
        setSyncMonitoringError("");

        try {
            const response = await fetch(
                `/api/github/workspaces/${selectedWorkspaceId}/sync-status`,
                { credentials: "include" }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Unable to refresh sync monitoring."
                );
            }

            setSyncMonitoring(data.monitoring);
        } catch (error) {
            setSyncMonitoringError(
                error.message || "Unable to refresh sync monitoring."
            );
        } finally {
            setRefreshingSyncMonitoring(false);
        }
    };

    const filteredPullRequests = useMemo(() => {
        if (!dateRange) return [];

        return pullRequests.filter((pr) => {
            if (!pr.createdAt) return false;

            const createdDate = new Date(pr.createdAt);

            if (Number.isNaN(createdDate.getTime())) return false;

            const dateKey = [
                createdDate.getFullYear(),
                String(createdDate.getMonth() + 1).padStart(2, "0"),
                String(createdDate.getDate()).padStart(2, "0"),
            ].join("-");

            return (
                dateKey >= dateRange.start &&
                dateKey <= dateRange.end
            );
        });
    }, [pullRequests, dateRange]);

    const stats = useMemo(() => {
        return filteredPullRequests.reduce(
            (result, pr) => {
                result.total += 1;

                if (pr.state === "OPEN") result.open += 1;
                if (pr.state === "MERGED") result.merged += 1;
                if (pr.state === "CLOSED") result.closed += 1;

                return result;
            },
            { total: 0, open: 0, merged: 0, closed: 0 }
        );
    }, [filteredPullRequests]);

    const prAnalytics = useMemo(() => {
        const draft = filteredPullRequests.filter(
            (pr) => pr.isDraft
        ).length;

        const merged = filteredPullRequests.filter(
            (pr) => pr.state === "MERGED"
        ).length;

        const completed = filteredPullRequests.filter(
            (pr) => pr.state === "MERGED" || pr.state === "CLOSED"
        ).length;

        const repositories = Object.values(
            filteredPullRequests.reduce((result, pr) => {
                if (!result[pr.repositoryId]) {
                    result[pr.repositoryId] = {
                        repositoryId: pr.repositoryId,
                        repositoryName: pr.repositoryName,
                        total: 0,
                        open: 0,
                        merged: 0,
                        closed: 0,
                        draft: 0,
                    };
                }

                const repository = result[pr.repositoryId];

                repository.total += 1;

                if (pr.state === "OPEN") repository.open += 1;
                if (pr.state === "MERGED") repository.merged += 1;
                if (pr.state === "CLOSED") repository.closed += 1;
                if (pr.isDraft) repository.draft += 1;

                return result;
            }, {})
        ).sort((a, b) => b.total - a.total);

        return {
            draft,
            nonDraft: filteredPullRequests.length - draft,
            mergeRate: completed
                ? Math.round((merged / completed) * 100)
                : 0,
            repositories,
        };
    }, [filteredPullRequests]);

    return (
        <main className="relative min-h-screen overflow-hidden bg-slate-950 px-6 py-8 text-white sm:px-10">
            <style>{styles}</style>

            {/* Ambient background */}
            <div className="pointer-events-none absolute inset-0">
                <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-600/20 blur-3xl" />
                <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-violet-600/15 blur-3xl" />

                {/* Perspective grid floor */}
                <div
                    className="absolute inset-x-0 bottom-0 h-[55%]"
                    style={{
                        perspective: "500px",
                        maskImage:
                            "linear-gradient(to top, black 15%, transparent 95%)",
                        WebkitMaskImage:
                            "linear-gradient(to top, black 15%, transparent 95%)",
                    }}
                >
                    <div
                        className="dc-grid absolute -inset-x-1/2 bottom-0 h-[200%] origin-bottom"
                        style={{
                            transform: "rotateX(62deg)",
                            backgroundSize: "56px 56px",
                            backgroundImage:
                                "linear-gradient(to right, rgba(129,140,248,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(129,140,248,0.22) 1px, transparent 1px)",
                        }}
                    />
                </div>
            </div>

            <div className="relative mx-auto max-w-6xl">
                {/* Header */}
                <header
                    className="dc-rise flex flex-wrap items-center justify-between gap-4"
                    style={{ animationDelay: "0.05s" }}
                >
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 font-mono text-sm font-bold shadow-lg shadow-indigo-500/30">
                            DC
                        </div>
                        <div>
                            <h1 className="text-lg font-bold leading-tight tracking-tight">
                                DevCollab
                            </h1>
                            <p className="text-xs text-slate-400">
                                Developer Collaboration Platform
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            to="/issues"
                            className="rounded-lg border border-slate-700 bg-slate-900/60 px-4 py-2 text-sm font-medium text-slate-200 backdrop-blur transition hover:-translate-y-0.5 hover:border-indigo-400 hover:text-white"
                        >
                            Issues
                        </Link>

                        <Link
                            to="/pull-requests"
                            className="rounded-lg border border-indigo-400/30 bg-indigo-500/10 px-4 py-2 text-sm font-medium text-indigo-200 transition hover:-translate-y-0.5 hover:border-indigo-400 hover:text-white"
                        >
                            Pull Requests
                        </Link>

                        <Link
                            to="/repositories"
                            className="rounded-lg border border-slate-700 bg-slate-900/60 px-4 py-2 text-sm font-medium text-slate-200 backdrop-blur transition hover:-translate-y-0.5 hover:border-indigo-400 hover:text-white"
                        >
                            Repositories
                        </Link>

                        <Link
                            to="/saved-issues"
                            className="rounded-lg border border-slate-700 bg-slate-900/60 px-4 py-2 text-sm font-medium text-slate-200 backdrop-blur transition hover:-translate-y-0.5 hover:border-indigo-400 hover:text-white"
                        >
                            Saved Issues
                        </Link>

                        <Link
                            to="/settings"
                            className="rounded-lg border border-slate-700 bg-slate-900/60 px-4 py-2 text-sm font-medium text-slate-200 backdrop-blur transition hover:-translate-y-0.5 hover:border-indigo-400 hover:text-white"
                        >
                            Account Settings
                        </Link>

                        <div
                            className="flex h-10 w-10 items-center justify-center rounded-full border border-indigo-400/40 bg-indigo-500/20 text-sm font-semibold text-indigo-100"
                            title={name}
                        >
                            {initial}
                        </div>
                    </div>
                </header>

                {/* Hero */}
                <section className="mt-14 grid items-center gap-10 lg:mt-20 lg:grid-cols-2">
                    <div>
                        <p
                            className="dc-rise text-sm font-medium text-indigo-400"
                            style={{ animationDelay: "0.15s" }}
                        >
                            Your workspace
                        </p>

                        <h2
                            className="dc-rise mt-3 text-4xl font-bold leading-tight tracking-tight sm:text-5xl"
                            style={{ animationDelay: "0.25s" }}
                        >
                            Welcome back,{" "}
                            <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-indigo-400 bg-clip-text text-transparent">
                                {name}
                            </span>
                            .
                        </h2>

                        <p
                            className="dc-rise mt-5 max-w-md text-base leading-relaxed text-slate-400"
                            style={{ animationDelay: "0.35s" }}
                        >
                            Your workspace at a glance. Track your repositories,
                            issues, and pull requests in one place.
                        </p>

                        {/* Workspace selector */}
                        <div className="dc-rise mt-6 max-w-md" style={{ animationDelay: "0.4s" }}>
                            <label
                                htmlFor="dashboard-workspace"
                                className="mb-2 block text-sm font-medium text-slate-300"
                            >
                                Active workspace
                            </label>

                            <select
                                id="dashboard-workspace"
                                value={selectedWorkspaceId}
                                onChange={(event) =>
                                    setSelectedWorkspaceId(event.target.value)
                                }
                                disabled={loadingWorkspaces || workspaces.length === 0}
                                className="w-full rounded-xl border border-slate-700 bg-slate-900/80 px-4 py-3 text-sm text-white outline-none transition focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {loadingWorkspaces ? (
                                    <option value="">Loading workspaces...</option>
                                ) : workspaces.length === 0 ? (
                                    <option value="">No workspaces available</option>
                                ) : (
                                    workspaces.map((workspace) => (
                                        <option
                                            key={workspace.id}
                                            value={workspace.id}
                                            className="bg-slate-900"
                                        >
                                            {workspace.name} (
                                            {workspace.type === "PERSONAL"
                                                ? "Personal"
                                                : workspace.role || "Team"}
                                            )
                                        </option>
                                    ))
                                )}
                            </select>

                            {workspaceError && (
                                <p className="mt-2 text-sm text-rose-300">
                                    {workspaceError}
                                </p>
                            )}
                        </div>

                        <div
                            className="dc-rise mt-8 flex flex-wrap gap-3"
                            style={{ animationDelay: "0.45s" }}
                        >
                            <Link
                                to="/repositories"
                                className="rounded-lg bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:-translate-y-0.5 hover:bg-indigo-400"
                            >
                                Explore repositories
                            </Link>
                            <Link
                                to="/settings"
                                className="rounded-lg border border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800/60"
                            >
                                Edit your profile
                            </Link>
                        </div>
                    </div>

                    <div
                        className="dc-rise mx-auto w-full max-w-[440px] rounded-2xl border border-white/10 bg-slate-900/70 p-6 shadow-2xl shadow-black/30 backdrop-blur"
                        style={{ animationDelay: "0.35s" }}
                    >
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900">
                                <svg
                                    viewBox="0 0 16 16"
                                    fill="currentColor"
                                    className="h-6 w-6"
                                    aria-hidden="true"
                                >
                                    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
                                </svg>
                            </div>
                            <div>
                                <h3 className="text-base font-semibold">
                                    GitHub connected
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Live repository data
                                </p>
                            </div>
                            <span className="ml-auto h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-lg shadow-emerald-400/40" />
                        </div>

                        <p className="mt-6 text-sm leading-relaxed text-slate-400">
                            Your connected repositories are synced with GitHub.
                            Pull request activity and statistics are available
                            below.
                        </p>

                        <Link
                            to="/repositories"
                            className="mt-6 inline-flex items-center gap-2 border-t border-white/10 pt-5 text-sm font-semibold text-indigo-300 transition hover:text-white"
                        >
                            Manage connected repositories →
                        </Link>
                    </div>
                </section>

                <div className="mt-12 flex justify-end">
                    <button
                        type="button"
                        onClick={() => setShowWidgetSettings((current) => !current)}
                        className="rounded-xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-indigo-400/40 hover:text-white"
                    >
                        {showWidgetSettings ? "Close Dashboard Settings" : "Customize Dashboard"}
                    </button>
                </div>

                {showWidgetSettings && (
                    <section className="mt-4 rounded-2xl border border-white/10 bg-slate-900/70 p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-semibold">Customize Widgets</h3>
                                <p className="mt-1 text-sm text-slate-400">
                                    Choose which analytics sections to display and arrange their order.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={resetWidgets}
                                className="rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition hover:border-indigo-400/40 hover:text-white"
                            >
                                Reset Layout
                            </button>
                        </div>

                        <div className="space-y-2">
                            {widgets.map((widget, index) => (
                                <div
                                    key={widget.id}
                                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/50 p-3"
                                >
                                    <label className="flex items-center gap-3 text-sm text-slate-200">
                                        <input
                                            type="checkbox"
                                            checked={widget.visible !== false}
                                            onChange={() => toggleWidget(widget.id)}
                                            className="h-4 w-4 accent-indigo-500"
                                        />
                                        {widget.label}
                                    </label>

                                    <div className="flex gap-2">
                                        <button
                                            type="button"
                                            disabled={index === 0}
                                            onClick={() => moveWidget(index, -1)}
                                            className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-300 disabled:opacity-30"
                                        >
                                            ↑
                                        </button>
                                        <button
                                            type="button"
                                            disabled={index === widgets.length - 1}
                                            onClick={() => moveWidget(index, 1)}
                                            className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-slate-300 disabled:opacity-30"
                                        >
                                            ↓
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Dashboard overview */}
                <section className="mt-16">
                    <div className="mb-6">
                        <p className="text-sm font-medium text-indigo-400">
                            Workspace analytics
                        </p>
                        <h3 className="mt-1 text-2xl font-bold">
                            Dashboard Overview
                        </h3>
                        <p className="mt-1 text-sm text-slate-400">
                            A summary of repositories and collaboration activity
                            in your selected workspace.
                        </p>
                    </div>

                    {loadingOverview || loadingWorkspaces ? (
                        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center">
                            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-indigo-400/20 border-t-indigo-400" />
                            <p className="mt-4 text-sm text-slate-400">
                                Loading workspace analytics...
                            </p>
                        </div>
                    ) : workspaceError || overviewError ? (
                        <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6">
                            <p className="font-medium text-rose-300">
                                Unable to load dashboard overview
                            </p>
                            <p className="mt-2 text-sm text-slate-400">
                                {workspaceError || overviewError}
                            </p>
                        </div>
                    ) : !selectedWorkspaceId ? (
                        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-8 text-center">
                            <p className="font-medium text-slate-300">
                                No workspace available
                            </p>
                            <p className="mt-2 text-sm text-slate-400">
                                Create or join a workspace to view its analytics.
                            </p>
                        </div>
                    ) : overview ? (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                            <OverviewStat
                                label="Total Repositories"
                                value={overview.totalRepositories}
                                color="text-indigo-300"
                                icon="▤"
                            />
                            <OverviewStat
                                label="Open Issues"
                                value={overview.openIssues}
                                color="text-emerald-300"
                                icon="○"
                            />
                            <OverviewStat
                                label="Open Pull Requests"
                                value={overview.openPullRequests}
                                color="text-violet-300"
                                icon="↗"
                            />
                            <OverviewStat
                                label="Contributors"
                                value={overview.totalContributors}
                                color="text-sky-300"
                                icon="♙"
                            />
                        </div>
                    ) : null}
                </section>
                {widgets.map((widget) => {
                    if (widget.visible === false) return null;

                    switch (widget.id) {
                        case "issues":
                            return (
                                <IssueAnalyticsOverview
                                    key={widget.id}
                                    analytics={issueAnalytics}
                                    loading={loadingIssueAnalytics}
                                    error={issueAnalyticsError}
                                    dateRange={dateRange}
                                />
                            );

                        case "pullRequests":
                            return (
                                <PRAnalyticsOverview
                                    key={widget.id}
                                    analytics={prAnalytics}
                                    stats={stats}
                                />
                            );

                        case "repositories":
                            return (
                                <RepositoryAnalyticsOverview
                                    key={widget.id}
                                    analytics={repositoryAnalytics}
                                    loading={loadingRepositoryAnalytics || loadingWorkspaces}
                                    error={repositoryAnalyticsError || workspaceError}
                                />
                            );

                        case "languages":
                            return (
                                <LanguageDistributionOverview
                                    key={widget.id}
                                    distribution={repositoryAnalytics?.languageDistribution}
                                    loading={loadingRepositoryAnalytics || loadingWorkspaces}
                                    error={repositoryAnalyticsError || workspaceError}
                                />
                            );

                        case "activity":
                            return (
                                <ActivityTrends
                                    key={widget.id}
                                    issueAnalytics={issueAnalytics}
                                    issueAnalyticsError={issueAnalyticsError || ""}
                                    pullRequests={pullRequests}
                                    commitActivities={commitActivities}
                                    loading={
                                        loadingIssueAnalytics ||
                                        loadingPullRequests ||
                                        loadingWorkspaces
                                    }
                                    pullRequestError={pullRequestError}
                                    partialPullRequestErrors={partialErrors}
                                    commitActivityFailures={commitActivityFailures}
                                    commitActivityProcessing={commitActivityProcessing}
                                    activityPeriod={activityPeriod}
                                    setActivityPeriod={setActivityPeriod}
                                    customStart={customStart}
                                    setCustomStart={setCustomStart}
                                    customEnd={customEnd}
                                    setCustomEnd={setCustomEnd}
                                    dateRange={dateRange}
                                />
                            );

                        case "resolution":
                            return (
                                <ResolutionAnalysis
                                    key={widget.id}
                                    issueAnalytics={issueAnalytics}
                                    pullRequests={pullRequests}
                                    dateRange={dateRange}
                                    loading={loadingIssueAnalytics || loadingPullRequests}
                                    issueError={issueAnalyticsError}
                                    pullRequestError={pullRequestError}
                                    partialIssueErrors={issueAnalytics?.failedCount || 0}
                                    partialPullRequestErrors={partialErrors}
                                />
                            );

                        case "pullRequestOverview":
                            return (
                                <PullRequestOverview
                                    key={widget.id}
                                    pullRequests={pullRequests}
                                    stats={stats}
                                    loading={loadingPullRequests || loadingWorkspaces}
                                    error={pullRequestError || workspaceError}
                                    partialErrors={partialErrors}
                                    hasRepositories={hasRepositories}
                                />
                            );


                        case "syncMonitoring":
                            return (
                                <section
                                    key={widget.id}
                                    className="mt-8 rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-xl sm:p-7"
                                >
                                    {/* Header */}
                                    <div className="flex flex-col justify-between gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
                                        <div>
                                            <div className="flex items-center gap-3">
                                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-300">
                                                    <span className="text-xl">↻</span>
                                                </div>
                                                <div>
                                                    <h2 className="text-xl font-bold tracking-tight text-white">
                                                        Sync Monitoring
                                                    </h2>
                                                    <p className="mt-1 text-sm text-slate-400">
                                                        Repository synchronization and webhook health
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={refreshSyncMonitoring}
                                            disabled={refreshingSyncMonitoring || loadingSyncMonitoring}
                                            className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-400/30 bg-indigo-500/10 px-5 py-2.5 text-sm font-semibold text-indigo-300 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <span>{refreshingSyncMonitoring ? "↻" : "⟳"}</span>
                                            {refreshingSyncMonitoring ? "Refreshing..." : "Refresh Status"}
                                        </button>
                                    </div>

                                    {loadingSyncMonitoring && !syncMonitoring ? (
                                        <p className="py-12 text-center text-sm text-slate-400">
                                            Loading sync monitoring...
                                        </p>
                                    ) : syncMonitoringError ? (
                                        <p className="mt-6 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
                                            {syncMonitoringError}
                                        </p>
                                    ) : syncMonitoring ? (
                                        <div className="mt-7 space-y-9">

                                            {/* Delivery Summary */}
                                            <div>
                                                <div className="mb-4">
                                                    <h3 className="text-base font-semibold text-white">
                                                        Webhook Overview
                                                    </h3>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        Counts from the 20 most recent installation-scoped deliveries
                                                    </p>
                                                </div>

                                                <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                                                    {[
                                                        {
                                                            label: "Recent Deliveries",
                                                            value: syncMonitoring.webhookDeliveries.summary.total,
                                                            color: "text-white",
                                                            accent: "border-white/10",
                                                        },
                                                        {
                                                            label: "Received",
                                                            value: syncMonitoring.webhookDeliveries.summary.received,
                                                            color: "text-amber-300",
                                                            accent: "border-amber-400/20",
                                                        },
                                                        {
                                                            label: "Processed",
                                                            value: syncMonitoring.webhookDeliveries.summary.processed,
                                                            color: "text-emerald-300",
                                                            accent: "border-emerald-400/20",
                                                        },
                                                        {
                                                            label: "Failed",
                                                            value: syncMonitoring.webhookDeliveries.summary.failed,
                                                            color: "text-red-300",
                                                            accent: "border-red-400/20",
                                                        },
                                                    ].map((item) => (
                                                        <div
                                                            key={item.label}
                                                            className={`rounded-2xl border ${item.accent} bg-slate-950/60 p-5 transition hover:bg-slate-950/90`}
                                                        >
                                                            <p className="text-xs font-medium text-slate-400">
                                                                {item.label}
                                                            </p>
                                                            <p className={`mt-3 text-3xl font-bold tracking-tight ${item.color}`}>
                                                                {item.value}
                                                            </p>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Repository Status */}
                                            <div>
                                                <div className="mb-4">
                                                    <h3 className="text-base font-semibold text-white">
                                                        Repository Sync Status
                                                    </h3>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        Latest successfully processed webhook event for each repository
                                                    </p>
                                                </div>

                                                {syncMonitoring.repositories.length === 0 ? (
                                                    <div className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 p-8 text-center">
                                                        <p className="text-sm text-slate-400">
                                                            No repositories connected to this workspace.
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="grid gap-4 md:grid-cols-2">
                                                        {syncMonitoring.repositories.map((repository) => (
                                                            <div
                                                                key={repository.id}
                                                                className="rounded-2xl border border-white/10 bg-slate-950/50 p-5 transition hover:border-indigo-400/30"
                                                            >
                                                                <div className="flex flex-wrap items-start justify-between gap-3">
                                                                    <div className="min-w-0">
                                                                        <p className="break-all text-sm font-semibold text-white">
                                                                            {repository.fullName}
                                                                        </p>
                                                                        <p className="mt-2 text-xs text-slate-500">
                                                                            Last event processed
                                                                        </p>
                                                                        <p className="mt-1 text-sm text-slate-300">
                                                                            {repository.lastSyncedAt
                                                                                ? new Date(repository.lastSyncedAt).toLocaleString()
                                                                                : "No webhook activity yet"}
                                                                        </p>
                                                                    </div>

                                                                    <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${repository.lastSyncedAt
                                                                        ? "bg-emerald-500/10 text-emerald-300"
                                                                        : "bg-amber-500/10 text-amber-300"
                                                                        }`}>
                                                                        {repository.lastSyncedAt
                                                                            ? "Updated"
                                                                            : "Awaiting Event"}
                                                                    </span>
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Recent Deliveries */}
                                            <div>
                                                <div className="mb-4">
                                                    <h3 className="text-base font-semibold text-white">
                                                        Recent Webhook Deliveries
                                                    </h3>
                                                    <p className="mt-1 text-xs text-slate-500">
                                                        Installation-scoped records; these may include other repositories under the same installation.
                                                    </p>
                                                </div>

                                                {syncMonitoring.webhookDeliveries.recent.length === 0 ? (
                                                    <div className="rounded-2xl border border-dashed border-white/10 bg-slate-950/40 px-5 py-10 text-center">
                                                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-800 text-xl text-slate-400">
                                                            ↻
                                                        </div>
                                                        <p className="text-sm font-medium text-slate-300">
                                                            No webhook deliveries yet
                                                        </p>
                                                        <p className="mt-1 text-xs text-slate-500">
                                                            Delivery activity will appear here when GitHub sends events.
                                                        </p>
                                                    </div>
                                                ) : (
                                                    <div className="space-y-3">
                                                        {syncMonitoring.webhookDeliveries.recent.map((delivery) => (
                                                            <div
                                                                key={delivery.githubDeliveryId}
                                                                className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4"
                                                            >
                                                                <div>
                                                                    <p className="text-sm font-semibold text-white">
                                                                        {delivery.eventType}
                                                                    </p>
                                                                    <p className="mt-1 text-xs text-slate-500">
                                                                        {new Date(delivery.receivedAt).toLocaleString()}
                                                                    </p>
                                                                </div>

                                                                <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${delivery.status === "PROCESSED"
                                                                    ? "bg-emerald-500/10 text-emerald-300"
                                                                    : delivery.status === "FAILED"
                                                                        ? "bg-red-500/10 text-red-300"
                                                                        : "bg-amber-500/10 text-amber-300"
                                                                    }`}>
                                                                    {delivery.status}
                                                                </span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ) : null}
                                </section>
                            );

                        default:
                            return null;
                    }
                })}
                {/* Quick start */}
                <section className="mt-16 pb-10 lg:mt-20">
                    <h3
                        className="dc-rise text-lg font-semibold"
                        style={{ animationDelay: "0.6s" }}
                    >
                        Get set up
                    </h3>

                    <div
                        className="dc-rise mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3"
                        style={{ animationDelay: "0.7s" }}
                    >
                        {cards.map((card) => (
                            <TiltCard key={card.title}>
                                <div className="flex items-start justify-between">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 transition duration-300 group-hover:scale-110 group-hover:bg-indigo-500/25">
                                        {card.icon}
                                    </div>
                                    <span className="rounded-full border border-slate-700 px-2.5 py-0.5 text-xs text-slate-400">
                                        Coming soon
                                    </span>
                                </div>
                                <h4 className="mt-5 text-base font-semibold">
                                    {card.title}
                                </h4>
                                <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
                                    {card.text}
                                </p>
                            </TiltCard>
                        ))}
                    </div>
                </section>
            </div>
        </main>
    );
}

export default Dashboard;
