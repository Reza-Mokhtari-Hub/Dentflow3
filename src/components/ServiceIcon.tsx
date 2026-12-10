import React from "react";
import {
  ShieldCheck,
  Sparkles,
  Activity,
  Smile,
  Baby,
  Zap,
  Scissors,
  Award,
  HeartHandshake,
  Stethoscope,
} from "lucide-react";

export function ServiceIcon({
  iconName,
  className = "w-6 h-6 text-teal-700 dark:text-teal-400",
}: {
  iconName: string;
  className?: string;
}) {
  switch (iconName) {
    case "ShieldCheck":
      return <ShieldCheck className={className} />;
    case "Sparkles":
      return <Sparkles className={className} />;
    case "Activity":
      return <Activity className={className} />;
    case "Smile":
      return <Smile className={className} />;
    case "Baby":
      return <Baby className={className} />;
    case "Zap":
      return <Zap className={className} />;
    case "Scissors":
      return <Scissors className={className} />;
    case "Award":
      return <Award className={className} />;
    case "HeartHandshake":
      return <HeartHandshake className={className} />;
    default:
      return <Stethoscope className={className} />;
  }
}

export const renderServiceIcon = (iconName: string, className?: string) => (
  <ServiceIcon iconName={iconName} className={className} />
);
