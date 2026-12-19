from fastapi.testclient import TestClient

from backend.main import app
import backend.main as main_module


client = TestClient(app)


def test_health_endpoints():
    assert client.get("/").json()["status"] == "ok"
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/ready").status_code == 200


def test_review_rejects_empty_code():
    response = client.post("/review", json={"code": "", "language": "python"})
    assert response.status_code == 422


def test_review_runs_static_analysis_without_api_key(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = client.post(
        "/review",
        json={
            "code": "def divide(a, b):\n    return a / b\n",
            "language": "python",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["language"] == "python"
    assert body["quality_score"]["score"] >= 0
    assert body["ai_review"]["provider"] in {"none", "ollama"}


def test_single_file_review_filename_is_saved_and_listed(tmp_path, monkeypatch):
    monkeypatch.setattr(main_module, "REPORTS_DIR", tmp_path)
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = client.post(
        "/review",
        json={
            "filename": "src/main.py",
            "code": "def add(a, b):\n    return a + b\n",
            "language": "python",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["filename"] == "src/main.py"
    assert client.get(f"/reports/{body['report_id']}").json()["filename"] == "src/main.py"
    assert client.get("/reports", params={"limit": 100}).json()["reports"][0]["filename"] == "src/main.py"


def test_batch_limit():
    response = client.post(
        "/review/batch",
        json={"files": [{"filename": "main.py", "code": "x = 1", "language": "python"}] * 21},
    )
    assert response.status_code == 422


def test_batch_review_returns_per_file_results_without_ai_provider(tmp_path, monkeypatch):
    monkeypatch.setattr(main_module, "REPORTS_DIR", tmp_path)
    monkeypatch.setattr(
        main_module,
        "ai_review",
        lambda *args, **kwargs: {
            "review": "AI provider unavailable.",
            "issues": [],
            "fix_suggestions": [],
            "positive_aspects": [],
            "provider": "none",
            "status": "unavailable",
        },
    )
    response = client.post(
        "/review/batch",
        json={
            "files": [
                {"filename": "main.py", "code": "def main():\n    return 1\n", "language": "python"},
                {"filename": "utils.js", "code": "const answer = 42;", "language": "javascript"},
            ],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["batch_summary"]["successful"] == 2
    assert [item["filename"] for item in body["files"]] == ["main.py", "utils.js"]
    assert [item["language"] for item in body["files"]] == ["python", "javascript"]
    assert all(item["static_analysis"] for item in body["files"])
    assert all(item["ai_review"]["status"] == "unavailable" for item in body["files"])


def test_invalid_report_id_is_not_found():
    assert client.get("/reports/../../secret").status_code in {404, 422}


def test_review_handles_syntax_error_without_crashing(monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    response = client.post(
        "/review",
        json={"code": "def broken(:\n    pass", "language": "python"},
    )
    assert response.status_code == 200


def test_static_analysis_summary_lines_are_not_classified_as_findings():
    output = (
        "No issues found by ESLint\n"
        "Your code has been rated at 10.00/10\n"
        "Basic PYTHON analysis: No obvious issues detected.\n"
        "Note: Install a language-specific linter for comprehensive analysis."
    )
    assert main_module.classify_issues(output, "python") == []


def test_eslint_timeout_is_reported_alongside_basic_fallback(monkeypatch):
    monkeypatch.setattr(
        main_module,
        "run_eslint",
        lambda code, is_typescript=False: "ESLint not available: analysis timed out. Running basic analysis instead.",
    )
    output = main_module.run_static_analysis("const answer = 42;", "javascript")
    assert "timed out" in output.lower()
    assert "basic javascript analysis" in output.lower()
