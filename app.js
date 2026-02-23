// =============================================================================
// app.js — CUSB Vault Frontend API Integration Layer
// =============================================================================
// Drop these functions into your existing app.js.
// They handle all communication with both:
//   1. Your Google Apps Script (GAS) Bridge  → for PDF file storage
//   2. Your new Node.js backend              → for metadata + authentication
//
// SETUP: Replace the two URL constants below with your real URLs.
// =============================================================================

// ── Configuration ─────────────────────────────────────────────────────────────
const API_BASE_URL = "https://your-backend.onrender.com"; // Your Node.js server URL
const GAS_BRIDGE_URL = "https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec"; // Your GAS URL

// The key used to store the JWT in localStorage.
const TOKEN_KEY = "cv_token";
// The key used to store basic user info (optional, for displaying name etc.)
const USER_KEY = "cv_user";

// =============================================================================
// TOKEN HELPERS
// These small utilities are used throughout the file to read/write/clear the JWT.
// =============================================================================

/**
 * Retrieve the JWT from localStorage.
 * Returns null if the user is not logged in.
 */
const getToken = () => localStorage.getItem(TOKEN_KEY);

/**
 * Check if the user is currently authenticated.
 * NOTE: This only checks that a token EXISTS locally — it does not validate
 * the token's signature. The server will reject an invalid/expired token.
 */
const isAuthenticated = () => !!getToken();

/**
 * Clear the stored token and user info (used on logout).
 */
const clearSession = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
};

// =============================================================================
// PART 1: REGISTER
// =============================================================================

/**
 * handleRegister — Create a new CUSB Vault account.
 *
 * @param {string} department  - The student's department (e.g. "Computer Science")
 * @param {string} code        - The student's unique institutional code (e.g. "CST/2021/001")
 * @param {string} password    - Plain-text password (min 6 chars). Hashed on the server.
 *
 * @returns {Promise<{success: boolean, message: string}>}
 *
 * Example usage:
 *   const result = await handleRegister("Computer Science", "CST/2021/001", "mypassword");
 *   if (result.success) window.location.href = "index.html";
 */
async function handleRegister(department, code, password) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        // Tell the server we're sending JSON
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        department,
        studentCode: code, // Map "code" to the field name the backend expects
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      // The server responded with a 4xx/5xx error — surface the message to the user
      return { success: false, message: data.error || "Registration failed." };
    }

    // ── Registration successful ────────────────────────────────────────────────
    // The backend returns a token immediately so the user is auto-logged-in.
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));

    return { success: true, message: data.message, user: data.user };
  } catch (err) {
    // Network-level error (no internet, server is down, etc.)
    console.error("Registration network error:", err);
    return { success: false, message: "Network error. Please check your connection." };
  }
}

// =============================================================================
// PART 2: LOGIN
// =============================================================================

/**
 * handleLogin — Authenticate an existing user and store their JWT.
 *
 * @param {string} department  - The student's department
 * @param {string} code        - The student's unique institutional code
 * @param {string} password    - The plain-text password
 *
 * @returns {Promise<{success: boolean, message: string}>}
 *
 * Example usage:
 *   document.getElementById("loginForm").addEventListener("submit", async (e) => {
 *     e.preventDefault();
 *     const result = await handleLogin(deptInput.value, codeInput.value, passInput.value);
 *     if (result.success) window.location.href = "index.html";
 *     else showError(result.message);
 *   });
 */
async function handleLogin(department, code, password) {
  try {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        department,
        studentCode: code,
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      return { success: false, message: data.error || "Login failed." };
    }

    // ── Login successful — persist the JWT and user info ──────────────────────
    // The JWT must be sent with every protected request going forward.
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));

    return { success: true, message: data.message, user: data.user };
  } catch (err) {
    console.error("Login network error:", err);
    return { success: false, message: "Network error. Please check your connection." };
  }
}

// =============================================================================
// PART 3: UPLOAD RESOURCE
// =============================================================================

