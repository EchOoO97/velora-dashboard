// Release candidate gate for a Git-tracked, NO-DATA Velora source snapshot.
// Run only on a disposable copy of the repository, not against production.
import assert from 'node:assert/strict';
import {readdir,readFile,lstat,access} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(process.argv[2]||fileURLToPath(new URL('..',import.meta.url)));
const required=[
 'FULL-SOURCE-README-AR.md','README-LOCAL-AR.md','README.md',
 'velora-home.html','assets/velora-home.css','assets/velora-home.js',
 'index.html','store-dashboard.html','velora-cashier-pos.html',
 'register.html','card.html','owner-activate.html','velora-ui.css',
 'scripts/build-static.mjs','scripts/deployment-config.mjs',
 'scripts/marketing-contact.mjs','backend/scripts/install-local-sql.sh',
 'backend/supabase/deployed-function-manifest.json',
 'backend/sql/01_tables.sql','backend/sql/02_functions_01.sql',
 'backend/sql/02_functions_02.sql','backend/sql/02_functions_03.sql',
 'backend/sql/03_constraints.sql','backend/sql/04_indexes.sql',
 'backend/sql/05_triggers.sql','backend/sql/06_rls.sql',
 'backend/sql/07_rls_policies.sql','backend/sql/08_grants.sql',
 'backend/sql/09_storage.sql','backend/tests/edge_authenticated_flow.mjs',
 'backend/tests/advanced_merchant_ledger.mjs',
 'docs/WEB-MVP-PILOT-READY-AR.md','docs/SALES-CONTACT-SETUP-AR.md',
 'backend/SECURITY-REVIEW-AR.md','wallet/native-pass-model.mjs'
];
const forbiddenDirNames=new Set(['.git','node_modules','.next','.vercel','.supabase','dist','coverage']);
const secretFiles=/(?:^|\/)(?:\.env(?:\.[^/]*)?|id_rsa|id_ed25519|service-account[^/]*\.json|[^/]+\.(?:pem|p12|pfx|key)|credentials\.json)$/i;
const allowedEnvExamples=new Set(['backend/.env.example','.env.example']);
const files=[];
async function visit(dir){
 for(const entry of await readdir(path.join(root,dir),{withFileTypes:true})){
  const name=entry.name;
  const relative=path.posix.join(dir,name);
  const stat=await lstat(path.join(root,relative));
  assert.ok(!stat.isSymbolicLink(),'Symlink forbidden in release archive: '+relative);
  if(entry.isDirectory()){
   assert.ok(!forbiddenDirNames.has(name),'Generated/internal directory forbidden: '+relative);
   await visit(relative);
  }else{
   assert.ok(entry.isFile(),'Non-regular release file: '+relative);
   if(secretFiles.test(relative)&&!allowedEnvExamples.has(relative))throw Error('Secret/credential filename forbidden: '+relative);
   if(relative.startsWith('.github/')&&/\.env\b|private.?key/i.test(relative))throw Error('Unexpected CI credential file');
   files.push(relative);
  }
 }
}
await visit('');
for(const p of required)await access(path.join(root,p));
const manifest=JSON.parse(await readFile(path.join(root,'backend/supabase/deployed-function-manifest.json'),'utf8'));
assert.equal(manifest.functions.length,52,'Expected existing 52 exported Edge functions');
for(const fn of manifest.functions){
 assert.match(fn.name,/^[a-z0-9][a-z0-9-]*$/,'Invalid Edge slug');
 const p='backend/supabase/functions/'+fn.name+'/index.ts';
 await access(path.join(root,p));
}
const source=await readFile(path.join(root,'scripts/build-static.mjs'),'utf8');
assert.ok(source.includes("BLOCKED_PUBLIC_FILES")&&source.includes('validatePublicText'),'Browser build needs a public-asset allowlist and leak gate');
const marketing=await readFile(path.join(root,'velora-home.html'),'utf8');
assert.ok(marketing.includes('QR تجريبي غير قابل للمسح'),'Marketing card must state that QR is only a demo');
// Inspect actual source contents as well as filenames. Test fixtures may mention a
// secret *format*; only a credential-shaped value should fail this gate.
const sensitivePatterns=[
 {label:'Supabase service secret',regex:/sb_secret_[A-Za-z0-9_-]{25,}/},
 {label:'GitHub classic token',regex:/ghp_[A-Za-z0-9]{36,}/},
 {label:'GitHub fine-grained token',regex:/github_pat_[A-Za-z0-9_]{40,}/},
 {label:'AWS access key',regex:/AKIA[0-9A-Z]{16}/},
 {label:'Private key block',regex:/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----[\\s\\S]{80,}?-----END (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/}
];
const textExtensions=/\\.(?:html|css|js|mjs|ts|sql|toml|json|yml|yaml|md|txt|sh|example)$/i;
let scanned=0;
for(const relative of files){
 if(!textExtensions.test(relative)&&!['.gitignore'].includes(relative))continue;
 const full=path.join(root,relative);
 const stat=await lstat(full);
 assert.ok(stat.size<=5*1024*1024,'Oversized source file requires review: '+relative);
 const content=await readFile(full,'utf8');scanned++;
 for(const item of sensitivePatterns){
  assert.ok(!item.regex.test(content),'Potential '+item.label+' present in '+relative+'; archive stopped');
 }
}
const total=files.length;
assert.ok(total>=200&&total<=1000,'Unexpected release file count: '+total);
console.log('PASS VELORA PORTABLE SOURCE: '+total+' regular tracked files; '+required.length+' required paths; 52 Edge Functions; 11 SQL snapshots; ${scanned} text files scanned for credential patterns; no private-key filenames, generated outputs or symlinks.');
