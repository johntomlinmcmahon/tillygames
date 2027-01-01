// Generates index.html, game/<slug>/index.html and sitemap.xml from games.json.
// Run: node scripts/build.mjs   (no dependencies). Commit the generated files.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { site, games, tools = [] } = JSON.parse(readFileSync(join(root, 'games.json'), 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = p => site.url + p;
const write = (rel, text) => { const f = join(root, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); };

const head = ({ title, desc, path, image, extra = '' }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#2F5D3C">
<link rel="canonical" href="${abs(path)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${abs(path)}">
<meta property="og:image" content="${abs(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/bricolage-800.ttf" as="font" type="font/ttf" crossorigin>
<link rel="stylesheet" href="/css/site.css">
${extra}<script data-goatcounter="https://tillygames.goatcounter.com/count"
        async src="//gc.zgo.at/count.js"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="/" aria-label="${esc(site.name)} home"><img src="/img/tilly-logo.svg" alt="" width="38" height="38">${esc(site.name)}</a>
    <nav aria-label="Main">
      <a href="/#games">All games</a>
    </nav>
  </div>
</header>
`;

const foot = (extraLinks = '') => `
<footer>
  <div class="wrap">
    <div>
      <a class="brand" href="/"><img src="/img/tilly-logo.svg" alt="" width="32" height="32">${esc(site.name)}</a>
      <small class="copy">&copy; 2026 ${esc(site.name)}. ${esc(site.tagline)}</small>
    </div>
    <div class="links">
      <a href="/#games">All games</a>
${extraLinks}      <a href="mailto:${site.email}">${site.email}</a>
    </div>
  </div>
</footer>
`;

const meta = g => [g.genre, g.players, g.version && `v${g.version}`].filter(Boolean).join(' · ');
const privacyLinks = games.filter(g => g.privacyUrl).map(g => `      <a href="${g.privacyUrl}">${esc(g.title)} privacy policy</a>\n`).join('');

// ---------- home ----------
const featured = games.find(g => g.featured) || games[0];
const card = g => `      <li class="card">
        <img src="${g.cover}" alt="" width="1024" height="500" loading="lazy">
        <div class="body">
          <h3><a href="/game/${g.slug}/">${esc(g.title)}</a></h3>
          <p class="meta">${esc(meta(g))}<span class="plays" data-plays-path="${g.playUrl}" hidden></span></p>
          <p class="blurb">${esc(g.cardBlurb || g.tagline)}</p>
        </div>
      </li>`;

// Tools are not games: no details page, play count or player count. The card opens the tool itself.
const toolCard = t => `      <li class="card">
        <img src="${t.cover}" alt="" width="1024" height="500" loading="lazy">
        <div class="body">
          <h3><a href="${t.url}">${esc(t.title)}</a></h3>
          <p class="meta">${esc(t.kind)}</p>
          <p class="blurb">${esc(t.cardBlurb)}</p>
        </div>
      </li>`;
const toolSection = tools.length ? `
<section id="tools" aria-labelledby="tools-title">
  <div class="wrap">
    <h2 id="tools-title">Tools</h2>
    <ul class="grid">
${tools.map(toolCard).join('\n')}
    </ul>
  </div>
</section>` : '';

const home = head({
  title: `${site.name} - free games to play in your browser`,
  desc: `${site.name} makes calm, friendly games you can play free in your browser. Play ${games.map(g => g.title).join(', ')} and more.`,
  path: '/', image: featured.cover
}) + `
<main id="main">
<div class="hero">
  <div class="wrap">
    <div>
      <p class="eyebrow">A new place to play</p>
      <h1>${esc(site.name)}</h1>
      <h2>${esc(featured.title)}</h2>
      <p class="lede">${esc(featured.tagline)}</p>
      <p class="tags">${esc(meta(featured))}</p>
      <div class="actions">
        <a class="btn btn-primary" href="${featured.playUrl}">Play Now</a>
        <a class="btn btn-ghost" href="/game/${featured.slug}/">Details</a>
      </div>
    </div>
    <a class="hero-img" href="/game/${featured.slug}/" tabindex="-1" aria-hidden="true"><img src="${featured.cover}" alt="" width="1024" height="500"></a>
  </div>
</div>

<section id="games" aria-labelledby="games-title">
  <div class="wrap">
    <h2 id="games-title">Games</h2>
    <ul class="grid">
${games.map(card).join('\n')}
      <li class="card soon"><div><b>More on the way</b>New games are coming to Tilly Games.</div></li>
    </ul>
  </div>
</section>${toolSection}
</main>
<script src="/js/plays.js"></script>
` + foot(privacyLinks);
write('index.html', home);

// ---------- game pages ----------
for (const g of games) {
  const path = `/game/${g.slug}/`;
  const facts = [
    ['Genre', g.genre],
    ['Players', g.players, g.playersNote],
    ['Input', g.input],
    ['Platform', g.platform],
    g.price && ['Price', g.price],
    g.version && ['Version', g.version],
  ].filter(Boolean);
  const others = games.filter(o => o.slug !== g.slug);
  const jsonld = {
    '@context': 'https://schema.org', '@type': 'VideoGame', name: g.title, description: g.tagline,
    url: abs(path), image: abs(g.cover), genre: g.genre, playMode: g.players.startsWith('1') ? 'SinglePlayer' : 'MultiPlayer',
    gamePlatform: g.platform, applicationCategory: 'Game', operatingSystem: 'Any',
    publisher: { '@type': 'Organization', name: site.name, url: site.url },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
  };
  const page = head({
    title: `${g.title} - play free | ${site.name}`,
    desc: `${g.tagline} ${g.description[0]}`.slice(0, 200).replace(/\s+\S*$/, '') + '…',
    path, image: g.cover,
    extra: `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>\n`
  }) + `
<main id="main">
<div class="wrap">
  <p class="crumbs"><a href="/">${esc(site.name)}</a> / ${esc(g.title)}</p>

  <div class="gallery${g.screenshots.length < 2 ? ' single' : ''}${g.landscape ? ' land' : ''}" role="region" aria-roledescription="carousel" aria-label="${esc(g.title)} screenshots">
    <div class="track" id="track" tabindex="0">
${g.screenshots.map((s, i) => `      <figure class="slide" aria-roledescription="slide" aria-label="${i + 1} of ${g.screenshots.length}">
        <div class="phone"><img src="${s.src}" width="${g.landscape ? 960 : 540}" height="${g.landscape ? 540 : 960}" alt="${esc(s.alt)}"${i ? ' loading="lazy"' : ''}></div>
        <figcaption>${esc(s.caption)}</figcaption>
      </figure>`).join('\n')}
    </div>
    <div class="controls">
      <button class="arrow" id="prev" type="button" aria-label="Previous screenshot">&#8592;</button>
      <div class="dots" id="dots"></div>
      <button class="arrow" id="next" type="button" aria-label="Next screenshot">&#8594;</button>
    </div>
  </div>

  <div class="detail-head">
    <div>
      <h1>${esc(g.title)}</h1>
      <p class="tagline">${esc(g.tagline)}</p>
    </div>
    <div class="actions"><a class="btn btn-primary" href="${g.playUrl}">Play Now</a></div>
  </div>

  <dl class="facts">
${facts.map(([k, v, note]) => `    <div class="fact"><dt>${k}</dt><dd>${esc(v)}${note ? `<small>${esc(note)}</small>` : ''}</dd></div>`).join('\n')}
    <div class="fact" id="plays-fact" data-path="${g.playUrl}" hidden><dt>Plays</dt><dd id="plays-count"></dd></div>
  </dl>
</div>

<section aria-labelledby="about-title">
  <div class="wrap about">
    <div>
      <h2 id="about-title">About ${esc(g.title)}</h2>
${g.description.map(p => `      <p>${esc(p)}</p>`).join('\n')}
      <div class="play-bottom"><a class="btn btn-primary" href="${g.playUrl}">Play Now</a></div>
    </div>
    <div>
      <h3>Highlights</h3>
      <ul class="checks">
${g.features.map(f => `        <li>${esc(f)}</li>`).join('\n')}
      </ul>
    </div>
  </div>
</section>
${others.length ? `
<section aria-labelledby="more-title">
  <div class="wrap">
    <h2 id="more-title">More games</h2>
    <ul class="grid">
${others.map(card).join('\n')}
    </ul>
  </div>
</section>
` : ''}</main>

<script src="/js/carousel.js"></script>
<script src="/js/plays.js"></script>
` + foot(g.privacyUrl ? `      <a href="${g.privacyUrl}">${esc(g.title)} privacy policy</a>\n` : '');
  write(`game/${g.slug}/index.html`, page);
}

// ---------- sitemap ----------
const urls = ['/', ...games.map(g => `/game/${g.slug}/`), ...games.map(g => g.playUrl), ...tools.map(t => t.url)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${abs(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${abs('/sitemap.xml')}\n`);
console.log(`Built home + ${games.length} game page(s).`);
