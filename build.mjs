import {build} from 'esbuild';
import {mkdir,copyFile} from 'node:fs/promises';

await mkdir('dist',{recursive:true});
await build({
  entryPoints:['installer/cli.mjs'],bundle:true,format:'esm',platform:'node',
  mainFields:['module','main'],target:'node22',outfile:'dist/pageferry.mjs',
  banner:{js:"#!/usr/bin/env node\nimport {createRequire} from 'node:module'; const require=createRequire(import.meta.url);"}
});
await build({entryPoints:['src/studio.ts'],bundle:true,format:'esm',target:'es2022',outfile:'dist/studio.js'});
await build({stdin:{contents:'@import "./src/styles/base.css"; @import "./src/styles/editor.css"; @import "./src/styles/studio.css";',loader:'css',resolveDir:process.cwd()},bundle:true,outfile:'dist/studio.css'});
await copyFile('public/pageferry-preview.js','dist/pageferry-preview.js');
