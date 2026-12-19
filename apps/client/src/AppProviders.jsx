import { ClerkProvider } from '@clerk/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router';
import { isDevelopmentBuild } from './lib/environment';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

export function AppProviders({ children }) {
  const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) {
    const isDevelopment = isDevelopmentBuild();
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper px-4 text-berry">
        <div role="alert" className="max-w-md rounded-[22px] border-[2.5px] border-ink bg-blush p-6 text-sm">
          <h1 className="font-display text-xl font-semibold text-berry">
            {isDevelopment ? 'Clerk Configuration Required' : 'PhotoStudio is unavailable'}
          </h1>
          {isDevelopment ? (
            <p className="mt-2 text-berry">
              Add <code className="text-berry">VITE_CLERK_PUBLISHABLE_KEY</code> to your{' '}
              <code className="text-berry">.env</code> file (from your Clerk Dashboard API Keys)
              and restart the dev server.
            </p>
          ) : (
            <p className="mt-2 text-berry">Please try again later.</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: 'var(--primitive-raspberry-rose)',
          colorPrimaryForeground: 'var(--primitive-champagne)',
          colorBackground: 'var(--primitive-champagne)',
          colorInput: 'var(--primitive-champagne)',
          colorForeground: 'var(--primitive-berry-ink)',
          colorMutedForeground: 'var(--primitive-raspberry-dark)',
          fontFamily: 'Nunito, system-ui, sans-serif',
          borderRadius: '1rem',
        },
        elements: {
          cardBox: 'storybook-clerk-card',
          formButtonPrimary: 'storybook-clerk-button',
          formFieldInput: 'storybook-clerk-input',
        },
      }}
      publishableKey={publishableKey}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/sign-in"
    >
      <QueryClientProvider client={queryClient}>
        <BrowserRouter useTransitions={false}>{children}</BrowserRouter>
      </QueryClientProvider>
    </ClerkProvider>
  );
}
