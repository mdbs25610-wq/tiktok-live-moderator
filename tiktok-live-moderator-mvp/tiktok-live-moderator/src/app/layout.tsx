import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: '$ilvah | TikTok LIVE Moderator', description: 'Painel de monitoramento e moderação de TikTok LIVE' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="pt-BR"><body>{children}</body></html>; }
