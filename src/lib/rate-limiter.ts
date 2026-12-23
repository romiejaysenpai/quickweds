// In-memory fallback for local development or temporary Redis outages.

interface RateLimitEntry {
    count: number;
    resetTime: number;
}

// In-memory store (note: not shared across serverless instances, but still provides bounded fallback protection)
const MAX_RATE_LIMIT_ENTRIES = 10_000;
const rateLimitMap = new Map<string, RateLimitEntry>();

interface RateLimitConfig {
    maxRequests: number;  // Maximum number of requests allowed
    windowMs: number;     // Time window in milliseconds
}

// Predefined rate limit configurations
export const RATE_LIMITS = {
    // Strict limits for email sending (prevent abuse)
    RSVP_ACCESS_IP: { maxRequests: 10, windowMs: 60 * 60 * 1000 },
    RSVP_ACCESS_GUEST: { maxRequests: 3, windowMs: 30 * 60 * 1000 },
    RSVP_NOTIFY: { maxRequests: 30, windowMs: 60 * 60 * 1000 },      // 30 per hour
    RSVP_SUBMIT: { maxRequests: 5, windowMs: 60 * 1000 },            // 5 per minute
    RSVP_GUEST_SEARCH: { maxRequests: 60, windowMs: 15 * 60 * 1000 }, // 60 per 15 minutes
    REMINDER_EMAIL: { maxRequests: 3, windowMs: 10 * 60 * 1000 },    // 3 per 10 minutes
    THANK_YOU_EMAIL: { maxRequests: 3, windowMs: 10 * 60 * 1000 },   // 3 per 10 minutes
    EMAIL_RESEND: { maxRequests: 3, windowMs: 10 * 60 * 1000 },      // 3 per 10 minutes
    ENTOURAGE_INVITE: { maxRequests: 20, windowMs: 60 * 60 * 1000 },  // 20 per hour
    ENTOURAGE_RESPONSE: { maxRequests: 30, windowMs: 15 * 60 * 1000 }, // 30 per 15 minutes
    GUEST_BOOK: { maxRequests: 12, windowMs: 60 * 60 * 1000 },       // 12 per hour
    // Live wishes share venue Wi-Fi. Each signed browser still has its own GUEST_BOOK quota.
    RECEPTION_WISH_READ: { maxRequests: 600, windowMs: 15 * 60 * 1000 },
    RECEPTION_WISH_WRITE: { maxRequests: 300, windowMs: 60 * 60 * 1000 },
    PHOTO_UPLOAD: { maxRequests: 20, windowMs: 60 * 60 * 1000 },     // 20 per hour
    // Shared venue IP ceilings are separate from per-guest quotas and display traffic.
    PHOTO_CODE_VALIDATE: { maxRequests: 360, windowMs: 15 * 60 * 1000 },
    PHOTO_VENUE_UPLOAD: { maxRequests: 600, windowMs: 60 * 60 * 1000 },
    PHOTO_GALLERY: { maxRequests: 600, windowMs: 15 * 60 * 1000 },
    PHOTO_WALL_STATUS: { maxRequests: 1500, windowMs: 15 * 60 * 1000 },
    PHOTO_WALL_HOST: { maxRequests: 600, windowMs: 15 * 60 * 1000 },
    PHOTO_WALL_PAIR: { maxRequests: 12, windowMs: 5 * 60 * 1000 },
    PHOTO_WALL_SCREEN: { maxRequests: 1500, windowMs: 15 * 60 * 1000 },
    PHOTO_HEART: { maxRequests: 1, windowMs: 5000 },
    SEAT_LOOKUP: { maxRequests: 300, windowMs: 15 * 60 * 1000 },     // 300 per 15 minutes (venue Wi-Fi NAT safe)
    SEAT_CHECKIN: { maxRequests: 500, windowMs: 60 * 60 * 1000 },    // 500 per hour per staff/wedding
    SEAT_MUTATION: { maxRequests: 60, windowMs: 60 * 60 * 1000 },    // 60 per hour (bulk link generation)
    CHECKOUT: { maxRequests: 10, windowMs: 60 * 60 * 1000 },         // 10 per hour
    SUPPLIER_REVIEW: { maxRequests: 20, windowMs: 60 * 60 * 1000 },  // 20 per hour
    SIGNUP_NOTIFY: { maxRequests: 20, windowMs: 60 * 60 * 1000 },    // 20 per hour
    
    // Moderate limits for read operations
    WEDDING_READ: { maxRequests: 100, windowMs: 15 * 60 * 1000 },    // 100 per 15 minutes
    DASHBOARD_LOAD: { maxRequests: 50, windowMs: 15 * 60 * 1000 },   // 50 per 15 minutes
    
    // Lenient limits for public wedding pages
    WEDDING_PAGE_VIEW: { maxRequests: 200, windowMs: 15 * 60 * 1000 }, // 200 per 15 minutes
    
    // Strict limits for authentication
    LOGIN: { maxRequests: 5, windowMs: 10 * 60 * 1000 },             // 5 per 10 minutes
    SIGNUP: { maxRequests: 5, windowMs: 10 * 60 * 1000 },            // 5 per 10 minutes
    
    // Domain management (admin operations)
    DOMAIN_MANAGEMENT: { maxRequests: 20, windowMs: 60 * 60 * 1000 }, // 20 per hour
    
    // Analytics events - strict to prevent spam (CRITICAL FIX #1)
    ANALYTICS_TRACK: { maxRequests: 50, windowMs: 60 * 1000 },        // 50 per minute per IP
    ANALYTICS_BATCH: { maxRequests: 10, windowMs: 60 * 1000 },        // 10 batch requests per minute
    
    // Authenticated API endpoints (planner, dashboard, settings, etc.)
    AUTHENTICATED_DEFAULT: { maxRequests: 100, windowMs: 15 * 60 * 1000 },  // 100 per 15 minutes
    
    // Admin/moderation actions
    ADMIN_ACTION: { maxRequests: 30, windowMs: 60 * 60 * 1000 },            // 30 per hour
    
    // Default limit for unspecified endpoints
    DEFAULT: { maxRequests: 50, windowMs: 15 * 60 * 1000 },          // 50 per 15 minutes
} as const;

