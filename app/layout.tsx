import type { Metadata } from 'next';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/manrope';
import './globals.css';

export const metadata: Metadata = {
  title: 'Lantern — Network monitor',
  description: 'A device, activity, and reporting workspace for your local network.',
};

const preferences = `
try {
  const mode = localStorage.getItem('lantern.mode');
  const color = localStorage.getItem('lantern.color');
  if (mode === 'dark') document.documentElement.dataset.mode = mode;
  if (['mint','indigo','amber'].includes(color)) document.documentElement.dataset.color = color;
} catch {}
`;

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: preferences }} /></head>
    <body>{children}</body>
  </html>;
}