/**
 * handleUpload — Two-step upload process:
 *   Step 1: Convert the PDF to Base64 and send it to the GAS bridge for Google Drive storage.
 *   Step 2: Send the returned Google Drive URL + metadata to the Node.js backend (with JWT).
 *
 * @param {File}   file      - The File object from an <input type="file"> element
 * @param {Object} metadata  - Resource metadata
 * @param {string} metadata.title      - Human-readable title
 * @param {string} metadata.department - Department
 * @param {string} metadata.semester   - Semester (e.g. "3")
 * @param {string} metadata.type       - "notes" | "past_paper" | "textbook" | "other"
 *
 * @returns {Promise<{success: boolean, message: string, resource?: object}>}
 *
 * Example usage:
 *   const fileInput = document.getElementById("fileInput");
 *   const result = await handleUpload(fileInput.files[0], {
 *     title: "Data Structures Notes",
 *     department: "Computer Science",
 *     semester: "3",
 *     type: "notes",
 *   });
 */
async function handleUpload(file, metadata) {
  // ── Auth Guard ──────────────────────────────────────────────────────────────
  // Fail fast on the client side if there's no token, before making any network call.
  const token = getToken();
  if (!token) {
    return { success: false, message: "You must be logged in to upload resources." };
  }

  // ── Validate file type ──────────────────────────────────────────────────────
  if (!file || file.type !== "application/pdf") {
    return { success: false, message: "Only PDF files are supported." };
  }

  // ── File size guard (e.g. 20 MB max) ─────────────────────────────────────────
  const MAX_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
  if (file.size > MAX_SIZE_BYTES) {
    return { success: false, message: "File exceeds the 20 MB size limit." };
  }

  // ===========================================================================
  // STEP 1: Convert the PDF to Base64 and upload to Google Drive via GAS bridge
  // ===========================================================================
  let fileUrl;

  try {
    // FileReader converts the binary file to a Base64-encoded data URL.
    // We wrap it in a Promise so we can use async/await cleanly.
    const base64Data = await new Promise((resolve, reject) => {
      const reader = new FileReader();

      // onload fires when the read is complete
      reader.onload = () => {
        // reader.result format: "data:application/pdf;base64,JVBERi0x..."
        // We strip the prefix and keep only the raw Base64 string.
        const base64String = reader.result.split(",")[1];
        resolve(base64String);
      };

      reader.onerror = () => reject(new Error("Failed to read file."));

      // Trigger the read
      reader.readAsDataURL(file);
    });

    // Send the Base64 string + filename to your Google Apps Script bridge.
    // The GAS script should upload it to Drive and return a public shareable URL.
    const gasResponse = await fetch(GAS_BRIDGE_URL, {
      method: "POST",
      // NOTE: GAS sometimes requires "text/plain" instead of "application/json"
      // depending on how your doPost() function is written. Adjust if needed.
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: `${metadata.title.replace(/\s+/g, "_")}_${Date.now()}.pdf`,
        mimeType: "application/pdf",
        data: base64Data,        // The raw Base64 string (no data URI prefix)
      }),
    });

    if (!gasResponse.ok) {
      throw new Error(`GAS bridge returned status ${gasResponse.status}`);
    }

    const gasData = await gasResponse.json();

    // Your GAS script must return an object with a `fileUrl` property.
    // Adjust the property name below to match your actual GAS response shape.
    fileUrl = gasData.fileUrl || gasData.url || gasData.driveUrl;

    if (!fileUrl) {
      throw new Error("GAS bridge did not return a file URL.");
    }
  } catch (err) {
    console.error("GAS bridge error:", err);
    return {
      success: false,
      message: `File storage failed: ${err.message}. Please try again.`,
    };
  }

  // ===========================================================================
  // STEP 2: Send the metadata + Drive URL to your Node.js backend
  //         Include the JWT in the Authorization header.
  // ===========================================================================
  try {
    const backendResponse = await fetch(`${API_BASE_URL}/api/resources`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // ── THE CRITICAL LINE ─────────────────────────────────────────────────
        // This is how you authenticate with the backend on every protected call.
        // The "protect" middleware on the server splits "Bearer <token>" and
        // verifies the JWT, then attaches req.user to the request.
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: metadata.title,
        department: metadata.department,
        semester: metadata.semester,
        type: metadata.type,
        fileUrl: fileUrl, // The Google Drive URL from Step 1
      }),
    });

    const backendData = await backendResponse.json();

    // ── Handle token expiry ───────────────────────────────────────────────────
    if (backendResponse.status === 401) {
      clearSession(); // Remove stale token
      return {
        success: false,
        message: "Your session has expired. Please log in again.",
      };
    }

    if (!backendResponse.ok) {
      return {
        success: false,
        message: backendData.error || "Failed to save resource metadata.",
      };
    }

    return {
      success: true,
      message: backendData.message,
      resource: backendData.resource,
    };
  } catch (err) {
    console.error("Backend save error:", err);
    return {
      success: false,
      message: "Failed to save resource to the database. Please try again.",
    };
  }
}

