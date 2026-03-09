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
  sendPasswordResetEmail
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
  serverTimestamp,
  query,
  where
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";
import {
  getStorage,
  ref as storageRef,
  uploadBytesResumable,
  deleteObject,
  getDownloadURL
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-storage.js";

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
const storage = getStorage(app);

// Secondary App for Admin Registration
const secondaryApp = initializeApp(firebaseConfig, "Secondary");
const secondaryAuth = getAuth(secondaryApp);

// =====================
// Super Admin Registration Handler
// =====================
const registerForm = document.getElementById("superAdminRegisterForm");

if (registerForm) {
  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = registerForm.email.value.trim();
    const password = registerForm.password.value.trim();
    const confirmPassword = document.getElementById("confirmPassword").value.trim();

    if (!email || !password || !confirmPassword) {
      alert("Please fill in all fields.");
      return;
    }

    if (password !== confirmPassword) {
      alert("Passwords do not match.");
      return;
    }

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      const superAdminId = `SA-${Date.now()}`;

      await sendEmailVerification(user);

      const approvalStatus = (email === "capstonegala@gmail.com") ? "Approved" : "Pending";

      await setDoc(doc(db, "super_admins", user.uid), {
        email,
        super_admin_id: superAdminId,
        approval_status: approvalStatus,
        created_at: serverTimestamp()
      });

      alert(
        email === "capstonegala@gmail.com"
          ? "Registration successful! You are auto-approved."
          : "Registration successful! A verification email has been sent. Please verify before logging in."
      );

      setTimeout(async () => {
        await signOut(auth);
        window.location.href = "super-admin-login.html";
      }, 500);
    } catch (error) {
      console.error("Registration Error:", error);
      alert("Registration failed: " + error.message);
    }
  });
}

// =====================
// Super Admin Login
// =====================
const loginForm = document.getElementById("superAdminLoginForm");

if (loginForm) {
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = loginForm.email.value.trim();
    const password = loginForm.password.value.trim();

    if (!email || !password) {
      alert("Please enter both email and password.");
      return;
    }

    try {
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      // Check if email is verified
      if (!user.emailVerified) {
        await signOut(auth);
        alert("Email not verified. Please check your inbox and verify before logging in.");
        return;
      }

      // Fetch Super Admin document
      const superAdminDoc = await getDoc(doc(db, "super_admins", user.uid));
      if (!superAdminDoc.exists()) {
        await signOut(auth);
        alert("Access denied. This login page is only for Super Admin accounts.");
        return;
      }

      // Check approval status
      const superAdminData = superAdminDoc.data();
      if (superAdminData.approval_status !== "Approved") {
        await signOut(auth);
        alert("Your account is still pending approval by another Super Admin.");
        return;
      }

      // Redirect on success
      window.location.href = "/super-admin/index.html";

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

// =====================
// Auth State Check (Dashboard Pages)
// =====================
const emailDisplay = document.getElementById("superAdminEmail");

onAuthStateChanged(auth, async (user) => {
  const isDashboardPage =
    window.location.pathname.includes("/super-admin/") &&
    !window.location.pathname.includes("login") &&
    !window.location.pathname.includes("register") &&
    !window.location.pathname.includes("add-admin");

  // If no user and on dashboard, redirect to login
  if (!user && isDashboardPage) {
    window.location.href = "/super-admin/super-admin-login.html";
    return;
  }

  // If user exists
  if (user) {
    try {
      // Check if user is SUPER ADMIN
      const superAdminRef = doc(db, "super_admins", user.uid);
      const superAdminSnap = await getDoc(superAdminRef);

      // Check if user is ADMIN (should not access super-admin pages)
      const adminRef = doc(db, "admins", user.uid);
      const adminSnap = await getDoc(adminRef);

      // If not a super admin or is an admin, block access
      if (!superAdminSnap.exists() || adminSnap.exists()) {
        alert("Unauthorized access. Redirecting to login.");
        await signOut(auth);
        window.location.href = "/super-admin/super-admin-login.html";
        return;
      }

      // Authorized Super Admin
      if (emailDisplay) {
        emailDisplay.textContent = user.email || "No email available";
        emailDisplay.classList.remove("loading");
      }

    } catch (err) {
      console.error("Auth check failed:", err);
      await signOut(auth);
      window.location.href = "/super-admin/super-admin-login.html";
    }
  }
});

// =====================
// Cog Menu + Firebase Password Reset
// =====================

document.addEventListener("DOMContentLoaded", () => {
  const settingsBtn = document.getElementById("settingsBtn");
  const settingsMenu = document.getElementById("settingsMenu");
  const changePasswordBtn = document.getElementById("changePasswordBtn");

  // Cog menu toggle
  if (settingsBtn && settingsMenu) {
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      settingsMenu.classList.toggle("hidden");
      console.log("⚙️ Cog clicked");
    });

    document.addEventListener("click", () => {
      settingsMenu.classList.add("hidden");
    });
  }

  // Firebase reset password
  if (changePasswordBtn && typeof auth !== "undefined") {
    changePasswordBtn.addEventListener("click", async () => {
      const user = auth.currentUser;

      if (!user) {
        alert("No user is signed in.");
        return;
      }

      try {
        await sendPasswordResetEmail(auth, user.email);
        alert("Password reset email sent. Check your inbox.");
        settingsMenu?.classList.add("hidden");
      } catch (error) {
        console.error("Password reset error:", error);
        alert("Error: " + error.message);
      }
    });
  }
});

// =====================
// Logout Button
// =====================
const logoutBtn = document.querySelector(".logout-btn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    try {
      await signOut(auth);
      window.location.href = "/super-admin/super-admin-login.html";
    } catch (err) {
      console.error("Logout error:", err);
    }
  });
}

// =====================
// Add Admin (Secondary Auth)
// =====================

// Populate municipality dropdown from Firestore
const municipalitySelect = document.getElementById("municipality");

if (municipalitySelect) {
  const loadMunicipalities = async () => {
    try {
      municipalitySelect.innerHTML = `<option value="">Select Municipality</option>`;
      const snapshot = await getDocs(collection(db, "municipalities"));
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.name) {
          const opt = document.createElement("option");
          opt.value = data.name;
          opt.textContent = data.name;
          municipalitySelect.appendChild(opt);
        }
      });
    } catch (error) {
      console.error("Error fetching municipalities:", error);
    }
  };
  loadMunicipalities();
}

const addAdminForm = document.getElementById("addAdminForm");

if (addAdminForm) {
  addAdminForm.addEventListener("submit", async (e) => {
    e.preventDefault();

    // Get form field values
    const lastName = addAdminForm.lastName.value.trim();
    const firstName = addAdminForm.firstName.value.trim();
    const middleInitial = addAdminForm.middleInitial.value.trim();
    const municipality = addAdminForm.municipality.value;
    const email = addAdminForm.email.value.trim();
    const password = addAdminForm.password.value;
    const confirmPassword = addAdminForm.confirmPassword.value;

    // Basic validations
    if (!lastName || !firstName || !municipality || !email || !password || !confirmPassword) {
      alert("Please fill in all required fields.");
      return;
    }

    if (password !== confirmPassword) {
      alert("Passwords do not match.");
      return;
    }

    try {
      // Step 1: Register user with secondaryAuth
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, email, password);
      const user = userCredential.user;

      // Step 2: Send email verification
      await sendEmailVerification(user);

      // Step 3: Save to Firestore with Active status
      const adminId = `ADM-${Date.now()}`;
      await setDoc(doc(db, "admins", user.uid), {
        id: adminId,
        email,
        first_name: firstName,
        last_name: lastName,
        middle_initial: middleInitial,
        municipality,
        account_status: "Active",
        created_at: serverTimestamp()
      });

      // Step 4: Sign out and notify
      await signOut(secondaryAuth);
      alert("Admin account created successfully. A verification email has been sent to the admin.");
      window.location.href = "/super-admin/index.html";

    } catch (error) {
      console.error("Admin Creation Error:", error);
      alert("Failed to create admin: " + error.message);
    }
  });
}

