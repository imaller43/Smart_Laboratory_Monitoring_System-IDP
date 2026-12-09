/**
 * ============================================================================
 * Node-RED Settings — Smart Laboratory Safety Monitoring System (IDP)
 * ============================================================================
 * Key security & architecture features:
 *  - Flow Editor moved to `/admin` (isolated from public `/api/*` & `/ws/*`)
 *  - Admin auth configured via `.env` (supports pre-hashed bcrypt or plain password)
 *  - Dynamic CORS whitelist via `CORS_ORIGIN` env var (for Netlify + local dev)
 *  - Firebase Admin SDK (FCM HTTP v1) helper exposed cleanly in global context
 */

const fs = require("fs");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

// ---------------------------------------------------------------------------
// 1. Admin Auth Resolution
// ---------------------------------------------------------------------------
function buildAdminAuth() {
    const username = process.env.NODERED_ADMIN_USER || "admin";
    let passwordHash = (process.env.NODERED_ADMIN_PASSWORD_HASH || "").trim();

    if (!passwordHash && process.env.NODERED_ADMIN_PASSWORD) {
        passwordHash = bcrypt.hashSync(process.env.NODERED_ADMIN_PASSWORD, 8);
    }

    if (!passwordHash) {
        console.warn("[Node-RED] WARNING: Neither NODERED_ADMIN_PASSWORD_HASH nor NODERED_ADMIN_PASSWORD is set. Editor auth disabled!");
        return undefined;
    }

    return {
        type: "credentials",
        users: [
            {
                username,
                password: passwordHash,
                permissions: "*"
            }
        ]
    };
}

// ---------------------------------------------------------------------------
// 2. Dynamic CORS Configuration (Netlify Frontend + Local Dev)
// ---------------------------------------------------------------------------
function buildHttpNodeCors() {
    const raw = (process.env.CORS_ORIGIN || "*").trim();

    if (raw === "*") {
        return {
            origin: "*",
            methods: "GET,PUT,POST,DELETE,OPTIONS",
            allowedHeaders: "Content-Type,Authorization,X-API-Key"
        };
    }

    const allowedOrigins = raw
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean);

    return {
        origin: function (origin, callback) {
            // Allow non-browser clients (curl, healthchecks, server-to-server)
            if (!origin) {
                return callback(null, true);
            }
            const normalized = origin.replace(/\/+$/, "");
            if (allowedOrigins.includes(normalized)) {
                return callback(null, true);
            }
            console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
            return callback(new Error("Not allowed by CORS"));
        },
        methods: "GET,PUT,POST,DELETE,OPTIONS",
        allowedHeaders: "Content-Type,Authorization,X-API-Key",
        credentials: true
    };
}

// ---------------------------------------------------------------------------
// 3. Firebase Cloud Messaging (FCM HTTP v1) Helper
// ---------------------------------------------------------------------------
function createFcmHelper() {
    const serviceAccountPath =
        process.env.FCM_SERVICE_ACCOUNT_PATH || "/data/secrets/firebase-service-account.json";
    const defaultTopic = process.env.FCM_TOPIC || "lab-alerts";
    const defaultUrl = process.env.FRONTEND_DASHBOARD_URL || "https://lab-api.ikmaliman.my";

    let admin = null;
    let ready = false;
    let initError = null;

    function tryInit() {
        if (ready) return true;
        if (!fs.existsSync(serviceAccountPath)) {
            initError = `Service account file not found at ${serviceAccountPath}`;
            return false;
        }
        try {
            admin = require("firebase-admin");
            if (!admin.apps.length) {
                const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
                admin.initializeApp({
                    credential: admin.credential.cert(serviceAccount)
                });
            }
            ready = true;
            initError = null;
            console.log(`[FCM] Firebase Admin SDK initialized cleanly (topic: ${defaultTopic}).`);
            return true;
        } catch (err) {
            initError = err.message;
            console.error(`[FCM] Failed to initialize Firebase Admin SDK: ${err.message}`);
            return false;
        }
    }

    // Attempt initialization once at startup (non-fatal if file not yet uploaded)
    if (!tryInit()) {
        console.log(`[FCM] Browser push disabled for now (${initError}). Drop your service account JSON at ${serviceAccountPath} and restart Node-RED when ready.`);
    }

    return {
        isReady: () => ready || tryInit(),
        getStatus: () => ({
            ready: ready || tryInit(),
            topic: defaultTopic,
            reason: ready ? null : initError
        }),
        async subscribeToken(token, topic = defaultTopic) {
            if (!this.isReady()) {
                return { ok: false, skipped: true, error: initError };
            }
            const res = await admin.messaging().subscribeToTopic([token], topic);
            if (res.failureCount > 0) {
                const firstErr = res.errors && res.errors[0] ? res.errors[0].error.message : "Subscription failed";
                return { ok: false, error: firstErr, topic };
            }
            return { ok: true, topic, successCount: res.successCount };
        },
        async unsubscribeToken(token, topic = defaultTopic) {
            if (!this.isReady()) {
                return { ok: false, skipped: true, error: initError };
            }
            const res = await admin.messaging().unsubscribeFromTopic([token], topic);
            if (res.failureCount > 0) {
                const firstErr = res.errors && res.errors[0] ? res.errors[0].error.message : "Unsubscription failed";
                return { ok: false, error: firstErr, topic };
            }
            return { ok: true, topic, successCount: res.successCount };
        },
        async sendAlert({ title, body, data = {}, url = defaultUrl, topic = defaultTopic }) {
            if (!this.isReady()) {
                return { ok: false, skipped: true, reason: initError };
            }
            // FCM data payload requires all values to be strings
            const stringData = {};
            for (const [k, v] of Object.entries(data)) {
                stringData[k] = v === null || v === undefined ? "" : String(v);
            }
            const message = {
                topic,
                notification: {
                    title,
                    body
                },
                data: stringData,
                webpush: {
                    headers: {
                        Urgency: "high",
                        TTL: "300"
                    },
                    notification: {
                        title,
                        body,
                        requireInteraction: Number(data.state) >= 2
                    },
                    fcmOptions: {
                        link: url
                    }
                }
            };
            const messageId = await admin.messaging().send(message);
            return { ok: true, messageId, topic };
        }
    };
}

