# مستقبل مصر — تطبيق أمن المنافذ

تطبيق ويب ثابت (PWA) لمتابعة جنود أمن المنافذ: تسجيل بالاسم الثلاثي ورقم التليفون،
مشاركة موقع بموافقة الجندي، زر «أنا فرد الأمن هنا دلوقت»، لوحة أدمن بخريطة حية
ومربعات حالة (في مكانه / بعيد / قافل اللوكيشين)، إضافة وحذف وتعديل الجنود،
استيراد من Excel، وتنبيهات بإشعار واهتزاز وصوت داخل التطبيق.
مزروع فيه 199 منفذًا بإحداثياتها.

## الملفات
- `index.html` — الصفحة الرئيسية
- `css/style.css` — التنسيق (كحلي وذهبي، عربي RTL)
- `js/config.js` — الإعدادات: كلمة مرور الأدمن + إعدادات Firebase
- `js/outlets-data.js` — بيانات الـ199 منفذ
- `js/store.js` — طبقة البيانات والمزامنة
- `js/app.js` — منطق التطبيق
- `manifest.webmanifest` + `sw.js` + `icons/` — التثبيت كتطبيق (PWA)

## التشغيل محليًا
افتح `index.html` في المتصفح، أو شغّل خادمًا بسيطًا:
`python3 -m http.server 8000` ثم افتح `http://localhost:8000`
(مشاركة الموقع والتثبيت يحتاجان HTTPS أو localhost).

## الرفع على GitHub Pages
1. أنشئ مستودعًا جديدًا على GitHub (مثلًا `soldiers-app`) واجعله Public.
2. ارفع كل ملفات هذا المجلد كما هي (Add file > Upload files، أو git push).
3. من المستودع: Settings > Pages > Branch: `main` والمجلد `/ (root)` ثم Save.
4. بعد دقيقة سيعمل الرابط: `https://<اسم-المستخدم>.github.io/soldiers-app/`
5. ابعت الرابط للجنود؛ عند فتحه تظهر دعوة تثبيت التطبيق.

## ربط Firebase (للمزامنة بين الأجهزة)
بدون Firebase يعمل التطبيق محليًا على نفس الجهاز فقط (localStorage).
للمزامنة الحقيقية بين موبايلات الجنود ولوحة الأدمن:
1. افتح https://console.firebase.google.com وأنشئ مشروعًا (أو استخدم مشروعًا موجودًا).
2. فعّل Firestore Database (Build > Firestore Database > Create database).
3. أضف تطبيق ويب (Project settings > Your apps > Web) وانسخ إعدادات `firebaseConfig`.
4. الصقها في `js/config.js` مكان القيم الفارغة، ثم ارفع الملف المعدّل على GitHub.
5. قواعد Firestore للبداية (Firestore > Rules) — للتجربة فقط، ثم شدّدها لاحقًا:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} { allow read, write: if true; }
  }
}
```
المجموعات التي يستخدمها التطبيق: `soldiers` و`locations` و`checkins` و`alerts`.

## قبل النشر
- غيّر كلمة مرور الأدمن في `js/config.js` (الافتراضية للتجربة).
- التنبيه والتطبيق مقفول يظهر عند فتحه؛ الإشعار الفوري والتطبيق مقفول يحتاج
  Firebase Cloud Messaging وخدمة إرسال، وهو خارج نطاق النسخة الثابتة.
- مشاركة الموقع تحتاج موافقة الجندي وإذن الموقع وإنترنت على موبايله.
