// =====================
// Firebase SDK Imports
// =====================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";
import {
  getStorage, 
  ref as storageRef, 
  uploadBytes, 
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-storage.js";
import { addDoc } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// =====================
// Firebase Initialization
// =====================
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
const db = getFirestore(app);
const auth = getAuth(app);

// Secondary App for Admin Registration
const secondaryApp = initializeApp(firebaseConfig, "Secondary");
const secondaryAuth = getAuth(secondaryApp);

// ============================
// ADMIN LOGIN HANDLER
// ============================
const adminLoginForm = document.querySelector(".login-form");

if (adminLoginForm) {
  adminLoginForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = adminLoginForm.email.value.trim();
    const password = adminLoginForm.password.value.trim();

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // 1. Check if email is verified
      if (!user.emailVerified) {
        alert("Please verify your email before logging in.");
        await signOut(auth);
        return;
      }

      // 2. Fetch admin data from Firestore
      const docRef = doc(db, "admins", user.uid);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        alert("Access denied: Not a registered admin.");
        await signOut(auth);
        return;
      }

      const data = docSnap.data();

      // 3. Handle account status
      if (data.account_status === "Disabled") {
        alert("Your account is currently disabled.");
        await signOut(auth);
        return;
      }

      if (data.account_status === "Pending") {
        alert("Your account is still pending approval by the super admin.");
        await signOut(auth);
        return;
      }

      // 4. Approved — allow access
      localStorage.setItem("adminMunicipality", data.municipality);
      window.location.href = "index.html";

    } catch (error) {
      console.error("Login Error:", error);

      if (error.code === "auth/invalid-login-credentials") {
        alert("Invalid email or password. Please try again.");
      } else {
        alert("An unexpected error occurred. Please try again later.");
      }
    }
  });
}

// ============================
// Populate Municipalities
// ============================
async function loadMunicipalities() {
  const select = document.getElementById("role");
  try {
    const snapshot = await getDocs(collection(db, "municipalities"));
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      const option = document.createElement("option");
      option.value = docSnap.id;
      option.textContent = data.name;
      option.dataset.name = data.name;
      select.appendChild(option);
    });
  } catch (err) {
    console.error("Error loading municipalities:", err);
  }
}

// Call when the page loads
document.addEventListener("DOMContentLoaded", loadMunicipalities);

// ============================
// Admin Registration Handler
// ============================
const registerForm = document.getElementById("adminRegisterForm");

if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Get form field values
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    const confirmPassword = document.getElementById("confirmPassword").value.trim();
    const firstName = document.getElementById("firstName").value.trim();
    const lastName = document.getElementById("lastName").value.trim();
    const middleInitial = document.getElementById("middleInitial").value.trim();

    // Get selected municipality
    const select = document.getElementById("role");
    const selectedOption = select.options[select.selectedIndex];
    const municipalityId = selectedOption.value;
    const municipalityName = selectedOption.dataset.name;

    // Basic form validation
    if (!email || !password || !confirmPassword || !firstName || !lastName || !municipalityId) {
      alert("Please fill in all required fields.");
      return;
    }

    if (password !== confirmPassword) {
      alert("Passwords do not match.");
      return;
    }

    try {
      // Create user with secondary app
      await createUserWithEmailAndPassword(secondaryAuth, email, password);

      // Sign in to ensure session for sending verification
      const loginResult = await signInWithEmailAndPassword(secondaryAuth, email, password);
      const user = loginResult.user;

      // Send email verification
      await sendEmailVerification(user);

      // Write admin record to Firestore
      const adminId = `ADM-${Date.now()}`;
      await setDoc(doc(db, "admins", user.uid), {
        id: adminId,
        email,
        first_name: firstName,
        last_name: lastName,
        middle_initial: middleInitial,
        municipality: municipalityName,
        account_status: "Pending",
        created_at: serverTimestamp()
      });

      // Clean up and redirect
      alert("Registration successful! Please verify your email. Your request is pending Super Admin approval.");

      await signOut(secondaryAuth);
      window.location.href = "login.html";

    } catch (error) {
      console.error("Registration Error:", error);
      alert("Registration failed: " + error.message);
    }
  });
}

// =====================
// Logout Button
// =====================
const logoutBtn = document.querySelector(".logout-btn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      await signOut(auth);
      window.location.href = "login.html";
    } catch (err) {
      console.error("Logout error:", err);
    }
  });
}

// =====================
// Display Admin Info in Header
// =====================
const nameEl = document.querySelector(".profile-name") || null;
const emailEl = document.getElementById("adminEmail") || null;

onAuthStateChanged(auth, async (user) => {
  const currentPage = window.location.pathname.split("/").pop();

  // Allow public access to login, registration, and reset password pages
  const publicPages = ["login.html", "admin-register.html", "auth-reset-password.html"];
  if (!user && !publicPages.includes(currentPage)) {
    window.location.href = "login.html";
    return;
  }

  // If no user and we're on login page
  if (!user) return;

  try {
    const adminRef = doc(db, "admins", user.uid);
    const adminSnap = await getDoc(adminRef);

    if (!adminSnap.exists()) {
      alert("Unauthorized access.");
      await signOut(auth);
      window.location.href = "login.html";
      return;
    }

    const data = adminSnap.data();
    const middleInitial = data.middle_initial ? `${data.middle_initial}.` : "";
    const fullName = `${data.first_name} ${middleInitial} ${data.last_name}`.trim();

    if (nameEl) nameEl.textContent = fullName;
    if (emailEl) {
      emailEl.textContent = user.email;
      emailEl.classList.remove("loading");
    }

  } catch (err) {
    console.error("Failed to load admin profile:", err);
    if (emailEl) emailEl.textContent = "Error loading email";
  }
});

// ============================
// MANAGE SITE
// ============================
const adminSitesTableBody = document.getElementById("adminSitesTableBody");
let currentSort = { column: 'site_name', direction: 'asc' };
let relevantSites = [];

async function getTotalReviewsForSite(siteId) {
  const reviewsSnap = await getDocs(collection(db, "sites", siteId, "reviews"));
  return reviewsSnap.size;
}

async function getTotalViewsForSite(siteId) {
  const viewsSnap = await getDocs(collection(db, "sites", siteId, "views"));
  return viewsSnap.size;
}

