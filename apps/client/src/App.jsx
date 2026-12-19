import { useAuth } from '@clerk/react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router';
import { SignInView, SignUpView } from './components/auth/ClerkAuthViews';
import { TogetherGuestView } from './components/booth/TogetherGuestView';
import { HomePage } from './components/home/HomePage';
import { LandingPage } from './components/landing/LandingPage';
import { PublicShareView } from './components/shares/PublicShareView';
import { useApiClient } from './lib/api';

function SessionLoader() {
  return (
    <div
      role="status"
      className="flex min-h-screen items-center justify-center bg-[#FBF4EB] p-6 text-sm font-bold text-[#6B1B3D]"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-[22px] border-[2.5px] border-ink bg-paper">
        <div className="flex items-center gap-3 border-b-2 border-ink bg-blush px-5 py-3 font-display text-lg">
          <img src="/favicon.svg" alt="" width="36" height="36" />
          Loading PhotoStudio...
        </div>
        <div aria-hidden="true" className="grid grid-cols-3 gap-2 p-4">
          {Array.from({ length: 3 }, (_, index) => (
            <span key={index} className="bs-skeleton aspect-square rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

// Keeps the same ProtectedHome instance across /, /library, /albums, /booth, and /trash
// so HomePage state (open filter shelf, per-view filters) survives signed-in navigation.
function ProtectedHome({ view = 'library', publicFallback = null }) {
  const { isLoaded, isSignedIn, userId } = useAuth();
  const api = useApiClient();

  // Keep JIT PostgreSQL user sync running non-blocking in the background when signed in.
  const meQuery = useQuery({
    queryKey: ['auth', 'me', userId],
    queryFn: () => api.auth.me(),
    enabled: Boolean(isLoaded && isSignedIn),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (!isLoaded) {
    return <SessionLoader />;
  }

  if (!isSignedIn) {
    return publicFallback ?? <Navigate to="/sign-in" replace />;
  }

  return (
    <HomePage
      view={view}
      user={meQuery.data ?? null}
      isMeLoading={meQuery.isLoading}
      isMeError={meQuery.isError}
      onRetryMe={() => meQuery.refetch()}
    />
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedHome view="library" publicFallback={<LandingPage />} />} />
      <Route path="/welcome" element={<LandingPage />} />
      <Route path="/library" element={<ProtectedHome view="library" />} />
      <Route path="/albums" element={<ProtectedHome view="albums" />} />
      <Route path="/albums/:albumId" element={<ProtectedHome view="albums" />} />
      <Route path="/booth" element={<ProtectedHome view="booth" />} />
      <Route path="/trash" element={<ProtectedHome view="trash" />} />
      <Route path="/together/:token" element={<TogetherGuestView />} />
      <Route path="/s/:token" element={<PublicShareView />} />
      <Route path="/sign-in/*" element={<SignInView />} />
      <Route path="/sign-up/*" element={<SignUpView />} />
      <Route path="*" element={<Navigate to="/library" replace />} />
    </Routes>
  );
}

export default App;