// =====================
// Admin Table Rendering
// =====================
function renderAdminTable(admins) {
  if (!admins.length) {
    adminTableBody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-gray-500">
          There are currently no admin accounts.
        </td>
      </tr>
    `;
    return;
  }

  adminTableBody.innerHTML = admins.map(admin => {
    const isDisabled = admin.account_status === "Disabled";
    const toggleLabel = isDisabled ? "Enable" : "Disable";
    const toggleClass = isDisabled ? "text-green-600" : "text-yellow-600";

    return `
      <tr class="border-t" data-id="${admin.uid}">
        <td class="px-4 py-2">${admin.last_name}, ${admin.first_name} ${admin.middle_initial || ""}</td>
        <td class="px-4 py-2">${admin.email}</td>
        <td class="px-4 py-2">${admin.municipality}</td>
        <td class="px-4 py-2">${admin.account_status}</td>
        <td class="px-4 py-2">${admin.created_at}</td>
        <td class="px-4 py-2">
          <button class="text-blue-600 hover:underline edit-admin-btn">Edit</button>
          <button class="${toggleClass} hover:underline ml-2 toggle-admin-status-btn">${toggleLabel}</button>
          <button class="text-red-600 hover:underline ml-2 delete-admin-btn">Delete</button>
        </td>
      </tr>
    `;
  }).join("");

  // Edit Button
  document.querySelectorAll(".edit-admin-btn").forEach(button => {
    button.addEventListener("click", (e) => {
      const uid = e.target.closest("tr").dataset.id;
      window.location.href = `/super-admin/edit-admin.html?uid=${uid}`;
    });
  });

  // Enable/Disable Toggle Button
  document.querySelectorAll(".toggle-admin-status-btn").forEach(button => {
    button.addEventListener("click", async (e) => {
      const row = e.target.closest("tr");
      const uid = row.dataset.id;
      const currentStatus = row.children[3].textContent.trim();
      const newStatus = currentStatus === "Active" ? "Disabled" : "Active";

      if (!confirm(`Are you sure you want to ${newStatus === "Disabled" ? "disable" : "enable"} this account?`)) return;

      try {
        await updateDoc(doc(db, "admins", uid), { account_status: newStatus });
        alert(`Admin account ${newStatus === "Disabled" ? "disabled" : "enabled"}.`);
        location.reload();
      } catch (error) {
        console.error("Status toggle error:", error);
        alert("Failed to update account status: " + error.message);
      }
    });
  });

  // Delete Button
  document.querySelectorAll(".delete-admin-btn").forEach(button => {
    button.addEventListener("click", async (e) => {
      const row = e.target.closest("tr");
      const uid = row.dataset.id;

      if (!confirm("Are you sure you want to permanently delete this admin account?")) return;

      try {
        await deleteDoc(doc(db, "admins", uid));
        alert("Admin account deleted successfully.");
        row.remove();
      } catch (error) {
        console.error("Delete error:", error);
        alert("Failed to delete admin: " + error.message);
      }
    });
  });
}

// =====================
// Admin Table Fetch + Sorting
// =====================
const adminTableBody = document.getElementById("adminTableBody");
let adminData = [];
let currentSort = { key: null, direction: "asc" };

if (adminTableBody) {
  (async () => {
    try {
      const snapshot = await getDocs(collection(db, "admins"));
      adminData = snapshot.docs.map(doc => {
        const data = doc.data();
        const rawDate = data.created_at?.toMillis() || 0;

        return {
          ...data,
          uid: doc.id,
          created_at: data.created_at?.toDate().toLocaleString() || "",
          created_at_raw: rawDate,

          name: `${data.last_name || ""}, ${data.first_name || ""} ${data.middle_initial || ""}`
            .replace(/\s+/g, " ")
            .trim()
        };
      }).filter(admin => admin.account_status !== "Pending");

      renderAdminTable(adminData);

      // Attach sorting to table headers
      document.querySelectorAll("th[data-sort]").forEach(header => {
        header.addEventListener("click", () => {
          sortAdmins(header.dataset.sort);
        });
      });
    } catch (error) {
      console.error("Error fetching admin accounts:", error);
      adminTableBody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-red-500">
            Failed to load admin accounts. Please try again later.
          </td>
        </tr>
      `;
    }
  })();
}

// =====================
// Sorting Functions
// =====================
function sortAdmins(key) {
  if (currentSort.key === key) {
    currentSort.direction = currentSort.direction === "asc" ? "desc" : "asc";
  } else {
    currentSort.key = key;
    currentSort.direction = "asc";
  }

  adminData.sort((a, b) => {
    const valA = a[key]?.toString().toLowerCase() || "";
    const valB = b[key]?.toString().toLowerCase() || "";
    return currentSort.direction === "asc"
      ? valA.localeCompare(valB)
      : valB.localeCompare(valA);
  });

  renderAdminTable(adminData);
  updateSortIcons(key, currentSort.direction);
}

function updateSortIcons(activeKey, direction) {
  document.querySelectorAll("th[data-sort]").forEach(th => {
    const icon = th.querySelector("i");
    if (!icon) return;

    if (th.dataset.sort === activeKey) {
      icon.className = direction === "asc"
        ? "fas fa-sort-up ml-1 text-blue-500"
        : "fas fa-sort-down ml-1 text-blue-500";
      th.setAttribute("aria-sort", direction);
    } else {
      icon.className = "fas fa-sort ml-1 text-gray-400";
      th.setAttribute("aria-sort", "none");
    }
  });
}

// =====================
// Fetch & Render Pending Accounts
// =====================
const pendingTableBody = document.getElementById("pendingTableBody");

