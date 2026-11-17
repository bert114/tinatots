import { SignIn, SignUp, useAuth } from '@clerk/react';
import { Camera, ShieldCheck } from 'lucide-react';
import { Navigate } from 'react-router';

function ClerkAuthFrame({ children }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (isLoaded && isSignedIn) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-10 text-zinc-100">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-400">
          <Camera className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-white">PhotoStudio</h1>
          <p className="flex items-center gap-1 text-xs text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Protected by Clerk Authentication &amp; 2FA
          </p>
        </div>
      </div>
      {children}
    </div>
  );
}

export function SignInView() {
  return (
    <ClerkAuthFrame>
      <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" fallbackRedirectUrl="/" />
    </ClerkAuthFrame>
  );
}

export function SignUpView() {
  return (
    <ClerkAuthFrame>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" fallbackRedirectUrl="/" />
    </ClerkAuthFrame>
  );
}