if (adminSitesTableBody) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) return;

    try {
      const adminDocSnap = await getDoc(doc(db, "admins", user.uid));
      if (!adminDocSnap.exists()) throw new Error("Admin record not found");

      const adminData = adminDocSnap.data();
      const adminMunicipality = adminData.municipality;

      const sitesSnapshot = await getDocs(collection(db, "sites"));
      const tempSites = [];

      for (const docSnap of sitesSnapshot.docs) {
        const siteData = docSnap.data();
        if (siteData.municipality !== adminMunicipality || siteData.status === "Pending") continue;

        const siteId = docSnap.id;
        const viewsCount = await getTotalViewsForSite(siteId);
        const bookmarksCount = siteData.bookmark_count || 0;
        const reviewsCount = await getTotalReviewsForSite(siteId);

        tempSites.push({
          id: siteId,
          ...siteData,
          views: viewsCount,
          bookmarks: bookmarksCount,
          reviews: reviewsCount
        });
      }

      relevantSites = tempSites;

      if (relevantSites.length === 0) {
        adminSitesTableBody.innerHTML = `
          <tr>
            <td colspan="7" class="text-center py-6 text-gray-500 italic">
              No approved sites available in your municipality.
            </td>
          </tr>
        `;
        return;
      }

      renderTable();
      setupSortingHeaders();

    } catch (err) {
      console.error("Error loading admin-managed sites:", err);
      adminSitesTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center text-red-500 py-6">
            Failed to load site data.
          </td>
        </tr>
      `;
    }
  });
}

function renderTable() {
  relevantSites.sort((a, b) => {
    let valA, valB;
    switch (currentSort.column) {
      case 'site_name':
        valA = a.site_name?.toLowerCase() || '';
        valB = b.site_name?.toLowerCase() || '';
        break;
      case 'reviews':
        valA = a.reviews || 0;
        valB = b.reviews || 0;
        break;
      case 'status':
        valA = a.status?.toLowerCase() || '';
        valB = b.status?.toLowerCase() || '';
        break;
      case 'bookmarks':
        valA = a.bookmarks || 0;
        valB = b.bookmarks || 0;
        break;
      case 'views':
        valA = a.views || 0;
        valB = b.views || 0;
        break;
      default:
        valA = '';
        valB = '';
    }
    if (valA < valB) return currentSort.direction === 'asc' ? -1 : 1;
    if (valA > valB) return currentSort.direction === 'asc' ? 1 : -1;
    return 0;
  });

  adminSitesTableBody.innerHTML = relevantSites.map(site => `
    <tr class="border-b hover:bg-gray-50">
      <td class="py-2 px-3"><i class="fas fa-map-marker-alt text-gray-600 mr-2"></i>${site.site_name}</td>
      <td class="py-2 px-3">
        ${site.reviews && site.reviews > 0
          ? `<a href="feedback.html?siteId=${site.id}" class="text-green-600 hover:underline cursor-pointer">
              ${site.reviews}
            </a>`
          : `<span class="text-gray-400">${site.reviews || 0}</span>`
        }
      </td>
      <td class="py-2 px-3">
        <span class="px-3 py-1 rounded-full text-sm font-semibold
          ${site.status === "Active" ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}">
          ${site.status.toLowerCase()}
        </span>
      </td>
      <td class="py-2 px-3">${site.bookmarks}</td>
      <td class="py-2 px-3">${site.views}</td>
      <td class="py-2 px-3">${site.updated_at?.toDate().toLocaleString() || "—"}</td>
      <td class="py-2 px-3 flex gap-2">
        <button onclick="editSite('${site.id}')" class="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm flex items-center gap-1">
          <i class="fas fa-edit"></i> Edit
        </button>
        <button onclick="toggleStatus('${site.id}', '${site.status}')" class="${site.status === "Active" ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'} text-white px-3 py-1 rounded text-sm flex items-center gap-1">
          <i class="fas fa-sync-alt"></i> ${site.status === "Active" ? "Deactivate" : "Activate"}
        </button>
      </td>
    </tr>
  `).join("");

  updateSortArrows();
}

window.toggleStatus = async function(siteId, currentStatus) {
  const newStatus = currentStatus === "Active" ? "Inactive" : "Active";
  try {
    await updateDoc(doc(db, "sites", siteId), { status: newStatus });
    await addLog("toggle_status", siteId, { new_status: newStatus });
    const siteIndex = relevantSites.findIndex(site => site.id === siteId);
    if (siteIndex !== -1) relevantSites[siteIndex].status = newStatus;
    renderTable();
    showToast(`Site status updated to ${newStatus}`);
  } catch (err) {
    console.error("Status update error:", err);
    showToast("Failed to update status", 'error');
  }
};

// Simple toast notification
function showToast(message, type='success') {
  const toast = document.createElement('div');
  toast.textContent = message;
  toast.className = `fixed bottom-5 right-5 px-4 py-2 rounded shadow text-white ${type==='success' ? 'bg-green-500' : 'bg-red-500'}`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

function setupSortingHeaders() {
  const headers = {
    'site_name': document.querySelector('th:nth-child(1)'),
    'reviews': document.querySelector('th:nth-child(2)'),
    'status': document.querySelector('th:nth-child(3)'),
    'bookmarks': document.querySelector('th:nth-child(4)'),
    'views': document.querySelector('th:nth-child(5)')
  };

  Object.entries(headers).forEach(([column, th]) => {
    th.style.cursor = 'pointer';
    th.addEventListener('click', () => toggleSort(column));
  });
}

function toggleSort(column) {
  if (currentSort.column === column) {
    currentSort.direction = currentSort.direction === 'asc' ? 'desc' : 'asc';
  } else {
    currentSort.column = column;
    currentSort.direction = 'asc';
  }
  renderTable();
}

function updateSortArrows() {
  const headers = {
    'site_name': document.querySelector('th:nth-child(1)'),
    'reviews': document.querySelector('th:nth-child(2)'),
    'status': document.querySelector('th:nth-child(3)'),
    'bookmarks': document.querySelector('th:nth-child(4)'),
    'views': document.querySelector('th:nth-child(5)')
  };

  Object.entries(headers).forEach(([column, th]) => {
    const arrow = currentSort.column === column ? (currentSort.direction === 'asc' ? ' ▲' : ' ▼') : '';
    let titleText = column.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
    th.innerHTML = titleText + arrow;
  });
}

window.toggleActionsMenu = function (button) {
  document.querySelectorAll('.actions-menu').forEach(menu => menu.classList.add('hidden'));
  const menu = button.nextElementSibling;
  if (menu) menu.classList.toggle('hidden');
};

window.editSite = function (siteId) {
  localStorage.setItem("siteId", siteId);
  window.location.href = `edit-site.html?siteId=${siteId}`;
};

window.toggleStatus = async function (siteId, currentStatus) {
  const newStatus = currentStatus === "Active" ? "Inactive" : "Active";
  try {
    await updateDoc(doc(db, "sites", siteId), { status: newStatus });
    await addLog("toggle_status", siteId, { new_status: newStatus });
    const siteIndex = relevantSites.findIndex(site => site.id === siteId);
    if (siteIndex !== -1) relevantSites[siteIndex].status = newStatus;
    renderTable();
  } catch (err) {
    console.error("Status update error:", err);
    alert("Failed to update status.");
  }
};

document.addEventListener("click", (e) => {
  if (!e.target.closest('.action-btn') && !e.target.closest('.actions-menu')) {
    document.querySelectorAll('.actions-menu').forEach(menu => menu.classList.add('hidden'));
  }
});

const siteSearchInput = document.getElementById("siteSearch");

if (siteSearchInput) {
  siteSearchInput.addEventListener("input", () => {
    const query = siteSearchInput.value.toLowerCase().trim();

    if (!query) {
      renderTable(); // restore all rows
      return;
    }

    const filteredSites = relevantSites.filter(site =>
      site.site_name.toLowerCase().startsWith(query)
    );

    if (filteredSites.length === 0) {
      adminSitesTableBody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-6 text-gray-400 italic">
            No matching sites found.
          </td>
        </tr>
      `;
      return;
    }

    adminSitesTableBody.innerHTML = filteredSites.map(site => `
      <tr class="border-b hover:bg-gray-50">
        <td class="py-2 px-3"><i class="fas fa-map-marker-alt text-gray-600 mr-2"></i>${site.site_name}</td>
        <td class="py-2 px-3">${site.municipality}</td>
        <td class="py-2 px-3">
          <span class="px-3 py-1 rounded-full text-sm font-semibold
            ${site.status === "Active" ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}">
            ${site.status.toLowerCase()}
          </span>
        </td>
        <td class="py-2 px-3">${site.bookmarks || 0}</td>
        <td class="py-2 px-3">${site.views || 0}</td>
        <td class="py-2 px-3">${site.updated_at?.toDate().toLocaleString() || "—"}</td>
        <td class="py-2 px-3 flex gap-2">
          <button onclick="editSite('${site.id}')" class="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700 text-sm flex items-center gap-1">
            <i class="fas fa-edit"></i> Edit
          </button>
          <button onclick="toggleStatus('${site.id}', '${site.status}')" class="${site.status === "Active" ? 'bg-red-500 hover:bg-red-600' : 'bg-green-500 hover:bg-green-600'} text-white px-3 py-1 rounded text-sm flex items-center gap-1">
            <i class="fas fa-sync-alt"></i> ${site.status === "Active" ? "Deactivate" : "Activate"}
          </button>
        </td>
      </tr>
    `).join("");
  });
}

