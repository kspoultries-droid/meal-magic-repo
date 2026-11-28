# مرحلہ وار ڈیلیوری جانچ — 2026-11-28

## خلاصہ
380 موجودہ خودکار ٹیسٹ پاس ہوئے۔ 5، 10، 20، 30 اور 50 بیک وقت چھوٹی مجاز reads آزمائی گئیں؛ یہ 50 رائیڈرز یا 50 مکمل ڈیلیوریز کی آزمائش **نہیں** ہے۔ زیادہ سے زیادہ rider/write capacity ابھی نامعلوم ہے؛ پہلے بتائی گئی 100–200 transactions یا 100% الگورتھم تصدیق کے دعوے ناپے ہوئے نتائج نہیں تھے۔

## خودکار ٹیسٹ
- 81 suites، 380 tests، سب پاس؛ rider operations، GPS، native adapter mocks، swipe confirmation، قیمت/وزن، courier، grocery stock/total، wallet receipt اور terminal lifecycle شامل ہیں۔
- یہ tests زیادہ تر client logic اور mocked interfaces جانچتے ہیں؛ اصل database locking، payment gateway، physical GPS یا printer output ثابت نہیں کرتے۔
- محفوظ probe کے اضافی tests order/rider writes، dispatch/accept/complete/money RPCs اور نامعلوم POSTs کی ممانعت جانچتے ہیں۔

## محدود concurrent reads
ایک authenticated شناخت سے ہر سطح پر 2 batches؛ ہر request صرف 1 ID تک، اصل production backend کے 5 مجاز tables سے۔ زیادہ بوجھ بنانے کے لیے نئے صارف، order، payment یا rider presence نہیں بنائے گئے۔

| بیک وقت reads | requests | errors | p50 ms | p95 ms | max ms |
|---|---|---|---|---|---|
| 5 | 10 | 0 | 279 | 286 | 286 |
| 10 | 20 | 0 | 290 | 763 | 763 |
| 20 | 40 | 0 | 299 | 747 | 752 |
| 30 | 60 | 0 | 323 | 747 | 891 |
| 50 | 100 | 0 | 369 | 767 | 775 |

اس تصدیقی run میں 230 reads، 0 failures؛ پہلے exploratory run میں بھی 230 reads پر 0 failures تھے۔ Browser/network اور sandbox latency بھی اوقات میں شامل ہیں؛ یہ database execution times نہیں۔ 50 محفوظ probe کی حد ہے، server کی maximum capacity نہیں۔ طویل sustained test، 50 الگ JWT sessions، GPS writes، realtime subscription fanout، concurrent offer acceptance اور settlement writes نہیں آزمائے گئے۔

## براؤزر جانچ
- 411×709 موبائل اور 1280×1800 desktop پر authenticated account orders، admin، restaurant dashboard، rider dashboard اور wallet کھلے۔ Screenshot inspection مکمل؛ runtime page errors 0۔
- اصل restaurant order کے Bill button سے رسید کھولی، iframe میں رقم/اشیا پڑھیں، browser print request دیکھی؛ actual OS/printer invocation کو spy سے روکا گیا۔ رقم یا order status نہیں بدلا۔
- اصل مجاز جاری food order پر delivery-route endpoint نے HTTP 200 کے ساتھ `stale_gps` اور 0 route coordinates دیے؛ route نہ آنے کی یہ وجہ موجودہ run میں ثابت ہوئی، سابق screenshot کے لیے واحد حتمی وجہ نہیں۔ تازہ GPS کے ساتھ provider route success ابھی آزمودہ نہیں۔
- اصل order سے 384 اور 576 dots کی PNG رسیدیں بنیں؛ دونوں کی height 447 تھی۔ یہ 58mm/80mm software raster sizes ہیں؛ Bluetooth pairing، کاغذ پر output، cutter، Urdu clipping یا printer command acceptance ثابت نہیں۔
- پہلے exploratory run نے تمام POSTs روکے، اس لیے admin/rider roles ظاہر نہ ہوئے؛ read-only role RPC allowlist کے بعد صحیح authorized pages آئے۔ اس ابتدائی نتیجے کو permission bug نہیں سمجھا گیا۔ حتمی run میں 17 غیر منظور شدہ requests safety guard نے روکے؛ انہیں production errors نہ سمجھیں۔

