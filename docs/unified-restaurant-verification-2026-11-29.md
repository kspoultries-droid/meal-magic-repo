# مربوط ریسٹورنٹ کام — 2026-11-29

## منصوبہ اور نافذ کام
- پچھلے مینو منصوبے اور نئے ایڈمن کنٹرولز ایک ساتھ: مشترکہ اونر/ایڈمن مینو، 100 تیار ڈش نام، ریسٹورنٹ کی اپنی قیمت/مقدار، CSV/XLSX preview، اور 1 واضح صفحے کا اسکین۔
- تیار ناموں میں قیمت یا vendor photo نہیں۔ سابقہ «معیاری فوٹو سے ہر ڈش فوراً تیار» دعویٰ اصل کھانے کا ثبوت نہیں، اس لیے تصاویر خود نقل نہیں کی گئیں۔
- موجودہ مینو اور نئے مسودے میں normalized نام+serving کا موازنہ؛ مختلف sizes/recipes خود merge نہیں ہوتے۔ Existing entries کی قیمت خود update نہیں ہوتی؛ الگ edit استعمال ہوتا ہے۔ Cross-script aliases/fuzzy duplicates کی مکمل atomic ضمانت نہیں۔ Backend uniqueness نئی migration کے بغیر شامل نہیں کی گئی۔
- save سے پہلے تازہ restaurant-scoped read، 150 rows کی حد، مثبت قیمت، اور returned IDs کی تصدیق۔ ناکامی پر draft باقی۔
- اسکین پر متوقع/ملنے والی تعداد، صفحے/قیمت/سائز کی review confirmation۔ 3/24h اور 40/scan برقرار؛ 4 تصاویر کو ایک لمبی تصویر میں نہیں ملایا جاتا۔ 80 dishes کی مکمل extraction کا دعویٰ نہیں۔
- ایڈمن Partners → Restaurants → Manage: banner، تعارف، opening/closing، overnight اوقات، موجودہ delivery mode/fee payer، estimate، printing/NTN/tax، مشترکہ مینو، موجودہ relocation action۔
- Owner contact پڑھا جاتا ہے؛ restaurants میں الگ phone column نہیں، اس لیے profile phone بدلنے یا فرضی field لکھنے کا control نہیں۔
- «Open as Owner» impersonation نہیں؛ authorized admin اپنے session میں shared tools استعمال کرتا ہے۔ Staff کو menu admin permission خود نہیں دی گئی۔

## Automated tests
- 409 tests، 86 suites، مکمل Vitest run کامیاب۔ 29 نئے regressions: نام/serving conflicts، distinct sizes، 150 cap، مثبت قیمت، CSV invalid-line evidence، one-page validation، photo/4-star rule، overnight schedule، server read/ack failure، scan review، draft retention۔
- Preview build OK؛ manual build/typecheck نہیں چلایا۔

## Browser verification
- حقیقی signed-in admin، mobile 390×844 اور desktop 1280×1800؛ EN/UR دونوں۔ Admin management، XLSX preview، single-page file input اور owner menu دکھائی دیتے ہیں؛ horizontal overflow نہیں؛ page errors صفر۔
- Gym Bar میں 11:00→01:00 اوقات save/reopen سے پڑھے، بعد میں اصل 00:01→23:55 بحال۔
- Quick name draft سے QA dish Rs 350 بنائی، same-name/serving CSV نے duplicate روکا اور draft رکھا، edit Rs 375 readback کامیاب، photo-less star رد۔
- CSV سے 3 واضح QA names/servings/prices بنے اور تینوں UI میں پڑھے۔ Photo-backed QA star منتخب، dialog reopen پر selection برقرار، پھر unstar اور تینوں rows authorized UI سے حذف۔
- حقیقی scanner typed input سے 1 draft ملا؛ controlled clear menu photo سے 3/3 extraction ہوئی۔ Original uploaded 70–80 dish photos پر full extraction ثابت نہیں۔ پہلے photo script میں asynchronous test cleanup/selector waits نے flow روکا؛ اس run کو مکمل clean end-to-end success شمار نہیں کیا، CSV save path الگ مکمل verified ہے۔
- مصنوعی browser camera stream سے camera.jpg scanner draft بنا؛ یہ actual Android camera certification نہیں۔ 3 calls کی quota refusal پر یہی image draft retained۔ AI daily usage کے test records حذف نہیں کیے اور quota reset/bypass نہیں کیا۔

## Backend verification
- موجودہ RLS admin/menu access authorize کرتا ہے؛ کوئی grants/policies/roles تبدیل نہیں۔
- غازی بروسٹ میں روشن category broast banner حقیقی upload اور restaurant update سے محفوظ، دوبارہ کھول کر تصویر load/readability تصدیق؛ یہ requested setup change برقرار رکھا گیا۔ غازی کی 20 اصل menu rows untouched۔
- Gym Bar final menu rows 0، featured IDs خالی، QA rows 0؛ اصل اوقات بحال۔ کوئی orders/COD/settlement/presence write نہیں۔ QA photo URL صرف حذف شدہ fixture میں استعمال ہوا، vendor تصویر نہیں بنایا گیا۔
- guard_business_identity ابھی buggy body ہے؛ admin early-return حقیقی readback سے معلوم، مگر non-admin owner banner/star/timing کا مستقل حل ابھی نہیں لگا۔
- migration_history inspect: `too many migration revisions to establish a unique applied history`؛ standing freeze کے مطابق کوئی alternate SQL route نہیں۔

## باقی کام / واضح رکاوٹیں
- Owner identity-trigger اصلاح، 4 منتخب security findings، terminal-order server enforcement اور serialized checkout limit: migration-history repair ضروری؛ خودکار طور پر بعد میں نہیں چلیں گے۔
- 5→10→20→30 distinct rider escalation: proven hosted checkout race درست ہونے کے بعد؛ maximum capacity unknown۔
- اصل Android camera/background GPS/push، physical printer output: physical devices مطلوب۔
- اصل menu photo completeness، cross-script dedup اور database-level concurrent uniqueness ابھی certified نہیں؛ file/manual review کا complementary راستہ دستیاب۔
- یہ code محفوظ ہے؛ نئے controls live APK/site پر آنے کے لیے publication درکار۔
