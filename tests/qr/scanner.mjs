import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
// Synthetic camera input, actual scanner and QR libraries. No device access.
export function localScanner(html,files){
 const cdn='https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js';
 assert.equal(html.split(cdn).length,2);
 for(const [name,path] of [['scanner','node_modules/html5-qrcode/html5-qrcode.min.js'],
   ['generator','node_modules/qrcodejs/qrcode.min.js'],['stream','stream.js']]){
  files.set('/__qr/'+name+'.js',['application/javascript',readFileSync(new URL(path,import.meta.url))]);
 }
 return html.replace(cdn,'/__qr/scanner.js')
  .replace('<head>','<head><script src="/__qr/generator.js"></script><script src="/__qr/stream.js"></script>');
}
