# Bath Garden

Bath Garden is Art Bath's static personal homepage. This version reuses the historic Careful Life web art as the landing scene while keeping the older Careful Life name reserved for the original limited-scope piece.

## Development

- `npm install`
- `npm run dev`
- `npm run dev:local`

`npm run dev:local` runs the local dev server at `http://127.0.0.1:5173/`.

## Production Build

- `npm run build`
- `npm run preview`

Image assets are optimized automatically during `npm run build` via `vite-plugin-image-optimizer`.

## Hosting

Cloudflare Workers Static Assets serves `dist` at `https://bath.garden/` through the `bath-garden-landing` Worker. Cloudflare manages the `bath.garden/*` route and the permanent redirect from `www.bath.garden`.

Pushes to `main` build and deploy the site through GitHub Actions.

To deploy from a checkout with Wrangler authenticated, run:

```sh
npm run build
npx --yes wrangler@4.169.1 deploy
```
