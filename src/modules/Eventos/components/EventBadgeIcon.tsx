import React from 'react';
import {
  Award,
  Briefcase,
  Bus,
  CalendarCheck,
  Carrot,
  ChefHat,
  Coffee,
  Gift,
  Layers,
  Lightbulb,
  MessageCircleHeart,
  ShieldPlus,
  Sparkles,
  Star,
  Trophy,
  Wrench,
} from 'lucide-react';
import type { EventBadgeIconId } from '../types';

export function EventBadgeIcon({
  icon,
  size = 20,
  className = '',
}: {
  icon: EventBadgeIconId | string;
  size?: number;
  className?: string;
}) {
  switch (icon) {
    case 'layers':
      return <Layers size={size} className={className} />;
    case 'bus':
      return <Bus size={size} className={className} />;
    case 'coffee':
      return <Coffee size={size} className={className} />;
    case 'heart_message':
      return <MessageCircleHeart size={size} className={className} />;
    case 'carrot':
      return <Carrot size={size} className={className} />;
    case 'calendar_check':
      return <CalendarCheck size={size} className={className} />;
    case 'lightbulb':
      return <Lightbulb size={size} className={className} />;
    case 'trophy':
      return <Trophy size={size} className={className} />;
    case 'wrench':
      return <Wrench size={size} className={className} />;
    case 'briefcase':
      return <Briefcase size={size} className={className} />;
    case 'chef_hat':
      return <ChefHat size={size} className={className} />;
    case 'shield_plus':
      return <ShieldPlus size={size} className={className} />;
    case 'star':
      return <Star size={size} className={className} />;
    case 'award':
      return <Award size={size} className={className} />;
    case 'gift':
      return <Gift size={size} className={className} />;
    case 'sparkles':
    default:
      return <Sparkles size={size} className={className} />;
  }
}

export function getPersonInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'EV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
