import redis from "../config/redis.js";

export const getCachedValue = async (key) => {
    try {
        const cachedValue = await redis.get(key);

        return cachedValue ? JSON.parse(cachedValue) : null;
    } catch (error) {
        console.error("Redis cache read failed:", error.message);
        return null;
    }
};

export const setCachedValue = async (key, value, ttl = 60) => {
    try {
        await redis.set(key, JSON.stringify(value), "EX", ttl);
    } catch (error) {
        console.error("Redis cache write failed:", error.message);
    }
};
export const deleteCachedValue = async (key) => {
    try {
        await redis.del(key);
    } catch (error) {
        console.error("Redis cache deletion failed:", error.message);
    }
};