// =============================================================================
// PART 4: FETCH RESOURCES
// =============================================================================

/**
 * fetchResources — Retrieve resources from the backend (public, no token needed).
 *
 * @param {Object} [filters={}]            - Optional filters to narrow results
 * @param {string} [filters.department]    - Filter by department
 * @param {string} [filters.semester]      - Filter by semester
 * @param {string} [filters.type]          - Filter by resource type
 *
 * @returns {Promise<{success: boolean, resources: Array, count: number}>}
 *
 * Example usage:
 *   // Fetch everything
 *   const { resources } = await fetchResources();
 *
 *   // Fetch only CS Semester 3 notes
 *   const { resources } = await fetchResources({
 *     department: "Computer Science",
 *     semester: "3",
 *     type: "notes"
 *   });
 *
 *   // Render them
 *   resources.forEach(r => renderResourceCard(r));
 */
async function fetchResources(filters = {}) {
  try {
    // ── Build Query String from filters ──────────────────────────────────────
    // e.g. { department: "CS", semester: "3" } → "?department=CS&semester=3"
    const queryParams = new URLSearchParams();

    if (filters.department) queryParams.set("department", filters.department);
    if (filters.semester)   queryParams.set("semester",   filters.semester);
    if (filters.type)       queryParams.set("type",       filters.type);

    const queryString = queryParams.toString();
    const url = `${API_BASE_URL}/api/resources${queryString ? `?${queryString}` : ""}`;

    // No Authorization header needed — this is a public endpoint.
    const response = await fetch(url, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("fetchResources error:", data.error);
      return { success: false, resources: [], count: 0, message: data.error };
    }

    return {
      success: true,
      count: data.count,
      resources: data.resources,
    };
  } catch (err) {
    console.error("fetchResources network error:", err);
    return {
      success: false,
      resources: [],
      count: 0,
      message: "Network error. Could not load resources.",
    };
  }
}

// =============================================================================
// PART 5: DELETE RESOURCE
// =============================================================================

/**
 * handleDelete — Delete a resource by ID (only the uploader can do this).
 *
 * @param {string} resourceId - The MongoDB _id of the resource to delete
 *
 * @returns {Promise<{success: boolean, message: string}>}
 *
 * Example usage:
 *   const result = await handleDelete("64f3a2b1c8d9e00012345678");
 *   if (result.success) removeCardFromUI(resourceId);
 */
async function handleDelete(resourceId) {
  const token = getToken();

  if (!token) {
    return { success: false, message: "You must be logged in to delete resources." };
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/resources/${resourceId}`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        // ── JWT in the Authorization header (same pattern as upload) ──────────
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    // Handle session expiry
    if (response.status === 401) {
      clearSession();
      return { success: false, message: "Session expired. Please log in again." };
    }

    // Handle ownership violation
    if (response.status === 403) {
      return { success: false, message: "You can only delete your own uploads." };
    }

    if (!response.ok) {
      return { success: false, message: data.error || "Deletion failed." };
    }

    return { success: true, message: data.message };
  } catch (err) {
    console.error("Delete network error:", err);
    return { success: false, message: "Network error. Deletion failed." };
  }
}

// =============================================================================
// PART 6: LOGOUT
// =============================================================================

/**
 * handleLogout — Clear the local session and redirect to the login page.
 * JWT is stateless (no server-side session to destroy), so clearing localStorage
 * is sufficient. If you later implement a token blacklist, call that endpoint here.
 */
function handleLogout() {
  clearSession();
  // Redirect to your login page
  window.location.href = "login.html";
}

// =============================================================================
// EXPORT (if using ES Modules or a bundler like Vite/Webpack)
// If you're using plain <script> tags without a bundler, REMOVE this block.
// All functions above will be automatically available as globals.
// =============================================================================
// export {
//   handleRegister,
//   handleLogin,
//   handleUpload,
//   fetchResources,
//   handleDelete,
//   handleLogout,
//   isAuthenticated,
//   getToken,
//   clearSession,
// };
