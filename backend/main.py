from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

import ast
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import httpx
import asyncio
import shutil
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
from typing import Optional, List

load_dotenv()

try:
    from openai import OpenAI
except ImportError:
    OpenAI = None

# ==============================
# FastAPI App
# ==============================

app = FastAPI(
    title="Code Review Agent API",
    version="1.0.0",
    description="Static-analysis and optional AI-assisted code review API.",
)

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

RATE_BUCKETS = defaultdict(list)

@app.middleware("http")
async def protect_requests(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_BATCH_BYTES:
                return JSONResponse(status_code=413, content={"detail": "Request body exceeds the size limit."})
        except ValueError:
            pass

    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = RATE_BUCKETS[client_ip]
    bucket[:] = [timestamp for timestamp in bucket if now - timestamp < 60]
    if len(bucket) >= RATE_LIMIT_PER_MINUTE and request.url.path not in {"/", "/health", "/ready"}:
        return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded. Please retry later."})
    bucket.append(now)

    return await call_next(request)

@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    return JSONResponse(
        status_code=422,
        content={"detail": "Invalid request.", "errors": exc.errors()},
    )

@app.exception_handler(Exception)
async def internal_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal processing error occurred."},
    )

# ==============================
# Constants & Configuration
# ==============================

REPORTS_DIR = Path(__file__).parent / "reports"
REPORTS_DIR.mkdir(exist_ok=True)

SEVERITY_LEVELS = {
    "critical": {"weight": 4, "color": "#dc2626", "icon": "🔴"},
    "high": {"weight": 3, "color": "#ea580c", "icon": "🟠"},
    "medium": {"weight": 2, "color": "#eab308", "icon": "🟡"},
    "low": {"weight": 1, "color": "#22c55e", "icon": "🟢"},
    "info": {"weight": 0, "color": "#3b82f6", "icon": "🔵"},
}

# LLM Configuration
LLM_CONFIG = {
    "provider": os.getenv("LLM_PROVIDER", "auto"),  # "openai", "ollama", "auto"
    "ollama_url": os.getenv("OLLAMA_URL", "http://localhost:11434"),
    "ollama_model": os.getenv("OLLAMA_MODEL", "llama3.2"),  # or codellama, mistral, etc.
    "openai_model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
}

# Thread pool for batch processing
BATCH_EXECUTOR = ThreadPoolExecutor(max_workers=4)

# ==============================
# Input Models
# ==============================

MAX_CODE_BYTES = int(os.getenv("MAX_CODE_BYTES", "100000"))
MAX_BATCH_BYTES = int(os.getenv("MAX_BATCH_BYTES", "500000"))
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "60"))


class CodeInput(BaseModel):
    code: str = Field(min_length=1, max_length=MAX_CODE_BYTES)
    language: str | None = Field(default=None, max_length=20)
    filename: str | None = Field(default=None, min_length=1, max_length=255)

class FileInput(BaseModel):
    filename: str = Field(min_length=1, max_length=255)
    code: str = Field(min_length=1, max_length=MAX_CODE_BYTES)
    language: str | None = Field(default=None, max_length=20)

class BatchCodeInput(BaseModel):
    files: List[FileInput] = Field(min_length=1, max_length=20)
    use_local_llm: bool = False

class LLMConfigUpdate(BaseModel):
    provider: str | None = None  # "openai", "ollama", "auto"
    ollama_model: str | None = None
    openai_model: str | None = None

class HistoryQuery(BaseModel):
    code_hash: str | None = None
    language: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    min_score: float | None = Field(default=None, ge=0, le=100)
    limit: int = Field(default=10, ge=1, le=100)

# ==============================
# Language Detection
# ==============================

LANGUAGE_PATTERNS = {
    "python": {
        "keywords": [r'\bdef\s+\w+\s*\(', r'\bclass\s+\w+\s*[:\(]', r'\bimport\s+\w+', r'\bfrom\s+\w+\s+import', 
                    r'\bif\s+__name__\s*==', r'\bprint\s*\(', r'\bself\.', r'^\s*#.*', r'\belif\b', r'\bexcept\s*:'],
        "extensions": [".py"],
        "weight": 0
    },
    "javascript": {
        "keywords": [r'\bconst\s+\w+\s*=', r'\blet\s+\w+\s*=', r'\bvar\s+\w+\s*=', r'\bfunction\s+\w+\s*\(',
                    r'=>', r'\bconsole\.log\s*\(', r'\brequire\s*\(', r'\bmodule\.exports', 
                    r'\basync\s+function', r'\bawait\s+', r'===', r'!=='],
        "extensions": [".js", ".mjs"],
        "weight": 0
    },
    "typescript": {
        "keywords": [r':\s*(string|number|boolean|any|void|never)\b', r'\binterface\s+\w+', r'\btype\s+\w+\s*=',
                    r'<\w+>', r'\bas\s+\w+', r'\bexport\s+interface', r'\bexport\s+type', 
                    r'\bReadonly<', r'\bPartial<', r'\bPick<', r':\s*\w+\[\]'],
        "extensions": [".ts", ".tsx"],
        "weight": 0
    },
    "java": {
        "keywords": [r'\bpublic\s+class\s+\w+', r'\bprivate\s+\w+', r'\bprotected\s+\w+', 
                    r'\bstatic\s+void\s+main', r'\bSystem\.out\.print', r'\bimport\s+java\.',
                    r'\bextends\s+\w+', r'\bimplements\s+\w+', r'@Override', r'\bnew\s+\w+\s*\('],
        "extensions": [".java"],
        "weight": 0
    },
    "cpp": {
        "keywords": [r'#include\s*<\w+>', r'#include\s*"\w+\.h"', r'\bstd::', r'\bcout\s*<<', r'\bcin\s*>>',
                    r'\bint\s+main\s*\(', r'\bvoid\s+\w+\s*\(', r'\bnamespace\s+\w+', 
                    r'\btemplate\s*<', r'::\w+', r'\bvector<', r'\bstring\s+\w+\s*='],
        "extensions": [".cpp", ".cc", ".cxx", ".hpp", ".h"],
        "weight": 0
    }
}

def detect_language(code: str) -> tuple[str, float]:
    """
    Detect programming language from code content.
    Returns (language, confidence_score)
    """
    scores = {lang: 0 for lang in LANGUAGE_PATTERNS}
    
    for lang, patterns in LANGUAGE_PATTERNS.items():
        for pattern in patterns["keywords"]:
            matches = re.findall(pattern, code, re.MULTILINE | re.IGNORECASE)
            scores[lang] += len(matches)
    
    # Normalize scores
    total = sum(scores.values())
    if total == 0:
        return ("python", 0.0)  # Default to Python
    
    best_lang = max(scores, key=scores.get)
    confidence = scores[best_lang] / total if total > 0 else 0
    
    # TypeScript vs JavaScript disambiguation
    if best_lang == "javascript" and scores["typescript"] > 0:
        # If we have TypeScript-specific patterns, prefer TypeScript
        ts_specific = scores["typescript"]
        if ts_specific >= 2 or (ts_specific >= 1 and scores["javascript"] < 5):
            best_lang = "typescript"
            confidence = scores["typescript"] / total
    
    return (best_lang, round(confidence, 2))

# ==============================
# Context Compression (Multi-language)
# ==============================

def compress_python(code: str) -> dict:
    """Parse Python code using AST"""
    try:
        tree = ast.parse(code)
    except SyntaxError as e:
        return {"error": f"Syntax error: {str(e)}", "functions": [], "classes": [], "imports": []}

    summary = {"functions": [], "classes": [], "imports": []}

    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef):
            summary["functions"].append(node.name)
        elif isinstance(node, ast.ClassDef):
            summary["classes"].append(node.name)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            if isinstance(node, ast.Import):
                summary["imports"].extend(alias.name for alias in node.names)
            else:
                summary["imports"].append(node.module or "")

    return summary

