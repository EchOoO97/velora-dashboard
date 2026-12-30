import {deploymentHeaders,resolveDeployment} from '../scripts/deployment-config.mjs';

// Synthetic configuration for isolated fixtures. No service exists or is contacted.
export const STAGING_ENV=Object.freeze({
 VERCEL_ENV:'preview',
 VELORA_STAGING_SUPABASE_URL:'https://abcdefghijklmnopqrst.supabase.co',
 VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_qa_staging_build',
 VELORA_STAGING_APP_ORIGIN:'https://velora-staging.example.invalid'
});
export const STAGING_CONFIG=resolveDeployment(STAGING_ENV);
export const SOURCE_CONFIG=resolveDeployment({VERCEL_ENV:'production'});
export const sourceHeaderRules=()=>deploymentHeaders(SOURCE_CONFIG);
export function headersFor(pathname,config=SOURCE_CONFIG){
 const headers={};
 for(const rule of deploymentHeaders(config))if(new RegExp('^'+rule.source+'$').test(pathname))for(const header of rule.headers)headers[header.key.toLowerCase()]=header.value;
 return headers;
}
