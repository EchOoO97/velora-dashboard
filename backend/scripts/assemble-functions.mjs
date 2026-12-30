// Assemble PostgreSQL function definitions into fresh-install dependency order.
// Source includes local changes to the exported snapshot; no data or network access required.
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../sql/',import.meta.url));
const files=['02_functions_01.sql','02_functions_02.sql','02_functions_03.sql'];
const parts=[];
for(const file of files){
 const text=readFileSync(path.join(root,file),'utf8');
 const chunks=text.split(/(?=^-- (?:public|velora_private)\.[a-z_][a-z0-9_]*\([^\n]*\)\nCREATE OR REPLACE FUNCTION )/gm);
 for(const chunk of chunks){
  const matched=chunk.match(/^-- (public|velora_private)\.([a-z_][a-z0-9_]*)\(([^\n]*)\)\n(CREATE OR REPLACE FUNCTION[\s\S]*)$/);
  if(!matched){
   if(chunk.replace(/^--[^\n]*(?:\n|$)/gm,'').trim())throw Error('Unexpected function SQL segment in '+file);
   continue;
  }
  const [,schema,name,args,definition]=matched;
  if(!definition.trimEnd().endsWith(';'))throw Error('Missing SQL terminator in '+schema+'.'+name);
  const lang=definition.match(/\bLANGUAGE\s+(plpgsql|sql)\b/i)?.[1]?.toLowerCase();
  if(!lang)throw Error('Unrecognized function language: '+schema+'.'+name);
  parts.push({id:schema+'.'+name+'('+args+')',name:schema+'.'+name,lang,source:chunk});
 }
}
if(parts.length!==74)throw Error('Function snapshot changed: expected 74 definitions, got '+parts.length);
if(new Set(parts.map(p=>p.id)).size!==parts.length)throw Error('Duplicate function signature');
const procedural=parts.filter(p=>p.lang==='plpgsql');
const pending=parts.filter(p=>p.lang==='sql');
const emitted=new Set(procedural.map(p=>p.name));
const ordered=[...procedural];
while(pending.length){
 let changed=false;
 for(let i=0;i<pending.length;){
  const fn=pending[i];
  const body=fn.source.slice(fn.source.search(/\bAS\s+\$[A-Za-z0-9_]*\$/i));
  const deps=pending.filter(other=>other!==fn && new RegExp('\\b'+other.name.replace('.','\\.')+'\\s*\\(','i').test(body));
  if(deps.length){i++;continue}
  emitted.add(fn.name);ordered.push(fn);pending.splice(i,1);changed=true;
 }
 if(!changed)throw Error('Cyclic or unresolvable SQL-language function dependencies: '+pending.map(p=>p.id).join(','));
}
process.stdout.write('-- Ordered, generated from 74 exported function definitions; no modifications to function bodies.\n\n');
for(const p of ordered)process.stdout.write(p.source.trimEnd()+'\n\n');
