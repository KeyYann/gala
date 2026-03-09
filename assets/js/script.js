import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
    import { getStorage, ref as storageRef, getDownloadURL } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-storage.js";

    // Firebase config
    const firebaseConfig = {
      apiKey: "AIzaSyAMGd3tFMcVt1WujbbO4J22U08EPPWGAB8",
      authDomain: "gala-4d341.firebaseapp.com",
      projectId: "gala-4d341",
      storageBucket: "gala-4d341.firebasestorage.app",
      messagingSenderId: "571341006543",
      appId: "1:571341006543:web:d2a4bf0ee0070a39b1b9ba",
      measurementId: "G-7GGBY7C35S"
    };

    const app = initializeApp(firebaseConfig);
    const storage = getStorage(app);

    const downloadBtn = document.getElementById("downloadBtn");
    
    async function setApkDownload() {
      try {
        const apkRef = storageRef(storage, "GALA.apk");
        const url = await getDownloadURL(apkRef);
        downloadBtn.href = url;
        downloadBtn.textContent = "Download APK";
      } catch (error) {
        console.error("Error fetching APK:", error);
        downloadBtn.textContent = "APK not available";
        downloadBtn.style.backgroundColor = "#999";
        downloadBtn.style.cursor = "not-allowed";
      }
    }

    setApkDownload();