def compress_javascript(code: str) -> dict:
    """Parse JavaScript/TypeScript code using regex"""
    summary = {"functions": [], "classes": [], "imports": []}
    
    # Functions: function name(), const name = () =>, const name = function()
    func_patterns = [
        r'\bfunction\s+(\w+)\s*\(',
        r'\b(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>',
        r'\b(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?function',
        r'\b(\w+)\s*:\s*(?:async\s*)?\([^)]*\)\s*=>',  # object method shorthand
    ]
    for pattern in func_patterns:
        matches = re.findall(pattern, code)
        summary["functions"].extend(matches)
    
    # Classes
    class_pattern = r'\bclass\s+(\w+)'
    summary["classes"] = re.findall(class_pattern, code)
    
    # Imports
    import_patterns = [
        r'import\s+.*?\s+from\s+[\'"]([^\'"]+)[\'"]',
        r'require\s*\(\s*[\'"]([^\'"]+)[\'"]\s*\)',
    ]
    for pattern in import_patterns:
        matches = re.findall(pattern, code)
        summary["imports"].extend(matches)
    
    # Deduplicate
    summary["functions"] = list(set(summary["functions"]))
    summary["classes"] = list(set(summary["classes"]))
    summary["imports"] = list(set(summary["imports"]))
    
    return summary

def compress_java(code: str) -> dict:
    """Parse Java code using regex"""
    summary = {"functions": [], "classes": [], "imports": []}
    
    # Classes
    class_pattern = r'\b(?:public|private|protected)?\s*(?:abstract|final)?\s*class\s+(\w+)'
    summary["classes"] = re.findall(class_pattern, code)
    
    # Methods
    method_pattern = r'\b(?:public|private|protected)?\s*(?:static)?\s*(?:\w+)\s+(\w+)\s*\([^)]*\)\s*(?:throws\s+\w+)?\s*\{'
    summary["functions"] = re.findall(method_pattern, code)
    
    # Imports
    import_pattern = r'import\s+([\w.]+);'
    summary["imports"] = re.findall(import_pattern, code)
    
    # Filter out common false positives
    summary["functions"] = [f for f in summary["functions"] if f not in ['if', 'while', 'for', 'switch', 'catch']]
    
    return summary

def compress_cpp(code: str) -> dict:
    """Parse C++ code using regex"""
    summary = {"functions": [], "classes": [], "imports": []}
    
    # Classes/structs
    class_pattern = r'\b(?:class|struct)\s+(\w+)'
    summary["classes"] = re.findall(class_pattern, code)
    
    # Functions (not inside class)
    func_pattern = r'\b(?:\w+(?:\s*[*&])?)\s+(\w+)\s*\([^)]*\)\s*(?:const)?\s*\{'
    all_funcs = re.findall(func_pattern, code)
    summary["functions"] = [f for f in all_funcs if f not in ['if', 'while', 'for', 'switch', 'catch']]
    
    # Includes
    include_pattern = r'#include\s*[<"]([^>"]+)[>"]'
    summary["imports"] = re.findall(include_pattern, code)
    
    return summary

def compress_code(code: str, language: str) -> dict:
    """Route to appropriate parser based on language"""
    parsers = {
        "python": compress_python,
        "javascript": compress_javascript,
        "typescript": compress_javascript,  # Same parser works for both
        "java": compress_java,
        "cpp": compress_cpp,
    }
    
    parser = parsers.get(language, compress_python)
    result = parser(code)
    result["language"] = language
    return result

# ==============================
# Security Vulnerability Detection
# ==============================

SECURITY_PATTERNS = {
    "python": [
        {"pattern": r'\beval\s*\(', "severity": "critical", "name": "Eval Usage", "description": "eval() can execute arbitrary code - major security risk", "cwe": "CWE-94"},
        {"pattern": r'\bexec\s*\(', "severity": "critical", "name": "Exec Usage", "description": "exec() can execute arbitrary code - major security risk", "cwe": "CWE-94"},
        {"pattern": r'\b__import__\s*\(', "severity": "high", "name": "Dynamic Import", "description": "__import__() with user input can be dangerous", "cwe": "CWE-94"},
        {"pattern": r'pickle\.loads?\s*\(', "severity": "critical", "name": "Unsafe Deserialization", "description": "pickle can execute arbitrary code during deserialization", "cwe": "CWE-502"},
        {"pattern": r'yaml\.load\s*\([^)]*\)', "severity": "high", "name": "Unsafe YAML Load", "description": "Use yaml.safe_load() instead of yaml.load()", "cwe": "CWE-502"},
        {"pattern": r'subprocess\.(?:call|run|Popen)\s*\([^)]*shell\s*=\s*True', "severity": "high", "name": "Shell Injection Risk", "description": "shell=True can allow command injection", "cwe": "CWE-78"},
        {"pattern": r'os\.system\s*\(', "severity": "high", "name": "OS Command Execution", "description": "os.system() is vulnerable to command injection", "cwe": "CWE-78"},
        {"pattern": r'input\s*\(\s*\)', "severity": "medium", "name": "Unsanitized Input", "description": "User input should be validated before use", "cwe": "CWE-20"},
        {"pattern": r'\.format\s*\([^)]*\)|f[\'"][^\'"]*\{', "severity": "low", "name": "String Formatting", "description": "Ensure user input in format strings is sanitized", "cwe": "CWE-134"},
        {"pattern": r'password\s*=\s*[\'"][^\'"]+[\'"]', "severity": "critical", "name": "Hardcoded Password", "description": "Never hardcode passwords in source code", "cwe": "CWE-798"},
        {"pattern": r'(api_key|secret|token)\s*=\s*[\'"][^\'"]+[\'"]', "severity": "critical", "name": "Hardcoded Secret", "description": "Secrets should be in environment variables", "cwe": "CWE-798"},
        {"pattern": r'md5\s*\(|hashlib\.md5', "severity": "medium", "name": "Weak Hash Algorithm", "description": "MD5 is cryptographically broken - use SHA-256+", "cwe": "CWE-328"},
        {"pattern": r'random\.\w+\s*\(', "severity": "medium", "name": "Insecure Random", "description": "Use secrets module for cryptographic purposes", "cwe": "CWE-330"},
    ],
    "javascript": [
        {"pattern": r'\beval\s*\(', "severity": "critical", "name": "Eval Usage", "description": "eval() can execute arbitrary code", "cwe": "CWE-94"},
        {"pattern": r'innerHTML\s*=', "severity": "high", "name": "XSS Risk (innerHTML)", "description": "innerHTML can lead to XSS attacks", "cwe": "CWE-79"},
        {"pattern": r'document\.write\s*\(', "severity": "high", "name": "XSS Risk (document.write)", "description": "document.write can lead to XSS", "cwe": "CWE-79"},
        {"pattern": r'\.html\s*\([^)]+\)', "severity": "medium", "name": "XSS Risk (jQuery html)", "description": "jQuery .html() can lead to XSS", "cwe": "CWE-79"},
        {"pattern": r'new\s+Function\s*\(', "severity": "critical", "name": "Dynamic Function", "description": "new Function() is similar to eval()", "cwe": "CWE-94"},
        {"pattern": r'setTimeout\s*\(\s*[\'"]', "severity": "high", "name": "setTimeout String", "description": "setTimeout with string argument acts like eval", "cwe": "CWE-94"},
        {"pattern": r'(password|secret|api_key|token)\s*[:=]\s*[\'"][^\'"]+[\'"]', "severity": "critical", "name": "Hardcoded Secret", "description": "Secrets should be in environment variables", "cwe": "CWE-798"},
        {"pattern": r'https?://[^\s\'"]+', "severity": "info", "name": "Hardcoded URL", "description": "Consider using configuration for URLs", "cwe": "CWE-1188"},
    ],
    "typescript": [],  # Will inherit from javascript
    "java": [
        {"pattern": r'Runtime\.getRuntime\(\)\.exec\s*\(', "severity": "high", "name": "Command Execution", "description": "Runtime.exec() can be vulnerable to injection", "cwe": "CWE-78"},
        {"pattern": r'ProcessBuilder', "severity": "medium", "name": "Process Builder", "description": "Ensure ProcessBuilder arguments are sanitized", "cwe": "CWE-78"},
        {"pattern": r'ObjectInputStream', "severity": "high", "name": "Unsafe Deserialization", "description": "ObjectInputStream can execute malicious code", "cwe": "CWE-502"},
        {"pattern": r'\.createStatement\s*\(\s*\)', "severity": "high", "name": "SQL Injection Risk", "description": "Use PreparedStatement instead of Statement", "cwe": "CWE-89"},
        {"pattern": r'executeQuery\s*\([^)]*\+', "severity": "critical", "name": "SQL Injection", "description": "String concatenation in SQL query", "cwe": "CWE-89"},
        {"pattern": r'(password|secret)\s*=\s*"[^"]+"', "severity": "critical", "name": "Hardcoded Secret", "description": "Never hardcode secrets", "cwe": "CWE-798"},
        {"pattern": r'catch\s*\([^)]+\)\s*\{\s*\}', "severity": "medium", "name": "Empty Catch Block", "description": "Empty catch blocks hide errors", "cwe": "CWE-390"},
    ],
    "cpp": [
        {"pattern": r'\bgets\s*\(', "severity": "critical", "name": "Buffer Overflow (gets)", "description": "gets() is unsafe - use fgets()", "cwe": "CWE-120"},
        {"pattern": r'\bstrcpy\s*\(', "severity": "high", "name": "Buffer Overflow (strcpy)", "description": "strcpy is unsafe - use strncpy()", "cwe": "CWE-120"},
        {"pattern": r'\bsprintf\s*\(', "severity": "high", "name": "Buffer Overflow (sprintf)", "description": "sprintf is unsafe - use snprintf()", "cwe": "CWE-120"},
        {"pattern": r'\bscanf\s*\([^)]*%s', "severity": "high", "name": "Buffer Overflow (scanf)", "description": "scanf %s is unsafe - specify width", "cwe": "CWE-120"},
        {"pattern": r'\bmalloc\s*\([^)]*\)\s*;(?!\s*if)', "severity": "medium", "name": "Unchecked Malloc", "description": "Check malloc return value for NULL", "cwe": "CWE-252"},
        {"pattern": r'\bfree\s*\([^)]+\)[^}]*\bfree\s*\(', "severity": "high", "name": "Double Free Risk", "description": "Potential double free vulnerability", "cwe": "CWE-415"},
        {"pattern": r'system\s*\(', "severity": "high", "name": "Command Execution", "description": "system() can be vulnerable to injection", "cwe": "CWE-78"},
        {"pattern": r'#define\s+PASSWORD', "severity": "critical", "name": "Hardcoded Password", "description": "Never hardcode passwords", "cwe": "CWE-798"},
    ]
}
SECURITY_PATTERNS["typescript"] = SECURITY_PATTERNS["javascript"]

