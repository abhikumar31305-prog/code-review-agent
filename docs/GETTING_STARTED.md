# Getting Started

Get the AI Code Review Agent up and running in 5 minutes.

---

## Prerequisites

- **Python 3.10+**
- **Node.js 18+** and npm
- **Git** (optional)

For AI features, you need one of:
- OpenAI API key ([get one here](https://platform.openai.com))
- Ollama installed locally

---

## Quick Start

### 1. Clone/Download

```bash
git clone https://github.com/yourusername/code-review-agent.git
cd code-review-agent
```

### 2. Backend Setup

```bash
# Create virtual environment
cd backend
python -m venv venv

# Activate (Windows)
.\venv\Scripts\activate

# Activate (macOS/Linux)
source venv/bin/activate

# Install dependencies
pip install -r ../requirements.txt

# Create .env file
echo "OPENAI_API_KEY=your-key-here" > .env

# Start server
uvicorn main:app --reload
```

The backend runs at `http://localhost:8000`

### 3. Frontend Setup

```bash
# From project root
cd code-review-frontend

# Install dependencies
npm install

# Start dev server
npm start
```

The frontend runs at `http://localhost:3000`

---

## Offline Mode (No API Key)

For completely offline operation using Ollama:

### Install Ollama

**Windows:**
```powershell
winget install ollama.ollama
```

**macOS:**
```bash
brew install ollama
```

**Linux:**
```bash
curl -fsSL https://ollama.ai/install.sh | sh
```

### Pull a Model

```bash
ollama pull llama3.2
```

### Start Ollama

```bash
ollama serve
```

### Switch to Local Mode

In the UI, click the "Local" toggle in the header, or:

```bash
curl -X POST http://localhost:8000/llm/config \
  -d '{"provider": "ollama"}'
```

---

## Verify Installation

1. **Check Backend:**
   ```bash
   curl http://localhost:8000/
   ```
   Expected: `{"message": "Code Review Agent Backend Running 🚀", ...}`

2. **Check LLM Status:**
   ```bash
   curl http://localhost:8000/llm/status
   ```

3. **Open Frontend:**
   Navigate to `http://localhost:3000` in your browser

---

## Your First Review

### Via UI

1. Open `http://localhost:3000`
2. Click "Start Reviewing" on the landing page
3. Paste code or select files for batch mode
4. Click "Review Code"

### Via API

```bash
curl -X POST http://localhost:8000/review \
  -H "Content-Type: application/json" \
  -d '{"code": "def add(a, b):\n    return a + b"}'
```

---

## Understanding Results

The review report includes:

| Section | Description |
|---------|-------------|
| **Quality Score** | Overall grade A-F (0-100) |
| **Security Scan** | Critical vulnerabilities found |
| **Static Analysis** | Linter warnings and errors |
| **Complexity** | Cyclomatic complexity metrics |
| **AI Review** | Detailed suggestions and fixes |

### Severity Levels

- 🔴 **Critical**: Security issues, must fix
- 🟠 **High**: Bugs and major issues
- 🟡 **Medium**: Code smells, improvements
- 🔵 **Low**: Style and minor suggestions

---

## Next Steps

- [API Reference](API.md) - Full API documentation
- [Configuration](CONFIGURATION.md) - Customize settings
- [Architecture](ARCHITECTURE.md) - System design
- [Security](SECURITY.md) - Security scanning details

---

## Troubleshooting

### Backend won't start

```bash
# Check Python version
python --version  # Should be 3.10+

# Reinstall dependencies
pip install --upgrade -r requirements.txt
```

### Frontend errors

```bash
# Clear cache and reinstall
rm -rf node_modules
npm install
```

### LLM not working

```bash
# Check status
curl http://localhost:8000/llm/status

# If using Ollama, ensure it's running
ollama serve
```

### Port already in use

```bash
# Backend on different port
uvicorn main:app --port 8001

# Frontend on different port
PORT=3001 npm start
```
