// Inject only the camera input. Html5Qrcode must decode real pixels from <video>.
(()=>{
 let stream=null;
 const media=navigator.mediaDevices;
 if(!media)throw Error('MediaDevices required on localhost');
 Object.defineProperty(media,'getUserMedia',{value:async constraints=>{
  if(!constraints.video||constraints.audio||!stream)throw Error('No synthetic camera');
  return stream;
 }});
 window.qaScan=async token=>{
  const host=document.createElement('div');
  new QRCode(host,{text:token,width:348,height:348,colorDark:'#111',colorLight:'#fff',correctLevel:QRCode.CorrectLevel.M});
  const canvas=document.createElement('canvas');
  canvas.width=640;canvas.height=640;
  const ctx=canvas.getContext('2d');
  // Simulate moving the card toward and away from a narrow mobile scan box.
  // A 32-character lowercase hex token fits version 3 (29 modules) at M.
  // Keep sharp edges and an uninterrupted white margin at every distance.
  ctx.imageSmoothingEnabled=false;
  const source=host.querySelector('canvas');
  const sizes=[290,232,348,261,203];
  let frame=0;
  const paint=()=>{
   ctx.fillStyle='#fff';ctx.fillRect(0,0,640,640);
   const offset=[0,2,-2,1,-1][Math.floor(frame++/5)%5];
   const size=sizes[Math.floor((frame-1)/12)%sizes.length];
   const edge=Math.floor((640-size)/2);
   ctx.drawImage(source,edge+offset,edge-offset,size,size);
  };
  paint();
  stream=canvas.captureStream(12);
  const track=stream.getVideoTracks()[0];
  const frames=setInterval(paint,80);
  const $=id=>document.getElementById(id);
  try{
   $('startScan').click();
   for(let n=0;n<200;n++){
    if(track.readyState==='ended'&&$('customerBox').style.display==='block'){
     if($('tokenInput').value||$('reader').children.length)throw Error('Scanned credential left in POS');
     return;
    }
    await new Promise(resolve=>setTimeout(resolve,60));
   }
   throw Error('Synthetic video scan failed: '+track.readyState+' / '+$('customerStatus').className);
  }finally{clearInterval(frames);track.stop();stream=null}
 };
})();
