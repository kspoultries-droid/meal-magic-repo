# Food menu forms
- Add and edit share MenuBasicFields, retaining custom category values and existing variants/options; bakery is served through the food menu rather than a new inventory module.
- Frontend validation never replaces server price/ownership checks; save failures retain the draft and block duplicate submissions.- Menu `+` adds in one tap unless the dish has several sizes or options (quickAddLine); hours sit in the restaurant info dialog, shown on page only when closed.
- Dish photo library: fixed CDN sample photos (src/lib/dishPhotoLibrary.ts), labelled as samples; owner uploads stay available and no schema is involved.
- Option draft prices use null for unfinished rows and explicit 0 for free choices; preserve legacy zeros on save and display so paid upgrades never erase free options.
