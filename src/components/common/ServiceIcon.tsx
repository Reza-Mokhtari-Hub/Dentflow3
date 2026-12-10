import {
  Activity,
  Award,
  HeartPulse,
  Microscope,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Syringe,
  type LucideProps
} from "lucide-react";
import type { ComponentType } from "react";

const ICON_MAP: Record<string, ComponentType<LucideProps>> = {
  ShieldCheck,
  Sparkles,
  Smile,
  Activity,
  HeartPulse,
  Stethoscope,
  Microscope,
  Syringe,
  Award
};

interface ServiceIconProps {
  name: string;
  className?: string;
}

export default function ServiceIcon({ name, className = "h-5 w-5" }: ServiceIconProps) {
  const Icon = ICON_MAP[name] ?? Stethoscope;
  return <Icon className={className} aria-hidden="true" />;
}
