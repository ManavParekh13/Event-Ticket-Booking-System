import type { EventCategory } from '../api/types';

const priceFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const dateTimeFormat = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatPrice = (amount: number) => priceFormat.format(amount);

/** Shown in the viewer's own time zone; the API stores absolute instants. */
export const formatDateTime = (iso: string) => dateTimeFormat.format(new Date(iso));

export const categoryLabel = (category: EventCategory) =>
  category.charAt(0) + category.slice(1).toLowerCase();

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;
