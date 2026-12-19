import { changeSurface } from '../../lib/surface-motion';
import { UserButton, useAuth } from '@clerk/react';
import { MAX_BATCH_FILES, MAX_UPLOAD_BYTES, TRASH_RETENTION_DAYS } from '@photostudio/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckSquare,
  Download,
  FolderPlus,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { useApiClient } from '../../lib/api';
import { triggerBlobDownload } from '../../lib/download';
import {
  DEFAULT_PHOTO_FILTERS,
  formatBytes,
  getActivePhotoFilterChips,
  hasActivePhotoFilters,
} from '../../lib/format';
import { resolvePhotoExportFilename, sharePhotoBlob } from '../../lib/web-share';
import { AlbumsView } from '../albums/AlbumsView';
import { PhotoBoothView } from '../booth/PhotoBoothView';
import { StudioEditorModal } from '../editor/StudioEditorModal';
import { PhotoFilterBar } from '../gallery/PhotoFilterBar';
import { PhotoGrid } from '../gallery/PhotoGrid';
import { PhotoLightbox } from '../gallery/PhotoLightbox';
import { QuotaBadge } from '../gallery/QuotaBadge';
import { UploadDropzone } from '../gallery/UploadDropzone';
import { usePhotoUploadQueue } from '../gallery/use-photo-upload-queue';
import { ShareLinkModal } from '../shares/ShareLinkModal';
import {
  AlbumFolderIcon,
  BoothCameraIcon,
  CapybaraMascot,
  MeterCapybaraCamera,
  CheckmarkSvg,
  FooterCapybaraCameraScene,
  FooterTreesLeft,
  PuffyCloud,
  TrashBinIcon,
  TwinBudsSticker,
  VaultFrameIcon,
} from '../landing/StorybookIllustrations';

const SEARCH_DEBOUNCE_MS = 250;
const PHOTO_PAGE_SIZE = 60;
const MAX_UPLOAD_MB = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

const VIEW_TABS = [
  { id: 'library', label: 'Library', railLabel: 'library', path: '/library', icon: VaultFrameIcon },
  { id: 'albums', label: 'Albums', railLabel: 'albums', path: '/albums', icon: AlbumFolderIcon },
  { id: 'booth', label: 'Photo Booth', railLabel: 'booth', path: '/booth', icon: BoothCameraIcon },
  { id: 'trash', label: 'Trash', railLabel: 'trash', path: '/trash', icon: TrashBinIcon },
];

const VIEW_PATHS = Object.fromEntries(VIEW_TABS.map((tab) => [tab.id, tab.path]));

function resolveViewFromPathname(pathname) {
  if (pathname.startsWith('/albums')) {
    return 'albums';
  }
  if (pathname.startsWith('/booth')) {
    return 'booth';
  }
  if (pathname.startsWith('/trash')) {
    return 'trash';
  }
  return 'library';
}

const RAIL_COLLAPSED_STORAGE_KEY = 'photostudio:nav-rail-collapsed';

function readSavedRailCollapsed() {
  if (typeof window === 'undefined') {
    return true;
  }
  try {
    const raw = window.localStorage.getItem(RAIL_COLLAPSED_STORAGE_KEY);
    if (raw === null) {
      return true;
    }
    return raw !== 'false';
  } catch {
    return true;
  }
}

function formatCompactCountBadge(label) {
  const text = String(label ?? '');
  const fractionMatch = text.match(/(\d+)\s+of\s+(\d+)/i);
  if (fractionMatch) {
    return `${fractionMatch[1]}/${fractionMatch[2]}`;
  }
  const singleMatch = text.match(/\d+/);
  if (singleMatch) {
    return singleMatch[0];
  }
  if (/loading/i.test(text)) {
    return '…';
  }
  return '—';
}

