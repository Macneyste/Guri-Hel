import type { Category } from '@gurihel/shared';
import {
  BedDouble,
  Briefcase,
  Building2,
  Castle,
  Hotel,
  House,
  LandPlot,
  Store,
  Tractor,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<Category, LucideIcon> = {
  house: House,
  apartment: Building2,
  room: BedDouble,
  villa: Castle,
  shop: Store,
  office: Briefcase,
  hotel: Hotel,
  warehouse: Warehouse,
  land: LandPlot,
  farm: Tractor,
};

export function CategoryIcon({ category, size }: { category: Category; size: number }) {
  const Icon = ICONS[category];
  return <Icon size={size} strokeWidth={1.5} aria-hidden="true" />;
}