// ============================
// ADMIN PROFILE UPDATE HANDLER
// ============================

const editProfileForm = document.getElementById("editProfileForm");

if (editProfileForm) {
  const firstNameEl = document.getElementById("firstName");
  const lastNameEl = document.getElementById("lastName");
  const middleInitialEl = document.getElementById("middleInitial");
  const emailEl = document.getElementById("email");
  const muniEl = document.getElementById("municipality");
  const passwordEl = document.getElementById("password");
  const confirmPasswordEl = document.getElementById("confirmPassword");
  const statusMsg = document.getElementById("updateStatus");

  onAuthStateChanged(auth, async (user) => {
    if (!user) return (window.location.href = "login.html");

    try {
      const adminRef = doc(db, "admins", user.uid);
      const adminSnap = await getDoc(adminRef);
      if (!adminSnap.exists()) throw new Error("Admin not found.");

      const data = adminSnap.data();

      // Populate fields
      firstNameEl.value = data.first_name || "";
      lastNameEl.value = data.last_name || "";
      middleInitialEl.value = data.middle_initial || "";
      emailEl.value = user.email;
      muniEl.value = data.municipality || "";
    } catch (err) {
      console.error("Error loading profile:", err);
      statusMsg.textContent = "Failed to load profile.";
      statusMsg.classList.add("text-red-600");
    }
  });

  editProfileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return;

    const firstName = firstNameEl.value.trim();
    const lastName = lastNameEl.value.trim();
    const middleInitial = middleInitialEl.value.trim();
    const newPassword = passwordEl.value.trim();
    const confirmPassword = confirmPasswordEl.value.trim();

    // Basic validation
    if (!firstName || !lastName) {
      statusMsg.textContent = "First and Last Name are required.";
      statusMsg.classList.add("text-red-600");
      return;
    }

    if ((newPassword || confirmPassword) && newPassword !== confirmPassword) {
      statusMsg.textContent = "Passwords do not match.";
      statusMsg.classList.add("text-red-600");
      return;
    }

    try {
      // Update Firestore profile details
      await updateDoc(doc(db, "admins", user.uid), {
        first_name: firstName,
        last_name: lastName,
        middle_initial: middleInitial,
      });

      // Optional: Password change
      if (newPassword && newPassword === confirmPassword) {
        const currentPassword = prompt("Please enter your current password to confirm password change:");
        if (!currentPassword) {
          statusMsg.textContent = "Password update cancelled.";
          statusMsg.classList.add("text-gray-600");
          return;
        }

        const credential = EmailAuthProvider.credential(user.email, currentPassword);
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, newPassword);
      }

      // Success message
      statusMsg.textContent = "Profile updated successfully.";
      statusMsg.classList.remove("text-red-600");
      statusMsg.classList.add("text-green-600");

      passwordEl.value = "";
      confirmPasswordEl.value = "";

      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err) {
      console.error("Update failed:", err);
      let message = "Failed to update profile.";

      if (err.code === "auth/requires-recent-login") {
        message = "Please re-login before changing your password.";
      } else if (err.code === "auth/wrong-password") {
        message = "Incorrect current password.";
      }

      statusMsg.textContent = message;
      statusMsg.classList.remove("text-green-600");
      statusMsg.classList.add("text-red-600");
    }
  });
}

// ============================
// ADMIN LOGS
// ============================
async function addLog(action, siteId, details = {}) {
  const user = auth.currentUser;
  if (!user) return;

  try {
    // Get site name directly from Firestore
    let siteName = "";
    if (siteId) {
      const siteDoc = await getDoc(doc(db, "sites", siteId));
      if (siteDoc.exists()) {
        siteName = siteDoc.data().site_name || "";
      }
    }

    await addDoc(collection(db, "logs"), {
      action,                
      site_id: siteId,
      site_name: siteName,
      admin_id: user.uid,
      admin_email: user.email,
      municipality: details.municipality || "", 
      timestamp: serverTimestamp(),
      details,               
    });

    console.log(`✅ Log recorded: ${action} for site ${siteName || siteId}`);
  } catch (err) {
    console.error("⚠️ Failed to write log:", err);
  }
}

// ============================
// ADD SITE
// ============================
const addSiteForm = document.getElementById("addSiteForm");
const storage = getStorage(app);
let selectedImages = [];
let selectedCategory = ""; // single category only
let selectedVirtualTourImages = [];

// Global hotspots array (populated by virtual-tour.js)
window.virtualTourHotspots = [];

// Handle site image selection
document.getElementById("siteImages")?.addEventListener("change", (e) => {
  selectedImages = Array.from(e.target.files);
});

