(()=>{'use strict';
const byId=id=>document.getElementById(id);
const form=byId('designForm'),card=byId('previewCard'),menu=byId('menuToggle'),nav=byId('nav');
if(!form||!card||!menu||!nav)return;
let english=false;
const L=(ar,en)=>english?en:ar;
const translations={
 "Velora تساعد براندك يكسب زيارات متكررة بكروت ولاء رقمية بنظام نقاط أو أختام أو الاتنين معًا، مع QR ولوحة تحكم لكل نشاط.": "Build a branded digital loyalty card for your customers with VELORA.",
 "VELORA | خلي عميلك يرجع تاني": "VELORA | Bring customers back",
 "انتقل للمحتوى": "Skip to content",
 "Velora الرئيسية": "VELORA home",
 "التنقل الرئيسي": "Main navigation",
 "إزاي بتشتغل؟": "How it works",
 "برامج الولاء": "Programs",
 "مصمّم الكارت": "Card studio",
 "الأسئلة الشائعة": "FAQ",
 "دخول المتجر": "Sign in",
 "فتح القائمة": "Open menu",
 "كروت ولاء رقمية باسم محلك": "Digital loyalty cards for your business",
 "خلّي كل زيارة": "Make every visit",
 "سبب لزيارة تانية.": "worth repeating.",
 "عميلك يمسح الـ QR عند الكاشير، يسجّل، ويستلم كارتك على موبايله. إنت تختار نقاط على الفاتورة، أختام على الزيارات، أو الاتنين مع بعض.": "Customers scan a QR code and get your card on their phone. Reward spending, visits or both.",
 "صمّم كارتك": "Design your card",
 "من غير تحميل تطبيق": "No app required",
 "بألوانك ولوجوك": "Your logo and colors",
 "نموذج تفاعلي لكارت كافيه": "Interactive café card",
 "كارت الولاء": "Loyalty card",
 "تجربة تفاعلية": "Try it out",
 "مشروب مجاني": "One free drink",
 "بعد ٦ أختام": "after 6 stamps",
 "فاضل ختمين على مكافأتك": "Two stamps to your reward",
 "＋ أضف ختم تجريبي": "＋ Try adding a stamp",
 "رحلة العميل": "Customer journey",
 "من أول مسحة لحد المكافأة": "From first scan to first reward",
 "امسح وسجّل": "Scan and join",
 "حط رمز التسجيل عند الكاشير. العميل يمسحه بكاميرا موبايله ويملا استمارة باسم محلك.": "Display your sign-up QR at checkout. Customers scan it and enter their details.",
 "احفظ الكارت": "Save the card",
 "بعد التسجيل، الكارت بيفتح في المتصفح. العميل يحفظ رابطه الخاص ويوري رمز العضوية للكاشير في كل زيارة.": "The card opens in a mobile browser. Customers can save their private link for the next visit.",
 "اجمع واستبدل": "Earn and redeem",
 "بعد تأكيد الفاتورة، النقاط بتتحسب تلقائيًا. الكاشير بيضيف الختم بشكل منفصل ويستبدل المكافأة لما تكتمل.": "After the cashier confirms a purchase, the balance updates according to your rules.",
 "اختار اللي يناسب نشاطك": "Choose a program that fits",
 "نقاط على المشتريات": "Points on purchases",
 "لمطعمك، حدّد كام نقطة يكسبها العميل على كل جنيه، وخليه يختار مكافأة برصيده.": "Set the number of points earned per pound spent at your restaurant.",
 "جرّب كارت مطعم ←": "Try a restaurant card →",
 "أختام على الزيارات": "Stamps for visits",
 "للكافيه أو الصالون، اختار عدد الزيارات المؤهلة وحدّد هدية زي مشروب مجاني.": "Choose how many visits earn a free coffee or a salon reward.",
 "جرّب كارت كافيه ←": "Try a café card →",
 "نقاط وأختام مع بعض": "Points and stamps",
 "لمتجرك، كافئ العميل على قيمة مشترياته وعلى رجوعه. كل رصيد له حسابه ومكافأته.": "Reward customers for both their spending and how often they return.",
 "جرّب كارت متجر ←": "Try a retail card →",
 "وجرّبه": "and try it",
 "غيّر الاسم واللون والبرنامج، وشوف المعاينة وهي بتتحدث فورًا.": "Change your name, palette and rewards. See every edit live.",
 "تجربة تصميم فقط، مش إصدار كارت حقيقي.": "This is a design preview only.",
 "اختار برنامجك": "Choose a program",
 "نوع برنامج الولاء": "Program type",
 "✦ نقاط Points": "✦ Points",
 "✂ أختام Stamps": "✂ Stamps",
 "الاتنين Hybrid": "Hybrid",
 "كافيه": "Café",
 "مثال مطعم": "Restaurant",
 "مثال حلاق": "Barber",
 "متجر": "Retail",
 "خلّي الكارت بهويتك": "Make it yours",
 "اسم البراند": "Business name",
 "محلّك الجميل": "Your business",
 "اسم محلك": "Your business name",
 "وصف المكافأة": "Reward description",
 "مكافآت خاصة لعملائنا": "Exclusive member rewards",
 "المكافأة بعد الزيارات": "Reward after visits",
 "تخصيص الأختام التجريبية": "Stamp settings",
 "عدد الأختام:": "Stamp target",
 "شكل الختم": "Stamp icon",
 "علامة صح": "Check",
 "نجمة": "Star",
 "قلب": "Heart",
 "فنجان": "Coffee",
 "أول حرف من البراند": "Business initial",
 "عدد الأختام هنا للمعاينة فقط. وصف المكافأة قابل للتعديل.": "This preview target does not change a live program. Match your reward description to the target.",
 "ألوان جاهزة أو اختار ألوانك": "Choose a palette or customize",
 "زمرد": "Emerald",
 "إسبريسو": "Espresso",
 "نيلي": "Indigo",
 "ورد": "Rose",
 "لون الكارت": "Card color",
 "اللون المميز": "Accent color",
 "لوجو البراند": "Business logo",
 "إزالة اللوجو": "Remove logo",
 "غلاف الكارت": "Cover image",
 "إزالة الغلاف": "Remove cover",
 "الصور بتفضل على جهازك. اختار PNG أو JPG أو WebP بحد أقصى ٤ ميجا لكل صورة.": "Images stay on this device. Use PNG, JPEG or WebP.",
 "مكان الغلاف أفقيًا": "Horizontal crop",
 "مكان الغلاف رأسيًا": "Vertical crop",
 "توسيط الصورة": "Center image",
 "جرّب وشارك التصميم": "Try and share",
 "شوف الكارت وجرّبه ↓": "View your card ↓",
 "انسخ تفاصيل التصميم": "Copy design details",
 "اطلب عرض سعر خاص بالتصميم ←": "Request a quote →",
 "رسالتك هتفتح في تطبيق التواصل اللي تختاره بعد الضغط فقط. لا بنخزن بيانات التواصل في المعاينة.": "Your messaging app will open with the design details. Review them before sending.",
 "انسخ الملخص وشاركه مع فريق Velora عند طلب العرض.": "Share the summary with VELORA when requesting a quote.",
 "● معاينة مباشرة": "● Live preview",
 "DEMO · غير مفعّل": "DEMO · Inactive",
 "كل مرة": "Every visit",
 "تفرق.": "counts.",
 "رصيدك": "Your balance",
 "250 نقطة": "250 points",
 "مكافأتك": "Your reward",
 "أختام توضيحية": "Sample stamps",
 "QR تجريبي غير قابل للمسح": "Sample QR · not scannable",
 "نزّل صورة التصميم ↓": "Download design ↓",
 "عدّل التصميم": "Edit design",
 "جرّب دور الكاشير": "Try the cashier view",
 "فاتورة تجريبية بـ ٥٠ جنيه": "Try a 50 EGP sale",
 "إضافة ختم": "Add stamp",
 "استبدال ٦ أختام": "Redeem 6 stamps",
 "إعادة التجربة": "Reset demo",
 "الأرصدة للتجربة بس. مفيش بيانات عملاء أو معاملات حقيقية.": "Preview balances only. No real customers or transactions.",
 "قبل ما تبدأ.": "Before you start",
 "هل العميل محتاج ينزّل تطبيق؟": "Do customers need an app?",
 "لأ، في نسخة الويب يقدر يفتح الكارت من لينك على موبايله. إضافة الكارت مباشرة لمحافظ Apple وGoogle ميزة منفصلة ما زالت تحت التجهيز والاختبار.": "The web card opens in a mobile browser. Native wallet passes are still being tested.",
 "إيه الفرق بين Points وStamps وHybrid؟": "How do the programs differ?",
 "النقاط بتتحسب على قيمة الفاتورة حسب المعدّل اللي بتحدده. الأختام بتتضاف للزيارات المؤهلة لحد ما العميل يوصل للمكافأة. مع Hybrid الاتنين على كارت واحد، وكل رصيد مستقل. الفاتورة لوحدها مش بتضيف ختم.": "Points reward spending. Stamps reward eligible visits. Hybrid combines both.",
 "هل الكارت التجريبي ده شغال عند الكاشير؟": "Can I scan this sample at checkout?",
 "لأ، الكارت هنا نموذج للتصميم فقط. الكارت الحقيقي ورمز QR الفعّال بيصدروا للعميل من نظام المتجر بعد تفعيله.": "Only enrolled customers receive a working QR code from an active store.",
 "بكام اشتراك Velora؟": "How much does VELORA cost?",
 "هل Apple Wallet وGoogle Wallet والإشعارات متاحة؟": "Are Apple Wallet, Google Wallet and notifications live?",
 "دي مميزات بنجهزها، لكنها مش مفعلة للإنتاج حاليًا. نسخة الويب هي الأساس الجاهز للاختبار أولًا.": "These features are still being prepared. The web card is available for testing.",
 "جرّب الكارت": "Try the studio",
 "دخول لوحة المتجر": "Merchant sign in",
 "دخول الكاشير": "Cashier sign in",
 "© VELORA · واجهة تعريفية وتجربة تصميم بدون تسجيل أو دفع.": "© VELORA · Card studio",
 "دار": "Dar",
 "من": "of",
 "أختام": "stamps",
 "نقطة": "points",
 "استبدال": "Redeem",
 "المكافأة": "Reward",
 "اختار عملتك في قسم الاشتراك لعرض السعر المتاح أو طلب عرض خاص.": "Select a currency for available pricing or request a quote.",
 "الاشتراك": "Pricing",
 "عملة الاشتراك": "Billing currency",
 "ابدأ التسجيل": "Get started",
 "سجّل بالتصميم ده": "Sign up with this card",
 "ابدأ تسجيل متجرك": "Register your business",
 "راجع تصميمك واختار عملة الاشتراك. تفاصيل الصور بتفضل على جهازك.": "Check your design and choose a billing currency. Images stay on your device.",
 "تعديل": "Edit",
 "اسم المسؤول": "Contact name",
 "البريد الإلكتروني للعمل": "Business email"
};
const presets=()=>({
 cafe:{name:'BUNN',reward:L('مشروب مجاني بعد ٦ أختام',"Free drink after 6 stamps"),mode:'stamps',bg:'#093f34',accent:'#f6c184',cover:L('قهوة على حسابنا',"Coffee on us")},
 retail:{name:L('دار',"Dar"),reward:L('هدية بعد ٦ زيارات ومكافآت بالنقاط',"Gift after 6 visits plus points"),mode:'hybrid',bg:'#42234a',accent:'#f5c99f',cover:L('كل زيارة بتفرق',"Every visit counts")},
 restaurant:{name:L('5 Roosters (نموذج توضيحي)',"5 Roosters (example)"),reward:L('مكافآت حسب قواعد المطعم',"Restaurant rewards"),mode:'points',bg:'#174b39',accent:'#e5bf7b',cover:L('كل وجبة\nلها مكافأة',"Every meal\nearns rewards")},
 barber:{name:L('سليم الحلاق (نموذج توضيحي)',"Salim Barber (example)"),reward:L('حلاقة مجانية بعد 6 زيارات مؤهلة',"Free haircut after 6 eligible visits"),mode:'stamps',bg:'#10482f',accent:'#e0c487',cover:L('الزيارة الجاية\nأقرب للمكافأة',"One step\ncloser")}
});
const cleanName=text=>String(text||'').trim().slice(0,36)||L('اسم البراند',"Business name");
const cleanReward=text=>String(text||'').trim().slice(0,75)||L('مكافأة من اختيارك',"Reward of your choice");
const modes=()=>({
 points:{title:L('Points / نقاط',"Points"),hint:L('مثال للتجربة: كل جنيه في الفاتورة بيضيف نقطة. إنت بتحدد معدّل الكسب لمتجرك.',"Try a sale to earn one point per Egyptian pound.")},
 stamps:{title:L('Stamps / أختام',"Stamps"),hint:L('جرّب تضيف ختم لكل زيارة مؤهلة. في المثال ده المكافأة بعد ٦ أختام.',"Add a stamp per qualifying visit.")},
 hybrid:{title:L('Hybrid / نقاط وأختام',"Hybrid"),hint:L('جرّب فاتورة بنقطة لكل جنيه، وبعدها ضيف ختم لو الزيارة مؤهلة. الرصيدين مستقلين.',"Try a sale for points and a visit for stamps.")}
});
const selectedMode=()=>Object.hasOwn(modes(),form.elements.mode.value)?form.elements.mode.value:'points';
let points=250,stamps=4;
const goal=()=>Math.max(2,Math.min(12,Number(byId("stampGoal").value)||6));
const mark=()=>byId("stampMark").value==="brand"?(Array.from(cleanName(byId("brandName").value))[0]||"V"):byId("stampMark").value;
const palettes={emerald:["#123d35","#edc785"],espresso:["#38251f","#eda86c"],navy:["#202657","#b5bcff"],rose:["#fbe3ea","#9e285d"]};
function drawTrial(message=''){
 const mode=selectedMode(),hasPoints=mode!=='stamps',hasStamps=mode!=='points';
 const target=goal();
 stamps=Math.min(stamps,target);
 const progress=stamps.toLocaleString(L('ar-EG','en-US'))+L(' من '," of ")+target.toLocaleString(L('ar-EG','en-US'))+L(' أختام'," stamps");
 byId('stampOptions').hidden=!hasStamps;
 byId('goalReadout').textContent=String(target);
 byId('balanceLabel').textContent=hasPoints?'POINTS':'STAMPS';
 byId('balanceValue').textContent=hasPoints?String(points):stamps+'/'+target;
 byId('progressLabel').textContent=hasStamps?L('أختامك',"Your stamps"):L('رصيدك',"Your balance");
 byId('progressValue').textContent=hasStamps?progress:points.toLocaleString(L('ar-EG','en-US'))+L(' نقطة'," points");
 const grid=byId('previewStamps');
 grid.hidden=!hasStamps;
 grid.replaceChildren(...Array.from({length:target},(_,i)=>{
  const circle=document.createElement('span');
  circle.textContent=i<stamps?mark():'○';
  circle.classList.toggle('empty',i>=stamps);
  return circle;
 }));
 grid.setAttribute('aria-label',progress+L(' (معاينة)'," (preview)"));
 byId('trialRedeem').textContent=L('استبدال ',"Redeem ")+target.toLocaleString(L('ar-EG','en-US'))+L(' أختام'," stamps");
 byId('trialSale').hidden=!hasPoints;
 byId('trialStamp').hidden=!hasStamps||stamps===target;
 byId('trialRedeem').hidden=!hasStamps||stamps!==target;
 const balances=[];
 if(hasPoints)balances.push(points.toLocaleString(L('ar-EG','en-US'))+L(' نقطة'," points"));
 if(hasStamps)balances.push(stamps===target?L('المكافأة جاهزة للاستبدال',"Reward ready"):progress);
 byId('trialStatus').textContent=[message,...balances].filter(Boolean).join(' · ');
}
function resetTrial(){points=250;stamps=Math.min(4,goal()-1);drawTrial()}
byId('trialReset').onclick=resetTrial;
byId('trialSale').onclick=()=>{
 if(selectedMode()==='stamps')return;
 points+=50;drawTrial(L('اتضافت ٥٠ نقطة',"50 points added"));
};
byId('trialStamp').onclick=()=>{
 if(selectedMode()==='points'||stamps>=goal())return;
 stamps++;drawTrial(L('اتضاف ختم',"Stamp added"));
 if(stamps===goal())byId('trialRedeem').focus({preventScroll:true});
};
byId('trialRedeem').onclick=()=>{
 if(selectedMode()==='points'||stamps!==goal())return;
 stamps=0;drawTrial(L('تم استبدال الأختام',"Stamps redeemed"));byId('trialStamp').focus({preventScroll:true});
};
// Decode only local raster files. Neither their names nor their bytes enter the sales brief.
function artwork(key,fit){
 const field=byId(key+'File'),canvas=byId(key+'Art'),clear=byId(key==='logo'?'clearLogo':'clearCover');
 const message=byId('artMessage');
 let version=0,bitmap=null;
 function paint(){
  if(!bitmap)return;
  const {width:w,height:h}=canvas;
  const ratio=fit(w/bitmap.width,h/bitmap.height),width=bitmap.width*ratio,height=bitmap.height*ratio;
  const x=key==='cover'?Number(byId('coverX').value)/100:.5,y=key==='cover'?Number(byId('coverY').value)/100:.5;
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
  ctx.drawImage(bitmap,(w-width)*x,(h-height)*y,width,height);
 }
 function reset(){
  version++;bitmap?.close();bitmap=null;
  field.value='';canvas.hidden=clear.hidden=true;
  canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  if(key==='logo')byId('symbol').hidden=false;
  if(key==='cover'){byId('coverPosition').hidden=true;byId('coverX').value=byId('coverY').value='50';}
  message.textContent='';
 }
 clear.onclick=reset;
 if(key==='cover'){
  for(const id of ['coverX','coverY'])byId(id).addEventListener('input',paint);
  byId('centerCover').addEventListener('click',()=>{byId('coverX').value=byId('coverY').value='50';paint();});
 }
 field.addEventListener('change',async()=>{
  const file=field.files[0];if(!file)return;
  field.value='';
  const ticket=++version;
  let next;
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>4*1024*1024)throw Error();
   message.textContent=L('جارٍ تجهيز الصورة…',"Preparing image…");
   next=await createImageBitmap(file);
   if(version!==ticket)return;
   if(!next.width||!next.height||next.width*next.height>40000000)throw Error();
   bitmap?.close();bitmap=next;next=null;
   if(key==='cover'){byId('coverX').value=byId('coverY').value='50';byId('coverPosition').hidden=false;}
   paint();canvas.hidden=clear.hidden=false;
   if(key==='logo')byId('symbol').hidden=true;
   message.textContent=L('الصورة ظهرت في المعاينة.',"Image added.");
  }catch{
   if(ticket===version)message.textContent=L('تعذّر فتح الصورة الجديدة. اختر PNG أو JPG أو WebP سليمة حتى ٤ ميجا؛ التصميم السابق محفوظ.',"Cannot open this file. Choose a valid PNG, JPEG or WebP.");
  }finally{next?.close();}
 });
 return reset;
}
const resetLogo=artwork('logo',Math.min),resetCover=artwork('cover',Math.max);