if (pendingTableBody) {
  (async () => {
    try {
      const pendingAccounts = [];

      // Fetch pending Super Admins
      const superAdminSnapshot = await getDocs(collection(db, "super_admins"));
      superAdminSnapshot.docs.forEach(docSnap => {
        const data = docSnap.data();
        if (data.email === "capstonegala@gmail.com") return;
        if (data.approval_status === "Pending") {
          pendingAccounts.push({
            id: docSnap.id,
            email: data.email,
            approval_status: data.approval_status,
            account_type: "Super Admin",
            collection: "super_admins",
            created_at: data.created_at?.toDate().toLocaleString() || ""
          });
        }
      });

      // Fetch pending Admins
      const adminSnapshot = await getDocs(collection(db, "admins"));

      for (const docSnap of adminSnapshot.docs) {
        const data = docSnap.data();
        if (data.account_status === "Pending") {
          // Use municipality_name if it exists, otherwise fall back to municipality
          const municipalityName = data.municipality_name || data.municipality || "N/A";

          pendingAccounts.push({
            id: docSnap.id,
            email: data.email,
            municipality: municipalityName,
            approval_status: data.account_status,
            account_type: "Admin",
            collection: "admins",
            created_at: data.created_at?.toDate().toLocaleString() || ""
          });
        }
      }

      // Render pending accounts
      if (!pendingAccounts.length) {
        pendingTableBody.innerHTML = `
          <tr>
            <td colspan="6" class="text-center py-4 text-gray-500">
              No pending accounts found.
            </td>
          </tr>
        `;
        return;
      }

      pendingTableBody.innerHTML = pendingAccounts.map(account => `
        <tr class="border-t">
          <td class="px-4 py-2">${account.email}</td>
          <td class="px-4 py-2">${account.account_type}</td>
          <td class="px-4 py-2">${account.account_type === "Admin" ? account.municipality : "-"}</td>
          <td class="px-4 py-2">${account.approval_status}</td>
          <td class="px-4 py-2">${account.created_at}</td>
          <td class="px-4 py-2">
            <button class="text-green-600 hover:underline approve-btn" data-id="${account.id}" data-type="${account.collection}">Approve</button>
            <button class="text-red-600 hover:underline ml-2 delete-btn" data-id="${account.id}" data-type="${account.collection}">Delete</button>
          </td>
        </tr>
      `).join("");
    } catch (error) {
      console.error("Error fetching pending accounts:", error);
      pendingTableBody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-red-500">
            Failed to load pending accounts.
          </td>
        </tr>
      `;
    }
  })();

  // Handle approve / delete buttons
  document.addEventListener("click", async (e) => {
    const approveBtn = e.target.closest(".approve-btn");
    const deleteBtn = e.target.closest(".delete-btn");

    if (approveBtn) {
      const id = approveBtn.dataset.id;
      const type = approveBtn.dataset.type;
      const update = (type === "admins")
        ? { account_status: "Active" }
        : { approval_status: "Approved" };
      try {
        await updateDoc(doc(db, type, id), update);
        alert("Account approved.");
        location.reload();
      } catch (err) {
        alert("Failed to approve: " + err.message);
      }
    }

    if (deleteBtn) {
      const id = deleteBtn.dataset.id;
      const type = deleteBtn.dataset.type;
      if (confirm("Are you sure you want to delete this account?")) {
        try {
          await deleteDoc(doc(db, type, id));
          alert("Account deleted.");
          location.reload();
        } catch (err) {
          alert("Failed to delete: " + err.message);
        }
      }
    }
  });
}

// =====================
// Site Categories
// =====================
const categoryForm = document.getElementById("addCategoryForm");
const categoryTableBody = document.getElementById("categoryTableBody");
const noCategoriesRow = document.getElementById("noCategoriesRow");

// Add Category
if (categoryForm) {
  categoryForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const categoryName = document.getElementById("categoryName").value.trim();

    if (!categoryName) {
      alert("Category name is required.");
      return;
    }

    try {
      const qSnap = await getDocs(
        query(collection(db, "categories"), where("name", "==", categoryName))
      );

      if (!qSnap.empty) {
        alert("This category already exists.");
        return;
      }

      const categoryId = `cat-${Date.now()}`;

      await setDoc(doc(db, "categories", categoryId), {
        id: categoryId,
        name: categoryName,
        created_at: serverTimestamp()
      });

      categoryForm.reset();
      await loadCategories();
    } catch (error) {
      console.error("Error adding category:", error);
      alert("Failed to add category");
    }
  });
}

// Fetch & Render Categories
async function loadCategories() {
  if (!categoryTableBody) return;

  try {
    const snapshot = await getDocs(collection(db, "categories"));

    if (snapshot.empty) {
      categoryTableBody.innerHTML = "";
      noCategoriesRow.style.display = "table-row";
      return;
    }

    categoryTableBody.innerHTML = "";
    noCategoriesRow.style.display = "none";

    snapshot.docs.forEach((docSnap) => {
      const category = docSnap.data();

      // Safely convert Firestore Timestamp to readable string
      let createdAt = "N/A";
      if (category.created_at && category.created_at.toDate) {
        createdAt = category.created_at.toDate().toLocaleString();
      }

      const row = document.createElement("tr");
      row.className = "border-t";

      row.innerHTML = `
        <td class="px-4 py-2 category-cell" data-id="${category.id}">
          <span class="category-name">${escapeHtml(category.name)}</span>
        </td>
        <td class="px-4 py-2">${createdAt}</td>
        <td class="px-4 py-2 actions-cell">
          <button class="text-blue-600 hover:underline mr-2 edit-category-btn" data-id="${category.id}">
            Edit
          </button>
          <button class="text-red-600 hover:underline delete-category-btn" data-id="${category.id}">
            Delete
          </button>
        </td>
      `;

      categoryTableBody.appendChild(row);
    });
  } catch (error) {
    console.error("Error loading categories:", error);
  }
}

// Simple HTML escape to avoid injection when inserting names
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Handle Edit / Save / Cancel / Delete
document.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-category-btn");
  const deleteBtn = e.target.closest(".delete-category-btn");
  const saveBtn = e.target.closest(".save-category-btn");

  // DELETE
  if (deleteBtn) {
    const categoryId = deleteBtn.dataset.id;
    if (!confirm("Are you sure you want to delete this category?")) return;

    try {
      await deleteDoc(doc(db, "categories", categoryId));
      await loadCategories();
    } catch (error) {
      console.error("Error deleting category:", error);
      alert("Failed to delete category: " + error.message);
    }
    return;
  }

  // SAVE
  if (saveBtn) {
    const cell = saveBtn.closest(".category-cell");
    if (!cell) return;

    const categoryId = cell.dataset.id;
    const input = cell.querySelector("input");
    const newName = input ? input.value.trim() : "";

    if (!newName) {
      alert("Category name cannot be empty.");
      return;
    }

    try {
      await updateDoc(doc(db, "categories", categoryId), { name: newName });

      // show confirmation
      alert("Category updated successfully.");

      // Fully reload categories to ensure UI is clean (no stale 'Cancel' text)
      await loadCategories();
    } catch (error) {
      console.error("Error updating category:", error);
      alert("Troubleshoot: " + error.message);
    }
    return;
  }

  // EDIT / CANCEL
  if (editBtn) {
    const categoryId = editBtn.dataset.id;
    const row = editBtn.closest("tr");
    const cell = row ? row.querySelector(".category-cell") : null;
    if (!cell) return;

    const isEditing = editBtn.textContent.trim() === "Edit";

    if (isEditing) {
      // Switch to edit mode
      const nameSpan = cell.querySelector(".category-name");
      const currentName = nameSpan ? nameSpan.textContent.trim() : "";

      cell.innerHTML = `
        <input type="text" value="${escapeAttribute(currentName)}"
              class="border border-blue-300 rounded-md px-2 py-1 focus:ring-2 focus:ring-blue-400 outline-none w-3/4">
        <button class="ml-2 text-green-600 hover:underline save-category-btn" data-id="${categoryId}">
          Save
        </button>
      `;

      editBtn.textContent = "Cancel";
      editBtn.classList.remove("text-blue-600");
      editBtn.classList.add("text-gray-500");
    } else {
      // Cancel edit — reload the single row from Firestore to restore original value
      try {
        const docSnap = await getDoc(doc(db, "categories", categoryId));
        if (docSnap.exists()) {
          const data = docSnap.data();
          cell.innerHTML = `<span class="category-name">${escapeHtml(data.name)}</span>`;
        } else {
          // if not found, just reload all
          await loadCategories();
        }
      } catch (error) {
        console.error("Error restoring category after cancel:", error);
        await loadCategories();
      }

      editBtn.textContent = "Edit";
      editBtn.classList.remove("text-gray-500");
      editBtn.classList.add("text-blue-600");
    }
  }
});

// Auto-load categories
if (categoryTableBody) {
  loadCategories();
}

// small helper for attribute escaping (for input value)
function escapeAttribute(str) {
  return String(str).replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// =====================
// Municipalities
// =====================
const municipalityForm = document.getElementById("addMunicipalityForm");
const municipalityTableBody = document.getElementById("municipalityTableBody");
const noMunicipalitiesRow = document.getElementById("noMunicipalitiesRow");

// Format to Title Case
function formatToTitleCase(str) {
  return str
    .toLowerCase()
    .split(" ")
    .filter(word => word.trim() !== "")
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// Add Municipality
if (municipalityForm) {
  municipalityForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    let municipalityName = document.getElementById("municipalityName").value.trim();

    if (!municipalityName) {
      alert("Municipality name is required.");
      return;
    }

    municipalityName = formatToTitleCase(municipalityName);

    try {
      // Check for duplicates
      const qSnap = await getDocs(
        query(collection(db, "municipalities"), where("name", "==", municipalityName))
      );

      if (!qSnap.empty) {
        alert("This municipality already exists.");
        return;
      }

      const municipalityId = `mun-${Date.now()}`;

      await setDoc(doc(db, "municipalities", municipalityId), {
        id: municipalityId,
        name: municipalityName,
        created_at: serverTimestamp()
      });

      municipalityForm.reset();
      await loadMunicipalities();
    } catch (error) {
      console.error("Error adding municipality:", error);
      alert("Failed to add municipality");
    }
  });
}

// Fetch & Render Municipalities
async function loadMunicipalities() {
  if (!municipalityTableBody) return;

  try {
    const snapshot = await getDocs(collection(db, "municipalities"));

    if (snapshot.empty) {
      municipalityTableBody.innerHTML = "";
      noMunicipalitiesRow.style.display = "table-row";
      return;
    }

    municipalityTableBody.innerHTML = "";
    noMunicipalitiesRow.style.display = "none";

    snapshot.docs.forEach((docSnap) => {
      const municipality = docSnap.data();
      const createdAt = municipality.created_at?.toDate
        ? municipality.created_at.toDate().toLocaleString()
        : "N/A";

      const row = document.createElement("tr");
      row.className = "border-t";

      row.innerHTML = `
        <td class="px-4 py-2 municipality-cell" data-id="${municipality.id}">
          <span class="municipality-name">${escapeHtml(municipality.name)}</span>
        </td>
        <td class="px-4 py-2">${createdAt}</td>
        <td class="px-4 py-2 actions-cell">
          <button class="text-blue-600 hover:underline mr-2 edit-municipality-btn" data-id="${municipality.id}">
            Edit
          </button>
          <button class="text-red-600 hover:underline delete-municipality-btn" data-id="${municipality.id}">
            Delete
          </button>
        </td>
      `;

      municipalityTableBody.appendChild(row);
    });
  } catch (error) {
    console.error("Error loading municipalities:", error);
  }
}

// Handle Edit / Save / Cancel / Delete (Municipalities)
document.addEventListener("click", async (e) => {
  const editBtn = e.target.closest(".edit-municipality-btn");
  const deleteBtn = e.target.closest(".delete-municipality-btn");
  const saveBtn = e.target.closest(".save-municipality-btn");

  // DELETE
  if (deleteBtn) {
    const municipalityId = deleteBtn.dataset.id;
    if (!confirm("Are you sure you want to delete this municipality?")) return;

    try {
      await deleteDoc(doc(db, "municipalities", municipalityId));
      await loadMunicipalities();
    } catch (error) {
      console.error("Error deleting municipality:", error);
      alert("Failed to delete municipality: " + error.message);
    }
    return;
  }

  // SAVE
  if (saveBtn) {
    const cell = saveBtn.closest(".municipality-cell");
    if (!cell) return;

    const municipalityId = cell.dataset.id;
    const input = cell.querySelector("input");
    let newName = input ? input.value.trim() : "";

    if (!newName) {
      alert("Municipality name cannot be empty.");
      return;
    }

    newName = formatToTitleCase(newName);

    try {
      // Check for duplicate before updating
      const qSnap = await getDocs(
        query(collection(db, "municipalities"), where("name", "==", newName))
      );

      // Ignore current document itself
      const duplicate = qSnap.docs.some(docSnap => docSnap.id !== municipalityId);
      if (duplicate) {
        alert("Another municipality with this name already exists.");
        return;
      }

      await updateDoc(doc(db, "municipalities", municipalityId), { name: newName });

      alert("Municipality updated successfully.");
      await loadMunicipalities();
    } catch (error) {
      console.error("Error updating municipality:", error);
      alert("Failed to update: " + error.message);
    }
    return;
  }

  // EDIT / CANCEL
  if (editBtn) {
    const municipalityId = editBtn.dataset.id;
    const row = editBtn.closest("tr");
    const cell = row ? row.querySelector(".municipality-cell") : null;
    if (!cell) return;

    const isEditing = editBtn.textContent.trim() === "Edit";

    if (isEditing) {
      const nameSpan = cell.querySelector(".municipality-name");
      const currentName = nameSpan ? nameSpan.textContent.trim() : "";

      cell.innerHTML = `
        <input type="text" value="${escapeAttribute(currentName)}"
               class="border border-blue-300 rounded-md px-2 py-1 focus:ring-2 focus:ring-blue-400 outline-none w-3/4">
        <button class="ml-2 text-green-600 hover:underline save-municipality-btn" data-id="${municipalityId}">
          Save
        </button>
      `;

      editBtn.textContent = "Cancel";
      editBtn.classList.remove("text-blue-600");
      editBtn.classList.add("text-gray-500");
    } else {
      // CANCEL — restore value from Firestore
      try {
        const docSnap = await getDoc(doc(db, "municipalities", municipalityId));
        if (docSnap.exists()) {
          const data = docSnap.data();
          cell.innerHTML = `<span class="municipality-name">${escapeHtml(data.name)}</span>`;
        } else {
          await loadMunicipalities();
        }
      } catch (error) {
        console.error("Error restoring municipality:", error);
        await loadMunicipalities();
      }

      editBtn.textContent = "Edit";
      editBtn.classList.remove("text-gray-500");
      editBtn.classList.add("text-blue-600");
    }
  }
});

// Auto-load municipalities
if (municipalityTableBody) {
  loadMunicipalities();
}

// =====================
// Edit Admin Page Handler
// =====================
function getUidFromQuery() {
  const params = new URLSearchParams(window.location.search);
  return params.get("uid");
}

const editForm = document.getElementById("editAdminForm");

if (editForm) {
  const emailInput = document.getElementById("email");
  const firstNameInput = document.getElementById("firstName");
  const lastNameInput = document.getElementById("lastName");
  const middleInitialInput = document.getElementById("middleInitial");
  const municipalityInput = document.getElementById("municipality");
  const adminUidInput = document.getElementById("adminUid");
  const uid = getUidFromQuery();

  // 🔹 Fetch municipalities and populate dropdown
  async function loadMunicipalities(selectedValue = "") {
    try {
      municipalityInput.innerHTML = `<option value="">Select Municipality</option>`;
      const snapshot = await getDocs(collection(db, "municipalities"));
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (data && data.name) {
          const opt = document.createElement("option");
          opt.value = data.name;
          opt.textContent = data.name;
          if (data.name === selectedValue) {
            opt.selected = true;
          }
          municipalityInput.appendChild(opt);
        }
      });
    } catch (error) {
      console.error("Error fetching municipalities:", error);
    }
  }

  async function loadAdminData(uid) {
    try {
      const docRef = doc(db, "admins", uid);
      const docSnap = await getDoc(docRef);

      if (!docSnap.exists()) {
        alert("Admin account not found.");
        return;
      }

      const data = docSnap.data();
      emailInput.value = data.email || "";
      firstNameInput.value = data.first_name || "";
      lastNameInput.value = data.last_name || "";
      middleInitialInput.value = data.middle_initial || "";
      adminUidInput.value = uid;

      // 🔹 Load municipalities and pre-select the admin's current municipality
      await loadMunicipalities(data.municipality || "");
    } catch (error) {
      console.error("Error loading admin:", error);
      alert("Failed to load admin data.");
    }
  }

  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const uid = adminUidInput.value;

    try {
      const docRef = doc(db, "admins", uid);
      await updateDoc(docRef, {
        first_name: firstNameInput.value.trim(),
        last_name: lastNameInput.value.trim(),
        middle_initial: middleInitialInput.value.trim(),
        municipality: municipalityInput.value
      });

      alert("Admin details updated successfully.");
      window.location.href = "/super-admin/index.html";
    } catch (error) {
      console.error("Update failed:", error);
      alert("Failed to update admin details.");
    }
  });

  if (uid) {
    loadAdminData(uid);
  } else {
    alert("Missing admin UID in URL.");
  }
}

// =====================
// Pending Site Approvals (site-approvals.html)
// =====================
const siteTableBody = document.getElementById("approvalTableBody");

if (siteTableBody) {
  (async () => {
    try {
      const sitesSnapshot = await getDocs(collection(db, "sites"));
      const rows = [];

      for (const docSnap of sitesSnapshot.docs) {
        const site = docSnap.data();
        if (site.status === "Pending") {
          const adminSnap = await getDoc(doc(db, "admins", site.created_by));
          const submittedBy = adminSnap.exists() ? adminSnap.data().email : "Unknown";

          const row = document.createElement("tr");
          row.innerHTML = `
            <td class="border border-gray-300 px-4 py-2">
              <a href="site-details.html?siteId=${docSnap.id}" class="text-blue-600 hover:underline">
                ${site.site_name}
              </a>
            </td>
            <td class="border border-gray-300 px-4 py-2">${site.municipality}</td>
            <td class="border border-gray-300 px-4 py-2">${submittedBy}</td>
            <td class="border border-gray-300 px-4 py-2">${site.created_at?.toDate().toLocaleDateString() || "-"}</td>
            <td class="border border-gray-300 px-4 py-2 text-center space-x-2">
              <button class="text-green-600 hover:underline" data-id="${docSnap.id}" data-action="approve">Approve</button>
              <button class="text-red-600 hover:underline" data-id="${docSnap.id}" data-action="reject">Reject</button>
            </td>
          `;
          rows.push(row);
        }
      }

      siteTableBody.innerHTML = "";
      if (rows.length === 0) {
        siteTableBody.innerHTML = `
          <tr>
            <td colspan="5" class="text-center text-gray-500 py-6">
              No pending site approvals.
            </td>
          </tr>
        `;
      } else {
        rows.forEach(row => siteTableBody.appendChild(row));
      }
    } catch (err) {
      console.error("Failed to fetch pending sites:", err);
      siteTableBody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center text-red-600 py-6">
            Error loading pending site submissions.
          </td>
        </tr>
      `;
    }
  })();

  // Handle Approve/Reject Clicks
  document.addEventListener("click", async (e) => {
    const action = e.target.dataset?.action;
    const siteId = e.target.dataset?.id;

    if (!action || !siteId) return;

    if (action === "approve") {
      if (!confirm("Approve this site?")) return;
      try {
        await updateDoc(doc(db, "sites", siteId), { status: "Active" });
        alert("Site approved successfully.");
        location.reload();
      } catch (err) {
        alert("Failed to approve site: " + err.message);
      }
    }

    if (action === "reject") {
      if (!confirm("Reject and delete this site? This action is permanent.")) return;
      try {
        await deleteDoc(doc(db, "sites", siteId));
        alert("Site rejected and removed.");
        location.reload();
      } catch (err) {
        alert("Failed to reject site: " + err.message);
      }
    }
  });
}