// Handle virtual tour image selection
document.getElementById("virtualTourImages")?.addEventListener("change", (e) => {
  selectedVirtualTourImages = Array.from(e.target.files);

  const preview = document.getElementById("virtualTourContainer");
  const wrapper = document.getElementById("virtualTourPreview");
  if (preview) preview.innerHTML = "";

  if (selectedVirtualTourImages.length && wrapper) {
    wrapper.classList.remove("hidden");
    selectedVirtualTourImages.forEach((file, i) => {
      const reader = new FileReader();
      reader.onload = function (ev) {
        const img = document.createElement("img");
        img.src = ev.target.result;
        img.className = "w-24 h-24 object-cover rounded border";
        img.setAttribute("data-order", i);
        preview?.appendChild(img);
      };
      reader.readAsDataURL(file);
    });
  } else wrapper?.classList.add("hidden");
});

// Helper: Downscale & compress image before upload
async function downscaleImage(file, maxSize = 4096, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = (e) => (img.src = e.target.result);
    reader.onerror = reject;

    img.onload = () => {
      const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
      const newW = Math.round(img.width * scale);
      const newH = Math.round(img.height * scale);

      const canvas = document.createElement("canvas");
      canvas.width = newW;
      canvas.height = newH;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, newW, newH);

      canvas.toBlob(
        (blob) => {
          if (!blob) return reject("Canvas blob failed");

          const scaledFile = new File(
            [blob],
            file.name.replace(/\.\w+$/, ".jpg"),
            { type: "image/jpeg" }
          );
          resolve(scaledFile);
        },
        "image/jpeg",
        quality
      );
    };

    reader.readAsDataURL(file);
  });
}

// Helper: Crop & resize marker icon to 312x312 (center crop)
async function processMarkerIcon(file, size = 312) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();

    reader.onload = (e) => (img.src = e.target.result);
    reader.onerror = reject;

    img.onload = () => {
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;

      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");

      ctx.drawImage(
        img,
        sx, sy, minSide, minSide, // crop source square
        0, 0, size, size          // resize to 312x312
      );

      canvas.toBlob(
        (blob) => {
          if (!blob) return reject("Canvas blob failed");

          const processedFile = new File(
            [blob],
            file.name.replace(/\.\w+$/, ".png"),
            { type: "image/png" }
          );
          resolve(processedFile);
        },
        "image/png",
        1.0
      );
    };

    reader.readAsDataURL(file);
  });
}

// Submit form
addSiteForm?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const longitude = document.getElementById("longitude")?.value.trim();
  const latitude = document.getElementById("latitude")?.value.trim();
  const siteName = document.getElementById("siteName")?.value.trim();
  const municipality = document.getElementById("municipality")?.value.trim();
  const markerIconInput = document.getElementById("markerIcon");

  function collectLabelDesc(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return [];
    const inputs = section.querySelectorAll("input");
    const textareas = section.querySelectorAll("textarea");
    const result = [];
    for (let i = 0; i < inputs.length; i++) {
      const label = inputs[i].value.trim();
      const desc = textareas[i]?.value.trim() || "";
      if (label && desc) result.push({ label, description: desc });
    }
    return result;
  }

  const descriptions = collectLabelDesc("descriptionsInfoTable");
  const trivia = collectLabelDesc("triviaInfoTable");

  if (
    !longitude || !latitude || !siteName || !municipality ||
    !selectedCategory ||
    descriptions.length === 0 ||
    !markerIconInput?.files?.length
  ) {
    alert("Please complete all required fields.");
    return;
  }

  try {
    const user = auth.currentUser;
    if (!user) {
      alert("You must be logged in.");
      return;
    }

    const siteId = `SITE-${Date.now()}`;
    const docRef = doc(db, "sites", siteId);

    // Upload marker icon ( 312x312 cropped square)
    const markerFile = markerIconInput.files[0];
    const processedMarker = await processMarkerIcon(markerFile, 312);
    const markerRef = storageRef(storage, `marker_icons/${siteId}_${processedMarker.name}`);
    const markerSnap = await uploadBytes(markerRef, processedMarker);
    const markerIconURL = await getDownloadURL(markerSnap.ref);

    // Upload site photos
    const photoURLs = [];
    for (let i = 0; i < selectedImages.length; i++) {
      const file = selectedImages[i];
      const fileRef = storageRef(storage, `site_photos/${siteId}_${i}_${file.name}`);
      const snapshot = await uploadBytes(fileRef, file);
      photoURLs.push(await getDownloadURL(snapshot.ref));
    }

    // Upload virtual tour images with hotspots (with downscaling)
    const virtualTourSequence = [];
    for (let i = 0; i < selectedVirtualTourImages.length; i++) {
      const obj = selectedVirtualTourImages[i];
      const file = obj.file || obj;

      // Downscale before upload
      const scaledFile = await downscaleImage(file, 4096, 0.7);

      const storagePath = `virtual_tours/${siteId}_${i}_${scaledFile.name}`;
      const fileRef = storageRef(storage, storagePath);
      await uploadBytes(fileRef, scaledFile);

      const sceneHotspots = window.virtualTourHotspots
        .filter(h => h.from === i)
        .map(h => ({ to: h.to, pitch: h.pitch, yaw: h.yaw }));

      virtualTourSequence.push({
        id: `vt_${i}`,
        path: storagePath,
        order: i,
        hotspots: sceneHotspots
      });
    }

    // Save site to Firestore
    await setDoc(docRef, {
      site_name: siteName,
      municipality,
      status: "Pending",
      category: selectedCategory,
      longitude: parseFloat(longitude),
      latitude: parseFloat(latitude),
      marker_icon: markerIconURL,
      descriptions,
      photos: photoURLs,
      virtual_tour: virtualTourSequence,
      trivia,
      created_by: user.uid,
      created_at: serverTimestamp(),
      bookmark_count: 0,
    });

    await addLog("create_site", siteId, { site_name: siteName, municipality });

    alert("Your site submission has been received and is now pending approval by the Super Admin.");

    window.location.href = "index.html";

    // Reset everything
    addSiteForm.reset();
    selectedImages = [];
    selectedVirtualTourImages = [];
    selectedCategory = "";
    window.virtualTourHotspots = [];
    updateSelectedCategoryTag();
    renderCategoryButtons();

    const safeReset = (id, action) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (action === "clear") el.innerHTML = "";
      if (action === "hide") el.classList.add("hidden");
      if (action === "resetSrc") el.src = "#";
    };

    safeReset("previewContainer", "clear");
    safeReset("imagePreview", "hide");
    safeReset("markerPreviewImg", "resetSrc");
    safeReset("markerPreview", "hide");
    safeReset("virtualTourContainer", "clear");
    safeReset("virtualTourPreview", "hide");

    // Reset dynamic tables
    ["descriptionsInfoTable", "triviaInfoTable"]
      .forEach(id => {
        const section = document.getElementById(id);
        if (!section) return;
        section.innerHTML = "";
        section.appendChild(createRow(
          id.includes("bg") ? "bg_label[]" :
          id.includes("desc") ? "desc_label[]" :
          id.includes("sig") ? "sig_label[]" : "trivia_question[]",
          id.includes("bg") ? "bg_desc[]" :
          id.includes("desc") ? "desc_desc[]" :
          id.includes("sig") ? "sig_desc[]" : "trivia_answer[]"
        ));
      });

  } catch (err) {
    console.error("Error saving site:", err);
    alert("Failed to save site information: " + err.message);
  }
});

