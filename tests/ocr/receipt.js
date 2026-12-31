// Synthetic pixels only. Use the real POS file selection, OCR and review handlers.
window.qaReceipt=async function(language='en'){
 const canvas=document.createElement('canvas');
 canvas.width=1100;canvas.height=600;
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='black';ctx.font='bold 56px Arial, sans-serif';ctx.direction='ltr';
 const reference=innerWidth===390?'739542':'739546';
 if(language==='ar'){
  ctx.direction='rtl';ctx.textAlign='right';ctx.font='56px "DejaVu Sans"';
  ['رقم الفاتورة: '+reference,'السعر: 40.00','الضريبة: 5.00','الإجمالي النهائي: 45.00'].forEach((line,i)=>ctx.fillText(line,1010,110+i*115));
 }else ['Invoice Number: '+reference,'Subtotal: 40.00','Tax: 5.00','Grand Total: 45.00'].forEach((line,i)=>ctx.fillText(line,64,110+i*115));
 const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 const $=id=>document.getElementById(id);
 const selection=new DataTransfer();
 selection.items.add(new File([png],'qa-receipt.png',{type:'image/png'}));
 $('invoiceFile').files=selection.files;
 $('invoiceFile').dispatchEvent(new Event('change',{bubbles:true}));
 if($('readInvoice').disabled||!$('approve').disabled)throw Error('Receipt selection state');
 $('readInvoice').click();
 if(!$('manualInvoice').disabled||!$('chooseButton').disabled||!$('approve').disabled)throw Error('OCR did not lock review');
 for(let n=0;n<700&&$('readInvoice').disabled;n++)await new Promise(r=>setTimeout(r,80));
 if(!$('ocrText').textContent||$('invoiceNumber').value!==reference||$('invoiceTotal').value!=='45.00')
  throw Error('Unexpected synthetic OCR fields: '+$('ocrStatus').textContent+' '+$('ocrText').textContent.slice(0,160));
 if(!$('approve').disabled||$('reviewReady').disabled||$('review').classList.contains('hidden'))throw Error('OCR bypassed cashier review');
 return reference;
};