def detect_security_vulnerabilities(code: str, language: str) -> list[dict]:
    """Detect security vulnerabilities in code"""
    vulnerabilities = []
    patterns = SECURITY_PATTERNS.get(language, [])
    lines = code.split('\n')
    
    for pattern_info in patterns:
        for i, line in enumerate(lines, 1):
            if re.search(pattern_info["pattern"], line, re.IGNORECASE):
                vulnerabilities.append({
                    "line": i,
                    "severity": pattern_info["severity"],
                    "name": pattern_info["name"],
                    "description": pattern_info["description"],
                    "cwe": pattern_info.get("cwe", ""),
                    "code_snippet": line.strip()[:100],
                    "detection_source": "deterministic-pattern",
                    "verification_status": "heuristic",
                })
    
    # Sort by severity
    severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3, "info": 4}
    vulnerabilities.sort(key=lambda x: severity_order.get(x["severity"], 5))
    
    return vulnerabilities

# ==============================
# Cyclomatic Complexity & Maintainability
# ==============================

def calculate_cyclomatic_complexity_python(code: str) -> dict:
    """Calculate cyclomatic complexity for Python code"""
    try:
        tree = ast.parse(code)
    except SyntaxError:
        return {"error": "Syntax error - cannot calculate complexity"}
    
    complexity_per_function = {}
    
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            complexity = 1  # Base complexity
            for child in ast.walk(node):
                # Count decision points
                if isinstance(child, (ast.If, ast.While, ast.For, ast.ExceptHandler)):
                    complexity += 1
                elif isinstance(child, ast.BoolOp):
                    complexity += len(child.values) - 1
                elif isinstance(child, (ast.And, ast.Or)):
                    complexity += 1
                elif isinstance(child, ast.comprehension):
                    complexity += 1
                    if child.ifs:
                        complexity += len(child.ifs)
            complexity_per_function[node.name] = complexity
    
    return complexity_per_function

def calculate_cyclomatic_complexity(code: str, language: str) -> dict:
    """Calculate cyclomatic complexity using pattern matching for non-Python"""
    if language == "python":
        return calculate_cyclomatic_complexity_python(code)
    
    # Pattern-based complexity for other languages
    decision_patterns = {
        "javascript": [r'\bif\s*\(', r'\belse\s+if\s*\(', r'\bwhile\s*\(', r'\bfor\s*\(', 
                       r'\bcase\s+', r'\bcatch\s*\(', r'\?\s*.*\s*:', r'&&', r'\|\|'],
        "typescript": [r'\bif\s*\(', r'\belse\s+if\s*\(', r'\bwhile\s*\(', r'\bfor\s*\(', 
                       r'\bcase\s+', r'\bcatch\s*\(', r'\?\s*.*\s*:', r'&&', r'\|\|'],
        "java": [r'\bif\s*\(', r'\belse\s+if\s*\(', r'\bwhile\s*\(', r'\bfor\s*\(', 
                 r'\bcase\s+', r'\bcatch\s*\(', r'\?\s*.*\s*:', r'&&', r'\|\|'],
        "cpp": [r'\bif\s*\(', r'\belse\s+if\s*\(', r'\bwhile\s*\(', r'\bfor\s*\(', 
                r'\bcase\s+', r'\bcatch\s*\(', r'\?\s*.*\s*:', r'&&', r'\|\|'],
    }
    
    patterns = decision_patterns.get(language, decision_patterns["javascript"])
    total_complexity = 1  # Base
    
    for pattern in patterns:
        matches = re.findall(pattern, code)
        total_complexity += len(matches)
    
    return {"overall": total_complexity}