## backend read-only آڈٹ
- موجودہ 3 rider records، 3 available flags؛ اس کا مطلب GPS تازہ یا 3 قابلِ dispatch riders نہیں۔ live flags تبدیل نہیں کیے۔
- اس وقت duplicate unexpired rider offers 0 اور ایک rider کے متعدد کھلے food/grocery orders 0؛ یہ snapshot ہے، race-condition stress proof نہیں۔
- 2 food orders 24 گھنٹے سے زیادہ پرانے، `delivering` مگر delivery_stage `assigned` ہیں؛ 1 پرانا grocery pending order بھی موجود۔ `delivering` یہاں restaurant food-ready status ہو سکتا ہے؛ physical pickup الگ stage ہے۔ خودکار expiry/authorized resolution کا مسئلہ باقی ہے۔
- live functions میں per-rider advisory locking، order row locking، conditional assignment، 45-second offers، 3 distinct-rider attempts، city/weight/COD checks موجود۔ ان کا حقیقی concurrent acceptance test نہیں ہوا۔
- arrival پر persisted destination سے 150m شرط، food pickup کے لیے arrived_pickup اور food `delivering`، completion کے لیے pickup/arrival اور exact COD شرط موجود؛ photo upload خود pickup transition نہیں ہے۔
- دستیاب setting میں rider cash limit Rs 100000 ہے؛ function fallback Rs 20000۔ پہلے بیان کردہ Rs 5000/10000 فرضی مثالیں تھیں، اصل policy نہیں۔ کوئی رقم یا حد نہیں بدلی۔
- موجودہ ledger کے 43 transaction/currency groups میں debit-credit imbalance 0؛ unknown directions 0۔ cash journal میں collected 21 مثبت entries اور remitted 3 منفی entries ملیں؛ منفی remittance بذاتِ خود خرابی نہیں۔ یہ snapshot audit ہے، نئے order سے vendor settlement end-to-end verification نہیں۔
- database health ابتدا میں memory 38%، connections 26/90؛ بعد میں 45%، 51/90، pool clients واپس 1/400؛ recent exhaustion flag نہیں۔ یہ مشترک ماحول کی snapshots ہیں، تبدیلی صرف اس test سے منسوب نہیں۔ rollback cumulative counter 676216 سے 676228 ہوا؛ اس سے test failures اخذ نہیں کیے جا سکتے۔
- migration history inspection اب بھی `too many migration revisions to establish a unique applied history` پر رکی؛ banner trigger اب بھی restaurant پر category field پڑھنے والا compound condition رکھتا ہے۔ کوئی DB/RLS/function repair یا alternative SQL write نہیں ہوا۔

## باقی ترتیب اور blockers
1. **EXTERNAL DEPENDENCY PENDING:** isolated test backend + کم از کم 30 الگ rider identities اور test shops/customers؛ موجودہ backend preview/published میں مشترک ہے، migration freeze برقرار ہے۔ اس کے بغیر محفوظ full write-load run مکمل نہیں کیا جا سکتا۔
2. **DEVELOP NOW (isolated environment ملنے پر):** 5→10→20→30→50 concurrent rider/food/grocery runs، پھر صحت/latency/error rate دیکھ کر مزید اضافہ؛ measured limit پر رکیں، live app کو maximum تک نہ دھکیلیں۔
3. offer/accept races، duplicates/replay، expiry/retry، offline/suspended/busy/wrong-city/overweight/cash-limit، pickup/arrival، COD، cancellation/stock restoration، returns/remittance/vendor settlement کو حقیقی authorized RPCs اور readback سے آزمائیں۔
4. **EXTERNAL DEPENDENCY PENDING:** حقیقی Android فون، بند ایپ/lock screen، background GPS، کمزور انٹرنیٹ اور native camera؛ simulation ان کی جگہ نہیں۔
5. **EXTERNAL DEPENDENCY PENDING:** 58mm اور 80mm thermal printers + Android RawBT pairing؛ اردو/لمبے نام/cutter/دوبارہ پرنٹ کو کاغذ پر جانچیں۔ Restaurant میں automatic setting ابھی صرف receipt preview کھولتی ہے، unattended printing نہیں۔
6. **READY FOR ACTIVATION:** محفوظ read-only probe دوبارہ چلایا جا سکتا ہے؛ مکمل commercial delivery certification نہیں دی گئی۔

## دوبارہ چلانا
Project root سے `lovable auth-session --json --self`، پھر `python3 tools/verify_delivery_read_load.py`۔ نتیجے/screenshot `/tmp/browser/delivery-verification` میں؛ tokens، emails، raw order IDs رپورٹ میں نہیں لکھے جاتے۔ `python3 -m unittest discover -s tools -p 'test_delivery_probe_safety.py'` safety tests چلاتا ہے۔