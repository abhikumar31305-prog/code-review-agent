# 📚 AI Code Review Agent - Complete Documentation

## Table of Contents

1. [Introduction](#introduction)
2. [System Requirements](#system-requirements)
3. [Installation Guide](#installation-guide)
4. [Project Structure](#project-structure)
5. [Backend Architecture](#backend-architecture)
6. [Frontend Architecture](#frontend-architecture)
7. [API Reference](#api-reference)
8. [Configuration](#configuration)
9. [Features Deep Dive](#features-deep-dive)
10. [Troubleshooting](#troubleshooting)
11. [Contributing](#contributing)

---

## Introduction

The **AI Code Review Agent** is an intelligent, multi-language code review tool that leverages AI to analyze source code for bugs, security vulnerabilities, performance issues, and coding best practices. It supports both cloud-based AI (OpenAI GPT-4) and local LLMs (via Ollama) for offline use.

### Key Capabilities

- **Multi-Language Analysis**: Python, JavaScript, TypeScript, Java, C++
- **Security Scanning**: SQL injection, XSS, hardcoded secrets, buffer overflows
- **Code Quality Metrics**: Quality scores, cyclomatic complexity, maintainability index
- **AI-Powered Suggestions**: Intelligent fix recommendations with before/after comparisons
- **Batch Processing**: Review multiple files simultaneously
- **Historical Reports**: Track code quality improvements over time

### Repository

🔗 **GitHub**: https://github.com/abhikumar31305-prog/code-review-agent

---

## System Requirements

### Minimum Requirements

| Component | Requirement |
|-----------|-------------|
| **Operating System** | Windows 10+, macOS 10.15+, Linux (Ubuntu 20.04+) |
| **Python** | 3.10 or higher |
| **Node.js** | 18.0 or higher |
| **RAM** | 4 GB minimum |
| **Disk Space** | 500 MB for installation |

### Optional Requirements

| Component | Purpose |
|-----------|---------|
| **Ollama** | Local LLM support for offline AI reviews |
| **OpenAI API Key** | Cloud AI features (GPT-4o-mini) |

---

## Installation Guide

### Step 1: Clone the Repository

```bash
git clone https://github.com/abhikumar31305-prog/code-review-agent.git
cd code-review-agent
```

### Step 2: Backend Setup

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r ../requirements.txt
```

### Step 3: Environment Configuration

Create a `.env` file in the `backend` directory:

```env
# Required for cloud AI
OPENAI_API_KEY=your-openai-api-key-here

# Optional: LLM Configuration
LLM_PROVIDER=auto          # Options: openai, ollama, auto
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
OPENAI_MODEL=gpt-4o-mini
```

### Step 4: Frontend Setup

```bash
# Navigate to frontend directory
cd ../code-review-frontend

# Install dependencies
npm install
```

### Step 5: Start the Application

**Terminal 1 - Backend:**
```bash
cd backend
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2 - Frontend:**
```bash
cd code-review-frontend
npm start
```

Access the application at **http://localhost:3000**

---

## Project Structure

```
code-review-agent/
├── backend/
│   ├── main.py                 # FastAPI application (1400+ lines)
│   ├── context_compressor.py   # Code context compression utilities
│   ├── optimizer.py            # Performance optimization functions
│   ├── review_agent.py         # Core review logic
│   ├── static_analyzer.py      # Static analysis integration
│   ├── reports/                # Stored JSON review reports
│   └── .env                    # Environment variables (not in repo)
│
├── code-review-frontend/
│   ├── public/
│   │   ├── index.html          # HTML template
│   │   └── favicon.ico         # Application icon
│   ├── src/
│   │   ├── App.js              # Main React component (900+ lines)
│   │   ├── App.css             # Glassmorphism styling
│   │   ├── index.js            # React entry point
│   │   └── index.css           # Global styles
│   └── package.json            # Node.js dependencies
│
├── docs/
│   ├── README.md               # Documentation overview
│   ├── API.md                  # API reference (500+ lines)
│   ├── CONFIGURATION.md        # Configuration guide
│   └── GETTING_STARTED.md      # Quick start guide
│
├── requirements.txt            # Python dependencies
├── README.md                   # Project overview
├── DOCUMENTATION.md            # This file
└── LICENSE                     # MIT License
```

---

## Backend Architecture

### Technology Stack

| Technology | Purpose |
|------------|---------|
| **FastAPI** | High-performance Python web framework |
| **Pydantic** | Data validation and serialization |
| **OpenAI SDK** | GPT-4 API integration |
| **HTTPX** | Async HTTP client for Ollama |
| **Pylint** | Python static analysis |
| **Bandit** | Python security analysis |

### Core Components

#### 1. Language Detection
Automatically detects programming language from code patterns:
- Keyword matching (def, class, import, etc.)
- Syntax pattern recognition
- File extension inference
- Confidence scoring

#### 2. Static Analysis
Integrates with language-specific linters:
- **Python**: Pylint + Bandit
- **JavaScript/TypeScript**: ESLint (pattern-based)
- **Java**: Pattern-based analysis
- **C++**: Memory safety checks

#### 3. Security Scanner
Detects common vulnerabilities:
- SQL Injection (CWE-89)
- Cross-Site Scripting (CWE-79)
- Hardcoded Credentials (CWE-798)
- Command Injection (CWE-78)
- Path Traversal (CWE-22)

#### 4. AI Review Engine
Generates intelligent feedback using:
- OpenAI GPT-4o-mini (cloud)
- Ollama local models (codellama, llama3.2, mistral)

#### 5. Metrics Calculator
Computes code quality metrics:
- Lines of Code (LOC) / Source Lines (SLOC)
- Cyclomatic Complexity
- Maintainability Index
- Comment Ratio

---

## Frontend Architecture

### Technology Stack

| Technology | Purpose |
|------------|---------|
| **React 19** | Modern UI framework |
| **Axios** | HTTP client for API calls |
| **CSS3** | Glassmorphism design system |

### UI Components

1. **Code Editor**: Multi-language syntax input
2. **Language Selector**: Manual or auto-detect
3. **Review Dashboard**: Comprehensive results display
4. **Quality Gauge**: Visual score indicator (0-100)
5. **Issue Cards**: Expandable vulnerability/issue details
6. **Fix Suggestions**: Before/after code comparisons

### Design System

- **Dark Theme**: Professional developer-focused design
- **Glassmorphism**: Frosted glass effect cards
- **Responsive**: Mobile and desktop compatible
- **Accessibility**: ARIA labels and keyboard navigation

---

## API Reference

### Base URL
```
http://localhost:8000
```

### Endpoints

#### Health Check
```http
GET /
```
Returns server status and version info.

#### Single File Review
```http
POST /review
Content-Type: application/json

{
  "code": "def hello():\n    print('world')",
  "language": "python"
}
```

#### Batch Review
```http
POST /review/batch
Content-Type: application/json

{
  "files": [
    {"filename": "main.py", "code": "...", "language": "python"},
    {"filename": "utils.js", "code": "...", "language": "javascript"}
  ],
  "use_local_llm": false
}
```

#### LLM Status
```http
GET /llm/status
```
Returns current LLM provider configuration and availability.

#### List Reports
```http
GET /reports?limit=10
```
Returns recent review reports.

#### Get Report
```http
GET /reports/{report_id}
```
Returns a specific report by ID.

For complete API documentation, see [docs/API.md](docs/API.md).

---

## Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `OPENAI_API_KEY` | OpenAI API key for cloud AI | - | Yes (for cloud) |
| `LLM_PROVIDER` | AI provider selection | `auto` | No |
| `OLLAMA_URL` | Ollama server URL | `http://localhost:11434` | No |
| `OLLAMA_MODEL` | Ollama model name | `llama3.2` | No |
| `OPENAI_MODEL` | OpenAI model name | `gpt-4o-mini` | No |

### LLM Provider Options

| Provider | Description |
|----------|-------------|
| `auto` | Automatically detect available provider |
| `openai` | Force OpenAI (requires API key) |
| `ollama` | Force local Ollama server |

### Setting Up Ollama (Local LLM)

1. Install Ollama from https://ollama.ai
2. Pull a model:
   ```bash
   ollama pull llama3.2
   # or for better code reviews:
   ollama pull codellama
   ```
3. Start the server:
   ```bash
   ollama serve
   ```

The application automatically detects Ollama when running.

---

## Features Deep Dive

### 1. Multi-Language Support

| Language | Static Analysis | Security | AI Review |
|----------|-----------------|----------|-----------|
| Python | ✅ Pylint + Bandit | ✅ Full | ✅ Full |
| JavaScript | ✅ Pattern-based | ✅ Full | ✅ Full |
| TypeScript | ✅ Pattern-based | ✅ Full | ✅ Full |
| Java | ✅ Pattern-based | ✅ Full | ✅ Full |
| C++ | ✅ Pattern-based | ✅ Memory safety | ✅ Full |

### 2. Security Vulnerability Detection

| Vulnerability | CWE ID | Severity |
|---------------|--------|----------|
| SQL Injection | CWE-89 | Critical |
| Command Injection | CWE-78 | Critical |
| Hardcoded Passwords | CWE-798 | Critical |
| XSS | CWE-79 | High |
| Path Traversal | CWE-22 | High |
| Insecure Deserialization | CWE-502 | High |
| Weak Cryptography | CWE-327 | Medium |

### 3. Quality Scoring System

| Grade | Score Range | Label |
|-------|-------------|-------|
| A+ | 95-100 | Excellent |
| A | 90-94 | Very Good |
| B | 80-89 | Good |
| C | 70-79 | Acceptable |
| D | 60-69 | Needs Improvement |
| F | 0-59 | Poor |

### 4. Complexity Ratings

| Complexity | Range | Risk Level |
|------------|-------|------------|
| Simple | 1-5 | Low |
| Moderate | 6-10 | Medium |
| Complex | 11-20 | High |
| Very Complex | 21+ | Very High |

---

## Troubleshooting

### Common Issues

#### Backend won't start
```
Error: No module named 'uvicorn'
```
**Solution**: Ensure virtual environment is activated and run:
```bash
pip install uvicorn fastapi
```

#### OpenAI API errors
```
Error: Invalid API key
```
**Solution**: Check `.env` file contains valid `OPENAI_API_KEY`.

#### Ollama not detected
```
LLM Status: openai (ollama unavailable)
```
**Solution**: Ensure Ollama is running:
```bash
ollama serve
```

#### Frontend build errors
```
Error: Cannot find module 'react'
```
**Solution**: Run `npm install` in the frontend directory.

#### CORS errors
```
Access-Control-Allow-Origin error
```
**Solution**: Ensure backend is running on port 8000.

### Getting Help

- **Issues**: https://github.com/abhikumar31305-prog/code-review-agent/issues
- **Discussions**: Open a GitHub discussion for questions

---

## Contributing

We welcome contributions! Here's how to get started:

### Development Setup

1. Fork the repository
2. Clone your fork:
   ```bash
   git clone https://github.com/YOUR_USERNAME/code-review-agent.git
   ```
3. Create a feature branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```
4. Make your changes
5. Test thoroughly
6. Commit with clear messages:
   ```bash
   git commit -m "Add: description of your feature"
   ```
7. Push and create a Pull Request

### Code Style

- **Python**: Follow PEP 8 guidelines
- **JavaScript/React**: Use ES6+ syntax, functional components
- **CSS**: Use BEM naming convention

### Pull Request Checklist

- [ ] Code follows project style guidelines
- [ ] All tests pass
- [ ] Documentation updated if needed
- [ ] No security vulnerabilities introduced
- [ ] Commits have clear, descriptive messages

---

## License

This project is licensed under the **MIT License**. See [LICENSE](LICENSE) for details.

---

## Acknowledgments

- [OpenAI](https://openai.com) - GPT-4 API
- [Ollama](https://ollama.ai) - Local LLM support
- [FastAPI](https://fastapi.tiangolo.com) - Backend framework
- [React](https://react.dev) - Frontend framework
- [Pylint](https://pylint.org) - Python analysis
- [Bandit](https://bandit.readthedocs.io) - Security scanning

---

<div align="center">

**Built with ❤️ by [abhikumar31305-prog](https://github.com/abhikumar31305-prog)**

⭐ Star this repo if you find it useful!

🔗 https://github.com/abhikumar31305-prog/code-review-agent

</div>
