const fs=require("fs"),vm=require("vm");
const ctx={console,window:{},document:{},localStorage:{getItem(){return null},setItem(){}},navigator:{}};vm.createContext(ctx);
const dir="."; const data=process.argv[2];
for(const f of ["zutaten.js","allergens.js","vegetarisch.js"]){ try{vm.runInContext(fs.readFileSync(dir+"/"+f,"utf8").replace(/^"use strict";/m,""),ctx,{filename:f});}catch(e){console.log("load",f,e.message)} }
const d=JSON.parse(fs.readFileSync(data));
ctx.R=d.recipes;
const out=vm.runInContext(`(function(){const COLD=/\\b(salat|salad|sandwich|bagel|carpaccio|tatar|tartare|sushi|ceviche|no[ -]cook|overnight|wrap mit rohkost)\\b/i;
let v=0,vs=0,bySrc={};for(const r of R){const ok=vegOf(r).ok;if(!ok)continue;v++;bySrc[r.src]=(bySrc[r.src]||0)+1;
const myP=r.p*1.5; if(myP>=50&&!COLD.test(r.title))vs++;}
return {total:R.length,veg:v,vegStd:vs,bySrc};})()`,ctx);
console.log(JSON.stringify(out));