// ============================
// Category UI Handling (Single Select, Firestore)
// ============================
async function renderCategoryButtons() {
  categoryList.innerHTML = `<p id="loadingCategories" class="text-gray-500 text-sm">Loading categories...</p>`;

  try {
    const querySnapshot = await getDocs(collection(db, "categories"));
    categoryList.innerHTML = "";

    if (querySnapshot.empty) {
      categoryList.innerHTML = `<p class="text-gray-500 text-sm">No categories available.</p>`;
      return;
    }

    querySnapshot.forEach((docSnap) => {
      const cat = docSnap.data().name;
      const btn = document.createElement("button");
      btn.type = "button";

      // Base styling
      btn.className = "category-btn px-3 py-1 rounded-full text-sm font-medium transition-colors duration-200 outline-none";
      btn.style.border = `1px solid #609966`;
      btn.style.cursor = "pointer";
      btn.style.margin = "0 0.25rem 0.25rem 0"; // spacing between buttons

      // Selected state
      if (selectedCategory === cat) {
        btn.style.backgroundColor = "#609966";
        btn.style.color = "#ffffff";
      } else {
        btn.style.backgroundColor = "#e6f2ea"; // light green background
        btn.style.color = "#609966";           // green text
      }

      btn.textContent = cat;

      // Hover effect
      btn.addEventListener("mouseenter", () => {
        if (selectedCategory !== cat) btn.style.backgroundColor = "#d0f0d6"; // slightly darker on hover
      });
      btn.addEventListener("mouseleave", () => {
        if (selectedCategory !== cat) btn.style.backgroundColor = "#e6f2ea"; // revert
      });

      // Click handling
      btn.addEventListener("click", () => {
        selectedCategory = selectedCategory === cat ? "" : cat;
        updateSelectedCategoryTag();
        renderCategoryButtons();
      });

      categoryList.appendChild(btn);
    });
  } catch (err) {
    console.error("Error loading categories:", err);
    categoryList.innerHTML = `<p class="text-red-500 text-sm">Failed to load categories.</p>`;
  }
}

function updateSelectedCategoryTag() {
  selectedCategoriesContainer.innerHTML = "";
  if (selectedCategory) {
    const tag = document.createElement("div");
    tag.className = "bg-blue-100 text-blue-700 px-3 py-1 rounded-full flex items-center gap-2 text-sm";
    tag.innerHTML = `<span>${selectedCategory}</span><button type="button" class="text-red-500 hover:text-red-700">&times;</button>`;
    tag.querySelector("button").addEventListener("click", () => {
      selectedCategory = "";
      updateSelectedCategoryTag();
      renderCategoryButtons();
    });
    selectedCategoriesContainer.appendChild(tag);
  }
}

// ============================
// Reusable Row Generator
// ============================
function createRow(inputName = "", textareaName = "") {
  const wrapper = document.createElement("div");
  wrapper.className = "flex gap-2 items-start";

  const input = document.createElement("input");
  input.type = "text";
  input.name = inputName;
  input.placeholder = "Label";
  input.className = "w-1/3 border border-gray-300 p-2 rounded";
  input.required = true;

  const textarea = document.createElement("textarea");
  textarea.name = textareaName;
  textarea.placeholder = "Enter description";
  textarea.className = "w-2/3 border border-gray-300 p-2 rounded resize-none auto-expand";
  textarea.rows = 1;
  textarea.required = true;

  textarea.addEventListener("input", () => {
    textarea.style.height = 'auto';
    textarea.style.height = textarea.scrollHeight + 'px';
  });

  wrapper.appendChild(input);
  wrapper.appendChild(textarea);
  return wrapper;
}

document.addEventListener("DOMContentLoaded", () => {
  renderCategoryButtons();
  updateSelectedCategoryTag();
});

// ============================
// EDIT SITE PAGE
// ============================
const editSiteForm = document.getElementById("editSiteForm");
const siteIdToEdit = localStorage.getItem("siteId");

