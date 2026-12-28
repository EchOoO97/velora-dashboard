import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
const profile={store_name:"QA Coffee",logo_url:"",branding:{program_title:"Coffee Club",background_color:"#18382F",text_color:"#FFFFFF",accent_color:"#E8BD71",reward_text:"QA welcome"},mode:"hybrid",points_rate:2,currency:"EGP",stamps_required:10,stamp_reward:"Coffee"};
const inject='<script>window.fetch=async()=>({ok:true,status:200,json:async()=>({success:true,profile:'+JSON.stringify(profile)+'})});</script>';
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path==="/register.html"){
  const html=readFileSync(new URL("../register.html",import.meta.url),"utf8").replace("<head>","<head>"+inject).replace(/<link[^>]+(?:fonts\.googleapis|fonts\.gstatic)[^>]*>/g,"");
  res.setHeader("Content-Type","text/html; charset=utf-8");res.end(html);
 }else if(path==="/velora-ui.css"){
  res.setHeader("Content-Type","text/css");res.end(readFileSync(new URL("../velora-ui.css",import.meta.url)));
 }else if(path==="/assets/enrollment.js"){
  res.setHeader("Content-Type","text/javascript");res.end(readFileSync(new URL("../assets/enrollment.js",import.meta.url)));
 }else{res.statusCode=404;res.end()}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const base="http://127.0.0.1:"+server.address().port;
try{
 const chrome=process.env.CHROME_BIN||"google-chrome";
 const args=["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--disable-gpu","--virtual-time-budget=3000","--dump-dom",base+"/register.html?store=qa-coffee"];
 const output=await new Promise((resolve,reject)=>{
  const child=spawn(chrome,args,{stdio:["ignore","pipe","pipe"]});let stdout="",stderr="";
  const timer=setTimeout(()=>{child.kill();reject(Error("Browser timeout"))},30000);
  child.stdout.on("data",b=>stdout+=b);child.stderr.on("data",b=>stderr+=b);
  child.on("error",e=>{clearTimeout(timer);reject(e)});
  child.on("close",code=>{clearTimeout(timer);code===0?resolve(stdout):reject(Error("Chrome failed: "+stderr.slice(-500)))});
 });
 assert.match(output,/<div id="storeName"[^>]*>QA Coffee<\/div>/);
 assert.match(output,/<div id="programName"[^>]*>Coffee Club<\/div>/);
 assert.match(output,/<div id="modeSummary"[^>]*>[^<]*10[^<]*Coffee<\/div>/);
 assert.match(output,/<form id="form"[^>]*aria-busy="false"/);
 assert.doesNotMatch(output,/<form id="form"[^>]*hidden/);
 assert.match(output,/data-enrollment-state="ready"/);
 assert.doesNotMatch(output,/<button id="submit"[^>]*disabled/);
 console.log("PASS: actual headless Chrome renders branded enrollment and unlocks form after mock profile");
}finally{await new Promise(resolve=>server.close(resolve))}
