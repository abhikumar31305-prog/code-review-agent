# API Reference

Base URL: `http://localhost:8000`

---

## Endpoints Overview

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Health check |
| `/languages` | GET | List supported languages |
| `/detect-language` | POST | Detect code language |
| `/review` | POST | Single file review |
| `/review/batch` | POST | Batch file review |
| `/llm/status` | GET | LLM provider status |
| `/llm/config` | POST | Update LLM config |
| `/llm/models` | GET | Available models |
| `/reports` | GET | List reports |
| `/reports/{id}` | GET | Get report |
| `/reports/{id}` | DELETE | Delete report |
| `/history` | POST | Query history |

---

## Code Review

### Single File Review

**POST** `/review`

Review a single code file.

#### Request Body

```json
{
  "code": "string",       // Required: Source code to review
  "language": "string",   // Optional: python, javascript, typescript, java, cpp
  "filename": "main.py"   // Optional: label included in the saved report
}
```

#### Response

```json
{
  "report_id": "abc123def456",
  "language": "python",
  "language_confidence": 0.95,
  "summary": {
    "functions": ["main", "helper"],
    "classes": ["MyClass"],
    "imports": ["os", "sys"]
  },
  "static_analysis": "Pylint output...",
  "classified_issues": [
    {
      "message": "Missing docstring",
      "severity": "medium",
      "line": 1,
      "code": "C0114"
    }
  ],
  "security_vulnerabilities": [
    {
      "line": 10,
      "severity": "critical",
      "name": "Hardcoded Password",
      "description": "Never hardcode passwords in source code",
      "cwe": "CWE-798",
      "code_snippet": "password = 'secret123'"
    }
  ],
  "performance_issues": [
    {
      "line": 15,
      "severity": "medium",
      "issue": "String concatenation in loop - use join()",
      "category": "performance",
      "code_snippet": "result += item"
    }
  ],
  "metrics": {
    "loc": 50,
    "sloc": 42,
    "blank_lines": 8,
    "comment_ratio": 5.0,
    "complexity": {"main": 3, "helper": 1},
    "average_complexity": 2.0,
    "complexity_rating": {"label": "Simple", "color": "#22c55e"},
    "maintainability": {"score": 75.5, "rating": "B", "label": "Good"}
  },
  "quality_score": {
    "score": 85.0,
    "grade": "B",
    "label": "Good",
    "color": "#84cc16",
    "deductions": [
      {"category": "Security", "points": 10, "icon": "🔒"}
    ],
    "breakdown": {
      "security": 30,
      "complexity": 20,
      "maintainability": 20,
      "static_analysis": 15
    }
  },
  "ai_review": {
    "review": "Overall assessment of the code...",
    "issues": [
      {
        "severity": "high",
        "category": "security",
        "line": 10,
        "description": "Hardcoded password detected",
        "suggestion": "Use environment variables"
      }
    ],
    "fix_suggestions": [
      {
        "line": 10,
        "original": "password = 'secret123'",
        "fixed": "password = os.getenv('DB_PASSWORD')",
        "explanation": "Secrets should be stored in environment variables"
      }
    ],
    "positive_aspects": [
      "Good function naming conventions",
      "Proper error handling"
    ],
    "provider": "openai"
  }
}
```

---

### Batch File Review

**POST** `/review/batch`

Review multiple files in a single request.

#### Request Body

```json
{
  "files": [
    {
      "filename": "main.py",
      "code": "def main():\n    pass",
      "language": "python"
    },
    {
      "filename": "utils.js",
      "code": "const helper = () => {};",
      "language": "javascript"
    }
  ],
  "use_local_llm": false  // Optional: Force local LLM
}
```

#### Response

```json
{
  "batch_summary": {
    "total_files": 2,
    "successful": 2,
    "failed": 0,
    "average_quality_score": 82.5,
    "overall_grade": "B",
    "total_issues": 5,
    "total_vulnerabilities": 1,
    "languages": ["python", "javascript"]
  },
  "files": [
    {
      "report_id": "abc123",
      "filename": "main.py",
      "language": "python",
      // ... same as single file response
    },
    {
      "report_id": "def456",
      "filename": "utils.js",
      "language": "javascript",
      // ... same as single file response
    }
  ]
}
```

#### Limits
- Maximum 20 files per batch

---

## Language Detection

### Detect Language

**POST** `/detect-language`

Automatically detect the programming language from code.

#### Request Body

```json
{
  "code": "const x = 5;\nconsole.log(x);"
}
```

#### Response

```json
{
  "language": "javascript",
  "confidence": 0.85
}
```

---

## LLM Management

### Get LLM Status

**GET** `/llm/status`

Check the status of available LLM providers.

#### Response

