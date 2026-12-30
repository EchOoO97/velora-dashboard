# تشغيل سورس كود Velora على جهازك — بدون رسوم

دي طريقة تشغيل **معاينة كروت الولاء** لوكال على Windows أو Mac أو Linux، من غير Supabase أو Docker أو Vercel أو اشتراك مدفوع.

## 1. تنزيل السورس

نزّل الملف المضغوط من فرع التطوير، **مش Main القديم**:

https://github.com/EchOoO97/velora-dashboard/archive/refs/heads/velora-full-source-handoff.zip

ده **سورس تجريبي قابل للتطوير وليس نسخة End User منشورة**. يوجد أيضًا ZIP مفحوص مع SHA-256 داخل Artifacts الخاصة بـ [GitHub Actions — Portable Source Handoff](https://github.com/EchOoO97/velora-dashboard/actions/workflows/portable-source-handoff.yml)، ويُستخدم لأغراض QA فقط لحد اعتماد الإصدار النهائي.

فك الضغط، وادخل إلى المجلد الذي يحتوي على:
`velora-card-showcase.html` و`assets/` و`scripts/`.

## 2. أسهل معاينة

افتح ملف **`velora-card-showcase.html`** بالنقر المزدوج. المعاينة فيها:

- **5Roosters — Points:** 500 نقطة وقيمة مالية تجريبية 50 جنيه.
- **سليم الحلاق — Stamps:** 3 أختام من 8، ثم مكافأة حلاقة مجانية.
- نموذج QR مزيف واضح مكتوب عليه **DEMO** وغير صالح للمسح.

الأسماء والأرقام توضيحية؛ لا توجد بيانات أو روابط عضوية حقيقية.

## 3. تشغيلها على localhost (اختياري، وأفضل للتجربة)

نزّل إصدار Node.js LTS المجاني إذا لم يكن متاحًا على جهازك.

افتح Terminal أو Command Prompt داخل مجلد المشروع، واكتب:

```bash
node scripts/local-showcase.mjs
```

ثم افتح المتصفح على:

**http://127.0.0.1:8787/**

لو البورت مستخدم، يمكنك تغيير الرقم:

```bash
node scripts/local-showcase.mjs 8888
```

المشغل يستقبل الاتصالات من **نفس الجهاز فقط**، ويعرض صفحة المعاينة وسكربتها فقط. صفحات الإدارة والكاشير والكروت الحقيقية وملفات `.env` غير متاحة من خلاله. لإغلاقه اضغط `Ctrl+C`.

يمكنك تشغيل فحص المشغّل محليًا مجانًا:

```bash
node --test tests/local-showcase.test.mjs
```

**مش محتاج `npm install` أو كلمة مرور أو أي مفتاح Supabase لهذه المعاينة.**

## 4. هل ده كل سورس Velora؟

الملف ZIP يحتوي على سورس **الواجهة الحالية** ولوحات الإدارة والكاشير والتسجيل والكروت، وجميع ملفات **52 Edge Function** في `backend/supabase/functions/`، ولقطة SQL الكاملة في `backend/sql/`، وكود الاختبارات وأدوات التثبيت المحلية. لا يحتوي على بيانات عملاء أو كلمات مرور أو مفاتيح خدمة فعلية.

لكن فيه فرق بين:
- **مشاهدة التصميم وتعديل سورس الويب:** ممكن لوكال ومجانًا بالطريقة فوق.
- **تشغيل التسجيل والفواتير والنقاط والاستبدال الحقيقي:** يحتاج قاعدة بيانات وAuth وEdge Functions متصلة ومهيأة. توجد أداة تثبيت محلية في `backend/scripts/install-local-sql.sh` اختُبرت على Supabase CLI وPostgreSQL داخل GitHub Actions. **تحتاج Node.js وDocker وSupabase CLI وبيئة محلية جديدة**؛ تنزيل ZIP وحده لا يشغّل الخدمات، ولا يجوز توصيل الاختبارات بقاعدة الإنتاج.
- **Apple/Google Wallet:** توجد نماذج إصدار ومزامنة أولية، وليست خدمات محافظ رقمية مُفعّلة أو مجرّبة على جهاز فعلي.

لا تحوّل `VERCEL_ENV=production` أو تنسخ مفاتيح الإنتاج إلى جهاز محلي لمجرد تفعيل الواجهة. إعدادات التطوير تحجب العمليات الحقيقية عمدًا لحماية العملاء.

## 5. لو عاوز تفتح وتعدل الكود

استخدم VS Code المجاني وافتح مجلد Velora. أهم الملفات:
- `velora-home.html` و`assets/velora-home.*`: الموقع التسويقي ومصمم كارت Points/Stamps للتجربة، بدون إصدار بطاقات حقيقية.
- `velora-card-showcase.html` و`assets/brand-showcase.js`: معاينة إضافية للكروت بدون أي اتصال.
- `card.html` و`assets/member-card.js`: كارت العميل الحقيقي.
- `store-dashboard.html`: لوحة صاحب النشاط.
- `velora-cashier-pos.html`: الكاشير.
- `index.html` و`assets/platform-admin.js`: لوحة إدارة منصة Velora.
- `backend/sql/` و`backend/supabase/functions/`: مخطط SQL وتصدير خدمات الـBackend.
- `scripts/`، `tests/`، `docs/`، `supabase/`: البناء والاختبارات والتوثيق.

راجع [تقرير التسليم](docs/velora-web-release-handoff-ar.md) و[قائمة ما قبل الإطلاق](docs/release-candidate-checklist.md) قبل استخدامها تجاريًا.

**المعاينة اللوكال ليست نسخة تجارية مكتملة**. نجحت اختبارات Auth وEdge وSQL واستبدال النقاط/الأختام في بيئات محلية معزولة، لكن لا تزال تجربة الكاميرا والفواتير على أجهزة فعلية، وPreview سحابي منفصل، ومراجعة الأمان المطلوبة قبل إطلاق المشروع لعملاء حقيقيين. راجع [تقرير جاهزية Web MVP](docs/WEB-MVP-PILOT-READY-AR.md).
