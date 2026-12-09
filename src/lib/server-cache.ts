import 'server-only';
import { redisDelByPrefix, redisJsonGet, redisJsonSet } from '@/lib/redis';

type CacheEntry<T> = {
    expiresAt: number;
    value: T;
};

const REDIS_CACHE_PREFIX = 'quickweds:cache:';
const cache = new Map<string, CacheEntry<unknown>>();
const pending = new Map<string, Promise<unknown>>();

export async function getCachedServerValue<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>
): Promise<{ value: T; cacheStatus: 'HIT' | 'MISS' | 'STALE' }> {
    const now = Date.now();
    const entry = cache.get(key) as CacheEntry<T> | undefined;

    if (entry && entry.expiresAt > now) {
        return { value: entry.value, cacheStatus: 'HIT' };
    }

    const existingLoad = pending.get(key) as Promise<T> | undefined;
    if (existingLoad) {
        const value = await existingLoad;
        return { value, cacheStatus: entry ? 'STALE' : 'MISS' };
    }

    const redisKey = `${REDIS_CACHE_PREFIX}${key}`;
    const ttlSeconds = Math.max(1, Math.ceil(ttlMs / 1000));

    const load = (async () => {
        const redisHit = await redisJsonGet<{ value: T }>(redisKey);
        if (redisHit && 'value' in redisHit) {
            cache.set(key, {
                expiresAt: Date.now() + ttlMs,
                value: redisHit.value,
            });
            return { value: redisHit.value, fromRedis: true };
        }

        const value = await loader();
        cache.set(key, {
            expiresAt: Date.now() + ttlMs,
            value,
        });
        void redisJsonSet(redisKey, { value }, ttlSeconds);
        return { value, fromRedis: false };
    })().finally(() => {
        pending.delete(key);
    });

    pending.set(key, load.then((res) => res.value));

    const result = await load;
    return {
        value: result.value,
        cacheStatus: result.fromRedis ? 'HIT' : entry ? 'STALE' : 'MISS',
    };
}

export function clearServerCache(keyPrefix?: string) {
    if (!keyPrefix) {
        cache.clear();
        pending.clear();
        void redisDelByPrefix(REDIS_CACHE_PREFIX);
        return;
    }

    for (const key of cache.keys()) {
        if (key.startsWith(keyPrefix)) cache.delete(key);
    }

    for (const key of pending.keys()) {
        if (key.startsWith(keyPrefix)) pending.delete(key);
    }

    void redisDelByPrefix(`${REDIS_CACHE_PREFIX}${keyPrefix}`);
}
