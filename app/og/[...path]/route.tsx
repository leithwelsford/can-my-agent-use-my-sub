import { listOgImagePaths, renderOgImage } from '@/lib/og';

// OG images are rendered once, at build time, into out/og/**.png.
export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return listOgImagePaths().map((imagePath) => ({ path: imagePath.split('/') }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const png = await renderOgImage(path);
  if (!png) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(png), {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' },
  });
}
