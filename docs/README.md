# AI Code Review Agent - Documentation

Welcome to the complete documentation for the AI Code Review Agent.

## Table of Contents

1. [Getting Started](./GETTING_STARTED.md)
2. [API Reference](./API.md)
3. [Configuration Guide](./CONFIGURATION.md)
4. [Architecture Overview](./ARCHITECTURE.md)
5. [Security Analysis](./SECURITY.md)

---

## Overview

The AI Code Review Agent is a comprehensive code analysis tool that combines:

- **Static Analysis** - Language-specific linters (Pylint, ESLint)
- **Security Scanning** - Vulnerability detection with CWE references
- **Code Metrics** - Complexity, maintainability, quality scoring
- **AI Review** - Intelligent feedback using GPT or local LLMs

## Supported Languages

| Language | Static Analyzer | AI Review | Security Scan |
|----------|-----------------|-----------|---------------|
| Python | Pylint | ✅ | ✅ |
| JavaScript | ESLint | ✅ | ✅ |
| TypeScript | ESLint | ✅ | ✅ |
| Java | Basic Analysis | ✅ | ✅ |
| C++ | Basic Analysis | ✅ | ✅ |

## Key Features

### 1. Multi-Language Support
Automatically detects programming language from code patterns or accepts explicit language specification.

### 2. Security Analysis
Detects common vulnerabilities:
- SQL Injection (CWE-89)
- Cross-Site Scripting (CWE-79)
- Command Injection (CWE-78)
- Hardcoded Credentials (CWE-798)
- Buffer Overflows (CWE-120)
- Unsafe Deserialization (CWE-502)

### 3. Code Quality Scoring
- **Score Range**: 0-100 points
- **Grade Scale**: A (90+), B (80+), C (70+), D (60+), F (<60)
- **Components**:
  - Security (40 points max)
  - Complexity (20 points max)
  - Maintainability (20 points max)
  - Static Analysis (20 points max)

### 4. AI-Powered Reviews
Two modes of operation:
- **Cloud Mode**: OpenAI GPT-4o-mini (requires API key)
- **Offline Mode**: Ollama with local models (codellama, llama3.2)

### 5. Batch Processing
Review up to 20 files simultaneously with aggregated statistics.

### 6. Historical Reports
All reviews are saved as JSON files for future reference and comparison.

## Quick Links

- [Installation Guide](./GETTING_STARTED.md#installation)
- [API Endpoints](./API.md#endpoints)
- [Environment Variables](./CONFIGURATION.md#environment-variables)
- [Using Local LLM](./CONFIGURATION.md#ollama-setup)

## Support

For issues and feature requests, please open a GitHub issue.