// ---------------------------------------------------------------------------
// 4. Clerk JWKS RS256 + Legacy X-API-Key Admin Auth Helper (Zero Extra Deps)
// ---------------------------------------------------------------------------
function createClerkAuthHelper() {
    const rawFrontendApi = (process.env.CLERK_FRONTEND_API || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    const rawIssuer = (process.env.CLERK_ISSUER || (rawFrontendApi ? `https://${rawFrontendApi}` : "")).trim().replace(/\/+$/, "");
    const jwksUrl = (process.env.CLERK_JWKS_URL || (rawIssuer ? `${rawIssuer}/.well-known/jwks.json` : "")).trim();
    const adminUserIds = (process.env.CLERK_ADMIN_USER_IDS || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    const authorizedParties = (process.env.CLERK_AUTHORIZED_PARTIES || "")
        .split(",")
        .map((s) => s.trim().replace(/\/+$/, ""))
        .filter(Boolean);

    let cachedKeys = [];
    let lastFetchedAt = 0;
    const JWKS_TTL_MS = 10 * 60 * 1000;
    const MIN_REFRESH_GAP_MS = 15 * 1000;

    function timingSafeEqualStr(a, b) {
        const bufA = Buffer.from(String(a), "utf8");
        const bufB = Buffer.from(String(b), "utf8");
        if (bufA.length !== bufB.length) return false;
        return crypto.timingSafeEqual(bufA, bufB);
    }

    async function fetchJwks(force = false) {
        const now = Date.now();
        if (!force && cachedKeys.length > 0 && now - lastFetchedAt < JWKS_TTL_MS) {
            return cachedKeys;
        }
        if (force && now - lastFetchedAt < MIN_REFRESH_GAP_MS && cachedKeys.length > 0) {
            return cachedKeys;
        }
        const res = await fetch(jwksUrl, { headers: { Accept: "application/json" } });
        if (!res.ok) {
            throw new Error(`Failed to fetch Clerk JWKS (HTTP ${res.status})`);
        }
        const data = await res.json();
        if (!data || !Array.isArray(data.keys) || data.keys.length === 0) {
            throw new Error("Clerk JWKS response contained no signing keys.");
        }
        cachedKeys = data.keys;
        lastFetchedAt = now;
        return cachedKeys;
    }

    async function verifyClerkJwt(token) {
        if (!jwksUrl) {
            return {
                ok: false,
                statusCode: 503,
                isAdmin: false,
                error: "Clerk auth is not configured on backend (set CLERK_FRONTEND_API or CLERK_JWKS_URL)."
            };
        }

        const parts = String(token || "").split(".");
        if (parts.length !== 3) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Malformed JWT token." };
        }

        let header;
        let payload;
        try {
            header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
            payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
        } catch (e) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Invalid JWT encoding." };
        }

        if (!header || header.alg !== "RS256") {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Unsupported JWT algorithm." };
        }

        let keys;
        try {
            keys = await fetchJwks(false);
        } catch (err) {
            return { ok: false, statusCode: 503, isAdmin: false, error: err.message };
        }

        let jwk = header.kid
            ? keys.find((k) => k.kid === header.kid && k.kty === "RSA")
            : keys.find((k) => k.kty === "RSA");

        // Handle Clerk signing key rotation automatically
        if (!jwk && header.kid) {
            try {
                keys = await fetchJwks(true);
                jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
            } catch (err) {
                return { ok: false, statusCode: 503, isAdmin: false, error: err.message };
            }
        }

        if (!jwk) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Matching Clerk signing key not found." };
        }

        let validSig = false;
        try {
            const publicKey = crypto.createPublicKey({ key: jwk, format: "jwk" });
            validSig = crypto.verify(
                "RSA-SHA256",
                Buffer.from(`${parts[0]}.${parts[1]}`, "utf8"),
                publicKey,
                Buffer.from(parts[2], "base64url")
            );
        } catch (err) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "JWT signature verification failed." };
        }

        if (!validSig) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Invalid JWT signature." };
        }

        const nowSec = Math.floor(Date.now() / 1000);
        const clockSkew = 5;

        if (!Number.isFinite(Number(payload.exp)) || nowSec > Number(payload.exp) + clockSkew) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Session token has expired." };
        }
        if (payload.nbf !== undefined && nowSec + clockSkew < Number(payload.nbf)) {
            return { ok: false, statusCode: 401, isAdmin: false, error: "Session token is not active yet." };
        }
        if (rawIssuer) {
            const tokenIss = String(payload.iss || "").replace(/\/+$/, "");
            if (tokenIss !== rawIssuer) {
                return { ok: false, statusCode: 401, isAdmin: false, error: "Invalid token issuer." };
            }
        }
        if (authorizedParties.length > 0 && payload.azp) {
            const tokenAzp = String(payload.azp).replace(/\/+$/, "");
            if (!authorizedParties.includes(tokenAzp)) {
                return { ok: false, statusCode: 401, isAdmin: false, error: "Unauthorized token origin (azp)." };
            }
        }

        const userId = String(payload.sub || "");
        const claimRole =
            (payload.metadata && payload.metadata.role) ||
            (payload.public_metadata && payload.public_metadata.role) ||
            payload.role ||
            "";
        const inAllowlist = adminUserIds.length > 0 && adminUserIds.includes(userId);
        const hasAdminRole = String(claimRole).toLowerCase() === "admin";
        const isAdmin = inAllowlist || hasAdminRole;

        if (!isAdmin) {
            return {
                ok: false,
                statusCode: 403,
                isAdmin: false,
                authMethod: "clerk",
                userId,
                error: "Forbidden: your Clerk account does not have admin privileges."
            };
        }

        return {
            ok: true,
            statusCode: 200,
            isAdmin: true,
            authMethod: "clerk",
            userId,
            claims: payload
        };
    }

    // Pre-warm Clerk JWKS signing keys on startup so first /api/auth/verify responds in milliseconds
    if (jwksUrl) {
        fetchJwks(true)
            .then((keys) => {
                console.log(`[Clerk] Pre-warmed ${keys.length} JWKS signing key(s) from ${jwksUrl}.`);
            })
            .catch((err) => {
                console.warn(`[Clerk] Initial JWKS pre-warm skipped (${err.message}); will retry on first request.`);
            });
    }

    return {
        getStatus: () => ({
            configured: Boolean(jwksUrl),
            issuer: rawIssuer || null,
            hasAdminAllowlist: adminUserIds.length > 0
        }),
        async verifyAdminRequest(req) {
            const headers = (req && req.headers) ? req.headers : {};
            const expectedApiKey = (process.env.API_ADMIN_KEY || "").trim();
            const providedApiKey = headers["x-api-key"] ? String(headers["x-api-key"]).trim() : "";

            if (providedApiKey) {
                if (!expectedApiKey) {
                    return {
                        ok: false,
                        statusCode: 503,
                        isAdmin: false,
                        error: "API_ADMIN_KEY is not configured on backend."
                    };
                }
                if (timingSafeEqualStr(providedApiKey, expectedApiKey)) {
                    return {
                        ok: true,
                        statusCode: 200,
                        isAdmin: true,
                        authMethod: "api_key",
                        userId: "api_key_admin"
                    };
                }
                return {
                    ok: false,
                    statusCode: 401,
                    isAdmin: false,
                    error: "Unauthorized: invalid X-API-Key header."
                };
            }

            const authHeader = headers.authorization ? String(headers.authorization).trim() : "";
            if (authHeader.toLowerCase().startsWith("bearer ")) {
                const token = authHeader.slice(7).trim();
                return await verifyClerkJwt(token);
            }

            return {
                ok: false,
                statusCode: 401,
                isAdmin: false,
                error: "Unauthorized: missing Clerk Bearer token or X-API-Key."
            };
        }
    };
}

// ---------------------------------------------------------------------------
// 5. Exported Node-RED Settings
// ---------------------------------------------------------------------------
module.exports = {
    flowFile: "flows.json",
    flowFilePretty: true,

    // Isolate the Flow Editor under `/admin` so public API routes stay strictly separated
    httpAdminRoot: "/admin",
    httpNodeRoot: "/",

    // Security & credentials
    adminAuth: buildAdminAuth(),
    credentialSecret: process.env.NODERED_CREDENTIAL_SECRET || false,

    // CORS for Netlify dashboard REST API calls
    httpNodeCors: buildHttpNodeCors(),

    // Global objects available inside Function nodes via global.get(...)
    functionGlobalContext: {
        fcmHelper: createFcmHelper(),
        clerkAuthHelper: createClerkAuthHelper()
    },

    // Enable both memory (default) and persistent filesystem context if needed later
    contextStorage: {
        default: {
            module: "memory"
        },
        file: {
            module: "localfilesystem"
        }
    },

    editorTheme: {
        page: {
            title: "Lab Safety — Node-RED Backend"
        },
        projects: {
            enabled: false
        }
    },

    logging: {
        console: {
            level: "info",
            metrics: false,
            audit: false
        }
    }
};
