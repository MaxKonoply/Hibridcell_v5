import {chromium} from 'file:///C:/Users/MarkS/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs';
import {mkdir} from 'node:fs/promises';
const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--disable-extensions','--no-first-run']});
const page=await browser.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await mkdir('preview/glass',{recursive:true});
try{
 await page.goto('http://127.0.0.1:5173/',{waitUntil:'networkidle'});
 await page.waitForSelector('canvas');await page.waitForTimeout(2500);
 await page.screenshot({path:'preview/glass/system.png'});
 const rail=page.getByRole('toolbar',{name:'Инструменты'});
 for(const label of ['Условия','Секции','Графики','Ракурс','Ещё']){
  await rail.getByRole('button',{name:label,exact:true}).click();
  await page.waitForTimeout(450);
  if(await page.locator('.floating-panel.is-open').count()!==1)throw Error('Panel count: '+label);
  if(label==='Условия'){await page.getByRole('slider',{name:'Скорость',exact:true}).fill('55');await page.screenshot({path:'preview/glass/speed.png'});}
  await page.keyboard.press('Escape');
 }
 await page.getByRole('navigation').getByRole('button',{name:'Модуль',exact:true}).click();
 await rail.getByRole('button',{name:'Сборка',exact:true}).click();
 await page.locator('#tool-assembly').getByRole('button',{name:'Слои',exact:true}).click();
 await page.waitForTimeout(900);await page.screenshot({path:'preview/glass/module.png'});
 await rail.getByRole('button',{name:'Диагностика',exact:true}).click();
 await page.getByRole('button',{name:'Начать опыт',exact:true}).click();await page.waitForTimeout(600);
 await page.screenshot({path:'preview/glass/diagnostics.png'});
 await page.getByRole('navigation').getByRole('button',{name:'Результаты'}).click();
 for(const label of ['Обзор','Графики','Сценарии','Цепь'])await page.getByRole('group',{name:'Представление результатов'}).getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('button',{name:'Экономика диагностики',exact:true}).click();await page.waitForTimeout(400);await page.screenshot({path:'preview/glass/economics.png'});
 for(const label of ['Графики','Допущения','Затраты','Обзор'])await page.getByRole('group',{name:'Представление результатов'}).getByRole('button',{name:label,exact:true}).click();
 await page.getByRole('navigation').getByRole('button',{name:'Система',exact:true}).click();
 await page.setViewportSize({width:390,height:844});await rail.getByRole('button',{name:'Условия',exact:true}).click();await page.waitForTimeout(500);await page.screenshot({path:'preview/glass/mobile.png'});
 console.log(JSON.stringify({errors,viewport:await page.locator('.viewport').boundingBox(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)}));
 if(errors.length)process.exitCode=1;
}finally{await browser.close();}
