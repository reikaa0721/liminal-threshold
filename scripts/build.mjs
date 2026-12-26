import {build} from 'esbuild'
import {readFile,writeFile,cp,rm} from 'node:fs/promises'
await rm('dist',{recursive:true,force:true})
await cp('public','dist',{recursive:true})
await cp('index.html','dist/index.html')
await cp('src/style.css','dist/style.css')
await build({bundle:true,entryPoints:['src/main.ts'],outfile:'dist/app.js',format:'iife',target:'safari16',minify:true})
// WebKit restricts fetch(file:). Load only the selected score via a local
// classic script on file URLs. HTTP clients stream bytes directly via fetch.
for(let i=1;i<=4;i++){
  const path='dist/music/'+i+'.mp3'
  const data=await readFile(path)
  await writeFile(path+'.js','window.songData('+i+',"'+data.toString('base64')+'")')
}
