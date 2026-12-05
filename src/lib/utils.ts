import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats an Indian or international phone string into a safe `tel:` href.
 */
export function toTelHref(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

/**
 * Formats an email address into a safe `mailto:` href.
 */
export function toMailtoHref(email: string): string {
  return `mailto:${email.trim()}`;
}
