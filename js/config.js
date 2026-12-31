// ===== إعدادات التطبيق — عدّل هنا فقط =====
window.APP_CONFIG = {
  // كلمة مرور لوحة الأدمن — غيّرها قبل النشر
  adminPassword: "12345678",

  // نصف قطر اعتبار الجندي "في مكانه" بالمتر
  inPlaceRadiusMeters: 300,

  // بعد كم دقيقة بدون تحديث موقع يعتبر "قافل اللوكيشين"
  staleMinutes: 5,

  // ===== إعدادات Firebase (للمزامنة بين الأجهزة) =====
  // املأها من Firebase Console > Project settings > Your apps > Web app
  // لو سيبتها فاضية التطبيق يشتغل محليًا على نفس الجهاز بـlocalStorage
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: ""
  }
};
