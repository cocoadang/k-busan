import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Manifest = Record<string, {file:string; name?:string; isDynamicEntry?:boolean; imports?:string[]; css?:string[]}>;

export function aptLaunchPage(html:string, manifest:Manifest) {
  const entry = (name:string) => {
    const seen = new Set<string>(), assets = new Set<string>();
    function visit(key:string) {
      if (seen.has(key)) return;
      seen.add(key);
      const chunk = manifest[key];
      if (!chunk) return;
      for (const path of [chunk.file, ...chunk.css ?? []]) {
        if (!/^assets\/[a-zA-Z0-9._-]+\.(js|css)$/.test(path) || html.includes('"/' + path + '"')) continue;
        // The entry script and common dependencies are already included by Vite.
        const rel = path.endsWith('.js') ? 'rel="modulepreload"' : 'rel="preload" as="style"';
        assets.add('<link ' + rel + ' crossorigin href="/' + path + '">');
      }
      for (const child of chunk.imports ?? []) visit(child);
    }
    // Rollup can use an internal key for a lazy entry shared by another chunk.
    const source = 'apps/apt/screens/' + name + '.tsx';
    const key = manifest[source] ? source : Object.keys(manifest).find(k =>
      manifest[k].isDynamicEntry && manifest[k].name === name);
    if (key) visit(key);
    return [...assets].join('\n');
  };
  const maps = entry('ApartmentMarketMap');
  const tiers = entry('AptLivingPriceMap');
  const preload = (url:string) => '<link rel="preload" as="fetch" crossorigin href="' + url + '">';
  return (query: Record<string,unknown>) => {
    const tier = query.view === 'tiers' || (query.view === 'map' && query.layer === 'living');
    if (!tier && query.view !== 'map') return;
    const hints = ['<link rel="preconnect" href="https://dapi.kakao.com">',tier ? tiers : maps];
    if (!tier) {
      const id = query.complex;
      if (typeof id === 'string' && /^(A[0-9]{8}|catalog-[a-f0-9]{24})$/.test(id)) {
        hints.push(preload('/api/apt/catalog-market-directory?view=detail&amp;id=' + id));
      }
      hints.push(preload('/api/apt/directory?view=pins'),preload('/api/apt/catalog-market-directory?view=pins'));
    }
    return html.replace('</head>', hints.join('\n') + '\n</head>');
  };
}

export function createAptLaunchPage(distPath:string) {
  const read = (file:string) => readFileSync(join(distPath,file),'utf8');
  return aptLaunchPage(read('index.html'),JSON.parse(read('.vite/manifest.json')));
}
