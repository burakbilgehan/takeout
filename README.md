# Google Voice Analyzer

A web application and CLI tools to analyze your Google Voice data from Google Takeout. Process calls and text messages, generate reports, and download CSV files.

![Google Voice Analyzer](https://img.shields.io/badge/React-18-61DAFB?logo=react) ![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite) ![License](https://img.shields.io/badge/License-MIT-green)

## 🌟 Features

- **📁 ZIP Upload**: Drag & drop or click to upload your Google Takeout ZIP file
- **📞 Call Analysis**: Process placed and received calls with duration statistics
- **💬 Text Analysis**: Analyze text messages with character counts
- **📅 Date Filtering**: Filter by year, month, or custom date ranges
- **📊 Grouping**: Group results by day, week, month, or year
- **⬇️ CSV Export**: Download your processed data as CSV files
- **🔒 Privacy First**: All processing happens in your browser - no data is uploaded anywhere
- **🖥️ CLI Tools**: Node.js scripts for command-line processing

## 🚀 Live Demo

Visit the live application: **[your-username.github.io/repo-name](https://your-username.github.io/repo-name)**

---

## 💻 Web Application

### Local Development

```bash
# Clone the repository
git clone https://github.com/your-username/repo-name.git
cd repo-name

# Install dependencies
npm install

# Start development server
npm run dev
```

The app will be available at `http://localhost:5173`

### Build for Production

```bash
npm run build
```

---

## 🖥️ CLI Scripts

### Prerequisites

- Node.js 18+ installed

### Usage

**Process all calls (placed & received):**
```bash
node process-calls.js
```

**Process all text messages:**
```bash
node process-texts.js
```

**Filter by year:**
```bash
node process-calls.js 2024
node process-texts.js 2024
```

**Filter by month:**
```bash
node process-calls.js 2024-03
node process-texts.js 2024-03
```

**Filter by date range:**
```bash
node process-calls.js --start=2024-01-01 --end=2024-06-30
node process-texts.js --start=2024-03-01 --end=2024-03-31
```

**Group results:**
```bash
node process-calls.js 2024 --group=monthly
node process-texts.js --group=weekly
```

Grouping options: `daily`, `weekly`, `monthly`, `yearly`

---

## 📖 How to Use

### Step 1: Get Your Google Takeout Data

1. Go to [Google Takeout](https://takeout.google.com/)
2. Deselect all products
3. Select only **Google Voice**
4. Click "Next step" and create export
5. Download the ZIP file when ready

### Step 2: Process Your Data

**Web App:**
1. Open the web app
2. Drag & drop your ZIP file
3. Select Calls or Texts tab
4. Configure filters and grouping
5. Click Generate Report
6. Download CSV

**CLI:**
1. Extract the ZIP file so the `Calls` folder is in the same directory as the scripts
2. Run the desired script with options
3. Open the generated CSV file

---

## 📁 Project Structure

```
├── src/
│   ├── utils/
│   │   ├── callsProcessor.js   # Call data processing (browser)
│   │   ├── textsProcessor.js   # Text message processing (browser)
│   │   └── zipHandler.js       # ZIP extraction utilities
│   ├── App.jsx                 # Main React component
│   ├── App.css                 # Styles
│   └── main.jsx                # Entry point
├── .github/
│   └── workflows/
│       └── deploy.yml          # GitHub Pages deployment
├── process-calls.js            # CLI script for calls
├── process-texts.js            # CLI script for texts
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

---

## 🚀 Deployment to GitHub Pages

This project is configured for automatic deployment:

1. Push your code to the `main` branch
2. GitHub Actions will automatically build and deploy
3. Enable GitHub Pages in your repository settings:
   - Go to Settings → Pages
   - Source: "GitHub Actions"

Your site will be available at `https://your-username.github.io/repo-name/`

---

## 📊 CSV Output Format

### Calls CSV

```csv
"Total: 109 calls",,07:22:56

Receiver,Date,Duration
+1234567890,2024-01-15,00:05:23
John Smith,2024-01-16,00:12:45
```

### Texts CSV

```csv
"Total: 50 chats",,"150 messages","Avg: 120 chars/msg"

Receiver,Date,Messages Sent,Total Characters
+1234567890,2024-01-15,3,256
John Smith,2024-01-16,5,489
```

---

## 🛠️ Tech Stack

- **React 18** - UI framework
- **Vite 5** - Build tool
- **JSZip** - ZIP file handling
- **Node.js** - CLI scripts
- **GitHub Pages** - Hosting

---

## 📄 License

MIT License - feel free to use this project for any purpose.

---

**Privacy Note**: All data processing happens locally. Your Google Voice data is never uploaded to any server.
