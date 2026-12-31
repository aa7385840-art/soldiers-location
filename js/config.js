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
    apiKey: "AIzaSyDwHa5dePQx2fTpT4ZPrHlH-QL0zPF1WPM",
    authDomain: "soldiers-location.firebaseapp.com",
    projectId: "soldiers-location",
    storageBucket: "soldiers-location.firebasestorage.app",
    messagingSenderId: "394014025952",
    appId: "1:394014025952:web:6ee591d0bcf6b02cd60885"
  }
};