def calculate_maintainability_index(code: str, complexity: dict, loc: int) -> dict:
    """
    Calculate Maintainability Index (MI)
    MI = 171 - 5.2 * ln(Halstead Volume) - 0.23 * (Cyclomatic Complexity) - 16.2 * ln(LOC)
    Simplified version without Halstead Volume
    """
    import math
    
    numeric_complexities = [
        value for value in complexity.values()
        if isinstance(value, (int, float))
    ]
    avg_complexity = (
        sum(numeric_complexities) / max(len(numeric_complexities), 1)
        if numeric_complexities else 1
    )
    
    # Simplified MI calculation
    mi = 171 - (0.23 * avg_complexity) - (16.2 * math.log(max(loc, 1)))
    mi = max(0, min(100, mi))  # Clamp to 0-100
    
    # Determine rating
    if mi >= 80:
        rating = "A"
        label = "Excellent"
    elif mi >= 60:
        rating = "B"
        label = "Good"
    elif mi >= 40:
        rating = "C"
        label = "Moderate"
    elif mi >= 20:
        rating = "D"
        label = "Poor"
    else:
        rating = "F"
        label = "Very Poor"
    
    return {
        "score": round(mi, 1),
        "rating": rating,
        "label": label
    }

def analyze_code_metrics(code: str, language: str) -> dict:
    """Comprehensive code metrics analysis"""
    lines = code.split('\n')
    loc = len(lines)
    sloc = len([l for l in lines if l.strip() and not l.strip().startswith(('#', '//', '/*', '*', '"""', "'''"))])
    blank_lines = len([l for l in lines if not l.strip()])
    
    # Calculate complexity
    complexity = calculate_cyclomatic_complexity(code, language)
    numeric_complexities = [
        value for value in complexity.values()
        if isinstance(value, (int, float))
    ]
    avg_complexity = (
        sum(numeric_complexities) / max(len(numeric_complexities), 1)
        if numeric_complexities else 1
    )
    
    # Calculate maintainability
    maintainability = calculate_maintainability_index(code, complexity, sloc)
    
    # Determine complexity rating
    if avg_complexity <= 5:
        complexity_rating = {"label": "Simple", "color": "#22c55e"}
    elif avg_complexity <= 10:
        complexity_rating = {"label": "Moderate", "color": "#eab308"}
    elif avg_complexity <= 20:
        complexity_rating = {"label": "Complex", "color": "#ea580c"}
    else:
        complexity_rating = {"label": "Very Complex", "color": "#dc2626"}
    
    return {
        "loc": loc,
        "sloc": sloc,
        "blank_lines": blank_lines,
        "comment_ratio": round((loc - sloc - blank_lines) / max(loc, 1) * 100, 1),
        "complexity": complexity,
        "average_complexity": round(avg_complexity, 2),
        "complexity_rating": complexity_rating,
        "maintainability": maintainability
    }

# ==============================
# Code Quality Scoring System
# ==============================

def calculate_quality_score(
    code: str,
    language: str,
    vulnerabilities: list,
    metrics: dict,
    static_issues_count: int
) -> dict:
    """Calculate overall code quality score (0-100)"""
    
    score = 100.0
    deductions = []
    
    # Security deductions (up to 40 points)
    security_deduction = 0
    for vuln in vulnerabilities:
        if vuln["severity"] == "critical":
            security_deduction += 10
        elif vuln["severity"] == "high":
            security_deduction += 5
        elif vuln["severity"] == "medium":
            security_deduction += 2
        elif vuln["severity"] == "low":
            security_deduction += 1
    security_deduction = min(40, security_deduction)
    if security_deduction > 0:
        deductions.append({"category": "Security", "points": security_deduction, "icon": "🔒"})
    score -= security_deduction
    
    # Complexity deductions (up to 20 points)
    avg_complexity = metrics.get("average_complexity", 1)
    if avg_complexity > 20:
        complexity_deduction = 20
    elif avg_complexity > 15:
        complexity_deduction = 15
    elif avg_complexity > 10:
        complexity_deduction = 10
    elif avg_complexity > 5:
        complexity_deduction = 5
    else:
        complexity_deduction = 0
    if complexity_deduction > 0:
        deductions.append({"category": "Complexity", "points": complexity_deduction, "icon": "🔄"})
    score -= complexity_deduction
    
    # Maintainability deductions (up to 20 points)
    mi_score = metrics.get("maintainability", {}).get("score", 100)
    if mi_score < 20:
        mi_deduction = 20
    elif mi_score < 40:
        mi_deduction = 15
    elif mi_score < 60:
        mi_deduction = 10
    elif mi_score < 80:
        mi_deduction = 5
    else:
        mi_deduction = 0
    if mi_deduction > 0:
        deductions.append({"category": "Maintainability", "points": mi_deduction, "icon": "🔧"})
    score -= mi_deduction
    
    # Static analysis deductions (up to 20 points)
    static_deduction = min(20, static_issues_count * 2)
    if static_deduction > 0:
        deductions.append({"category": "Static Analysis", "points": static_deduction, "icon": "📋"})
    score -= static_deduction
    
    # Determine grade
    score = max(0, score)
    if score >= 90:
        grade = "A"
        label = "Excellent"
        color = "#22c55e"
    elif score >= 80:
        grade = "B"
        label = "Good"
        color = "#84cc16"
    elif score >= 70:
        grade = "C"
        label = "Fair"
        color = "#eab308"
    elif score >= 60:
        grade = "D"
        label = "Poor"
        color = "#ea580c"
    else:
        grade = "F"
        label = "Critical"
        color = "#dc2626"
    
    return {
        "score": round(score, 1),
        "grade": grade,
        "label": label,
        "color": color,
        "deductions": deductions,
        "breakdown": {
            "security": 40 - security_deduction,
            "complexity": 20 - complexity_deduction,
            "maintainability": 20 - mi_deduction,
            "static_analysis": 20 - static_deduction
        }
    }

# ==============================
# Performance & Memory Analysis
# ==============================

