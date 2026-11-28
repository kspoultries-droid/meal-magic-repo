# حقیقی write اور concurrency جانچ — 2026-11-28

## تصحیح اور دائرہ
صارف نے واضح کیا کہ ایپ ابھی لانچ نہیں ہوئی اور تمام موجودہ ڈیٹا آزمائشی ہے؛ موجودہ backend پر مجاز write testing کی اجازت دی۔ سابقہ «حقیقی کسٹمر ڈیٹا خراب ہوگا» والی رکاوٹ اس وضاحت کے بعد درست نہیں۔ یہ run read-only نہیں تھا: واقعی orders، assignment، delivery stages اور مالیاتی entries بنیں۔ Schema/RLS/functions میں کوئی تبدیلی یا متبادل SQL bypass نہیں کیا گیا۔

## کامیاب حقیقی مراحل
- 2 الگ عارضی authenticated identities: 1 کسٹمر، 1 رائیڈر؛ انتظام کے لیے موجودہ مجاز owner account۔ **20–30 الگ riders آن لائن نہیں کیے گئے۔**
- کسٹمر کا ضروری فون پہلے نامکمل تھا؛ پہلی 2 checkout requests درست validation پر رکیں۔ عارضی test profile مکمل کرکے Friends کا Roti order Rs 110 اور alnoor mart کا Rice special order Rs 530 واقعی بنے؛ دونوں customer UI میں پڑھے۔
- Food pending → confirmed → preparing → delivering، grocery accept → ready، دونوں کے لیے authorized rider assignment کامیاب۔
- دونوں سروسز پر persisted pickup pin کے ساتھ arrival، pickup، customer arrival اور exact COD completion کامیاب؛ آخر میں delivered status، delivered stage اور cash_received دوبارہ پڑھے۔ دیے گئے coordinates آزمائشی تھے، physical travel یا native GPS نہیں۔
- Food Rs 109 کی جگہ Rs 110، grocery Rs 529 کی جگہ Rs 530 شرط enforced؛ دونوں غلط نقد کوششیں رد ہوئیں۔
- Food completion replay اور grocery کے 20 بیک وقت completion replays idempotent رہے۔ Grocery replay requests 20/20 کامیاب acknowledgement؛ اس کا مطلب 20 نئی deliveries نہیں۔
- دونوں orders کے لیے cash journal میں صرف 1 collected entry: Rs 110 اور Rs 530۔ Rider earnings صرف 1 فی order: Rs 70 اور Rs 70۔ Commission صرف 1 فی order: food Rs 3، grocery Rs 9؛ vendor payable snapshots Rs 27 اور Rs 441۔
- 4 نئے transaction groups (2 settlement، 2 rider earning) میں debit/credit imbalance Rs 0؛ حقیقی bank remittance یا vendor bank transfer نہیں کیا۔

## ثابت شدہ ناکامیاں / حدود
### 1. Customer active-order limit concurrent writes میں ٹوٹتی ہے
ایک کسٹمر کا 1 grocery order جاری تھا؛ 2 کی حد کے مطابق صرف 1 مزید order کی گنجائش تھی۔ Friends اور Dhaba in پر **30 بیک وقت حقیقی checkout requests** سے **13 نئے orders** بن گئے، 17 حد کے پیغام پر رد ہوئے؛ سب سے طویل response 904ms۔ نتیجہ 14 جاری orders تھا، مجاز حد 2 کے مقابلے میں۔

`enforce_customer_order_limit` پہلے count کرتا ہے مگر اس شناخت/phone کے لیے serialized lock نہیں لیتا۔ Concurrent transactions دوسرے uncommitted inserts نہیں دیکھتے۔ 380 موجودہ client/mocked tests پاس ہونے کے باوجود یہ حقیقی backend race ثابت ہوئی۔ اسے performance success نہ سمجھیں۔

مطلوب server correction: normalized customer phone/account scope پر transaction serialization، lock کے بعد cross-service count، پھر insert؛ 30-request test میں exactly 1 نئی success اور باقی limit rejections۔ Standing database/function freeze کے تحت اس run میں fix نہیں لگایا گیا۔

