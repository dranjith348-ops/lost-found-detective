import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const CATEGORIES = [
  'wallet', 'phone', 'laptop', 'id_card', 'bag', 'book', 'keys', 'watch', 'earbuds', 'other',
] as const;
export const categoryLabel = (c: string) => c.replace('_', ' ').replace(/^./, (s) => s.toUpperCase());

export const LOCATIONS = [
  'Main Library', 'Engineering Block', 'Science Labs', 'Student Center', 'Cafeteria',
  'Sports Complex', 'Hostel Block A', 'Admin Building', 'Main Gate',
];

export const formatDate = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