// =====================
// Site Details Page Renderer (site-details.html)
// =====================
const siteDetailsPage = window.location.pathname.includes("site-details.html");

if (siteDetailsPage) {
  (async () => {
    const params = new URLSearchParams(window.location.search);
    const siteId = params.get("siteId");

    if (!siteId) {
      alert("No site ID provided in the URL.");
      return;
    }

    try {
      const siteRef = doc(db, "sites", siteId);
      const siteSnap = await getDoc(siteRef);

      if (!siteSnap.exists()) {
        alert("Site not found.");
        return;
      }

      const site = siteSnap.data();

      // Handle category (string or array)
      const categoryText = Array.isArray(site.categories)
        ? site.categories.join(", ")
        : (site.category || "—");

      // Basic Info
      document.getElementById("siteName").textContent = site.site_name || "Unnamed";
      document.getElementById("municipality").textContent = site.municipality || "—";
      document.getElementById("status").textContent = site.status || "—";
      document.getElementById("coordinates").textContent = `${site.latitude}, ${site.longitude}`;
      document.getElementById("categories").textContent = categoryText;
      document.getElementById("markerIconImg").src = site.marker_icon;

      // Helper: Render Label-Description Pairs
      function renderList(id, items) {
        const container = document.getElementById(id);
        container.innerHTML = "";
        (items || []).forEach(item => {
          const li = document.createElement("li");
          li.innerHTML = `<strong>${item.label}:</strong> ${item.description}`;
          container.appendChild(li);
        });
      }

      // Helper: Resolve & Render Image Arrays
      async function renderImages(id, items) {
        const container = document.getElementById(id);
        container.innerHTML = "";

        if (!items || items.length === 0) {
          container.innerHTML = `<p class="text-gray-500">No images available.</p>`;
          return;
        }

        const urls = [];

        for (const item of items) {
          if (typeof item === "string") {
            urls.push(item);
          } else if (item?.url) {
            urls.push(item.url);
          } else if (item?.path) {
            try {
              const ref = storageRef(storage, item.path);
              const url = await getDownloadURL(ref);
              urls.push(url);
            } catch (err) {
              console.warn("Failed to resolve path:", item.path, err);
            }
          }
        }

        if (urls.length === 0) {
          container.innerHTML = `<p class="text-gray-500">No images available.</p>`;
          return;
        }

        urls.forEach(url => {
          const img = document.createElement("img");
          img.src = url;
          img.className = "rounded border w-full h-40 object-cover";
          container.appendChild(img);
        });
      }

      async function renderVirtualTour(scenes) {
  const panoContainer = document.getElementById("pano");
  if (!panoContainer) return;

  if (!Array.isArray(scenes) || scenes.length === 0) {
    panoContainer.innerHTML = `<p class="text-gray-500">No virtual tour available.</p>`;
    return;
  }

  panoContainer.innerHTML = `<p class="text-gray-500">Loading virtual tour...</p>`;

  const sceneConfig = {};

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    const sceneId = scene.id || `scene_${i}`;

    let imageUrl = scene.url || null;

    // Resolve from Firebase storage if only `path` exists
    if (!imageUrl && scene.path) {
      try {
        const ref = storageRef(storage, scene.path);
        imageUrl = await getDownloadURL(ref);
        console.log(`Resolved image for ${sceneId}:`, imageUrl);
      } catch (err) {
        console.error(`Failed to get image for ${scene.path}`, err);
        continue; // skip this scene if no image found
      }
    }

    if (!imageUrl) {
      console.warn(`⚠️ Scene ${sceneId} has no valid image URL.`);
      continue;
    }

    // Build hotspot links safely
    const hotspots = (scene.hotspots || [])
      .filter(h => typeof h.to === "number" && scenes[h.to])
      .map(h => ({
        pitch: h.pitch ?? 0,
        yaw: h.yaw ?? 0,
        type: "scene",
        text: `Go to Scene ${scenes[h.to].id || `scene_${h.to}`}`,
        sceneId: scenes[h.to].id || `scene_${h.to}`
      }));

    // Register scene in Pannellum config
    sceneConfig[sceneId] = {
      type: "equirectangular",
      panorama: imageUrl,
      hotSpots: hotspots,
      autoLoad: true,
      yaw: 0,
      pitch: 0
    };
  }

  panoContainer.innerHTML = ""; // Clear loading message

  const sceneKeys = Object.keys(sceneConfig);
  if (sceneKeys.length === 0) {
    panoContainer.innerHTML = `<p class="text-red-500">⚠️ No valid scenes loaded for this tour.</p>`;
    console.error("❌ No valid scenes loaded. Check image paths or Firebase permissions.");
    return;
  }

  const firstSceneId = scenes[0]?.id || sceneKeys[0];

  console.log("Final scene configuration:", sceneConfig);

  pannellum.viewer("pano", {
    default: {
      firstScene: firstSceneId,
      author: "GALA",
      autoLoad: true,
      sceneFadeDuration: 1000,
      compass: true,
      showFullscreenCtrl: true
    },
    scenes: sceneConfig
  });
}


      // Populate Sections
      renderList("descriptions", site.descriptions);
      renderImages("photos", site.photos);
      renderVirtualTour(site.virtual_tour);
      renderList("triviaList", site.trivia);

    } catch (error) {
      console.error("Failed to load site details:", error);
      alert("Something went wrong while loading the site.");
    }
  })();
}

