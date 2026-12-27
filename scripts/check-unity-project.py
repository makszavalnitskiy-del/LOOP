#!/usr/bin/env python3
"""Fast, license-free sanity checks for the LOOP Unity track.

These checks do not replace Unity Editor compilation or gameplay testing.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
UNITY = ROOT / "UnityProject"
errors = []
warnings = []

def require(path, label):
    if not path.exists():
        errors.append(f"Missing {label}: {path.relative_to(ROOT)}")

require(UNITY / "ProjectSettings" / "ProjectVersion.txt", "Unity project version")
require(UNITY / "Packages" / "manifest.json", "Unity package manifest")
require(UNITY / "Assets" / "Scripts", "Unity scripts folder")
require(UNITY / "UNITY_LEVEL_PORT_MATRIX.md", "20-level port matrix")
require(UNITY / "RELEASE_QA_CHECKLIST.md", "release QA checklist")

if (UNITY / "ProjectSettings" / "ProjectVersion.txt").exists():
    version = (UNITY / "ProjectSettings" / "ProjectVersion.txt").read_text(errors="replace")
    if not re.search(r"m_EditorVersion:\s*6000\.", version):
        errors.append("Unity project version is not Unity 6 (6000.x).")

matrix = UNITY / "UNITY_LEVEL_PORT_MATRIX.md"
if matrix.exists():
    content = matrix.read_text(errors="replace")
    ids = re.findall(r"^\|\s*(\d{2})\s*\|", content, re.M)
    expected = [f"{n:02d}" for n in range(1, 21)]
    if ids != expected:
        errors.append(f"Level matrix must contain exactly ordered levels 01-20; found {ids}.")
    if "Not run" not in content:
        warnings.append("Matrix no longer labels playtests as not run; ensure evidence is recorded.")

scripts = list((UNITY / "Assets" / "Scripts").rglob("*.cs")) if (UNITY / "Assets" / "Scripts").exists() else []
if not scripts:
    errors.append("No Unity C# scripts found.")
else:
    for file in scripts:
        source = file.read_text(errors="replace")
        if "\x00" in source:
            errors.append(f"Null byte in C# file: {file.relative_to(ROOT)}")
        if "\\n" in source:
            errors.append(f"Literal escaped newline in C# source: {file.relative_to(ROOT)}")
        if "PrimitiveType.Cone" in source:
            errors.append(f"Unsupported Unity primitive PrimitiveType.Cone: {file.relative_to(ROOT)}")
        if source.count("{") != source.count("}"):
            warnings.append(f"Brace count differs (possible syntax issue): {file.relative_to(ROOT)}")

# Protect against accidental commits of credentials or license payloads.
for forbidden in ("Unity_lic.ulf", "unity-license.ulf", ".env"):
    if (ROOT / forbidden).exists():
        errors.append(f"Potential secret/license file present at repository root: {forbidden}")

print(f"Unity static sanity: {len(scripts)} C# files inspected.")
print("NOTE: This is not Unity compilation, scene validation, or a playable build.")
for warning in warnings:
    print("WARNING:", warning)
for error in errors:
    print("ERROR:", error)
if errors:
    sys.exit(1)
print("PASS: basic project structure and 20-level tracking are present.")
