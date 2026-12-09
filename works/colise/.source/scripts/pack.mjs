import { build, transform } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFile(resolve(root, path), 'utf8');
const [bundle, styles, shell, license] = await Promise.all([
  build({
    absWorkingDir: root,
    entryPoints: ['src/game.mjs'],
    bundle: true,
    write: false,
    plugins: [
      {
        name: 'three-parts',
        setup(b) {
          b.onResolve({ filter: /vendor\/three\.module\.js$/ }, () => ({
            path: resolve(root, 'scripts/three-parts.mjs'),
          }));
        },
      },
    ],
    format: 'iife',
    minify: true,
    legalComments: 'none',
    target: ['es2018'],
    charset: 'utf8',
  }),
  read('src/game.css').then((css) => transform(css, { loader: 'css', minify: true })),
  read('src/shell.html'),
  read('vendor/THREE-LICENSE.txt'),
]);
const fonts = await Promise.all(
  [
    ['Regular', 400],
    ['Bold', 700],
  ].map(async ([file, weight]) => {
    const data = await readFile(resolve(root, `vendor/pen/${file}.woff`));
    return `@font-face{font-family:'Colise Pen';font-weight:${weight};font-display:swap;src:url(data:font/woff;base64,${data.toString('base64')}) format('woff')}`;
  }),
);
const ofl = await read('vendor/pen/OFL.txt');
const html = shell
  .replace(
    '/* INLINE_STYLE */',
    () =>
      `/*! Embedded Comic Neue subsets. ${ofl.replace(/\*\//g, '* /')}*/\n${fonts.join('')}${styles.code}`,
  )
  .replace(
    '/* INLINE_GAME */',
    () =>
      `/*! Three.js r170; bundled portions under MIT.\n${license.replace(/\*\//g, '* /')}*/\n${bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}`,
  );
if (Buffer.byteLength(html) > 1600000) throw new Error('Single-document startup exceeds budget');
await writeFile(resolve(root, 'index.html'), html);
console.log(
  `Wrote self-contained index.html (${Buffer.byteLength(html).toLocaleString('en-US')} bytes).`,
);
