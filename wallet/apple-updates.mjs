// Server-side protocol helpers only. The record must come from protected storage.
import {timingSafeEqual} from 'node:crypto';
import {appleUpdate} from './apple-package.mjs';

const matches=(scope,record)=>typeof scope?.serial==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(scope.serial)&&
 scope.serial===record?.serial&&/^pass\.[A-Za-z0-9.-]+$/.test(scope.passTypeIdentifier)&&
 typeof scope.passTypeIdentifier==='string'&&scope.passTypeIdentifier===record.passTypeIdentifier;

// For registration, unregistration and single-pass retrieval. No web-card or
// cashier credential is accepted as authorization for a PassKit operation.
export function authorizeApplePass(request,record){
 const token=record?.authenticationToken;
 if(!matches(request,record)||typeof token!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(token)||
    typeof request.authorization!=='string'||request.authorization.length!==token.length+10||
    !/^ApplePass [A-Za-z0-9_-]+$/.test(request.authorization))return false;
 return timingSafeEqual(Buffer.from(request.authorization),Buffer.from('ApplePass '+token));
}

// An Apple Wallet push is a silent refresh hint. Even a revoked generation
// needs a hint so the device can fetch the voided version of its own pass.
export function appleRefreshHint(snapshot,identity,record,registration){
 if(registration?.active!==true||!matches(registration,record))throw Error('Invalid pass registration');
 const pass=appleUpdate(snapshot,identity,record);
 return {topic:pass.passTypeIdentifier,payload:{}};
}

// APNs reports Unregistered timestamps in milliseconds. A delayed 410 must
// never remove a later registration. Any deletion must use compare-and-delete
// on the original registration version in the eventual storage adapter.
export function applePushOutcome(response,registeredAtMs){
 if(response?.status===200)return 'accepted';
 if(response?.status===410&&response.reason==='Unregistered'){
  if(!Number.isSafeInteger(registeredAtMs)||registeredAtMs<=0||
     !Number.isSafeInteger(response.timestamp)||response.timestamp<=0)return 'review';
  return registeredAtMs<response.timestamp?'retire-registration':'retry';
 }
 if([429,500,503].includes(response?.status))return 'retry';
 return 'review';
}
