# 🛍️ Boutique POS Pro

**Boutique POS Pro** is a professional, full-stack Point of Sale and Inventory Management System designed specifically for high-end retail boutiques. It combines a sleek, modern aesthetic with powerful functionality to streamline shop operations.

---

## ✨ Features

### 🏢 Management & Administration
- **Advanced Dashboard**: Real-time sales metrics, revenue analytics, and performance trends using dynamic charts.
- **Role-Based Access Control**: Secure login system with dedicated interfaces for **Admins** and **Cashiers**.
- **User Management**: Admins can create, manage, and delete staff accounts.
- **System Settings**: Customize tax rates, business branding, and low-stock thresholds.

### 📦 Inventory & Products
- **Comprehensive CRUD**: Add, edit, and delete products with ease.
- **Smart Tracking**: Automated SKU generation and stock level monitoring.
- **Multidimensional Products**: Support for multiple sizes, colors, and category classifications.
- **Digital Asset Management**: Built-in image upload and storage system.
- **Low Stock Alerts**: Visual indicators for items needing replenishment.

### 💳 Point of Sale (POS)
- **Fluid Interface**: High-performance, keyboard-friendly checkout experience.
- **Dynamic Cart**: Real-time tax calculations and item management.
- **Customer Loyalty**: Link sales to a customer database with tiered membership levels.
- **Digital Receipts**: Instant PDF receipt generation and professional print-ready templates.

### 📊 Reporting
- **Sales Ledger**: Exhaustive record of every transaction with itemized breakdowns.
- **Daily Settlements**: Dedicated cashier reports for daily revenue reconciliation.
- **Inventory Metrics**: Track top-selling categories and stock valuation.

---

## 🛠️ Tech Stack

### Frontend
- **React 19**: Modern declarative UI framework.
- **Vite**: Ultra-fast build tool and development server.
- **Tailwind CSS 4**: Functional, utility-first styling for a premium aesthetic.
- **Motion**: Fluid layout animations and page transitions.
- **Lucide React**: Crisp, modern iconography.
- **Recharts**: Responsive data visualization.

### Backend
- **Node.js & Express**: Robust and scalable server architecture.
- **SQLite (better-sqlite3)**: High-performance, persistent local database.
- **Multer**: Secure file and image processing.
- **Bcrypt.js**: Industry-standard password hashing and security.

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (Version 18 or higher)
- [npm](https://www.npmjs.com/) (Installed automatically with Node.js)

### Installation

1. **Clone the Repository**
   ```bash
   git clone https://github.com/yourusername/boutique-pos-pro.git
   cd boutique-pos-pro
   ```

2. **Install Dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Create a `.env` file in the root directory and add:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   APP_URL=http://localhost:3000
   ```

4. **Initialize Database**
   The application uses SQLite. The database schema and initial seed data (default users) are automatically generated when you start the server for the first time.

### Running the Project

- **Development Mode** (with Vite):
  ```bash
  npm run dev
  ```
  The app will be accessible at `http://localhost:3000`.

- **Production Build**:
  ```bash
  npm run build
  npm start
  ```

---

## 👤 Default Credentials

The system comes pre-seeded with the following accounts for testing:

| Role | Username | Password |
| :--- | :--- | :--- |
| **Administrator** | `admin` | `admin123` |
| **Cashier** | `cashier` | `cashier123` |

---

## 📂 Folder Structure

```text
├── src/                # React Frontend Application
│   ├── components/     # High-level UI Views (Dashboard, POS, etc.)
│   ├── App.tsx         # Main entry point and routing logic
│   └── index.css       # Global styling & Tailwind configuration
├── server.ts           # Express Backend & SQLite Database Logic
├── uploads/            # Persistent storage for product images
├── boutique.db         # SQLite Database file (Generated at first run)
├── package.json        # Project metadata and dependencies
├── vite.config.ts      # Vite configuration
└── tsconfig.json       # TypeScript compiler settings
```

---

## 📸 Screenshots

*(Add your screenshots here to showcase the UI)*

- **Dashboard**: Professional metrics and charts.
- **POS**: The high-performance checkout screen.
- **Inventory**: Product management list.

---

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

---

## 🤝 Support

For support or feedback, please reach out via the [GitHub Issues](https://github.com/yourusername/boutique-pos-pro/issues) page.