if (editSiteForm && siteIdToEdit) {
  let newMarkerIcon = null;
  let newPhotos = [];
  let newVirtualTourImages = [];

  // normalized arrays used by the editor
  let existingPhotos = [];
  let existingVT = []; // each item: { id, url, path, order, ... }

  let selectedCategory = "";

  const markerInput = document.getElementById("markerIcon");
  const siteImagesInput = document.getElementById("siteImages");
  const virtualTourImagesInput = document.getElementById("virtualTourImages");

  const markerPreview = document.getElementById("markerPreviewImg");
  const photoPreviewContainer = document.getElementById("photoPreview");
  const vtPreviewContainer = document.getElementById("virtualTourPreview");
  const vtSortableList = document.getElementById("virtualTourSortable");

  const fromImageSelect = document.getElementById("fromImageSelect");
  const toImageSelect = document.getElementById("toImageSelect");

  // Downscale helper
  async function downscaleImage(file, maxSize = 4096, quality = 0.7) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = (e) => (img.src = e.target.result);
      reader.onerror = reject;

      img.onload = () => {
        const scale = Math.min(maxSize / img.width, maxSize / img.height, 1);
        const newW = Math.round(img.width * scale);
        const newH = Math.round(img.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = newW;
        canvas.height = newH;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, newW, newH);

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject("Canvas blob failed");
            const scaledFile = new File(
              [blob],
              file.name.replace(/\.\w+$/, ".jpg"),
              { type: "image/jpeg" }
            );
            resolve(scaledFile);
          },
          "image/jpeg",
          quality
        );
      };

      reader.readAsDataURL(file);
    });
  }

  // Crop & resize marker icon to 312x312 (center crop, PNG)
  async function processMarkerIcon(file, size = 312) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const reader = new FileReader();

      reader.onload = (e) => (img.src = e.target.result);
      reader.onerror = reject;

      img.onload = () => {
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;

        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");

        ctx.drawImage(
          img,
          sx, sy, minSide, minSide,
          0, 0, size, size
        );

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject("Canvas blob failed");
            const processedFile = new File(
              [blob],
              file.name.replace(/\.\w+$/, ".png"),
              { type: "image/png" }
            );
            resolve(processedFile);
          },
          "image/png",
          1.0
        );
      };

      reader.readAsDataURL(file);
    });
  }

  // Helper: render preview image (for both photos and virtual tour)
  function renderPreviewImage(url, container, type, id) {
    const wrapper = document.createElement("div");
    wrapper.className = "relative w-24 h-24";
    wrapper.dataset.itemId = id;

    const img = document.createElement("img");
    img.src = url;
    img.className = "w-full h-full object-cover border rounded";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.innerHTML = "&times;";
    btn.className =
      "absolute -top-2 -right-2 bg-white text-red-600 border rounded-full w-6 h-6 shadow";
    btn.addEventListener("click", () => {
      container.removeChild(wrapper);

      if (type === "photos") {
        existingPhotos = existingPhotos.filter((p) => p.id !== id);
      } else if (type === "virtual") {
        existingVT = existingVT.filter((v) => v.id !== id);
        refreshVirtualTourUI();
      }
    });

    wrapper.appendChild(img);
    wrapper.appendChild(btn);
    container.appendChild(wrapper);
  }

  // Marker Preview: allow replacing preview when user picks new file
  markerInput.addEventListener("change", (e) => {
    newMarkerIcon = e.target.files[0];
    if (newMarkerIcon) {
      const reader = new FileReader();
      reader.onload = () => {
        markerPreview.src = reader.result;
        markerPreview.classList.remove("hidden");
        document.getElementById("removeMarkerBtn")?.classList.remove("hidden");
      };
      reader.readAsDataURL(newMarkerIcon);
    }
  });

  // Image uploads (new uploads)
  siteImagesInput.addEventListener("change", (e) => {
    newPhotos = Array.from(e.target.files).map((f, i) => ({
      file: f,
      id: `newphoto_${Date.now()}_${i}`,
    }));
  });

  virtualTourImagesInput.addEventListener("change", (e) => {
    newVirtualTourImages = Array.from(e.target.files).map((f, i) => ({
      file: f,
      id: `newvt_${Date.now()}_${i}`,
    }));
    refreshVirtualTourUI();
  });

  // load categories
  async function renderCategoryButtons() {
    const catContainer = document.getElementById("categoryList");
    catContainer.innerHTML = "";

    const snapshot = await getDocs(collection(db, "categories"));
    snapshot.forEach((docSnap) => {
      const catName = docSnap.data().name;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = catName;
      btn.className =
        "px-3 py-1 rounded border bg-gray-100 hover:bg-blue-100";

      if (selectedCategory === catName) {
        btn.classList.add("bg-blue-500", "text-white");
      }

      btn.addEventListener("click", () => {
        selectedCategory = catName;
        catContainer.querySelectorAll("button").forEach((b) => {
          b.classList.remove("bg-blue-500", "text-white");
          b.classList.add("bg-gray-100");
        });
        btn.classList.add("bg-blue-500", "text-white");
        btn.classList.remove("bg-gray-100");
      });

      catContainer.appendChild(btn);
    });
  }

  // Populate form from Firestore site doc
  async function populateEditForm() {
    const docRef = doc(db, "sites", siteIdToEdit);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) return alert("Site not found.");

    const data = docSnap.data();
    document.getElementById("siteName").value = data.site_name || "";
    document.getElementById("longitude").value = data.longitude || "";
    document.getElementById("latitude").value = data.latitude || "";
    document.getElementById("municipality").value = data.municipality || "";

    if (data.latitude && data.longitude) {
      initEditMap(data.latitude, data.longitude);
    }

    // load category (string preferred)
    selectedCategory =
      data.category ||
      (Array.isArray(data.categories) ? data.categories[0] : "");
    await renderCategoryButtons();

    // populate info sections
    populateInfoSection("descriptionsInfoTable", data.descriptions);
    populateInfoSection("triviaInfoTable", data.trivia);

    // marker icon
    if (data.marker_icon) {
      markerPreview.src = data.marker_icon;
      markerPreview.classList.remove("hidden");
    }

    // existing photos (normalize with ids)
    existingPhotos = (data.photos || []).map((url, i) => ({
      id: `photo_${i}`,
      url,
    }));
    photoPreviewContainer.innerHTML = "";
    existingPhotos.forEach((p) =>
      renderPreviewImage(p.url, photoPreviewContainer, "photos", p.id)
    );

    // existing virtual tour
    existingVT = [];
    vtPreviewContainer.innerHTML = "";
    vtSortableList.innerHTML = "";

    const vtItems = data.virtual_tour || [];
    for (let i = 0; i < vtItems.length; i++) {
      const item = vtItems[i];
      const normalized = { id: item.id || `vt_${i}`, order: item.order ?? i };

      if (item.url) {
        normalized.url = item.url;
        normalized.path = item.path || null;
      } else if (item.path) {
        try {
          const ref = storageRef(storage, item.path);
          normalized.url = await getDownloadURL(ref);
          normalized.path = item.path;
        } catch (err) {
          console.warn("Failed to getDownloadURL for", item.path, err);
          normalized.url = null;
          normalized.path = item.path;
        }
      } else {
        normalized.url = null;
      }

      existingVT.push(normalized);
    }

    // --- Restore hotspots from Firestore into in-memory structure (normalized) ---
    // window.virtualTourHotspots will contain entries referencing scenes by index OR id
    window.virtualTourHotspots = window.virtualTourHotspots || [];
    window.virtualTourHotspots.length = 0; // clear

    for (let i = 0; i < vtItems.length; i++) {
      const item = vtItems[i];
      const hotspots = item.hotspots || [];
      for (const h of hotspots) {
        // Normalize from -> numeric index when possible (original order)
        let fromVal = h.from;
        if (typeof fromVal === "string" && fromVal.startsWith("vt_")) {
          const parsed = parseInt(fromVal.replace("vt_", ""), 10);
          if (!isNaN(parsed)) fromVal = parsed;
        }
        // Normalize to as-is (we'll resolve indices later)
        let toVal = h.to;
        if (typeof toVal === "string" && toVal.startsWith("vt_")) {
          const parsed2 = parseInt(toVal.replace("vt_", ""), 10);
          if (!isNaN(parsed2)) toVal = parsed2;
        }

        window.virtualTourHotspots.push({
          from: fromVal,
          to: toVal,
          pitch: h.pitch,
          yaw: h.yaw,
        });
      }
    }
    // --- end restore ---

    // render VT thumbnails
    existingVT.forEach((v) => {
      if (v.url) {
        const li = document.createElement("li");
        li.className = "w-24 h-24 relative";
        li.dataset.itemId = v.id;
        li.innerHTML = `<img src="${v.url}" class="w-full h-full object-cover rounded border" /> 
          <button type="button" class="absolute -top-2 -right-2 bg-white text-red-600 border rounded-full w-6 h-6 shadow remove-btn">&times;</button>`;
        vtSortableList.appendChild(li);
      }
    });

    // add removal handlers
    vtSortableList.querySelectorAll("li").forEach((li) => {
      const btn = li.querySelector(".remove-btn");
      btn.addEventListener("click", () => {
        const id = li.dataset.itemId;
        existingVT = existingVT.filter((v) => v.id !== id);
        li.remove();
        refreshVirtualTourUI();
      });
    });

    refreshVirtualTourUI();
  }

  function populateInfoSection(sectionId, items = []) {
    const section = document.getElementById(sectionId);
    section.innerHTML = "";
    (items || []).forEach(({ label, description }) => {
      const row = createRow("", "");
      row.querySelector("input").value = label;
      row.querySelector("textarea").value = description;
      section.appendChild(row);
    });
  }

  function collectLabelDesc(sectionId) {
    const section = document.getElementById(sectionId);
    const inputs = section.querySelectorAll("input");
    const textareas = section.querySelectorAll("textarea");

    const result = [];
    for (let i = 0; i < inputs.length; i++) {
      const label = inputs[i].value.trim();
      const desc = textareas[i]?.value.trim() || "";
      if (label && desc) {
        result.push({ label, description: desc });
      }
    }
    return result;
  }

  function refreshVirtualTourUI() {
    vtSortableList.innerHTML = "";

    // existing
    existingVT.forEach((v) => {
      if (!v.url) return;
      const li = document.createElement("li");
      li.className = "w-24 h-24 relative";
      li.dataset.itemId = v.id;
      li.innerHTML = `<img src="${v.url}" class="w-full h-full object-cover rounded border" /> 
        <button type="button" class="absolute -top-2 -right-2 bg-white text-red-600 border rounded-full w-6 h-6 shadow remove-btn">&times;</button>`;
      vtSortableList.appendChild(li);
    });

    // new files
    newVirtualTourImages.forEach((n) => {
      const li = document.createElement("li");
      li.className = "w-24 h-24 relative";
      li.dataset.itemId = n.id;

      const img = document.createElement("img");
      img.className = "w-full h-full object-cover rounded border";
      li.appendChild(img);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = "&times;";
      btn.className =
        "absolute -top-2 -right-2 bg-white text-red-600 border rounded-full w-6 h-6 shadow";
      btn.addEventListener("click", () => {
        newVirtualTourImages = newVirtualTourImages.filter(
          (x) => x.id !== n.id
        );
        li.remove();
        refreshVirtualTourUI();
      });
      li.appendChild(btn);

      vtSortableList.appendChild(li);

      const reader = new FileReader();
      reader.onload = (ev) => (img.src = ev.target.result);
      reader.readAsDataURL(n.file);
    });

    // remove buttons
    vtSortableList.querySelectorAll(".remove-btn").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        const li = ev.currentTarget.closest("li");
        const id = li.dataset.itemId;
        existingVT = existingVT.filter((v) => v.id !== id);
        li.remove();
        refreshVirtualTourUI();
      });
    });

    // rebuild hotspot selects
    const allScenes = [
      ...existingVT.map((v) => ({ id: v.id, label: v.id })),
      ...newVirtualTourImages.map((n) => ({
        id: n.id,
        label: n.file.name,
      })),
    ];

    function populateSelect(sel) {
      if (!sel) return;
      sel.innerHTML = "";
      const placeholder = document.createElement("option");
      placeholder.value = "";
      placeholder.textContent = "-- Select image --";
      sel.appendChild(placeholder);

      allScenes.forEach((s) => {
        const opt = document.createElement("option");
        opt.value = s.id;
        opt.textContent = s.label;
        sel.appendChild(opt);
      });
    }

    populateSelect(fromImageSelect);
    populateSelect(toImageSelect);

    if (allScenes.length > 0) {
      vtPreviewContainer.classList.remove("hidden");
    } else {
      vtPreviewContainer.classList.add("hidden");
    }
  }

  // Helper: resolve an incoming 'index-like' or id to the index in finalScenes
  function resolveIndexInFinalScenes(finalScenes, val) {
    if (typeof val === "number" && Number.isFinite(val)) {
      // if numeric and within range, return as-is
      if (val >= 0 && val < finalScenes.length) return val;
      return NaN;
    }
    if (typeof val === "string") {
      if (val.startsWith("vt_")) {
        const parsed = parseInt(val.replace("vt_", ""), 10);
        if (!isNaN(parsed) && parsed >= 0 && parsed < finalScenes.length)
          return parsed;
      }
      // try to match by id
      const idx = finalScenes.findIndex((s) => s.id === val);
      if (idx !== -1) return idx;
      // try to match by path (for uploaded ones)
      const idx2 = finalScenes.findIndex((s) => s.path === val);
      if (idx2 !== -1) return idx2;
    }
    return NaN;
  }

  // Save updates
  editSiteForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user) return alert("You must be logged in.");

    const siteName = document.getElementById("siteName").value.trim();
    const municipality = document.getElementById("municipality").value.trim();
    const latitude = parseFloat(
      document.getElementById("latitude").value.trim()
    );
    const longitude = parseFloat(
      document.getElementById("longitude").value.trim()
    );

    const descriptions = collectLabelDesc("descriptionsInfoTable");
    const trivia = collectLabelDesc("triviaInfoTable");

    const updates = {
      site_name: siteName,
      municipality,
      latitude,
      longitude,
      category: selectedCategory || "",
      descriptions,
      trivia,
      updated_at: serverTimestamp(),
    };

    try {
      // marker icon upload
      if (newMarkerIcon) {
        const processedMarker = await processMarkerIcon(newMarkerIcon, 312);
        const markerRef = storageRef(
          storage,
          `marker_icons/${siteIdToEdit}_${processedMarker.name}`
        );
        const markerSnap = await uploadBytes(markerRef, processedMarker);
        updates.marker_icon = await getDownloadURL(markerSnap.ref);
      }

      // photos
      if (newPhotos.length > 0 || existingPhotos.length > 0) {
        const photoURLs = existingPhotos.map((p) => p.url);
        for (let i = 0; i < newPhotos.length; i++) {
          const file = newPhotos[i].file || newPhotos[i];
          const fileRef = storageRef(
            storage,
            `site_photos/${siteIdToEdit}_${Date.now()}_${file.name}`
          );
          const snapshot = await uploadBytes(fileRef, file);
          photoURLs.push(await getDownloadURL(snapshot.ref));
        }
        updates.photos = photoURLs;
      }

      // --- Build final scenes list (existing first, then new) ---
      const finalScenes = [];

      // keep existing scenes (preserve path/url)
      for (let i = 0; i < existingVT.length; i++) {
        const v = existingVT[i];
        finalScenes.push({
          id: v.id, // original id preserved (we'll reassign vt_X ids when saving)
          path: v.path || null,
          url: v.url || null,
        });
      }

      // upload new scenes and append
      for (let i = 0; i < newVirtualTourImages.length; i++) {
        const obj = newVirtualTourImages[i];
        const rawFile = obj.file || obj;
        const scaledFile = await downscaleImage(rawFile, 4096, 0.7);

        const fileRef = storageRef(
          storage,
          `virtual_tours/${siteIdToEdit}_${Date.now()}_${scaledFile.name}`
        );
        const snap = await uploadBytes(fileRef, scaledFile);
        const url = await getDownloadURL(snap.ref);

        finalScenes.push({
          id: obj.id, // keep temporary id to allow mapping if hotspots reference it
          path: fileRef.fullPath,
          url,
        });
      }

      // Build vtSequence with sequential ids vt_0..vt_N and normalized hotspots
      const vtSequence = [];

      if (newVirtualTourImages.length > 0) {
        for (let i = 0; i < newVirtualTourImages.length; i++) {
          const obj = newVirtualTourImages[i];
          const rawFile = obj.file || obj;
          const scaledFile = await downscaleImage(rawFile, 4096, 0.7);

          const fileRef = storageRef(
            storage,
            `virtual_tours/${siteIdToEdit}_${Date.now()}_${scaledFile.name}`
          );
          const snap = await uploadBytes(fileRef, scaledFile);
          const url = await getDownloadURL(snap.ref);

          // collect hotspots for this new scene
          const sceneHotspots = (window.virtualTourHotspots || [])
            .filter((h) => h.from === obj.id || h.from === i)
            .map((h) => {
              let toIndex = h.to;
              if (typeof toIndex === "string" && toIndex.startsWith("vt_")) {
                const parsed = parseInt(toIndex.replace("vt_", ""), 10);
                if (!isNaN(parsed)) toIndex = parsed;
              }
              return { to: toIndex, pitch: h.pitch, yaw: h.yaw };
            });

          vtSequence.push({
            id: `vt_${i}`,
            path: fileRef.fullPath,
            url,
            order: i,
            hotspots: sceneHotspots,
          });
        }
      }

      if (vtSequence.length > 0) {
        updates.virtual_tour = vtSequence;
      }

      await updateDoc(doc(db, "sites", siteIdToEdit), updates);
      await addLog("edit_site", siteIdToEdit, { site_name: siteName, municipality });
      alert("Site updated successfully!");
      window.location.href = "index.html";
    } catch (err) {
      console.error("⚠️ Firestore UPDATE Error:", err.code, err.message);
      alert(`Update failed: [${err.code}] ${err.message}`);
    }
    
  });

  // initialize
  document.addEventListener("DOMContentLoaded", () => {
    populateEditForm();
    virtualTourImagesInput?.addEventListener("change", () =>
      refreshVirtualTourUI()
    );
  });
}