PERFORMANCE_PATTERNS = {
    "python": [
        {"pattern": r'for\s+\w+\s+in\s+range\s*\(\s*len\s*\(', "issue": "Use enumerate() instead of range(len())", "severity": "medium", "category": "performance"},
        {"pattern": r'\+\s*=\s*[\'"][^\'"]*[\'"]', "issue": "String concatenation in loop - use join() or list", "severity": "medium", "category": "performance"},
        {"pattern": r'\.append\s*\([^)]+\)\s*$', "issue": "Consider list comprehension for simple appends", "severity": "low", "category": "performance"},
        {"pattern": r'import\s+\*', "issue": "Wildcard imports load unnecessary modules", "severity": "medium", "category": "memory"},
        {"pattern": r'global\s+\w+', "issue": "Global variables can cause memory leaks", "severity": "medium", "category": "memory"},
        {"pattern": r'while\s+True\s*:', "issue": "Infinite loop - ensure proper exit condition", "severity": "high", "category": "performance"},
        {"pattern": r'time\.sleep\s*\(\s*0\s*\)', "issue": "sleep(0) is a busy wait - inefficient", "severity": "low", "category": "performance"},
        {"pattern": r'\.read\s*\(\s*\)', "issue": "Reading entire file into memory - consider chunked reading", "severity": "medium", "category": "memory"},
        {"pattern": r'list\s*\(\s*\w+\.keys\s*\(\s*\)\s*\)', "issue": "Unnecessary list() - dict.keys() is already iterable", "severity": "low", "category": "performance"},
    ],
    "javascript": [
        {"pattern": r'for\s*\(\s*var', "issue": "Use let/const in for loops", "severity": "medium", "category": "performance"},
        {"pattern": r'\.forEach\s*\([^)]*await', "issue": "await in forEach doesn't work as expected - use for...of", "severity": "high", "category": "performance"},
        {"pattern": r'JSON\.parse\s*\(\s*JSON\.stringify', "issue": "Deep clone: consider structuredClone() or lodash", "severity": "medium", "category": "performance"},
        {"pattern": r'new\s+Array\s*\(\s*\d+\s*\)', "issue": "Prefer array literal [] over new Array()", "severity": "low", "category": "performance"},
        {"pattern": r'document\.querySelector\s*\([^)]+\)\s*;[^}]*document\.querySelector\s*\(', "issue": "Cache DOM queries - avoid repeated lookups", "severity": "medium", "category": "performance"},
        {"pattern": r'\.innerHTML\s*\+\s*=', "issue": "innerHTML += causes reparse - use insertAdjacentHTML", "severity": "medium", "category": "performance"},
        {"pattern": r'setInterval\s*\(', "issue": "Ensure intervals are cleared to prevent memory leaks", "severity": "medium", "category": "memory"},
    ],
    "java": [
        {"pattern": r'String\s+\w+\s*=\s*"";\s*.*\+\s*=', "issue": "Use StringBuilder for string concatenation in loops", "severity": "high", "category": "performance"},
        {"pattern": r'new\s+String\s*\(', "issue": "Unnecessary String object creation", "severity": "low", "category": "memory"},
        {"pattern": r'\.size\s*\(\s*\)\s*>\s*0', "issue": "Use !isEmpty() instead of size() > 0", "severity": "low", "category": "performance"},
        {"pattern": r'catch\s*\(\s*Exception\s+', "issue": "Catching generic Exception is expensive", "severity": "medium", "category": "performance"},
        {"pattern": r'synchronized\s*\(\s*this\s*\)', "issue": "Synchronizing on 'this' can cause deadlocks", "severity": "high", "category": "performance"},
        {"pattern": r'finalize\s*\(\s*\)', "issue": "finalize() is deprecated and unpredictable", "severity": "high", "category": "memory"},
    ],
    "cpp": [
        {"pattern": r'new\s+\w+\[', "issue": "Consider std::vector instead of raw arrays", "severity": "medium", "category": "memory"},
        {"pattern": r'delete\s+\w+;\s*$', "issue": "Ensure pointer is set to nullptr after delete", "severity": "medium", "category": "memory"},
        {"pattern": r'std::endl', "issue": "std::endl flushes buffer - use \\n for performance", "severity": "low", "category": "performance"},
        {"pattern": r'\.push_back\s*\(', "issue": "Consider reserve() before multiple push_back calls", "severity": "medium", "category": "performance"},
        {"pattern": r'string\s+\w+\s*\+\s*=', "issue": "Use string::append() or stringstream for concatenation", "severity": "medium", "category": "performance"},
        {"pattern": r'catch\s*\(\s*\.\.\.\s*\)', "issue": "Catch-all exceptions lose error information", "severity": "medium", "category": "performance"},
    ]
}
PERFORMANCE_PATTERNS["typescript"] = PERFORMANCE_PATTERNS["javascript"]

def analyze_performance(code: str, language: str) -> list[dict]:
    """Analyze code for performance and memory issues"""
    issues = []
    patterns = PERFORMANCE_PATTERNS.get(language, [])
    lines = code.split('\n')
    
    for pattern_info in patterns:
        for i, line in enumerate(lines, 1):
            if re.search(pattern_info["pattern"], line):
                issues.append({
                    "line": i,
                    "severity": pattern_info["severity"],
                    "issue": pattern_info["issue"],
                    "category": pattern_info["category"],
                    "code_snippet": line.strip()[:80],
                    "detection_source": "deterministic-pattern",
                    "verification_status": "heuristic",
                })
    
    return issues

# ==============================
# Issue Classification
# ==============================

def classify_issues(static_output: str, language: str) -> list[dict]:
    """Parse and classify issues from static analysis output with severity levels"""
    issues = []
    
    # Severity patterns for different linters
    severity_keywords = {
        "critical": ["error", "fatal", "critical", "security", "vulnerability"],
        "high": ["warning", "undefined", "unused", "unreachable", "deprecated"],
        "medium": ["convention", "refactor", "style", "formatting"],
        "low": ["info", "note", "hint", "suggestion"],
    }
    
    lines = static_output.split('\n')
    for line in lines:
        line_lower = line.lower()
        
        # Skip empty lines and headers
        if not line.strip() or line.startswith('---') or line.startswith('***'):
            continue
        if (
            re.search(r'\bno\s+(?:obvious\s+)?issues?\s+(?:were\s+)?(?:found|detected)\b', line_lower)
            or line_lower.lstrip().startswith("your code has been rated")
            or line_lower.lstrip().startswith("note: install")
            or re.match(r'\s*(?:eslint|pylint)\s+(?:analysis timed out|not available|not found)\b', line_lower)
            or re.match(r'\s*basic\s+\w+\s+analysis\s*:', line_lower)
        ):
            continue
        
        # Determine severity
        severity = "info"
        for sev, keywords in severity_keywords.items():
            if any(kw in line_lower for kw in keywords):
                severity = sev
                break
        
        # Extract line number if present
        line_match = re.search(r':(\d+):', line)
        line_num = int(line_match.group(1)) if line_match else None
        
        # Extract issue code if present (e.g., C0114, E0001)
        code_match = re.search(r'\b([CEWRF]\d{4})\b', line)
        issue_code = code_match.group(1) if code_match else None
        
        if len(line) > 10:  # Filter out very short lines
            issues.append({
                "message": line.strip(),
                "severity": severity,
                "line": line_num,
                "code": issue_code,
                "detection_source": "static-analysis",
                "verification_status": "tool-output" if issue_code else "basic-check",
            })
    
    return issues[:50]  # Limit to 50 issues

# ==============================
# Static Analysis (Multi-language)
# ==============================

def run_pylint(code: str) -> str:
    """Run Pylint for Python code"""
    with tempfile.NamedTemporaryFile(delete=False, suffix=".py", mode='w', encoding='utf-8') as f:
        f.write(code)
        file_path = f.name

    try:
        result = subprocess.run(
            [sys.executable, "-m", "pylint", file_path, "--output-format=text"],
            capture_output=True,
            text=True,
            timeout=30,
        )
        output = result.stdout or result.stderr or "No issues found"
        # Clean up file path from output for cleaner display
        output = output.replace(file_path, "<code>")
        return output
    except subprocess.TimeoutExpired:
        return "Pylint analysis timed out."
    except FileNotFoundError:
        return "Pylint not found. Install with: pip install pylint"
    finally:
        try:
            os.unlink(file_path)
        except OSError:
            pass

def run_eslint(code: str, is_typescript: bool = False) -> str:
    """Run ESLint for JavaScript/TypeScript code"""
    suffix = ".ts" if is_typescript else ".js"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix, mode='w', encoding='utf-8') as f:
        f.write(code)
        file_path = f.name

    try:
        frontend_dir = Path(__file__).parent.parent / "code-review-frontend"
        eslint_script = frontend_dir / "node_modules" / "eslint" / "bin" / "eslint.js"
        node_executable = shutil.which("node")
        if not eslint_script.is_file() or not node_executable:
            return "ESLint not available. Running basic analysis instead."

        result = subprocess.run(
            [
                node_executable,
                str(eslint_script),
                file_path,
                "--no-eslintrc",
                "--env",
                "es2021",
                "--env",
                "node",
            ],
            capture_output=True,
            text=True,
            timeout=10,
            shell=False,
        )
        output = result.stdout or result.stderr or "No issues found by ESLint"
        output = output.replace(file_path, "<code>")
        return output
    except subprocess.TimeoutExpired:
        return "ESLint not available: analysis timed out. Running basic analysis instead."
    except FileNotFoundError:
        return "ESLint not available. Running basic analysis instead."
    except Exception as e:
        return f"ESLint not available: {str(e)}. Running basic analysis instead."
    finally:
        try:
            os.unlink(file_path)
        except OSError:
            pass

