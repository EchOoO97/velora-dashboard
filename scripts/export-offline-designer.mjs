// Run with node scripts/export-offline-designer.mjs > Velora-Demo.html
// Standalone sales demo. No deployment configuration, merchant access or remote assets.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const sourceCss=read('assets/velora-home.css'),js=read('assets/velora-home.js');
const fontUrl='url("/assets/fonts/Alexandria-Variable.ttf")';
assert.equal(sourceCss.split(fontUrl).length,2,'one approved font URL');
assert.doesNotMatch(sourceCss.replace(fontUrl,''),/<\/style|@import|url\s*\(/i);
const font=readFileSync(new URL('../assets/fonts/Alexandria-Variable.ttf',import.meta.url));
assert.equal(font.length,332488);
assert.equal(createHash('sha1').update('blob '+font.length+'\0').update(font).digest('hex'),'2c6c226dc74899321d4939f32d55f6acb97a59b2');
const license=read('assets/fonts/OFL-Alexandria.txt');
assert.doesNotMatch(license,/\*\/|<\/style/i);
const css='/*\n'+license+'\n*/\n'+sourceCss.replace(fontUrl,'url("data:font/ttf;base64,'+font.toString('base64')+'")');
assert.doesNotMatch(js,/<\/script/i);
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
const policy="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; font-src data:; style-src "+hash(css)+"; script-src "+hash(js);
const html=read('velora-home.html')
 .replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+policy+'">')
 .replace('<link rel="stylesheet" href="/assets/velora-home.css">',()=>'<style>'+css+'</style>')
 .replace('<script defer src="/assets/velora-home.js"></script>','')
 .replace(/<a href="\/(?:store-dashboard|velora-cashier-pos)\.html">[^<]*<\/a>/g,'')
 .replace('href="/velora-home.html"','href="#main"')
 .replace(/<a class="button login" href="\/store-dashboard\.html">.*?<\/a>/,'<a class="button login" href="#designer">جرّب التصميم</a>')
 .replace('واجهة تعريفية وتجربة تصميم بدون تسجيل أو دفع.', 'نسخة عرض بدون إنترنت. للتجربة فقط.')
 .replace('</body>',()=>'<script>'+js+'</script></body>');
assert.ok(html.includes(policy)&&html.includes('<style>'+css+'</style>')&&html.includes('<script>'+js+'</script>'));
assert.match(html,/data-whatsapp="" data-email=""/);
assert.doesNotMatch(html,/<[^>]+\s(?:src|href|action)="(?!#)|supabase\.co|sb_publishable_/i);
process.stdout.write(html);