export function HomePage({
  view = null,
  user = null,
  isMeLoading = false,
  isMeError = false,
  onRetryMe = null,
}) {
  const { userId } = useAuth();
  const api = useApiClient();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const { albumId: routeAlbumId } = useParams();
  const tabRefs = useRef({});
  const railRef = useRef(null);
  const toolbarShellRef = useRef(null);
  const filterTriggerRef = useRef(null);
  const uploadTriggerRef = useRef(null);
  const panelCloseTimerRef = useRef(null);
  const activeView = view ?? resolveViewFromPathname(location.pathname);
  const activeAlbumId = activeView === 'albums' && routeAlbumId ? routeAlbumId : null;
  const workspaceRef = useRef(null);
  const previousPage = useRef({ view: activeView, album: activeAlbumId });
  useLayoutEffect(() => {
    const previous = previousPage.current;
    if (activeView === previous.view && activeAlbumId === previous.album) return;
    previousPage.current = { view: activeView, album: activeAlbumId };
    if (document.documentElement.dataset.surfaceChange) return;
    const tabIndex = (id) => VIEW_TABS.findIndex((tab) => tab.id === id);
    const direction = previous.view === activeView
      ? (activeAlbumId ? 1 : -1)
      : Math.sign(tabIndex(activeView) - tabIndex(previous.view));
    const tabList = tabRefs.current[activeView]?.parentElement;
    const vertical = previous.view !== activeView && tabList && getComputedStyle(tabList).flexDirection === 'column';
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const offset = direction * 16;
    const from = reduced ? { opacity: 0.9 } : {
      opacity: 0.45, translate: vertical ? `0 ${offset}px` : `${offset}px 0`,
    };
    const animation = workspaceRef.current?.animate?.([from, { opacity: 1, translate: 'none' }], {
      duration: reduced ? 90 : 190, easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    });
    return () => animation?.cancel();
  }, [activeView, activeAlbumId]);

  const [isRailCollapsed, setIsRailCollapsed] = useState(() => readSavedRailCollapsed());

  function handleToggleRailCollapsed() {
    setIsRailCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(RAIL_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors in restricted environments
      }
      return next;
    });
  }
  const [activeAlbumMeta, setActiveAlbumMeta] = useState(null);
  const [albumIndexSummary, setAlbumIndexSummary] = useState(null);
  const [openPanel, setOpenPanel] = useState(null);
  const [renderedPanel, setRenderedPanel] = useState(null);
  const [isPanelClosing, setIsPanelClosing] = useState(false);
  const [popoverAnchor, setPopoverAnchor] = useState({ x: '200px', top: 'calc(100% + 2px)' });
  const [isPageDragging, setIsPageDragging] = useState(false);
  const [pendingDropBatch, setPendingDropBatch] = useState(null);
  const pageDragDepthRef = useRef(0);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [shareLinkPhoto, setShareLinkPhoto] = useState(null);
  const [editingPhoto, setEditingPhoto] = useState(null);
  const [hasUnsavedBoothCapture, setHasUnsavedBoothCapture] = useState(false);
  const hasUnsavedBoothCaptureRef = useRef(false);
  const [pendingViewSwitch, setPendingViewSwitch] = useState(null);
  const pendingViewSwitchRef = useRef(null);
  const pendingUploadAfterSwitchRef = useRef(false);
  const stayInBoothBtnRef = useRef(null);
  const shellRootRef = useRef(null);
  const headerRef = useRef(null);
  const batchBarRef = useRef(null);
  const batchCancelDeleteRef = useRef(null);
  const batchPermanentDeleteBtnRef = useRef(null);
  const ribbonHeadingRef = useRef(null);
  const postCloseFocusRef = useRef(null);
  const [actionToast, setActionToast] = useState(null);
  const [dismissedUploadRunId, setDismissedUploadRunId] = useState(0);
  const [confirmBatchPermanentDelete, setConfirmBatchPermanentDelete] = useState(false);
  const [confirmLeaveForAlbum, setConfirmLeaveForAlbum] = useState(false);
  const [lastDownloadStatus, setLastDownloadStatus] = useState(null);

  useEffect(() => {
    if (confirmBatchPermanentDelete) {
      batchCancelDeleteRef.current?.focus?.();
    }
  }, [confirmBatchPermanentDelete]);

  useEffect(() => {
    const headerEl = headerRef.current;
    const railEl = railRef.current;
    const rootEl = shellRootRef.current;
    if (!headerEl || !rootEl) {
      return undefined;
    }
    const syncHeaderHeight = () => {
      const topBarHeight = Math.ceil(headerEl.getBoundingClientRect().height);
      const isMobileBottomRail = window.innerWidth < 640;
      const isTabletStrip = window.innerWidth >= 640 && window.innerWidth < 1024;
      const mobileRailHeight =
        isMobileBottomRail && railEl ? Math.ceil(railEl.getBoundingClientRect().height) : 0;
      const tabletNavHeight =
        isTabletStrip && railEl ? Math.ceil(railEl.getBoundingClientRect().height) : 0;
      const totalStickyTop = topBarHeight + tabletNavHeight;
      if (topBarHeight > 0) {
        rootEl.style.setProperty('--app-top-bar-height', `${topBarHeight}px`);
        rootEl.style.setProperty('--app-header-height', `${totalStickyTop}px`);
      } else {
        rootEl.style.removeProperty('--app-top-bar-height');
        rootEl.style.removeProperty('--app-header-height');
      }
      if (mobileRailHeight > 0) {
        rootEl.style.setProperty('--mobile-rail-height', `${mobileRailHeight}px`);
      } else {
        rootEl.style.removeProperty('--mobile-rail-height');
      }
    };
    syncHeaderHeight();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(syncHeaderHeight);
      observer.observe(headerEl);
      if (railEl) {
        observer.observe(railEl);
      }
      window.addEventListener('resize', syncHeaderHeight);
      return () => {
        observer.disconnect();
        window.removeEventListener('resize', syncHeaderHeight);
      };
    }
    window.addEventListener('resize', syncHeaderHeight);
    return () => window.removeEventListener('resize', syncHeaderHeight);
  }, [isMeError, isMeLoading, user]);

  const handleBoothUnsavedCaptureChange = useCallback((nextUnsaved) => {
    const flag = Boolean(nextUnsaved);
    hasUnsavedBoothCaptureRef.current = flag;
    setHasUnsavedBoothCapture(flag);
    if (!flag) {
      setPendingViewSwitch(null);
    }
  }, []);
  const [filtersByView, setFiltersByView] = useState({
    library: DEFAULT_PHOTO_FILTERS,
    trash: DEFAULT_PHOTO_FILTERS,
  });
  const [debouncedQByView, setDebouncedQByView] = useState({
    library: '',
    trash: '',
  });

  const isTrashView = activeView === 'trash';
  const isAlbumsView = activeView === 'albums';
  const isBoothView = activeView === 'booth';
  const filterScope = isTrashView ? 'trash' : 'library';
  const filters = filtersByView[filterScope];
  const isFiltered = hasActivePhotoFilters(filters);
  const activeFilterChips = useMemo(() => getActivePhotoFilterChips(filters), [filters]);

  function updateScopedFilters(nextOrUpdater) {
    const current = filtersByView[filterScope];
    const next =
      typeof nextOrUpdater === 'function' ? nextOrUpdater(current) : nextOrUpdater;
    setFiltersByView((prev) => ({
      ...prev,
      [filterScope]: next,
    }));
    if (!next.q?.trim()) {
      setDebouncedQByView((prevDebounced) =>
        prevDebounced[filterScope] === ''
          ? prevDebounced
          : { ...prevDebounced, [filterScope]: '' }
      );
    }
  }

  useEffect(() => {
    const trimmed = filters.q.trim();
    if (!trimmed) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQByView((prev) =>
        prev[filterScope] === trimmed ? prev : { ...prev, [filterScope]: trimmed }
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filterScope, filters.q]);

  const effectiveSearchQ = filters.q.trim() ? debouncedQByView[filterScope] : '';

  const queryParams = useMemo(() => {
    const params = { trashed: isTrashView };
    if (effectiveSearchQ) {
      params.q = effectiveSearchQ;
    }
    if (filters.dateMode && filters.dateMode !== 'uploaded') {
      params.dateMode = filters.dateMode;
    }
    if (filters.from) {
      params.from = `${filters.from}T00:00:00.000Z`;
    }
    if (filters.to) {
      params.to = `${filters.to}T23:59:59.999Z`;
    }
    if (filters.format) {
      params.format = filters.format;
    }
    if (filters.sizeBucket) {
      params.sizeBucket = filters.sizeBucket;
    }
    if (filters.orientation) {
      params.orientation = filters.orientation;
    }
    return params;
  }, [isTrashView, effectiveSearchQ, filters.dateMode, filters.from, filters.to, filters.format, filters.sizeBucket, filters.orientation]);

  const photosQuery = useInfiniteQuery({
    queryKey: ['photos', userId, activeView, queryParams],
    initialPageParam: 0,
    queryFn: ({ pageParam = 0 }) =>
      api.photos.list({
        ...queryParams,
        limit: PHOTO_PAGE_SIZE,
        offset: pageParam,
      }),
    getNextPageParam: (lastPage, allPages) => {
      const loaded = allPages.reduce((sum, page) => sum + (page?.photos?.length ?? 0), 0);
      const total = lastPage?.total ?? loaded;
      return (lastPage?.photos?.length ?? 0) > 0 && loaded < total ? loaded : undefined;
    },
    enabled: Boolean(userId && !isAlbumsView && !isBoothView),
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey?.[2] === activeView ? previousData : undefined,
    retry: false,
  });

  const visiblePhotos = useMemo(() => {
    const pages = photosQuery.data?.pages ?? [];
    if (pages.length === 0) {
      return [];
    }
    const seen = new Set();
    const flattened = [];
    for (const page of pages) {
      for (const photo of page?.photos ?? []) {
        if (!seen.has(photo.id)) {
          seen.add(photo.id);
          flattened.push(photo);
        }
      }
    }
    return flattened;
  }, [photosQuery.data]);

  const totalPhotos = photosQuery.data?.pages?.[0]?.total ?? visiblePhotos.length;
  const isPhotosUpdating = Boolean(
    !isAlbumsView &&
      !isBoothView &&
      photosQuery.isFetching &&
      !photosQuery.isLoading &&
      !photosQuery.isFetchingNextPage
  );

  const albumsQuery = useQuery({
    queryKey: ['albums', userId],
    queryFn: () => api.albums.list(),
    enabled: Boolean(userId),
    retry: false,
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId) => api.photos.softDelete(photoId),
    onSuccess: async (_data, photoId) => {
      const photoName = selectedPhoto?.id === photoId ? selectedPhoto.filename : null;
      postCloseFocusRef.current = ribbonHeadingRef.current;
      setSelectedPhoto(null);
      setActionToast({
        id: Date.now(),
        message: photoName ? `Moved "${photoName}" to Trash.` : 'Moved photo to Trash.',
        undoPhotoIds: [photoId],
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (photoId) => api.photos.restore(photoId),
    onSuccess: async (_data, photoId) => {
      const photoName = selectedPhoto?.id === photoId ? selectedPhoto.filename : null;
      postCloseFocusRef.current = ribbonHeadingRef.current;
      setSelectedPhoto(null);
      setActionToast({
        id: Date.now(),
        message: photoName ? `Restored "${photoName}" to Library.` : 'Restored photo to Library.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (photoId) => api.photos.permanentDelete(photoId),
    onSuccess: async (data) => {
      postCloseFocusRef.current = ribbonHeadingRef.current;
      setSelectedPhoto(null);
      const freed = Number(data?.reclaimedBytes ?? 0);
      setActionToast({
        id: Date.now(),
        message:
          freed > 0
            ? `Deleted permanently — freed ${formatBytes(freed)}.`
            : 'Deleted permanently.',
      });
      if (data?.user) {
        queryClient.setQueryData(['auth', 'me', userId], data.user);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });

  const undoTrashMutation = useMutation({
    mutationFn: async (photoIds) => {
      const results = await Promise.allSettled(
        photoIds.map((photoId) => api.photos.restore(photoId))
      );
      const restoredCount = results.filter((r) => r.status === 'fulfilled').length;
      if (restoredCount === 0) {
        const firstErr = results.find((r) => r.status === 'rejected')?.reason;
        throw firstErr ?? new Error('Unable to undo Trash move');
      }
      return { restoredCount, failedCount: photoIds.length - restoredCount };
    },
    onSuccess: async ({ restoredCount, failedCount }) => {
      setActionToast({
        id: Date.now(),
        message:
          failedCount > 0
            ? `Restored ${restoredCount} ${restoredCount === 1 ? 'photo' : 'photos'} (${failedCount} failed).`
            : `Restored ${restoredCount} ${restoredCount === 1 ? 'photo' : 'photos'} to Library.`,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const updateMetadataMutation = useMutation({
    mutationFn: ({ photoId, patch }) => api.photos.updateMetadata(photoId, patch),
    onSuccess: async (data) => {
      if (data?.photo) {
        setSelectedPhoto(data.photo);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const addToAlbumMutation = useMutation({
    mutationFn: ({ albumId, photoId }) => api.albums.addPhotos(albumId, [photoId]),
    onSuccess: async (data) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, data?.album?.id] }),
      ]);
    },
  });

  const downloadMutation = useMutation({
    mutationFn: ({ photo, options }) => api.photos.downloadBlob(photo.id, options),
    onSuccess: (blob, { photo, options }) => {
      const filename = resolvePhotoExportFilename(photo, blob, options);
      triggerBlobDownload(blob, filename);
      setLastDownloadStatus(`Downloaded "${filename}".`);
    },
  });

  const shareMutation = useMutation({
    mutationFn: async ({ photo, options }) => {
      const blob = await api.photos.downloadBlob(photo.id, options);
      const filename = resolvePhotoExportFilename(photo, blob, options);
      return sharePhotoBlob({ blob, filename, title: photo.filename });
    },
  });

  const [isSelecting, setIsSelecting] = useState(false);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState([]);
  const [selectionLimitNotice, setSelectionLimitNotice] = useState(null);
  const [batchStripExif, setBatchStripExif] = useState(true);
  const [batchAlbumId, setBatchAlbumId] = useState('');
  const [batchActionStatus, setBatchActionStatus] = useState(null);

  const batchDownloadZipMutation = useMutation({
    mutationFn: ({ photoIds, stripExif }) =>
      api.exports.downloadZip({ photoIds, stripExif }),
    onSuccess: (blob, variables) => {
      triggerBlobDownload(blob, 'photostudio-export.zip');
      const count = variables.photoIds.length;
      setBatchActionStatus(
        `Downloaded ZIP (${count} ${count === 1 ? 'photo' : 'photos'}).`
      );
    },
  });

  const batchAddToAlbumMutation = useMutation({
    mutationFn: ({ albumId, photoIds }) => api.albums.addPhotos(albumId, photoIds),
    onSuccess: async (data, variables) => {
      const albumTitle = data?.album?.title ?? 'album';
      const count = variables.photoIds.length;
      setBatchActionStatus(`Added ${count} ${count === 1 ? 'photo' : 'photos'} to "${albumTitle}".`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album', userId, variables.albumId] }),
      ]);
    },
  });

  const batchTrashMutation = useMutation({
    mutationFn: async (photoIds) => {
      const results = await Promise.allSettled(
        photoIds.map((photoId) => api.photos.softDelete(photoId))
      );
      const succeededIds = [];
      let firstError = null;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeededIds.push(photoIds[index]);
        } else if (!firstError) {
          firstError = result.reason;
        }
      });
      if (succeededIds.length === 0 && firstError) {
        throw firstError;
      }
      return {
        succeededIds,
        failedCount: photoIds.length - succeededIds.length,
      };
    },
    onSuccess: async ({ succeededIds, failedCount }) => {
      const succeededSet = new Set(succeededIds);
      setSelectedPhotoIds((prev) => prev.filter((id) => !succeededSet.has(id)));
      setSelectionLimitNotice(null);
      const statusMessage =
        failedCount > 0
          ? `Moved ${succeededIds.length} to Trash (${failedCount} failed).`
          : `Moved ${succeededIds.length} ${succeededIds.length === 1 ? 'photo' : 'photos'} to Trash.`;
      setBatchActionStatus(null);
      setActionToast({
        id: Date.now(),
        message: statusMessage,
        undoPhotoIds: succeededIds.length > 0 ? succeededIds : undefined,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const batchRestoreMutation = useMutation({
    mutationFn: async (photoIds) => {
      const results = await Promise.allSettled(
        photoIds.map((photoId) => api.photos.restore(photoId))
      );
      const succeededIds = [];
      let firstError = null;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeededIds.push(photoIds[index]);
        } else if (!firstError) {
          firstError = result.reason;
        }
      });
      if (succeededIds.length === 0 && firstError) {
        throw firstError;
      }
      return { succeededIds, failedCount: photoIds.length - succeededIds.length };
    },
    onSuccess: async ({ succeededIds, failedCount }) => {
      const succeededSet = new Set(succeededIds);
      setSelectedPhotoIds((prev) => prev.filter((id) => !succeededSet.has(id)));
      setConfirmBatchPermanentDelete(false);
      const msg =
        failedCount > 0
          ? `Restored ${succeededIds.length} to Library (${failedCount} failed).`
          : `Restored ${succeededIds.length} ${succeededIds.length === 1 ? 'photo' : 'photos'} to Library.`;
      setBatchActionStatus(null);
      setActionToast({ id: Date.now(), message: msg });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
      ]);
    },
  });

  const batchPermanentDeleteMutation = useMutation({
    mutationFn: async (photoIds) => {
      const results = await Promise.allSettled(
        photoIds.map((photoId) => api.photos.permanentDelete(photoId))
      );
      const succeededIds = [];
      let reclaimedBytes = 0;
      let latestUser = null;
      let firstError = null;
      results.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          succeededIds.push(photoIds[index]);
          reclaimedBytes += Number(result.value?.reclaimedBytes ?? 0);
          if (result.value?.user) {
            latestUser = result.value.user;
          }
        } else if (!firstError) {
          firstError = result.reason;
        }
      });
      if (succeededIds.length === 0 && firstError) {
        throw firstError;
      }
      return {
        succeededIds,
        failedCount: photoIds.length - succeededIds.length,
        reclaimedBytes,
        latestUser,
      };
    },
    onSuccess: async ({ succeededIds, failedCount, reclaimedBytes, latestUser }) => {
      const succeededSet = new Set(succeededIds);
      setSelectedPhotoIds((prev) => prev.filter((id) => !succeededSet.has(id)));
      setConfirmBatchPermanentDelete(false);
      if (latestUser) {
        queryClient.setQueryData(['auth', 'me', userId], latestUser);
      }
      const freedText = reclaimedBytes > 0 ? ` — freed ${formatBytes(reclaimedBytes)}` : '';
      const msg =
        failedCount > 0
          ? `Deleted ${succeededIds.length} permanently${freedText} (${failedCount} failed).`
          : `Deleted ${succeededIds.length} ${succeededIds.length === 1 ? 'photo' : 'photos'} permanently${freedText}.`;
      setBatchActionStatus(null);
      setActionToast({ id: Date.now(), message: msg });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['photos'] }),
        queryClient.invalidateQueries({ queryKey: ['albums'] }),
        queryClient.invalidateQueries({ queryKey: ['album'] }),
        queryClient.invalidateQueries({ queryKey: ['auth', 'me'] }),
      ]);
    },
  });

  const isBatchBusy =
    batchDownloadZipMutation.isPending ||
    batchAddToAlbumMutation.isPending ||
    batchTrashMutation.isPending ||
    batchRestoreMutation.isPending ||
    batchPermanentDeleteMutation.isPending;

  function togglePhotoSelection(photoId) {
    setBatchActionStatus(null);
    setConfirmBatchPermanentDelete(false);
    setConfirmLeaveForAlbum(false);
    if (selectedPhotoIds.includes(photoId)) {
      setSelectionLimitNotice(null);
      setSelectedPhotoIds((prev) => prev.filter((id) => id !== photoId));
      return;
    }
    if (selectedPhotoIds.length >= MAX_BATCH_FILES) {
      setSelectionLimitNotice(
        isTrashView
          ? `Selection limit reached (${MAX_BATCH_FILES} photos per batch). Deselect a photo to pick another.`
          : `Selection limit reached (${MAX_BATCH_FILES} photos per ZIP export). Deselect a photo to pick another.`
      );
      return;
    }
    setSelectionLimitNotice(null);
    setSelectedPhotoIds((prev) => [...prev, photoId]);
  }

  function handleSelectAllVisible() {
    setConfirmBatchPermanentDelete(false);
    setConfirmLeaveForAlbum(false);
    const nextIds = visiblePhotos.slice(0, MAX_BATCH_FILES).map((photo) => photo.id);
    setSelectedPhotoIds(nextIds);
    setBatchActionStatus(null);
    if (visiblePhotos.length > MAX_BATCH_FILES) {
      setSelectionLimitNotice(
        `Selected the first ${MAX_BATCH_FILES} photos (maximum per batch).`
      );
    } else {
      setSelectionLimitNotice(null);
    }
  }

  function resetSelectionMode() {
    setIsSelecting(false);
    setSelectedPhotoIds([]);
    setSelectionLimitNotice(null);
    setBatchActionStatus(null);
    setConfirmBatchPermanentDelete(false);
    setConfirmLeaveForAlbum(false);
    batchDownloadZipMutation.reset();
    batchAddToAlbumMutation.reset();
    batchTrashMutation.reset();
    batchRestoreMutation.reset();
    batchPermanentDeleteMutation.reset();
  }

  function resetLightboxMutations() {
    deleteMutation.reset();
    restoreMutation.reset();
    permanentDeleteMutation.reset();
    updateMetadataMutation.reset();
    addToAlbumMutation.reset();
    downloadMutation.reset();
    shareMutation.reset();
    setLastDownloadStatus(null);
  }

  function openPhoto(photo, source) {
    changeSurface('print', () => setSelectedPhoto(photo), { source });
  }

  function closePhoto() {
    const source = Array.from(document.querySelectorAll('[data-print-id]'))
      .find((card) => card.dataset.printId === String(selectedPhoto?.id));
    changeSurface('print', () => {
      resetLightboxState();
      postCloseFocusRef.current = source ?? null;
    }, { source, backwards: true });
  }

  function resetLightboxState() {
    postCloseFocusRef.current = null;
    resetLightboxMutations();
    setShareLinkPhoto(null);
    setSelectedPhoto(null);
  }

  const canAcceptPageDrop = Boolean(!isTrashView && !isBoothView && !selectedPhoto && !editingPhoto);

  const computeAnchorCoords = useCallback((panelName) => {
    const fallbackX = panelName === 'upload' ? '260px' : '140px';
    const fallbackTop = 'calc(100% + 2px)';
    const shellEl = toolbarShellRef.current;
    const triggerEl =
      panelName === 'upload' ? uploadTriggerRef.current : filterTriggerRef.current;
    if (!shellEl || !triggerEl) {
      return { x: fallbackX, top: fallbackTop };
    }
    const shellRect = shellEl.getBoundingClientRect();
    const triggerRect = triggerEl.getBoundingClientRect();
    if (shellRect.width <= 0 || triggerRect.width <= 0 || triggerRect.height <= 0) {
      return { x: fallbackX, top: fallbackTop };
    }
    const centerX = triggerRect.left - shellRect.left + triggerRect.width / 2;
    const clampedX = Math.max(24, Math.min(shellRect.width - 24, centerX));
    const anchoredTop = Math.max(0, Math.round(triggerRect.bottom - shellRect.top + 9));
    return {
      x: `${Math.round(clampedX)}px`,
      top: `${anchoredTop}px`,
    };
  }, []);

  const openShelfPanel = useCallback(
    (panelName) => {
      if (panelCloseTimerRef.current) {
        window.clearTimeout(panelCloseTimerRef.current);
        panelCloseTimerRef.current = null;
      }
      setPopoverAnchor(computeAnchorCoords(panelName));
      setIsPanelClosing(false);
      setRenderedPanel(panelName);
      setOpenPanel(panelName);
    },
    [computeAnchorCoords]
  );

  const closeShelfPanel = useCallback(
    ({ immediate = false, restoreFocus = false } = {}) => {
      const closingPanel = openPanel;
      if (panelCloseTimerRef.current) {
        window.clearTimeout(panelCloseTimerRef.current);
        panelCloseTimerRef.current = null;
      }
      setOpenPanel(null);
      if (restoreFocus && closingPanel) {
        const targetTrigger =
          closingPanel === 'upload' ? uploadTriggerRef.current : filterTriggerRef.current;
        targetTrigger?.focus?.();
      }
      if (immediate || !renderedPanel) {
        setIsPanelClosing(false);
        setRenderedPanel(null);
        return;
      }
      setIsPanelClosing(true);
      panelCloseTimerRef.current = window.setTimeout(() => {
        panelCloseTimerRef.current = null;
        setIsPanelClosing(false);
        setRenderedPanel(null);
      }, 150);
    },
    [openPanel, renderedPanel]
  );

  useEffect(() => {
    return () => {
      if (panelCloseTimerRef.current) {
        window.clearTimeout(panelCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!openPanel || selectedPhoto || editingPhoto) {
      return undefined;
    }

    const syncAnchor = () => {
      setPopoverAnchor(computeAnchorCoords(openPanel));
    };
    const frameId = window.requestAnimationFrame(syncAnchor);

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeShelfPanel({ restoreFocus: true });
      }
    }

    function handlePointerDown(event) {
      const insideToolbar = toolbarShellRef.current?.contains(event.target);
      const insideRail = railRef.current?.contains(event.target);
      if (!insideToolbar && !insideRail) {
        closeShelfPanel();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', syncAnchor);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', syncAnchor);
    };
  }, [
    openPanel,
    selectedPhoto,
    editingPhoto,
    activeView,
    activeFilterChips.length,
    computeAnchorCoords,
    closeShelfPanel,
  ]);

  useEffect(() => {
    if (!canAcceptPageDrop) {
      pageDragDepthRef.current = 0;
      return undefined;
    }

    function hasDraggedFiles(event) {
      const types = event.dataTransfer?.types;
      return Boolean(types && Array.from(types).includes('Files'));
    }

    function handleWindowDragEnter(event) {
      if (!hasDraggedFiles(event)) {
        return;
      }
      event.preventDefault();
      pageDragDepthRef.current += 1;
      setIsPageDragging(true);
    }

    function handleWindowDragOver(event) {
      if (!hasDraggedFiles(event)) {
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    }

    function handleWindowDragLeave(event) {
      if (pageDragDepthRef.current <= 0) {
        return;
      }
      event.preventDefault();
      pageDragDepthRef.current = Math.max(0, pageDragDepthRef.current - 1);
      if (pageDragDepthRef.current === 0) {
        setIsPageDragging(false);
      }
    }

    function handleWindowDrop(event) {
      if (!hasDraggedFiles(event) && pageDragDepthRef.current <= 0) {
        return;
      }
      event.preventDefault();
      pageDragDepthRef.current = 0;
      setIsPageDragging(false);
      const droppedFiles = Array.from(event.dataTransfer?.files ?? []);
      if (droppedFiles.length > 0) {
        openShelfPanel('upload');
        setPendingDropBatch({ id: Date.now(), files: droppedFiles });
      }
    }

    function handleWindowBlur() {
      pageDragDepthRef.current = 0;
      setIsPageDragging(false);
    }

    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [canAcceptPageDrop, openShelfPanel]);

  const activePendingViewSwitch =
    isBoothView && hasUnsavedBoothCapture ? pendingViewSwitch : null;

  useEffect(() => {
    if (!activePendingViewSwitch) {
      return undefined;
    }

    pendingViewSwitchRef.current?.scrollIntoView?.({
      behavior: 'smooth',
      block: 'nearest',
    });
    stayInBoothBtnRef.current?.focus?.();

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setPendingViewSwitch(null);
        tabRefs.current.booth?.focus?.();
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activePendingViewSwitch]);

  function handleSelectView(nextView, { force = false } = {}) {
    if (nextView === activeView) {
      if (nextView === 'albums' && location.pathname !== '/albums') {
        resetLightboxState();
        changeSurface('album-page', () => navigate('/albums'), { backwards: true });
        return true;
      }
      return false;
    }
    if (isBoothView && (hasUnsavedBoothCapture || hasUnsavedBoothCaptureRef.current) && !force) {
      pendingUploadAfterSwitchRef.current = false;
      setPendingViewSwitch(nextView);
      return false;
    }
    setPendingViewSwitch(null);
    if (isBoothView) {
      hasUnsavedBoothCaptureRef.current = false;
      setHasUnsavedBoothCapture(false);
    }
    resetLightboxState();
    resetSelectionMode();
    pageDragDepthRef.current = 0;
    setIsPageDragging(false);
    if (
      nextView === 'booth' ||
      (nextView === 'trash' && openPanel === 'upload') ||
      (nextView === 'albums' && openPanel === 'filters')
    ) {
      closeShelfPanel({ immediate: true });
    }
    const backwards = VIEW_TABS.findIndex((tab) => tab.id === nextView)
      < VIEW_TABS.findIndex((tab) => tab.id === activeView);
    changeSurface('workspace', () => navigate(VIEW_PATHS[nextView] ?? '/library'), { backwards });
    return true;
  }

  function handleTabKeyDown(event, index) {
    let nextIndex = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % VIEW_TABS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + VIEW_TABS.length) % VIEW_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = VIEW_TABS.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const targetTab = VIEW_TABS[nextIndex];
    const switched = handleSelectView(targetTab.id);
    if (switched) {
      tabRefs.current[targetTab.id]?.focus();
    }
  }

  function handleTogglePanel(panelName) {
    if (openPanel === panelName) {
      closeShelfPanel();
      return;
    }
    openShelfPanel(panelName);
  }

  const activeShelfPanel =
    openPanel === 'filters' && !isBoothView && !isAlbumsView
      ? 'filters'
      : openPanel === 'upload' && !isBoothView && !isTrashView
        ? 'upload'
        : null;

  const visibleShelfPanel =
    renderedPanel === 'filters' && !isBoothView && !isAlbumsView
      ? 'filters'
      : renderedPanel === 'upload' && !isBoothView && !isTrashView
        ? 'upload'
        : null;

  const isSelectionBarOpen = Boolean(!isBoothView && !isAlbumsView && isSelecting);
  const batchError =
    batchDownloadZipMutation.error ||
    batchAddToAlbumMutation.error ||
    batchTrashMutation.error ||
    batchRestoreMutation.error ||
    batchPermanentDeleteMutation.error ||
    undoTrashMutation.error;
  const selectedTotalBytes = useMemo(() => {
    if (!isSelectionBarOpen || selectedPhotoIds.length === 0) {
      return 0;
    }
    const idSet = new Set(selectedPhotoIds);
    return visiblePhotos.reduce(
      (sum, item) =>
        idSet.has(item.id)
          ? sum + Number(item.sizeBytes ?? 0) + Number(item.editedBytes ?? 0)
          : sum,
      0
    );
  }, [isSelectionBarOpen, selectedPhotoIds, visiblePhotos]);

  useEffect(() => {
    const rootEl = shellRootRef.current;
    const barEl = batchBarRef.current;
    if (!rootEl || !isSelectionBarOpen || !barEl) {
      rootEl?.style.removeProperty('--batch-bar-height');
      return undefined;
    }
    const syncBarHeight = () => {
      const nextHeight = Math.ceil(barEl.getBoundingClientRect().height);
      if (nextHeight > 0) {
        rootEl.style.setProperty('--batch-bar-height', `${nextHeight}px`);
      }
    };
    syncBarHeight();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(syncBarHeight);
      observer.observe(barEl);
      return () => {
        observer.disconnect();
        rootEl.style.removeProperty('--batch-bar-height');
      };
    }
    window.addEventListener('resize', syncBarHeight);
    return () => {
      window.removeEventListener('resize', syncBarHeight);
      rootEl.style.removeProperty('--batch-bar-height');
    };
  }, [isSelectionBarOpen, selectedPhotoIds.length, batchActionStatus, selectionLimitNotice, batchError]);
  const albumsList = albumsQuery.data?.albums ?? [];
  const activeAlbumSummary = activeAlbumId
    ? activeAlbumMeta?.id === activeAlbumId && activeAlbumMeta?.status === 'ready'
      ? activeAlbumMeta
      : albumsList.find((item) => item.id === activeAlbumId) ?? null
    : null;
  const isActiveAlbumError =
    Boolean(activeAlbumId) &&
    !activeAlbumSummary &&
    activeAlbumMeta?.id === activeAlbumId &&
    activeAlbumMeta?.status === 'error';
  const uploadTargetAlbum =
    isAlbumsView && activeAlbumSummary?.id && activeAlbumSummary?.title
      ? { id: activeAlbumSummary.id, title: activeAlbumSummary.title }
      : null;

  const uploadQueue = usePhotoUploadQueue({ targetAlbum: uploadTargetAlbum });
  const hasUploadProblem = Boolean(uploadQueue.batchError || uploadQueue.failedCount > 0);
  const hasUnreadUploadOutcome = Boolean(
    !uploadQueue.isUploading &&
      uploadQueue.batchRunId > 0 &&
      uploadQueue.batchRunId !== dismissedUploadRunId &&
      (hasUploadProblem ||
        uploadQueue.cancelledCount > 0 ||
        uploadQueue.albumAttachStatus ||
        uploadQueue.completedCount > 0)
  );
  const isQuotaUploadError = Boolean(
    uploadQueue.batchError && /quota|5\s*gb|storage\s*full|storage\s*limit/i.test(uploadQueue.batchError)
  );

  let toolbarCountLabel;
  if (isAlbumsView) {
    if (activeAlbumId) {
      if (activeAlbumSummary) {
        toolbarCountLabel = `${activeAlbumSummary.photoCount} ${activeAlbumSummary.photoCount === 1 ? 'photo' : 'photos'
          }`;
      } else if (isActiveAlbumError) {
        toolbarCountLabel = 'Album unavailable';
      } else {
        toolbarCountLabel = 'Loading…';
      }
    } else if (
      (albumsQuery.isLoading && albumsList.length === 0) ||
      (albumIndexSummary?.isLoading && albumsList.length === 0)
    ) {
      toolbarCountLabel = 'Loading…';
    } else if ((albumsQuery.error || albumIndexSummary?.isError) && albumsList.length === 0) {
      toolbarCountLabel = 'Albums unavailable';
    } else if (albumIndexSummary?.isFiltered) {
      toolbarCountLabel = `${albumIndexSummary.visibleCount} of ${albumIndexSummary.totalCount} ${albumIndexSummary.totalCount === 1 ? 'album' : 'albums'
        }`;
    } else {
      const totalAlbums = albumIndexSummary?.totalCount ?? albumsList.length;
      toolbarCountLabel = `${totalAlbums} ${totalAlbums === 1 ? 'album' : 'albums'}`;
    }
  } else if (photosQuery.isLoading && !photosQuery.data) {
    toolbarCountLabel = 'Loading…';
  } else if (photosQuery.error && !photosQuery.data) {
    toolbarCountLabel = isTrashView ? 'Trash unavailable' : 'Library unavailable';
  } else if (visiblePhotos.length < totalPhotos) {
    toolbarCountLabel = `${visiblePhotos.length} of ${totalPhotos} ${
      totalPhotos === 1 ? 'photo' : 'photos'
    }`;
  } else {
    toolbarCountLabel = `${totalPhotos} ${totalPhotos === 1 ? 'photo' : 'photos'}`;
  }
  const effectiveBatchAlbumId = batchAlbumId || albumsList[0]?.id || '';

  const ribbonTitle = isTrashView ? 'Trash' : isAlbumsView ? 'Albums' : 'Library';
  const ribbonWave = isTrashView ? 'blush' : isAlbumsView ? 'blossom' : 'sunset';
  const isPlannerDeckView = !isBoothView && !isAlbumsView;
  const containerWidthClass = isBoothView ? 'mx-auto max-w-7xl' : 'bs-planner-inner';
  const totalPages = Math.max(1, Math.ceil(totalPhotos / PHOTO_PAGE_SIZE));
  const loadedPages = Math.min(totalPages, Math.max(1, Math.ceil(visiblePhotos.length / PHOTO_PAGE_SIZE)));
  const visibleDotCount = Math.min(totalPages, 8);
  const activeDotCount = Math.min(visibleDotCount, Math.max(1, Math.round((loadedPages / totalPages) * visibleDotCount)));

  return (
    <div
      ref={shellRootRef}
      data-rail-collapsed={isRailCollapsed ? 'true' : 'false'}
      className="blossom-shell selection:bg-[#F283AF]/40 selection:text-[#6B1B3D]"
    >
      <header ref={headerRef} className="bs-header">
        <div className="bs-header-inner">
          <div className="bs-brand-lockup">
            <MeterCapybaraCamera className="bs-brand-icon" />
            <h1 className="bs-brand-title min-w-0 shrink truncate">
              PhotoStudio
            </h1>
          </div>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {!isPlannerDeckView ? (
              <QuotaBadge
                user={user}
                isLoading={isMeLoading}
                isError={isMeError}
                onRetry={onRetryMe}
                variant="inline"
              />
            ) : null}
            <div className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center">
              <UserButton />
            </div>
          </div>
        </div>
      </header>

      <div className="bs-workspace">
        <nav
          ref={railRef}
          className="bs-rail"
          aria-label="Workspace navigation"
          data-rail-collapsed={isRailCollapsed ? 'true' : 'false'}
          data-hidden-mobile={isSelectionBarOpen ? 'true' : 'false'}
        >
          <div className="bs-rail-sticky">
            <div
              role="tablist"
              aria-label="Gallery view"
              className="bs-rail-tabs"
            >
              {VIEW_TABS.map((tab, index) => {
                const isSelectedTab = activeView === tab.id;
                const TabIcon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    ref={(node) => {
                      tabRefs.current[tab.id] = node;
                    }}
                    id={`tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-label={tab.label}
                    title={isRailCollapsed ? undefined : tab.label}
                    aria-selected={isSelectedTab}
                    aria-controls={`panel-${tab.id}`}
                    tabIndex={isSelectedTab ? 0 : -1}
                    data-active={isSelectedTab ? 'true' : 'false'}
                    onClick={() => handleSelectView(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className="bs-rail-tab bs-focus"
                  >
                    <span className="bs-rail-icon-badge" aria-hidden="true">
                      <TabIcon className="bs-sticker-svg bs-rail-tile-icon" />
                    </span>
                    <span className="bs-rail-label" aria-hidden="true">
                      {tab.railLabel}
                    </span>
                    <span
                      className="bs-rail-tooltip"
                      role="tooltip"
                      data-rail-tooltip={tab.id}
                    >
                      {tab.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="bs-rail-footer">
              <button
                type="button"
                data-rail-collapse-toggle="true"
                aria-expanded={!isRailCollapsed}
                aria-label={isRailCollapsed ? 'Expand navigation' : 'Collapse navigation'}
                title={isRailCollapsed ? undefined : 'Collapse navigation'}
                onClick={handleToggleRailCollapsed}
                className="bs-rail-collapse-btn bs-focus"
              >
                <span className="bs-rail-collapse-icon" aria-hidden="true">
                  {isRailCollapsed ? (
                    <PanelLeftOpen className="h-4 w-4" />
                  ) : (
                    <PanelLeftClose className="h-4 w-4" />
                  )}
                </span>
                <span className="bs-rail-label" aria-hidden="true">
                  collapse
                </span>
                <span
                  className="bs-rail-tooltip"
                  role="tooltip"
                  data-rail-tooltip="toggle"
                >
                  {isRailCollapsed ? 'Expand navigation' : 'Collapse navigation'}
                </span>
              </button>
            </div>
          </div>
        </nav>

        <div
          className="bs-canvas"
          data-has-footer={!isBoothView && !isAlbumsView ? 'true' : 'false'}
          data-selection-open={isSelectionBarOpen ? 'true' : 'false'}
        >
          <main
            ref={workspaceRef}
            className={`${containerWidthClass} bs-main ${isBoothView ? 'bs-main-booth' : ''} ${
              isSelectionBarOpen ? 'bs-main-with-batch' : ''
            }`}
          >
              {!isBoothView ? (
                <div
                  ref={toolbarShellRef}
                  className={`relative ${visibleShelfPanel ? 'z-[35]' : 'z-10'}`}
                >
                  {isPlannerDeckView ? (
                    <div className="bs-command-deck">
                      <div className="bs-deck-title-group">
                        <h2
                          ref={ribbonHeadingRef}
                          tabIndex={-1}
                          className="bs-deck-heading truncate focus:outline-none"
                        >
                          {ribbonTitle}
                        </h2>
                        <span
                          className="bs-count-pill"
                          aria-live="polite"
                          title={toolbarCountLabel}
                        >
                          <span aria-hidden="true" className="sm:hidden">
                            {formatCompactCountBadge(toolbarCountLabel)}
                          </span>
                          <span className="sr-only sm:not-sr-only">{toolbarCountLabel}</span>
                        </span>
                        {isPhotosUpdating ? (
                          <span
                            role="status"
                            aria-live="polite"
                            className="inline-flex items-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-2.5 py-0.5 text-xs font-bold text-[#6B1B3D]"
                          >
                            Updating…
                          </span>
                        ) : null}
                      </div>

                      <div className="bs-deck-quota">
                        <QuotaBadge
                          user={user}
                          isLoading={isMeLoading}
                          isError={isMeError}
                          onRetry={onRetryMe}
                          variant="deck"
                        />
                      </div>

                      <div className={isTrashView ? 'bs-deck-actions' : 'bs-deck-actions bs-deck-actions--joined'}>
                        {visiblePhotos.length > 0 ? (
                          <button
                            type="button"
                            aria-label={isSelecting ? 'Done' : 'Select'}
                            title={isSelecting ? 'Done' : 'Select'}
                            aria-pressed={isSelecting}
                            data-kind="select"
                            data-active={isSelecting ? 'true' : 'false'}
                            onClick={() => {
                              if (isSelecting) {
                                resetSelectionMode();
                              } else {
                                setIsSelecting(true);
                              }
                            }}
                            className="bs-action-btn bs-press bs-focus"
                          >
                            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span aria-hidden="true" className="bs-action-label-collapsible">
                              {isSelecting ? 'done' : 'select'}
                            </span>
                          </button>
                        ) : null}

                        <button
                          ref={filterTriggerRef}
                          type="button"
                          aria-label={
                            activeFilterChips.length > 0
                              ? `Search & Filter (${activeFilterChips.length})`
                              : 'Search & Filter'
                          }
                          title={
                            activeFilterChips.length > 0
                              ? `Search & Filter (${activeFilterChips.length})`
                              : 'Search & Filter'
                          }
                          aria-expanded={activeShelfPanel === 'filters'}
                          aria-controls="gallery-shelf-panel"
                          data-active={
                            activeShelfPanel === 'filters' || activeFilterChips.length > 0
                              ? 'true'
                              : 'false'
                          }
                          onClick={() => handleTogglePanel('filters')}
                          className="bs-action-btn bs-press bs-focus"
                        >
                          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span aria-hidden="true" className="bs-action-label-collapsible">
                            filter
                          </span>
                          {activeFilterChips.length > 0 ? (
                            <span
                              aria-hidden="true"
                              className="absolute -top-2 -right-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-1 text-xs font-extrabold leading-none tabular-nums text-[#6B1B3D]"
                            >
                              {activeFilterChips.length}
                            </span>
                          ) : null}
                        </button>

                        {!isTrashView ? (
                          <button
                            ref={uploadTriggerRef}
                            type="button"
                            aria-label="Upload"
                            title="Upload"
                            aria-expanded={activeShelfPanel === 'upload'}
                            aria-controls="gallery-shelf-panel"
                            data-kind="upload"
                            data-active={activeShelfPanel === 'upload' ? 'true' : 'false'}
                            onClick={() => handleTogglePanel('upload')}
                            className="bs-action-btn bs-press-pill bs-focus"
                          >
                            <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span aria-hidden="true">upload</span>
                            {activeShelfPanel !== 'upload' && uploadQueue.isUploading ? (
                              <span
                                aria-hidden="true"
                                className="absolute -top-2 -right-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F3CC97] px-1.5 text-xs font-extrabold leading-none tabular-nums text-[#6B1B3D]"
                              >
                                {uploadQueue.completedCount}/{uploadQueue.items.length}
                              </span>
                            ) : activeShelfPanel !== 'upload' && hasUnreadUploadOutcome && hasUploadProblem ? (
                              <span
                                aria-hidden="true"
                                className="absolute -top-2 -right-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#C43670] bg-[#F9C6D8] px-1 text-xs font-extrabold leading-none tabular-nums text-[#6B1B3D]"
                              >
                                {uploadQueue.failedCount > 0 ? uploadQueue.failedCount : '!'}
                              </span>
                            ) : null}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div
                      className="bs-ribbon"
                      data-wave={ribbonWave}
                      data-compact="true"
                    >
                      <span className="bs-ribbon-wave" aria-hidden="true" />

                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        {isAlbumsView && !activeAlbumId ? (
                          <span aria-hidden="true" className="pointer-events-none hidden w-9 shrink-0 min-[360px]:block sm:w-12">
                            <CapybaraMascot className="block h-auto w-full" />
                          </span>
                        ) : null}
                        <span className="bs-font-display truncate text-lg font-bold text-[#6B1B3D] sm:text-xl">
                          {ribbonTitle}
                        </span>
                        <span
                          className="bs-count-pill"
                          aria-live="polite"
                          title={toolbarCountLabel}
                        >
                          <span aria-hidden="true" className="sm:hidden">
                            {formatCompactCountBadge(toolbarCountLabel)}
                          </span>
                          <span className="sr-only sm:not-sr-only">{toolbarCountLabel}</span>
                        </span>
                      </div>
                    </div>
                  )}

                  {visibleShelfPanel ? (
                    <div
                      id="gallery-shelf-panel"
                      role={isPanelClosing ? undefined : 'region'}
                      aria-hidden={isPanelClosing || undefined}
                      aria-label={
                        isPanelClosing
                          ? undefined
                          : visibleShelfPanel === 'upload'
                            ? 'Upload photos panel'
                            : 'Search and filter photos panel'
                      }
                      data-state={isPanelClosing ? 'closing' : 'open'}
                      style={{
                        '--popover-anchor-x': popoverAnchor.x,
                        '--popover-top': popoverAnchor.top,
                      }}
                      className="gallery-popover-layer pt-1.5"
                    >
                      <div className="gallery-popover-notch top-[0px]" aria-hidden="true" />
                      <div className="bs-shelf-card">
                        <div className="bs-shelf-header">
                          <h2 className="bs-font-display text-base font-bold text-[#6B1B3D]">
                            {visibleShelfPanel === 'upload' ? 'Upload Photos' : 'Search & Filter'}
                          </h2>
                          <button
                            type="button"
                            aria-label="Close panel"
                            onClick={() => closeShelfPanel({ restoreFocus: true })}
                            className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
                          >
                            <X className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div
                          key={visibleShelfPanel}
                          className="gallery-popover-content p-4 sm:p-5 [&_[role=search]]:rounded-none [&_[role=search]]:border-0 [&_[role=search]]:bg-transparent [&_[role=search]]:p-0"
                        >
                          {visibleShelfPanel === 'upload' ? (
                            <UploadDropzone
                              uploadQueue={uploadQueue}
                              pendingFilesBatch={pendingDropBatch}
                              onPendingFilesHandled={() => setPendingDropBatch(null)}
                              targetAlbum={uploadTargetAlbum}
                              onViewTrash={() => handleSelectView('trash')}
                            />
                          ) : (
                            <PhotoFilterBar
                              filters={filters}
                              onChange={updateScopedFilters}
                              onClear={() => updateScopedFilters(DEFAULT_PHOTO_FILTERS)}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!isBoothView && activeShelfPanel !== 'upload' && uploadQueue.isUploading ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2 text-xs font-bold text-[#6B1B3D]"
                >
                  <span className="tabular-nums">
                    Uploading {uploadQueue.completedCount} of {uploadQueue.items.length} photos…
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {!isTrashView ? (
                      <button
                        type="button"
                        onClick={() => openShelfPanel('upload')}
                        className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5]"
                      >
                        View queue
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={uploadQueue.handleCancelUpload}
                      className="bs-press bs-btn-primary-shadow bs-focus min-h-11 rounded-full border-[2.5px] border-[#6B1B3D] bg-[#6B1B3D] px-3.5 py-1.5 text-xs font-bold text-[#FBF4EB] hover:border-[#C43670] hover:bg-[#C43670]"
                    >
                      Cancel upload
                    </button>
                  </div>
                </div>
              ) : !isBoothView && activeShelfPanel !== 'upload' && hasUnreadUploadOutcome ? (
                <div
                  role={hasUploadProblem ? 'alert' : 'status'}
                  aria-live={hasUploadProblem ? 'assertive' : 'polite'}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] px-4 py-2 text-xs font-bold text-[#6B1B3D] ${
                    hasUploadProblem ? 'bg-[#F9C6D8]' : 'bg-[#F3CC97]'
                  }`}
                >
                  <span className="min-w-0 flex-1 break-words tabular-nums">
                    {uploadQueue.batchError
                      ? uploadQueue.batchError
                      : uploadQueue.failedCount > 0
                        ? `Upload finished: ${uploadQueue.completedCount} of ${uploadQueue.items.length} ready, ${uploadQueue.failedCount} failed.`
                        : uploadQueue.cancelledCount > 0
                          ? uploadQueue.completedCount > 0
                            ? `Upload cancelled: ${uploadQueue.completedCount} of ${uploadQueue.items.length} ready, ${uploadQueue.cancelledCount} cancelled.`
                            : `Upload cancelled (${uploadQueue.cancelledCount} ${
                                uploadQueue.cancelledCount === 1 ? 'file' : 'files'
                              }).`
                          : uploadQueue.albumAttachStatus
                            ? uploadQueue.albumAttachStatus
                            : `Uploaded ${uploadQueue.completedCount} ${
                                uploadQueue.completedCount === 1 ? 'photo' : 'photos'
                              } to your vault.`}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {uploadQueue.retryableCount > 0 ? (
                      <button
                        type="button"
                        onClick={uploadQueue.handleRetryFailed}
                        className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
                      >
                        Retry Failed ({uploadQueue.retryableCount})
                      </button>
                    ) : null}
                    {isQuotaUploadError && !isTrashView ? (
                      <button
                        type="button"
                        onClick={() => handleSelectView('trash')}
                        className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
                      >
                        View Trash
                      </button>
                    ) : null}
                    {!isTrashView ? (
                      <button
                        type="button"
                        onClick={() => openShelfPanel('upload')}
                        className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#FBD9E5]"
                      >
                        View queue
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-label="Dismiss upload summary"
                      onClick={() => setDismissedUploadRunId(uploadQueue.batchRunId)}
                      className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#FBD9E5]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : null}

              {!isBoothView && !isAlbumsView && activeFilterChips.length > 0 ? (
                <div
                  role="region"
                  aria-label="Active filters"
                  className="flex flex-wrap items-center gap-2 text-xs"
                >
                  {activeFilterChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      aria-label={`Remove ${chip.label} filter`}
                      onClick={() =>
                        updateScopedFilters((prev) => ({
                          ...prev,
                          ...chip.removePatch,
                        }))
                      }
                      className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3.5 py-2 font-bold text-[#6B1B3D] hover:bg-[#F283AF]"
                    >
                      <span>{chip.label}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => updateScopedFilters(DEFAULT_PHOTO_FILTERS)}
                    className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
                  >
                    Clear all
                  </button>
                </div>
              ) : null}

              {actionToast ? (
                <div
                  key={actionToast.id}
                  role="status"
                  aria-live="polite"
                  data-above-batch={isSelectionBarOpen ? 'true' : 'false'}
                  className="bs-toast-fixed flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] px-4 py-2.5 text-xs font-bold text-[#6B1B3D]"
                >
                  <span className="min-w-0 flex-1">{actionToast.message}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    {actionToast.undoPhotoIds?.length > 0 ? (
                      <button
                        type="button"
                        disabled={undoTrashMutation.isPending}
                        onClick={() => undoTrashMutation.mutate(actionToast.undoPhotoIds)}
                        className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#E5B678] disabled:opacity-45"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{undoTrashMutation.isPending ? 'Restoring…' : 'Undo'}</span>
                      </button>
                    ) : null}
                    <button
                      type="button"
                      aria-label="Dismiss notice"
                      onClick={() => setActionToast(null)}
                      className="bs-press bs-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] text-[#6B1B3D] hover:bg-[#F3CC97]"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ) : null}

              {isTrashView ? (
                <p
                  role="note"
                  className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-2.5 text-xs font-bold text-[#6B1B3D]"
                >
                  Trash keeps photos for {TRASH_RETENTION_DAYS} days and counts toward your 5 GB quota.
                </p>
              ) : null}

              {isSelectionBarOpen ? (
                <div
                  ref={batchBarRef}
                  role="region"
                  aria-label="Batch selection actions"
                  className="bs-batch-bar"
                >
                  <div className="bs-batch-bar-head">
                    <span className="rounded-full border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-1 font-extrabold tabular-nums text-[#6B1B3D]">
                      {selectedPhotoIds.length} / {MAX_BATCH_FILES} selected
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBatchBusy}
                        onClick={handleSelectAllVisible}
                        className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 font-bold text-[#6B1B3D] hover:bg-[#F9C6D8] disabled:opacity-45"
                      >
                        <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Select All (up to {MAX_BATCH_FILES})</span>
                      </button>

                      {selectedPhotoIds.length > 0 ? (
                        <button
                          type="button"
                          disabled={isBatchBusy}
                          onClick={() => {
                            setSelectedPhotoIds([]);
                            setSelectionLimitNotice(null);
                            setBatchActionStatus(null);
                            setConfirmBatchPermanentDelete(false);
                            setConfirmLeaveForAlbum(false);
                          }}
                          className="bs-press bs-focus min-h-11 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1.5 font-bold text-[#6B1B3D] hover:bg-[#F9C6D8] disabled:opacity-45"
                        >
                          Clear
                        </button>
                      ) : null}
                    </div>
                  </div>

                  <div className="bs-batch-bar-body">
                    {isTrashView ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                          onClick={() => batchRestoreMutation.mutate(selectedPhotoIds)}
                          className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-4 py-2 font-bold text-[#FBF4EB] hover:border-[#6B1B3D] hover:bg-[#6B1B3D] disabled:opacity-45"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {batchRestoreMutation.isPending ? 'Restoring…' : 'Restore Selected'}
                          </span>
                        </button>

                        {confirmBatchPermanentDelete && selectedPhotoIds.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold tabular-nums text-[#6B1B3D]">
                              Cannot be undone — delete {selectedPhotoIds.length} forever
                              {selectedTotalBytes > 0 ? ` (frees ${formatBytes(selectedTotalBytes)})` : ''}?
                            </span>
                            <button
                              ref={batchCancelDeleteRef}
                              type="button"
                              disabled={isBatchBusy}
                              onClick={() => {
                                setConfirmBatchPermanentDelete(false);
                                window.requestAnimationFrame(() => {
                                  batchPermanentDeleteBtnRef.current?.focus?.();
                                });
                              }}
                              className="bs-press bs-focus min-h-11 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-2 font-bold text-[#6B1B3D] hover:bg-[#F9C6D8] disabled:opacity-45"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={isBatchBusy}
                              onClick={() => batchPermanentDeleteMutation.mutate(selectedPhotoIds)}
                              className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#6B1B3D] bg-[#6B1B3D] px-4 py-2 font-bold text-[#FBF4EB] hover:border-[#C43670] hover:bg-[#C43670] disabled:opacity-45"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {batchPermanentDeleteMutation.isPending
                                  ? 'Deleting…'
                                  : 'Delete Forever'}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <button
                            ref={batchPermanentDeleteBtnRef}
                            type="button"
                            disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                            onClick={() => setConfirmBatchPermanentDelete(true)}
                            className="bs-press-pill bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-4 py-2 font-bold text-[#6B1B3D] hover:bg-[#F283AF] disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Delete Permanently</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        {albumsList.length > 0 ? (
                          <div className="flex w-full min-w-0 items-center gap-2 md:w-auto">
                            <select
                              aria-label="Target album for batch add"
                              value={effectiveBatchAlbumId}
                              disabled={isBatchBusy}
                              onChange={(event) => setBatchAlbumId(event.target.value)}
                              className="bs-input min-w-0 flex-1 px-3 py-2 text-base md:flex-none md:text-xs"
                            >
                              {albumsList.map((album) => (
                                <option key={album.id} value={album.id}>
                                  {album.title}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={
                                selectedPhotoIds.length === 0 || !effectiveBatchAlbumId || isBatchBusy
                              }
                              onClick={() =>
                                batchAddToAlbumMutation.mutate({
                                  albumId: effectiveBatchAlbumId,
                                  photoIds: selectedPhotoIds,
                                })
                              }
                              className="bs-press bs-focus inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-3.5 py-2 font-bold text-[#6B1B3D] hover:bg-[#E5B678] disabled:opacity-45"
                            >
                              <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {batchAddToAlbumMutation.isPending ? 'Adding…' : 'Add to Album'}
                              </span>
                            </button>
                          </div>
                        ) : confirmLeaveForAlbum ? (
                          <div className="flex flex-wrap items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-2.5 py-1">
                            <span className="font-bold text-[#6B1B3D]">
                              Leave and clear {selectedPhotoIds.length} selected?
                            </span>
                            <button
                              type="button"
                              onClick={() => setConfirmLeaveForAlbum(false)}
                              className="bs-press bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3 py-1 font-bold text-[#6B1B3D]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectView('albums')}
                              className="bs-press bs-btn-primary-shadow bs-focus min-h-11 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-3 py-1 font-bold text-[#FBF4EB]"
                            >
                              Open Albums
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedPhotoIds.length > 0) {
                                setConfirmLeaveForAlbum(true);
                              } else {
                                handleSelectView('albums');
                              }
                            }}
                            className="bs-press bs-focus inline-flex min-h-11 items-center gap-1.5 rounded-[14px] border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-2 font-bold text-[#6B1B3D] hover:bg-[#F3CC97]"
                          >
                            <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Create Album</span>
                          </button>
                        )}

                        <div className="flex w-full items-center gap-2 md:order-3 md:w-auto">
                          <button
                            type="button"
                            disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                            onClick={() =>
                              batchDownloadZipMutation.mutate({
                                photoIds: selectedPhotoIds,
                                stripExif: batchStripExif,
                              })
                            }
                            className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-4 py-2 font-extrabold text-[#FBF4EB] hover:border-[#6B1B3D] hover:bg-[#6B1B3D] disabled:opacity-45 md:flex-none"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {batchDownloadZipMutation.isPending ? 'Zipping…' : 'Download ZIP'}
                            </span>
                          </button>

                          <button
                            type="button"
                            disabled={selectedPhotoIds.length === 0 || isBatchBusy}
                            onClick={() => batchTrashMutation.mutate(selectedPhotoIds)}
                            className="bs-press-pill bs-focus inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-4 py-2 font-bold text-[#6B1B3D] hover:bg-[#F283AF] disabled:opacity-45 md:flex-none"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{batchTrashMutation.isPending ? 'Moving…' : 'Move to Trash'}</span>
                          </button>
                        </div>

                        <label
                          title="Strips GPS and camera info from exported ZIP copies only; vault originals stay unchanged."
                          className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[10px] px-1 py-1 font-bold text-[#6B1B3D] md:order-2 md:px-2"
                        >
                          <input
                            type="checkbox"
                            aria-label="Remove location (GPS) & camera info"
                            checked={batchStripExif}
                            onChange={(event) => setBatchStripExif(event.target.checked)}
                            disabled={isBatchBusy}
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-2 border-[#C43670] peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-[2px] peer-focus-visible:outline-[#6B1B3D] ${
                              batchStripExif ? 'bg-[#F3CC97]' : 'bg-[#FBF4EB]'
                            }`}
                          >
                            {batchStripExif ? (
                              <CheckmarkSvg className="bs-sticker-svg bs-check-wiggle h-3.5 w-3.5" />
                            ) : null}
                          </span>
                          <span className="leading-tight">
                            Remove location (GPS) &amp; camera info{' '}
                            <span className="font-semibold text-[#6B1B3D]">(ZIP only)</span>
                          </span>
                        </label>
                      </>
                    )}
                  </div>

                  {selectionLimitNotice ? (
                    <p
                      role="status"
                      aria-live="polite"
                      className="mx-3 mt-2 rounded-[14px] border-2 border-[#C43670] bg-[#F3CC97] px-3 py-2 text-xs font-bold text-[#6B1B3D] md:mx-0"
                    >
                      {selectionLimitNotice}
                    </p>
                  ) : null}

                  {batchActionStatus ? (
                    <p
                      role="status"
                      aria-live="polite"
                      className="mx-3 mt-2 rounded-[14px] border-2 border-[#C43670] bg-[#FBF4EB] px-3 py-2 text-xs font-bold text-[#6B1B3D] md:mx-0"
                    >
                      {batchActionStatus}
                    </p>
                  ) : null}

                  {batchError ? (
                    <div
                      role="alert"
                      className="mx-3 mt-2 rounded-[14px] border-2 border-[#C43670] bg-[#F9C6D8] px-3.5 py-2 text-xs font-bold text-[#6B1B3D] md:mx-0"
                    >
                      {batchError.message || 'Unable to complete batch action'}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!isSelectionBarOpen && batchError ? (
                <div
                  role="alert"
                  className="rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-3.5 py-2.5 text-xs font-bold text-[#6B1B3D]"
                >
                  {batchError.message || 'Unable to complete batch action'}
                </div>
              ) : null}

              {activePendingViewSwitch ? (
                <div
                  ref={pendingViewSwitchRef}
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[22px] border-[2.5px] border-[#C43670] bg-[#F3CC97] px-4 py-3 text-xs font-bold text-[#6B1B3D]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      You have an unsaved Photo Booth capture. Leave Photo Booth and discard it?
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      ref={stayInBoothBtnRef}
                      type="button"
                      onClick={() => {
                        pendingUploadAfterSwitchRef.current = false;
                        setPendingViewSwitch(null);
                        tabRefs.current.booth?.focus?.();
                      }}
                      className="bs-press-pill bs-focus inline-flex min-h-11 items-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-4 py-2 text-sm font-bold text-[#6B1B3D] hover:bg-[#FBD9E5]"
                    >
                      Stay in Photo Booth
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const shouldOpenUpload = pendingUploadAfterSwitchRef.current;
                        pendingUploadAfterSwitchRef.current = false;
                        handleSelectView(activePendingViewSwitch, { force: true });
                        if (shouldOpenUpload) {
                          openShelfPanel('upload');
                        }
                      }}
                      className="bs-press-pill bs-btn-primary-shadow bs-focus inline-flex min-h-11 items-center rounded-full border-[2.5px] border-[#C43670] bg-[#C43670] px-4 py-2 text-sm font-bold text-[#FBF4EB] hover:border-[#6B1B3D] hover:bg-[#6B1B3D]"
                    >
                      Discard &amp; Leave
                    </button>
                  </div>
                </div>
              ) : null}

              <section
                id={`panel-${activeView}`}
                role="tabpanel"
                aria-labelledby={`tab-${activeView}`}
                className="rounded-[22px]"
              >
                {isBoothView ? (
                  <PhotoBoothView
                    albums={albumsQuery.data?.albums ?? []}
                    initialMode={(() => {
                      const modeParam = new URLSearchParams(location.search).get('mode');
                      if (modeParam === 'meme') return 'meme';
                      if (modeParam === 'together') return 'together';
                      return 'classic';
                    })()}
                    onModeChange={(nextMode) => {
                      const targetUrl =
                        nextMode === 'meme'
                          ? '/booth?mode=meme'
                          : nextMode === 'together'
                            ? '/booth?mode=together'
                            : '/booth';
                      if (`${location.pathname}${location.search}` !== targetUrl) {
                        navigate(targetUrl, { replace: true });
                      }
                    }}
                    onSavedToLibrary={() => {
                      setPendingViewSwitch(null);
                    }}
                    onOpenInEditor={(photo) => {
                      setPendingViewSwitch(null);
                      setEditingPhoto(photo);
                    }}
                    onViewInLibrary={() => {
                      handleSelectView('library');
                    }}
                    onExitBooth={() => {
                      handleSelectView('library');
                    }}
                    onUploadInstead={() => {
                      const switched = handleSelectView('library');
                      if (switched) {
                        openShelfPanel('upload');
                      } else {
                        pendingUploadAfterSwitchRef.current = true;
                      }
                    }}
                    onUnsavedCaptureChange={handleBoothUnsavedCaptureChange}
                  />
                ) : isAlbumsView ? (
                  <AlbumsView
                    selectedAlbumId={activeAlbumId}
                    onSelectAlbum={(nextAlbumId) =>
                      changeSurface('album-page', () => navigate(nextAlbumId ? `/albums/${nextAlbumId}` : '/albums'), {
                        backwards: !nextAlbumId,
                      })
                    }
                    onSelectPhoto={openPhoto}
                    onUploadToAlbum={() => openShelfPanel('upload')}
                    onViewTrash={() => handleSelectView('trash')}
                    onActiveAlbumChange={setActiveAlbumMeta}
                    onIndexSummaryChange={setAlbumIndexSummary}
                  />
                ) : (
                  <div className="space-y-4">
                    {visiblePhotos.length > 0 && photosQuery.error && !photosQuery.isFetchNextPageError ? (
                      <div
                        role="alert"
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F9C6D8] px-4 py-2.5 text-xs font-bold text-[#6B1B3D]"
                      >
                        <span>
                          {photosQuery.error?.message || 'Unable to refresh photos. Showing previous results.'}
                        </span>
                        <button
                          type="button"
                          disabled={photosQuery.isFetching}
                          onClick={() => photosQuery.refetch()}
                          className="bs-press bs-focus min-h-11 shrink-0 rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-3.5 py-1.5 text-xs font-bold text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-45"
                        >
                          Retry
                        </button>
                      </div>
                    ) : null}
                    <PhotoGrid
                      photos={visiblePhotos}
                      isLoading={photosQuery.isLoading}
                      error={visiblePhotos.length === 0 ? photosQuery.error : null}
                      onRetry={() => photosQuery.refetch()}
                      isRetrying={photosQuery.isFetching}
                      onSelectPhoto={openPhoto}
                      onUploadClick={() => openShelfPanel('upload')}
                      onOpenBooth={() => handleSelectView('booth')}
                      mode={activeView}
                      hasActiveFilters={isFiltered}
                      onClearFilters={() => updateScopedFilters(DEFAULT_PHOTO_FILTERS)}
                      selectionMode={isSelecting}
                      selectedPhotoIds={selectedPhotoIds}
                      onToggleSelectPhoto={togglePhotoSelection}
                    />

                    {visiblePhotos.length > 0 &&
                    (photosQuery.hasNextPage || photosQuery.isFetchNextPageError) ? (
                      <div
                        className="flex flex-col items-center justify-center gap-3 rounded-[18px] border-[2.5px] border-[#C43670] bg-[#FBD9E5] px-4 py-3 text-center sm:flex-row sm:justify-between"
                        style={{ boxShadow: '0 2px 0 #C43670' }}
                      >
                        <div className="flex flex-col items-center gap-1.5 sm:flex-row sm:gap-3">
                          <div className="flex items-center gap-1.5" aria-hidden="true">
                            {Array.from({ length: visibleDotCount }, (_, index) => (
                              <span
                                key={index}
                                className="bs-page-dot"
                                data-active={index < activeDotCount ? 'true' : 'false'}
                              />
                            ))}
                          </div>
                          <p className="text-xs font-bold tabular-nums text-[#6B1B3D]">
                            Showing {visiblePhotos.length} of {totalPhotos}{' '}
                            {totalPhotos === 1 ? 'photo' : 'photos'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {photosQuery.isFetchNextPageError ? (
                            <span role="alert" className="text-xs font-bold text-[#6B1B3D]">
                              {photosQuery.error?.message || 'Could not load more photos.'}
                            </span>
                          ) : null}
                          <button
                            type="button"
                            disabled={photosQuery.isFetchingNextPage}
                            onClick={() => photosQuery.fetchNextPage()}
                            className="bs-press-pill bs-focus inline-flex min-h-11 items-center justify-center rounded-full border-[2.5px] border-[#C43670] bg-[#FBF4EB] px-5 py-2 text-xs font-extrabold text-[#6B1B3D] hover:bg-[#F3CC97] disabled:opacity-50"
                          >
                            {photosQuery.isFetchingNextPage
                              ? 'Loading more…'
                              : photosQuery.isFetchNextPageError
                                ? 'Retry loading more'
                                : 'Load more photos'}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )}
              </section>
            </main>

          {!isBoothView && !isAlbumsView ? (
            <footer className={`bs-footer ${isSelectionBarOpen ? 'hidden md:block' : ''}`}>
              <div className="bs-footer-scene" aria-hidden="true">
                <FooterTreesLeft className="bs-sticker-svg bs-footer-trees" />
                <PuffyCloud className="bs-sticker-svg bs-footer-cloud bs-footer-cloud-a" />
                <PuffyCloud className="bs-sticker-svg bs-footer-cloud bs-footer-cloud-b" />
                <TwinBudsSticker className="bs-sticker-svg bs-footer-buds" />
                {!(visiblePhotos.length === 0 && !isFiltered && !isTrashView && !photosQuery.isLoading && !photosQuery.error) ? (
                  <FooterCapybaraCameraScene className="bs-sticker-svg bs-footer-mascot" />
                ) : null}
              </div>
              <div className="bs-footer-ground">
                <div className="bs-planner-inner flex flex-wrap items-center justify-between gap-2 px-2 text-xs font-semibold text-[#6B1B3D] sm:px-5">
                  <span>PhotoStudio · private 5 GB vault</span>
                  <span>GPS stripped on export · 30-day trash</span>
                </div>
              </div>
            </footer>
          ) : null}
        </div>
      </div>

      {isPageDragging && canAcceptPageDrop ? (
        <div
          role="region"
          aria-label="Drop photos to upload"
          onDrop={(event) => {
            event.preventDefault();
            event.stopPropagation();
            pageDragDepthRef.current = 0;
            setIsPageDragging(false);
            const droppedFiles = Array.from(event.dataTransfer?.files ?? []);
            if (droppedFiles.length > 0) {
              openShelfPanel('upload');
              setPendingDropBatch({ id: Date.now(), files: droppedFiles });
            }
          }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#FBF4EB]/95 p-6"
        >
          <div className="flex max-w-md flex-col items-center gap-3 rounded-[22px] border-[2.5px] border-dashed border-[#C43670] bg-[#FBD9E5] px-8 py-10 text-center">
            <span className="inline-flex h-16 w-16 items-center justify-center rounded-[16px] border-[2.5px] border-[#C43670] bg-[#F3CC97]">
              <Upload className="h-8 w-8 text-[#C43670]" aria-hidden="true" />
            </span>
            <p className="bs-font-display text-base font-bold text-[#6B1B3D]">
              {uploadTargetAlbum
                ? `Drop photos to upload into "${uploadTargetAlbum.title}"`
                : 'Drop photos anywhere to upload'}
            </p>
            <p className="text-xs font-semibold text-[#6B1B3D]">
              JPEG, PNG, WebP, or HEIC · up to {MAX_BATCH_FILES} files, {MAX_UPLOAD_MB} MB each
            </p>
          </div>
        </div>
      ) : null}

      <PhotoLightbox
        slideshowEnabled={activeView === 'library'}
        key={selectedPhoto ? 'lightbox-open' : 'lightbox-closed'}
        photo={selectedPhoto}
        photos={!isAlbumsView && !isBoothView ? visiblePhotos : []}
        activeIndex={
          !isAlbumsView && !isBoothView && selectedPhoto
            ? visiblePhotos.findIndex((item) => item.id === selectedPhoto.id)
            : -1
        }
        onNavigate={(nextPhoto) => {
          resetLightboxMutations();
          changeSurface('photo-swap', () => setSelectedPhoto(nextPhoto), {
            backwards: visiblePhotos.indexOf(nextPhoto) < visiblePhotos.findIndex((item) => item.id === selectedPhoto?.id),
          });
        }}
        onOpenAlbums={() => handleSelectView('albums')}
        isDeleting={deleteMutation.isPending}
        deleteError={deleteMutation.error}
        onClose={closePhoto}
        onDelete={(photo) => deleteMutation.mutate(photo.id)}
        isRestoring={restoreMutation.isPending}
        restoreError={restoreMutation.error}
        onRestore={(photo) => restoreMutation.mutate(photo.id)}
        isPermanentDeleting={permanentDeleteMutation.isPending}
        permanentDeleteError={permanentDeleteMutation.error}
        onPermanentDelete={(photo) => permanentDeleteMutation.mutate(photo.id)}
        isUpdating={updateMetadataMutation.isPending}
        updateError={updateMetadataMutation.error}
        updateSuccess={updateMetadataMutation.isSuccess}
        onUpdateMetadata={(photoId, patch) => updateMetadataMutation.mutate({ photoId, patch })}
        albums={albumsQuery.data?.albums ?? []}
        isAddingToAlbum={addToAlbumMutation.isPending}
        addToAlbumError={addToAlbumMutation.error}
        addToAlbumStatus={
          addToAlbumMutation.isSuccess
            ? `Added to "${addToAlbumMutation.data?.album?.title ?? 'album'}"`
            : null
        }
        onAddToAlbum={(albumId, photoId) => addToAlbumMutation.mutate({ albumId, photoId })}
        returnFocusRef={postCloseFocusRef}
        isDownloading={downloadMutation.isPending}
        downloadError={downloadMutation.error}
        downloadStatus={lastDownloadStatus}
        onDownload={(photo, options) => {
          setLastDownloadStatus(null);
          downloadMutation.mutate({ photo, options });
        }}
        isSharing={shareMutation.isPending}
        shareError={shareMutation.error}
        shareStatus={shareMutation.data?.message ?? null}
        onShare={(photo, options) => shareMutation.mutate({ photo, options })}
        onOpenShareLink={(photo) => changeSurface('dialog', () => setShareLinkPhoto(photo))}
        isShareLinkOpen={Boolean(shareLinkPhoto)}
        onOpenEditor={(photo) => {
          changeSurface('studio', () => {
            resetLightboxState();
            setEditingPhoto(photo);
          });
        }}
      />

      <ShareLinkModal
        isOpen={Boolean(shareLinkPhoto)}
        targetType="photo"
        targetId={shareLinkPhoto?.id ?? null}
        targetLabel={shareLinkPhoto?.filename ?? ''}
        onClose={() => changeSurface('dialog', () => setShareLinkPhoto(null))}
      />

      <StudioEditorModal
        key={editingPhoto?.id ?? 'editor-closed'}
        photo={editingPhoto}
        onClose={() => changeSurface('studio', () => setEditingPhoto(null))}
        onPhotoUpdated={(updated) => setEditingPhoto(updated)}
      />
    </div>
  );
}
