import { NextRequest, NextResponse } from 'next/server';
import { templateFixture } from '@src/lib/template-fixtures';

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
type Context = { params: Promise<{ resource: string[] }> };

export async function GET(request: NextRequest, context: Context) {
    if (process.env.NEXT_PUBLIC_TEMPLATE_DEMO !== 'true') return new Response(null, { status: 404 });
    const { resource } = await context.params;
    const path = resource.join('/');
    const fixture = templateFixture(path, request.nextUrl.searchParams);
    if (!fixture) return NextResponse.json({ code: 404, message: 'Demo data unavailable.' }, { status: 404, headers });
    return NextResponse.json(fixture, { headers });
}
