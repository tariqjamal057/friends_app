import {
  Bot,
  CircleDot,
  Clapperboard,
  Flame,
  IdCard,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  ListMusic,
  PanelTop,
  Target,
  type LucideIcon,
} from 'lucide-react';
import type { ShowTab } from '../components/ShowSettings';

/**
 * The steps behind the Broadcast Center's readiness ring. Every entry is
 * measurable — the ring draws one tick per item, so the checklist and the
 * ring are the same eleven facts stated twice.
 *
 * Nothing in this list is a wish. A step only appears here if the app can
 * read its state from an endpoint and, where the fix is elsewhere, link
 * somewhere that actually exists. Steps with no backing data model (custom
 * profile panels, stream games, photo requests in messages) were left out
 * rather than shipped as permanently-incomplete filler.
 */
export type ChecklistGroup = 'profile' | 'broadcast';

/**
 * How complete a step is. `unknown` is the honest third state: the endpoint
 * that would answer this failed, and guessing either way would lie on a
 * surface whose entire job is telling the creator where they stand.
 */
export type StepState = 'done' | 'todo' | 'unknown';

/** Where a step gets fixed. The three kinds exist because the studio has three consoles. */
export type ChecklistTarget =
  /** A route in the console or profile app — always reachable. */
  | { kind: 'console'; to: string; label: string }
  /** A `?settings=` tab inside the live room. Only linkable while on air. */
  | { kind: 'show-settings'; tab: ShowTab; label: string }
  /** Only settable during a broadcast. Shown as a note, never a dead link. */
  | { kind: 'on-air-only'; label: string };

export interface ChecklistStep {
  id: string;
  group: ChecklistGroup;
  label: string;
  /** One line on why this step is worth the creator's two minutes. */
  hint: string;
  Icon: LucideIcon;
  /** Matches the `.studio-tile--*` swatches. */
  tone: 'orchid' | 'amber' | 'sky' | 'emerald' | 'rose' | 'fuchsia' | 'violet' | 'slate';
  target: ChecklistTarget;
}

export const CHECKLIST: ChecklistStep[] = [
  // --- Profile: five steps, all fixed from the console ---------------------
  {
    id: 'avatar',
    group: 'profile',
    label: 'Main photo',
    hint: 'Faces are how viewers recognise you in the room list and chat.',
    Icon: ImageIcon,
    tone: 'orchid',
    target: { kind: 'console', to: '/settings/profile', label: 'Profile' },
  },
  {
    id: 'banner',
    group: 'profile',
    label: 'Background photo',
    hint: 'Carries through to your public profile header and room entry.',
    Icon: PanelTop,
    tone: 'violet',
    target: { kind: 'console', to: '/settings/profile', label: 'Profile' },
  },
  {
    id: 'photos',
    group: 'profile',
    label: '5 public photos',
    hint: 'A gallery gives new viewers a reason to stay past the first minute.',
    Icon: Images,
    tone: 'rose',
    target: { kind: 'console', to: '/?tab=content', label: 'My content' },
  },
  {
    id: 'video',
    group: 'profile',
    label: '1 public video',
    hint: 'Teases what you are like in action, before they ever join a room.',
    Icon: Clapperboard,
    tone: 'slate',
    target: { kind: 'console', to: '/?tab=content', label: 'My content' },
  },
  {
    id: 'information',
    group: 'profile',
    label: 'Fill in your information',
    hint: 'Bio, category, language and location — the fastest route to a follow.',
    Icon: IdCard,
    tone: 'sky',
    target: { kind: 'console', to: '/settings/profile', label: 'Profile' },
  },

  // --- Broadcast: six steps the show settings console owns ---------------
  // These live inside the live room (`?settings=`), so they are only
  // linkable while a room is up. Offline they read as a note.
  {
    id: 'activities',
    group: 'broadcast',
    label: "Add your show's activities",
    hint: 'Tells viewers what your public, private and exclusive shows include.',
    Icon: Flame,
    tone: 'amber',
    target: { kind: 'show-settings', tab: 'details', label: 'My Details' },
  },
  {
    id: 'tipMenu',
    group: 'broadcast',
    label: 'Set up a tip menu',
    hint: 'Priced requests turn a viewer saying thanks into a transaction.',
    Icon: ListMusic,
    tone: 'orchid',
    target: { kind: 'show-settings', tab: 'controls', label: 'Show controls' },
  },
  {
    id: 'bots',
    group: 'broadcast',
    label: 'Turn on a chatbot',
    hint: 'Handles greetings and milestones so you can stay in the show.',
    Icon: Bot,
    tone: 'violet',
    target: { kind: 'show-settings', tab: 'extensions', label: 'Extensions' },
  },
  {
    id: 'recording',
    group: 'broadcast',
    label: 'Turn on recordable show',
    hint: 'Lets viewers save the best moments and share them onward.',
    Icon: CircleDot,
    tone: 'rose',
    target: { kind: 'show-settings', tab: 'controls', label: 'Show controls' },
  },
  {
    id: 'goal',
    group: 'broadcast',
    label: 'Set a show goal',
    hint: 'A number on the deck gives tonight something to climb toward.',
    Icon: Target,
    tone: 'emerald',
    target: { kind: 'show-settings', tab: 'controls', label: 'Show controls' },
  },
  {
    id: 'feedPost',
    group: 'broadcast',
    label: 'Make a feed post',
    hint: 'Keeps your audience close between shows, not just during them.',
    Icon: LayoutGrid,
    tone: 'fuchsia',
    target: { kind: 'show-settings', tab: 'feed', label: 'Feed' },
  },
];

export const CHECKLIST_GROUPS: { id: ChecklistGroup; title: string; caption: string }[] = [
  { id: 'profile', title: 'Profile settings', caption: 'How viewers find and recognise you' },
  { id: 'broadcast', title: 'Broadcast settings', caption: 'What makes the show worth staying in' },
];
