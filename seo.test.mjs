import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const base = 'https://www.kestrel.run.place'
const read = (name) => readFileSync(join(root, name), 'utf8')

const walk = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = dir ? `${dir}/${entry.name}` : entry.name
    if (entry.isDirectory()) return rel === '.git' || rel === '.github' ? [] : walk(rel)
    return [rel]
  })

const htmlFiles = walk('').filter((file) => file.endsWith('.html')).sort()
const supportFiles = ['features.html', 'self-hosting.html', 'use-cases.html', 'faq.html', 'demo.html']
const blogFiles = htmlFiles.filter((file) => file.startsWith('blog/'))
const pageFiles = htmlFiles.filter((file) => file !== '404.html')
const pageUrl = (file) => (file === 'index.html' ? `${base}/` : `${base}/${file.replace(/\.html$/, '')}`)

const descriptionFor = (html) => html.match(/<meta\s+name="description"\s+content="([^"]+)"/)?.[1] ?? ''
const titleFor = (html) => html.match(/<title>([^<]+)<\/title>/)?.[1] ?? ''
const canonicalFor = (html) => html.match(/<link\s+rel="canonical"\s+href="([^"]+)"/)?.[1] ?? ''
const jsonLdFor = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .map((match) => JSON.parse(match[1]))
    .flatMap((entry) => entry['@graph'] || [entry])

test('sitemap lists every indexable page with canonical www URLs', () => {
  const sitemap = read('sitemap.xml')
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/)
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
  assert.equal(new Set(locs).size, locs.length, 'duplicate sitemap URLs')
  assert.ok(locs.length >= 36, `expected at least 36 URLs, got ${locs.length}`)
  const expected = pageFiles.map(pageUrl).sort()
  assert.deepEqual([...locs].sort(), expected)
  assert.match(sitemap, /<lastmod>2026-12-21<\/lastmod>/)
  assert.match(read('robots.txt'), /Sitemap: https:\/\/www\.kestrel\.run\.place\/sitemap\.xml/)
})

test('every page has complete, unique SEO metadata and shared assets', () => {
  const titles = new Map()
  const descriptions = new Map()
  for (const file of pageFiles) {
    const html = read(file)
    const canonical = pageUrl(file)
    const title = titleFor(html)
    const description = descriptionFor(html)
    assert.ok(title.length >= 25 && title.length <= 75, `${file}: title length ${title.length}`)
    assert.ok(description.length >= 100 && description.length <= 170, `${file}: description length ${description.length}`)
    assert.equal(canonicalFor(html), canonical, `${file}: canonical mismatch`)
    assert.match(
      html.replace(/\s+/g, ' '),
      /<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"/,
    )
    assert.match(html, new RegExp(`<meta property="og:url" content="${canonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`))
    assert.match(html, /<meta property="og:image" content="https:\/\/www\.kestrel\.run\.place\/og-image\.png"/)
    assert.match(html, /<meta name="theme-color" content="#07090c" \/>/)
    assert.match(html, /<meta name="color-scheme" content="dark" \/>/)
    assert.match(html, /<meta name="twitter:card" content="summary_large_image"/)
    assert.match(html, new RegExp(`<meta name="twitter:url" content="${canonical.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`))
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/kestrel\.svg"/)
    assert.match(html, /<link rel="icon" type="image\/x-icon" href="\/favicon\.ico"/)
    assert.match(html, /<link rel="apple-touch-icon" sizes="180x180" href="\/apple-touch-icon\.png"/)
    assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/)
    assert.match(html, /data-current-year/)
    assert.ok(jsonLdFor(html).length >= 2, `${file}: missing JSON-LD`)
    const organization = jsonLdFor(html).find((entry) => entry['@type'] === 'Organization')
    assert.ok(organization, `${file}: missing Organization JSON-LD`)
    assert.equal(organization.logo, `${base}/icon-512.png`, `${file}: Organization logo must use the raster icon`)
    assert.ok(!titles.has(title), `${file}: duplicate title with ${titles.get(title)}`)
    assert.ok(!descriptions.has(description), `${file}: duplicate description with ${descriptions.get(description)}`)
    titles.set(title, file)
    descriptions.set(description, file)
  }
})

