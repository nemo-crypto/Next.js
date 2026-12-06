import { permanentRedirect, redirect } from 'next/navigation';
import { localizedPath } from '@src/lib/routing';
export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    if (process.env.NEXT_PUBLIC_TEMPLATE_DEMO === 'true') redirect(localizedPath('/price/BTC', locale));
    permanentRedirect(localizedPath('/price/XRP', locale));
}
