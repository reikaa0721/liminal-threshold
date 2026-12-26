import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'tests', timeout:60000, workers:1, reporter:'list',
  expect:{timeout:10000},
  use:{baseURL:'http://127.0.0.1:5173', browserName:process.env.WEBKIT?'webkit':'chromium',
    launchOptions:{ executablePath:process.env.CHROMIUM_PATH },
    viewport:{width:1440,height:900}, locale:'zh-CN'},
  webServer:{command:'python3 -m http.server 5173 --bind 127.0.0.1 --directory dist',port:5173,reuseExistingServer:true,stderr:'ignore'}
})