export type RateLimitKey = keyof typeof RATE_LIMITS;
type RateLimitResult = { allowed: boolean; remaining: number; resetTime: number; maxRequests: number };

/**
 * Check if a request is within rate limits
 * @param identifier - Unique identifier (e.g., IP address, user ID, wedding ID)
 * @param limitKey - Rate limit configuration to use
 * @returns Object with allowed status and remaining requests
 */
export function checkRateLimit(
    identifier: string,
    limitKey: RateLimitKey = 'DEFAULT'
): RateLimitResult {
    const config = RATE_LIMITS[limitKey];
    const now = Date.now();
    const key = `${limitKey}:${identifier}`;
    
    const entry = rateLimitMap.get(key);
    
    // If no entry or window expired, create new entry
    if (!entry || now > entry.resetTime) {
        if (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
            cleanupRateLimits();
            if (rateLimitMap.size >= MAX_RATE_LIMIT_ENTRIES) {
                const oldestKey = rateLimitMap.keys().next().value;
                if (oldestKey) rateLimitMap.delete(oldestKey);
            }
        }
        rateLimitMap.set(key, {
            count: 1,
            resetTime: now + config.windowMs,
        });
        
        return {
            allowed: true,
            remaining: config.maxRequests - 1,
            resetTime: now + config.windowMs,
            maxRequests: config.maxRequests,
        };
    }
    
    // Window still active
    if (entry.count >= config.maxRequests) {
        return {
            allowed: false,
            remaining: 0,
            resetTime: entry.resetTime,
            maxRequests: config.maxRequests,
        };
    }
    
    // Increment counter
    entry.count += 1;
    
    return {
        allowed: true,
        remaining: config.maxRequests - entry.count,
        resetTime: entry.resetTime,
        maxRequests: config.maxRequests,
    };
}

/**
 * Create a rate limit helper for Next.js API routes
 */
export function createRateLimitMiddleware(limitKey: RateLimitKey) {
    return {
        /**
         * Check rate limit and return response if exceeded
         */
        check: (identifier: string) => {
            const result = checkRateLimit(identifier, limitKey);
            
            if (!result.allowed) {
                const retryAfter = Math.max(1, Math.ceil((result.resetTime - Date.now()) / 1000));
                return {
                    limited: true,
                    response: new Response(
                        JSON.stringify({
                            error: 'Too many requests. Please try again later.',
                            message: 'Too many requests. Please try again later.',
                            retryAfter,
                            resetTime: result.resetTime,
                        }),
                        {
                            status: 429,
                            headers: {
                                'Content-Type': 'application/json',
                                'Retry-After': String(retryAfter),
                                'X-RateLimit-Limit': String(result.maxRequests),
                                'X-RateLimit-Remaining': '0',
                                'X-RateLimit-Reset': String(result.resetTime),
                            },
                        }
                    ),
                };
            }
            
            return {
                limited: false,
                headers: {
                    'X-RateLimit-Limit': String(result.maxRequests),
                    'X-RateLimit-Remaining': String(result.remaining),
                    'X-RateLimit-Reset': String(result.resetTime),
                },
            };
        },
    };
}

function hashFallbackKey(raw: string): string {
    // Deterministic 64-bit FNV-1a pair (Edge/browser-safe, avoids colliding on shared UA prefixes)
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < raw.length; i += 1) {
        const ch = raw.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= ch + i;
        h2 = Math.imul(h2, 0x85ebca6b);
    }
    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Get client IP from trusted proxy headers.
 * Prefers platform-injected single-hop headers over client-spoofable leftmost X-Forwarded-For values.
 */
