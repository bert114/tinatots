import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FolderOpen,
  Images,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { DEFAULT_QUOTA_BYTES, MAX_BATCH_FILES, MAX_UPLOAD_BYTES } from '@photostudio/shared';
import { fetchHealth } from './lib/api';

const UPCOMING_MODULES = [
  {
    name: 'Gallery & Search',
    description: 'Lazy thumbnails, EXIF inspector, date filters, and 30-day Trash.',
    icon: Images,
    phase: 'Phase 3',
  },
  {
    name: 'Albums',
    description: 'Custom event dates, auto-fallback covers, and batch ZIP export.',
    icon: FolderOpen,
    phase: 'Phase 4',
  },
  {
    name: 'Photo Booth',
    description: 'Live WebGL filters, countdown timer, mirror toggle, and instant save.',
    icon: Camera,
    phase: 'Phase 5',
  },
  {
    name: 'Studio Editor',
    description: '60 fps Konva layers, overlays, emojis, resize, and <= Target KB compression.',
    icon: Sliders,
    phase: 'Phase 6',
  },
];

export function App() {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['health'],
    queryFn: fetchHealth,
    retry: false,
  });

  const maxUploadMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
  const quotaGb = Math.round(DEFAULT_QUOTA_BYTES / (1024 * 1024 * 1024));

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-400/30 bg-sky-500/10 text-sky-400">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-white">PhotoStudio</h1>
              <p className="text-xs text-zinc-400">Non-Destructive Vault, Booth &amp; Studio</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs font-medium text-zinc-300">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Phase 1 Foundation
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6">
        <section
          aria-labelledby="system-status-heading"
          className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 id="system-status-heading" className="text-base font-semibold text-white">
                System Connectivity
              </h2>
              <p className="mt-1 text-sm text-zinc-400">
                Verifies React PWA → Vite <code className="text-sky-300">/api</code> proxy →
                Express Server → PostgreSQL.
              </p>
            </div>

            <button
              type="button"
              onClick={() => void refetch()}
              disabled={isFetching}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh Status
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Server API
              </p>
              <div className="mt-2 flex items-center gap-2">
                {isLoading ? (
                  <span className="text-sm text-zinc-300">Checking /api/health...</span>
                ) : isError ? (
                  <>
                    <AlertTriangle className="h-4 w-4 text-rose-400" aria-hidden="true" />
                    <span className="text-sm font-medium text-rose-300">
                      Unreachable ({error instanceof Error ? error.message : 'Network error'})
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="text-sm font-medium text-emerald-300">
                      {data?.service} ({data?.status})
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                PostgreSQL
              </p>
              <div className="mt-2 flex items-center gap-2">
                {isLoading ? (
                  <span className="text-sm text-zinc-300">Checking pool...</span>
                ) : data?.database === 'connected' ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <span className="text-sm font-medium text-emerald-300">
                      Connected ({data.migrationsApplied} migration
                      {data.migrationsApplied === 1 ? '' : 's'})
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    <span className="text-sm font-medium text-amber-300">Disconnected</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                Configured Limits
              </p>
              <p className="mt-2 text-sm font-medium text-zinc-200">
                {maxUploadMb} MB/photo · {MAX_BATCH_FILES} batch · {quotaGb} GB quota
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="roadmap-heading">
          <h2 id="roadmap-heading" className="text-base font-semibold text-white">
            MVP Workspace Modules
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Next up: Phase 2 adds E.164 SMS 2FA authentication (`AUTH-01`–`AUTH-04`).
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {UPCOMING_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <article
                  key={mod.name}
                  className="flex items-start gap-4 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4"
                >
                  <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-sky-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-medium text-white">{mod.name}</h3>
                      <span className="rounded bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                        {mod.phase}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-zinc-400">{mod.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
export default App;
