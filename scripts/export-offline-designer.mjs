// Run with node scripts/export-offline-designer.mjs > Velora-Demo.html
// Standalone sales demo. No deployment configuration, merchant access or remote assets.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/\r\n?/g,'\n');
const css=read('assets/velora-home.css'),js=read('assets/velora-home.js');
assert.doesNotMatch(css,/<\/style|@import|url\s*\(/i);
assert.doesNotMatch(js,/<\/script/i);
const hash=text=>"'sha256-"+createHash('sha256').update(text).digest('base64')+"'";
const policy="default-src 'none'; base-uri 'none'; form-action 'none'; connect-src 'none'; style-src "+hash(css)+"; script-src "+hash(js);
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
