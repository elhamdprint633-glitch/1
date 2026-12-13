# بناء مثبت Windows

## المتطلبات على جهاز البناء

1. Windows 10/11 x64.
2. Node.js LTS وnpm.
3. Rust 1.85 أو أحدث وCargo.
4. Visual Studio Build Tools مع Desktop development with C++.
5. Microsoft WebView2 Runtime (مثبت غالبًا على Windows 11).
6. لا حاجة إلى Electron أو متصفح خارجي لتشغيل الناتج.

## الخطوات

```powershell
git clone <your-repository-url>
cd alhamd-print-erp
npm ci
npm run check
npm test
npm run tauri build
```

الناتج المتوقع بعد نجاح Tauri:

- `src-tauri/target/release/alhamd-print-erp.exe`
- `src-tauri/target/release/bundle/nsis/`
- `src-tauri/target/release/bundle/msi/`

ثبّت الناتج على جهاز اختبار Windows، ثم نفّذ قائمة القبول في `docs/TESTING.md` قبل التوزيع.

## مسار البيانات

ينشئ التطبيق قاعدة SQLite داخل مجلد بيانات التطبيق التابع لـ Tauri، وليس داخل مجلد التثبيت. لا تحذف هذا المجلد عند التحديث. استخدم مركز النسخ الاحتياطي قبل الاستعادة أو إعادة الضبط.

## لماذا لا يوجد Installer في هذا المستودع الآن؟

بيئة التنفيذ الحالية Linux وتحتوي Rust 1.63/Cargo 1.65، بينما اعتماديات Tauri الحديثة تحتاج toolchain أحدث. لا يمكن تقديم ملف Windows Installer حقيقي من هذه البيئة دون Windows build host أو CI مناسب. أوامر البناء أعلاه هي المسار الفعلي لتوليده؛ لم يتم وضع ملف بامتداد مثبت وهمي.

## CI مقترح

استخدم `windows-latest` في GitHub Actions مع `dtolnay/rust-toolchain@stable` و`tauri-apps/tauri-action`. احفظ المثبت كـ Artifact، وشغّل `npm run check` و`npm test` و`npm run build` قبل خطوة Tauri.