```json
{
  "current_provider": "openai",
  "config": {
    "provider_setting": "auto",
    "ollama_url": "http://localhost:11434",
    "ollama_model": "llama3.2",
    "openai_model": "gpt-4o-mini"
  },
  "openai": {
    "available": true,
    "model": "gpt-4o-mini"
  },
  "ollama": {
    "available": false,
    "url": "http://localhost:11434",
    "models": [],
    "error": "Ollama not running"
  }
}
```

---

### Update LLM Config

**POST** `/llm/config`

Update LLM configuration at runtime.

#### Request Body

```json
{
  "provider": "ollama",        // "openai", "ollama", or "auto"
  "ollama_model": "codellama", // Optional
  "openai_model": "gpt-4o"     // Optional
}
```

#### Response

```json
{
  "message": "Configuration updated",
  "config": {
    "provider": "ollama",
    "ollama_url": "http://localhost:11434",
    "ollama_model": "codellama",
    "openai_model": "gpt-4o"
  }
}
```

---

### Get Available Models

**GET** `/llm/models`

List available models for each provider.

#### Response

```json
{
  "openai": ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"],
  "ollama": ["llama3.2", "codellama", "mistral"]
}
```

---

## Reports

### List Reports

**GET** `/reports?limit=20`

List recent code review reports.

#### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `limit` | int | 20 | Max reports to return |

#### Response

```json
{
  "reports": [
    {
      "id": "abc123def456",
      "filename": "main.py",
      "timestamp": "2026-02-16T10:30:00",
      "language": "python",
      "quality_score": 85.0,
      "quality_grade": "B"
    }
  ]
}
```

---

### Get Report

**GET** `/reports/{report_id}`

Get a specific report by ID.

#### Response

Full report object (same as `/review` response).

#### Errors

- `404`: Report not found

---

### Delete Report

**DELETE** `/reports/{report_id}`

Delete a specific report.

#### Response

```json
{
  "message": "Report deleted successfully"
}
```

---

### Query History

**POST** `/history`

Query historical reports with filters.

#### Request Body

```json
{
  "language": "python",      // Optional
  "start_date": "2026-01-01T00:00:00", // Optional
  "end_date": "2026-02-16T23:59:59",   // Optional
  "min_score": 70,                       // Optional
  "limit": 10                            // Optional, max 100
}
```

---

## Utility Endpoints

### Health Check

**GET** `/`

```json
{
  "message": "Code Review Agent Backend Running 🚀",
  "supported_languages": ["python", "javascript", "typescript", "java", "cpp"]
}
```

---

### List Languages

**GET** `/languages`

```json
{
  "languages": [
    {"id": "python", "name": "Python", "icon": "🐍"},
    {"id": "javascript", "name": "JavaScript", "icon": "🟨"},
    {"id": "typescript", "name": "TypeScript", "icon": "🔷"},
    {"id": "java", "name": "Java", "icon": "☕"},
    {"id": "cpp", "name": "C++", "icon": "⚙️"}
  ]
}
```

---

## Error Responses

All endpoints return errors in this format:

```json
{
  "detail": "Error message here"
}
```

### HTTP Status Codes

| Code | Description |
|------|-------------|
| 200 | Success |
| 400 | Bad Request (invalid input) |
| 404 | Not Found |
| 422 | Validation Error |
| 500 | Internal Server Error |

---

## Rate Limits

- **OpenAI API**: Subject to your OpenAI rate limits
- **Batch Requests**: Maximum 20 files per request
- **Ollama**: No rate limits (local processing)

---

## Examples

### cURL Examples

```bash
# Health check
curl http://localhost:8000/

# Single file review
curl -X POST http://localhost:8000/review \
  -H "Content-Type: application/json" \
  -d '{"code": "print(\"hello\")", "language": "python"}'

# Batch review
curl -X POST http://localhost:8000/review/batch \
  -H "Content-Type: application/json" \
  -d '{"files": [{"filename": "test.py", "code": "x = 1"}]}'

# Check LLM status
curl http://localhost:8000/llm/status

# Switch to local LLM
curl -X POST http://localhost:8000/llm/config \
  -H "Content-Type: application/json" \
  -d '{"provider": "ollama"}'
```

### Python Examples

```python
import requests

# Single review
response = requests.post(
    "http://localhost:8000/review",
    json={"code": "def add(a, b): return a + b"}
)
print(response.json()["quality_score"])

# Batch review
response = requests.post(
    "http://localhost:8000/review/batch",
    json={
        "files": [
            {"filename": "main.py", "code": "..."},
            {"filename": "utils.py", "code": "..."}
        ]
    }
)
print(response.json()["batch_summary"])
```

### JavaScript Examples

```javascript
// Using fetch
const response = await fetch('http://localhost:8000/review', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ code: 'const x = 5;' })
});
const result = await response.json();
console.log(result.quality_score);
```
