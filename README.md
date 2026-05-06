# React Spreadsheet Engine

A powerful, production-ready Spreadsheet application built with React. This project implements a fully functional formula evaluation engine with dependency tracking, circular reference detection, and advanced Excel-like grid interactions.

## ✨ Features

### Core Engine
- **Custom Formula Parser**: A robust recursive descent parser supporting mathematical operations (BODMAS/PEMDAS) and built-in functions (`SUM`, `AVG`, `MAX`, `MIN`, `COUNT`).
- **Dependency Tracking**: Uses a Directed Acyclic Graph (DAG) and Kahn's Algorithm for topological sorting to ensure precise, efficient, and freeze-free re-evaluations.
- **Cycle Detection**: Prevents infinite loops by preemptively detecting circular references (e.g., `A1` depends on `B1`, which depends on `A1`) and safely rendering a `#CIRCULAR` error.

### Advanced Grid Interactions
- **Multi-Cell Selection**: Click and drag, or `Shift+Click`, to highlight and select contiguous cell ranges.
- **Smart Auto-Fill Handle**: Drag the bottom-right corner of a selection to automatically expand patterns and copy formulas down columns or across rows.
- **Relative Formula Shifting**: When copying and pasting formulas (via `Ctrl+C` / `Ctrl+V` or the fill handle), cell references shift automatically relative to their new position (e.g., pasting `=A1*2` one row down becomes `=A2*2`).
- **Data Persistence**: Grid size, cell data, and formulas are automatically synced to `localStorage`, allowing you to safely refresh or close the tab without data loss.

### UI / UX
- **Dynamic Resizing**: Seamlessly add or remove rows and columns with intelligent cleanup of orphaned data.
- **Formula Bar**: A dedicated top bar that mirrors the active cell in real-time for easy formula editing.
- **Visual Highlights**: Beautiful, premium UI that visually highlights precedent (green) and dependent (orange) cells when a cell is selected.
- **CSV Export**: Instantly download the current state of your grid as a perfectly formatted `.csv` file via a Data URI implementation.

## 🚀 Getting Started

### Prerequisites
Make sure you have Node.js (v18 or higher recommended) installed on your machine.

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/yourusername/react-spreadsheet-engine.git
   cd react-spreadsheet-engine
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Start the development server:**
   ```bash
   npm run dev
   ```

4. **View the app:**
   Open your browser and navigate to the URL provided in your terminal (usually `http://localhost:5173/`).

## 🛠️ Tech Stack
- **Framework**: React 18 (with Hooks)
- **Build Tool**: Vite
- **Styling**: Vanilla CSS (CSS Variables, Flexbox, CSS Grid)
- **Icons**: Lucide-React
- **Language**: TypeScript (Strict Mode)

## 🏗️ Architecture Notes
- **`engine.ts`**: Contains the Lexer, Recursive Descent Parser, and mathematical evaluation logic. It operates completely independently of the UI.
- **`useSpreadsheet.ts`**: The central state manager. It handles the DAG generation, Topological Sorting, history tracking (Undo/Redo), and `localStorage` syncing.
- **`Spreadsheet.tsx` / `Cell.tsx`**: The presentation layer handling keyboard navigation, drag events, and rendering the highly responsive grid.

## 📝 License
This project is open source and available under the [MIT License](LICENSE).
