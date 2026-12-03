
import { useMemo } from "react";

const ACTIVITY_TYPES = [
    { key: "commits", label: "Commits", color: "bg-violet-400" },
    { key: "issuesOpened", label: "Issues opened", color: "bg-sky-400" },
    { key: "issuesClosed", label: "Issues closed", color: "bg-cyan-400" },
    { key: "prsOpened", label: "PRs opened", color: "bg-amber-400" },
    { key: "prsMerged", label: "PRs merged", color: "bg-emerald-400" },
    { key: "prsClosed", label: "PRs closed", color: "bg-rose-400" },
];

function getDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function parseDateKey(value) {
    return new Date(`${value}T00:00:00`);
}

function addDays(date, amount) {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
}

function createActivityRecord(date) {
    return {
        date,
        commits: 0,
        issuesOpened: 0,
        issuesClosed: 0,
        prsOpened: 0,
        prsMerged: 0,
        prsClosed: 0,
    };
}

function ActivitySummary({ label, value, color }) {
    return (
        <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
            <p className="text-sm text-slate-400">{label}</p>
            <p className={`mt-2 text-2xl font-bold tabular-nums ${color}`}>
                {value === null ? "—" : value.toLocaleString()}
            </p>
        </div>
    );
}

export default function ActivityTrends({
    issueAnalytics,
    pullRequests = [],
    commitActivities = [],
    activityPeriod,
    setActivityPeriod,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    dateRange,
    loading = false,
    pullRequestError = "",
    partialPullRequestErrors = 0,
    commitActivityFailures = 0,
    commitActivityProcessing = 0,
    issueAnalyticsError = "",
}) {
    const earliestCommitDate = useMemo(() => {
        const dates = commitActivities.flatMap(
            ({ activity: repositoryActivity }) =>
                (repositoryActivity?.weeklyActivity || [])
                    .map((week) => week.weekStarting)
                    .filter(Boolean)
        );

        if (dates.length === 0) return null;

        return dates.reduce((earliest, current) =>
            current < earliest ? current : earliest
        );
    }, [commitActivities]);

    const commitHistoryLimited = Boolean(
        dateRange &&
        earliestCommitDate &&
        dateRange.start < getDateKey(new Date(earliestCommitDate))
    );

    const activity = useMemo(() => {
        if (!dateRange) return [];

        const records = new Map();
        const start = parseDateKey(dateRange.start);
        const end = parseDateKey(dateRange.end);

        for (
            let date = new Date(start);
            date <= end;
            date = addDays(date, 1)
        ) {
            const key = getDateKey(date);
            records.set(key, createActivityRecord(key));
        }

        const addEvent = (timestamp, type) => {
            if (!timestamp) return;

            const date = new Date(timestamp);

            if (Number.isNaN(date.getTime())) return;

            const key = getDateKey(date);
            const record = records.get(key);

            if (record) {
                record[type] += 1;
            }
        };

        // Issue lifecycle events use GitHub timestamps.
        (issueAnalytics?.issues || []).forEach((issue) => {
            addEvent(issue.created_at, "issuesOpened");
            addEvent(issue.closed_at, "issuesClosed");
        });

        // Pull request lifecycle events use normalized GitHub timestamps.
        pullRequests.forEach((pr) => {
            addEvent(pr.createdAt, "prsOpened");

            if (pr.mergedAt) {
                addEvent(pr.mergedAt, "prsMerged");
            } else if (pr.closedAt) {
                addEvent(pr.closedAt, "prsClosed");
            }
        });

        // GitHub provides daily commit counts grouped by week.
        commitActivities.forEach(({ activity: repositoryActivity }) => {
            (repositoryActivity?.weeklyActivity || []).forEach((week) => {
                const weekStart = new Date(week.weekStarting);

                if (Number.isNaN(weekStart.getTime())) return;

                (week.dailyCommits || []).forEach((count, index) => {
                    const date = addDays(weekStart, index);
                    const key = getDateKey(date);
                    const record = records.get(key);

                    if (record) {
                        record.commits += Number(count) || 0;
                    }
                });
            });
        });

        return Array.from(records.values());
    }, [dateRange, issueAnalytics, pullRequests, commitActivities]);

    const totals = useMemo(() => {
        return activity.reduce(
            (result, day) => {
                ACTIVITY_TYPES.forEach(({ key }) => {
                    result[key] += day[key];
                });

                return result;
            },
            {
                commits: 0,
                issuesOpened: 0,
                issuesClosed: 0,
                prsOpened: 0,
                prsMerged: 0,
                prsClosed: 0,
            }
        );
    }, [activity]);

    const maxDailyActivity = Math.max(
        1,
        ...activity.map((day) =>
            ACTIVITY_TYPES.reduce(
                (total, { key }) => total + day[key],
                0
            )
        )
    );

    const hasActivity = activity.some((day) =>
        ACTIVITY_TYPES.some(({ key }) => day[key] > 0)
    );

    const incompleteData =
        !issueAnalytics ||
        Boolean(issueAnalyticsError) ||
        (issueAnalytics?.failedCount || 0) > 0 ||
        Boolean(pullRequestError) ||
        partialPullRequestErrors > 0 ||
        commitActivityFailures > 0 ||
        commitActivityProcessing > 0;

    const commitDataUnavailable =
        commitActivityFailures > 0 ||
        commitActivityProcessing > 0;

    const pullRequestDataUnavailable =
        Boolean(pullRequestError) || partialPullRequestErrors > 0;

    const formatDate = (value) =>
        parseDateKey(value).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
        });

    const showDateLabel = (index) => {
        if (activity.length <= 14) return true;
        return index % 7 === 0 || index === activity.length - 1;
    };

    return (
        <section className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-5">
                <div>
                    <p className="text-sm font-medium text-violet-400">
                        Contribution analytics
                    </p>
                    <h2 className="mt-2 text-2xl font-bold text-white">
                        Activity Trends
                    </h2>
                    <p className="mt-2 text-sm text-slate-400">
                        Explore commits, issues, and pull request activity
                        over time.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    {[
                        { value: "7", label: "7 days" },
                        { value: "30", label: "30 days" },
                        { value: "90", label: "90 days" },
                        { value: "custom", label: "Custom" },
                    ].map((option) => (
                        <button
                            key={option.value}
                            type="button"
                            onClick={() => setActivityPeriod(option.value)}
                            className={`rounded-lg border px-3 py-2 text-sm transition ${
                                activityPeriod === option.value
                                    ? "border-violet-400/50 bg-violet-500/20 text-violet-200"
                                    : "border-white/10 bg-slate-950/50 text-slate-400 hover:border-white/20 hover:text-white"
                            }`}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {activityPeriod === "custom" && (
                <div className="mt-5 flex flex-wrap items-end gap-4">
                    <label className="flex flex-col gap-2 text-sm text-slate-400">
                        Start date
                        <input
                            type="date"
                            value={customStart}
                            max={customEnd || undefined}
                            onChange={(event) =>
                                setCustomStart(event.target.value)
                            }
                            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white"
                        />
                    </label>

                    <label className="flex flex-col gap-2 text-sm text-slate-400">
                        End date
                        <input
                            type="date"
                            value={customEnd}
                            min={customStart || undefined}
                            onChange={(event) =>
                                setCustomEnd(event.target.value)
                            }
                            className="rounded-lg border border-white/10 bg-slate-950 px-3 py-2 text-white"
                        />
                    </label>
                </div>
            )}

            {loading ? (
                <div className="mt-8 rounded-xl border border-white/10 bg-slate-950/50 p-8 text-center">
                    <p className="text-sm text-slate-400">
                        Loading activity trends...
                    </p>
                </div>
            ) : !dateRange ? (
                <div className="mt-8 rounded-xl border border-amber-400/20 bg-amber-400/5 p-6 text-sm text-amber-200">
                    Select a valid start and end date to view activity.
                </div>
            ) : (
                <>
                    {incompleteData && (
                        <div className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/5 p-4 text-sm text-amber-200">
                            Some activity data could not be retrieved or is
                            still being processed. The trends below may be
                            incomplete.
                        </div>
                    )}

                    {issueAnalyticsError && (
                        <p className="mt-4 text-sm text-amber-300">
                            Issue activity is unavailable: {issueAnalyticsError}
                        </p>
                    )}

                    {issueAnalytics?.failedCount > 0 && (
                        <p className="mt-4 text-sm text-amber-300">
                            Issue data could not be retrieved for{" "}
                            {issueAnalytics.failedCount} repository/repositories.
                        </p>
                    )}

                    {pullRequestError && (
                        <p className="mt-4 text-sm text-amber-300">
                            Pull request activity is unavailable:{" "}
                            {pullRequestError}
                        </p>
                    )}

                    {partialPullRequestErrors > 0 && (
                        <p className="mt-4 text-sm text-amber-300">
                            Pull request data could not be retrieved for{" "}
                            {partialPullRequestErrors} repository/repositories.
                        </p>
                    )}

                    {commitActivityFailures > 0 && (
                        <p className="mt-4 text-sm text-amber-300">
                            Commit activity could not be retrieved for{" "}
                            {commitActivityFailures} repository/repositories.
                        </p>
                    )}

                    {commitActivityProcessing > 0 && (
                        <p className="mt-4 text-sm text-amber-300">
                            GitHub is still calculating commit statistics for{" "}
                            {commitActivityProcessing} repository/repositories.
                            Commit counts are temporarily unavailable for them.
                        </p>
                    )}

                    {commitHistoryLimited && (
                        <p className="mt-4 text-sm text-amber-300">
                            GitHub provides commit activity for approximately
                            the latest 52 weeks. Earlier dates in this selected
                            range may not include commit counts.
                        </p>
                    )}

                    <p className="mt-4 text-xs text-slate-500">
                        Workspace-wide code review history is not currently
                        available, so review activity is not included in these
                        totals.
                    </p>

                    <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <ActivitySummary
                            label="Commits"
                            value={
                                commitDataUnavailable || commitHistoryLimited
                                    ? null
                                    : totals.commits
                            }
                            color="text-violet-300"
                        />
                        <ActivitySummary
                            label="Issues opened"
                            value={
                                issueAnalyticsError || !issueAnalytics
                                    ? null
                                    : totals.issuesOpened
                            }
                            color="text-sky-300"
                        />
                        <ActivitySummary
                            label="Issues closed"
                            value={
                                issueAnalyticsError || !issueAnalytics
                                    ? null
                                    : totals.issuesClosed
                            }
                            color="text-cyan-300"
                        />
                        <ActivitySummary
                            label="PRs opened"
                            value={
                                pullRequestDataUnavailable
                                    ? null
                                    : totals.prsOpened
                            }
                            color="text-amber-300"
                        />
                    </div>

                    <div className="mt-8 rounded-xl border border-white/10 bg-slate-950/50 p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 className="font-semibold text-white">
                                    Daily contribution activity
                                </h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    {formatDate(dateRange.start)} –{" "}
                                    {formatDate(dateRange.end)}
                                </p>
                            </div>

                            <p className="text-xs text-slate-500">
                                {activity.length} days
                            </p>
                        </div>

                        {!hasActivity ? (
                            <div className="py-14 text-center">
                                <p className="font-medium text-slate-300">
                                    No recorded activity in this period
                                </p>
                                <p className="mt-2 text-sm text-slate-500">
                                    Try selecting another date range.
                                </p>
                            </div>
                        ) : (
                            <div className="mt-8 overflow-x-auto pb-3">
                                <div
                                    className="flex min-w-full items-end gap-1"
                                    style={{
                                        minWidth: `${Math.max(
                                            activity.length * 12,
                                            320
                                        )}px`,
                                    }}
                                >
                                    {activity.map((day, index) => {
                                        const total = ACTIVITY_TYPES.reduce(
                                            (sum, { key }) => sum + day[key],
                                            0
                                        );

                                        return (
                                            <div
                                                key={day.date}
                                                className="flex min-w-0 flex-1 flex-col items-center"
                                                title={`${formatDate(day.date)}: ${total} activities`}
                                            >
                                                <div className="flex h-36 w-full items-end justify-center">
                                                    <div className="flex w-full max-w-5 flex-col-reverse overflow-hidden rounded-t-sm">
                                                        {ACTIVITY_TYPES.map(
                                                            ({ key, color }) =>
                                                                day[key] > 0 ? (
                                                                    <div
                                                                        key={key}
                                                                        className={color}
                                                                        style={{
                                                                            height: `${
                                                                                (day[key] /
                                                                                    maxDailyActivity) *
                                                                                120
                                                                            }px`,
                                                                        }}
                                                                    />
                                                                ) : null
                                                        )}
                                                    </div>
                                                </div>

                                                <span className="mt-2 h-4 text-[9px] text-slate-500">
                                                    {showDateLabel(index)
                                                        ? parseDateKey(
                                                              day.date
                                                          ).toLocaleDateString(
                                                              undefined,
                                                              {
                                                                  month: "short",
                                                                  day: "numeric",
                                                              }
                                                          )
                                                        : ""}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-3 border-t border-white/10 pt-4">
                            {ACTIVITY_TYPES.map(({ key, label, color }) => (
                                <div
                                    key={key}
                                    className="flex items-center gap-2"
                                >
                                    <span
                                        className={`h-2.5 w-2.5 rounded-sm ${color}`}
                                    />
                                    <span className="text-xs text-slate-400">
                                        {label}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                        <ActivitySummary
                            label="PRs merged"
                            value={
                                pullRequestDataUnavailable
                                    ? null
                                    : totals.prsMerged
                            }
                            color="text-emerald-300"
                        />
                        <ActivitySummary
                            label="PRs closed without merge"
                            value={
                                pullRequestDataUnavailable
                                    ? null
                                    : totals.prsClosed
                            }
                            color="text-rose-300"
                        />
                    </div>
                </>
            )}
        </section>
    );
}
