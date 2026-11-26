# 💓 Life Pulse

![React Native](https://img.shields.io/badge/React_Native-0.74-61DAFB?style=flat-square&logo=react&logoColor=black)
![Expo](https://img.shields.io/badge/Expo-51-000020?style=flat-square&logo=expo&logoColor=white)
![NativeWind](https://img.shields.io/badge/NativeWind-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Status](https://img.shields.io/badge/Status-In%20Progress-yellow?style=flat-square)

**Life Pulse** is a productivity and lifestyle mobile app. The idea is to keep your to-dos, expenses and projects in one place, and to see at a glance how you're doing. 📱✨

This repo is the **mobile app**. The API lives here 👉 [life-pulse-api](https://github.com/abdullahaljubayer-101/life-pulse-api)

---

## ✨ Features

### 🏠 Dashboard
- Progress bars for **To-Do**, **Expense** and **Project**, each split into *Completed*, *Upcoming* and *Incomplete*

### ✅ To-Do
- Add a to-do
- Mark to-dos as done or delete them
- Synced with the backend per user

### 👤 Account
- Upload a profile image
- Update name, email and phone
- Change password

### 🔐 Auth
- Login and register
- Forgot password flow: confirm email → OTP → reset password

### 🧭 Navigation
- Drawer navigation (Home, Account, To-Do, Logout) with **Expo Router**

## 🛠️ Tech stack

| Area | Tools |
| ---- | ----- |
| Framework | React Native, Expo |
| Routing | Expo Router, React Navigation Drawer |
| UI | React Native Paper, NativeWind (Tailwind CSS), Vector Icons |
| Forms | React Hook Form |
| Backend | [life-pulse-api](https://github.com/abdullahaljubayer-101/life-pulse-api) (Express + MySQL) |

## 🚀 Getting started

```bash
git clone https://github.com/abdullahaljubayer-101/life-pulse-productivity-app.git
cd life-pulse-productivity-app
npm install
```

Create a `.env` file and point it to the API:

```env
EXPO_PUBLIC_API_URL=http://<your-local-ip>:8080
```

> 💡 Use your computer's local IP address (not `localhost`) so your phone can reach the server.

Start the app:

```bash
npm start
```

Then scan the QR code with **Expo Go**, or press `a` for Android / `i` for iOS.

## 📁 Project structure

```text
app/
├── index.js              # Welcome screen
├── auth/                 # Login, register, forgot password
└── (home)/
    ├── index.js          # Dashboard
    ├── account.js        # Profile and password
    ├── logout.js
    └── (to-do)/          # To-do list and add to-do
```

## 🗺️ Roadmap

- [ ] Group to-dos (screens are scaffolded)
- [ ] Expense tracking
- [ ] Project tracking
- [ ] Connect the dashboard to real data

---

## 🔗 Related repo

- ⚙️ Backend API: [life-pulse-api](https://github.com/abdullahaljubayer-101/life-pulse-api)

---

Made by **Abdullah Al Jubayer** · [GitHub](https://github.com/abdullahaljubayer-101) · [Portfolio](https://abdullahaljubayer.com)
