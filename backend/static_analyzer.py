import subprocess
import tempfile

def run_pylint(code):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".py") as f:
        f.write(code.encode())
        file_path = f.name

    result = subprocess.run(
        ["pylint", file_path],
        capture_output=True,
        text=True
    )

    return result.stdout
