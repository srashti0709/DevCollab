const SUPPORTED_WEBHOOK_EVENTS = new Set([
    "issues",
    "issue_comment",
    "pull_request",
    "repository",
    "installation",
    "installation_repositories",
]);
const isValidGitHubId = (value) => {
    if (typeof value === "string") {
        return /^\d+$/.test(value) && BigInt(value) > 0n;
    }

    return Number.isSafeInteger(value) && value > 0;
};

const validateEventPayload = (eventType, payload) => {
    if (!SUPPORTED_WEBHOOK_EVENTS.has(eventType)) {
        return;
    }

    if (!payload.installation || typeof payload.installation !== "object") {
        throw new Error("Invalid GitHub installation payload.");
    }

    if (!isValidGitHubId(payload.installation.id)) {
        throw new Error("Invalid GitHub installation ID.");
    }

    if (
        eventType === "installation" ||
        eventType === "installation_repositories"
    ) {
        if (eventType === "installation_repositories") {
            for (const key of ["repositories_added", "repositories_removed"]) {
                const repositories = payload[key];

                if (
                    !Array.isArray(repositories) ||
                    repositories.some(
                        (repository) =>
                            !repository ||
                            typeof repository !== "object" ||
                            !isValidGitHubId(repository.id)
                    )
                ) {
                    throw new Error("Invalid GitHub installation repositories payload.");
                }
            }
        }

        return;
    }

    if (
        !payload.repository ||
        typeof payload.repository !== "object" ||
        !isValidGitHubId(payload.repository.id)
    ) {
        throw new Error("Invalid GitHub repository payload.");
    }

    if (eventType === "issues") {
        if (
            !payload.issue ||
            typeof payload.issue !== "object" ||
            !isValidGitHubId(payload.issue.id) ||
            !Number.isInteger(payload.issue.number) ||
            payload.issue.number <= 0 ||
            typeof payload.issue.title !== "string"
        ) {
            throw new Error("Invalid GitHub issue payload.");
        }
    }
    if (eventType === "issue_comment") {
        if (
            !payload.issue ||
            typeof payload.issue !== "object" ||
            !isValidGitHubId(payload.issue.id) ||
            !Number.isInteger(payload.issue.number) ||
            payload.issue.number <= 0 ||
            !payload.comment ||
            typeof payload.comment !== "object" ||
            !isValidGitHubId(payload.comment.id)
        ) {
            throw new Error("Invalid GitHub issue comment payload.");
        }
    }

    if (eventType === "pull_request") {
        if (
            !payload.pull_request ||
            typeof payload.pull_request !== "object" ||
            !isValidGitHubId(payload.pull_request.id) ||
            !Number.isInteger(payload.pull_request.number) ||
            payload.pull_request.number <= 0 ||
            typeof payload.pull_request.title !== "string"
        ) {
            throw new Error("Invalid GitHub pull request payload.");
        }
    }
};

export const parseGitHubWebhookEvent = (headers, rawBody) => {
    const eventType = headers["x-github-event"];
    const deliveryId = headers["x-github-delivery"];

    if (
        typeof eventType !== "string" ||
        !/^[a-z_]+$/i.test(eventType)
    ) {
        throw new Error("Invalid GitHub event type.");
    }

    if (
        typeof deliveryId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(deliveryId)
    ) {
        throw new Error("Invalid GitHub delivery ID.");
    }

    if (!Buffer.isBuffer(rawBody)) {
        throw new Error("Invalid webhook request body.");
    }

    let payload;

    try {
        payload = JSON.parse(rawBody.toString("utf8"));
    } catch {
        throw new Error("Invalid webhook JSON payload.");
    }

    if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload)
    ) {
        throw new Error("Webhook payload must be a JSON object.");
    }

    validateEventPayload(eventType, payload);

    return {
        eventType,
        deliveryId,
        action: typeof payload.action === "string"
            ? payload.action
            : null,
        payload,
        supported: SUPPORTED_WEBHOOK_EVENTS.has(eventType),
    };
};