function exportSample(){
 const png=document.createElement('canvas');
 png.width=1080;png.height=1200;
 const ctx=png.getContext('2d');
 const logo=byId('logoArt'),cover=byId('coverArt');
 const bg=byId('bgColor').value,accent=byId('accentColor').value;
 function rect(color,x,y,w,h){
  ctx.fillStyle=color;ctx.fillRect(x,y,w,h);
 }
 function label(value,x,y,size,width,color='#fff',align='right'){
  ctx.textAlign=align;ctx.direction=document.documentElement.dir;ctx.fillStyle=color;
  ctx.font='650 '+size+'px Alexandria, Tahoma, sans-serif';
  ctx.fillText(value,x,y,width);
 }
 rect(bg,0,0,1080,1200);
 rect('#ffffff',0,0,1080,218);
 if(!logo.hidden)ctx.drawImage(logo,876,34,150,150);
 else label('V.',947,141,75,140,'#103e31','center');
 label(cleanName(byId('brandName').value),844,106,55,790,'#103e31');
 label(modes()[selectedMode()].title,844,168,32,790,'#345a4b');
 if(!cover.hidden)ctx.drawImage(cover,0,218,1080,324);
 rect('#0007',0,218,1080,324);
 byId('previewCover').textContent.split('\n').forEach((line,i)=>label(line,1000,370+i*86,65,910));
 rect('#0008',0,542,1080,540);
 rect(accent,0,542,1080,14);
 const mode=selectedMode();
 if(mode!=='stamps')label(points.toLocaleString(L('ar-EG','en-US'))+L(' نقطة'," points"),1000,666,58,920);
 if(mode!=='points'){
  for(let i=0;i<goal();i++){
   const x=926-(i%6)*155,y=(mode==='stamps'?665:735)+Math.floor(i/6)*94;
   ctx.beginPath();ctx.arc(x,y,40,0,Math.PI*2);
   ctx.fillStyle=i<stamps?accent:'#ffffff25';ctx.fill();
   ctx.lineWidth=3;ctx.strokeStyle='#fff';ctx.stroke();
   label(i<stamps?mark():String(i+1),x,y+13,34,63,i<stamps?ink(accent):'#fff','center');
  }
 }
 label(L('المكافأة',"Reward"),1000,901,35,910);
 const reward=cleanReward(byId('rewardText').value);
 const cut=reward.length>40?(reward.lastIndexOf(' ',40)>15?reward.lastIndexOf(' ',40):40):reward.length;
 label(reward.slice(0,cut),1000,974,45,920);
 label(reward.slice(cut).trim(),1000,1040,45,920);
 rect('#fff',0,1080,1080,120);
 label(L('VELORA  ·  تصميم تجريبي غير صالح للاستخدام عند الكاشير',"VELORA · Preview only"),540,1155,35,970,'#103e31','center');
 const link=document.createElement('a');
 link.href=png.toDataURL('image/png');link.download='Velora-design.png';link.click();
}
byId('saveDesign').onclick=async()=>{
 try{await document.fonts.ready;exportSample();byId('saveStatus').textContent=L('الصورة للتصميم فقط، من غير رمز عضوية.',"Design only. No active QR code.")}
 catch{byId('saveStatus').textContent=L('تعذّر تنزيل الصورة على المتصفح ده.',"Unable to download in this browser.")}
};
function ink(hex){
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
 return .2126*r+.7152*g+.0722*b>.179?'#101612':'#ffffff';
}

