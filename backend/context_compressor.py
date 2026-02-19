import ast

def compress_code(code):
    tree = ast.parse(code)

    summary = {
        "functions": [],
        "classes": [],
        "imports": []
    }

    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef):
            summary["functions"].append(node.name)

        elif isinstance(node, ast.ClassDef):
            summary["classes"].append(node.name)

        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            summary["imports"].append(ast.dump(node))

    return summary