### 2. Single-rider assignment concurrency محفوظ رہی، pending-food اجازت الگ سوال ہے
13 الگ نئے food orders ایک ہی rider کو بیک وقت manually assign کیے: صرف 1 success، 12 busy-rider rejections؛ readback میں صرف 1 active assignment۔ یہ اس run کی serialized-capacity تصدیق ہے، ہر ممکن race کی ضمانت نہیں۔

اس کامیاب assignment والا food order ابھی `pending` تھا۔ موجودہ guard میں staff/food readiness exception ہے؛ pending order پر manual assignment کی اجازت کا audit درکار ہے۔ اسے خودکار طور پر خرابی/fix یا منظور شدہ نئی پالیسی قرار نہیں دیا گیا۔

### 3. Browser arrival button physical GPS کی تصدیق نہیں
Food اور grocery کے اصل rider UI سے At pickup دبایا؛ browser geolocation نے GPS نہیں دیا، grocery میں «تازہ GPS ضروری ہے» ظاہر ہوا اور stage assigned ہی رہی۔ درست pins کے ساتھ اسی authorized RPC نے arrival کامیاب لکھا۔ لہٰذا server lifecycle کامیاب، مگر UI GPS path end-to-end کامیاب **نہیں**۔ حقیقی Android watcher، foreground camera، route provider اور lock-screen test ابھی غیر آزمودہ ہیں۔ Screenshot/UI failure محفوظ ہے؛ اسے «Reached bug fixed» نہیں کہا گیا۔

## Cleanup اور آخری readback
- صرف اسی run کے 13 زائد QA orders موجودہ `staff_cancel_order` action سے منسوخ کیے؛ 13/13 success۔ کوئی پہلے کا order نہیں بدلا۔
- 2 مکمل QA deliveries اور ان کے مالیاتی audit records کو erase یا reverse نہیں کیا۔ Temporary test identities platform turn-end cleanup کے تابع ہیں؛ raw sessions repository میں نہیں۔
- QA rider کو موجودہ authorized action سے offline کیا۔ Customer UI میں 13 cancelled اور 2 delivered records پڑھے اور mobile screenshot دیکھا۔

## الگ تصدیقی شمار
- خودکار code tests: 81 suites / 380 tests پاس۔ سابق read probe safety: 4 پاس۔ نئے write probe manifest safety tests الگ چلائے گئے؛ یہ live integrity fix نہیں۔
- Browser: signed-in actual checkout readback، rider arrival failure، completed history، final cancelled/delivered readback؛ سرور actions براہِ راست authenticated app client سے بھی آزمائے۔ Checkout UI submit اور swipe delivery interactions کو مکمل UI E2E certification نہیں دی گئی۔
- Backend: actual writes، 30 checkout race، 13 same-rider assignment race، 20 replay race، COD/commission/earning/ledger readbacks؛ rollback simulation نہیں۔

## کیوں maximum تک نہیں گئے؟
اب blocker حقیقی ڈیٹا کا خدشہ یا permission نہیں: پہلے write stage میں **مالی/آرڈر integrity assertion ناکام** ہوئی۔ اس خرابی کے ہوتے ہوئے 20–30 الگ riders یا لامحدود requests بڑھانے سے capacity کا معتبر نتیجہ نہیں ملتا۔ اس run میں **1 rider** کی lifecycle اور **30 concurrent checkout requests** آزمائی گئیں؛ maximum rider capacity نامعلوم ہے۔ اگلا مرحلہ server race correction کے بعد distinct rider/customer identities، 5 → 10 → 20 → 30 rider runs اور صحت/latency/integrity کی شرط پر اضافہ ہے۔ کوئی کام turn کے بعد خودکار جاری نہیں رہتا۔

## دوبارہ جانچ
`tools/verify_checkout_write_race.py` reviewed /tmp manifest، explicit authorization اور موجودہ authenticated session کے ساتھ canonical checkout race دوبارہ چلاتا ہے؛ raw order IDs /tmp output میں ہوتے ہیں، cleanup موجودہ authorized cancellation action سے کریں۔ یہ tool roles، limits یا مالیاتی حفاظتی اصول تبدیل نہیں کرتا۔