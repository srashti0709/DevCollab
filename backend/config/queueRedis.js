import "dotenv/config";
import Redis from "ioredis";

const redisUrl =
    process.env.REDIS_URL || "redis://127.0.0.1:6379";

const queueRedis = new Redis(redisUrl, {
    maxRetriesPerRequest: null,

    connectTimeout: 10000,

    retryStrategy(times) {
        return Math.min(times * 200, 2000);
    },
});

queueRedis.on("connect", () => {
    console.log("BullMQ Redis connection established!");
});

queueRedis.on("error", (error) => {
    console.error("BullMQ Redis connection error:", error.message);
});

export default queueRedis;