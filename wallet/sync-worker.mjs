// Trusted-server batch runner. No schedule or public endpoint is installed.
export async function runWalletSync(db,provider,adapter,limit=10){
 if(!["apple","google"].includes(provider)||typeof adapter!=="function"||!Number.isInteger(limit)||limit<1||limit>20)throw Error("Invalid wallet sync configuration");
 const result={processed:0,confirmed:0,failed:0,leaseLost:0};
 // Claim one at a time so a long batch cannot consume other jobs' lease time.
 for(let i=0;i<limit;i++){
  const {data,error}=await db.rpc("claim_wallet_sync",{p_provider:provider,p_limit:1});
  if(error)throw Error("Wallet sync claim failed");
  if(!Array.isArray(data)||!data.length)break;
  const job=data[0];result.processed++;
  let success=false;
  try{
   if(!job.issuance_id||job.snapshot?.issuance_id!==job.issuance_id||typeof job.snapshot.active!=="boolean")throw Error("Mismatched wallet job");
   await adapter(job.snapshot);success=true;
  }catch(_){/* Never log snapshot, barcode or credentials. */}
  const ack=await db.rpc("finish_wallet_sync",{p_issuance_id:job.issuance_id,p_provider:provider,p_lease_id:job.lease_id,p_digest:job.digest,p_success:success});
  if(ack.error)throw Error("Wallet sync acknowledgement failed");
  if(ack.data!==true)result.leaseLost++;
  else if(success)result.confirmed++;
  else result.failed++;
 }
 return result;
}
