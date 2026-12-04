import { describe, it, expect, vi, beforeEach } from "vitest";

const { get, set } = vi.hoisted(() => ({
    get: vi.fn(),
    set: vi.fn(),
}));

vi.mock("../config/redis.js", () => ({
    default: { get, set },
}));

import {
    getCachedValue,
    setCachedValue,
} from "../utils/redisCache.js";

describe("Redis Cache", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("should return parsed cached data", async () => {
        const data = { success: true, total: 5 };
        get.mockResolvedValue(JSON.stringify(data));

        await expect(getCachedValue("test:key")).resolves.toEqual(data);
        expect(get).toHaveBeenCalledWith("test:key");
    });

    it("should return null when the key does not exist", async () => {
        get.mockResolvedValue(null);

        await expect(getCachedValue("missing:key")).resolves.toBeNull();
    });

    it("should return null when Redis read fails", async () => {
        get.mockRejectedValue(new Error("Redis unavailable"));

        await expect(getCachedValue("test:key")).resolves.toBeNull();
    });

    it("should store JSON data with the default 60-second expiry", async () => {
        const data = { success: true, total: 5 };
        set.mockResolvedValue("OK");

        await setCachedValue("test:key", data);

        expect(set).toHaveBeenCalledWith(
            "test:key",
            JSON.stringify(data),
            "EX",
            60
        );
    });

    it("should support a custom expiry", async () => {
        set.mockResolvedValue("OK");

        await setCachedValue("test:key", { total: 5 }, 120);

        expect(set).toHaveBeenCalledWith(
            "test:key",
            JSON.stringify({ total: 5 }),
            "EX",
            120
        );
    });

    it("should handle Redis write failures gracefully", async () => {
        set.mockRejectedValue(new Error("Redis unavailable"));

        await expect(
            setCachedValue("test:key", { total: 5 })
        ).resolves.toBeUndefined();
    });
});