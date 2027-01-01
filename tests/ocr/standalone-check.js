(async()=>{
 const out=document.createElement('pre');
 const check=(ok,msg)=>{if(!ok)throw Error(msg)};
 try{
  for(const lang of ['ar','en']){
   const canvas=document.createElement('canvas');
   canvas.width=1100;canvas.height=600;
   const ctx=canvas.getContext('2d');
   ctx.fillStyle='white';ctx.fillRect(0,0,1100,600);ctx.fillStyle='black';
   const ar=lang==='ar';
   ctx.direction=ar?'rtl':'ltr';ctx.textAlign=ar?'right':'left';
   ctx.font=ar?'56px "DejaVu Sans"':'bold 56px Arial, sans-serif';
   const lines=ar?['رقم الفاتورة: 739542','السعر: 40.00','الضريبة: 5.00','الإجمالي النهائي: 45.00']:
    ['Invoice Number: 739546','Subtotal: 40.00','Tax: 5.00','Grand Total: 45.00'];
   lines.forEach((line,i)=>ctx.fillText(line,ar?1010:64,110+i*115));
   const png=await new Promise(resolve=>canvas.toBlob(resolve));
   const transfer=new DataTransfer();
   transfer.items.add(new File([png],'synthetic.png',{type:'image/png'}));
   $('file').files=transfer.files;$('file').dispatchEvent(new Event('change'));
   $('scan').click();
   for(let i=0;i<650&&$('scan').disabled;i++)await new Promise(r=>setTimeout(r,80));
   check(!$('result').hidden&&$('invoiceNo').value===(ar?'739542':'739546')&&$('amount').value==='45.00',lang+' '+$('status').textContent+' '+$('raw').textContent.slice(0,140));
   $('again').click();
   check(!$('raw').textContent&&!$('invoiceNo').value&&!$('amount').value&&!$('preview').hasAttribute('src'),'reset');
  }
  check(parseReceipt('الإجمالي النهائي: ٤٥٫٠٠').total==='45.00','digits');
  check(!parseReceipt('Total: 11\nTotal: 12').total,'conflicting totals');
  let finish;
  window.Tesseract={createWorker:async()=>({recognize:()=>new Promise(r=>finish=r),terminate(){}})};
  const sample=new File(['test'],'test.png',{type:'image/png'});
  load(sample);$('scan').click();await Promise.resolve();
  load(sample);finish({data:{text:'Total: 99'}});await Promise.resolve();
  check($('result').hidden&&!$('amount').value&&!$('scan').disabled,'obsolete receipt');
  out.textContent=JSON.stringify({success:true,checks:['ocr']});
 }catch(e){out.textContent=JSON.stringify({success:false,error:e.message})}
 out.id='qa-result';document.body.append(out);
})();