def run_basic_analysis(code: str, language: str) -> str:
    """Basic code analysis using pattern matching for languages without installed linters"""
    issues = []
    lines = code.split('\n')
    
    # Common checks across languages
    for i, line in enumerate(lines, 1):
        # Very long lines
        if len(line) > 120:
            issues.append(f"Line {i}: Line exceeds 120 characters ({len(line)} chars)")
        
        # TODO/FIXME comments
        if re.search(r'\b(TODO|FIXME|XXX|HACK)\b', line, re.IGNORECASE):
            issues.append(f"Line {i}: Contains TODO/FIXME marker")
        
        # Trailing whitespace
        if line != line.rstrip():
            issues.append(f"Line {i}: Trailing whitespace")
    
    # Language-specific checks
    if language == "java":
        # Check for System.out (should use logger)
        if 'System.out.print' in code:
            issues.append("Consider using a logging framework instead of System.out")
        # Empty catch blocks
        if re.search(r'catch\s*\([^)]+\)\s*\{\s*\}', code):
            issues.append("Empty catch block detected - consider handling exceptions")
    
    elif language == "cpp":
        # Raw pointers without smart pointers
        if re.search(r'\bnew\s+\w+', code) and 'unique_ptr' not in code and 'shared_ptr' not in code:
            issues.append("Consider using smart pointers (unique_ptr/shared_ptr) instead of raw new")
        # Using namespace std
        if 'using namespace std;' in code:
            issues.append("'using namespace std;' can cause naming conflicts - consider using std:: prefix")
    
    elif language in ["javascript", "typescript"]:
        # var instead of let/const
        if re.search(r'\bvar\s+\w+', code):
            issues.append("Consider using 'let' or 'const' instead of 'var'")
        # console.log in production code
        if 'console.log' in code:
            issues.append("console.log found - remove before production")
        # == instead of ===
        if re.search(r'[^=!]==[^=]', code):
            issues.append("Consider using '===' instead of '==' for strict equality")
    
    if not issues:
        return f"Basic {language.upper()} analysis: No obvious issues detected.\nNote: Install language-specific linter for comprehensive analysis."
    
    return f"Basic {language.upper()} Analysis:\n" + "\n".join(f"• {issue}" for issue in issues[:20])

def run_static_analysis(code: str, language: str) -> str:
    """Route to appropriate static analyzer based on language"""
    if language == "python":
        return run_pylint(code)
    elif language == "javascript":
        result = run_eslint(code, is_typescript=False)
        if "not available" in result.lower():
            return f"{result}\n\n{run_basic_analysis(code, language)}"
        return result
    elif language == "typescript":
        result = run_eslint(code, is_typescript=True)
        if "not available" in result.lower():
            return f"{result}\n\n{run_basic_analysis(code, language)}"
        return result
    else:
        # Java, C++ - use basic analysis (more complex linters need more setup)
        return run_basic_analysis(code, language)

# ==============================
# AI Code Review (LLM)
# ==============================

def get_openai_client():
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key or OpenAI is None:
        return None
    try:
        return OpenAI(api_key=api_key)
    except Exception:
        return None

def check_ollama_status() -> dict:
    """Check if Ollama is running and available"""
    try:
        response = httpx.get(f"{LLM_CONFIG['ollama_url']}/api/tags", timeout=5.0)
        if response.status_code == 200:
            models = response.json().get("models", [])
            model_names = [m.get("name", "").split(":")[0] for m in models]
            return {
                "available": True,
                "url": LLM_CONFIG['ollama_url'],
                "models": model_names,
                "current_model": LLM_CONFIG['ollama_model'],
                "model_available": LLM_CONFIG['ollama_model'].split(":")[0] in model_names or any(LLM_CONFIG['ollama_model'].split(":")[0] in m for m in model_names)
            }
    except Exception as e:
        pass
    return {"available": False, "url": LLM_CONFIG['ollama_url'], "models": [], "error": "Ollama not running"}

def call_ollama(prompt: str, model: str = None) -> str:
    """Call Ollama API for local LLM inference"""
    model = model or LLM_CONFIG['ollama_model']
    
    try:
        response = httpx.post(
            f"{LLM_CONFIG['ollama_url']}/api/generate",
            json={
                "model": model,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.2,
                    "num_predict": 2000
                }
            },
            timeout=120.0  # Local models can be slower
        )
        
        if response.status_code == 200:
            return response.json().get("response", "")
        else:
            return f"Ollama error: {response.status_code}"
    except httpx.TimeoutException:
        return "Ollama request timed out - model may be loading or system is under load"
    except Exception as e:
        return f"Ollama error: {str(e)}"

def get_llm_provider(force_local: bool = False) -> str:
    """Determine which LLM provider to use"""
    provider = LLM_CONFIG['provider']
    
    if force_local or provider == "ollama":
        ollama_status = check_ollama_status()
        if ollama_status['available']:
            return "ollama"
        elif provider == "ollama":
            return "none"  # Explicitly wanted ollama but not available
    
    if provider == "openai" or provider == "auto":
        if get_openai_client():
            return "openai"
    
    if provider == "auto":
        # Fall back to ollama if openai not available
        ollama_status = check_ollama_status()
        if ollama_status['available']:
            return "ollama"
    
    return "none"

def ai_review(code: str, summary: dict, static_output: str, language: str,
               vulnerabilities: list = None, metrics: dict = None,
               force_local: bool = False) -> dict:
    """Enhanced AI review with fix suggestions and severity classification.
    Supports both OpenAI and local LLMs (Ollama).
    """
    provider = get_llm_provider(force_local)
    
    if provider == "none":
        return {
            "review": "AI review skipped: No LLM available. Set OPENAI_API_KEY or start Ollama for AI-powered review.",
            "fix_suggestions": [],
            "issues": [],
            "positive_aspects": [],
            "provider": "none",
            "status": "unavailable",
            "verification_status": "not-applicable",
        }

    lang_specific_guidelines = {
        "python": "PEP 8 style, Pythonic idioms, type hints usage",
        "javascript": "ES6+ best practices, async/await patterns, module structure",
        "typescript": "Type safety, interface design, strict mode compliance",
        "java": "SOLID principles, exception handling, Java naming conventions",
        "cpp": "Memory management, RAII, modern C++ (C++11/14/17/20) features"
    }
    
    guidelines = lang_specific_guidelines.get(language, "general best practices")
    
    # Format security vulnerabilities for prompt
    vuln_text = ""
    if vulnerabilities:
        vuln_text = "\n\nSECURITY VULNERABILITIES DETECTED:\n" + "\n".join(
            f"- Line {v['line']}: [{v['severity'].upper()}] {v['name']} - {v['description']}"
            for v in vulnerabilities[:10]
        )
    
    # Format metrics for prompt
    metrics_text = ""
    if metrics:
        metrics_text = f"\n\nCODE METRICS:\n- Lines of Code: {metrics.get('loc', 'N/A')}\n- Cyclomatic Complexity: {metrics.get('average_complexity', 'N/A')}\n- Maintainability: {metrics.get('maintainability', {}).get('label', 'N/A')} ({metrics.get('maintainability', {}).get('score', 'N/A')}/100)"

    code_block = f"```{language}\n{code[:3000]}\n```"
    
    prompt = f"""You are a senior software engineer performing a professional code review for {language.upper()} code.
Provide your response in a structured JSON format.

CODE:
{code_block}

CODE SUMMARY:
- Functions: {', '.join(summary.get('functions', [])) or 'None'}
- Classes: {', '.join(summary.get('classes', [])) or 'None'}
- Imports: {', '.join(summary.get('imports', [])[:10]) or 'None'}

STATIC ANALYSIS OUTPUT:
{static_output[:1000]}{vuln_text}{metrics_text}

Review focusing on {guidelines}.

Respond with a JSON object containing:
1. "summary": A brief 2-3 sentence overall assessment
2. "issues": Array of issues found, each with:
   - "severity": "critical", "high", "medium", or "low"
   - "category": "bug", "security", "performance", "style", or "best-practice"
   - "line": line number if applicable (null if not)
   - "description": what the issue is
   - "suggestion": how to fix it
3. "fix_suggestions": Array of specific code fixes, each with:
   - "line": line number
   - "original": the problematic code snippet
   - "fixed": the corrected code
   - "explanation": why this fix is better
4. "positive_aspects": Array of things done well in the code

Return ONLY valid JSON, no markdown code fences.
"""

    try:
        if provider == "openai":
            client = get_openai_client()
            response = client.chat.completions.create(
                model=LLM_CONFIG['openai_model'],
                messages=[{"role": "user", "content": prompt}],
                temperature=0.2,
                max_tokens=2000
            )
            response_text = response.choices[0].message.content
        else:  # ollama
            response_text = call_ollama(prompt)
        
        # Try to parse as JSON
        try:
            # Clean up response if it has markdown fences
            if "```json" in response_text:
                response_text = response_text.split("```json")[1].split("```")[0]
            elif "```" in response_text:
                parts = response_text.split("```")
                if len(parts) >= 2:
                    response_text = parts[1]
            
            ai_result = json.loads(response_text.strip())
            ai_issues = ai_result.get("issues", [])
            for issue in ai_issues:
                issue.setdefault("detection_source", "ai")
                issue.setdefault("verification_status", "ai-suggested")
            ai_fixes = ai_result.get("fix_suggestions", [])
            for fix in ai_fixes:
                fix.setdefault("detection_source", "ai")
                fix.setdefault("verification_status", "ai-suggested")
            return {
                "review": ai_result.get("summary", ""),
                "issues": ai_issues,
                "fix_suggestions": ai_fixes,
                "positive_aspects": ai_result.get("positive_aspects", []),
                "provider": provider,
                "status": "completed",
                "verification_status": "ai-suggested",
            }
        except json.JSONDecodeError:
            # Fallback to plain text response
            return {
                "review": response_text,
                "issues": [],
                "fix_suggestions": [],
                "positive_aspects": [],
                "provider": provider,
                "status": "plain-text",
                "verification_status": "ai-suggested",
            }

    except Exception as e:
        return {
            "review": "AI review failed. Static analysis remains available.",
            "issues": [],
            "fix_suggestions": [],
            "positive_aspects": [],
            "provider": provider,
            "status": "error",
        }

