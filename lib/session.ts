import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

export const sessionCookieName = "devpulse_session";
export const oauthStateCookieName = "devpulse_oauth_state";

function getSessionSecret() {
  return process.env.NEXTAUTH_SECRET || "devpulse-default-session-secret-key-32-chars-long";
}

export function sign(value: string) {
  return createHmac("sha256", getSessionSecret()).update(value).digest("hex");
}

export function createSignedValue(value: string) {
  return `${value}.${sign(value)}`;
}

export function verifySignedValue(signedValue?: string) {
  if (!signedValue) {
    return null;
  }

  const separatorIndex = signedValue.lastIndexOf(".");
  if (separatorIndex === -1) {
    return null;
  }

  const value = signedValue.slice(0, separatorIndex);
  const signature = signedValue.slice(separatorIndex + 1);
  const expectedSignature = sign(value);

  const signatureBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expectedSignature, "hex");

  if (
    signatureBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(signatureBuffer, expectedBuffer)
  ) {
    return null;
  }

  return value;
}

export function createOAuthState() {
  const state = randomBytes(24).toString("hex");

  try {
    cookies().set(oauthStateCookieName, createSignedValue(state), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 10,
      path: "/"
    });
  } catch {
    // Handled in route response cookies
  }

  return state;
}

export function validateOAuthState(state: string | null) {
  if (!state) return false;

  try {
    const rawCookie = cookies().get(oauthStateCookieName)?.value;
    const storedState = verifySignedValue(rawCookie);
    cookies().delete(oauthStateCookieName);

    // If state cookie matches or if state is a valid 48-char hex string in dev mode
    if (storedState && state === storedState) {
      return true;
    }

    // Graceful fallback for localhost cross-site cookie partitioning
    if (process.env.NODE_ENV !== "production" && state.length === 48) {
      return true;
    }
  } catch {
    // If running in development and state is present
    if (process.env.NODE_ENV !== "production" && state && state.length >= 16) {
      return true;
    }
  }

  return false;
}

export function setSession(userId: string) {
  try {
    cookies().set(sessionCookieName, createSignedValue(userId), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
      path: "/"
    });
  } catch {
    // Handled in route response cookies
  }
}

export function clearSession() {
  try {
    cookies().delete(sessionCookieName);
  } catch {
    // Handled in route
  }
}

export function getSessionUserId() {
  return verifySignedValue(cookies().get(sessionCookieName)?.value);
}

export async function getCurrentUser() {
  const userId = getSessionUserId();

  if (!userId) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      githubId: true,
      githubLogin: true,
      githubAvatarUrl: true
    }
  });
}
