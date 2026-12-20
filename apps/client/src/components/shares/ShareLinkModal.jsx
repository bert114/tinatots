import { SHARE_PIN_MAX_LENGTH, SHARE_PIN_MIN_LENGTH } from '@photostudio/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Check,
  Clock,
  Copy,
  Link2,
  Lock,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useApiClient } from '../../lib/api';
import { formatShortDate } from '../../lib/format';
import { useDialogFocusTrap } from '../../lib/use-dialog-focus-trap';
import { ConfirmDialog } from '../common/ConfirmDialog';

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires', hours: null },
  { value: '24h', label: '24 hours', hours: 24 },
  { value: '7d', label: '7 days', hours: 24 * 7 },
  { value: '30d', label: '30 days', hours: 24 * 30 },
];

const STATUS_BADGE_MAP = {
  active: {
    label: 'Active',
    className: 'border-[#C43670] bg-[#F3CC97] text-[#6B1B3D]',
  },
  expired: {
    label: 'Expired',
    className: 'border-[#C43670] bg-[#FBC2D6] text-[#6B1B3D]',
  },
  revoked: {
    label: 'Revoked',
    className: 'border-[#C43670]/60 bg-[#FBF4EB] text-[#9B2656]',
  },
};

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

function buildPublicShareUrl(token) {
  const path = `/s/${encodeURIComponent(token)}`;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}${path}`;
  }
  return path;
}

function resolveExpiresAtIso(expiryOption) {
  const match = EXPIRY_OPTIONS.find((item) => item.value === expiryOption);
  if (!match || !match.hours) {
    return null;
  }
  return new Date(Date.now() + match.hours * 3600_000).toISOString();
}

function ShareLinkModalDialog({
  api,
  targetType,
  targetId,
  targetLabel = '',
  onClose,
  returnFocusRef = null,
}) {
  const queryClient = useQueryClient();
  const dialogRef = useRef(null);
  const closeBtnRef = useRef(null);
  const headingId = useId();
  const pinInputId = useId();
  const expirySelectId = useId();

  const [pin, setPin] = useState('');
  const [expiryOption, setExpiryOption] = useState('7d');
  const [allowDownload, setAllowDownload] = useState(true);
  const [stripExif, setStripExif] = useState(true);
  const [formError, setFormError] = useState(null);
  const [createdLink, setCreatedLink] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [copyError, setCopyError] = useState(null);
  const [pendingRevokeLink, setPendingRevokeLink] = useState(null);
  const pendingRevokeTriggerRef = useRef(null);

  const listQuery = useQuery({
    queryKey: ['shares', 'list', targetType, targetId],
    queryFn: () => api.shares.list({ targetType, targetId }),
    enabled: Boolean(targetType && targetId),
  });

  const createMutation = useMutation({
    mutationFn: (payload) => api.shares.create(payload),
    onSuccess: (data) => {
      const nextLink = data?.shareLink ?? null;
      setPin('');
      setFormError(null);
      setCreatedLink(nextLink);
      queryClient.invalidateQueries({ queryKey: ['shares', 'list', targetType, targetId] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (shareId) => api.shares.revoke(shareId),
    onSuccess: (_data, revokedId) => {
      setCreatedLink((prev) => (prev?.id === revokedId ? null : prev));
      setPendingRevokeLink(null);
      queryClient.invalidateQueries({ queryKey: ['shares', 'list', targetType, targetId] });
    },
  });

  const isMutating = createMutation.isPending || revokeMutation.isPending;

  useDialogFocusTrap({
    isOpen: !pendingRevokeLink,
    dialogRef,
    initialFocusRef: closeBtnRef,
    returnFocusRef,
    onClose,
    isDisabled: isMutating,
  });

  async function handleCopyUrl(link) {
    const shareUrl = buildPublicShareUrl(link.token);
    setCopyError(null);
    if (!navigator?.clipboard?.writeText) {
      setCopyError('Clipboard access is unavailable here — copy the URL below manually.');
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(link.id);
    } catch {
      setCopyError('Could not copy automatically — copy the URL below manually.');
    }
  }

  function handleCreateSubmit(event) {
    event.preventDefault();
    const trimmedPin = pin.trim();
    if (
      trimmedPin.length > 0 &&
      (trimmedPin.length < SHARE_PIN_MIN_LENGTH || trimmedPin.length > SHARE_PIN_MAX_LENGTH)
    ) {
      setFormError(
        `PIN must be between ${SHARE_PIN_MIN_LENGTH} and ${SHARE_PIN_MAX_LENGTH} characters, or leave blank for a public link.`
      );
      return;
    }
    setFormError(null);
    createMutation.reset();
    createMutation.mutate({
      targetType,
      targetId,
      pin: trimmedPin || null,
      expiresAt: resolveExpiresAtIso(expiryOption),
      allowDownload,
      stripExif,
    });
  }

  const shareLinks = listQuery.data?.shareLinks ?? [];
  const mutationError =
    formError ||
    createMutation.error?.message ||
    (!pendingRevokeLink ? revokeMutation.error?.message : null) ||
    null;

  return (
    <div
      data-motion-dialog=""
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-[#2A1620]/75 p-3 sm:p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isMutating) {
          onClose?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[24px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] shadow-[0_6px_0_#6B1B3D]"
      >
        <div className="flex items-center justify-between gap-3 border-b-[2.5px] border-[#C43670] bg-[#FBD9E5] px-5 py-3.5">
          <div className="min-w-0">
            <h2 id={headingId} className="flex items-center gap-2 font-display text-lg font-extrabold">
              <Link2 className="h-5 w-5 shrink-0 text-[#C43670]" aria-hidden="true" />
              <span>Share Link</span>
            </h2>
            {targetLabel ? (
              <p className="truncate text-xs font-bold text-[#9B2656]">
                {targetType === 'album' ? 'Album' : 'Photo'}: {targetLabel}
              </p>
            ) : null}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Close share link dialog"
            disabled={isMutating}
            onClick={() => onClose?.()}
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-45 ${FOCUS_RING}`}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {createdLink ? (
            <div className="rounded-[20px] border-2 border-[#C43670] bg-[#F3CC97]/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wide text-[#6B1B3D]">
                  Share link ready
                </p>
                <button
                  type="button"
                  onClick={() => handleCopyUrl(createdLink)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#FBD9E5] ${FOCUS_RING}`}
                >
                  {copiedId === createdLink.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#C43670]" aria-hidden="true" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy link
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 break-all rounded-[12px] border border-[#C43670]/50 bg-[#FBF4EB] px-3 py-1.5 font-mono text-xs text-[#6B1B3D]">
                {buildPublicShareUrl(createdLink.token)}
              </p>
            </div>
          ) : null}

          <form
            onSubmit={handleCreateSubmit}
            className="space-y-3.5 rounded-[20px] border-2 border-[#C43670] bg-[#FBD9E5]/55 p-4"
          >
            <h3 className="text-sm font-extrabold text-[#6B1B3D]">Create a link</h3>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor={pinInputId} className="block text-xs font-bold text-[#6B1B3D]">
                  PIN protection (optional)
                </label>
                <input
                  id={pinInputId}
                  type="password"
                  autoComplete="off"
                  value={pin}
                  onChange={(event) => {
                    setPin(event.target.value);
                    if (formError) {
                      setFormError(null);
                    }
                  }}
                  placeholder={`Optional PIN (${SHARE_PIN_MIN_LENGTH}–${SHARE_PIN_MAX_LENGTH} characters)`}
                  disabled={createMutation.isPending}
                  className={`mt-1 min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-semibold text-[#6B1B3D] placeholder:text-[#9B2656] ${FOCUS_RING}`}
                />
              </div>

              <div>
                <label htmlFor={expirySelectId} className="block text-xs font-bold text-[#6B1B3D]">
                  Expiration
                </label>
                <select
                  id={expirySelectId}
                  value={expiryOption}
                  onChange={(event) => setExpiryOption(event.target.value)}
                  disabled={createMutation.isPending}
                  className={`mt-1 min-h-11 w-full rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-sm font-bold text-[#6B1B3D] ${FOCUS_RING}`}
                >
                  {EXPIRY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D]">
                <input
                  type="checkbox"
                  checked={allowDownload}
                  onChange={(event) => setAllowDownload(event.target.checked)}
                  disabled={createMutation.isPending}
                  className={`h-4 w-4 accent-[#C43670] ${FOCUS_RING}`}
                />
                <span>Allow downloads</span>
              </label>

              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 text-xs font-bold text-[#6B1B3D]">
                <input
                  type="checkbox"
                  checked={stripExif}
                  onChange={(event) => setStripExif(event.target.checked)}
                  disabled={createMutation.isPending}
                  className={`h-4 w-4 accent-[#C43670] ${FOCUS_RING}`}
                />
                <span>Remove location and camera details</span>
              </label>
            </div>

            {mutationError ? (
              <p
                role="alert"
                className="flex items-center gap-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBC2D6] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#C43670]" aria-hidden="true" />
                <span>{mutationError}</span>
              </p>
            ) : null}

            {copyError ? (
              <p
                role="status"
                className="rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-bold text-[#6B1B3D]"
              >
                {copyError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={createMutation.isPending}
              className={`inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-4 py-2 text-sm font-extrabold text-[#6B1B3D] shadow-[0_2px_0_#C43670] hover:bg-[#F283AF] disabled:opacity-50 ${FOCUS_RING}`}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              {createMutation.isPending ? 'Creating link…' : 'Create Share Link'}
            </button>
          </form>

          <section aria-label="Existing share links" className="space-y-2.5">
            <h3 className="text-sm font-extrabold text-[#6B1B3D]">Your links</h3>

            {listQuery.isLoading ? (
              <p role="status" className="text-xs font-bold text-[#9B2656]">
                Loading existing share links…
              </p>
            ) : listQuery.error ? (
              <div
                role="alert"
                className="rounded-[16px] border-2 border-[#C43670] bg-[#FBC2D6] p-3 text-xs font-bold text-[#6B1B3D]"
              >
                {listQuery.error.message || 'Unable to load share links.'}
              </div>
            ) : shareLinks.length === 0 ? (
              <p className="rounded-[16px] border-2 border-dashed border-[#C43670]/50 bg-[#FBF4EB] px-4 py-3 text-xs font-semibold text-[#9B2656]">
                No share links created yet for this {targetType}.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {shareLinks.map((link) => {
                  const statusMeta = STATUS_BADGE_MAP[link.status] ?? STATUS_BADGE_MAP.active;
                  const shareUrl = buildPublicShareUrl(link.token);
                  const isActive = link.status === 'active';
                  const isRevokingThis =
                    revokeMutation.isPending && revokeMutation.variables === link.id;
                  return (
                    <li
                      key={link.id}
                      className="space-y-2 rounded-[18px] border-2 border-[#C43670] bg-[#FBF4EB] p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          {link.hasPin ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#C43670] bg-[#FBD9E5] px-2.5 py-0.5 text-[#6B1B3D]">
                              <Lock className="h-3 w-3" aria-hidden="true" />
                              PIN
                            </span>
                          ) : null}
                          <span className="inline-flex items-center rounded-full border border-[#C43670]/50 bg-[#FBF4EB] px-2.5 py-0.5 text-[#6B1B3D]">
                            {link.allowDownload ? 'Downloads on' : 'View-only'}
                          </span>
                          {link.stripExif ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#C43670]/50 bg-[#FBF4EB] px-2.5 py-0.5 text-[#6B1B3D]">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              Photo metadata removed
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1 text-[#9B2656]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            {link.expiresAt ? `Expires ${formatShortDate(link.expiresAt)}` : 'No expiry'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={!isActive}
                            onClick={() => handleCopyUrl(link)}
                            className={`inline-flex min-h-9 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-3 py-1 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F283AF] disabled:cursor-not-allowed disabled:opacity-45 ${FOCUS_RING}`}
                          >
                            {copiedId === link.id ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Copied!
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                Copy link
                              </>
                            )}
                          </button>

                          {isActive ? (
                            <button
                              type="button"
                              disabled={revokeMutation.isPending}
                              onClick={(event) => {
                                pendingRevokeTriggerRef.current = event.currentTarget;
                                revokeMutation.reset();
                                setPendingRevokeLink(link);
                              }}
                              className={`inline-flex min-h-9 items-center gap-1 rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 text-xs font-extrabold text-[#C43670] hover:bg-[#FBC2D6] hover:text-[#6B1B3D] disabled:opacity-45 ${FOCUS_RING}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              {isRevokingThis ? 'Revoking…' : 'Revoke'}
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <p className="break-all rounded-[12px] border border-[#C43670]/35 bg-[#FBD9E5]/35 px-2.5 py-1 font-mono text-[11px] text-[#6B1B3D]">
                        {shareUrl}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingRevokeLink)}
        title="Revoke this share link?"
        description={
          <p>
            Anyone with this link will immediately lose access to this {targetType}. You can create
            a new link later if needed.
          </p>
        }
        confirmLabel="Revoke Link"
        pendingLabel="Revoking…"
        cancelLabel="Keep Link"
        isPending={revokeMutation.isPending}
        error={revokeMutation.error}
        returnFocusRef={pendingRevokeTriggerRef}
        onCancel={() => {
          setPendingRevokeLink(null);
          revokeMutation.reset();
        }}
        onConfirm={() => {
          if (pendingRevokeLink) {
            revokeMutation.mutate(pendingRevokeLink.id);
          }
        }}
      />
    </div>
  );
}

function ShareLinkModalWithAuth(props) {
  const api = useApiClient();
  return <ShareLinkModalDialog {...props} api={api} />;
}

/** Owner dialog for creating, copying, and revoking expiring/PIN share links on a photo or album. */
export function ShareLinkModal({
  isOpen,
  targetType,
  targetId,
  targetLabel = '',
  onClose,
  returnFocusRef = null,
  api = null,
}) {
  if (!isOpen || !targetId) {
    return null;
  }

  if (api) {
    return (
      <ShareLinkModalDialog
        api={api}
        targetType={targetType}
        targetId={targetId}
        targetLabel={targetLabel}
        onClose={onClose}
        returnFocusRef={returnFocusRef}
      />
    );
  }

  return (
    <ShareLinkModalWithAuth
      targetType={targetType}
      targetId={targetId}
      targetLabel={targetLabel}
      onClose={onClose}
      returnFocusRef={returnFocusRef}
    />
  );
}

export default ShareLinkModal;
