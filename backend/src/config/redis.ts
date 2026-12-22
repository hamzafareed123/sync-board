import Redis from "ioredis";
import { ENV } from "./env";

const redis = new Redis({
  host: ENV.REDIS_HOST,
  port: ENV.REDIS_PORT,
  password: ENV.REDIS_PASSWORD || undefined,
  tls: ENV.REDIS_TLS === "true" ? {} : undefined,

  retryStrategy: (times) => Math.min(times * 50, 2000),
});

redis.on("connect", () => {
  console.log("redis connected");
});

redis.on("error", (err) => {
  console.log("redis error", err);
});

export default redis;