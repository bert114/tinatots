import { clerkClient, getAuth } from '@clerk/express';
import { HttpError } from '../middleware/error-handler.js';

/** Extracts a safe email/username summary from Clerk user metadata or JWT claims. */
export function extractProfileHints(auth, clerkUser) {
  const email =
    clerkUser?.primaryEmailAddress?.emailAddress ??
    clerkUser?.emailAddresses?.[0]?.emailAddress ??
    (typeof auth?.sessionClaims?.email === 'string' ? auth.sessionClaims.email : null);

  const username =
    clerkUser?.username ??
    (typeof auth?.sessionClaims?.username === 'string' ? auth.sessionClaims.username : null);

  return {
    email: email ?? null,
    username: username ?? null,
  };
}

/**
 * Builds Clerk authentication guard and local PostgreSQL JIT user sync middleware.
 * Accepts injectable `getAuthFn` and `fetchClerkUser` for unit and Supertest isolation.
 */
export function createClerkAuthMiddleware({
  usersRepo,
  getAuthFn = getAuth,
  fetchClerkUser = (userId) => clerkClient.users.getUser(userId),
  canFetchClerkProfile = Boolean(process.env.CLERK_SECRET_KEY),
}) {
  function requireClerkAuth(req, _res, next) {
    let auth = null;
    try {
      auth = getAuthFn(req);
    } catch {
      auth = null;
    }

    if (!auth || typeof auth.userId !== 'string' || auth.userId.length === 0) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    req.auth = auth;
    next();
  }

  async function ensureLocalUser(req, _res, next) {
    const userId = req.auth?.userId;
    if (!userId) {
      next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    let clerkUser = null;
    const existing = await usersRepo.findById(userId);
    if (!existing && canFetchClerkProfile) {
      clerkUser = await fetchClerkUser(userId).catch(() => null);
    }

    const hints = extractProfileHints(req.auth, clerkUser);
    req.localUser = await usersRepo.ensureUser({
      id: userId,
      email: hints.email,
      username: hints.username,
    });
    next();
  }

  return { requireClerkAuth, ensureLocalUser };
}
