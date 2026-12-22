import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button';

interface PaginationProps {
  label: string;
  previousLabel: string;
  nextLabel: string;
  /** Leave a handler out when there is no page in that direction. */
  onPrevious?: (() => void) | undefined;
  onNext?: (() => void) | undefined;
}

/** Previous and next only, because the API uses cursors and has no page numbers. */
export function Pagination(props: PaginationProps) {
  const { label, previousLabel, nextLabel, onPrevious, onNext } = props;
  return (
    <nav aria-label={label} className="flex justify-between gap-2">
      <Button disabled={!onPrevious} onClick={onPrevious} icon={<ChevronLeft size={20} />}>
        {previousLabel}
      </Button>
      <Button disabled={!onNext} onClick={onNext}>
        {nextLabel}
        <ChevronRight size={20} />
      </Button>
    </nav>
  );
}
