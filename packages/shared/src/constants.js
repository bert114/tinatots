/** Maximum size per single uploaded image (20 MB). */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

/** Maximum files allowed in a single presign upload batch. */
export const MAX_BATCH_FILES = 25;

/** Default per-user storage quota (5 GB), excluding system-generated thumbnails. */
export const DEFAULT_QUOTA_BYTES = 5 * 1024 * 1024 * 1024;

/** Minutes before an incomplete pending upload stops reserving user quota. */
export const PENDING_UPLOAD_TTL_MINUTES = 15;

/** Days soft-deleted photos remain recoverable in Trash before automatic purge. */
export const TRASH_RETENTION_DAYS = 30;

/** Allowed upload MIME types before magic-byte verification. */
export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
];

/** Allowed date-axis modes when filtering gallery photos. */
export const PHOTO_DATE_MODES = ['uploaded', 'captured'];

/** Allowed file-format filter values for gallery search. */
export const PHOTO_FORMAT_FILTERS = ['jpeg', 'png', 'webp', 'heic'];

/** Allowed file-size bucket filters for gallery search. */
export const PHOTO_SIZE_BUCKETS = ['lt_100kb', '100kb_1mb', 'gt_1mb'];

/** Allowed image orientation filters for gallery search. */
export const PHOTO_ORIENTATIONS = ['landscape', 'portrait', 'square'];

/** Allowed sort preference values for photos inside an album. */
export const ALBUM_SORT_PREFERENCES = [
  'date_taken_desc',
  'date_added_desc',
  'name_asc',
  'size_desc',
  'custom',
];

/** Allowed deletion modes when deleting an album. */
export const ALBUM_DELETE_MODES = ['album_only', 'with_photos_trash'];

/** Canonical Photo Booth and Studio Editor filter presets (BOOTH-02). */
export const BOOTH_FILTER_PRESETS = [
  { id: 'original', label: 'Original' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'warm', label: 'Warm' },
  { id: 'cool', label: 'Cool' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'retro_film', label: 'Retro Film' },
  { id: 'bw', label: 'B&W' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'high_contrast', label: 'High Contrast' },
  { id: 'soft_glow', label: 'Soft Glow' },
];

/** Allowed Photo Booth countdown timer durations in seconds (BOOTH-01). */
export const BOOTH_COUNTDOWN_SECONDS = [0, 3, 5, 10];

/** Allowed aspect ratio presets in the Studio Editor (SIZE-02 / EDIT-02). */
export const EDITOR_ASPECT_PRESETS = ['original', '1:1', '9:16', '16:9', '4:3', 'passport'];

/** Allowed layer types in edit_projects.layers_json (DES-01..03, EMOJI-01..02). */
export const EDITOR_LAYER_TYPES = ['text', 'emoji', 'shape', 'photo'];

/** Allowed geometric shape / frame types for shape layers (DES-02). */
export const EDITOR_SHAPE_TYPES = ['rectangle', 'circle', 'frame'];

/** Multi-photo collage grid templates for Studio Editor (`DES-02`). */
export const EDITOR_COLLAGE_TEMPLATES = [
  {
    id: 'none',
    label: 'Single Photo',
    slotCount: 1,
    slots: [{ colSpan: 1, rowSpan: 1 }],
  },
  {
    id: 'side_by_side_2',
    label: '2-Up Side by Side',
    slotCount: 2,
    slots: [
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
    ],
  },
  {
    id: 'stack_2',
    label: '2-Up Vertical',
    slotCount: 2,
    slots: [
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
    ],
  },
  {
    id: 'feature_left_3',
    label: '3-Slot Feature',
    slotCount: 3,
    slots: [
      { colSpan: 1, rowSpan: 2 },
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
    ],
  },
  {
    id: 'grid_2x2',
    label: '2×2 Grid',
    slotCount: 4,
    slots: [
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
      { colSpan: 1, rowSpan: 1 },
    ],
  },
];

/** Categorized searchable emoji catalog for the Studio Editor (EMOJI-01). */
export const EDITOR_EMOJI_CATALOG = [
  { emoji: '😀', name: 'grinning face smile happy', category: 'Smileys' },
  { emoji: '😎', name: 'cool sunglasses smile', category: 'Smileys' },
  { emoji: '🥳', name: 'party celebrate birthday hat', category: 'Celebration' },
  { emoji: '🎉', name: 'tada confetti party celebration', category: 'Celebration' },
  { emoji: '✨', name: 'sparkles magic stars shine', category: 'Symbols' },
  { emoji: '❤️', name: 'red heart love', category: 'Hearts' },
  { emoji: '💖', name: 'sparkling pink heart love', category: 'Hearts' },
  { emoji: '🔥', name: 'fire flame hot lit', category: 'Symbols' },
  { emoji: '🌴', name: 'palm tree beach tropical vacation', category: 'Objects' },
  { emoji: '📸', name: 'camera flash photo', category: 'Objects' },
];

/** Canonical target file size presets in Kilobytes (COMP-01). */
export const TARGET_KB_PRESETS = [50, 100, 200, 500];

/** Allowed output MIME types for Target-KB compression and version export (COMP-02). */
export const COMPRESS_OUTPUT_FORMATS = ['image/jpeg', 'image/webp'];

/** Allowed version persistence modes for POST /api/photos/:id/save-version (IMG-03). */
export const SAVE_VERSION_MODES = ['overwrite', 'copy', 'revert'];

/** Allowed player counts for Photo Booth Meme Challenge. */
export const MEME_CHALLENGE_PLAYERS = ['solo', 'duo'];

/** Allowed shot counts for Photo Booth Meme Challenge (Single, 3-shot strip, 4-shot strip). */
export const MEME_CHALLENGE_SHOT_COUNTS = [1, 3, 4];

/** Multi-shot reference selection modes (auto-advance roulette vs. repeating same meme). */
export const MEME_CHALLENGE_STRIP_MODES = ['roulette', 'same_meme'];

/** Final output layout styles combining reference meme(s) and recreation(s). */
export const MEME_CHALLENGE_LAYOUTS = ['side_by_side', 'vertical_strip', 'grid_2x2'];

/** Selectable decorative frame themes for composed Meme Challenge outputs. */
export const MEME_CHALLENGE_FRAME_THEMES = [
  'blush_stationery',
  'classic_cream',
  'midnight_film',
];

/** Allowed randomization pool scopes for Photo Booth Meme Challenge. */
export const MEME_CHALLENGE_DECK_SCOPES = ['builtin', 'uploads', 'library', 'custom', 'album'];