function draw(){
 syncPrecision();updateOffer();
 const mode=selectedMode(),name=cleanName(byId('brandName').value),reward=cleanReward(byId('rewardText').value);
 const bg=byId('bgColor').value,accent=byId('accentColor').value;
 card.style.setProperty('--card',/^#[0-9a-f]{6}$/i.test(bg)?bg:'#174b39');
 card.style.setProperty('--cardAccent',/^#[0-9a-f]{6}$/i.test(accent)?accent:'#e5bf7b');
 card.style.color=ink(bg);
 card.style.setProperty('--symbol-ink',ink(accent));
 card.dataset.mode=mode;
 byId('previewName').textContent=name;byId('previewReward').textContent=reward;
 const sample=Object.values(presets()).find(item=>item.name===name&&item.mode===mode);
 byId('previewCover').textContent=sample?sample.cover:mode==='stamps'?L('كل زيارة\nتقربك للمكافأة',"Every visit\ngets you closer"):L('كل مرة\nتفرق.',"Every visit\ncounts.");
 byId('modeHint').textContent=mode==='stamps'?L('جرّب ختم لكل زيارة مؤهلة، والمكافأة بعد ',"One stamp per eligible visit. Earn a reward after ")+goal().toLocaleString(L('ar-EG','en-US'))+L(' أختام.'," stamps."):modes()[mode].hint;
 for(const choice of form.querySelectorAll('[data-palette]'))choice.setAttribute('aria-pressed',String(palettes[choice.dataset.palette].join() === [bg,accent].join()));
 byId('contactChannel')?.setAttribute('href','#');
 byId('copyFallback')?.remove();
 byId('copyResult').textContent=L('انسخ الملخص وشاركه مع فريق Velora عند طلب العرض.',"Share the summary with VELORA when requesting a quote.");
 drawTrial();
}
function preset(kind){
 const data=presets()[kind];if(!data)return;
 resetLogo();resetCover();
 for(const field of [byId('brandName'),byId('rewardText')]){field.dataset.example=kind;delete field.dataset.edited;}
 byId('stampGoal').value='6';byId('stampMark').value='✓';
 byId('brandName').value=data.name;byId('rewardText').value=data.reward;
 byId('bgColor').value=data.bg;byId('accentColor').value=data.accent;
 const radio=form.querySelector('input[name="mode"][value="'+data.mode+'"]');
 if(radio)radio.checked=true;
 resetTrial();
 draw();
}
for(const choice of form.querySelectorAll('[data-palette]'))choice.addEventListener('click',()=>{
 [byId('bgColor').value,byId('accentColor').value]=palettes[choice.dataset.palette];draw();
});
form.addEventListener('input',draw);
form.addEventListener('change',draw);
for(const button of form.querySelectorAll('[data-preset]'))button.addEventListener('click',()=>preset(button.dataset.preset));
form.addEventListener('submit',event=>event.preventDefault());
function brief(){
 return [L('VELORA — معاينة تصميم كارت (غير فعّال)',"VELORA — Card preview"),L('اسم البراند: ',"Business name ")+cleanName(byId('brandName').value),
 L('نظام الولاء: ',"Loyalty program ")+modes()[selectedMode()].title,
 L('المكافأة: ',"Reward ")+cleanReward(byId('rewardText').value),
 ...(selectedMode()==='points'?[]:[L('عدد الأختام: ',"Stamp target ")+goal(),L('شكل الختم: ',"Stamp icon ")+mark()]),
 L('لون الكارت: ',"Card color ")+byId('bgColor').value,L('اللون المميز: ',"Accent color ")+byId('accentColor').value,
 L('ده تصميم تجريبي، ومش طلب اشتراك أو كارت عميل حقيقي.',"Preview only. No subscription or active card.")].join('\n');
}
const salesLink=byId('contactChannel'),salesNotice=byId('contactChannelNotice');
if(salesLink&&salesNotice){
 const whatsapp=salesLink.dataset.whatsapp||'';
 const email=salesLink.dataset.email||'';
 const validPhone=/^20(?:10|11|12|15)[0-9]{8}$/.test(whatsapp);
 const validEmail=email.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
 if(validPhone||validEmail){
  salesLink.hidden=false;salesNotice.hidden=false;
  salesLink.textContent=validPhone?L('اطلب عرض السعر عبر واتساب ↗',"Request a quote on WhatsApp ↗"):L('اطلب عرض السعر عبر البريد ↗',"Request a quote by email ↗");
  salesLink.addEventListener('click',event=>{
   if(!validPhone&&!validEmail){event.preventDefault();return;}
   // The current design brief is shared only after the visitor clicks.
   const message=currency+' '+byId('billPrice').textContent+'\n'+L('أرغب في عرض سعر خاص من Velora.\n\n',"I would like a VELORA quote.")+brief();
   const target=validPhone?'https://wa.me/'+whatsapp+'?text='+encodeURIComponent(message):
    'mailto:'+email+'?subject='+encodeURIComponent(L('طلب عرض سعر Velora',"VELORA quote request"))+'&body='+encodeURIComponent(message);
   salesLink.href=target;
  });
 }
}
byId('copyBrief').addEventListener('click',async()=>{
 const text=brief(),status=byId('copyResult');
 try{
  if(!navigator.clipboard||typeof navigator.clipboard.writeText!=='function')throw Error('Clipboard unavailable');
  await navigator.clipboard.writeText(text);
  if(text!==brief())return;
  status.textContent=L('تم نسخ تفاصيل التصميم. ابعتها لفريق Velora من وسيلة التواصل اللي تختارها.',"Design copied. Share it with VELORA.");
 }catch(_){
  if(text!==brief())return;
  status.textContent=L('المتصفح منع النسخ التلقائي. تقدر تحدد وتنسخ التفاصيل من المربع اللي ظهر.',"Select and copy the details below.");
  let box=byId('copyFallback');
  if(!box){box=document.createElement('textarea');box.id='copyFallback';box.setAttribute('aria-label',L('تفاصيل التصميم للنسخ',"Design details"));box.rows=8;box.readOnly=true;box.style.width='100%';box.style.marginTop='12px';status.after(box);}
  box.value=text;box.focus();box.select();
 }
});
menu.addEventListener('click',()=>{
 const expanded=menu.getAttribute('aria-expanded')==='true';
 menu.setAttribute('aria-expanded',String(!expanded));
 menu.setAttribute('aria-label',expanded?L('فتح القائمة',"Open menu"):L('إغلاق القائمة',"Close menu"));
 nav.classList.toggle('open',!expanded);
});
nav.addEventListener('click',event=>{if(event.target.closest('a')){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label',L('فتح القائمة',"Open menu"));}});
for(const link of document.querySelectorAll('[data-example]')){
 link.addEventListener('click',()=>preset(link.dataset.example));
}

// The landing-page example is independent of the designer and of issued cards.
const coffeeSlots=byId('coffeeStamps'),action=byId('coffeeAction');
let visits=4;
function paintVisits(){
 coffeeSlots.replaceChildren();
 for(let index=0;index<6;index++){
  const slot=document.createElement('span');
  if(index<visits){
   slot.className='collected';
   slot.innerHTML='<svg viewBox="0 0 24 24" width="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h14v5a6 6 0 01-6 6H9a6 6 0 01-6-6zM17 10h2a3 3 0 010 6h-2M6 3v2m4-2v2m4-2v2"/></svg>';
  }else slot.textContent=index+1;
  coffeeSlots.append(slot);
 }
 byId('stampCount').textContent=visits+' / 6';
 byId('coffeeStatus').textContent=[L('فاضل ختمين على مكافأتك',"Two stamps to your reward"),L('ختم واحد وتاخد مشروبك',"One stamp to go"),L('مبروك، مشروبك المجاني جاهز!',"Your free drink is ready!")][visits-4];
 action.textContent=visits===6?L('↻ جرّب من الأول',"↻ Start again"):L('＋ أضف ختم تجريبي',"＋ Try adding a stamp");
}
action.addEventListener('click',()=>{
 visits=visits===6?4:visits+1;
 paintVisits();
});
const channels=['R','G','B'].map(k=>byId('rgb'+k));
function syncPrecision(){
 const hex=byId('bgColor').value;
 byId('hex').value=hex.toUpperCase();
 channels.forEach((node,i)=>node.value=parseInt(hex.slice(1+i*2,3+i*2),16));
 byId('colorError').textContent='';
}
for(const field of [byId('hex'),...channels]){
 field.addEventListener('input',event=>{
  event.stopPropagation();
  const value=field===byId('hex')?field.value.replace(/^#/,''):channels.every(c=>c.value!==''&&c.validity.valid)?channels.map(c=>Number(c.value).toString(16).padStart(2,'0')).join(''):'';
  if(!/^[a-f0-9]{6}$/i.test(value)){
   byId('colorError').textContent=L('اكتب ٦ خانات HEX أو قيمة من ٠ إلى ٢٥٥ لكل لون.','Use six hex digits or RGB values from 0 to 255.');return;
  }
  byId('bgColor').value='#'+value;
  const pos=field.selectionStart;
  draw();
  if(pos!==null)field.setSelectionRange(pos,pos);
 });
}
const offers=JSON.parse(byId('signup').dataset.offers||'{}');
const currencies=[...new Set(['EGP','SAR','AED','USD','EUR','GBP','KWD','QAR','BHD','OMR','JOD','MAD',...Object.keys(offers)])];
const selectors=[byId('currency'),byId('billCurrency')];
let currency='EGP';
for(const field of selectors)field.addEventListener('change',()=>{
 currency=field.value;
 selectors.forEach(el=>el.value=currency);
 salesLink.setAttribute('href','#');
 updateOffer();
});
const channel=salesLink.dataset.whatsapp||salesLink.dataset.email;
function updateOffer(){
 const offer=offers[currency],pay=byId('pay');
 const price=offer?new Intl.NumberFormat(L('ar-EG','en-US'),{style:'currency',currency,currencyDisplay:'code'}).format(offer.amount)
  +(offer.period==='month'?L(' / شهر',' / month'):L(' / سنة',' / year')):L('عرض سعر حسب نشاطك','Custom quote');
 byId('headlinePrice').textContent=byId('billPrice').textContent=price;
 byId('chosenName').textContent=cleanName(byId('brandName').value);
 byId('chosenMark').style.background=byId('bgColor').value;
 byId('chosenProgram').textContent=modes()[selectedMode()].title;
 pay.hidden=!offer?.checkout;pay.removeAttribute('href');
 if(offer?.checkout){
  pay.href=offer.checkout;
  pay.textContent=L('انتقل للدفع عبر ','Continue to payment via ')+new URL(offer.checkout).hostname;
 }
 byId('billInfo').textContent=pay.hidden?L('الدفع الإلكتروني غير متاح حاليًا بالعملة دي.','Online payment is currently unavailable in this currency.'):L('للمتاجر المسجلة فقط. راجع المبلغ والعملة عند مزوّد الدفع.','For registered stores. Confirm the amount and currency at checkout.');
 byId('requestInfo').textContent=channel?L('راجع الطلب في تطبيق التواصل قبل إرساله. التفعيل بدعوة من الفريق.','Review your request in the messaging app before sending. Activation is by invitation.'):L('نزّل طلب التسجيل لحين فتح استقبال الطلبات. بياناتك بتفضل على جهازك ومش هيتفتح حساب تلقائيًا.','Download your request while registration is offline. Your details stay on this device. No account is created.');
 byId('apply').textContent=channel?L('راجع طلب التسجيل','Review request'):L('نزّل طلب التسجيل','Download request');
 byId('applyResult').textContent='';
}
const registration=byId('registration');
registration.addEventListener('input',()=>byId('applyResult').textContent='');
registration.addEventListener('submit',event=>{
 event.preventDefault();
 if(!byId('owner').value.trim()||!byId('brandName').value.trim()){
  byId('applyResult').textContent=L('اكتب اسم المسؤول والبراند.','Enter your contact and business names.');return;
 }
 const subject=L('طلب تسجيل متجر في VELORA','VELORA merchant registration request');
 const message=[subject,byId('owner').value.trim(),byId('businessEmail').value,currency,byId('billPrice').textContent,brief()].join('\n');
 const a=document.createElement('a');
 if(channel){
  a.rel='noopener noreferrer';a.target='_blank';
  a.href=salesLink.dataset.whatsapp?'https://wa.me/'+channel+'?text='+encodeURIComponent(message):'mailto:'+channel+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(message);
 }else{
  const url=URL.createObjectURL(new Blob(['\ufeff'+message],{type:'text/plain;charset=utf-8'}));
  a.href=url;a.download='VELORA-request.txt';setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 a.click();
 byId('applyResult').textContent=channel?L('أكمل الإرسال في تطبيق التواصل.','Finish sending in your messaging app.'):L('تم تجهيز الملف محليًا. لم يتم إرسال أي بيانات.','File prepared locally. Nothing was sent.');
});
const localized=[];
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
while(walker.nextNode()){
 const node=walker.currentNode,key=node.data.trim(),ar=node.data;
 if(Object.hasOwn(translations,key))localized.push(()=>node.data=L(ar,ar.replace(key,translations[key])));
}
for(const el of document.querySelectorAll('[aria-label],[placeholder],title,meta[name=description]')){
 for(const key of ['aria-label','placeholder','content']){
  const value=el.getAttribute(key);
  if(value&&Object.hasOwn(translations,value))localized.push(()=>el.setAttribute(key,L(value,translations[value])));
 }
}
const title=document.title;
function setLanguage(next){
 english=next;
 document.documentElement.lang=L('ar','en');document.documentElement.dir=L('rtl','ltr');
 document.title=L(title,translations[title]||'VELORA');
 localized.forEach(fn=>fn());
 for(const id of ['brandName','rewardText']){
  const el=byId(id);
  if(!el.dataset.edited)el.value=el.dataset.example?presets()[el.dataset.example][id==='brandName'?'name':'reward']:L(el.defaultValue,translations[el.defaultValue]||el.defaultValue);
 }
 if(channel)salesLink.textContent=english?(salesLink.dataset.whatsapp?'Request a quote on WhatsApp ↗':'Request a quote by email ↗'):(salesLink.dataset.whatsapp?'اطلب عرض السعر عبر واتساب ↗':'اطلب عرض السعر عبر البريد ↗');
 byId('language').textContent=L('English','العربية');byId('language').lang=L('en','ar');
 const names=new Intl.DisplayNames([L('ar','en')],{type:'currency'});
 for(const select of selectors){
  select.replaceChildren(...currencies.map(code=>new Option(code+' · '+names.of(code),code)));
  select.value=currency;
 }
 paintVisits();draw();
}
form.addEventListener('input',e=>e.target.dataset.edited='true');
byId('language').onclick=()=>{
 setLanguage(!english);
 const url=new URL(location.href);url.searchParams.set('lang',document.documentElement.lang);
 history.replaceState(null,'',url);
};
setLanguage(new URLSearchParams(location.search).get('lang')==='en');

})();
