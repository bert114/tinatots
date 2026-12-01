import { useAuth } from '@clerk/react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router';
import { SignInView, SignUpView } from './components/auth/ClerkAuthViews';
import { HomePage } from './components/home/HomePage';
import { useApiClient } from './lib/api';

function ProtectedHome({ view = 'library' }) {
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
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center bg-[#FBF4EB] p-6 text-sm font-bold text-[#6B1B3D]"
      >
        <span className="inline-flex items-center gap-2 rounded-full border-2 border-[#C43670] bg-[#FBD9E5] px-5 py-2.5">
          Loading PhotoStudio...
        </span>
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />;
  }

  return (
    <HomePage
      view={view}
      user={meQuery.data ?? null}
      isMeLoading={meQuery.isLoading}
      isMeError={meQuery.isError}
    />
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedHome view="library" />} />
      <Route path="/library" element={<ProtectedHome view="library" />} />
      <Route path="/albums" element={<ProtectedHome view="albums" />} />
      <Route path="/albums/:albumId" element={<ProtectedHome view="albums" />} />
      <Route path="/booth" element={<ProtectedHome view="booth" />} />
      <Route path="/trash" element={<ProtectedHome view="trash" />} />
      <Route path="/sign-in/*" element={<SignInView />} />
      <Route path="/sign-up/*" element={<SignUpView />} />
      <Route path="*" element={<Navigate to="/library" replace />} />
    </Routes>
  );
}

export default App;
