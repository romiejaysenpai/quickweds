import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "crypto";
import { isSchemaMissingError } from "@/lib/photo-portal";
import type { SupabaseClient } from "@supabase/supabase-js";
type PhotoPrincipal = {
  weddingId: string;
  codeId: string;
  principal: string;
  expires: number;
};
const lifetime = 30 * 86400;
function key() {
  const secret =
    process.env.PHOTO_UPLOAD_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE;
  if (!secret) throw new Error("Photo access is unavailable");
  return createHmac("sha256", secret)
    .update("quickweds:photo-upload:v1")
    .digest();
}
export function photoCookieName(weddingId: string, codeId: string) {
  return (
    "qw_photo_" +
    createHash("sha256")
      .update(`${weddingId}:${codeId}`)
      .digest("hex")
      .slice(0, 20)
  );
}
export function createPhotoPrincipal(
  weddingId: string,
  codeId: string,
  principal = `browser:${randomUUID()}`,
) {
  const claims: PhotoPrincipal = {
    weddingId,
    codeId,
    principal,
    expires: Math.floor(Date.now() / 1000) + lifetime,
  };
  const body = Buffer.from(JSON.stringify(claims)).toString("base64url");
  return {
    claims,
    token:
      body + "." + createHmac("sha256", key()).update(body).digest("base64url"),
  };
}
function verifyPhotoCookie(token: string): PhotoPrincipal | null {
  if (!token || token.length > 2048 || !/^[\w-]+\.[\w-]{43}$/.test(token))
    return null;
  try {
    const [body, signature] = token.split(".");
    const actual = Buffer.from(signature, "base64url");
    const expected = createHmac("sha256", key()).update(body).digest();
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
      return null;
    const claims = JSON.parse(
      Buffer.from(body, "base64url").toString(),
    ) as PhotoPrincipal;
    return typeof claims.weddingId === "string" &&
      typeof claims.codeId === "string" &&
      typeof claims.principal === "string" &&
      /^(browser|guest):[\w-]{1,100}$/.test(claims.principal) &&
      Number.isInteger(claims.expires) &&
      claims.expires > Date.now() / 1000 &&
      claims.expires <= Date.now() / 1000 + lifetime
      ? claims
      : null;
  } catch {
    return null;
  }
}
export function readPhotoPrincipal(
  token: string,
  weddingId: string,
  codeId: string,
) {
  const claims = verifyPhotoCookie(token);
  return claims?.weddingId === weddingId && claims.codeId === codeId
    ? claims
    : null;
}

/** Rate-limit hint only. Upload authorization still requires the exact wedding and code. */
export function hasVerifiedPhotoCookie(cookies: { name: string; value: string }[]) {
  return cookies.some(({ name, value }) => {
    if (!name.startsWith("qw_photo_")) return false;
    const claims = verifyPhotoCookie(value);
    return !!claims && name === photoCookieName(claims.weddingId, claims.codeId);
  });
}

/** An optional wall outage must never prevent a normal gallery submission. */
export async function getActivePhotoWall(
  db: SupabaseClient,
  weddingId: string,
) {
  try {
    const { data, error } = await db
      .from("photo_walls")
      .select("id,prompt,paused")
      .eq("wedding_id", weddingId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    if (!data?.id) return null;
    // A stale upload form must not opt the guest into a replacement display.
    const version = createHash("sha256").update(data.id).digest("hex");
    return {
      id: data.id as string,
      version,
      prompt: data.prompt ?? "none",
      paused: data.paused === true,
    };
  } catch (error) {
    if (!isSchemaMissingError(error))
      console.error("Photo wall availability check failed. Keeping projection off.");
    return null;
  }
}
export function photoCodeLimit(value: unknown) {
  if (value == null) return 1000;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 10000)
    throw new Error("Invalid photo sharing limit");
  return n;
}