// =====================
// Sites Table Renderer (sites.html)
// =====================
const allSitesTableBody = document.getElementById("allSitesTableBody");

if (allSitesTableBody) {
  (async () => {
    const tableBody = document.getElementById("allSitesTableBody");
    const sortableThs = document.querySelectorAll("th.sortable");
    if (!tableBody) return;

    let sitesData = [];
    let currentSort = { key: "site_name", asc: true };

    function safe(str) {
      if (str === null || str === undefined) return "";
      return String(str);
    }

    function formatDate(ts) {
      if (!ts) return "—";
      if (typeof ts.toDate === "function") return ts.toDate().toLocaleDateString();
      if (ts.seconds) return new Date(ts.seconds * 1000).toLocaleDateString();
      return new Date(ts).toLocaleDateString();
    }

    function updateSortIndicators() {
      sortableThs.forEach(th => {
        let span = th.querySelector(".sort-ind");
        if (!span) {
          span = document.createElement("span");
          span.className = "sort-ind ml-2 text-xs";
          th.appendChild(span);
        }
        const key = th.getAttribute("data-sort");
        if (currentSort.key === key) {
          span.textContent = currentSort.asc ? "▲" : "▼";
        } else {
          span.textContent = "";
        }
      });
    }

    function renderTable(data) {
      tableBody.innerHTML = "";
      if (!data.length) {
        tableBody.innerHTML = `
          <tr><td colspan="5" class="text-center text-gray-500 py-4">No registered sites found.</td></tr>
        `;
        return;
      }

      data.forEach(site => {
        const createdAt = formatDate(site.created_at);
        const statusClass =
          site.status === "Active"
            ? "site-status active"
            : site.status === "Inactive"
            ? "site-status inactive"
            : "site-status pending";

        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${safe(site.site_name)}</td>
          <td>${safe(site.municipality)}</td>
          <td><span class="${statusClass}">${safe(site.status)}</span></td>
          <td>${createdAt}</td>
          <td>
            <div class="site-actions">
              <a href="site-details.html?siteId=${site.id}" class="view-btn">View</a>
              <button class="${site.status === "Active" ? "deactivate-btn" : "activate-btn"} toggle-status-btn"
                data-id="${site.id}" data-status="${site.status}">
                ${site.status === "Active" ? "Deactivate" : "Activate"}
              </button>
            </div>
          </td>
        `;
        tableBody.appendChild(tr);
      });

      // attach toggle listeners
      tableBody.querySelectorAll(".toggle-status-btn").forEach(btn => {
        btn.addEventListener("click", async (e) => {
          const el = e.currentTarget;
          const siteId = el.getAttribute("data-id");
          const currentStatus = el.getAttribute("data-status");
          const newStatus = currentStatus === "Active" ? "Inactive" : "Active";
          try {
            await updateDoc(doc(db, "sites", siteId), { status: newStatus });
            el.setAttribute("data-status", newStatus);
            el.textContent = newStatus === "Active" ? "Deactivate" : "Activate";
            const row = el.closest("tr");
            const statusCell = row.querySelector("td:nth-child(3) span");
            statusCell.textContent = newStatus;
            statusCell.className = newStatus === "Active" ? "site-status active" : "site-status inactive";
          } catch (err) {
            console.error("Status update failed:", err);
            alert("Failed to update site status.");
          }
        });
      });
    }

    function sortSites(key) {
      if (currentSort.key === key) {
        currentSort.asc = !currentSort.asc;
      } else {
        currentSort.key = key;
        currentSort.asc = true;
      }

      sitesData.sort((a, b) => {
        const va = safe(a[key]).toLowerCase();
        const vb = safe(b[key]).toLowerCase();
        if (va < vb) return currentSort.asc ? -1 : 1;
        if (va > vb) return currentSort.asc ? 1 : -1;
        return 0;
      });

      updateSortIndicators();
      renderTable(sitesData);
    }

    try {
      const snapshot = await getDocs(collection(db, "sites"));
      sitesData = snapshot.docs.map(d => ({ id: d.id, ...d.data() })).filter(s => s.status !== "Pending");
      sortSites(currentSort.key);
    } catch (err) {
      console.error("Failed to load sites:", err);
      tableBody.innerHTML = `<tr><td colspan="5" class="text-center text-red-500 py-4">Failed to load sites. Please try again later.</td></tr>`;
    }

    sortableThs.forEach(th => {
      th.style.cursor = "pointer";
      th.addEventListener("click", () => {
        const key = th.getAttribute("data-sort");
        if (key) sortSites(key);
      });
    });
  })();
}

// =====================
// Summary of Cards
// =====================

async function loadSummaryCards(timeRange = "all") {
  const container = document.getElementById("summaryCardsContainer");
  if (!container) return;

  container.innerHTML = `<p class="text-gray-500 text-sm">Loading summary data...</p>`;

  try {
    const usersSnap = await getDocs(collection(db, "users"));
    const sitesSnap = await getDocs(collection(db, "sites"));
    const now = new Date();

    // Helper to check if a date falls within the selected range
    const isWithinRange = (date, range) => {
      if (!date) return false;
      const d = date?.toDate?.() || new Date(date);
      const diffDays = (now - d) / (1000 * 60 * 60 * 24);

      if (range === "day") return diffDays < 1;
      if (range === "week") return diffDays < 7;
      if (range === "month")
        return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      return true;
    };

    // Helper to format the range label
    const getRangeLabel = (range) => {
      if (range === "day") {
        return now.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
      }
      if (range === "week") {
        // Count last 7 days including today
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - 6); // 7-day window
        const options = { month: "short", day: "numeric" };
        return `${startOfWeek.toLocaleDateString(undefined, options)} – ${now.toLocaleDateString(undefined, options)}, ${now.getFullYear()}`;
      }
      if (range === "month") {
        return now.toLocaleDateString(undefined, { month: "long", year: "numeric" });
      }
      return "overall";
    };

    const rangeLabel = getRangeLabel(timeRange);

    // Users
    const users = usersSnap.docs.map(doc => doc.data());
    const filteredUsers =
      timeRange === "all" ? users : users.filter(u => isWithinRange(u.created_at, timeRange));
    const totalUsers = users.length;
    const newUsers = filteredUsers.length;
    const activeUsers = users.filter(u => u.status === "Active").length;
    const userGrowth = totalUsers > 0 ? ((newUsers / totalUsers) * 100).toFixed(1) : 0;

    // Sites
    const sites = sitesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    const activeSites = sites.filter(s => s.status === "Active").length;
    const totalBookmarks = sites.reduce((sum, s) => sum + (s.bookmark_count || 0), 0);
    const avgBookmarksPerSite = activeSites > 0 ? (totalBookmarks / activeSites).toFixed(1) : 0;

    // Views
    let totalViews = 0;
    for (const site of sites) {
      const viewsSnap = await getDocs(collection(db, "sites", site.id, "views"));
      const viewCount = timeRange === "all"
        ? viewsSnap.size
        : viewsSnap.docs.filter(v => {
            const viewData = v.data();
            let t;
            if (viewData.timestamp?.toDate) {
              t = viewData.timestamp.toDate();
            } else if (typeof viewData.last_viewed === "number") {
              t = new Date(viewData.last_viewed);
            } else {
              t = new Date(0);
            }
            return isWithinRange(t, timeRange);
          }).length;
      totalViews += viewCount;
    }
    const avgViewsPerSite = activeSites > 0 ? (totalViews / activeSites).toFixed(1) : 0;

    // Render cards
    container.innerHTML = `
      <!-- Users Card -->
      <div class="bg-white rounded-xl shadow-md p-4 w-full sm:w-[260px]">
        <div class="flex justify-between items-start mb-2">
          <p class="text-sm font-normal text-black">Total Users</p>
          <i class="fas fa-user-friends text-purple-600 text-lg"></i>
        </div>
        <p class="text-2xl font-extrabold text-black mb-1">${totalUsers.toLocaleString()}</p>

        <!-- New Users / Overall Info -->
        <div class="mt-2">
          ${timeRange !== "all" 
            ? `<div class="flex justify-between text-gray-600 text-sm font-medium">
                <p>New users</p>
                <p>${newUsers.toLocaleString()}</p>
              </div>
              <p class="text-xs text-gray-500 mt-0.5">${rangeLabel}</p>`
            : `<p class="text-xs text-gray-500 mt-0.5">Overall</p>`
          }
        </div>
      </div>

      <!-- Sites Card -->
      <div class="bg-white rounded-xl shadow-md p-4 w-full sm:w-[260px]">
        <div class="flex justify-between items-start mb-2">
          <p class="text-sm font-normal text-black">Active Sites</p>
          <i class="fas fa-map-marker-alt text-red-600 text-lg"></i>
        </div>
        <p class="text-2xl font-extrabold text-black mb-1">${activeSites.toLocaleString()}</p>
        <p class="text-xs text-gray-500 mb-2">Total Sites: ${sites.length.toLocaleString()}</p>
        <div class="flex justify-between text-gray-600 text-sm">
          <p>Avg Bookmarks/Site</p>
          <p>${avgBookmarksPerSite}</p>
        </div>
        <div class="flex justify-between text-gray-600 text-sm mt-1">
          <p>Avg Views/Site</p>
          <p>${avgViewsPerSite}</p>
        </div>
      </div>

      <!-- Bookmarks Card -->
      <div class="bg-white rounded-xl shadow-md p-4 w-full sm:w-[260px]">
        <div class="flex justify-between items-start mb-2">
          <p class="text-sm font-normal text-black">Total Bookmarks</p>
          <i class="fas fa-bookmark text-blue-500 text-lg"></i>
        </div>
        <p class="text-2xl font-extrabold text-black mb-1">${totalBookmarks.toLocaleString()}</p>
        <p class="text-xs text-gray-500 mb-2">Across all sites</p>
      </div>

      <!-- Views Card -->
      <div class="bg-white rounded-xl shadow-md p-4 w-full sm:w-[260px]">
        <div class="flex justify-between items-start mb-2">
          <p class="text-sm font-normal text-black">Total Site Views</p>
          <i class="fas fa-eye text-green-600 text-lg"></i>
        </div>
        <p class="text-2xl font-extrabold text-black mb-1">${totalViews.toLocaleString()}</p>
        <p class="text-xs text-gray-500 mb-2">Avg Views per Site: ${avgViewsPerSite}</p>
      </div>
    `;
  } catch (err) {
    console.error("Error loading summary cards:", err);
    container.innerHTML = `<p class="text-red-500 text-sm">Failed to load summary data.</p>`;
  }
}

// Initialize + Filter Handling
document.addEventListener("DOMContentLoaded", () => {
  loadSummaryCards();

  const filter = document.getElementById("timeFilter");
  if (filter) {
    filter.addEventListener("change", () => {
      loadSummaryCards(filter.value);
    });
  }
});

// =====================
// Load Most Visited Historical Sites (with Time Filter)
// =====================

async function loadPopularSites(timeRange = "all") {
  const container = document.getElementById("popularSitesContainer");
  if (!container) return;

  container.innerHTML = `<p class="text-gray-500 text-sm">Loading popular sites...</p>`;

  try {
    const snapshot = await getDocs(collection(db, "sites"));
    const sites = [];
    const now = new Date();

    // Helper to check if a date falls within the selected range
    const isWithinRange = (date, range) => {
      if (!date) return false;
      const d = date?.toDate?.() || new Date(date);
      const diffDays = (now - d) / (1000 * 60 * 60 * 24);

      if (range === "day") return diffDays < 1;
      if (range === "week") return diffDays < 7;
      if (range === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
      return true;
    };

    for (const docSnap of snapshot.docs) {
      const data = docSnap.data();
      if (data.status !== "Active") continue;

      const viewsSnap = await getDocs(collection(db, "sites", docSnap.id, "views"));

      // Count filtered views safely
      const viewsCount = timeRange === "all"
        ? viewsSnap.size
        : viewsSnap.docs.filter(v => {
            const viewData = v.data();
            let t;
            if (viewData.timestamp?.toDate) {
              t = viewData.timestamp.toDate();
            } else if (typeof viewData.last_viewed === "number") {
              t = new Date(viewData.last_viewed);
            } else {
              t = new Date(0);
            }
            return isWithinRange(t, timeRange);
          }).length;

      // Optional: calculate view growth over last period (week/month)
      let growth = 0;
      if (timeRange !== "all" && viewsCount > 0) {
        const prevRange = timeRange === "day" ? 1 : timeRange === "week" ? 7 : 30;
        const prevViewsCount = viewsSnap.docs.filter(v => {
          const viewData = v.data();
          let t;
          if (viewData.timestamp?.toDate) t = viewData.timestamp.toDate();
          else if (typeof viewData.last_viewed === "number") t = new Date(viewData.last_viewed);
          else t = new Date(0);

          const diffDays = (now - t) / (1000 * 60 * 60 * 24);
          return diffDays >= prevRange && diffDays < prevRange * 2;
        }).length;
        growth = prevViewsCount > 0 ? ((viewsCount - prevViewsCount) / prevViewsCount) * 100 : viewsCount * 10;
      }

      sites.push({ id: docSnap.id, ...data, views: viewsCount, view_growth: growth });
    }

    // Sort by views and keep top 5
    const topSites = sites
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5);

    if (!topSites.length) {
      container.innerHTML = `<p class="text-gray-500 text-sm">No site analytics data available for this period.</p>`;
      return;
    }

    // Label for time range
    const rangeLabel =
      timeRange === "day" ? "Today" :
      timeRange === "week" ? "This Week" :
      timeRange === "month" ? "This Month" : "All Time";

    container.innerHTML = `
      <div class="text-sm text-gray-600 mb-3">
        <i class="fas fa-clock mr-1"></i> Showing data for <strong>${rangeLabel}</strong>
      </div>
    `;

    // Create site cards
    topSites.forEach((site, index) => {
      const category = site.category || "Uncategorized";
      const growthText = site.view_growth >= 0 ? `+${site.view_growth.toFixed(1)}%` : `${site.view_growth.toFixed(1)}%`;

      const card = document.createElement("div");
      card.className = "flex items-center justify-between bg-gray-50 px-6 py-4 rounded border";
      card.innerHTML = `
        <div class="flex items-center gap-4">
          <div class="w-10 h-10 bg-blue-100 text-blue-600 font-semibold rounded-full flex items-center justify-center">${index + 1}</div>
          <div>
            <p class="font-semibold text-gray-800">${site.site_name}</p>
            <div class="flex items-center gap-2 text-sm text-gray-500">
              <i class="fas fa-map-marker-alt"></i>
              <span>${site.municipality}</span>
              <span class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs font-medium">${category}</span>
            </div>
          </div>
        </div>
        <div class="text-right">
          <div class="text-gray-800 font-bold flex items-center gap-1 justify-end">
            <i class="fas fa-eye text-gray-500"></i> ${site.views.toLocaleString() || "0"}
          </div>
        </div>
      `;
      container.appendChild(card);
    });

  } catch (err) {
    console.error("Failed to load site analytics:", err);
    container.innerHTML = `<p class="text-red-500 text-sm">Error loading analytics data.</p>`;
  }
}

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  const timeFilter = document.getElementById("timeFilter");
  if (timeFilter) {
    timeFilter.addEventListener("change", () => {
      loadPopularSites(timeFilter.value);
    });
  }

  loadPopularSites();
});

// =====================
// Top Bookmarked Sites
// =====================
const bookmarkedContainer = document.getElementById("topBookmarkedContainer");

if (bookmarkedContainer) {
  (async () => {
    try {
      const snapshot = await getDocs(collection(db, "sites"));
      const sites = [];

      for (const docSnap of snapshot.docs) {
        const data = docSnap.data();
        if (data.status !== "Active") continue;

        const bookmarksCount = data.bookmark_count || 0;
        sites.push({ id: docSnap.id, ...data, bookmarks: bookmarksCount });
      }

      const topBookmarked = sites.sort((a, b) => b.bookmarks - a.bookmarks).slice(0, 5);

      if (!topBookmarked.length) {
        bookmarkedContainer.innerHTML = `<p class="text-gray-500 text-sm">No bookmark data available.</p>`;
        return;
      }

      bookmarkedContainer.innerHTML = "";

      topBookmarked.forEach(site => {
        const growth = site.bookmark_growth || Math.random() * 30 + 1;
        const category = site.categories?.[0];
        const growthText = `+${growth.toFixed(1)}%`;

        const item = document.createElement("div");
        item.className = "flex items-center justify-between border px-4 py-3 rounded";
        item.innerHTML = `
          <div>
            <p class="font-semibold text-gray-800">${site.site_name}</p>
            <div class="flex items-center gap-2 text-sm text-gray-500">
              ${site.municipality || "—"}
              ${category ? `<span class="bg-blue-100 text-blue-700 px-2 py-0.5 rounded text-xs font-medium">${category}</span>` : ""}
            </div>
          </div>
          <div class="text-right">
            <p class="font-bold text-gray-800">${site.bookmarks}</p>
          </div>
        `;
        bookmarkedContainer.appendChild(item);
      });
    } catch (err) {
      console.error("Bookmark fetch error:", err);
      bookmarkedContainer.innerHTML = `<p class="text-red-500 text-sm">Failed to load bookmark data.</p>`;
    }
  })();
}

// =====================
// Municipalities Rankings
// =====================
const rankingsContainer = document.getElementById("municipalityRankingsContainer");

if (rankingsContainer) {
  (async () => {
    try {
      const snapshot = await getDocs(collection(db, "sites"));
      const rankings = {};

      for (const docSnap of snapshot.docs) {
        const site = docSnap.data();
        if (site.status !== "Active") continue;

        const muni = site.municipality || "Unknown";
        const viewsSnap = await getDocs(collection(db, "sites", docSnap.id, "views"));
        const viewsCount = viewsSnap.size;
        const bookmarksCount = site.bookmark_count || 0;

        if (!rankings[muni]) rankings[muni] = { siteCount: 0, views: 0, bookmarks: 0 };
        rankings[muni].siteCount += 1;
        rankings[muni].views += viewsCount;
        rankings[muni].bookmarks += bookmarksCount;
      }

      const sorted = Object.entries(rankings)
        .sort(([, a], [, b]) => (b.views + b.bookmarks) - (a.views + a.bookmarks));

      if (!sorted.length) {
        rankingsContainer.innerHTML = `<p class="text-sm text-gray-500">No municipality data available.</p>`;
        return;
      }

      const maxScore = sorted[0][1].views + sorted[0][1].bookmarks || 1;
      rankingsContainer.innerHTML = "";

      sorted.forEach(([municipality, stats], index) => {
        const score = stats.views + stats.bookmarks;
        const percentage = ((score / maxScore) * 100).toFixed(0);
        let barColor = "bg-gray-400";

        if (percentage >= 90) barColor = "bg-green-500";
        else if (percentage >= 70) barColor = "bg-yellow-500";
        else if (percentage >= 50) barColor = "bg-orange-400";
        else barColor = "bg-red-400";

        const item = document.createElement("div");
        item.className = "pb-6";
        item.innerHTML = `
          <div class="flex justify-between items-center text-sm font-semibold text-gray-800 mb-1">
            <span>${index + 1}. ${municipality}</span>
            <span>${percentage}%</span>
          </div>
          <div class="w-full bg-gray-200 h-3 rounded-full overflow-hidden mb-3">
            <div class="${barColor} h-full rounded-full transition-all duration-500" style="width: ${percentage}%;"></div>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-3 gap-4 text-xs text-gray-700 pl-1 mb-3">
            <div><i class="fas fa-map-marker-alt mr-1"></i> ${stats.siteCount.toLocaleString()} sites</div>
            <div><i class="fas fa-bookmark mr-1"></i> ${stats.bookmarks.toLocaleString()} bookmarks</div>
            <div><i class="fas fa-eye mr-1"></i> ${stats.views.toLocaleString()} views</div>
          </div>
          <hr class="border-t border-gray-300">
        `;
        rankingsContainer.appendChild(item);
      });

    } catch (err) {
      console.error("Error loading municipality rankings:", err);
      rankingsContainer.innerHTML = `<p class="text-sm text-red-500">Failed to load municipality rankings.</p>`;
    }
  })();
}

document.addEventListener("DOMContentLoaded", () => {
  loadSummaryCards();
});

// =====================
// Graphs & Analytics
// =====================

async function loadGraphs(timeRange = "all") {
  const now = new Date();

  // Helper to check if a date falls within the selected range
  const isWithinRange = (date, range) => {
    if (!date) return false;
    const d = date?.toDate?.() || new Date(date);
    const diffDays = (now - d) / (1000 * 60 * 60 * 24);

    if (range === "day") return diffDays < 1;
    if (range === "week") return diffDays < 7;
    if (range === "month") return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    return true;
  };

  // Fetch sites and users
  const [sitesSnap, usersSnap] = await Promise.all([
    getDocs(collection(db, "sites")),
    getDocs(collection(db, "users"))
  ]);

  const sites = sitesSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  const users = usersSnap.docs.map(doc => doc.data());

  // -----------------------------
  // Graph 1: Site Views Over Time
  // -----------------------------
  const siteViewsData = {};

  for (const site of sites) {
    const viewsSnap = await getDocs(collection(db, "sites", site.id, "views"));
    viewsSnap.docs.forEach(v => {
      const viewData = v.data();
      const date = viewData.timestamp?.toDate?.() || new Date(viewData.last_viewed || 0);
      if (isWithinRange(date, timeRange)) {
        const key = date.toLocaleDateString();
        siteViewsData[key] = (siteViewsData[key] || 0) + 1;
      }
    });
  }

  const siteViewsLabels = Object.keys(siteViewsData).sort((a, b) => new Date(a) - new Date(b));
  const siteViewsCounts = siteViewsLabels.map(label => siteViewsData[label]);

  new Chart(document.getElementById("siteViewsChart"), {
    type: "line",
    data: {
      labels: siteViewsLabels,
      datasets: [{
        label: "Site Views",
        data: siteViewsCounts,
        borderColor: "#3B82F6",
        backgroundColor: "rgba(59,130,246,0.2)",
        tension: 0.4,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } }
    }
  });

  // -----------------------------
  // Graph 2: Top Categories
  // -----------------------------
  const categoryCounts = {};
  sites.forEach(site => {
    const cat = site.category || "Uncategorized";
    categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
  });

  new Chart(document.getElementById("topCategoriesChart"), {
    type: "bar",
    data: {
      labels: Object.keys(categoryCounts),
      datasets: [{
        label: "Number of Sites",
        data: Object.values(categoryCounts),
        backgroundColor: Object.keys(categoryCounts).map(() => `hsl(${Math.random() * 360}, 70%, 60%)`)
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } }
    }
  });

  // -----------------------------
  // Graph 3: User Growth Over Time
  // -----------------------------
  const userGrowthData = {};
  users.forEach(user => {
    const date = user.created_at?.toDate?.() || new Date(user.created_at || 0);
    if (isWithinRange(date, timeRange)) {
      const key = date.toLocaleDateString();
      userGrowthData[key] = (userGrowthData[key] || 0) + 1;
    }
  });

  const userGrowthLabels = Object.keys(userGrowthData).sort((a, b) => new Date(a) - new Date(b));
  const userGrowthCounts = userGrowthLabels.map(label => userGrowthData[label]);

  new Chart(document.getElementById("userGrowthChart"), {
    type: "line",
    data: {
      labels: userGrowthLabels,
      datasets: [{
        label: "New Users",
        data: userGrowthCounts,
        borderColor: "#10B981",
        backgroundColor: "rgba(16,185,129,0.2)",
        tension: 0.4
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } }
    }
  });

  // -----------------------------
  // Graph 4: Bookmarks vs Views
  // -----------------------------
  for (const site of sites) {
    // Count views for this site within the selected time range
    const viewsSnap = await getDocs(collection(db, "sites", site.id, "views"));
    site.views_count = viewsSnap.docs.filter(v => {
      const viewData = v.data();
      const t = viewData.timestamp?.toDate?.() || new Date(viewData.last_viewed || 0);
      return isWithinRange(t, timeRange);
    }).length;
  }

  const bookmarksViewsData = sites.map(site => ({
    site: site.site_name,
    bookmarks: site.bookmark_count || 0,
    views: site.views_count
  }));

  new Chart(document.getElementById("bookmarksViewsChart"), {
    type: "bar",
    data: {
      labels: bookmarksViewsData.map(d => d.site),
      datasets: [
        { label: "Bookmarks", data: bookmarksViewsData.map(d => d.bookmarks), backgroundColor: "#F59E0B" },
        { label: "Views", data: bookmarksViewsData.map(d => d.views), backgroundColor: "#3B82F6" }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "top" } }
    }
  });
}

// Initialize graphs on DOMContentLoaded and filter change
document.addEventListener("DOMContentLoaded", () => {
  const timeFilter = document.getElementById("timeFilter");
  if (timeFilter) {
    timeFilter.addEventListener("change", () => loadGraphs(timeFilter.value));
  }

  loadGraphs();
});

// ============================
// LOAD FEEDBACK FOR SUPER ADMIN
// ============================
export async function loadFeedback() {
  const container = document.getElementById("feedbackContainer");
  if (!container) return;

  container.innerHTML = `<p class="text-gray-500 text-sm text-center py-4">Loading feedback...</p>`;

  try {
    const querySnapshot = await getDocs(collection(db, "feedback"));

    if (querySnapshot.empty) {
      container.innerHTML = `<p class="text-gray-500 text-sm text-center py-4">No feedback available.</p>`;
      return;
    }

    let feedbackHTML = "";

    querySnapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const fullName = `${data.first_name || ""} ${data.last_name || ""}`.trim() || "Anonymous";
      const email = data.email || "N/A";
      const title = data.title || "(No Title)";
      const message = data.message || "";

      // Safe timestamp conversion
      let date = "N/A";
      const timestamp = data.created_at;
      if (timestamp) {
        if (typeof timestamp.toDate === "function") {
          date = timestamp.toDate().toLocaleDateString();
        } else if (timestamp.seconds) {
          date = new Date(timestamp.seconds * 1000).toLocaleDateString();
        } else if (typeof timestamp === "string") {
          date = new Date(timestamp).toLocaleDateString();
        }
      }

      feedbackHTML += `
        <div class="feedback-card border border-gray-200 rounded-xl p-5 bg-gray-50 hover:bg-gray-100 transition text-left">
          <div class="flex justify-between items-start mb-3">
            <div>
              <h4 class="font-semibold text-gray-800">${fullName}</h4>
              <p class="text-xs text-gray-500">${date}</p>
            </div>
            <span class="text-blue-700 font-semibold bg-blue-100 px-3 py-1 rounded-full text-xs">
              User
            </span>
          </div>

          <div class="space-y-1">
            <h5 class="font-semibold text-gray-700">${title}</h5>
            <p class="text-gray-600 leading-relaxed whitespace-pre-line">${message}</p>
          </div>
        </div>
      `;
    });

    container.innerHTML = feedbackHTML;
  } catch (err) {
    console.error("Failed to load feedback:", err);
    container.innerHTML = `<p class="text-red-500 text-sm text-center py-4">Failed to load feedback. Try again later.</p>`;
  }
}

// Call this after DOM is loaded
document.addEventListener("DOMContentLoaded", () => {
  loadFeedback();
});

// =====================
// Update Alert Function
// =====================
async function sendUpdateAlert() {
  try {
    await setDoc(doc(db, "config", "updateAlert"), {
      active: true,
      message: "A new version of this app is available. Please update to continue.",
      timestamp: serverTimestamp()
    });

    alert("Update alert sent successfully!");
  } catch (error) {
    console.error("Error:", error);
    alert("Failed to send update alert. Check console.");
  }
}

window.sendUpdateAlert = sendUpdateAlert;

// =====================
// Upload APK with Progress
// =====================
function uploadApk() {
  const fileInput = document.getElementById("apkUploadInput");
  const file = fileInput.files[0];
  const uploadStatus = document.getElementById("uploadStatus");

  if (!file) {
    uploadStatus.textContent = "Please select an APK file to upload.";
    return;
  }

  // Only allow APK files
  if (file.type !== "application/vnd.android.package-archive" && !file.name.endsWith(".apk")) {
    uploadStatus.textContent = "Invalid file type. Only .apk files are allowed.";
    return;
  }

  const apkRef = storageRef(storage, "GALA.apk");

  const uploadTask = uploadBytesResumable(apkRef, file);

  uploadTask.on(
    "state_changed",
    (snapshot) => {
      const bytesTransferred = snapshot.bytesTransferred;
      const totalBytes = snapshot.totalBytes;

      const mbTransferred = (bytesTransferred / (1024 * 1024)).toFixed(2);
      const mbTotal = (totalBytes / (1024 * 1024)).toFixed(2);
      uploadStatus.textContent = `Uploading: ${mbTransferred} MB / ${mbTotal} MB`;
    },
    (error) => {
      console.error("Upload failed:", error);
      uploadStatus.textContent = "Upload failed. Check console for details.";
    },
    async () => {
      uploadStatus.textContent = "APK uploaded successfully!";
      const url = await getDownloadURL(uploadTask.snapshot.ref);
      console.log("APK download URL:", url);
    }
  );
}

document.getElementById("uploadApkBtn").addEventListener("click", uploadApk);
