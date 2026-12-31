// Server-only. Invoke after enrollment authorization and throttling. No route installed.
import {walletView} from './native-pass-model.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
export async function deliverWalletCard({db,provider,webToken,enabled=false,issue}){
 if(enabled!==true||!['apple','google'].includes(provider)||typeof issue!=='function'||
    typeof webToken!=='string'||!/^[a-f0-9]{32}$/.test(webToken))throw Error('Wallet unavailable');
 try{
  const rpc=async(name,args)=>{
   const {data,error}=await db.rpc(name,args);
   if(error||!data)throw Error();
   return data;
  };
  const initial=await rpc('prepare_native_wallet_card',{p_public_token:webToken});
  const {card_id,issuance_id,scan_token}=initial;
  if(!uuid.test(card_id)||!uuid.test(issuance_id)||scan_token===webToken)throw Error();
  const ids={p_card_id:card_id,p_issuance_id:issuance_id};
  const current=async()=>{
   const s=await rpc('get_wallet_sync_snapshot',ids);
   if(s.active!==true||s.card_id!==card_id||s.issuance_id!==issuance_id||s.scan_token!==scan_token)throw Error();
   walletView(s);
   return s;
  };
  const snapshot=await current();
  // Track the generation before any provider write so interrupted delivery can be reconciled.
  if(await rpc('register_wallet_sync',{...ids,p_provider:provider})!==true)throw Error();
  const output=await issue(snapshot);
  if(provider==='google'){
   if(typeof output!=='string'||!/^https:\/\/pay\.google\.com\/gp\/v\/save\/[\w-]+\.[\w-]+\.[\w-]+$/.test(output))throw Error();
  }else if(!Buffer.isBuffer(output)||output.readUInt32LE(0)!==0x04034b50)throw Error();
  await current();
  return output;
 }catch{throw Error('Wallet unavailable');}
}
