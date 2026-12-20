import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axios from 'axios';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { AlbumsView } from '../albums/AlbumsView';
import { PhotoLightbox } from '../gallery/PhotoLightbox';
import { PublicShareView } from './PublicShareView';
import { ShareLinkModal } from './ShareLinkModal';

const mockUseAuth = vi.fn();
const originalAdapter = axios.defaults.adapter;

vi.mock('@clerk/react', () => ({
  useAuth: () => mockUseAuth(),
  SignIn: () => <div data-testid="clerk-sign-in">Clerk Sign In</div>,
  SignUp: () => <div data-testid="clerk-sign-up">Clerk Sign Up</div>,
  UserButton: () => <button type="button">Account Menu</button>,
}));

function renderWithQuery(ui, initialEntries = ['/']) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

function adapterResponse(config, data, status = 200) {
  return {
    data,
    status,
    statusText: status === 200 ? 'OK' : 'Status',
    headers: {},
    config,
  };
}

function makePublicPhoto(id = 'photo_1', allowDownload = true, token = 'tok_1234567890abcdef') {
  const mediaPath = `/api/shares/public/${token}/photos/${id}/media`;
  return {
    id,
    filename: `${id}.jpg`,
    mimeType: 'image/jpeg',
    width: 1600,
    height: 1200,
    caption: 'Capitol sunset booth strip',
    mediaPath,
    downloadPath: allowDownload ? `${mediaPath}?download=true` : null,
    createdAt: '2026-12-10T10:00:00.000Z',
  };
}

