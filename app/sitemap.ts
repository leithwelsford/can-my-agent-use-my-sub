import type { MetadataRoute } from 'next';
import { getRule, loadSite } from '@/lib/data';
import { cellPath, harnessPath, planPath, providerPath } from '@/lib/routes';
import { absoluteUrl } from '@/lib/site';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const { data } = loadSite();
  const paths = ['/', '/changes/', '/report/', '/sponsor/'];
  for (const harness of data.harnesses) paths.push(harnessPath(harness.id));
  for (const provider of data.providers) {
    paths.push(providerPath(provider.id));
    for (const plan of provider.plans) {
      paths.push(planPath(provider.id, plan.id));
      for (const harness of data.harnesses) {
        // A cell nobody has researched has nothing to offer a search engine yet.
        if (getRule(provider.id, plan.id, harness.id).researched) paths.push(cellPath(provider.id, plan.id, harness.id));
      }
    }
  }
  return paths.map((path) => ({ url: absoluteUrl(path) }));
}
