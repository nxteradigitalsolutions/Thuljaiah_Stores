import {
  Commissioner,
  Crimson_Pro,
  Spline_Sans_Mono,
} from 'next/font/google';

export const commissioner = Commissioner({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-commissioner',
  display: 'swap',
});

export const crimsonPro = Crimson_Pro({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-crimson-pro',
  display: 'swap',
});

export const splineSansMono = Spline_Sans_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-spline-mono',
  display: 'swap',
});

export const fontVariables = `${commissioner.variable} ${crimsonPro.variable} ${splineSansMono.variable}`;
