import { SignIn, SignUp, useAuth } from '@clerk/react';
import { MeterCapybaraCamera } from '../landing/StorybookIllustrations';
import { Navigate } from 'react-router';
import { PageLink as Link } from '../PageLink';

function ClerkAuthFrame({ children }) {
  const { isLoaded, isSignedIn } = useAuth();

  if (isLoaded && isSignedIn) {
    return <Navigate to="/" replace />;
  }

  return (
    <main className="auth-planner">
      <div className="auth-bookplate">
        <Link to="/welcome" className="auth-brand">
          <img src="/favicon.svg" alt="" width="44" height="44" />
          PhotoStudio
        </Link>
        <MeterCapybaraCamera className="auth-illustration" />
        <p className="font-bold">Your private photo vault</p>
      </div>
      <section aria-label="Account access" className="auth-form">
        {children}
      </section>
    </main>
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
