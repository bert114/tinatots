import { clerkClient, getAuth } from '@clerk/express';
import { createAuthQueries } from '../modules/auth/auth.queries.js';
import { HttpError } from './error-handler.js';

const defaultUsersRepo = createAuthQueries();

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

/** Verifies Clerk authentication state before allowing access to private routes. */
export function requireClerkAuth(req, _res, next) {
  const getAuthFn = req.app?.locals?.deps?.getAuthFn ?? getAuth;
  let auth = null;
  let authError = null;

  try {
    auth = getAuthFn(req);
  } catch (err) {
    auth = null;
    authError = err;
  }

  if (!auth || typeof auth.userId !== 'string' || auth.userId.length === 0) {
    const cause =
      authError ??
      new Error(
        'Clerk session missing or unauthenticated (getAuth(req).userId was empty; verify Authorization Bearer token and CLERK_* keys)'
      );
    next(new HttpError(401, 'UNAUTHORIZED', 'Authentication required', undefined, cause));
    return;
  }

  req.auth = auth;
  next();
}

/** JIT-syncs the authenticated Clerk user into local PostgreSQL quota storage. */
export async function ensureLocalUser(req, _res, next) {
  try {
    const deps = req.app?.locals?.deps ?? {};
    const usersRepo = deps.usersRepo ?? defaultUsersRepo;
    const fetchClerkUser = deps.fetchClerkUser ?? ((id) => clerkClient.users.getUser(id));
    const canFetchClerkProfile =
      deps.canFetchClerkProfile ?? Boolean(process.env.CLERK_SECRET_KEY);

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
  } catch (err) {
    next(err);
  }
}
