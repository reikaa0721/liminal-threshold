// Verify the actual Web directory in an IPA in desktop WebKit.
// This does not exercise UIKit, code signing or application launch.
import {webkit,devices} from '@playwright/test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const path=mkdtempSync(resolve('build/unpack-'))
const browser=await webkit.launch({executablePath:process.env.WEBKIT_PATH})
try{
  execFileSync('unzip',['-q',process.argv[2]||'build/Nami-FM.ipa','Payload/NamiFM.app/Web/*','-d',path])
  const page=await browser.newPage({...devices['iPhone 13'],deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',error=>errors.push(String(error)))
  page.on('request',request=>{if(!request.url().startsWith('file:'))errors.push(request.url())})
  await page.goto(pathToFileURL(resolve(path,'Payload/NamiFM.app/Web/index.html')).href)
  await page.evaluate(()=>document.fonts.ready)
  await page.tap('#play')
  for(const station of ['晴海列车','风之丘','雨夜喫茶','银河营地']){
    assert.equal(await page.textContent('#title'),station)
    await page.waitForFunction(()=>document.querySelector('#elapsed').textContent!=='0:00')
    console.log(station,await page.textContent('#elapsed'))
    await page.tap('#next')
  }
  await page.tap('#play')
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  rmSync(path,{force:true,recursive:true})
}
