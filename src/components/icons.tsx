// Icons of the Mini CRM. Sprint 014 (Salvador, T7) replaces D-002-2's hand-drawn SVGs with Lucide (lucide-react, ISC
// licence): one stroke style for the whole app. Every icon is decorative — the accessible name always comes from the
// text next to it — so they are hidden from assistive technology and never focusable. Pages import these names, never
// lucide-react directly, so the set stays small and consistent.
import type { LucideIcon } from "lucide-react";
import {
  Archive,
  ArrowLeft,
  ArrowRightLeft,
  CalendarCheck,
  CalendarDays,
  CalendarX2,
  Check,
  ChevronsLeft,
  ChevronsRight,
  CircleAlert,
  CircleDashed,
  CircleDot,
  CircleX,
  Clock,
  Columns3,
  Eye,
  EyeOff,
  Handshake,
  Hourglass,
  House,
  ListFilter,
  ListChecks,
  Menu,
  MessageCircle,
  Percent,
  Plus,
  Search,
  ShieldCheck,
  ShoppingCart,
  Target,
  Trophy,
  User,
  UserCheck,
  UserRoundX,
  Users,
  X,
} from "lucide-react";

type IconProps = { className?: string };

const icon = (Glyph: LucideIcon) =>
  function Icon({ className = "size-5" }: IconProps) {
    return <Glyph aria-hidden="true" focusable="false" strokeWidth={2} className={className} />;
  };

// Shell and navigation.
export const HomeIcon = icon(House);
export const PipelineIcon = icon(Columns3);
export const FollowUpsIcon = icon(CalendarDays);
export const ContactsIcon = icon(Users);
export const AdminIcon = icon(ShieldCheck);
export const MenuIcon = icon(Menu);
export const CloseIcon = icon(X);
export const CollapseIcon = icon(ChevronsLeft);
export const ExpandIcon = icon(ChevronsRight);

// Feedback and fields.
export const AlertIcon = icon(CircleAlert);
export const CheckIcon = icon(Check);
export const ClockIcon = icon(Clock);
export const EyeIcon = icon(Eye);
export const EyeOffIcon = icon(EyeOff);

// People.
export const UserIcon = icon(User);
/** «Sin asignar»: a dashed outline, not a crossed-out person. */
export const UserOffIcon = icon(CircleDashed);
export const UnassignedIcon = icon(UserRoundX);

// Actions.
export const PlusIcon = icon(Plus);
export const ArrowLeftIcon = icon(ArrowLeft);
export const SearchIcon = icon(Search);
export const FilterIcon = icon(ListFilter);
export const MoveIcon = icon(ArrowRightLeft);
export const AssignIcon = icon(UserCheck);
export const ScheduleIcon = icon(CalendarCheck);
export const RejectIcon = icon(X);

// States (StatusBadge, FollowUpBadge) and indicators (MetricCard).
export const OverdueIcon = icon(CircleAlert);
export const AbandonedIcon = icon(Archive);
export const PendingIcon = icon(Clock);
export const UnscheduledIcon = icon(CalendarX2);
export const WonIcon = icon(Trophy);
export const LostIcon = icon(CircleX);
export const NewIcon = icon(CircleDot);
export const ContactedIcon = icon(MessageCircle);
export const NegotiationIcon = icon(Handshake);
export const OpportunitiesIcon = icon(Target);
export const RateIcon = icon(Percent);
export const DurationIcon = icon(Hourglass);
export const FollowUpCountIcon = icon(ListChecks);
export const PurchasesIcon = icon(ShoppingCart);