# ==============================
# Historical Report Storage
# ==============================

def generate_report_id(code: str, language: str) -> str:
    """Generate unique report ID based on code hash"""
    content = f"{code}{language}{datetime.now().isoformat()}"
    return hashlib.sha256(content.encode()).hexdigest()[:16]

def save_report(report_id: str, report_data: dict) -> bool:
    """Save report to JSON file"""
    try:
        report_file = REPORTS_DIR / f"{report_id}.json"
        report_data["id"] = report_id
        report_data["timestamp"] = datetime.now().isoformat()
        
        with open(report_file, 'w', encoding='utf-8') as f:
            json.dump(report_data, f, indent=2, default=str)
        return True
    except Exception as e:
        print(f"Error saving report: {e}")
        return False

def load_report(report_id: str) -> dict:
    """Load report from JSON file"""
    if not re.fullmatch(r"[a-fA-F0-9]{16}", report_id):
        return None
    try:
        report_file = REPORTS_DIR / f"{report_id}.json"
        if report_file.exists():
            with open(report_file, 'r', encoding='utf-8') as f:
                return json.load(f)
        return None
    except Exception as e:
        print(f"Error loading report: {e}")
        return None

def list_reports(limit: int = 20) -> list[dict]:
    """List recent reports"""
    reports = []
    try:
        report_files = sorted(REPORTS_DIR.glob("*.json"), key=lambda x: x.stat().st_mtime, reverse=True)
        for report_file in report_files[:limit]:
            with open(report_file, 'r', encoding='utf-8') as f:
                data = json.load(f)
                reports.append({
                    "id": data.get("id"),
                    "filename": data.get("filename"),
                    "timestamp": data.get("timestamp"),
                    "language": data.get("language"),
                    "quality_score": data.get("quality_score", {}).get("score"),
                    "quality_grade": data.get("quality_score", {}).get("grade")
                })
    except Exception as e:
        print(f"Error listing reports: {e}")
    return reports

# ==============================
# API Endpoints
# ==============================

@app.get("/")
def home():
    return {
        "status": "ok",
        "service": "Code Review Agent API",
        "supported_languages": list(LANGUAGE_PATTERNS.keys()),
    }

@app.get("/health")
def health():
    return {"status": "ok"}

@app.get("/ready")
def readiness():
    return {
        "status": "ready",
        "static_analysis": "pylint" if shutil.which("pylint") else "basic",
        "openai_configured": get_openai_client() is not None,
    }

@app.get("/languages")
def get_languages():
    """Return list of supported languages"""
    return {
        "languages": [
            {"id": "python", "name": "Python", "icon": "🐍"},
            {"id": "javascript", "name": "JavaScript", "icon": "🟨"},
            {"id": "typescript", "name": "TypeScript", "icon": "🔷"},
            {"id": "java", "name": "Java", "icon": "☕"},
            {"id": "cpp", "name": "C++", "icon": "⚙️"},
        ]
    }

@app.post("/detect-language")
def detect_language_endpoint(input: CodeInput):
    """Detect programming language from code"""
    language, confidence = detect_language(input.code)
    return {"language": language, "confidence": confidence}

@app.post("/review")
def review_code(input: CodeInput):
    # Detect or use provided language
    if input.language and input.language in LANGUAGE_PATTERNS:
        language = input.language
        confidence = 1.0
    else:
        language, confidence = detect_language(input.code)
    
    # Compress/parse code
    summary = compress_code(input.code, language)
    
    # Run static analysis
    static_output = run_static_analysis(input.code, language)
    
    # Detect security vulnerabilities
    vulnerabilities = detect_security_vulnerabilities(input.code, language)
    
    # Analyze performance issues
    performance_issues = analyze_performance(input.code, language)
    
    # Calculate code metrics (complexity, maintainability)
    metrics = analyze_code_metrics(input.code, language)
    
    # Classify static analysis issues
    classified_issues = classify_issues(static_output, language)
    
    # Calculate quality score
    quality_score = calculate_quality_score(
        input.code, 
        language, 
        vulnerabilities, 
        metrics, 
        len(classified_issues)
    )
    
    # AI review with enhanced context
    ai_feedback = ai_review(input.code, summary, static_output, language, vulnerabilities, metrics)

    # Generate report ID and save
    report_id = generate_report_id(input.code, language)
    report_data = {
        "filename": input.filename,
        "language": language,
        "language_confidence": confidence,
        "summary": summary,
        "static_analysis": static_output,
        "classified_issues": classified_issues,
        "security_vulnerabilities": vulnerabilities,
        "performance_issues": performance_issues,
        "metrics": metrics,
        "quality_score": quality_score,
        "ai_review": ai_feedback
    }
    save_report(report_id, report_data)

    return {
        "report_id": report_id,
        "filename": input.filename,
        "language": language,
        "language_confidence": confidence,
        "summary": summary,
        "static_analysis": static_output,
        "classified_issues": classified_issues,
        "security_vulnerabilities": vulnerabilities,
        "performance_issues": performance_issues,
        "metrics": metrics,
        "quality_score": quality_score,
        "ai_review": ai_feedback
    }

