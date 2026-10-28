"""Sandboxed code execution for coding interview questions.

Supports Python, JavaScript, Java, C++, and Go via subprocess with a 5-second timeout.
No shell execution — direct binary invocation only.
"""

import subprocess
import tempfile
import os
import json

TIMEOUT_SECONDS = 5
MAX_OUTPUT_BYTES = 10000

LANGUAGE_CONFIG = {
    "python": {
        "binary": "python",
        "extension": ".py",
        "run_cmd": ["python", "{file}"],
    },
    "javascript": {
        "binary": "node",
        "extension": ".js",
        "run_cmd": ["node", "{file}"],
    },
    "java": {
        "binary": "javac",
        "extension": ".java",
        "compile_cmd": ["javac", "{file}"],
        "run_cmd": ["java", "-cp", "{dir}", "{classname}"],
    },
    "cpp": {
        "binary": "g++",
        "extension": ".cpp",
        "compile_cmd": ["g++", "-o", "{out}", "{file}"],
        "run_cmd": ["{out}"],
    },
    "go": {
        "binary": "go",
        "extension": ".go",
        "run_cmd": ["go", "run", "{file}"],
    },
}


def _find_binary(name: str) -> str | None:
    import shutil
    return shutil.which(name)


def execute_code(code: str, language: str, input_data: str = "") -> dict:
    if language not in LANGUAGE_CONFIG:
        return {"success": False, "output": "", "error": f"Unsupported language: {language}", "passed": False}

    config = LANGUAGE_CONFIG[language]
    binary = _find_binary(config["binary"])
    if not binary:
        return {
            "success": False,
            "output": "",
            "error": f"{config['binary']} is not installed on the server.",
            "passed": False,
        }

    tmpdir = tempfile.mkdtemp(prefix="interview_")
    try:
        ext = config["extension"]
        if language == "java":
            filename = "Solution"
            filepath = os.path.join(tmpdir, filename + ext)
        else:
            filepath = os.path.join(tmpdir, f"solution{ext}")

        with open(filepath, "w", encoding="utf-8") as f:
            f.write(code)

        compile_cmd = config.get("compile_cmd")
        if compile_cmd:
            resolved = []
            out_path = os.path.join(tmpdir, "solution" + (".exe" if language == "cpp" else ""))
            for part in compile_cmd:
                part = part.replace("{file}", filepath)
                part = part.replace("{out}", out_path)
                part = part.replace("{dir}", tmpdir)
                part = part.replace("{classname}", filename if language == "java" else "")
                resolved.append(part)
            try:
                comp = subprocess.run(
                    resolved,
                    capture_output=True,
                    text=True,
                    timeout=TIMEOUT_SECONDS,
                    cwd=tmpdir,
                )
                if comp.returncode != 0:
                    return {
                        "success": False,
                        "output": comp.stdout[:MAX_OUTPUT_BYTES],
                        "error": comp.stderr[:MAX_OUTPUT_BYTES],
                        "passed": False,
                    }
            except subprocess.TimeoutExpired:
                return {"success": False, "output": "", "error": "Compilation timed out.", "passed": False}

        run_cmd = []
        for part in config["run_cmd"]:
            part = part.replace("{file}", filepath)
            part = part.replace("{out}", out_path if language == "cpp" else "")
            part = part.replace("{dir}", tmpdir)
            part = part.replace("{classname}", filename if language == "java" else "")
            run_cmd.append(part)

        try:
            proc = subprocess.run(
                run_cmd,
                input=input_data,
                capture_output=True,
                text=True,
                timeout=TIMEOUT_SECONDS,
                cwd=tmpdir,
            )
            stdout = proc.stdout[:MAX_OUTPUT_BYTES]
            stderr = proc.stderr[:MAX_OUTPUT_BYTES]
            if proc.returncode != 0:
                return {"success": True, "output": stdout, "error": stderr, "passed": False}
            return {"success": True, "output": stdout, "error": stderr, "passed": True}
        except subprocess.TimeoutExpired:
            return {"success": False, "output": "", "error": "Execution timed out (5s limit).", "passed": False}
        except Exception as e:
            return {"success": False, "output": "", "error": str(e), "passed": False}
    finally:
        import shutil
        shutil.rmtree(tmpdir, ignore_errors=True)
