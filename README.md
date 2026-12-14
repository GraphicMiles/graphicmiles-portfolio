# Raji Farouq Adewunmi, portfolio

Personal portfolio site. Plain HTML, CSS and a little JavaScript, no framework.

Live: [designedbymiles.vercel.app](https://designedbymiles.vercel.app)

## Projects

Each project is a self-contained folder under `works/` and is served at `/<folder>/`.

| Folder | Project | What it does |
| --- | --- | --- |
| `atelier-drop` | Atelier Drop | Static clone of a Shopify streetwear store: home, collection, product pages, cart, search and four concept templates. Bag runs on `localStorage`, no checkout. |
| `bragsheet` | Bragsheet | Landing site for a private work log that keeps receipts of what you did, for reviews, interviews and raises. |
| `breakdown` | Breakdown | Entertainment news front end covering Prime, Hollywood, Marvel and AI, with an Ask Qi assistant panel. |
| `cala` | Cala | Hotel site for a six-room house on a caldera above the Aegean. |
| `cirrus` | Cirrus | SaaS landing page for a receivables tool: invoice tracking, customer nudges and cash forecasting. |
| `demos` | Concept Gallery | Hub of interactive brand and interface studies, including corporate, ecommerce, SaaS (Metrix), media (The Touchline) and marketplace pages. |
| `drop` | Drop | Single-file landing page for a send-anything-to-a-handle inbox app. Interface only. |
| `ilee` | Ilée | Lagos rentals platform: verified listings, landlord onboarding, renter guides and a staff ops desk. |
| `middleground` | Middleground | Walkable 3D Okavango wetland in the browser with a day-to-night sky (Three.js). |
| `quarry` | Quarry | Website for a design studio offering brand, product and web for startups. |
| `rewind` | Rewind | Streaming concept for rediscovering classic cartoons, anime and superhero shows. |
| `roadlydemo` | Roadly | Landing and sign-in pages for hiring professional drivers for your own car in Abuja and Lagos. |
| `sixhours` | Sixhours | Gadget-store demo: 20 products, search, filters, bag, delivery-area checks and demo checkout. No real orders. |
| `sportybet-demo` | SportyBet UI study | Interactive betting interface study with simulated events, wallet and games. Not affiliated with SportyBet. |
| `tessera` | Tessera | Single-file product page for an agent-workflow service: canvas hero, physics word pile, scroll timeline and access brief form. |
| `trace` | Trace (Bokêh) | Social wardrobe app: collect pieces, build outfits and discover looks. |

Project-specific notes live in `works/atelier-drop/README.md`, `works/drop/README.md` and `works/sixhours/README.md`.

## Structure

```
index.html                    home page
projects/index.html           project archive
atelier-drop-case-study.html  Atelier Drop case study
tessera-product-page.html     Tessera build notes
404.html                      not-found page
css/ js/ fonts/ images/       root site assets
works/<folder>/               the projects above
static-build.js               build script
scripts/serve-dist.js         local preview server
tests/                        build output tests
```

## Build

```sh
npm run build   # writes dist/
npm test
npm run serve   # http://127.0.0.1:4173
```

Deployed on Vercel from `main` (`vercel.json`). CI runs the build and tests on every push.