def process_single_file(file: FileInput, use_local_llm: bool = False) -> dict:
    """Process a single file for batch review"""
    # Detect or use provided language
    if file.language and file.language in LANGUAGE_PATTERNS:
        language = file.language
        confidence = 1.0
    else:
        language, confidence = detect_language(file.code)
    
    # Compress/parse code
    summary = compress_code(file.code, language)
    
    # Run static analysis
    static_output = run_static_analysis(file.code, language)
    
    # Detect security vulnerabilities
    vulnerabilities = detect_security_vulnerabilities(file.code, language)
    
    # Analyze performance issues
    performance_issues = analyze_performance(file.code, language)
    
    # Calculate code metrics (complexity, maintainability)
    metrics = analyze_code_metrics(file.code, language)
    
    # Classify static analysis issues
    classified_issues = classify_issues(static_output, language)
    
    # Calculate quality score
    quality_score = calculate_quality_score(
        file.code, 
        language, 
        vulnerabilities, 
        metrics, 
        len(classified_issues)
    )
    
    # AI review with enhanced context
    ai_feedback = ai_review(file.code, summary, static_output, language, 
                           vulnerabilities, metrics, force_local=use_local_llm)

    # Generate report ID and save
    report_id = generate_report_id(file.code, language)
    report_data = {
        "filename": file.filename,
        "language": language,
        "language_confidence": confidence,
        "summary": summary,
        "static_analysis": static_output,
        "classified_issues": classified_issues,
        "security_vulnerabilities": vulnerabilities,
        "performance_issues": performance_issues,
        "metrics": metrics,
        "quality_score": quality_score,
        "ai_review": ai_feedback
    }
    save_report(report_id, report_data)

    return {
        "report_id": report_id,
        "filename": file.filename,
        "language": language,
        "language_confidence": confidence,
        "summary": summary,
        "static_analysis": static_output,
        "classified_issues": classified_issues,
        "security_vulnerabilities": vulnerabilities,
        "performance_issues": performance_issues,
        "metrics": metrics,
        "quality_score": quality_score,
        "ai_review": ai_feedback
    }

@app.post("/review/batch")
def review_batch(input: BatchCodeInput):
    """Review multiple files in batch"""
    if not input.files:
        raise HTTPException(status_code=400, detail="No files provided")
    
    if len(input.files) > 20:
        raise HTTPException(status_code=400, detail="Maximum 20 files per batch")
    if sum(len(file.code.encode("utf-8")) for file in input.files) > MAX_BATCH_BYTES:
        raise HTTPException(status_code=413, detail="Batch payload exceeds the size limit")
    
    results = []
    total_score = 0
    total_issues = 0
    total_vulnerabilities = 0
    languages_found = set()
    
    # Process files using thread pool for parallel execution
    # But AI calls are sequential to avoid rate limiting
    for file in input.files:
        try:
            result = process_single_file(file, input.use_local_llm)
            results.append(result)
            
            # Aggregate statistics
            total_score += result.get("quality_score", {}).get("score", 0)
            total_issues += len(result.get("classified_issues", []))
            total_vulnerabilities += len(result.get("security_vulnerabilities", []))
            languages_found.add(result.get("language"))
        except Exception as e:
            results.append({
                "filename": file.filename,
                "error": "The file could not be reviewed because of an internal processing error."
            })
    
    # Calculate aggregate metrics
    successful_results = [r for r in results if "error" not in r]
    avg_score = total_score / len(successful_results) if successful_results else 0
    
    # Determine overall grade
    if avg_score >= 90:
        overall_grade = "A"
    elif avg_score >= 80:
        overall_grade = "B"
    elif avg_score >= 70:
        overall_grade = "C"
    elif avg_score >= 60:
        overall_grade = "D"
    else:
        overall_grade = "F"
    
    return {
        "batch_summary": {
            "total_files": len(input.files),
            "successful": len(successful_results),
            "failed": len(input.files) - len(successful_results),
            "average_quality_score": round(avg_score, 1),
            "overall_grade": overall_grade,
            "total_issues": total_issues,
            "total_vulnerabilities": total_vulnerabilities,
            "languages": list(languages_found)
        },
        "files": results
    }

# ==============================
# LLM Configuration Endpoints
# ==============================

@app.get("/llm/status")
def get_llm_status():
    """Get current LLM provider status"""
    openai_available = get_openai_client() is not None
    ollama_status = check_ollama_status()
    current_provider = get_llm_provider()
    
    return {
        "current_provider": current_provider,
        "config": {
            "provider_setting": LLM_CONFIG['provider'],
            "ollama_url": LLM_CONFIG['ollama_url'],
            "ollama_model": LLM_CONFIG['ollama_model'],
            "openai_model": LLM_CONFIG['openai_model']
        },
        "openai": {
            "available": openai_available,
            "model": LLM_CONFIG['openai_model'] if openai_available else None
        },
        "ollama": ollama_status
    }

@app.post("/llm/config")
def update_llm_config(config: LLMConfigUpdate):
    """Update LLM configuration at runtime"""
    if os.getenv("ALLOW_RUNTIME_CONFIG", "false").lower() not in {"1", "true", "yes"}:
        raise HTTPException(
            status_code=403,
            detail="Runtime configuration is disabled. Configure provider settings through environment variables.",
        )
    if config.provider:
        if config.provider not in ["openai", "ollama", "auto"]:
            raise HTTPException(status_code=400, detail="Invalid provider. Use 'openai', 'ollama', or 'auto'")
        LLM_CONFIG['provider'] = config.provider
    
    if config.ollama_model:
        LLM_CONFIG['ollama_model'] = config.ollama_model
    
    if config.openai_model:
        LLM_CONFIG['openai_model'] = config.openai_model
    
    return {
        "message": "Configuration updated",
        "config": LLM_CONFIG
    }

@app.get("/llm/models")
def get_available_models():
    """Get list of available models"""
    models = {
        "openai": [],
        "ollama": []
    }
    
    # OpenAI models (common ones)
    if get_openai_client():
        models["openai"] = ["gpt-4o-mini", "gpt-4o", "gpt-4-turbo", "gpt-3.5-turbo"]
    
    # Ollama models
    ollama_status = check_ollama_status()
    if ollama_status['available']:
        models["ollama"] = ollama_status.get("models", [])
    
    return models

@app.get("/reports")
def get_reports(limit: int = 20):
    """Get list of recent reports"""
    return {"reports": list_reports(limit)}

@app.get("/reports/{report_id}")
def get_report(report_id: str):
    """Get a specific report by ID"""
    report = load_report(report_id)
    if report:
        return report
    raise HTTPException(status_code=404, detail="Report not found")

@app.post("/history")
def query_history(query: HistoryQuery):
    """Query historical reports with filters"""
    reports = list_reports(100)  # Get more reports for filtering
    
    # Filter by language
    if query.language:
        reports = [r for r in reports if r.get("language") == query.language]
    
    # Filter by date range
    if query.start_date:
        reports = [r for r in reports if r.get("timestamp", "") >= query.start_date]
    if query.end_date:
        reports = [r for r in reports if r.get("timestamp", "") <= query.end_date]
    
    # Filter by minimum score
    if query.min_score is not None:
        reports = [r for r in reports if (r.get("quality_score") or 0) >= query.min_score]
    
    return {"reports": reports[:query.limit]}

@app.delete("/reports/{report_id}")
def delete_report(report_id: str):
    """Delete a specific report"""
    if not re.fullmatch(r"[a-fA-F0-9]{16}", report_id):
        raise HTTPException(status_code=404, detail="Report not found")
    report_file = REPORTS_DIR / f"{report_id}.json"
    if report_file.exists():
        report_file.unlink()
        return {"message": "Report deleted successfully"}
    raise HTTPException(status_code=404, detail="Report not found")
