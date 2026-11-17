import { useAuth } from '@clerk/react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router';
import { SignInView, SignUpView } from './components/auth/ClerkAuthViews';
import { HomePage } from './components/home/HomePage';
import { fetchMe } from './lib/api';

function ProtectedHome() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();

  // Keep JIT PostgreSQL user sync running non-blocking in the background when signed in.
  useQuery({
    queryKey: ['auth', 'me', userId],
    queryFn: () => fetchMe(getToken),
    enabled: Boolean(isLoaded && isSignedIn),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Loading session...
      </div>
    );
  }

  if (!isSignedIn) {
    return <Navigate to="/sign-in" replace />;
  }

  return <HomePage />;
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ProtectedHome />} />
      <Route path="/sign-in/*" element={<SignInView />} />
      <Route path="/sign-up/*" element={<SignUpView />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default App;
