# Configuration Guide

This guide covers all configuration options for the AI Code Review Agent.

---

## Environment Variables

Create a `.env` file in the `backend/` directory:

```env
# Required for cloud AI
OPENAI_API_KEY=sk-your-api-key-here

# LLM Configuration (Optional)
LLM_PROVIDER=auto          # auto, openai, or ollama
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
OPENAI_MODEL=gpt-4o-mini
```

---

## LLM Provider Configuration

### Provider Modes

| Mode | Description |
|------|-------------|
| `auto` | Try OpenAI first, fallback to Ollama |
| `openai` | Use OpenAI API only |
| `ollama` | Use local Ollama only |

### OpenAI Setup

1. Get an API key from [platform.openai.com](https://platform.openai.com)
2. Add to `.env`:
   ```env
   OPENAI_API_KEY=sk-your-key
   OPENAI_MODEL=gpt-4o-mini
   ```

**Available OpenAI Models:**
- `gpt-4o-mini` (default, recommended)
- `gpt-4o`
- `gpt-4-turbo`
- `gpt-3.5-turbo`

### Ollama Setup (Offline Mode)

1. **Install Ollama:**
   ```bash
   # Windows
   winget install ollama.ollama
   
   # macOS
   brew install ollama
   
   # Linux
   curl -fsSL https://ollama.ai/install.sh | sh
   ```

2. **Pull a model:**
   ```bash
   ollama pull llama3.2       # General purpose
   ollama pull codellama      # Code-optimized
   ```

3. **Start Ollama:**
   ```bash
   ollama serve
   ```

4. **Configure in `.env`:**
   ```env
   LLM_PROVIDER=ollama
   OLLAMA_URL=http://localhost:11434
   OLLAMA_MODEL=llama3.2
   ```

**Recommended Ollama Models:**
| Model | Size | Best For |
|-------|------|----------|
| `llama3.2` | 2GB | General code review |
| `codellama` | 3.8GB | Code-specific tasks |
| `codellama:13b` | 7GB | Complex analysis |
| `mistral` | 4GB | Balance of speed/quality |

---

## Static Analyzer Configuration

### Python (Pylint)

The analyzer uses Pylint with these default rules. Customize in `backend/`:

```ini
# pylintrc (create if needed)
[MESSAGES CONTROL]
disable=C0114,C0115,C0116  # Disable docstring checks

[FORMAT]
max-line-length=100

[DESIGN]
max-args=10
```

### JavaScript/TypeScript (ESLint)

ESLint runs with default rules. For custom config, create `.eslintrc.json`:

```json
{
  "env": { "node": true, "es2022": true },
  "extends": "eslint:recommended",
  "rules": {
    "no-unused-vars": "warn",
    "no-console": "off"
  }
}
```

---

## Frontend Configuration

### API Base URL

In `code-review-frontend/src/App.js`, the API URL is:

```javascript
const API_BASE_URL = 'http://localhost:8000';
```

For production or different ports:

```javascript
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:8000';
```

### CORS Configuration

The backend allows CORS from all origins by default. For production, update `backend/main.py`:

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://your-domain.com"],
    allow_methods=["*"],
    allow_headers=["*"],
)
```

---

## Performance Tuning

### Batch Processing Limits

In `backend/main.py`:

```python
# Maximum files per batch
MAX_BATCH_FILES = 20

# Timeout for AI review (seconds)
AI_TIMEOUT = 60
```

### Memory Management

For large codebases:

```python
# Limit code size for review
MAX_CODE_LENGTH = 50000  # characters

# Limit stored reports
MAX_STORED_REPORTS = 100
```

---

## Security Configuration

### Security Patterns

The security scanner checks for common vulnerabilities. Patterns are defined in `backend/main.py`:

```python
SECURITY_PATTERNS = {
    "python": [
        ("password.*=.*['\"]", "Hardcoded Password"),
        (r"eval\s*\(", "Use of eval()"),
        (r"exec\s*\(", "Use of exec()"),
        # Add custom patterns...
    ]
}
```

### Quality Score Weights

Customize scoring weights:

```python
QUALITY_WEIGHTS = {
    "security": 30,      # Security issues
    "complexity": 20,    # Code complexity
    "maintainability": 20,  # MI score
    "static_analysis": 15,  # Linter issues
    "ai_review": 15      # AI-found issues
}
```

---

## Runtime Configuration

### Via API

Update LLM settings at runtime:

```bash
curl -X POST http://localhost:8000/llm/config \
  -H "Content-Type: application/json" \
  -d '{"provider": "ollama", "ollama_model": "codellama"}'
```

### Via Frontend

Use the LLM toggle in the UI:
- ☁️ **Cloud Mode**: Uses OpenAI
- 💻 **Local Mode**: Uses Ollama

---

## Docker Configuration (Optional)

### docker-compose.yml

```yaml
version: '3.8'
services:
  backend:
    build: ./backend
    ports:
      - "8000:8000"
    environment:
      - OPENAI_API_KEY=${OPENAI_API_KEY}
      - LLM_PROVIDER=auto
    depends_on:
      - ollama

  frontend:
    build: ./code-review-frontend
    ports:
      - "3000:80"
    depends_on:
      - backend

  ollama:
    image: ollama/ollama
    ports:
      - "11434:11434"
    volumes:
      - ollama_data:/root/.ollama

volumes:
  ollama_data:
```

---

## Troubleshooting

### Common Issues

| Issue | Solution |
|-------|----------|
| OpenAI 429 error | Quota exceeded - switch to Ollama or check billing |
| Ollama not available | Ensure `ollama serve` is running |
| CORS errors | Check allowed origins in backend |
| ESLint not found | Install: `npm install -g eslint` |

### Debug Mode

Enable verbose logging:

```python
import logging
logging.basicConfig(level=logging.DEBUG)
```

### Check Status

```bash
# Check backend
curl http://localhost:8000/

# Check LLM providers
curl http://localhost:8000/llm/status
```
