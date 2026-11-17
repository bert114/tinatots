import { UserButton } from '@clerk/react';

export function HomePage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-zinc-950 px-4 text-zinc-100">
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
        <UserButton />
      </div>

      <h1 className="text-center text-4xl font-bold tracking-tight text-white sm:text-6xl">
        Welcome to PhotoStudio
      </h1>
    </div>
  );
}