export function getClientIP(req: Request): string {
    // Vercel trusted header
    const vercelForwarded = req.headers.get('x-vercel-forwarded-for');
    if (vercelForwarded) {
        const parts = vercelForwarded.split(',').map((part) => part.trim()).filter(Boolean);
        if (parts.length > 0) return parts[parts.length - 1];
    }

    // Cloudflare trusted header
    const cfConnectingIP = req.headers.get('cf-connecting-ip')?.trim();
    if (cfConnectingIP) {
        return cfConnectingIP;
    }

    // Reverse proxy single-hop header
    const realIP = req.headers.get('x-real-ip')?.trim();
    if (realIP) {
        return realIP;
    }

    // Fallback to rightmost X-Forwarded-For hop (added by the nearest trusted proxy)
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
        const parts = forwarded.split(',').map((part) => part.trim()).filter(Boolean);
        if (parts.length > 0) return parts[parts.length - 1];
    }

    // Standard remote address (may not work in serverless)
    // @ts-expect-error - some environments have this
    if (req.socket?.remoteAddress) {
        // @ts-expect-error - some environments have this
        return req.socket.remoteAddress;
    }

    // Fallback hash over full user-agent + accept-language
    const userAgent = req.headers.get('user-agent') || 'unknown';
    const acceptLang = req.headers.get('accept-language') || '';
    return `anon-${hashFallbackKey(`${userAgent}|${acceptLang}`)}`;
}

/**
 * Sanitize string input to prevent injection attacks
 * CRITICAL FIX #2: Input sanitization
 */
export function sanitizeInput(input: string, options: {
    maxLength?: number;
    allowHTML?: boolean;
    allowNewlines?: boolean;
} = {}): string {
    const { maxLength = 1000, allowHTML = false, allowNewlines = false } = options;
    
    if (!input || typeof input !== 'string') {
        return '';
    }
    
    let sanitized = input;
    
    // Remove or encode HTML tags unless explicitly allowed
    if (!allowHTML) {
        sanitized = sanitized.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
        sanitized = sanitized.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');
        sanitized = sanitized.replace(/<[^>]*>/g, '');
    }
    
    // Handle newlines
    if (!allowNewlines) {
        sanitized = sanitized.replace(/[\r\n]+/g, ' ');
    }
    
    // Remove null bytes and other control characters except newlines
    sanitized = sanitized.replace(/\x00/g, '');
    sanitized = sanitized.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
    
    // Trim whitespace
    sanitized = sanitized.trim();
    
    // Enforce max length
    if (sanitized.length > maxLength) {
        sanitized = sanitized.substring(0, maxLength);
    }
    
    return sanitized;
}

/**
 * Sanitize email address
 */
export function sanitizeEmail(email: string): string {
    if (!email || typeof email !== 'string') {
        return '';
    }
    
    // Remove whitespace and convert to lowercase
    let sanitized = email.trim().toLowerCase();
    
    // Basic email validation regex
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(sanitized)) {
        return '';
    }
    
    // Enforce max length
    if (sanitized.length > 254) {
        sanitized = sanitized.substring(0, 254);
    }
    
    return sanitized;
}

/**
 * Sanitize UUID
 */
export function sanitizeUUID(uuid: string): string {
    if (!uuid || typeof uuid !== 'string') {
        return '';
    }
    
    // UUID v4 regex
    const uuidRegex = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
    const cleaned = uuid.trim().toLowerCase().replace(/[^0-9a-f-]/g, '');
    
    if (!uuidRegex.test(cleaned)) {
        return '';
    }
    
    return cleaned;
}

/**
 * Sanitize URL
 */
export function sanitizeURL(url: string, allowedProtocols: string[] = ['http:', 'https:']): string {
    if (!url || typeof url !== 'string') {
        return '';
    }
    
    try {
        const parsed = new URL(url.trim());
        
        // Check protocol
        if (!allowedProtocols.includes(parsed.protocol)) {
            return '';
        }
        
        // Reconstruct URL to prevent injection
        return `${parsed.protocol}//${parsed.host}${parsed.pathname}${parsed.search}`;
    } catch {
        return '';
    }
}

/**
 * Validate and sanitize wedding ID (8-character alphanumeric)
 */
export function sanitizeWeddingId(id: string): string {
    if (!id || typeof id !== 'string') {
        return '';
    }
    
    const cleaned = id.trim();
    return /^(?:[a-zA-Z0-9]{4,32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(cleaned) ? cleaned : '';
}

/**
 * Clean up old entries from rate limit map (call periodically or before checks)
 */
export function cleanupRateLimits() {
    const now = Date.now();
    for (const [key, entry] of rateLimitMap.entries()) {
        if (now > entry.resetTime) {
            rateLimitMap.delete(key);
        }
    }
}

// Auto-cleanup every 5 minutes (in serverless this only works in long-running environments)
if (typeof globalThis !== 'undefined') {
    setInterval(cleanupRateLimits, 5 * 60 * 1000).unref?.();
}