test('supporting pages exist and are linked from landing footer', () => {
  const landing = read('index.html')
  for (const file of supportFiles) {
    assert.ok(existsSync(join(root, file)), `missing support page ${file}`)
    assert.match(landing, new RegExp(`href="/${file.replace(/\.html$/, '')}"`), `landing does not link to ${file}`)
  }
})

test('blog posts are hidden from landing/support navigation links but crawlable via sitemap', () => {
  assert.ok(blogFiles.length >= 30, `expected at least 30 blog posts, got ${blogFiles.length}`)
  for (const file of ['index.html', ...supportFiles]) {
    const html = read(file)
    assert.doesNotMatch(html, /<a\b[^>]*href="(?:\/|https:\/\/www\.kestrel\.run\.place\/)blog\//, `${file} must not link directly to blog posts`)
  }
  const blog = read(blogFiles[0])
  assert.match(blog, /<nav class="breadcrumb" aria-label="Breadcrumb">/)
})

test('blog posts link to valid related engineering notes', () => {
  for (const file of blogFiles) {
    const html = read(file)
    const sections = [...html.matchAll(/<section class="related-articles"[\s\S]*?<\/section>/g)]
    assert.equal(sections.length, 1, `${file}: expected one related-articles section`)
    const links = [...sections[0][0].matchAll(/href="\/blog\/([^"#?]+)"/g)].map((m) => m[1])
    assert.ok(links.length >= 2 && links.length <= 4, `${file}: expected 2-4 related links, got ${links.length}`)
    assert.equal(new Set(links).size, links.length, `${file}: duplicate related links`)
    const self = file.replace(/^blog\//, '').replace(/\.html$/, '')
    for (const slug of links) {
      assert.notEqual(slug, self, `${file}: links to itself`)
      assert.ok(existsSync(join(root, 'blog', `${slug}.html`)), `${file}: broken related link ${slug}`)
    }
  }
})

test('priority articles have in-depth content', () => {
  const priority = [
    'what-is-ai-penetration-testing-workbench',
    'fail-closed-scope-enforcement',
    'evidence-bound-security-findings',
    'self-hosted-ai-pentest-architecture',
    'sarif-2-1-export-guide',
    'audit-ready-penetration-test-reports',
    'local-llm-self-hosted-pentesting',
    'hash-chained-audit-trail-security-testing',
    'mcp-tool-federation-security-workbench',
    'prompt-injection-risks-security-agents',
    'pentest-workbench-vs-scanner-suite',
    'dns-pinning-security-tooling',
    'ssrf-cloud-metadata-protection-ai-agents',
    'writing-scope-yaml-security-tests',
    'human-in-the-loop-approvals-ai-security',
    'rbac-approval-workflows-security-workbench',
    'choosing-security-report-formats-markdown-sarif-stix-cef',
    'reproducible-security-reports-sha-256-evidence',
    'non-llm-verification-oracle-findings',
    'ci-cd-security-gating-github-actions',
  ]
  for (const slug of priority) {
    const html = read(`blog/${slug}.html`)
    const body = html.match(/<div class="doc-content">([\s\S]*?)<\/div>\s*<aside/)?.[1] ?? ''
    const words = body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().split(' ').length
    assert.ok(words >= 900, `${slug}: expected at least 900 body words, got ${words}`)
  }
})

test('blog posts carry BlogPosting structured data and substantial original content', () => {
  for (const file of blogFiles) {
    const html = read(file)
    const nodes = jsonLdFor(html)
    const article = nodes.find((node) => node['@type'] === 'BlogPosting')
    assert.ok(article, `${file}: missing BlogPosting JSON-LD`)
    assert.equal(article.url, pageUrl(file))
    assert.equal(article.mainEntityOfPage['@id'], pageUrl(file))
    assert.equal(article.datePublished, '2026-12-21')
    assert.equal(article.inLanguage, 'en')
    assert.ok(article.keywords.length > 10)
    assert.match(html, /<meta property="article:published_time" content="2026-12-21T00:00:00Z" \/>/)
    assert.match(html, /<meta property="article:modified_time" content="2026-12-21T00:00:00Z" \/>/)
    assert.match(html, /<meta property="article:section" content="Engineering notes" \/>/)
    assert.match(html, /<meta property="article:author" content="Kestrel Contributors" \/>/)
    const text = html
      .replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<style[\s\S]*?<\/style>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    assert.ok(text.split(' ').length >= 250, `${file}: content too thin`)
    assert.doesNotMatch(html, /\bTODO\b|\bFIXME\b|lorem ipsum/i)
  }
})

test('IndexNow key file is present and self-consistent', () => {
  const files = readdirSync(root).filter((name) => /^[a-f0-9]{32}\.txt$/.test(name))
  assert.equal(files.length, 1, 'expected exactly one IndexNow key file')
  const key = files[0].replace(/\.txt$/, '')
  assert.equal(read(files[0]).trim(), key)
})

test('custom 404 page is noindex and excluded from sitemap', () => {
  assert.ok(existsSync(join(root, '404.html')), 'missing custom 404 page')
  const html = read('404.html')
  assert.match(html, /<meta name="robots" content="noindex, follow" \/>/)
  assert.doesNotMatch(html, /<link rel="canonical"/)
  assert.doesNotMatch(html, /href="(?:\/|https:\/\/www\.kestrel\.run\.place\/)blog\//)
  assert.match(html, /data-current-year/)
  assert.doesNotMatch(read('sitemap.xml'), /404/)
})

test('machine-readable indexes exist and are served locally', () => {
  const llms = read('llms.txt')
  const full = read('llms-full.txt')
  assert.match(llms, /^# Kestrel/)
  assert.match(llms, /https:\/\/www\.kestrel\.run\.place\/sitemap\.xml/)
  assert.match(full, /^# Kestrel/)
  assert.ok(llms.length > 500 && full.length > 5000)
  for (const file of pageFiles) {
    const html = read(file)
    assert.match(html, /<link rel="alternate" type="text\/plain" title="Kestrel llms\.txt" href="\/llms\.txt" \/>/)
    assert.match(html, /<link rel="alternate" type="text\/plain" title="Kestrel llms-full\.txt" href="\/llms-full\.txt" \/>/)
    assert.match(html, /<a href="\/llms\.txt">llms\.txt<\/a>/)
    assert.match(html, /<a href="\/llms-full\.txt">llms-full\.txt<\/a>/)
  }
})

test('current-year placeholder is updated by app.js on every page', () => {
  const app = read('app.js')
  assert.match(app, /new Date\(\)\.getFullYear\(\)/)
  assert.match(app, /querySelectorAll\('\[data-current-year\]'\)/)
  assert.match(app, /scheduleYearRollover/)
  assert.match(app, /visibilitychange/)
  assert.match(app, /addEventListener\('focus', setCurrentYear\)/)
  for (const file of [...pageFiles, '404.html']) {
    assert.match(read(file), /© <span data-current-year>2026<\/span> Kestrel Contributors/, `${file}: missing dynamic year`)
  }
})

test('SEO pages keep the honest demo boundary and avoid hosted-demo leakage', () => {
  for (const file of pageFiles) {
    const html = read(file)
    assert.doesNotMatch(html, /KESTREL_DEMO_AI|sk-[a-zA-Z0-9]{8,}|demo[_-]?api[_-]?key/i, `${file}: possible secret leakage`)
    if (file.startsWith('blog/') || supportFiles.includes(file)) {
      assert.doesNotMatch(html, /<script[^>]+src="https?:/)
      assert.doesNotMatch(html, /<link[^>]+href="https?:\/\/[^"]+"[^>]+rel="stylesheet"/)
    }
  }
  const demo = read('demo.html')
  assert.match(demo, /bounded showcase/i)
  assert.match(demo, /never named/i)
  assert.match(demo, /Authorized (?:security )?testing only/i)
})
