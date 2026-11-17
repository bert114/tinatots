import { ClerkProvider } from '@clerk/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

export function AppProviders({ children }) {
  if (!publishableKey) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
        <div className="max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 text-sm">
          <h1 className="text-base font-semibold text-white">Clerk Configuration Required</h1>
          <p className="mt-2 text-zinc-400">
            Add <code className="text-sky-300">VITE_CLERK_PUBLISHABLE_KEY</code> to your{' '}
            <code className="text-sky-300">.env</code> file (from your Clerk Dashboard API Keys)
            and restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  return (
    <ClerkProvider
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/sign-in"
    >
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>{children}</BrowserRouter>
      </QueryClientProvider>
    </ClerkProvider>
  );
}
