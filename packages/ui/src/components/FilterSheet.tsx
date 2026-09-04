import type { FilterState } from './RankedCard';
import type { HelpCategoryDto } from '@friend-live/contracts';
import { Button } from './Button';
import { Dropdown } from './Dropdown';
import { Modal } from './Modal';

export interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  categories?: HelpCategoryDto[] | Array<{ name: string; slug: string }>;
  languages?: string[];
  onApply?: (filters: FilterState) => void;
}

const SORT_OPTIONS = [
  { value: 'viewers', label: 'Most viewers' },
  { value: 'newest', label: 'Newest' },
  { value: 'price_low', label: 'Price: low to high' },
  { value: 'price_high', label: 'Price: high to low' },
];

export function FilterSheet({
  open,
  onClose,
  filters,
  onChange,
  categories = [],
  languages = [],
  onApply,
}: FilterSheetProps) {
  const apply = () => {
    onApply?.(filters);
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Filter & sort">
      <div className="fl-stack">
        <Dropdown
          label="Sort by"
          value={filters.sort}
          options={SORT_OPTIONS}
          onChange={(sort) => onChange({ ...filters, sort: sort as FilterState['sort'] })}
        />
        {categories.length > 0 ? (
          <Dropdown
            label="Category"
            value={filters.categorySlug ?? ''}
            placeholder="All categories"
            options={[
              { value: '', label: 'All categories' },
              ...categories.map((c) => ({ value: c.slug, label: c.name })),
            ]}
            onChange={(categorySlug) =>
              onChange({ ...filters, categorySlug: categorySlug || undefined })
            }
          />
        ) : null}
        {languages.length > 0 ? (
          <Dropdown
            label="Language"
            value={filters.language ?? ''}
            placeholder="Any language"
            options={[
              { value: '', label: 'Any language' },
              ...languages.map((l) => ({ value: l, label: l })),
            ]}
            onChange={(language) => onChange({ ...filters, language: language || undefined })}
          />
        ) : null}
        <label className="fl-field">
          <span className="fl-label">Max price (tokens)</span>
          <input
            className="fl-input"
            type="number"
            min={0}
            placeholder="No limit"
            value={filters.maxPriceTokens ?? ''}
            onChange={(e) =>
              onChange({
                ...filters,
                maxPriceTokens: e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
          />
        </label>
        <div className="fl-row fl-row--end">
          <Button
            variant="ghost"
            type="button"
            onClick={() => onChange({ sort: 'viewers', categorySlug: undefined, language: undefined, maxPriceTokens: undefined })}
          >
            Reset
          </Button>
          <Button type="button" onClick={apply}>
            Apply filters
          </Button>
        </div>
      </div>
    </Modal>
  );
}