describe('Phase 7D Share Links UI (PublicShareView, ShareLinkModal & entry points)', () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: false,
      userId: null,
      getToken: vi.fn().mockResolvedValue(null),
    });
  });

  afterEach(() => {
    axios.defaults.adapter = originalAdapter;
    vi.restoreAllMocks();
  });

  it('renders an unlocked public photo via server-proxied mediaPath with download link and metadata badge', async () => {
    const publicPhoto = makePublicPhoto('photo_sunny', true);
    const fakeApi = {
      shares: {
        getPublic: vi.fn().mockResolvedValue({
          share: {
            token: 'tok_1234567890abcdef',
            targetType: 'photo',
            requiresPin: false,
            unlocked: true,
            allowDownload: true,
            stripExif: true,
            expiresAt: '2026-12-25T00:00:00.000Z',
            photo: publicPhoto,
            album: null,
          },
        }),
        unlockPublic: vi.fn(),
      },
    };

    renderWithQuery(<PublicShareView token="tok_1234567890abcdef" api={fakeApi} />);

    const img = await screen.findByRole('img', { name: /capitol sunset booth strip/i });
    expect(img.getAttribute('src')).toBe(publicPhoto.mediaPath);
    expect(screen.getByText(/photo metadata removed/i)).toBeTruthy();

    const downloadLink = screen.getByRole('link', { name: /download/i });
    expect(downloadLink.getAttribute('href')).toBe(publicPhoto.downloadPath);
    expect(downloadLink.getAttribute('download')).toBe('photo_sunny.jpg');
  });

  it('hides download action when allowDownload is false', async () => {
    const publicPhoto = makePublicPhoto('photo_view_only', false);
    const fakeApi = {
      shares: {
        getPublic: vi.fn().mockResolvedValue({
          share: {
            token: 'tok_1234567890abcdef',
            targetType: 'photo',
            requiresPin: false,
            unlocked: true,
            allowDownload: false,
            stripExif: true,
            expiresAt: null,
            photo: publicPhoto,
            album: null,
          },
        }),
        unlockPublic: vi.fn(),
      },
    };

    renderWithQuery(<PublicShareView token="tok_1234567890abcdef" api={fakeApi} />);

    await screen.findByRole('img', { name: /capitol sunset booth strip/i });
    expect(screen.getByText(/view-only link/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /download/i })).toBeNull();
  });

  it('renders an unlocked album share with photos via mediaPath and conditional download controls', async () => {
    const photoA = makePublicPhoto('photo_a', true);
    const photoB = makePublicPhoto('photo_b', true);
    const fakeApi = {
      shares: {
        getPublic: vi.fn().mockResolvedValue({
          share: {
            token: 'tok_album_1234567890',
            targetType: 'album',
            requiresPin: false,
            unlocked: true,
            allowDownload: true,
            stripExif: true,
            expiresAt: null,
            photo: null,
            album: {
              id: 'alb_1',
              title: 'Graduation Night',
              description: 'Booth memories with friends',
              customDate: '2026-12-01T00:00:00.000Z',
              photos: [photoA, photoB],
            },
          },
        }),
        unlockPublic: vi.fn(),
      },
    };

    renderWithQuery(<PublicShareView token="tok_album_1234567890" api={fakeApi} />);

    expect(await screen.findByRole('heading', { name: 'Graduation Night' })).toBeTruthy();
    expect(screen.getByText('Booth memories with friends')).toBeTruthy();
    expect(screen.getByText(/2 photos/i)).toBeTruthy();

    const downloadPhotoB = screen.getByRole('link', { name: /download photo_b\.jpg/i });
    expect(downloadPhotoB.getAttribute('href')).toBe(photoB.downloadPath);

    // Switch preview to second photo
    fireEvent.click(screen.getByRole('button', { name: /view photo_b\.jpg/i }));
    const images = screen.getAllByRole('img', { name: /capitol sunset booth strip/i });
    expect(images.some((img) => img.getAttribute('src') === photoB.mediaPath)).toBe(true);
  });

  it('handles PIN gate errors (401 invalid, 429 lockout) and unlocks on valid PIN', async () => {
    const unlockedPhoto = makePublicPhoto('photo_secret', true);
    const fakeApi = {
      shares: {
        getPublic: vi.fn().mockResolvedValue({
          share: {
            token: 'tok_pin_1234567890ab',
            targetType: 'photo',
            requiresPin: true,
            unlocked: false,
            allowDownload: true,
            stripExif: true,
            expiresAt: null,
            photo: null,
            album: null,
          },
        }),
        unlockPublic: vi
          .fn()
          .mockRejectedValueOnce({ status: 401, code: 'INVALID_PIN', message: 'Invalid PIN' })
          .mockRejectedValueOnce({
            status: 429,
            code: 'TOO_MANY_ATTEMPTS',
            message: 'Too many failed PIN attempts. Try again later.',
          })
          .mockResolvedValueOnce({
            share: {
              token: 'tok_pin_1234567890ab',
              targetType: 'photo',
              requiresPin: true,
              unlocked: true,
              allowDownload: true,
              stripExif: true,
              expiresAt: null,
              photo: unlockedPhoto,
              album: null,
            },
          }),
      },
    };

    renderWithQuery(<PublicShareView token="tok_pin_1234567890ab" api={fakeApi} />);

    const pinInput = await screen.findByLabelText(/share pin/i);
    expect(screen.queryByRole('img')).toBeNull();

    // Wrong PIN (401)
    fireEvent.change(pinInput, { target: { value: '0000' } });
    fireEvent.click(screen.getByRole('button', { name: /^unlock$/i }));
    expect(await screen.findByText(/incorrect pin/i)).toBeTruthy();

    // Locked out (429)
    fireEvent.change(pinInput, { target: { value: '1111' } });
    fireEvent.click(screen.getByRole('button', { name: /^unlock$/i }));
    expect(await screen.findByText(/too many failed pin attempts/i)).toBeTruthy();

    // Correct PIN
    fireEvent.change(pinInput, { target: { value: '2468' } });
    fireEvent.click(screen.getByRole('button', { name: /^unlock$/i }));

    await waitFor(() => {
      expect(fakeApi.shares.unlockPublic).toHaveBeenLastCalledWith('tok_pin_1234567890ab', '2468');
    });
    const img = await screen.findByRole('img', { name: /capitol sunset booth strip/i });
    expect(img.getAttribute('src')).toBe(unlockedPhoto.mediaPath);
  });

  it('shows friendly expired/revoked (410) and not-found (404) states', async () => {
    const revokedApi = {
      shares: {
        getPublic: vi.fn().mockRejectedValue({
          status: 410,
          code: 'SHARE_LINK_REVOKED',
          message: 'This share link has been revoked',
        }),
      },
    };

    const { unmount } = renderWithQuery(
      <PublicShareView token="tok_revoked_12345678" api={revokedApi} />
    );
    expect(await screen.findByRole('heading', { name: /this share link was revoked/i })).toBeTruthy();
    expect(screen.queryByRole('img')).toBeNull();
    unmount();

    const notFoundApi = {
      shares: {
        getPublic: vi.fn().mockRejectedValue({
          status: 404,
          code: 'SHARE_LINK_NOT_FOUND',
          message: 'Not found',
        }),
      },
    };
    renderWithQuery(<PublicShareView token="tok_missing_12345678" api={notFoundApi} />);
    expect(await screen.findByRole('heading', { name: /share link not found/i })).toBeTruthy();
  });

  it('mounts /s/:token outside Clerk auth inside App', async () => {
    axios.defaults.adapter = async (config) => {
      if (config.url === '/shares/public/tok_route_1234567890') {
        return adapterResponse(config, {
          share: {
            token: 'tok_route_1234567890',
            targetType: 'photo',
            requiresPin: false,
            unlocked: true,
            allowDownload: false,
            stripExif: true,
            expiresAt: null,
            photo: makePublicPhoto('photo_route', false, 'tok_route_1234567890'),
            album: null,
          },
        });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    renderWithQuery(<App />, ['/s/tok_route_1234567890']);

    const img = await screen.findByRole('img', { name: /capitol sunset booth strip/i });
    expect(img.getAttribute('src')).toContain('/api/shares/public/tok_route_1234567890/');
    expect(screen.queryByTestId('clerk-sign-in')).toBeNull();
  });

  it('ShareLinkModal lists links, validates short PIN, creates, copies, and revokes a share link', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const createdLink = {
      id: 'shr_new',
      targetType: 'photo',
      targetId: 'photo_1',
      token: 'tok_created_12345678',
      hasPin: true,
      allowDownload: false,
      stripExif: true,
      status: 'active',
      expiresAt: '2026-12-23T00:00:00.000Z',
      revokedAt: null,
      createdAt: '2026-12-16T00:00:00.000Z',
    };

    let currentLinks = [
      {
        id: 'shr_old',
        targetType: 'photo',
        targetId: 'photo_1',
        token: 'tok_existing_1234567',
        hasPin: false,
        allowDownload: true,
        stripExif: true,
        status: 'active',
        expiresAt: null,
        revokedAt: null,
        createdAt: '2026-12-15T00:00:00.000Z',
      },
    ];

    const fakeApi = {
      shares: {
        list: vi.fn(async () => ({ shareLinks: currentLinks })),
        create: vi.fn(async () => {
          currentLinks = [createdLink, ...currentLinks];
          return { shareLink: createdLink };
        }),
        revoke: vi.fn(async (id) => {
          currentLinks = currentLinks.map((item) =>
            item.id === id ? { ...item, status: 'revoked', revokedAt: '2026-12-16T01:00:00.000Z' } : item
          );
          return { shareLink: currentLinks.find((item) => item.id === id) };
        }),
      },
    };

    renderWithQuery(
      <ShareLinkModal
        isOpen
        targetType="photo"
        targetId="photo_1"
        targetLabel="sunset.jpg"
        onClose={vi.fn()}
        api={fakeApi}
      />
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/sunset\.jpg/i)).toBeTruthy();
    expect(await within(dialog).findByText(/tok_existing_1234567/)).toBeTruthy();

    // Reject too-short PIN client-side
    const pinInput = within(dialog).getByLabelText(/pin protection/i);
    fireEvent.change(pinInput, { target: { value: '12' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /create share link/i }));
    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(fakeApi.shares.create).not.toHaveBeenCalled();

    // Valid PIN + toggle off Allow downloads + submit
    fireEvent.change(pinInput, { target: { value: '9876' } });
    fireEvent.click(within(dialog).getByLabelText(/allow downloads/i));
    fireEvent.click(within(dialog).getByRole('button', { name: /create share link/i }));

    await waitFor(() => {
      expect(fakeApi.shares.create).toHaveBeenCalledWith(
        expect.objectContaining({
          targetType: 'photo',
          targetId: 'photo_1',
          pin: '9876',
          allowDownload: false,
          stripExif: true,
        })
      );
    });

    expect(await within(dialog).findByText(/share link ready/i)).toBeTruthy();
    const copyButtons = within(dialog).getAllByRole('button', { name: /copy link/i });
    fireEvent.click(copyButtons[0]);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(
        expect.stringContaining('/s/tok_created_12345678')
      );
    });

    // Revoke link requires confirmation
    const revokeButtons = within(dialog).getAllByRole('button', { name: /^revoke$/i });
    fireEvent.click(revokeButtons[0]);
    const confirmDialog = screen.getByRole('alertdialog', { name: /Revoke this share link/i });
    expect(within(confirmDialog).getByRole('button', { name: 'Keep Link' })).toHaveFocus();
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Revoke Link' }));
    await waitFor(() => {
      expect(fakeApi.shares.revoke).toHaveBeenCalledWith('shr_new');
    });
  });

  it('PhotoLightbox shows Share Link button only for non-trashed photos and calls onOpenShareLink', () => {
    const activePhoto = {
      id: 'photo_active',
      filename: 'booth.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 1024,
      editedBytes: 0,
      width: 800,
      height: 600,
      capturedAt: '2026-12-10T00:00:00.000Z',
      caption: null,
      tags: [],
      isTrashed: false,
      trashedAt: null,
      createdAt: '2026-12-10T00:00:00.000Z',
      updatedAt: '2026-12-10T00:00:00.000Z',
      viewUrl: 'https://cdn.example.com/booth.jpg',
      thumbnailUrl: 'https://cdn.example.com/booth-thumb.webp',
    };

    const onOpenShareLink = vi.fn();
    const { rerender } = render(
      <PhotoLightbox
        photo={activePhoto}
        photos={[activePhoto]}
        activeIndex={0}
        onClose={vi.fn()}
        onOpenShareLink={onOpenShareLink}
      />
    );

    const shareLinkBtn = screen.getByRole('button', { name: /share link/i });
    fireEvent.click(shareLinkBtn);
    expect(onOpenShareLink).toHaveBeenCalledWith(activePhoto);

    rerender(
      <PhotoLightbox
        photo={{ ...activePhoto, isTrashed: true, trashedAt: '2026-12-11T00:00:00.000Z' }}
        photos={[activePhoto]}
        activeIndex={0}
        onClose={vi.fn()}
        onOpenShareLink={onOpenShareLink}
      />
    );
    expect(screen.queryByRole('button', { name: /share link/i })).toBeNull();
  });

  it('AlbumsView opens ShareLinkModal for the current album from the Album menu', async () => {
    mockUseAuth.mockReturnValue({
      isLoaded: true,
      isSignedIn: true,
      userId: 'user_maya',
      getToken: vi.fn().mockResolvedValue('clerk-jwt-token'),
    });

    axios.defaults.adapter = async (config) => {
      if (config.url === '/albums') {
        return adapterResponse(config, { albums: [] });
      }
      if (config.url === '/albums/alb_1') {
        return adapterResponse(config, {
          album: {
            id: 'alb_1',
            title: 'Baguio Trip',
            description: 'Cold weather snaps',
            customDate: '2026-12-01T00:00:00.000Z',
            coverPhotoId: null,
            coverThumbnailUrl: null,
            sortPreference: 'date_taken_desc',
            photoCount: 0,
            createdAt: '2026-12-01T00:00:00.000Z',
            updatedAt: '2026-12-01T00:00:00.000Z',
          },
          photos: [],
        });
      }
      if (config.url?.startsWith('/shares')) {
        return adapterResponse(config, { shareLinks: [] });
      }
      throw new Error(`Unexpected request: ${config.url}`);
    };

    renderWithQuery(<AlbumsView selectedAlbumId="alb_1" onSelectAlbum={vi.fn()} />);

    const albumMenuBtn = await screen.findByRole('button', { name: /album menu/i });
    fireEvent.click(albumMenuBtn);

    const shareMenuItem = await screen.findByRole('menuitem', { name: /share link/i });
    fireEvent.click(shareMenuItem);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/album: baguio trip/i)).toBeTruthy();
  });
});
