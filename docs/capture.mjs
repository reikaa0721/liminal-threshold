import {chromium} from '@playwright/test'
import {writeFile} from 'node:fs/promises'

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
try{
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  await page.goto('http://127.0.0.1:5173')
  await page.evaluate(()=>document.fonts.ready)
  await page.waitForTimeout(850)
  await page.screenshot({path:'docs/desktop.jpg',quality:93})
  await page.click('#play')
  await page.waitForFunction(()=>document.querySelector('#elapsed').textContent!=='0:00')
  const sample=await page.evaluate(async()=>{
    let last=performance.now(),start=last
    const frames=[]
    await new Promise(done=>{
      function read(t){
        if(t>last)frames.push(t-last)
        last=t
        if(t-start>=5000)done()
        else requestAnimationFrame(read)
      }
      requestAnimationFrame(read)
    })
    frames.sort((a,b)=>a-b)
    const nav=performance.getEntriesByType('navigation')[0]
    return {agent:navigator.userAgent, width:innerWidth,height:innerHeight,devicePixelRatio,
      firstPaint:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      load:nav.loadEventEnd,frames:frames.length,seconds:(last-start)/1000,avgFps:frames.length*1000/(last-start),
      medianMs:frames[Math.floor(.5*frames.length)],p95Ms:frames[Math.floor(.95*frames.length)]}
  })
  console.log(sample)
  await writeFile('docs/performance.json',JSON.stringify(sample,null,2)+'\n')
  await page.setViewportSize({width:390,height:844})
  await page.waitForTimeout(600)
  await page.screenshot({path:'docs/phone.jpg',quality:94})
  await page.setViewportSize({width:1280,height:800})
  for(const name of ['sunset','rain','stars']){
    await page.click('#next')
    await page.waitForTimeout(1600)
    await page.screenshot({path:'docs/'+name+'.jpg',quality:90})
  }
}finally{await browser.close()}
