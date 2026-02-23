# CUSB Vault — Full-Stack Architecture

## Project Structure

```
cusb-vault-backend/
├── server.js                  # Express entry point
├── package.json
├── .env.example               # Copy to .env and fill in your values
├── models/
│   ├── User.js                # Mongoose User schema (bcrypt password hashing)
│   └── Resource.js            # Mongoose Resource schema
├── middleware/
│   └── auth.js                # JWT verification middleware
├── routes/
│   ├── auth.js                # POST /api/auth/register, POST /api/auth/login
│   └── resources.js           # GET/POST/DELETE /api/resources
└── frontend/
    └── app.js                 # Drop these functions into your existing app.js
```

---

## Backend Setup

### 1. Install dependencies
```bash
cd cusb-vault-backend
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
# Edit .env with your real MongoDB URI and JWT secret
```

### 3. Run the server
```bash
npm run dev      # Development (nodemon auto-restarts)
npm start        # Production
```

---

## Frontend Setup

1. Open `frontend/app.js` and update the two constants at the top:
   ```js
   const API_BASE_URL = "https://your-backend.onrender.com";
   const GAS_BRIDGE_URL = "https://script.google.com/macros/s/YOUR_ID/exec";
   ```

2. Copy the functions from `frontend/app.js` into your existing `app.js`.

3. Wire up your HTML form buttons to these functions:
   ```js
   // In login.html
   loginBtn.addEventListener("click", async () => {
     const result = await handleLogin(dept.value, code.value, pass.value);
     if (result.success) window.location.href = "index.html";
     else showError(result.message);
   });

   // In index.html (upload form)
   uploadBtn.addEventListener("click", async () => {
     const result = await handleUpload(fileInput.files[0], {
       title: titleInput.value,
       department: deptInput.value,
       semester: semesterInput.value,
       type: typeInput.value,
     });
     if (result.success) showSuccess("Upload complete!");
     else showError(result.message);
   });

   // On page load — fetch resources
   document.addEventListener("DOMContentLoaded", async () => {
     const { resources } = await fetchResources();
     resources.forEach(r => renderCard(r));
   });
   ```

---

## API Reference

| Method | Endpoint | Auth | Body |
|--------|----------|------|------|
| POST | `/api/auth/register` | None | `{ department, studentCode, password }` |
| POST | `/api/auth/login` | None | `{ department, studentCode, password }` |
| GET | `/api/resources` | None | Query: `?department=&semester=&type=` |
| POST | `/api/resources` | Bearer JWT | `{ title, department, semester, type, fileUrl }` |
| DELETE | `/api/resources/:id` | Bearer JWT | — |
| GET | `/api/health` | None | — |

---

## Security Notes

- Passwords are hashed with **bcrypt** (12 salt rounds) before storage. Plain-text passwords never touch the database.
- JWTs are signed with `JWT_SECRET`. Keep this value secret and never commit it.
- The `uploaderId` on every resource is read from the verified JWT payload — it cannot be spoofed via the request body.
- Only the original uploader (or an admin) can delete a resource.
- CORS is configured to only accept requests from `FRONTEND_ORIGIN`.
