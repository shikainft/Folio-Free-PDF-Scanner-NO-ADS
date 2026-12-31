import {build} from 'esbuild'
import {cp, readFile, rename, rm, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
await rm('www', {recursive:true,force:true})
await cp('dist','www',{recursive:true})
await build({entryPoints:['native/device.mjs'],bundle:true,format:'iife',target:['safari17','chrome110'],outfile:'www/device.js'})
const html=await readFile('www/index.html','utf8')
await writeFile('www/index.html',html.replace('<script defer src="app.js">','<script defer src="device.js"></script>\n<script defer src="app.js">'))
// Some local WebView servers serve .mjs as an octet stream, breaking module imports.
for(const name of ['pdf.min','pdf.worker.min'])await rename('www/lib/'+name+'.mjs','www/lib/'+name+'.js')
const imaging=await readFile('www/imaging.js','utf8')
await writeFile('www/imaging.js',imaging.replaceAll('.mjs','.js'))
