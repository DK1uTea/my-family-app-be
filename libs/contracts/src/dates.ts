export type DateFormat = 'DD/MM/YYYY' | 'DD-MM-YYYY' | 'MM/DD/YYYY' | 'MM-DD-YYYY';

export function nowUtc(): Date {
  return new Date();
}