// ============================
// LOAD FEEDBACK FOR ADMIN
// ============================
const feedbackContainer = document.getElementById("feedbackTableBody");

// Get siteId from URL
const params = new URLSearchParams(window.location.search);
const siteId = params.get("siteId");

async function loadSiteReviews(siteId) {
  if (!siteId) {
    feedbackContainer.innerHTML = `<div class="text-center text-red-500 py-4">No site selected.</div>`;
    return;
  }

  try {
    // Load site info
    const siteDoc = await getDoc(doc(db, "sites", siteId));
    if (!siteDoc.exists()) {
      feedbackContainer.innerHTML = `<div class="text-center text-red-500 py-4">Site not found.</div>`;
      return;
    }

    const siteData = siteDoc.data();

    // Load all users
    const usersMap = {};
    const usersSnap = await getDocs(collection(db, "users"));
    usersSnap.forEach(u => {
      const data = u.data();
      usersMap[u.id] = { name: `${data.first_name} ${data.last_name}`, email: data.email };
    });

    // Load reviews
    const reviewsSnap = await getDocs(collection(db, "sites", siteId, "reviews"));
    if (reviewsSnap.empty) {
      feedbackContainer.innerHTML = `<div class="text-center text-gray-500 py-6">No reviews for this site.</div>`;
      return;
    }

    let html = `
      <h4 class="font-semibold text-xl text-gray-800 mb-4 border-l-4 border-green-600 pl-3">
        Reviews for ${siteData.site_name || "Unnamed Site"}
      </h4>
    `;

    for (const reviewDoc of reviewsSnap.docs) {
      const review = reviewDoc.data();
      const userInfo = usersMap[review.user_id] || { name: "Unknown User", email: "" };

      // Build stars
      const rating = review.rating || 0;
      let starIcons = "";
      for (let i = 1; i <= 5; i++) {
        starIcons += i <= rating
          ? `<i class="fas fa-star text-yellow-500"></i>`
          : `<i class="far fa-star text-gray-300"></i>`;
      }

      html += `
        <div class="review-card bg-white border border-gray-200 rounded-xl p-5 shadow-sm hover:shadow-md transition mb-4">
          <div class="flex justify-between">
            <div>
              <p class="text-gray-900 font-semibold text-base">${userInfo.name}</p>
              <p class="text-gray-500 text-sm">${userInfo.email}</p>
            </div>
          </div>

          <div class="flex items-center gap-1 mt-3">
            ${starIcons}
          </div>

          <p class="text-gray-700 mt-3 text-sm leading-relaxed">
            ${review.text || "No comment provided."}
          </p>

          <p class="text-xs text-gray-400 mt-2">
            ${new Date(review.timestamp).toLocaleString()}
          </p>
        </div>
      `;
    }

    feedbackContainer.innerHTML = html;

  } catch (error) {
    console.error("Error loading site reviews:", error);
    feedbackContainer.innerHTML = `<div class="text-center text-red-500 py-4">Failed to load reviews.</div>`;
  }
}

