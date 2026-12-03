
function formatDuration(hours) {
    if (!Number.isFinite(hours) || hours < 0) return "Unavailable";

    if (hours < 24) {
        return `${Math.round(hours)} hours`;
    }

    return `${(hours / 24).toFixed(1)} days`;
}

function isWithinRange(date, dateRange) {
    if (!date || !dateRange) return false;

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) return false;

    const dateKey = [
        parsedDate.getFullYear(),
        String(parsedDate.getMonth() + 1).padStart(2, "0"),
        String(parsedDate.getDate()).padStart(2, "0"),
    ].join("-");

    return dateKey >= dateRange.start && dateKey <= dateRange.end;
}

function getAverageDuration(records, endDateKey) {
    const durations = records
        .filter((record) => record.createdAt && record[endDateKey])
        .map((record) => {
            const start = new Date(record.createdAt).getTime();
            const end = new Date(record[endDateKey]).getTime();

            return (end - start) / (1000 * 60 * 60);
        })
        .filter((hours) => Number.isFinite(hours) && hours >= 0);

    if (!durations.length) return null;

    return durations.reduce((sum, hours) => sum + hours, 0) /
        durations.length;
}

function ResolutionMetric({ label, value, description }) {
    return (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <p className="text-sm text-gray-400">{label}</p>
            <p className="mt-3 text-3xl font-semibold text-white">{value}</p>
            <p className="mt-2 text-xs text-gray-500">{description}</p>
        </div>
    );
}

export default function ResolutionAnalysis({
    issueAnalytics,
    pullRequests = [],
    dateRange,
    loading = false,
    issueError = "",
    pullRequestError = "",
    partialIssueErrors = 0,
    partialPullRequestErrors = 0,
}) {
    if (loading) {
        return (
            <section className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <p className="text-sm text-gray-400">
                    Loading resolution analysis...
                </p>
            </section>
        );
    }

    if (issueError && pullRequestError) {
        return (
            <section className="mt-12 rounded-2xl border border-red-400/20 bg-red-400/5 p-6">
                <p className="text-sm text-red-300">
                    Unable to load resolution analysis.
                </p>
            </section>
        );
    }

    const issueRecords = issueAnalytics?.issueResolutionRecords || [];

    // Issues created during the selected period.
    const periodIssues = issueRecords.filter((issue) =>
        isWithinRange(issue.createdAt, dateRange)
    );

    const closedIssueRecords = periodIssues.filter(
        (issue) => issue.state === "closed" && issue.closedAt
    );

    const totalIssueCount = periodIssues.length;
    const closedIssueCount = closedIssueRecords.length;

    // PRs merged or closed during the selected period.
    const mergedPRs = pullRequests.filter(
        (pr) =>
            pr.state === "MERGED" &&
            isWithinRange(pr.mergedAt, dateRange)
    );

    const closedPRs = pullRequests.filter(
        (pr) =>
            pr.state === "CLOSED" &&
            isWithinRange(pr.closedAt, dateRange)
    );

    const completedPRs = mergedPRs.length + closedPRs.length;

    const issueResolutionRate = totalIssueCount > 0
        ? (closedIssueCount / totalIssueCount) * 100
        : null;

    const prMergeRate = completedPRs > 0
        ? (mergedPRs.length / completedPRs) * 100
        : null;

    const averageIssueResolution = getAverageDuration(
        closedIssueRecords,
        "closedAt"
    );

    const averagePRMerge = getAverageDuration(
        mergedPRs,
        "mergedAt"
    );

    const metrics = [
        {
            label: "Issue Resolution Rate",
            value: issueResolutionRate === null
                ? "Unavailable"
                : `${issueResolutionRate.toFixed(1)}%`,
            description: `${closedIssueCount} closed out of ${totalIssueCount} issues created in this period`,
        },
        {
            label: "Average Issue Resolution",
            value: averageIssueResolution === null
                ? "N/A"
                : formatDuration(averageIssueResolution),
            description: closedIssueRecords.length
                ? "Based on issues created in this period and subsequently closed"
                : "No matching closed issues with valid timestamps",
        },
        {
            label: "PR Merge Rate",
            value: prMergeRate === null
                ? "Unavailable"
                : `${prMergeRate.toFixed(1)}%`,
            description: `${mergedPRs.length} merged out of ${completedPRs} PRs completed in this period`,
        },
        {
            label: "Average PR Merge Time",
            value: averagePRMerge === null
                ? "Unavailable"
                : formatDuration(averagePRMerge),
            description: "Based on PRs merged during the selected period",
        },
    ];

    return (
        <section className="mt-12 space-y-5">
            <div>
                <h2 className="text-xl font-semibold text-white">
                    Resolution Analysis
                </h2>
                <p className="mt-1 text-sm text-gray-400">
                    Issue resolution is based on creation dates. PR metrics are based on completion dates in the selected period.
                </p>
            </div>

            {(issueError || pullRequestError ||
                partialIssueErrors > 0 ||
                partialPullRequestErrors > 0) && (
                <div className="rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-3 text-sm text-yellow-300">
                    Some repository data could not be loaded. These metrics
                    represent only successfully fetched repositories.
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map((metric) => (
                    <ResolutionMetric key={metric.label} {...metric} />
                ))}
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
                <h3 className="font-semibold text-white">
                    How these metrics are calculated
                </h3>

                <div className="mt-3 space-y-2 text-sm text-gray-400">
                    <p>
                        Issue resolution rate = Closed issues created during the selected period / Total issues created during that period.
                    </p>
                    <p>
                        Average issue resolution = Average time between issue creation and closure for those issues.
                    </p>
                    <p>
                        PR merge rate = PRs merged during the period / (PRs merged + PRs closed unmerged during the period).
                    </p>
                    <p>
                        Average PR merge time = Average time between PR creation and merge for PRs merged during the period.
                    </p>
                </div>
            </div>
        </section>
    );
}
