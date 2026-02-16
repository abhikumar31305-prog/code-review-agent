# 🔍 AI Code Review Agent

<div align="center">

![Python](https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19+-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![OpenAI](https://img.shields.io/badge/OpenAI-GPT--4-412991?style=for-the-badge&logo=openai&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-Local_LLM-000000?style=for-the-badge)

**An intelligent, multi-language code review tool powered by AI with support for both cloud and local LLMs.**

[Features](#-features) • [Quick Start](#-quick-start) • [Documentation](docs/README.md) • [API Reference](docs/API.md)

</div>

---

## ✨ Features

### 🌐 Multi-Language Support
- **Python** 🐍 - Pylint integration with PEP 8 analysis
- **JavaScript** 🟨 - ESLint with ES6+ best practices
- **TypeScript** 🔷 - Type safety and interface design review
- **Java** ☕ - SOLID principles and exception handling
- **C++** ⚙️ - Memory management and modern C++ features

### 🛡️ Security Analysis
- SQL injection detection
- XSS vulnerability scanning
- Hardcoded secrets detection
- Buffer overflow risks (C++)
- CWE reference tagging

### 📊 Code Quality Metrics
- **Quality Score** (0-100) with letter grades (A-F)
- **Cyclomatic Complexity** analysis
- **Maintainability Index** calculation
- Lines of Code (LOC) and Source Lines (SLOC)

### 🤖 AI-Powered Reviews
- **Cloud AI**: OpenAI GPT-4o-mini (default)
- **Local LLM**: Ollama support for offline use
- Structured feedback with severity levels
- AI-generated fix suggestions
- Positive aspects highlighting

### 📁 Batch Processing
- Review multiple files in one request
- Aggregated statistics and scoring
- Per-file detailed breakdowns

### 📜 Historical Reports
- Automatic report storage
- Query and compare past reviews
- Track code quality over time

---

## 🚀 Quick Start

### Prerequisites
- Python 3.10+
- Node.js 18+
- (Optional) Ollama for local LLM support

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/code-review-agent.git
cd code-review-agent

# Backend setup
cd backend
python -m venv venv
venv\Scripts\activate  # Windows
# source venv/bin/activate  # Linux/Mac
pip install -r ../requirements.txt

# Create .env file
echo "OPENAI_API_KEY=your-api-key-here" > .env

# Frontend setup
cd ../code-review-frontend
npm install
```

### Running the Application

```bash
# Terminal 1: Start Backend (from backend folder)
uvicorn main:app --reload --port 8000

# Terminal 2: Start Frontend (from code-review-frontend folder)
npm start
```

Open http://localhost:3000 in your browser.

---

## 🏗️ Architecture

```
code-review-agent/
├── backend/
│   ├── main.py              # FastAPI application (1400+ lines)
│   ├── reports/             # Stored review reports (JSON)
│   └── .env                 # Environment variables
├── code-review-frontend/
│   ├── src/
│   │   ├── App.js           # React application
│   │   └── App.css          # Styling (glassmorphism theme)
│   └── package.json
├── docs/                    # Documentation
│   ├── README.md            # Full documentation
│   ├── API.md               # API reference
│   └── CONFIGURATION.md     # Configuration guide
├── requirements.txt         # Python dependencies
└── README.md
```

---

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `OPENAI_API_KEY` | OpenAI API key | (required for cloud AI) |
| `LLM_PROVIDER` | "openai", "ollama", or "auto" | `auto` |
| `OLLAMA_URL` | Ollama server URL | `http://localhost:11434` |
| `OLLAMA_MODEL` | Ollama model name | `llama3.2` |
| `OPENAI_MODEL` | OpenAI model name | `gpt-4o-mini` |

### Using Local LLM (Ollama)

```bash
# Install Ollama from https://ollama.ai
# Pull a model
ollama pull llama3.2
# or for better code reviews:
ollama pull codellama

# Start Ollama server
ollama serve
```

The application will automatically detect and use Ollama when available.

---

## 📖 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/review` | POST | Single file code review |
| `/review/batch` | POST | Batch file review (up to 20 files) |
| `/detect-language` | POST | Language detection |
| `/llm/status` | GET | LLM provider status |
| `/llm/config` | POST | Update LLM configuration |
| `/llm/models` | GET | List available models |
| `/reports` | GET | List recent reports |
| `/reports/{id}` | GET | Get specific report |
| `/reports/{id}` | DELETE | Delete a report |

See [API Documentation](docs/API.md) for complete reference.

---

## 🎯 Usage Examples

### Single File Review

```bash
curl -X POST http://localhost:8000/review \
  -H "Content-Type: application/json" \
  -d '{"code": "def hello():\n    print(\"world\")", "language": "python"}'
```

### Batch Review

```bash
curl -X POST http://localhost:8000/review/batch \
  -H "Content-Type: application/json" \
  -d '{
    "files": [
      {"filename": "main.py", "code": "...", "language": "python"},
      {"filename": "utils.js", "code": "...", "language": "javascript"}
    ],
    "use_local_llm": false
  }'
```

### Check LLM Status

```bash
curl http://localhost:8000/llm/status
```

---

## 📸 Screenshots

### Landing Page
- Modern dark theme with glassmorphism effects
- Multi-language support badges
- LLM status indicator (Cloud/Local)
- Single file and batch mode options

### Code Review Results
- **Quality Score Gauge** - Visual 0-100 score with grade
- **Code Metrics Dashboard** - LOC, complexity, maintainability
- **Security Vulnerabilities** - Severity badges with CWE references
- **Performance Issues** - Memory and performance warnings
- **AI Fix Suggestions** - Before/after code comparisons
- **Positive Aspects** - What's done well in the code

---

## 🧪 Testing

```bash
# Test backend health
curl http://localhost:8000/

# Test language detection
curl -X POST http://localhost:8000/detect-language \
  -H "Content-Type: application/json" \
  -d '{"code": "const x = 5;"}'
```

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [OpenAI](https://openai.com) for GPT API
- [Ollama](https://ollama.ai) for local LLM support
- [FastAPI](https://fastapi.tiangolo.com) for the backend framework
- [React](https://react.dev) for the frontend framework
- [Pylint](https://pylint.org), [ESLint](https://eslint.org) for static analysis

---

<div align="center">

**Made with ❤️ for better code quality**

⭐ Star this repo if you find it useful!

</div>
