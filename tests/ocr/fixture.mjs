// Only QA loads the engine and both language packs from localhost.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
export function localOcr(html,files){
 const add=(name,file,type='application/javascript')=>files.set('/__ocr/'+name,
  [type,readFileSync(new URL('./node_modules/'+file,import.meta.url))]);
 for(const file of ['worker.min.js','tesseract.min.js']){
  const cdn='https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/'+file;
  assert.equal(html.split(cdn).length,2);
  html=html.replace(cdn,'/__ocr/'+file);
  add(file,'tesseract.js/dist/'+file);
 }
 const core='corePath:"https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1"';
 assert.equal(html.split(core).length,2);
 html=html.replace(core,'corePath:location.origin+"/__ocr",langPath:location.origin+"/__ocr"');
 for(const kind of ['lstm','simd-lstm']){
  const file='tesseract-core-'+kind+'.wasm.js';
  add(file,'tesseract.js-core/'+file);
 }
 for(const lang of ['ara','eng']){
  const file=lang+'.traineddata.gz';
  add(file,'@tesseract.js-data/'+lang+'/4.0.0_best_int/'+file,'application/octet-stream');
 }
 files.set('/__ocr/receipt.js',['application/javascript',readFileSync(new URL('./receipt.js',import.meta.url))]);
 return html.replace('</head>','<script src="/__ocr/receipt.js"></script></head>');
}
