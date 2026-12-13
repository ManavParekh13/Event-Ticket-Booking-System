import type { FormEvent } from 'react';
import { EVENT_CATEGORIES, type SearchFilters as Filters } from '../api/types';
import { categoryLabel } from '../lib/format';
import { Button, SelectField, TextField } from './ui';

export const emptyFilters: Filters = {
  name: '',
  venue: '',
  category: '',
  from: '',
  to: '',
  minPrice: '',
  maxPrice: '',
};

export function SearchFilters({
  value,
  onChange,
  onSearch,
  onReset,
  searching,
}: {
  value: Filters;
  onChange: (filters: Filters) => void;
  onSearch: () => void;
  onReset: () => void;
  searching: boolean;
}) {
  const set = (field: keyof Filters) => (e: { target: { value: string } }) =>
    onChange({ ...value, [field]: e.target.value });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    onSearch();
  }

  return (
    <form
      role="search"
      aria-label="Search events"
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
    >
      <TextField
        label="Event name"
        value={value.name}
        onChange={set('name')}
        placeholder="e.g. Rock"
      />
      <TextField
        label="Venue"
        value={value.venue}
        onChange={set('venue')}
        placeholder="e.g. Arena"
      />
      <SelectField label="Category" value={value.category} onChange={set('category')}>
        <option value="">All categories</option>
        {EVENT_CATEGORIES.map((category) => (
          <option key={category} value={category}>
            {categoryLabel(category)}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-2">
        <TextField
          label="Min price"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={value.minPrice}
          onChange={set('minPrice')}
        />
        <TextField
          label="Max price"
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          value={value.maxPrice}
          onChange={set('maxPrice')}
        />
      </div>
      <TextField label="From" type="date" value={value.from} onChange={set('from')} />
      <TextField label="To" type="date" value={value.to} onChange={set('to')} />
      <div className="flex items-end gap-2 sm:col-span-2">
        <Button type="submit" loading={searching}>
          Search
        </Button>
        <Button variant="secondary" onClick={onReset}>
          Reset
        </Button>
      </div>
    </form>
  );
}
