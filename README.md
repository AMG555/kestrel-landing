# Kestrel landing page

Static, dependency-free landing page for <https://www.kestrel.run.place>. This is
the standalone site repository for the Kestrel product site; the workbench
source lives at <https://github.com/AMG555/Kestrel>. No build step: the files
at the repository root are the deployed site.

## Preview locally

```bash
python3 -m http.server 4173
# open http://127.0.0.1:4173/
```

## Checks

```bash
node --test landing.test.mjs seo.test.mjs
```

The checks cover canonical metadata, structured data matching the visible FAQ,
CTA targets, local asset references, safe external links, headers, honest-demo
wording, sitemap coverage, supporting pages and the hidden blog article set.
Keep the hosted demo at <https://demo.kestrel.run.place> as a bounded showcase:
it is not the full tool.

## Deploy

Upload the repository root as a static site. `robots.txt`, `sitemap.xml` and
`_headers` are included. Keep deployment credentials and any hosted-demo
model names, vendor keys or hosting details out of this repository.

## License

AGPL-3.0. See [LICENSE](LICENSE).
