# ترتیب وار جانچ: آرڈر حد کی اصلاح

## اس مرحلے میں کیا ہوا
- صارف کی آزمائشی ڈیٹا پر مجاز write testing کی اجازت برقرار ہے؛ اصل ڈیٹا کا خدشہ اس کام کی رکاوٹ نہیں۔
- موجودہ `enforce_customer_order_limit` کی اصل server definition پڑھی: local food/grocery حد 2، بازار حد 10، account یا مشترک normalized phone سے count، مگر serialization نہیں۔
- account پھر phone پر transaction advisory locks کی اصلاح تیار کی؛ موجودہ authorization، status exclusions اور شمار کی شرائط برقرار رکھی گئیں۔ قیمت/اسٹاک/مالی snapshot یا rider permission نہیں بدلی۔
- مجاز migration tool سے اصلاح لگانے کی کوشش ہوئی؛ `0113_snapshot.json` اور `0114_snapshot.json` collision پر SQL چلنے سے پہلے ناکام ہوئی۔ دوبارہ server readback میں serialization اب بھی false ہے۔ کوئی متبادل SQL راستہ استعمال نہیں ہوا۔
- مجوزہ SQL `docs/pending-sql/serialize_customer_active_order_limit.sql` میں **غیر لاگو** حالت میں ہے؛ migration history درست ہونے کے بعد صرف مجاز migration tool سے لگے گی۔

## الگ مقامی PostgreSQL پر حقیقی concurrent transactions
یہ hosted EasyLife checkout نہیں؛ `/tmp` میں الگ عارضی PostgreSQL 17، کم سے کم fixture tables اور وہی تیار trigger function استعمال ہوا۔ TCP بند، الگ socket، کوئی hosted credentials نہیں۔ اختتام پر cluster بند اور حذف کیا گیا۔

6 ٹیسٹس، ہر ٹیسٹ میں 30 concurrent inserts:
1. 1 grocery جاری، local گنجائش 1: صرف 1 food insert کامیاب، مجموعی active rows 2۔
2. 2 accounts کا ایک ہی phone: مشترک گنجائش 1 پر صرف 1 insert۔
3. 9 بازار packages پہلے سے: صرف 1 اضافی insert، مجموعی packages 10۔
4. delivered/cancelled/rejected/completed/refunded/returned_to_store ریکارڈ local گنجائش نہیں کھاتے۔
5. 2 مختلف phones: ہر شناخت کی اپنی 2 گنجائش؛ مجموعی 4 کامیاب inserts۔
6. locks ہٹا کر اصل function دوبارہ چلایا: 1 گنجائش پر 1 سے زیادہ inserts، یعنی regression اصل خرابی پہچانتا ہے۔

یہ trigger-level isolation کی تصدیق ہے؛ مکمل production schema، RPC authorization، hosted checkout/stock locking یا rider capacity کی تصدیق نہیں۔ مرکزی سرور میں fix ابھی نہیں لگا۔

## خودکار اور browser جانچ الگ
- موجودہ frontend regressions: 81 suites، 380 tests پاس۔
- write/read probe safety: 18 tests پاس؛ probe اب reviewed remaining slots لازم لیتا ہے، 13 successes/1 slot، نامکمل evidence، unrelated errors، missing/duplicate IDs پر fail ہوتا ہے۔
- الگ مقامی PostgreSQL: 6 tests پاس، 180 concurrent insert attempts، hosted requests صفر۔
- مجاز موجودہ اکاؤنٹ میں موبائل actual orders فہرست پڑھی، پھر موبائل اور ڈیسک ٹاپ دونوں پر موجودہ food order کی canonical tracking کھولی؛ item Rs 440 + delivery Rs 80 = Rs 520 اور COD نظر آئے، کوئی page exception نہیں۔ یہ readback ہے، checkout write یا delivery UI certification نہیں۔
- preview build: build OK۔

دوبارہ مقامی regression اور safety tests:
```sh
nix shell nixpkgs#postgresql -c python3 -m unittest discover -s tools -p 'test_*.py' -v
```

## باقی کام اور واضح رکاوٹ
1. **مرکزی اصلاح اور hosted race retest:** migration-history collision؛ موجودہ server ابھی vulnerable ہے۔ 1 باقی slot کے ساتھ 30 canonical checkout requests، exactly 1 success، persisted cross-service readback اور مجاز cancellation cleanup لازم ہیں۔
2. **5 → 10 → 20 → 30 الگ riders:** پہلی integrity خرابی کے ہوتے ہوئے load بڑھانا معتبر نہیں؛ hosted correction پاس ہونے تک مؤخر۔ پہلے کی 50 parallel reads یا اس مقامی 180 inserts کو riders/capacity نہ سمجھیں۔
3. **اصل camera/GPS، بند app push اور thermal paper output:** فزیکل Android/پرنٹر درکار؛ browser یا local database اس کی جگہ نہیں۔
4. **پہلے کے 4 security findings، banner trigger اور terminal-state server protection:** migration blocker برقرار؛ اس run میں کوئی finding fixed/ignored، banner record، order، rider، stock یا money تبدیل نہیں ہوا۔

کوئی کام اس جواب کے بعد خودکار جاری نہیں ہوگا؛ تمام blocked کام roadmap میں واضح ہیں۔