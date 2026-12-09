import { ImageOff, MapPin, Clock } from 'lucide-react';
import { Badge, Card } from './ui';
import { categoryLabel, formatDate } from '../lib/utils';
import type { Report } from '../lib/api';

export function ItemCard({ item }: { item: Pick<Report, 'type' | 'title' | 'category' | 'campus_location' | 'occurred_at'> & { image_url?: string | null; status?: string } }) {
  return (
    <Card className="overflow-hidden transition-shadow hover:shadow-md">
      <div className="flex h-40 items-center justify-center bg-navy-50">
        {item.image_url
          ? <img src={item.image_url} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
          : <ImageOff className="h-8 w-8 text-navy-600/40" aria-label="No photo" />}
      </div>
      <div className="space-y-2 p-4">
        <div className="flex items-center justify-between gap-2">
          <Badge tone={item.type === 'lost' ? 'red' : 'green'}>{item.type === 'lost' ? 'Lost' : 'Found'}</Badge>
          <Badge tone="navy">{categoryLabel(item.category)}</Badge>
        </div>
        <h3 className="line-clamp-1 font-semibold">{item.title}</h3>
        <p className="flex items-center gap-1 text-xs text-slate-500"><MapPin className="h-3.5 w-3.5" aria-hidden />{item.campus_location}</p>
        <p className="flex items-center gap-1 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" aria-hidden />{formatDate(item.occurred_at)}</p>
      </div>
    </Card>
  );
}
