import {
  Activity,
  Baby,
  Bone,
  Cat,
  Dog,
  GraduationCap,
  Heart,
  HeartHandshake,
  HeartPulse,
  House,
  LifeBuoy,
  Leaf,
  PawPrint,
  Pill,
  Scissors,
  Siren,
  Sparkles,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";

/** Ícone de cada causa/categoria (campo `icon` no banco). */
const ICONS: Record<string, LucideIcon> = {
  "paw-print": PawPrint,
  dog: Dog,
  cat: Cat,
  siren: Siren,
  stethoscope: Stethoscope,
  "heart-pulse": HeartPulse,
  pill: Pill,
  bone: Bone,
  house: House,
  home: House,
  scissors: Scissors,
  "hand-heart": HeartHandshake,
  "heart-handshake": HeartHandshake,
  activity: Activity,
  baby: Baby,
  "life-buoy": LifeBuoy,
  users: Users,
  "graduation-cap": GraduationCap,
  leaf: Leaf,
  sparkles: Sparkles,
  heart: Heart,
};

export function categoryIcon(name: string | null | undefined): LucideIcon {
  return (name && ICONS[name]) || Heart;
}