loadSiteReviews(siteId);

// ============================
// DELETE REVIEW
// ============================
function attachDeleteListeners() {
  const deleteButtons = document.querySelectorAll(".delete-review-btn");

  deleteButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const siteId = btn.getAttribute("data-site");
      const reviewId = btn.getAttribute("data-review");

      if (!confirm("Are you sure you want to delete this review?")) return;

      try {
        await deleteDoc(doc(db, "sites", siteId, "reviews", reviewId));
        alert("Review deleted successfully.");
        loadAllReviews(); // Refresh list
      } catch (err) {
        console.error("Failed to delete review:", err);
        alert("Delete failed.");
      }
    });
  });
}

document.addEventListener("DOMContentLoaded", loadAllReviews);

// ============================
// PASSWORD RESET HANDLER
// ============================

import { sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-auth.js";

const resetForm = document.getElementById("resetPasswordForm");
if (resetForm) {
  const emailInput = document.getElementById("resetEmail");
  const statusMsg = document.getElementById("resetStatus");

  resetForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = emailInput.value.trim();
    statusMsg.textContent = "";
    statusMsg.className = "login-footer";

    if (!email) {
      statusMsg.textContent = "Please enter your email address.";
      statusMsg.classList.add("text-red-600");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, email);
      statusMsg.textContent = "A password reset link has been sent to your email.";
      statusMsg.classList.add("text-green-600");
      emailInput.value = "";
    } catch (err) {
      console.error("Password reset error:", err);
      let message = "Failed to send reset email.";
      if (err.code === "auth/user-not-found") {
        message = "No account found with that email.";
      } else if (err.code === "auth/invalid-email") {
        message = "Please enter a valid email address.";
      }
      statusMsg.textContent = message;
      statusMsg.classList.add("text-red-600");
    }
  });
}
