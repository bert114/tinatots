import { Heart, Images, Sparkles, Upload } from 'lucide-react';

export const PICKER_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C43670]';

export const PICKER_INSET_FOCUS_RING =
  'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C43670]';

export const PICKER_PRESS_FX = `transition-[transform,box-shadow,background-color,color,border-color] duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] active:translate-y-[2px] active:shadow-none motion-reduce:transition-none motion-reduce:active:translate-y-0 ${PICKER_FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0`;

/** Canonical 4-tab order shared by Setup and Capture pose pickers. */
export const POSE_SOURCE_TABS = [
  { id: 'builtin', label: 'Built-in', Icon: Sparkles },
  { id: 'library', label: 'Library', Icon: Images },
  { id: 'uploads', label: 'Uploads', Icon: Upload },
  { id: 'custom', label: 'My Mix', Icon: Heart },
];

export const POSE_SOURCE_HELP_COPY = {
  builtin:
    'Ready-made solo & duo poses to copy. Tap the heart on any pose to save it to My Mix.',
  library:
    'Photos and albums from your PhotoStudio Library. Tap the heart on any photo to save it to My Mix.',
  uploads:
    'Photos saved locally in this browser (no cloud quota used until you choose Save set as album). Tap the heart to save to My Mix.',
  custom:
    'Your saved favorites from any tab — tap the heart on any pose or photo to add or remove it here.',
};

export function getPoseItemMetaLabel(item, packLabelById, librarySubView = 'photos') {
  if (item?.source === 'upload') {
    return 'Device upload';
  }
  if (item?.source === 'library') {
    return librarySubView === 'albums' ? 'Album photo' : 'Library photo';
  }
  return packLabelById?.get?.(item?.packId) || 'Built-in pose';
}
