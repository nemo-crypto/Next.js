import Link from 'next/link';
import styles from './page.module.css';
import { getMessages, translate } from '../../src/lib/i18n/server';
import { locales, localizedPath } from '../../src/lib/routing';
import { translatedMetadata } from '../../src/lib/page-metadata';
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
    return translatedMetadata((await params).locale, 'common', 'seo', '/');
}
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
    const { locale } = await params;
    const common = await getMessages(locale, 'common');
    const demo = process.env.NEXT_PUBLIC_TEMPLATE_DEMO === 'true';
    const languageNames = new Intl.DisplayNames([locale], { type: 'language' });
    const entries = [
        ['/price', 'price', 'title'], ['/converter', 'converter', 'seo.title'],
        ['/flexible-staking', 'flexible', 'list.sloganTitle'], ['/btr-lockup-staking', 'btrlockup', 'list.sloganTitle'],
        ['/btc-xrp-eth-trading-bot', 'autoinvest', 'tdk.title'], ['/staking/learn-staking', 'learnstaking', 'main.title'],
    ];
    const links = await Promise.all(entries.map(async ([path, namespace, key]) => ({
        path,
        title: translate(await getMessages(locale, namespace), key),
    })));
    if (demo) links.push(
        { path: '/price/ETH', title: 'Ethereum price' },
        { path: '/converter/BTC-to-USD', title: 'BTC / USD' },
        { path: '/converter/2-ETH-to-USD', title: 'Convert 2 ETH to USD' },
        { path: '/flexible-staking/btc', title: 'BTC flexible staking' },
        { path: '/btr-lockup-staking/btc', title: 'BTC lockup details' },
        { path: '/land/sample', title: 'Sample campaign' },
    );
    return <main className={styles.main}>
        <h1>{translate(common, 'seo.title')}</h1><p>{translate(common, 'seo.description')}</p>
        <nav aria-label='Explore'><ul>{links.map(link => <li key={link.path}><Link href={localizedPath(link.path, locale)}>{link.title}</Link></li>)}</ul></nav>
        {demo && (
            <details className={styles.languages}>
                <summary>Languages · {languageNames.of(locale)}</summary>
                <ul>
                    {locales.map(language => (
                        <li key={language}>
                            <a href={localizedPath('/', language)} hrefLang={language}
                                aria-current={language === locale ? 'page' : undefined}>
                                {languageNames.of(language)}
                            </a>
                        </li>
                    ))}
                </ul>
            </details>
        )}
    </main>;
}
